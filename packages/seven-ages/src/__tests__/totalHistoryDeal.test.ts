// Total history (Option 1, 00.003): each player is dealt two empires that can
// begin a game in age 1. Rules version 64 (GameData.unconditionalGold,
// RULES.md AMBIG-260) leaves out those that need others on the map. Version 67
// (GameData.twoAge1Cards, AMBIG-320) deals no age 1 card beside the two.

import { registerGame } from '@game-platform/sdk'
import { describe, expect, it } from 'vitest'
import { CE_CARDS } from '../data/cards/ce/index.ts'
import { cardById } from '../data/cards/index.ts'
import { startAge, startOptions } from '../engine/start.ts'
import { contextFor, gameDefinitionV63, gameDefinitionV66, NEW_ROOM_OPTIONS, type GameState } from '../rules.ts'
import { newGame, play, testRandom } from '../testing.ts'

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

  const age1 = (hand: number[]) => hand.filter((c) => cardById(c).empire.ages.includes(1)).length
  const hands = (s: GameState) => Object.values(s.game.players).map((p) => p.hand)

  it('gives every player two age 1 cards and no more', () => {
    for (const extra of [{}, { enhancedStart: true }, { firstPlayerStarts: true }]) {
      for (let seed = 1; seed <= 100; seed++) {
        const s = newGame({ players: 5, playMode: 'hotseat', options: { ...options, ...extra }, seed })
        expect(hands(s).map(age1), `seed ${seed}`).toEqual([2, 2, 2, 2, 2])
      }
    }
  })

  it('still deals age 2 cards that may start in age 1 under a condition', () => {
    const dealt = new Set(Array.from({ length: 200 }, (_, i) => hands(deal(i + 1)).flat()).flat())
    expect(dealt.has(1012)).toBe(true) // Romans: 2 (& 1 if the Etruscans are in play)
  })

  it('keeps to the two when a redemption refills the hand', () => {
    for (let seed = 1; seed <= 50; seed++) {
      let s = newGame({ players: 3, playMode: 'hotseat', options: { ...options, redemption: true }, seed })
      const player = s.turnOrder[0]
      s = play(s, { type: 'REDEEM', playerId: player, discard: s.game.players[player].hand.slice(2) }, seed)
      expect(age1(s.game.players[player].hand), `seed ${seed}`).toBe(2)
    }
  })

  it('could deal more than two before version 67', () => {
    registerGame(gameDefinitionV66)
    expect(Array.from({ length: 50 }, (_, i) => hands(deal(i + 1, 66))).flat().some((h) => age1(h) > 2)).toBe(true)
  })
})
