// The batch writer against a stand-in for the SDK's Message Batches API: one
// request per batch, polled until it ends, its id kept while it is waited on
// so a resumed run never sends it twice, and the price halved.
import { existsSync, mkdtempSync, readdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const api = vi.hoisted(() => ({ created: [] as { custom_id: string; params: Record<string, unknown> }[][], polls: 0, endAfter: 2, cancelled: [] as string[], streamed: 0 }))

vi.mock('@anthropic-ai/sdk', () => ({
  default: class {
    messages = {
      batches: {
        create: async ({ requests }: { requests: { custom_id: string; params: Record<string, unknown> }[] }) => {
          api.created.push(JSON.parse(JSON.stringify(requests)))
          return { id: `msgbatch_${api.created.length}` }
        },
        cancel: async (id: string) => {
          api.cancelled.push(id)
          return {}
        },
        retrieve: async () => ({ processing_status: ++api.polls >= api.endAfter ? 'ended' : 'in_progress' }),
        results: async (id: string) =>
          (async function* () {
            yield { custom_id: 'ask', result: { type: 'succeeded', message: { stop_reason: 'end_turn', content: [{ type: 'thinking', thinking: `Weighing ${id}.`, signature: 'sig' }, { type: 'text', text: `reply from ${id}` }], usage: { input_tokens: 1_000_000, output_tokens: 100_000, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 } } } }
          })(),
      },
    }
    beta = {
      messages: {
        stream: () => {
          api.streamed++
          return { on: () => {}, finalMessage: async () => ({ stop_reason: 'end_turn', content: [{ type: 'text', text: 'direct reply' }], usage: { input_tokens: 10, output_tokens: 10, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 } }) }
        },
      },
    }
  },
}))

const { apiWriter, batchWriter, stoppable } = await import('../writers.ts')

const ask = { system: 'You write annals.', prompt: 'The brief.', effort: 'low', maxTokens: 32000, model: 'claude-opus-5-5' }

describe('batch writer', () => {
  beforeEach(() => {
    api.created.length = 0
    api.polls = 0
  })

  it('sends one request as a batch without the fallback, waits for it, and prices it at half', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'lab-batches-'))
    const lines: string[] = []
    const answer = await batchWriter(dir, { apiKey: 'test', pollMs: 1 }).write(ask, '2-annals/turn-01/2-write', (l) => lines.push(l))
    expect(answer.kind).toBe('reply')
    if (answer.kind !== 'reply') return
    expect(answer.reply).toBe('reply from msgbatch_1')
    // The thinking summary comes back for the step's thinking.md, apart from the reply.
    expect(answer.thinking).toBe('Weighing msgbatch_1.')
    expect(answer.metrics).toMatchObject({ batch: true, usd: 3, input: 1_000_000, effort: 'low' })
    const params = api.created[0][0].params
    expect(params).toMatchObject({ model: 'claude-opus-5-5', max_tokens: 32000, thinking: { type: 'adaptive', display: 'summarized' }, output_config: { effort: 'low' } })
    expect(params).not.toHaveProperty('fallbacks')
    expect(lines[0]).toMatch(/Sent as batch msgbatch_1/)
    // Done: nothing is left waiting.
    expect(readdirSync(dir)).toEqual([])
    // A fix round is a batch of its own, the conversation so far in it.
    const fixed = await answer.fix!('Fix the dates.')
    expect(fixed.reply).toBe('reply from msgbatch_2')
    expect((api.created[1][0].params.messages as unknown[]).length).toBe(3)
  })

  it('finds the batch it was waiting on again instead of sending the request twice', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'lab-batches-'))
    api.endAfter = Infinity
    const stop = new Error('stopped')
    const first = batchWriter(dir, { apiKey: 'test', pollMs: 1 })
      .write(ask, 'step', (l) => {
        if (/still/.test(l)) throw stop
      })
      .catch((e: unknown) => e)
    expect(await first).toBe(stop)
    expect(api.created).toHaveLength(1)
    expect(readdirSync(dir)).toHaveLength(1)
    api.endAfter = api.polls + 1
    const lines: string[] = []
    const again = await batchWriter(dir, { apiKey: 'test', pollMs: 1 }).write(ask, 'step', (l) => lines.push(l))
    expect(api.created).toHaveLength(1)
    expect(lines[0]).toMatch(/msgbatch_1 .* waiting for it again/)
    expect(again.kind === 'reply' && again.reply).toBe('reply from msgbatch_1')
    expect(existsSync(join(dir, readdirSync(dir)[0] ?? 'none'))).toBe(false)
    api.endAfter = 2
  })

  it('a run stopped while waiting on its batch waits; resumed directly, it asks now and drops the batch', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'lab-batches-'))
    api.endAfter = Infinity
    api.cancelled.length = 0
    let stop = false
    const waiting = await stoppable(batchWriter(dir, { apiKey: 'test', pollMs: 5 }), () => stop).write(ask, 'step', (l) => {
      if (/Sent as batch/.test(l)) stop = true
    })
    expect(waiting).toMatchObject({ kind: 'waiting', why: expect.stringMatching(/Stopped while batch msgbatch_1 .*as api to ask now/) })
    expect(readdirSync(dir)).toHaveLength(1)
    const lines: string[] = []
    const direct = await apiWriter('test', { batches: dir }).write(ask, 'step', (l) => lines.push(l))
    expect(direct.kind === 'reply' && direct.reply).toBe('direct reply')
    expect(readdirSync(dir)).toEqual([])
    expect(api.cancelled).toEqual(['msgbatch_1'])
    expect(lines[0]).toMatch(/batch msgbatch_1, sent for this step before, is dropped/)
    api.endAfter = 2
  })
})
