// Replay checkpoints (packages/sdk/src/replayCheckpoints.ts) on a real, long
// 7 Ages game: undo and redo replay from a saved state partway through rather
// than from genesis, because a full replay of a ~250-move game went past the
// Edge Runtime's CPU limit (a 500 on Undo, Lior 12 Dec 2026). The saving is
// only sound if a state as stored after a live move is exactly the state a
// replay from genesis reaches at that point, and if a checkpoint from a
// branch an undo abandoned is never used. Both are pinned here.

import { applyRedoAction, applyUndoAction, checkpointFits, replayActions, replayCheckpointOf, resolveHistory, type GameState as PlatformState } from '@game-platform/sdk'
import { describe, expect, it } from 'vitest'
import { simplestMove } from '../bots.ts'
import { newGame, play } from '../testing.ts'

function withoutHistory(state: PlatformState): string {
  const { actionHistory: _history, ...rest } = state
  return JSON.stringify(rest)
}

function undo(genesis: PlatformState, state: PlatformState, options?: Parameters<typeof applyUndoAction>[3]): PlatformState {
  const result = applyUndoAction(genesis, state, 'p1', options)
  if (!result.ok) throw new Error(result.error)
  return result.state
}

describe('replay checkpoints on a long 7 Ages game', () => {
  // ~160 moves with undos (some redone, some branched away from) along the way.
  const genesis = newGame({ players: 4 }) as PlatformState
  const liveCheckpoints: PlatformState[] = []
  let live = genesis
  for (let i = 0; i < 160 && live.status === 'active'; i++) {
    live = play(live as never, simplestMove(live as never, i % 3), i) as PlatformState
    if (i % 37 === 36) live = undo(genesis, live)
    if (i % 53 === 52) {
      live = undo(genesis, live)
      const redone = applyRedoAction(genesis, live, 'p2')
      if (!redone.ok) throw new Error(redone.error)
      live = redone.state
    }
    const checkpoint = replayCheckpointOf(live)
    if (checkpoint) liveCheckpoints.push(checkpoint)
  }
  const effective = resolveHistory(live.actionHistory).effective

  it('keeps a checkpoint at every 20th effective entry a live move reaches', () => {
    expect(effective.length).toBeGreaterThan(100)
    expect(liveCheckpoints.length).toBeGreaterThanOrEqual(5)
    for (const c of liveCheckpoints) expect(c.actionHistory.length % 20).toBe(0)
  })

  it('a state as stored after a live move is the state a replay from genesis reaches there', () => {
    const passed = new Map<number, PlatformState>()
    replayActions(genesis, live.actionHistory, { onCheckpoint: (c) => passed.set(c.actionHistory.length, c) })
    const fitting = liveCheckpoints.filter((c) => checkpointFits(c, effective))
    expect(fitting.length).toBeGreaterThan(0)
    for (const c of fitting) expect(JSON.stringify(c)).toBe(JSON.stringify(passed.get(c.actionHistory.length)))
  })

  it('replays from any checkpoint kept along the way to the same state as from genesis', () => {
    const full = replayActions(genesis, live.actionHistory)
    for (const c of liveCheckpoints) expect(withoutHistory(replayActions(genesis, live.actionHistory, { from: c }))).toBe(withoutHistory(full))
  })

  it('ignores a checkpoint from a branch an undo abandoned', () => {
    const full = replayActions(genesis, live.actionHistory)
    const fitting = liveCheckpoints.filter((c) => checkpointFits(c, effective)).at(-1)!
    // The same position reached by another move: its last entry differs. Its
    // state is marked so a replay that used it would show.
    const history = fitting.actionHistory
    const otherBranch = { ...fitting, turn: -1, actionHistory: [...history.slice(0, -1), { ...history.at(-1)!, timestamp: '1999-01-01T00:00:00.000Z' }] }
    expect(checkpointFits(otherBranch, effective)).toBe(false)
    expect(withoutHistory(replayActions(genesis, live.actionHistory, { from: otherBranch }))).toBe(withoutHistory(full))
    // The control: the same marked state on the right branch is used.
    expect(replayActions(genesis, fitting.actionHistory, { from: { ...fitting, turn: -1 } }).turn).toBe(-1)
  })

  it('undoes from a checkpoint to exactly what undoing from genesis gives, step after step', () => {
    let fromGenesis = live
    let fromCheckpoint = live
    for (let step = 0; step < 30; step++) {
      const best = [...liveCheckpoints].reverse().find((c) => checkpointFits(c, resolveHistory([...fromCheckpoint.actionHistory]).effective.slice(0, -1)))
      fromGenesis = undo(genesis, fromGenesis)
      fromCheckpoint = undo(genesis, fromCheckpoint, { from: best ?? null })
      expect(withoutHistory(fromCheckpoint)).toBe(withoutHistory(fromGenesis))
      expect(fromCheckpoint.actionHistory.length).toBe(fromGenesis.actionHistory.length)
    }
  })

  it('a checkpoint that does not fit is never used, even when it is further along', () => {
    const furthest = liveCheckpoints.at(-1)!
    // Undo back below it: the checkpoint is now ahead of the effective history.
    let state = live
    while (resolveHistory(state.actionHistory).effective.length >= furthest.actionHistory.length) state = undo(genesis, state)
    expect(withoutHistory(replayActions(genesis, state.actionHistory, { from: furthest }))).toBe(withoutHistory(replayActions(genesis, state.actionHistory)))
  })
})
