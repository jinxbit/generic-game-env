import { renderHook, waitFor } from '@testing-library/react'
import type { GameState } from '@game-platform/sdk'
import { describe, expect, it, vi } from 'vitest'

vi.mock('../../lib/computerPlayers', () => ({ redoesOwnMove: () => false, thinkOfMove: async (state: GameState) => ({ type: 'MOVE', playerId: 'c', at: state.actionHistory.length }) }))
const { useComputerPlayer } = await import('../useComputerPlayer')

const at = (moves: number) => ({ gameId: 'g', actionHistory: Array(moves).fill({}) }) as unknown as GameState

describe('useComputerPlayer', () => {
  it('does not repeat a refused move, even when it had moved on before the refusal came', async () => {
    const submit = vi.fn(async () => {})
    const { rerender } = renderHook((state: GameState) => useComputerPlayer({ state, playerId: 'c', playing: true, submit, redo: vi.fn(), fail: vi.fn() }), { initialProps: at(4) })
    await waitFor(() => expect(submit).toHaveBeenCalledTimes(1))
    rerender(at(5))
    await waitFor(() => expect(submit).toHaveBeenCalledTimes(2))
    // The server refuses the first: both moves are dropped.
    rerender(at(4))
    await new Promise((resolve) => setTimeout(resolve, 700))
    expect(submit).toHaveBeenCalledTimes(2)
    // The game moves on some other way: it plays again.
    rerender(at(6))
    await waitFor(() => expect(submit).toHaveBeenCalledTimes(3))
  })
})
