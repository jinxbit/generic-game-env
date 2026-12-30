// Total history (Option 1, 00.003): each player is dealt two empires that can
// begin a game in age 1. Rules version 64 (GameData.unconditionalGold,
// RULES.md AMBIG-260) leaves out those that need others on the map.

import { registerGame } from '@game-platform/sdk'
import { describe, expect, it } from 'vitest'
import { CE_CARDS } from '../data/cards/ce/index.ts'
import { cardById } from '../data/cards/index.ts'
import { startAge, startOptions } from '../engine/start.ts'
import { contextFor, gameDefinitionV63, NEW_ROOM_OPTIONS, type GameState } from '../rules.ts'
import { newGame, testRandom } from '../testing.ts'

const PIRATES_FREE_SUCCESSOR = [1098, 1099, 1162]
const options = { ...NEW_ROOM_OPTIONS, totalHistory: true, maxEmpires: 3 }
const deal = (seed: number, rulesVersion?: number) => newGame({ players: 5, playMode: 'hotseat', options, seed, rulesVersion })

/** The cards of a hand that could be the first empire of the game. */
const startable = (s: GameState, player: string) => {
  const ctx = contextFor(s, testRandomSource())
  return s.game.players[player].hand.filter((id) => 'age' in startAge(ctx, cardById(id)) && startOptions(ctx, cardById(id)).length > 0)
}
const testRandomSource = () => ({ next: testRandom(1) }) as never

describe('the deal with Total history', () => {
  it('gives every player at least two empires that can begin the game', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const s = deal(seed)
      for (const p of s.turnOrder) expect(startable(s, p).length, `${p}, seed ${seed}`).toBeGreaterThanOrEqual(2)
    }
  })

  it('deals the two from every gold empire that can start on an empty map, and no other', () => {
    const dealt = new Set<number>()
    for (let seed = 1; seed <= 200; seed++) for (const p of Object.values(deal(seed).game.players)) for (const c of p.hand.slice(0, 2)) dealt.add(c)
    const ctx = contextFor(deal(1), testRandomSource())
    const fit = CE_CARDS.filter((c) => c.empire.gold && 'age' in startAge(ctx, c) && startOptions(ctx, c).length > 0).map((c) => c.id)
    expect([...dealt].sort()).toEqual(fit.sort())
    expect(CE_CARDS.filter((c) => c.empire.gold && !fit.includes(c.id)).map((c) => c.id)).toEqual(PIRATES_FREE_SUCCESSOR)
  })

  it('stays as it was in a game started before version 64', () => {
    registerGame(gameDefinitionV63)
    const first = (v: number) => Array.from({ length: 200 }, (_, i) => Object.values(deal(i + 1, v).game.players).flatMap((p) => p.hand.slice(0, 2))).flat()
    expect(first(63).some((c) => PIRATES_FREE_SUCCESSOR.includes(c))).toBe(true)
    expect(first(64).some((c) => PIRATES_FREE_SUCCESSOR.includes(c))).toBe(false)
  })
})
