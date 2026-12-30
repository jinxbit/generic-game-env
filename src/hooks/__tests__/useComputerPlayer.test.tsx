import { act, renderHook, waitFor } from '@testing-library/react'
import type { GameState } from '@game-platform/sdk'
import { describe, expect, it, vi } from 'vitest'

const rules = vi.hoisted(() => ({ accepted: true, thoughts: [] as number[] }))
vi.mock('../../lib/computerPlayers', () => ({
  redoesOwnMove: () => false,
  startThought: (state: GameState, playerId: string) => {
    rules.thoughts.push(state.actionHistory.length)
    return { state, playerId, move: new Promise((resolve) => setTimeout(() => resolve({ type: 'MOVE', playerId, at: state.actionHistory.length }), 50)) }
  },
  stillWanted: (thought: { state: GameState }, state: GameState) => Boolean((state as { alongside?: boolean }).alongside) && thought.state !== state,
  accepts: () => rules.accepted,
}))
const { RETRY_MS, useComputerPlayer } = await import('../useComputerPlayer')

const here = { gameId: 'g', actionHistory: [], pendingPlayerIds: ['c'], players: [] } as unknown as GameState
const refresh = vi.fn(async () => {})
const at = (moves: number) => ({ gameId: 'g', actionHistory: Array(moves).fill({ action: { type: 'MOVE', playerId: 'other' } }), pendingPlayerIds: ['c'], players: [] }) as unknown as GameState

describe('useComputerPlayer', () => {
  it('does not repeat a refused move at once, even when it had moved on before the refusal came', async () => {
    let refuse!: () => void
    const refusal = new Promise<boolean>((resolve) => (refuse = () => resolve(false)))
    const submit = vi.fn(() => refusal)
    const { rerender } = renderHook((state: GameState) => useComputerPlayer({ state, playerId: 'c', playing: true, submit, redo: vi.fn(), refresh, fail: vi.fn() }), { initialProps: at(4) })
    await waitFor(() => expect(submit).toHaveBeenCalledTimes(1))
    rerender(at(5))
    await waitFor(() => expect(submit).toHaveBeenCalledTimes(2))
    // The server refuses the first: both moves are dropped.
    refuse()
    rerender(at(4))
    await new Promise((resolve) => setTimeout(resolve, 700))
    expect(submit).toHaveBeenCalledTimes(2)
    // The game moves on some other way: it plays again.
    rerender(at(6))
    await waitFor(() => expect(submit).toHaveBeenCalledTimes(3))
  })

  it('thinks again after a refused or failed move, once the game was read again, and gives up after a few times', async () => {
    vi.useFakeTimers()
    try {
      const outcomes = [async () => false, async () => Promise.reject(new Error('lost'))]
      const submit = vi.fn(() => outcomes[(submit.mock.calls.length - 1) % 2]())
      refresh.mockClear()
      const { unmount } = renderHook(() => useComputerPlayer({ state: here, playerId: 'c', playing: true, submit, redo: vi.fn(), refresh, fail: vi.fn() }))
      await act(() => vi.advanceTimersByTimeAsync(500))
      expect(submit).toHaveBeenCalledTimes(1)
      expect(refresh).not.toHaveBeenCalled()
      for (const [i, ms] of RETRY_MS.entries()) {
        await act(() => vi.advanceTimersByTimeAsync(ms))
        await act(() => vi.advanceTimersByTimeAsync(500))
        expect(refresh).toHaveBeenCalledTimes(i + 1)
        expect(submit).toHaveBeenCalledTimes(i + 2)
      }
      await act(() => vi.advanceTimersByTimeAsync(600_000))
      expect(submit).toHaveBeenCalledTimes(RETRY_MS.length + 1)
      unmount()
    } finally {
      vi.useRealTimers()
    }
  })

  it('keeps its thought when others acting at the same time move, and thinks again if that made it illegal', async () => {
    for (const accepted of [true, false]) {
      Object.assign(rules, { accepted, thoughts: [] })
      const submit = vi.fn(async () => true)
      const { rerender, unmount } = renderHook((state: GameState) => useComputerPlayer({ state, playerId: 'c', playing: true, submit, redo: vi.fn(), refresh, fail: vi.fn() }), { initialProps: at(4) })
      rerender({ ...at(5), alongside: true } as GameState)
      await waitFor(() => expect(submit).toHaveBeenCalledTimes(1))
      expect(rules.thoughts).toEqual(accepted ? [4] : [4, 5])
      expect(submit).toHaveBeenCalledWith({ type: 'MOVE', playerId: 'c', at: accepted ? 4 : 5 }, expect.objectContaining({ playerId: 'c', historyLength: 5 }))
      unmount()
    }
  })

  it('lets the other computer players awaited think meanwhile, and uses those thoughts when their turn comes', async () => {
    Object.assign(rules, { accepted: true, thoughts: [] })
    const submit = vi.fn(async () => true)
    const { rerender } = renderHook(({ state, playerId }) => useComputerPlayer({ state, playerId, alongside: ['c', 'd'], playing: true, submit, redo: vi.fn(), refresh, fail: vi.fn() }), { initialProps: { state: at(4), playerId: 'c' } })
    await waitFor(() => expect(submit).toHaveBeenCalledTimes(1))
    expect(rules.thoughts).toEqual([4, 4])
    rules.thoughts = []
    rerender({ state: { ...at(5), alongside: true } as GameState, playerId: 'd' })
    await waitFor(() => expect(submit).toHaveBeenLastCalledWith({ type: 'MOVE', playerId: 'd', at: 4 }, expect.objectContaining({ playerId: 'd', historyLength: 5 })))
  })
})
