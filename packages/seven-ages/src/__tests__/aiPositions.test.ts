// Moves of the computer player that somebody found silly, each kept as the
// position it was made in (fixtures/positions, only the moves that lead there)
// with what a sensible player would see to. A cause counts as fixed once its
// position is played well here (Lior, 29 Dec 2026). What is checked is what the
// move comes to, not one exact move: there is often more than one good one.

import { createNewGame } from '@game-platform/sdk'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { chooseMove } from '../ai/player.ts'
import { WEIGHTS } from '../ai/weights.ts'
import { gameDefinition, type GameState } from '../rules.ts'
import { play } from '../testing.ts'
import type { GameAction } from '../types.ts'
import aryans from './fixtures/positions/aryans-guerillas.json' with { type: 'json' }

interface Position { rulesVersion: number; options: object; setupRandom: number[]; players: string[]; actions: object[] }

/** The position a saved list of moves leads to. */
function reached(p: Position): GameState {
  const start = createNewGame({
    gameId: 'position',
    gameType: gameDefinition.id,
    rulesVersion: p.rulesVersion,
    playMode: 'hotseat',
    players: p.players.map((id) => ({ id, authUserId: null, displayName: id, color: '#888888' })),
    options: p.options,
    setupRandom: p.setupRandom,
  }) as GameState
  return p.actions.reduce<GameState>((s, a) => play(s, a as GameAction, 0), start)
}

/** The computer player carries out the action that is under way, and the position after it. */
function carriedOut(s: GameState, player: string): GameState {
  const { kind } = s.game.step
  for (let i = 0; i < 20 && s.game.step.kind === kind; i++) s = play(s, chooseMove(s, player), i)
  return s
}
/** Units of an empire by area. */
const standing = (s: GameState, name: string): Record<string, number> => {
  const out: Record<string, number> = {}
  for (const u of Object.values(s.game.units)) if (u.empireId !== 'kingdom' && s.game.empires[u.empireId]?.name === name) out[u.area] = (out[u.area] ?? 0) + 1
  return out
}

/** The way it is meant to play now, whatever is on by default. */
const PLAYING = { greedy: 1, relay: 1, won: 1, settle: 1, fed: 1, beside: 1 }
const before = { ...WEIGHTS }
beforeEach(() => void Object.assign(WEIGHTS, PLAYING))
afterEach(() => void Object.assign(WEIGHTS, before))

describe('positions the computer player once played badly', () => {
  // Lior's game, turn 2: five Spears in Oxiana, Guerillas in play, five Spears of the Xia across the river. The Aryans score only in India: at first all
  // five marched off one by one and Guerillas took them all, then two and two were left, each too few against the Xia.
  it('the Aryans reach India together', () => {
    const s = reached(aryans)
    expect(standing(s, 'Aryans')).toEqual({ oxiana: 5 })
    const units = standing(carriedOut(s, 'p3'), 'Aryans')
    expect(units.bihar).toBeGreaterThanOrEqual(3)
    expect(Object.values(units).reduce((a, b) => a + b, 0)).toBe(4)
  })
})
