// The log of a long game is read a slice at a time (../useGameLog.ts).
import { act, renderHook, waitFor } from '@testing-library/react'
import { applyAction, createGameLogBuilder, type GameState, type SavedGameLog } from '@game-platform/sdk'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextLegalAction, testGameRow, testPlayers, testGameSettings } from '../../test/supabaseStack/sampleGame.ts'
import { buildGenesisState } from '../../lib/gameGenesis.ts'

const cache = vi.hoisted(() => ({ load: vi.fn(), save: vi.fn() }))
vi.mock('../../lib/gameLogCache', () => ({ loadGameLog: cache.load, saveGameLog: cache.save }))
import { useGameLog } from '../useGameLog.ts'

const SEATS = ['a', 'b', 'c'].map((id) => ({ id, userId: `user-${id}`, name: id }))
const genesis = buildGenesisState(testGameRow({ id: 'g', createdBy: 'user-a', settings: testGameSettings({}), playerCount: 3 }), testPlayers('g', SEATS))
/** A game of so many moves: played, and undone again whenever it has none left. */
function played(moves: number): GameState {
  let s = genesis
  while (s.actionHistory.length < moves) {
    const undoing = s.actionHistory.length % 2 === 1
    const result = undoing ? null : applyAction(s, nextLegalAction(s)!)
    s = result?.ok ? result.state : { ...genesis, actionHistory: [...s.actionHistory, { action: { type: 'UNDO_ACTION', playerId: null }, turn: 1, timestamp: `t${s.actionHistory.length}` } as never] }
  }
  return s
}

describe('useGameLog', () => {
  let now = 0
  beforeEach(() => {
    now = 0
    cache.load.mockResolvedValue(null)
    cache.save.mockResolvedValue(undefined)
  })
  afterEach(() => {
    vi.restoreAllMocks()
    vi.clearAllMocks()
  })
  /** Every look at the clock costs 4 ms, so a slice is a few moves. */
  const slow = () => vi.spyOn(performance, 'now').mockImplementation(() => (now += 4))

  it('has a short game’s log at once, and one more move’s', () => {
    const one = played(1)
    const { result, rerender } = renderHook(({ s }) => useGameLog('g', genesis, s), { initialProps: { s: genesis } })
    rerender({ s: one })
    expect(result.current).toMatchObject({ reading: null, log: { ok: true, state: { actionHistory: one.actionHistory } } })
  })

  it('reads a long one in slices, says how far it is, and saves it', async () => {
    slow()
    const long = played(320)
    const { result } = renderHook(() => useGameLog('g', genesis, long))
    expect(result.current.log).toBeNull()
    expect(result.current.reading).toBeGreaterThan(0)
    await waitFor(() => expect(result.current.log?.ok).toBe(true), { timeout: 5000 })
    expect(result.current.reading).toBeNull()
    expect(result.current.log!.events).toEqual(createGameLogBuilder(genesis).build(long.actionHistory).events)
    expect(cache.save).toHaveBeenCalledTimes(1)
  })

  it('goes on from what was saved', async () => {
    const long = played(340)
    const builder = createGameLogBuilder(genesis)
    builder.build(long.actionHistory.slice(0, 330))
    const saved = structuredClone(builder.save()) as SavedGameLog
    saved.events[0].message = 'from the cache'
    cache.load.mockResolvedValue(saved)
    slow()
    const { result } = renderHook(() => useGameLog('g', genesis, long))
    await waitFor(() => expect(result.current.log?.ok).toBe(true), { timeout: 5000 })
    expect(result.current.log!.events[0].message).toBe('from the cache')
    expect(result.current.log!.events.at(-1)!.entryIndex).toBe(339)
  })

  it('never saves a hidden-information game’s', async () => {
    slow()
    const long = { ...played(320), hiddenInformationEnabled: true }
    const { result } = renderHook(() => useGameLog('g', genesis, long))
    await waitFor(() => expect(result.current.log).not.toBeNull(), { timeout: 5000 })
    await act(async () => {})
    expect(cache.load).not.toHaveBeenCalled()
    expect(cache.save).not.toHaveBeenCalled()
  })
})
