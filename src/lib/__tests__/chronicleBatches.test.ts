// @vitest-environment node
//
// A chronicle request sent as a batch (chronicle-ai, `batch`): a background
// one comes back pending at once; any other is waited on by asking the
// server to collect until the batch ended and was kept, and comes back as a
// live call's answer would.

import { describe, expect, it, vi } from 'vitest'

const calls: Record<string, unknown>[] = []
let collects = 0
let offline = 0
vi.mock('../supabase', () => ({
  supabase: {
    functions: {
      invoke: async (_name: string, { body }: { body: Record<string, unknown> }) => {
        calls.push(body)
        if (!body.collect) return { data: { ok: true, text: '', stored: false, pending: true, batch: true, batchRequest: 'row-1' }, error: null }
        if (offline > 0) {
          offline--
          return { data: null, error: new Error('Failed to fetch') }
        }
        collects++
        return { data: collects < 3 ? { ok: true, pending: 1, request: { status: 'pending', outcome: null } } : { ok: true, pending: 0, request: { status: 'done', outcome: { status: 200, body: { ok: true, text: 'The frame.', stored: false } } } }, error: null }
      },
    },
  },
}))

const { askChronicleAI, CHRONICLE_BATCH_MAX_FAILURES } = await import('../gameApi.ts')

describe('chronicle requests sent as batches', () => {
  it('waits for a request the view needs the answer to, collecting until it is kept', async () => {
    calls.length = 0
    collects = 0
    const sent = vi.fn()
    const r = await askChronicleAI('game-1', { kind: 'frame', system: 's', prompt: 'p', batch: true, model: 'claude-sonnet-5-5' }, { pollMs: 1, onBatchSent: sent })
    expect(r).toEqual({ ok: true, text: 'The frame.', stored: false })
    expect(sent).toHaveBeenCalledOnce()
    expect(calls[0]).toMatchObject({ gameId: 'game-1', kind: 'frame', batch: true, model: 'claude-sonnet-5-5' })
    expect(calls.slice(1)).toEqual([{ gameId: 'game-1', collect: true, wait: 'row-1' }, { gameId: 'game-1', collect: true, wait: 'row-1' }, { gameId: 'game-1', collect: true, wait: 'row-1' }])
  })

  it('keeps waiting through a lost connection, but not for ever', async () => {
    collects = 0
    offline = CHRONICLE_BATCH_MAX_FAILURES - 1
    const request = { kind: 'frame', system: 's', prompt: 'p', batch: true }
    expect(await askChronicleAI('game-1', request, { pollMs: 1 })).toEqual({ ok: true, text: 'The frame.', stored: false })
    collects = 0
    offline = CHRONICLE_BATCH_MAX_FAILURES
    expect(await askChronicleAI('game-1', request, { pollMs: 1 })).toMatchObject({ ok: false })
  })

  it('answers a background request at once: what it writes arrives as a move', async () => {
    calls.length = 0
    const r = await askChronicleAI('game-1', { kind: 'annals', system: 's', prompt: 'p', batch: true, background: true }, { pollMs: 1 })
    expect(r).toMatchObject({ ok: true, pending: true, batch: true })
    expect(calls).toHaveLength(1)
  })
})
