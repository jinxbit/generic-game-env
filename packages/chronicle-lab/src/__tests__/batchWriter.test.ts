// The batch writer against a stand-in for the SDK's Message Batches API: one
// request per batch, polled until it ends, its id kept while it is waited on
// so a resumed run never sends it twice, and the price halved.
import { existsSync, mkdtempSync, readdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const api = vi.hoisted(() => ({ created: [] as { custom_id: string; params: Record<string, unknown> }[][], polls: 0, endAfter: 2, cancelled: [] as string[], streamed: 0, gone: new Set<string>() }))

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
        retrieve: async (id: string) => {
          if (api.gone.has(id)) throw new Error(`404 ${id} not found`)
          return { processing_status: ++api.polls >= api.endAfter ? 'ended' : 'in_progress' }
        },
        // Each request of the batch its own result; with several, each reply names the prompt it answers.
        results: async (id: string) =>
          (async function* () {
            const requests = api.created[Number(id.replace('msgbatch_', '')) - 1] ?? [{ custom_id: 'ask', params: {} }]
            for (const r of requests) {
              const prompt = ((r.params.messages as { content: { text: string }[] | string }[] | undefined)?.[0]?.content as { text: string }[] | undefined)?.map((b) => b.text).join('') ?? ''
              const text = requests.length > 1 ? `reply from ${id} to ${prompt}` : `reply from ${id}`
              yield { custom_id: r.custom_id, result: { type: 'succeeded', message: { stop_reason: 'end_turn', content: [{ type: 'thinking', thinking: `Weighing ${id}.`, signature: 'sig' }, { type: 'text', text }], usage: { input_tokens: 1_000_000, output_tokens: 100_000, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 } } } }
            }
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

const { apiWriter, batchWriter, checkBatches, stoppable } = await import('../writers.ts')
const { batchList } = await import('../batchLog.ts')

/** The batch notes waited on, without the batch log beside them. */
const notes = (dir: string) => readdirSync(dir).filter((f) => f !== 'log.jsonl')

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
    expect(notes(dir)).toEqual([])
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
    expect(notes(dir)).toHaveLength(1)
    api.endAfter = api.polls + 1
    const lines: string[] = []
    const again = await batchWriter(dir, { apiKey: 'test', pollMs: 1 }).write(ask, 'step', (l) => lines.push(l))
    expect(api.created).toHaveLength(1)
    expect(lines[0]).toMatch(/msgbatch_1 .* waiting for it again/)
    expect(again.kind === 'reply' && again.reply).toBe('reply from msgbatch_1')
    expect(existsSync(join(dir, notes(dir)[0] ?? 'none'))).toBe(false)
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
    expect(notes(dir)).toHaveLength(1)
    const lines: string[] = []
    const direct = await apiWriter('test', { batches: dir }).write(ask, 'step', (l) => lines.push(l))
    expect(direct.kind === 'reply' && direct.reply).toBe('direct reply')
    expect(notes(dir)).toEqual([])
    expect(api.cancelled).toEqual(['msgbatch_1'])
    expect(lines[0]).toMatch(/batch msgbatch_1, sent for this step before, is dropped/)
    api.endAfter = 2
  })

  it('logs every batch: sent, waited on again, its result with time and cost, dropped; and notifies when a result comes in', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'lab-batches-'))
    const notified: { result?: string; run?: string; usd?: number | null }[] = []
    const notify = async (e: { result?: string; run?: string; usd?: number | null }) => void notified.push(e)
    const about = { apiKey: 'test', pollMs: 1, run: 'run-1', label: 'kush', notify }
    await batchWriter(dir, about).write(ask, '2-annals/turn-01/2-write')
    let rows = batchList(dir)
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ id: 'msgbatch_1', run: 'run-1', label: 'kush', step: '2-annals/turn-01/2-write', model: 'claude-opus-5-5', effort: 'low', status: 'succeeded', usd: 3, input: 1_000_000, output: 100_000 })
    expect(rows[0].ms).toBeGreaterThanOrEqual(0)
    expect(notified).toEqual([expect.objectContaining({ result: 'succeeded', run: 'run-1', usd: 3 })])

    // Stopped while waiting: it stays waiting; a resume waits on it again; then the direct writer drops another.
    api.endAfter = Infinity
    let stop = false
    await stoppable(batchWriter(dir, about), () => stop).write(ask, 'step-2', (l) => {
      if (/Sent as batch/.test(l)) stop = true
    })
    expect(batchList(dir)[0]).toMatchObject({ id: 'msgbatch_2', status: 'waiting', step: 'step-2' })
    // "Check now" while it still runs: nothing ended.
    expect(await checkBatches(dir, 'test', notify)).toEqual({ checked: 1, ended: 0 })
    // It ends while nobody polls: "Check now" logs its result and notifies, and the note stays for a resume.
    api.endAfter = api.polls + 1
    expect(await checkBatches(dir, 'test', notify)).toEqual({ checked: 1, ended: 1 })
    expect(batchList(dir)[0]).toMatchObject({ id: 'msgbatch_2', status: 'succeeded', usd: 3 })
    expect(notes(dir)).toHaveLength(1)
    expect(notified).toHaveLength(2)
    // The resume picks its reply up, logged as waited on again, and is not notified twice.
    const resumed = await batchWriter(dir, about).write(ask, 'step-2')
    expect(resumed.kind === 'reply' && resumed.reply).toBe('reply from msgbatch_2')
    expect(batchList(dir)[0]).toMatchObject({ id: 'msgbatch_2', status: 'succeeded', resumed: 1 })
    expect(notified).toHaveLength(2)

    api.endAfter = Infinity
    stop = false
    await stoppable(batchWriter(dir, about), () => stop).write({ ...ask, prompt: 'Another brief.' }, 'step-3', (l) => {
      if (/Sent as batch/.test(l)) stop = true
    })
    await apiWriter('test', { batches: dir }).write({ ...ask, prompt: 'Another brief.' }, 'step-3')
    rows = batchList(dir)
    expect(rows.map((r) => [r.id, r.status])).toEqual(expect.arrayContaining([['msgbatch_3', 'dropped'], ['msgbatch_2', 'succeeded'], ['msgbatch_1', 'succeeded']]))
    expect(notes(dir)).toEqual([])
    api.endAfter = 2
  })
  it('"Check now" skips a batch the API can\'t answer about and still checks the others', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'lab-batches-'))
    api.endAfter = Infinity
    let stop = false
    const about = { apiKey: 'test', pollMs: 1 }
    for (const prompt of ['Brief one.', 'Brief two.']) {
      stop = false
      await stoppable(batchWriter(dir, about), () => stop).write({ ...ask, prompt }, prompt, (l) => {
        if (/Sent as batch/.test(l)) stop = true
      })
    }
    api.gone.add('msgbatch_1')
    api.endAfter = api.polls + 1
    const r = await checkBatches(dir, 'test', async () => {})
    expect(r).toMatchObject({ checked: 2, ended: 1, failed: [{ id: 'msgbatch_1' }] })
    api.gone.clear()
    api.endAfter = 2
  })

  it('asked directly while another job still polls the same request\'s batch: that batch is kept, not cancelled', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'lab-batches-'))
    api.endAfter = Infinity
    api.cancelled.length = 0
    let stop = false
    let sent!: () => void
    const isSent = new Promise<void>((r) => (sent = r))
    const waiting = stoppable(batchWriter(dir, { apiKey: 'test', pollMs: 1 }), () => stop).write(ask, 'step-1', (l) => {
      if (/Sent as batch/.test(l)) sent()
    })
    await isSent
    const lines: string[] = []
    await apiWriter('test', { batches: dir }).write(ask, 'step-1', (l) => lines.push(l))
    expect(api.cancelled).toEqual([])
    expect(lines.join('\n')).toMatch(/another job is still waiting on it/)
    expect(notes(dir)).toHaveLength(1)
    stop = true
    await waiting
    api.endAfter = 2
  })
})

describe('several steps asked at once', () => {
  beforeEach(() => {
    api.created.length = 0
    api.polls = 0
  })

  it('go out as one batch, one request each, polled once; each step gets its own reply, in its own order; the log has a row per step', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'lab-batches-'))
    api.endAfter = 3
    const writer = batchWriter(dir, { apiKey: 'test', pollMs: 1, gatherMs: 20, run: 'run-1', label: 'kush' })
    const lines: string[][] = [[], [], []]
    const answers = await Promise.all(['Frame A.', 'Frame B.', 'Frame C.'].map((prompt, k) => writer.write({ ...ask, prompt }, `2-annals/turn-02-e${k}/5-frame`, (l) => lines[k].push(l))))
    expect(api.created).toHaveLength(1)
    expect(api.created[0]).toHaveLength(3)
    expect(new Set(api.created[0].map((r) => r.custom_id)).size).toBe(3)
    expect(answers.map((a) => a.kind === 'reply' && a.reply)).toEqual(['reply from msgbatch_1 to Frame A.', 'reply from msgbatch_1 to Frame B.', 'reply from msgbatch_1 to Frame C.'])
    // Polled as one batch: a poll per round, not one per step.
    expect(api.polls).toBeLessThanOrEqual(4)
    expect(lines[0][0]).toMatch(/Sent as batch msgbatch_1 with 2 other steps asked at the same time/)
    const rows = batchList(dir)
    expect(rows).toHaveLength(3)
    expect(rows.map((r) => [r.id, r.step, r.status, r.together])).toEqual(expect.arrayContaining([['msgbatch_1', '2-annals/turn-02-e0/5-frame', 'succeeded', 3], ['msgbatch_1', '2-annals/turn-02-e2/5-frame', 'succeeded', 3]]))
    expect(notes(dir)).toEqual([])
    api.endAfter = 2
  })

  it('stopped while waiting: each step waits on its own request; resumed, each finds its request again, and one asked directly drops only its own', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'lab-batches-'))
    api.endAfter = Infinity
    api.cancelled.length = 0
    let stop = false
    const writer = stoppable(batchWriter(dir, { apiKey: 'test', pollMs: 5, gatherMs: 20 }), () => stop)
    const asks = ['Tell A.', 'Tell B.'].map((prompt) => ({ ...ask, prompt }))
    const waiting = await Promise.all(asks.map((a, k) => writer.write(a, `step-${k}`, (l) => {
      if (/Sent as batch/.test(l)) stop = true
    })))
    expect(waiting.map((w) => w.kind)).toEqual(['waiting', 'waiting'])
    expect(notes(dir)).toHaveLength(2)
    expect(batchList(dir).filter((r) => r.status === 'waiting')).toHaveLength(2)
    // One asked directly: its request is dropped, the batch is not cancelled (the other still waits on it).
    await apiWriter('test', { batches: dir }).write(asks[0], 'step-0')
    expect(api.cancelled).toEqual([])
    expect(notes(dir)).toHaveLength(1)
    // The other, resumed as batch, finds its request in the same batch.
    api.endAfter = api.polls + 1
    const lines: string[] = []
    const again = await batchWriter(dir, { apiKey: 'test', pollMs: 1 }).write(asks[1], 'step-1', (l) => lines.push(l))
    expect(api.created).toHaveLength(1)
    expect(lines[0]).toMatch(/msgbatch_1 .* waiting for it again/)
    expect(again.kind === 'reply' && again.reply).toBe('reply from msgbatch_1 to Tell B.')
    expect(batchList(dir).map((r) => [r.step, r.status]).sort()).toEqual([['step-0', 'dropped'], ['step-1', 'succeeded']])
    api.endAfter = 2
  })

  it('the direct API: at most four calls at once', async () => {
    const { limiter } = await import('../writers.ts')
    const slot = limiter(4)
    let now = 0
    let most = 0
    await Promise.all(Array.from({ length: 10 }, () => slot(async () => {
      most = Math.max(most, ++now)
      await new Promise((r) => setTimeout(r, 5))
      now--
    })))
    expect(most).toBe(4)
  })
})

describe('the batch log links each batch to its result', () => {
  it('a run step, its model advice or the judge, once kept; else why not', async () => {
    const { batchLink } = await import('../batchLog.ts')
    const { mkdirSync, writeFileSync } = await import('node:fs')
    const runs = mkdtempSync(join(tmpdir(), 'lab-batch-links-'))
    const row = (more: Record<string, unknown>) => ({ id: 'msgbatch_x', sentAt: '2026-12-12T12:00:00Z', status: 'succeeded', run: 'r1', step: '2-annals/turn-03/2-write', label: 'kush', ...more })
    const keep = (path: string) => (mkdirSync(join(runs, path, '..'), { recursive: true }), writeFileSync(join(runs, path), 'x'))
    // Not there yet, or never: no link, and why.
    expect(batchLink(row({ status: 'waiting' }), runs)).toEqual({ why: 'no result yet' })
    expect(batchLink(row({ status: 'dropped' }), runs)).toEqual({ why: 'dropped: answered directly instead' })
    expect(batchLink(row({ status: 'errored' }), runs)).toEqual({ why: 'errored: no reply to keep' })
    expect(batchLink(row({ status: 'unknown' }), runs)).toEqual({ why: 'no result logged' })
    expect(batchLink(row({ run: undefined, step: undefined, label: undefined }), runs)).toEqual({ why: 'sent before the log named its step' })
    // A run step: linked once its run kept the reply.
    expect(batchLink(row({}), runs)).toEqual({ why: 'result in: kept when its run is resumed' })
    keep('r1/2-annals/turn-03/2-write/reply.md')
    expect(batchLink(row({}), runs)).toEqual({ href: '#/run/r1/2-annals/turn-03/2-write' })
    // Model advice: the step, opened at its advice.
    const advice = row({ step: '2-annals/turn-01-e14/5-frame', label: 'kush · model advice' })
    expect(batchLink(advice, runs).href).toBeUndefined()
    keep('r1/2-annals/turn-01-e14/5-frame/model-advice.md')
    expect(batchLink(advice, runs)).toEqual({ href: '#/run/r1/2-annals/turn-01-e14/5-frame/advice' })
    // The judge: the compare page of its two runs, once the verdict is kept.
    const judge = row({ run: 'r1', step: 'judge/turn-03/a-first', label: 'judge r1 vs r2' })
    expect(batchLink(judge, runs)).toEqual({ why: 'result in: kept when the judge runs again' })
    keep('compares/r1--r2/judge/turn-03/a-first/verdict.json')
    expect(batchLink(judge, runs)).toEqual({ href: '#/compare/r1/r2' })
  })
})
