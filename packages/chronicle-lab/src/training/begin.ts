// The game a training round begins with, also for its replay in the page.
//
// Beside a room's options a round can ask for `fromAge`: a game that begins in
// a later age than the first, for what the first age never shows. Governments
// come up from age 2 on (Lior, 30 Dec 2026), and a game from age 1 spends most
// of its time getting there. The rules know no such option and need none:
// without Total History the first empire of a game may start in any age its
// card names (engine/start.ts `startAge`), and the others follow it. So a game
// from age 2 is close to one a room could play too. Three things see to it:
// - the deal (`beginGame`): like Total History's two empires of age 1, every
//   player first gets two that can start in that age, one of them able to begin
//   the game there, then random cards;
// - the first moves (`beginningIn`): the players don't bid those empires away,
//   and the first empire of the game is one of that age;
// - its level (`settled`): the empires after it start up to five levels behind,
//   so beside one on the first level of age 2 they would sit in the Dark age at
//   the end of age 1 for turns. It stands well inside its age instead, as the
//   leader of a game that came this far does. No rule does this, so whoever
//   plays the log back calls `settled` after each entry too.
import { arrange, newGame, testRandom } from '@game-platform/seven-ages/testing'
import { NEW_ROOM_OPTIONS, type GameState } from '@game-platform/seven-ages/rules'
import { cardById } from '../../../seven-ages/src/data/cards/index.ts'
import { firstLevelOf } from '../../../seven-ages/src/data/progress.ts'
import type { Round } from './types.ts'

export interface Beginning {
  players: number
  seed: number
  turns: number
  rulesVersion?: number
  options?: Round['options']
}

const agesOf = (card: number): number[] => (cardById(card).empire.startRule ? [] : cardById(card).empire.ages)

/** Whether a game begun with this empire begins in `age`: the first empire of a game takes the earliest age it has. */
const begins = (card: number, age: number) => agesOf(card).length > 0 && Math.min(...agesOf(card)) === age

/**
 * `options.endAfterTurn: 0` makes a game without a last turn that a round only cuts off (`cut`): the computer player reckons otherwise with a last turn in sight,
 * and in 30 turns of such games it kept empires for glory that never came, which it doesn't do in a full game (31 Dec 2026).
 */
export function beginGame({ players, seed, turns, rulesVersion, options = {} }: Beginning): GameState {
  const { fromAge, ...room } = options
  const s = newGame({ players, seed, rulesVersion, playMode: 'hotseat', options: { ...NEW_ROOM_OPTIONS, endAfterTurn: turns, ...room } })
  if (!fromAge) return s
  const age = Number(fromAge)
  if (room.totalHistory) throw new Error('Total History begins in age 1: leave it out of a round that begins later.')
  const roll = testRandom(seed ^ 0x5eed)
  return arrange(s, (g) => {
    const hands = Object.keys(g.players).sort().map((p) => g.players[p].hand)
    const sizes = hands.map((h) => h.length)
    const free = new Set(g.cardIds.filter((c) => ![...g.removed, ...g.table, ...g.discard].includes(c)))
    const deal = (hand: number[], fits: (card: number) => boolean) => {
      const from = [...free].filter(fits)
      if (!from.length) throw new Error(`There aren't enough empires of age ${age} for ${players} players.`)
      const card = from[roll() % from.length]
      free.delete(card)
      hand.push(card)
    }
    for (const hand of hands) hand.length = 0
    for (const hand of hands) deal(hand, (c) => begins(c, age))
    for (const hand of hands) deal(hand, (c) => agesOf(c).includes(age))
    hands.forEach((hand, i) => { while (hand.length < sizes[i]) deal(hand, () => true) })
  })
}

/**
 * The game as `me` thinks about it while a round that begins in `age` has no empire yet: bidding, their hand is what
 * they can spare; starting the first empire, it is the empires that begin the game in that age. Else the game itself.
 */
export function beginningIn(s: GameState, me: string, age: number): GameState {
  const g = s.game
  const keeps = Object.keys(g.empires).length || g.fallen.length ? null
    : g.step.kind === 'bid' ? (c: number) => !agesOf(c).includes(age)
    : g.step.kind === 'startEmpire' ? (c: number) => begins(c, age)
    : null
  if (!keeps || !g.players[me].hand.some(keeps)) return s
  return arrange(s, (x) => { x.players[me].hand = x.players[me].hand.filter(keeps) })
}

/** How far into its age the first empire stands: four of its seven levels on, so that most others start in it too. */
const AHEAD = 4

/** The game after a move, with the first empire of a round that begins in a later age brought well into that age. */
export function settled(s: GameState, options: Round['options']): GameState {
  const [first, ...others] = Object.values(s.game.empires)
  if (!options?.fromAge || !first || others.length || s.game.turn > 1 || s.game.fallen.length) return s
  const level = firstLevelOf(Number(options.fromAge)) + AHEAD
  return first.level >= level ? s : arrange(s, (g) => { g.empires[first.id].level = level })
}
