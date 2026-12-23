// The past handed to a full-window game (PlatformSlots.pastStates): replayed
// from the log, or folded from a redacted viewer's own patches, each ending
// on the state the viewer has now.

import { applyUndoAction, recordEntryViews, resolveHistory, viewerEntry, viewOf, type GameState } from '@game-platform/sdk'
import type { PastStates } from '@game-platform/sdk/ui'
import { newGame, play, simplestMove } from '@game-platform/seven-ages/testing'
import { describe, expect, it } from 'vitest'
import { replayedPast, viewLogPast } from '../pastStates'

function walk(past: PastStates): GameState {
  return past.steps.reduce(past.next, past.start)
}

const withoutLog = ({ actionHistory: _log, ...rest }: GameState) => rest

/** A short game with a move undone, each entry recording its viewers' patches as the server does. */
function game(hidden: boolean): { genesis: GameState; state: GameState } {
  const genesis = newGame({ players: 3, hiddenInformationEnabled: hidden }) as GameState
  let state = genesis
  for (let i = 0; i < 60; i++) {
    let next = play(state as never, simplestMove(state as never, i % 3), i) as GameState
    next = recordEntryViews(state, next)
    state = next
    if (i === 40) {
      const r = applyUndoAction(genesis, state, 'p1')
      if (!r.ok) throw new Error(r.error)
      state = recordEntryViews(state, r.state)
    }
  }
  return { genesis, state }
}

describe('the past as steps', () => {
  it('replays the moves in effect to the state now', () => {
    const { genesis, state } = game(false)
    const past = replayedPast(genesis, state.actionHistory)
    expect(past.steps.length).toBe(resolveHistory(state.actionHistory).effective.length)
    expect(withoutLog(walk(past))).toEqual(withoutLog(state))
  })

  it('folds a redacted viewer’s patches to the view they have now, marking what was undone', () => {
    const { genesis, state } = game(true)
    const past = viewLogPast({ genesisView: viewOf(genesis, 'p2'), entries: state.actionHistory.map((e) => viewerEntry(e, state, 'p2')) })
    expect(withoutLog(walk(past))).toEqual(viewOf(state, 'p2'))
    expect(past.steps.length).toBe(state.actionHistory.length)
    expect(past.steps.filter((s) => !s.inEffect).length).toBe(2)
  })
})
