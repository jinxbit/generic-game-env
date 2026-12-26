// Specials that count in a trade: what the winner or the loser gets for it,
// a second trade, and glory for trades.

import { cardById } from '../../src/data/cards/index.ts'
import { UNIT_TYPE } from '../../src/engine/query.ts'
import type { GameState } from '../../src/rules.ts'
import { by, cardId, check, flip, gainsGlory, gainsLevels, gainsMoney, Name, ownerOf, play, putUp, refuse, settle, tradeWith, until, world, type Check, type EffectCase, type EmpireSpec, type ScriptStep, type Seat, type WorldSpec } from '../kit.ts'
import { actionOver, empire, nameOf } from './parts.ts'

/** Cards by their value, none of which has an event for a trade. */
const WORTH: Record<number, number> = { 0: 164, 1: 131, 2: 158, 3: 153, 4: 139, 5: 154 }
const SECOND: Record<number, number> = { 0: 119, 1: 146, 2: 150, 3: 152, 4: 140, 5: 141 }
const inHand = (seat: Seat, n: number) => check(`${Name(seat)}’s player holds ${n} card${n === 1 ? '' : 's'}`, (s) => s.game.players[ownerOf(s.game, seat)].hand.length, n)
const comesTo = (seat: Seat, n: number) => check(`${Name(seat)}’s trade comes to ${n}`, (s) => (s.game.chronicle.findLast((x) => x.kind === 'trade')?.data?.values as Record<string, number> | undefined)?.[seat], n)
const trades = (n: number) => (s: GameState) => s.game.chronicle.filter((x) => x.kind === 'trade').length >= n
/** How a number on a card reads. */
const signed = (n: number) => (n < 0 ? `−${-n}` : `+${n}`)

interface Trade {
  id: string
  no: number
  covers: string[]
  title: string
  age: number
  /** What each puts up, by value. */
  cards: [red: number, blue: number]
  red?: Partial<EmpireSpec>
  blue?: Partial<EmpireSpec>
  /** Who starts it (default Red). */
  by?: Seat
  say: string
  checks: Check[]
  more?: Partial<WorldSpec>
}

/** One trade between Red, with the card, and Blue, a card each, played out. */
const trade = (o: Trade): EffectCase => {
  const starter = o.by ?? 'red'
  const tr = cardById(1000 + o.no).empire.trade
  return {
    id: o.id,
    title: `${nameOf(o.no)}: ${o.title}`,
    covers: o.covers,
    start: () => world({ red: empire(o.no, { areas: ['rome'], age: o.age, capital: undefined, ...o.red }), blue: { areas: ['apulia'], age: o.age, ...o.blue }, green: { areas: ['tasmania'], age: o.age }, markers: [[starter, 'trade'], ['green', 'civilise']], hands: { red: [WORTH[o.cards[0]]], blue: [SECOND[o.cards[1]]] }, ...o.more }),
    script: [
      play(`${Name(starter)} trades. Red, the ${nameOf(o.no)}, has a trade number of ${signed(tr)}, Blue of +0.`, flip(starter, 'trade')),
      play(`${Name(starter)} and ${starter === 'red' ? 'Blue' : 'Red'} trade.`, tradeWith(starter, starter === 'red' ? 'blue' : 'red')),
      play(`Red puts up a card worth ${o.cards[0]}.`, putUp('red', cardId(WORTH[o.cards[0]]))),
      play(`Blue puts up a card worth ${o.cards[1]}.`, putUp('blue', cardId(SECOND[o.cards[1]]))),
      until(o.say, trades(1), ...o.checks),
    ],
  }
}

/** Glory for each trade it wins, and none for one it doesn't. */
const wins = (no: number, k: number, age: number, glory: number): EffectCase[] => {
  const tr = cardById(1000 + no).empire.trade
  return [
    trade({ id: `E${no}-${k}a`, no, covers: [`E${no}-${k}`], title: `${glory} glory for a trade it starts and wins`, age, cards: [4, 1], say: `Red wins, ${4 + tr} to 1.`, checks: [comesTo('red', 4 + tr), gainsGlory('red', glory), gainsGlory('blue', 0)] }),
    trade({ id: `E${no}-${k}b`, no, covers: [`E${no}-${k}`], title: `${glory} glory for a trade another starts and it wins`, age, by: 'blue', cards: [4, 1], say: `Red wins, ${4 + tr} to 1.`, checks: [gainsGlory('red', glory), gainsGlory('blue', 0)] }),
    trade({ id: `E${no}-${k}c`, no, covers: [`E${no}-${k}`], title: 'no glory for a tie', age, cards: [2, 2 + tr], say: `A tie, ${2 + tr} to ${2 + tr}.`, checks: [comesTo('red', 2 + tr), comesTo('blue', 2 + tr), gainsGlory('red', 0)] }),
  ]
}

/** A second trade in the same action (cards 43 and 62). */
const twice = (no: number, age: number): EffectCase => ({
  id: `E${no}-3a`,
  title: `${nameOf(no)}: a second trade`,
  covers: [`E${no}-3`],
  start: () => world({ red: empire(no, { areas: ['rome'], age }), blue: { areas: ['epirus'], age }, green: { areas: ['carthage'], age }, markers: [['red', 'trade'], ['green', 'civilise']], hands: { red: [WORTH[3], WORTH[4]], blue: [SECOND[2]], green: [SECOND[1]] } }),
  script: [
    play(`Red, the ${nameOf(no)}, trades.`, flip('red', 'trade')),
    ...oneTrade('blue', 3, 2, 1),
    ...oneTrade('green', 4, 1, 2),
    check2,
  ],
})
const oneTrade = (partner: Seat, mine: number, theirs: number, nth: number): ScriptStep[] => [
  play(`${nth === 1 ? 'First' : 'Then'} with ${Name(partner)}.`, tradeWith('red', partner)),
  play(`Red puts up a card worth ${mine}.`, putUp('red', cardId(WORTH[mine]))),
  play(`${Name(partner)} puts up a card worth ${theirs}.`, putUp(partner, cardId(SECOND[theirs]))),
  until(`Red wins and gains 2 levels${nth === 1 ? '; it may trade again' : ''}.`, trades(nth), gainsLevels('red', 2)),
]
const check2: ScriptStep = until('There is no third trade.', (s) => s.game.step.kind !== 'trade', check('Red’s Trade & progress is over', (s) => s.game.step.kind === 'tradePartner', false))

const swap = (seat: Seat, n: number) =>
  by(seat, (s) => ({ type: 'TRADE_SETTLE', gift: 0, cavalrySwap: Object.values(s.game.units).filter((u) => u.empireId === seat && UNIT_TYPE[u.type].cls === 'cavalry').slice(0, n).map((u) => u.id) }))
const riders = (seat: Seat, area: string, n: number) => check(`${Name(seat)} has ${n} Lt. horse in ${area === 'numidia' ? 'Numidia' : 'Carthage'}`, (s) => Object.values(s.game.units).filter((u) => u.empireId === seat && u.area === area && u.type === 'ltHorse').length, n)

export const cases: EffectCase[] = [
  // ------------------------------------------------------------ keeping the cards
  trade({ id: 'E27-2a', no: 27, covers: ['E27-2'], title: 'all the cards of a trade it loses', age: 4, cards: [2, 3], say: 'Red loses, 1 to 3, and keeps both cards.', checks: [comesTo('red', 1), inHand('red', 2), inHand('blue', 0)] }),
  trade({ id: 'E27-2b', no: 27, covers: ['E27-2'], title: 'all the cards of a trade another starts and it loses', age: 4, by: 'blue', cards: [2, 3], say: 'Red loses, 1 to 3, and keeps both cards.', checks: [inHand('red', 2), inHand('blue', 0)] }),
  trade({ id: 'E27-3a', no: 27, covers: ['E27-3'], title: 'the cards change hands after a tie', age: 4, cards: [3, 2], say: 'A tie, 2 to 2: the cards change hands.', checks: [comesTo('red', 2), comesTo('blue', 2), inHand('red', 1), inHand('blue', 1)] }),
  trade({ id: 'E97-1a', no: 97, covers: ['E97-1'], title: 'all the cards of a trade it loses', age: 1, cards: [2, 3], say: 'Red loses, 2 to 3, and keeps both cards.', checks: [comesTo('red', 2), inHand('red', 2), inHand('blue', 0)] }),
  trade({ id: 'E97-2a', no: 97, covers: ['E97-2'], title: 'the cards change hands after a tie', age: 1, cards: [3, 3], say: 'A tie, 3 to 3: the cards change hands.', checks: [inHand('red', 1), inHand('blue', 1)] }),
  // ------------------------------------------------------------ money for the winner
  trade({ id: 'E82-3a', no: 82, covers: ['E82-3'], title: 'the difference for a trade it wins', age: 3, cards: [5, 1], say: 'Red wins, 5 to 1, and earns the 4 between them.', checks: [gainsLevels('red', 2), gainsMoney('red', 4)] }),
  trade({ id: 'E85-1a', no: 85, covers: ['E85-1'], title: 'the difference for a trade it wins', age: 3, cards: [4, 1], say: 'Red wins, 4 to 1, and earns the 3 between them.', checks: [gainsLevels('red', 2), gainsMoney('red', 3)] }),
  trade({ id: 'E85-1b', no: 85, covers: ['E85-1'], title: 'the difference for a trade another starts', age: 3, by: 'blue', cards: [5, 0], say: 'Red wins, 5 to 0, and earns the 5 between them.', checks: [gainsLevels('red', 1), gainsMoney('red', 5)] }),
  trade({ id: 'E85-2a', no: 85, covers: ['E85-2'], title: 'nothing for a tie', age: 3, cards: [3, 3], say: 'A tie, 3 to 3.', checks: [gainsLevels('red', 1), gainsMoney('red', 0)] }),
  trade({ id: 'E92-5a', no: 92, covers: ['E92-5'], title: 'the other’s card in money for a trade it wins', age: 2, cards: [4, 3], say: 'Red wins, 5 to 3, and earns 3, the value of Blue’s card.', checks: [comesTo('red', 5), gainsLevels('red', 2), gainsMoney('red', 3)] }),
  trade({ id: 'E92-6a', no: 92, covers: ['E92-6'], title: 'nothing for a tie', age: 2, cards: [2, 3], say: 'A tie, 3 to 3.', checks: [comesTo('red', 3), gainsLevels('red', 1), gainsMoney('red', 0)] }),
  // ------------------------------------------------------------ the fort of the homeland
  trade({ id: 'E42-1a', no: 42, covers: ['E42-1'], title: 'a fort in its homeland counts 1', age: 3, red: { areas: ['rome'], homeland: 'rome', forts: ['rome'] }, cards: [3, 1], say: 'Red’s homeland has a fort: 3, less 1, and 1 more.', checks: [comesTo('red', 3)] }),
  trade({ id: 'E42-1b', no: 42, covers: ['E42-1'], title: 'a fort elsewhere doesn’t', age: 3, red: { areas: ['rome', 'cisalpine'], homeland: 'rome', forts: ['cisalpine'] }, cards: [3, 1], say: 'Red has a fort, but not in its homeland: 3, less 1.', checks: [comesTo('red', 2)] }),
  // ------------------------------------------------------------ trading twice
  twice(43, 3),
  twice(62, 2),
  // ------------------------------------------------------------ glory
  ...wins(42, 2, 3, 2),
  ...wins(45, 3, 3, 1),
  ...wins(52, 3, 2, 1),
  ...wins(118, 3, 2, 1),
  ...wins(140, 4, 6, 2),
  ...wins(159, 2, 4, 1),
  ...wins(163, 4, 1, 1),
  trade({ id: 'E31-5a', no: 31, covers: ['E31-5'], title: 'glory for beating a more advanced empire', age: 3, blue: { level: 23 }, cards: [4, 1], say: 'Red wins against Blue, which is more advanced.', checks: [gainsGlory('red', 1)] }),
  trade({ id: 'E31-5b', no: 31, covers: ['E31-5'], title: 'no glory for beating another', age: 3, cards: [4, 1], say: 'Red wins against Blue, which is as advanced.', checks: [gainsGlory('red', 0)] }),
  trade({ id: 'E67-2a', no: 67, covers: ['E67-2'], title: 'glory for each level', age: 3, blue: { level: 23 }, cards: [4, 1], say: 'Red wins: 1 level, 1 for starting the trade and 1 because Blue is more advanced.', checks: [gainsLevels('red', 3), gainsGlory('red', 3)] }),
  trade({ id: 'E67-2b', no: 67, covers: ['E67-2'], title: 'glory for the level of a tie', age: 3, cards: [3, 3], say: 'A tie: Red, who started the trade, gains 1 level.', checks: [gainsLevels('red', 1), gainsGlory('red', 1)] }),
  // ------------------------------------------------------------ the Pirate State
  ...([['a', 'E98-1', 'a trade within its Range', 'rome', 'epirus', 1, 'Rome and Epirus are within Red’s Range'], ['b', 'E98-2', 'a trade out of its Range', 'honshu', 'korea', 0, 'Honshu and Korea are far from Red']] as [string, string, string, string, string, number, string][]).map(([, id, title, blueAt, greenAt, money, where]): EffectCase => ({
    id: `${id}a`,
    title: `Pirate State: ${title}`,
    covers: [id],
    start: () => world({ red: empire(98, { age: 3 }), blue: { areas: [blueAt], age: 3 }, green: { areas: [greenAt], age: 3 }, markers: [['blue', 'trade']], hands: { blue: [WORTH[3]], green: [SECOND[2]] } }),
    script: [
      play('Blue trades.', flip('blue', 'trade')),
      play(`With Green. ${where}, in Cyprus.`, tradeWith('blue', 'green')),
      play('Blue puts up a card worth 3.', putUp('blue', cardId(WORTH[3]))),
      play('Green puts up a card worth 2.', putUp('green', cardId(SECOND[2]))),
      until(`Blue wins. Red, the Pirate State, takes ${money || 'nothing'}.`, trades(1), gainsMoney('red', money)),
    ],
  })),
  // ------------------------------------------------------------ the Numidians
  {
    id: 'E114-3a',
    title: 'Numidians: 2 cavalry for a trading partner',
    covers: ['E114-3'],
    start: () => world({ red: empire(114, { areas: ['numidia', 'mauretania'], age: 2, units: { numidia: [['ltHorse', 2], ['spear', 1]] } }), blue: { areas: ['carthage'], age: 2 }, green: { areas: ['tasmania'], age: 2 }, markers: [['red', 'trade'], ['green', 'civilise']], hands: { red: [WORTH[3]], blue: [SECOND[2]] } }),
    script: [
      play('Red, the Numidians, trades.', flip('red', 'trade')),
      play('With Blue.', tradeWith('red', 'blue')),
      play('Red puts up a card worth 3.', putUp('red', cardId(WORTH[3]))),
      play('Blue puts up a card worth 2. Red wins.', putUp('blue', cardId(SECOND[2]))),
      refuse('Red can’t give just 1 of its cavalry.', swap('red', 1), /Pick 2/),
      play('It gives 2 Lt. horse: 2 of Blue’s appear in Carthage, Blue’s capital.', swap('red', 2), riders('red', 'numidia', 0), riders('blue', 'carthage', 2), gainsGlory('red', 1), gainsGlory('blue', 0)),
      play('Blue is done too.', settle('blue'), actionOver),
    ],
  },
  {
    id: 'E114-4a',
    title: 'Numidians: not in a trade with the deck',
    covers: ['E114-4'],
    start: () => world({ red: empire(114, { areas: ['numidia', 'mauretania'], age: 2, units: { numidia: [['ltHorse', 2], ['spear', 1]] } }), blue: { areas: ['tasmania'], age: 2 }, green: { areas: ['newZealand'], age: 2 }, markers: [['red', 'trade'], ['green', 'civilise']], hands: { red: [WORTH[3]] } }),
    script: [
      play('Red, the Numidians, trades. Nobody is within its Range.', flip('red', 'trade')),
      play('It trades with the deck.', tradeWith('red', 'deck')),
      play('Red puts up a card.', putUp('red', cardId(WORTH[3]))),
      refuse('It can’t give away cavalry: there is no partner.', swap('red', 2), /only with an empire/),
      play('It settles the trade as it is.', settle('red'), gainsGlory('red', 0), riders('red', 'numidia', 2)),
    ],
  },
]
