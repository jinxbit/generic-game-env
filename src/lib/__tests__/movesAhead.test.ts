import { describe, expect, it } from 'vitest'
import { createMovesAhead } from '../movesAhead'

function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((r) => (resolve = r))
  return { promise, resolve }
}

function harness() {
  const replies = new Map<string, ReturnType<typeof deferred<{ ok: true; v: string } | { ok: false; error: string }>>>()
  const log: string[] = []
  const ahead = createMovesAhead<string, { v: string }>({
    send(action) {
      log.push(`send ${action}`)
      const d = deferred<{ ok: true; v: string } | { ok: false; error: string }>()
      replies.set(action, d)
      return d.promise
    },
    confirmed: (result, remaining) => log.push(`confirmed ${result.v} (${remaining} left)`),
    refused: (error) => log.push(`refused ${String(error)}`),
    settled: (refused) => log.push(`settled${refused ? ' after a refusal' : ''}`),
  })
  const tick = () => new Promise((r) => setTimeout(r, 0))
  return { ahead, replies, log, tick }
}

describe('createMovesAhead', () => {
  it('sends queued moves one after another, each once the one before was answered', async () => {
    const { ahead, replies, log, tick } = harness()
    void ahead.submit('a')
    void ahead.submit('b')
    await tick()
    expect(log).toEqual(['send a'])
    expect(ahead.pending).toBe(2)
    replies.get('a')!.resolve({ ok: true, v: 'A' })
    await tick()
    expect(log).toEqual(['send a', 'confirmed A (1 left)', 'send b'])
    replies.get('b')!.resolve({ ok: true, v: 'B' })
    await ahead.idle()
    expect(log).toEqual(['send a', 'confirmed A (1 left)', 'send b', 'confirmed B (0 left)', 'settled'])
    expect(ahead.pending).toBe(0)
  })

  it('drops the moves after a refused one, and settles once, after the refusal', async () => {
    const { ahead, replies, log, tick } = harness()
    void ahead.submit('a')
    void ahead.submit('b')
    void ahead.submit('c')
    await tick()
    replies.get('a')!.resolve({ ok: false, error: 'not your turn' })
    await ahead.idle()
    expect(log).toEqual(['send a', 'refused not your turn', 'settled after a refusal'])
    expect(ahead.pending).toBe(0)

    // The next run starts clean.
    void ahead.submit('d')
    await tick()
    replies.get('d')!.resolve({ ok: true, v: 'D' })
    await ahead.idle()
    expect(log.slice(3)).toEqual(['send d', 'confirmed D (0 left)', 'settled'])
  })

  it('treats a failed call like a refusal', async () => {
    const log: string[] = []
    const ahead = createMovesAhead<string, object>({
      send: () => Promise.reject(new Error('offline')),
      confirmed: () => log.push('confirmed'),
      refused: (error) => log.push(`refused ${(error as Error).message}`),
      settled: (refused) => log.push(`settled ${refused}`),
    })
    await ahead.submit('a')
    expect(log).toEqual(['refused offline', 'settled true'])
  })
})
