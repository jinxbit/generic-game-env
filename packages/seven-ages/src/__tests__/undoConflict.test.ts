// One Undo takes back one decision in a conflict (Lior 2026-12-13: "when
// undoing inside combat after committing units, it takes several undo
// presses to go back"). Both sides' secret commitments of a round are one
// decision to undo: the second one resolves the round, so undoing it alone
// only showed "waiting on the other side" again. The count is kept on the
// UNDO_ACTION (`steps`), so an Undo logged before this still takes back one
// entry on replay.

import { applyRedoAction, applyUndoAction, replayActions, resolveHistory, undoSteps, type GameState as PlatformState, type LoggedAction } from '@game-platform/sdk'
import { describe, expect, it } from 'vitest'
import { simplestMove } from '../bots.ts'
import { gameDefinition, type GameState } from '../rules.ts'
import { play, scenarioGame } from '../testing.ts'

const genesis = scenarioGame('conflict', { players: 2 })

/** Plays simple moves from genesis until `stop` says so. */
function until(stop: (s: GameState) => boolean): GameState {
  let s = genesis
  for (let i = 0; i < 400 && s.status === 'active'; i++) {
    if (stop(s)) return s
    s = play(s, simplestMove(s, 1), 1000 + i)
  }
  throw new Error('never got there')
}

const inCommit = (s: GameState) => s.game.step.kind === 'conflicts' && s.game.step.conflict?.sub === 'commit'
const noneReady = (s: GameState) => inCommit(s) && s.game.step.kind === 'conflicts' && !s.game.step.conflict!.active.ready && !s.game.step.conflict!.defender.ready

function withoutHistory(state: PlatformState): string {
  const { actionHistory: _history, ...rest } = state
  return JSON.stringify(rest)
}

function undo(state: PlatformState): PlatformState {
  const result = applyUndoAction(genesis as PlatformState, state, null)
  if (!result.ok) throw new Error(result.error)
  return result.state
}

describe('undo in a conflict', () => {
  const before = until(noneReady)
  const first = play(before, simplestMove(before, 1), 1)
  const both = play(first, simplestMove(first, 1), 2)

  it('reaches a round where both sides commit', () => {
    expect(first.actionHistory.at(-1)!.action.type).toBe('COMMIT')
    expect(both.actionHistory.at(-1)!.action.type).toBe('COMMIT')
    expect(both.game.secrets).toBeDefined()
  })

  it('takes back both commitments of a resolved round with one press', () => {
    expect(undoSteps(both as PlatformState)).toBe(2)
    const undone = undo(both as PlatformState)
    expect(undone.actionHistory.at(-1)!.action).toMatchObject({ type: 'UNDO_ACTION', steps: 2 })
    expect(withoutHistory(undone)).toBe(withoutHistory(before as PlatformState))
  })

  it('brings both back with one Redo', () => {
    const redone = applyRedoAction(genesis as PlatformState, undo(both as PlatformState), null)
    if (!redone.ok) throw new Error(redone.error)
    expect(redone.state.actionHistory.at(-1)!.action).toMatchObject({ type: 'REDO_ACTION', steps: 2 })
    expect(withoutHistory(redone.state)).toBe(withoutHistory(both as PlatformState))
    expect(resolveHistory(redone.state.actionHistory).canRedo).toBe(false)
  })

  it('takes back a lone commitment with one press, as before', () => {
    expect(undoSteps(first as PlatformState)).toBe(1)
    const undone = undo(first as PlatformState)
    expect((undone.actionHistory.at(-1)!.action as { steps?: number }).steps).toBeUndefined()
    expect(withoutHistory(undone)).toBe(withoutHistory(before as PlatformState))
  })

  it('replays an Undo logged without steps as one entry, so old games are unchanged', () => {
    const old: LoggedAction = { action: { type: 'UNDO_ACTION', playerId: null }, turn: both.turn, timestamp: '' }
    const replayed = replayActions(genesis as PlatformState, [...both.actionHistory, old])
    expect(withoutHistory(replayed)).toBe(withoutHistory(first as PlatformState))
  })

  it('groups only commitments of the same round, and passes in a card window', () => {
    const entry = (action: unknown): LoggedAction => ({ action: action as LoggedAction['action'], turn: 1, timestamp: '' })
    const together = gameDefinition.undoTogether!
    expect(together(entry({ type: 'COMMIT', playerId: 'a', prompt: 3 }), entry({ type: 'COMMIT', playerId: 'b', prompt: 3 }))).toBe(true)
    expect(together(entry({ type: 'COMMIT', playerId: 'a', prompt: 3 }), entry({ type: 'COMMIT', playerId: 'b', prompt: 4 }))).toBe(false)
    expect(together(entry({ type: 'PASS_WINDOW', playerId: 'a' }), entry({ type: 'PASS_WINDOW', playerId: 'b' }))).toBe(true)
    expect(together(entry({ type: 'PASS_WINDOW', playerId: 'a' }), entry({ type: 'COMMIT', playerId: 'b', prompt: 3 }))).toBe(false)
    expect(together(entry({ type: 'MOVES', playerId: 'a' }), entry({ type: 'MOVES', playerId: 'a' }))).toBe(false)
  })
})
