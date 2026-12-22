// A room started under rules version 14 takes on later rules from a turn on
// (options tighterAsksFromTurn, loneCommitFromTurn, tidyEndsFromTurn and
// exactCardsFromTurn, set by hand in a running game): the turns before replay as they were, and the game
// goes on, replays and undoes across the change.

import { applyUndoAction, registerGame, replayActions } from '@game-platform/sdk'
import { describe, expect, it } from 'vitest'
import { simplestMove } from '../bots.ts'
import { gameDefinitionV14, type GameState } from '../rules.ts'
import { newGame, play, withoutTimestamps } from '../testing.ts'
import type { GameOptions } from '../types.ts'

registerGame(gameDefinitionV14)

const FROM = 3
const later: Partial<GameOptions> = { tighterAsksFromTurn: FROM, loneCommitFromTurn: FROM, tidyEndsFromTurn: FROM, exactCardsFromTurn: FROM }
const start = (options: Partial<GameOptions>) => newGame({ players: 3, rulesVersion: 14, playMode: 'hotseat', seed: 4, options })

/** The bot's game up to the start of `turn`, every state kept. */
function playTo(genesis: GameState, turn: number): GameState[] {
  const states = [genesis]
  for (let i = 0; i < 3000 && states[i].game.turn < turn && states[i].status === 'active'; i++) states.push(play(states[i], simplestMove(states[i], 4), 4000 + i))
  expect(states[states.length - 1].game.turn).toBe(turn)
  return states
}

const flags = (s: GameState) => [s.game.tighterAsks, s.game.loneCommit, s.game.tidyEnds, s.game.exactCards]

describe('later rules from a turn on', () => {
  const states = playTo(start(later), FROM + 2)

  it('switches them on as that turn begins, and changes nothing before it', () => {
    const plain = playTo(start({}), FROM)
    const change = states.findIndex((s) => s.game.turn === FROM)
    expect(change).toBe(plain.length - 1)
    for (let i = 0; i < change; i++) {
      expect(flags(states[i])).toEqual([undefined, undefined, undefined, undefined])
      expect(withoutTimestamps({ ...states[i], options: null } as unknown as GameState)).toEqual(withoutTimestamps({ ...plain[i], options: null } as unknown as GameState))
    }
    for (const s of states.slice(change)) expect(flags(s)).toEqual([true, true, true, true])
    expect(flags(plain[plain.length - 1])).toEqual([undefined, undefined, undefined, undefined])
  }, 60_000)

  it('replays to the same state, and undoes back across the change', () => {
    const genesis = states[0]
    const last = states[states.length - 1]
    expect(withoutTimestamps(replayActions(genesis, last.actionHistory) as GameState)).toEqual(withoutTimestamps(last))

    const change = states.findIndex((s) => s.game.turn === FROM)
    let s = states[change + 1]
    for (let i = 0; i < 3; i++) {
      const undone = applyUndoAction(genesis, s, null)
      if (!undone.ok) throw new Error(undone.error)
      s = undone.state as GameState
    }
    expect(s.game.turn).toBe(FROM - 1)
    expect(flags(s)).toEqual([undefined, undefined, undefined, undefined])
  }, 60_000)
})
