import type { GameState } from '@game-platform/sdk'
import { describe, expect, it } from 'vitest'
import { isLateMove, movePosition } from '../movePosition'

const state = (pendingPlayerIds: string[], ...moves: [string, string?][]) =>
  ({ status: 'active', players: [], pendingPlayerIds, actionHistory: moves.map(([playerId, type = 'MOVE']) => ({ action: { type, playerId } })) }) as unknown as GameState
const late = (made: GameState, now: GameState) => isLateMove(now.actionHistory, movePosition(made, 'c'))

describe('isLateMove', () => {
  it('takes a move at the position it was made for', () => {
    expect(late(state(['c'], ['a']), state(['c'], ['a']))).toBe(false)
  })

  it('refuses it once the same player has moved, however many were to act', () => {
    for (const pending of [['c'], ['a', 'c']]) expect(late(state(pending, ['a']), state(['c'], ['a'], ['c']))).toBe(true)
  })

  it('takes it after others who were to act at the same time, and refuses it after anyone else', () => {
    expect(late(state(['a', 'c']), state(['c'], ['a']))).toBe(false)
    expect(late(state(['c']), state(['c'], ['a']))).toBe(true)
  })

  it('refuses it after an undo or a redo, whoever pressed it', () => {
    for (const type of ['UNDO_ACTION', 'REDO_ACTION']) expect(late(state(['a', 'c'], ['a']), state(['a', 'c'], ['a'], ['a', type]))).toBe(true)
  })

  it('never refuses a move that names no position', () => {
    expect(isLateMove(state(['c'], ['c']).actionHistory, undefined)).toBe(false)
  })
})
