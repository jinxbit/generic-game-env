// Whole games played by the test bot (bots.ts), checking the invariants the
// platform relies on: every state replays to the same thing, pendingPlayerIds
// names who may act, and games finish. FG-0 in TEST_PLAN.md.

import { replayActions } from '@game-platform/sdk'
import { describe, expect, it } from 'vitest'
import { simplestMove } from '../bots.ts'
import { gameDefinition, type GameState } from '../rules.ts'
import { newGame, play, withoutTimestamps } from '../testing.ts'
import type { GameOptions } from '../types.ts'

function playOut(state: GameState, maxActions: number, seed: number): GameState {
  let s = state
  for (let i = 0; i < maxActions && s.status === 'active'; i++) {
    const a = simplestMove(s, seed)
    expect(s.pendingPlayerIds).toContain(a.playerId)
    s = play(s, a, seed * 1000 + i)
  }
  return s
}

const CONFIGS: [string, Partial<GameOptions>][] = [
  ['core rules', { endAfterTurn: 4 }],
  ['every option', { endAfterTurn: 4, totalHistory: true, redemption: true, enhancedStart: true, enhancedPlay: true, pursuit: true, technology: true, takeThat: 'on', cadencedProgress: true, neutralKingdoms: true, deusVult: true, marines: true, hocking: true, artefactEffects: true }],
  ['secret victory, quick conflict', { endAfterTurn: 3, secretVictory: true, quickConflict: true }],
]

describe('FG-0 whole games (bot)', () => {
  for (const [label, options] of CONFIGS) {
    for (const players of [2, 4]) {
      it(`${label}, ${players} players`, () => {
        const start = newGame({ players, options, seed: players })
        const end = playOut(start, 3000, players)
        expect(end.status).toBe('completed')
        expect(end.winnerPlayerIds.length).toBeGreaterThan(0)
        const replayed = replayActions(start, end.actionHistory)
        expect(withoutTimestamps(replayed)).toEqual(withoutTimestamps(end))
        expect(end.game.chronicle.length).toBeGreaterThan(3)
        void gameDefinition
      })
    }
  }
})
