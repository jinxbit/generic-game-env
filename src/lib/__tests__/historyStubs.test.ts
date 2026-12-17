import { describe, expect, it } from 'vitest'
import type { LoggedAction } from '@game-platform/sdk'
import { gunzipFromBase64 } from '../gzip'
import { hasHistoryStubsFrom, hydrateHistory, isHistoryStub, stubLargeEntries, STUB_MIN_BYTES, type HistoryEntryRow } from '../historyStubs'

const entry = (type: string, extra: Record<string, unknown> = {}, at = 0): LoggedAction => ({
  action: { type, playerId: 'p1', ...extra } as LoggedAction['action'],
  turn: 1,
  timestamp: `2026-12-17T10:00:0${at}.000Z`,
})
const big = (at = 0) => entry('CHRONICLE', { title: 'Short', text: 'x'.repeat(STUB_MIN_BYTES) }, at)

function readerOf(rows: HistoryEntryRow[]) {
  const asked: string[][] = []
  const read = async (ids: string[]) => {
    asked.push(ids)
    return rows.filter((row) => ids.includes(row.id)).map(({ id, entry }) => ({ id, entry }))
  }
  return { read, asked }
}

describe('historyStubs', () => {
  it('stubs only entries at least STUB_MIN_BYTES long, keeping their small action fields', async () => {
    const history = [entry('MOVE'), big(1), entry('MOVE', {}, 2)]
    const { history: stored, rows } = await stubLargeEntries('g1', history, { history: [], stubbedTo: 0 })
    expect(rows).toHaveLength(1)
    expect(stored[0]).toBe(history[0])
    expect(stored[2]).toBe(history[2])
    expect(isHistoryStub(stored[1])).toBe(true)
    expect(stored[1].action).toEqual({ type: 'CHRONICLE', playerId: 'p1', title: 'Short' })
    expect(JSON.parse(await gunzipFromBase64(rows[0].entry))).toEqual(history[1])
    expect(rows[0].game_id).toBe('g1')
  })

  it('returns the same array when nothing is large', async () => {
    const history = [entry('MOVE'), entry('MOVE', {}, 1)]
    const result = await stubLargeEntries('g1', history, { history: [], stubbedTo: 0 })
    expect(result.history).toBe(history)
    expect(result.rows).toEqual([])
  })

  it('puts back the stored stub before stubbedTo, without measuring or writing again', async () => {
    const original = [entry('MOVE'), big(1)]
    const first = await stubLargeEntries('g1', original, { history: [], stubbedTo: 0 })
    const rowsRead = readerOf(first.rows)
    const hydrated = await hydrateHistory(rowsRead.read, first.history)
    expect(hydrated[1]).toEqual(original[1])
    // An undo later: the log grows by one, its old entries hydrated.
    const next = [...hydrated, entry('UNDO_ACTION', {}, 2)]
    const second = await stubLargeEntries('g1', next, { history: first.history, stubbedTo: first.history.length })
    expect(second.rows).toEqual([])
    expect(second.history[1]).toBe(first.history[1])
  })

  it('does not measure entries before stubbedTo', async () => {
    const history = [big(0), big(1)]
    const result = await stubLargeEntries('g1', history, { history: [entry('MOVE'), entry('MOVE')], stubbedTo: 1 })
    expect(result.rows).toHaveLength(1)
    expect(result.history[0]).toBe(history[0])
    expect(isHistoryStub(result.history[1])).toBe(true)
  })

  it('hydrates only from `from` on and leaves a log without stubs alone', async () => {
    const { history, rows } = await stubLargeEntries('g1', [big(0), entry('MOVE', {}, 1), big(2)], { history: [], stubbedTo: 0 })
    expect(hasHistoryStubsFrom(history, 0)).toBe(true)
    expect(hasHistoryStubsFrom(history, 3)).toBe(false)
    const reader = readerOf(rows)
    const partly = await hydrateHistory(reader.read, history, 1)
    expect(isHistoryStub(partly[0])).toBe(true)
    expect(isHistoryStub(partly[2])).toBe(false)
    expect(reader.asked).toEqual([[(history[2] as unknown as { stubOf: string }).stubOf]])
    const plain = [entry('MOVE')]
    expect(await hydrateHistory(reader.read, plain)).toBe(plain)
  })

  it('fails loudly when a stub has no row', async () => {
    const { history } = await stubLargeEntries('g1', [big(0)], { history: [], stubbedTo: 0 })
    await expect(hydrateHistory(async () => [], history)).rejects.toThrow(/missing/)
  })
})
