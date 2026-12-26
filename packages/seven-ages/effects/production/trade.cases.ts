// Trade and progress: who trades with whom, what a trade is worth, how far it
// takes an empire, and the money, cards and gifts that change hands.

import { cardId, check, disordered, flip, gainsLevels, gainsMoney, Name, play, putUp, refuse, traded, tradeValue, tradeWith, until, world, type EffectCase, type EmpireSpec, type Seat, type WorldSpec } from '../kit.ts'
import { trade } from '../artefacts/parts.ts'
import { handSize, holdsCards, partners, settles, shown } from './parts.ts'

const begun = (seat: Seat) => check(`It is trading with ${Name(seat)}`, (s) => (s.game.step.kind === 'trade' ? s.game.step.trade.partner : null), seat)
const notInRange = /Choose an empire of another player within Range/
const marker = (seat: Seat, turned: boolean) => check(`${Name(seat)}’s marker is ${turned ? 'turned over' : 'still face down'}`, (s) => s.game.markers.find((m) => m.empireId === seat)!.flipped, turned)
/** Red trades with the deck, every card of which is worth `deck`. */
const withDeck = (o: { id: string; title: string; covers: string[]; card: number; deck: number; red?: Partial<EmpireSpec>; say: string; checks: EffectCase['script'][number]['checks']; script?: EffectCase['script'] }): EffectCase => ({
  id: o.id, title: o.title, covers: o.covers,
  start: () => world({ red: { areas: ['rome', 'cisalpine'], age: 3, ...o.red }, blue: { areas: ['hawaii'], age: 7 }, markers: [['red', 'trade'], ['green', 'civilise']], hands: { red: [o.card] }, deck: [o.deck] }),
  script: [play('Red trades.', flip('red', 'trade')), play('No empire is in Range, so it trades with the deck.', tradeWith('red', 'deck')), play('It puts up its card.', putUp('red', cardId(o.card))), ...(o.script ?? []), until(o.say, traded, ...o.checks)],
})
const deckValue = (n: number) => check(`The deck’s card comes to ${n}`, (s) => (s.game.chronicle.findLast((x) => x.kind === 'trade')?.data?.values as Record<string, number> | undefined)?.deck, n)
const leaders = (seat: Seat, n: number) => check(`${Name(seat)} has ${n || 'no'} leader${n === 1 ? '' : 's'}`, (s) => Object.values(s.game.leaders).filter((l) => l.empireId === seat).length, n)
/** Red and Blue both chose Trade. */
const both: Partial<WorldSpec> = { markers: [['red', 'trade'], ['blue', 'trade'], ['green', 'civilise']] }
/** The rulebook's example: Syracuse, Trade number +2, trades with the more advanced Romans, +1, who put up a 5. */
const syracuse = (id: string, card: number, worth: number, say: string, covers: string[], checks: EffectCase['script'][number]['checks']) =>
  trade({ id, title: `The rulebook’s Syracusans with a ${worth}`, covers, red: { areas: ['sicily'], age: 3, card: 56 }, blue: { areas: ['rome'], age: 4, card: 12 }, cards: [card, 156], worth: [worth, 5], say, checks })
/** Red is behind Blue, loses or wins, and both settle by hand. */
const byHand = (o: { id: string; title: string; covers: string[]; red: number; blue: number; worth: [number, number]; money?: [number, number]; ahead?: boolean; script: EffectCase['script'] }): EffectCase => ({
  id: o.id, title: o.title, covers: o.covers,
  start: () => world({ red: { areas: ['rome'], age: 3, money: o.money?.[0] ?? 20 }, blue: { areas: ['epirus'], age: o.ahead ? 4 : 3, money: o.money?.[1] ?? 20 }, markers: [['red', 'trade'], ['green', 'civilise']], hands: { red: [o.red], blue: [o.blue] } }),
  script: [...shown(o), ...o.script],
})

export const cases: EffectCase[] = [
  // ------------------------------------------------------------ who trades with whom
  partners({
    id: 'WHO-1a', title: 'Not with an empire of the same player', covers: ['WHO-1'], red: { areas: ['rome'] }, blue: { areas: ['epirus'] }, more: { orange: { areas: ['carthage'], owner: 'red' } },
    script: [refuse('Orange, next door, belongs to the same player.', tradeWith('red', 'orange'), notInRange), play('Blue belongs to another.', tradeWith('red', 'blue'), begun('blue'))],
  }),
  partners({ id: 'WHO-2a', title: 'Range 1: next door', covers: ['WHO-2'], red: { areas: ['wales'], age: 1 }, blue: { areas: ['england'], age: 1 }, script: [play('Red, in age 1, borders Blue’s England: 1 area away.', tradeWith('red', 'blue'), begun('blue'))] }),
  partners({
    id: 'WHO-3a', title: 'Range 1: not two areas away', covers: ['WHO-3', 'WHO-4', 'WHO-14'], red: { areas: ['wales'], age: 1 }, blue: { areas: ['normandy'], age: 4 },
    script: [refuse('Blue’s Normandy is 2 areas from Wales, over the Bay of Biscay: too far in age 1. That Blue, in age 4, could reach Red doesn’t help.', tradeWith('red', 'blue'), notInRange), play('Nobody else is in Range, so Red trades with the deck.', tradeWith('red', 'deck'), check('It is trading with the deck', (s) => (s.game.step.kind === 'trade' ? s.game.step.trade.partner : null), 'deck'))],
  }),
  partners({ id: 'WHO-2b', title: 'Range 2: over a sea', covers: ['WHO-2', 'WHO-6'], red: { areas: ['wales'], age: 2 }, blue: { areas: ['normandy'], age: 1 }, script: [play('Red, in age 2, reaches Normandy: the Bay of Biscay is the first area, Normandy the second.', tradeWith('red', 'blue'), begun('blue'))] }),
  partners({ id: 'WHO-5a', title: 'Counted from the nearest area', covers: ['WHO-5'], red: { areas: ['rome', 'wales'], age: 1 }, blue: { areas: ['egypt', 'england'], age: 1 }, script: [play('Red’s Rome is far from both of Blue’s areas, but its Wales borders England.', tradeWith('red', 'blue'), begun('blue'))] }),
  partners({
    id: 'WHO-7a', title: 'Not over an ocean at level 22', covers: ['WHO-7'], red: { areas: ['greenland'], level: 22 }, blue: { areas: ['baffinIs'], level: 22 }, more: { options: { artefactEffects: false } },
    script: [refuse('Only Baffin Bay, an ocean, lies between. Red can’t build Ships-of-the-line yet.', tradeWith('red', 'blue'), notInRange)],
  }),
  partners({
    id: 'WHO-8a', title: 'Over an ocean from level 23', covers: ['WHO-8'], red: { areas: ['greenland'], level: 23 }, blue: { areas: ['baffinIs'], level: 22 }, more: { options: { artefactEffects: false } },
    script: [play('Red can build Ships-of-the-line now, so Baffin Bay counts.', tradeWith('red', 'blue'), begun('blue'))],
  }),
  partners({
    id: 'WHO-9a', title: 'Over an ocean with the artefact effects', covers: ['WHO-9'], red: { areas: ['greenland'], level: 23 }, blue: { areas: ['baffinIs'], level: 22 },
    script: [refuse('With option 16 Ships-of-the-line aren’t enough: Red would need Rutters.', tradeWith('red', 'blue'), notInRange)],
  }),
  partners({ id: 'WHO-9b', title: 'Over an ocean with Rutters', covers: ['WHO-9'], red: { areas: ['greenland'], level: 23, has: ['rutters'] }, blue: { areas: ['baffinIs'], level: 22 }, script: [play('Red has Rutters.', tradeWith('red', 'blue'), begun('blue'))] }),
  partners({
    id: 'WHO-10a', title: 'Not through another empire', covers: ['WHO-10', 'WHO-11'], red: { areas: ['muscovy'], age: 2 }, blue: { areas: ['volga'], age: 2 }, more: { green: { areas: ['mordovia'], age: 2 } },
    script: [refuse('Blue’s Volga is 2 areas away, but Green’s Mordovia lies between.', tradeWith('red', 'blue'), notInRange), play('Green itself is in Range.', tradeWith('red', 'green'), begun('green'))],
  }),
  partners({
    id: 'WHO-10b', title: 'Not through another empire of the same player', covers: ['WHO-10'], red: { areas: ['muscovy'], age: 2 }, blue: { areas: ['volga'], age: 2 }, more: { orange: { areas: ['mordovia'], age: 2, owner: 'red' } },
    script: [refuse('Mordovia is Orange’s, of the same player as Red. It is another empire all the same.', tradeWith('red', 'blue'), notInRange)],
  }),
  partners({
    id: 'WHO-12a', title: 'Through a neutral kingdom', covers: ['WHO-12'], red: { areas: ['muscovy'], age: 2 }, blue: { areas: ['volga'], age: 2 },
    more: { options: { neutralKingdoms: true }, edit: (g) => { g.areas.mordovia.heldBy = 'kingdom'; g.units.k1 = { id: 'k1', empireId: 'kingdom', type: 'spear', set: 'kingdom', area: 'mordovia', mp: 0 } } },
    script: [play('A neutral kingdom holds Mordovia. That is no empire: Blue is in Range.', tradeWith('red', 'blue'), begun('blue'))],
  }),
  partners({
    id: 'WHO-13a', title: 'First who hasn’t traded this turn', covers: ['WHO-13'], red: { areas: ['rome'] }, blue: { areas: ['epirus'] }, more: { green: { areas: ['carthage'] }, edit: (g) => void (g.empires.blue.tradedTurn = g.turn) },
    script: [refuse('Blue has traded this turn, and Green hasn’t.', tradeWith('red', 'blue'), /hasn’t traded this turn/), play('So it must be Green.', tradeWith('red', 'green'), begun('green'))],
  }),
  partners({
    id: 'WHO-13b', title: 'Again with who has traded, if there is nobody else', covers: ['WHO-13'], red: { areas: ['rome'] }, blue: { areas: ['epirus'] }, more: { edit: (g) => void (g.empires.blue.tradedTurn = g.turn) },
    script: [play('Blue has traded this turn, but nobody else is in Range.', tradeWith('red', 'blue'), begun('blue'))],
  }),
  partners({ id: 'WHO-14a', title: 'No deck while an empire is in Range', covers: ['WHO-14'], red: { areas: ['rome'] }, blue: { areas: ['epirus'] }, script: [refuse('Blue is in Range.', tradeWith('red', 'deck'), /An empire is within Range/)] }),
  trade({
    id: 'WHO-15a', title: 'One trade for two markers', covers: ['WHO-15'], red: {}, cards: [157, 153], worth: [6, 3], more: both, say: 'Both had chosen Trade. This was the trade of both: Blue’s marker is turned over too.', checks: [marker('red', true), marker('blue', true), check('Civilise is next, with Green', (s) => s.game.step.kind === 'flip' && s.game.step.action, 'civilise')],
  }),
  trade({
    id: 'WHO-16a', title: 'A partner with other plans', covers: ['WHO-16'], red: {}, cards: [157, 153], worth: [6, 3], more: { markers: [['red', 'trade'], ['blue', 'civilise'], ['green', 'civilise']] }, say: 'Blue keeps its Civilise for later.', checks: [marker('blue', false)],
  }),

  // ------------------------------------------------------------ what a trade is worth
  trade({ id: 'TRV-1a', title: 'The card and the Trade number', covers: ['TRV-1', 'TRV-2', 'TRV-7'], red: { card: 134 }, blue: { card: 49 }, cards: [157, 153], worth: [6, 3], say: 'Red plays the Soviet Union, Trade number −1: 6 less 1 is 5. Blue plays the Dutch, +2: 3 and 2 is 5. A tie.', checks: [tradeValue('red', 5), tradeValue('blue', 5), gainsLevels('red', 1)] }),
  trade({ id: 'TRV-9a', title: 'The Germans’ Trade number in age 3', covers: ['TRV-9'], red: { card: 33, age: 3 }, cards: [157, 153], worth: [6, 3], say: 'The Germans have −1 before age 4: 6 less 1 is 5.', checks: [tradeValue('red', 5)] }),
  trade({ id: 'TRV-9b', title: 'The Germans’ Trade number in age 6', covers: ['TRV-9'], red: { card: 33, age: 6 }, cards: [157, 153], worth: [6, 3], say: 'From age 4 they have +1: 6 and 1 is 7.', checks: [tradeValue('red', 7)] }),
  trade({ id: 'TRV-3a', title: 'A Scientist adds 1 each', covers: ['TRV-3', 'TRV-6'], red: { areas: ['rome', 'cisalpine'], leaders: { rome: ['scientist'], cisalpine: ['scientist'] } }, cards: [153, 149], worth: [3, 4], say: 'Red has two Scientists: 3 and 2 is 5, more than 4. It wins.', checks: [tradeValue('red', 5), tradeValue('blue', 4), gainsLevels('red', 2)] }),
  trade({ id: 'TRV-4a', title: 'A disordered area takes 1 off', covers: ['TRV-4', 'TRV-6'], red: { areas: ['rome', 'cisalpine', 'apulia'], disordered: ['cisalpine', 'apulia'] }, cards: [156, 149], worth: [5, 4], say: 'Red has two disordered areas: 5 less 2 is 3, less than 4. Blue wins.', checks: [tradeValue('red', 3), tradeValue('blue', 4), gainsLevels('red', 0), gainsLevels('blue', 1), disordered('apulia', 'cisalpine')] }),
  withDeck({ id: 'TRV-5a', title: 'The deck’s card counts as it is', covers: ['TRV-5'], card: 156, deck: 4, red: { disordered: ['cisalpine'] }, say: 'Red’s 5 loses 1 for its disordered area. The deck’s 4 stays 4: a tie.', checks: [tradeValue('red', 4), deckValue(4), gainsLevels('red', 1)] }),
  {
    id: 'TRV-8a', title: 'An empty hand uses the deck', covers: ['TRV-8'],
    start: () => world({ red: { areas: ['rome'] }, blue: { areas: ['epirus'] }, markers: [['red', 'trade'], ['green', 'civilise']], hands: { blue: [157] }, deck: [4] }),
    script: [play('Red trades, without a card in hand.', flip('red', 'trade')), play('With Blue. The top card of the deck stands in.', tradeWith('red', 'blue')), play('Blue puts up a card worth 6.', putUp('blue', cardId(157))), until('Red’s card from the deck is worth 4. It gets Blue’s card for it.', traded, tradeValue('red', 4), tradeValue('blue', 6), holdsCards('red', 'Red’s player holds Blue’s card', 157), handSize('blue', 1))],
  },

  // ------------------------------------------------------------ the rulebook's example
  syracuse('TRW-1a', 153, 3, 'Syracuse has 3 and 2, Rome 5 and 1: Rome wins and advances 1 space. Syracuse gets Rome’s card and 5 money for it.', ['TRW-1', 'TRW-3', 'TRM-1', 'TRM-2', 'TRM-3', 'TRM-5'], [tradeValue('red', 5), tradeValue('blue', 6), gainsLevels('blue', 1), gainsLevels('red', 0), gainsMoney('red', 5), gainsMoney('blue', 0), holdsCards('red', 'Red’s player holds Rome’s 5', 156), holdsCards('blue', 'Blue’s player holds the lowly 3', 153)]),
  syracuse('TRW-2a', 156, 5, 'Syracuse has 5 and 2, Rome 5 and 1: Syracuse wins and may advance 3, for winning, for having chosen Trade and because Rome was ahead.', ['TRW-2', 'TRW-4'], [tradeValue('red', 7), gainsLevels('red', 3), gainsMoney('red', 0), gainsLevels('blue', 0), gainsMoney('blue', 5)]),
  syracuse('TRW-9a', 149, 4, 'Syracuse has 4 and 2, Rome 5 and 1: a tie. Syracuse advances 1, though Rome was ahead.', ['TRW-9'], [gainsLevels('red', 1), gainsLevels('blue', 0), gainsMoney('red', 0), gainsMoney('blue', 4)]),

  // ------------------------------------------------------------ progress
  trade({ id: 'TRW-5a', title: 'Two levels against an equal', covers: ['TRW-2', 'TRW-5'], red: {}, cards: [157, 153], worth: [6, 3], say: 'Red chose Trade and wins. Blue was at the same level: no third.', checks: [gainsLevels('red', 2), gainsLevels('blue', 0)] }),
  trade({ id: 'TRW-5b', title: 'Two levels against a weaker empire', covers: ['TRW-5'], red: {}, blue: { age: 5 }, cards: [157, 153], worth: [6, 3], say: 'Red wins. Blue was behind it: no third.', checks: [gainsLevels('red', 2)] }),
  trade({ id: 'TRW-3a', title: 'The partner wins against a stronger empire', covers: ['TRW-3', 'TRW-4'], red: {}, blue: { age: 5 }, cards: [153, 157], worth: [3, 6], say: 'Blue wins: 1 level, and 1 more because Red was ahead. It hadn’t chosen Trade.', checks: [gainsLevels('blue', 2), gainsLevels('red', 0)] }),
  trade({ id: 'TRW-3b', title: 'The partner had chosen Trade too', covers: ['TRW-2'], red: {}, cards: [153, 157], worth: [3, 6], more: both, say: 'Blue wins: 1 level, and 1 more because it had chosen Trade this turn.', checks: [gainsLevels('blue', 2), gainsLevels('red', 0)] }),
  byHand({
    id: 'TRW-6a', title: 'The winner may take fewer levels', covers: ['TRW-6', 'TRW-7'], red: 157, blue: 153, worth: [6, 3], ahead: true,
    script: [
      refuse('Red may take 3 levels, but not 4.', settles('red', { advance: 4 }), /between 1 and 3/),
      refuse('It can’t do without the first.', settles('red', { advance: 0 }), /between 1 and 3/),
      play('It takes only 1.', settles('red', { advance: 1 })),
      play('Blue settles too, and the trade is done.', settles('blue'), check('Red has gained 1 level in this trade', (s, _, start) => s.game.empires.red.level - start.game.empires.red.level, 1), gainsMoney('red', 0)),
    ],
  }),
  withDeck({ id: 'TRW-8a', title: 'Winning against the deck', covers: ['TRW-8', 'TRM-6'], card: 157, deck: 2, say: 'Red’s 6 beats the deck’s 2: 2 levels. It keeps the deck’s card; its own is discarded.', checks: [gainsLevels('red', 2), gainsMoney('red', 0), handSize('red', 1), check('Its card is on the discard pile', (s) => s.game.discard.includes(cardId(157)), true)] }),
  withDeck({ id: 'TRW-8b', title: 'Losing against the deck', covers: ['TRW-8', 'TRM-4'], card: 153, deck: 7, say: 'Red’s 3 loses against the deck’s 7: no level, but 7 money, and the card.', checks: [gainsLevels('red', 0), gainsMoney('red', 7), handSize('red', 1), check('Its card is on the discard pile', (s) => s.game.discard.includes(cardId(153)), true)] }),
  trade({ id: 'TRW-10a', title: 'A tie, and the partner behind had chosen Trade', covers: ['TRW-10'], red: {}, blue: { age: 5 }, cards: [153, 152], worth: [3, 3], more: both, say: 'A tie between two that chose Trade: Blue, behind, advances 1. Red takes the money.', checks: [gainsLevels('blue', 1), gainsLevels('red', 0), gainsMoney('red', 3), gainsMoney('blue', 0)] }),
  trade({ id: 'TRW-10b', title: 'A tie, and the trader is behind', covers: ['TRW-10'], red: {}, blue: { age: 7 }, cards: [153, 152], worth: [3, 3], more: both, say: 'A tie between two that chose Trade: Red, behind, advances 1.', checks: [gainsLevels('red', 1), gainsLevels('blue', 0), gainsMoney('blue', 3)] }),
  trade({ id: 'TRW-11a', title: 'A tie between equals', covers: ['TRW-11', 'TRM-1'], red: {}, cards: [153, 152], worth: [3, 3], more: both, say: 'A tie between two that chose Trade, both at the same level: neither advances, and both get 3 money.', checks: [gainsLevels('red', 0), gainsLevels('blue', 0), gainsMoney('red', 3), gainsMoney('blue', 3)] }),
  {
    id: 'TRW-12a', title: 'The Scientists of the winner draw', covers: ['TRW-12', 'TRW-13'],
    start: () => world({ red: { areas: ['rome', 'cisalpine'], leaders: { rome: ['scientist'], cisalpine: ['scientist'] } }, blue: { areas: ['epirus'], leaders: { epirus: ['scientist'] } }, markers: [['red', 'trade'], ['green', 'civilise']], hands: { red: [157], blue: [153] } }),
    script: [
      ...shown({ red: 157, blue: 153, worth: [6, 3] }),
      play('Red wins. Its two Scientists drew a card each; it keeps the second.', settles('red', { keep: (s) => (s.game.step.kind === 'trade' ? s.game.step.trade.scientistDraw![1] : 0) }), check('It kept the second card drawn', (s, before) => before.game.step.kind === 'trade' && s.game.players.p1.hand.includes(before.game.step.trade.scientistDraw![1]), true), check('The first is on the discard pile', (s, before) => before.game.step.kind === 'trade' && s.game.discard.includes(before.game.step.trade.scientistDraw![0]), true)),
      play('Blue settles. Red has Blue’s card and the one it kept; Blue’s Scientist drew nothing.', settles('blue'), handSize('red', 2), holdsCards('blue', 'Blue’s player holds only Red’s card', 157)),
    ],
  },
  trade({ id: 'TRW-14a', title: 'Out of a Dark age', covers: ['TRW-14'], red: { level: 37 }, cards: [157, 153], worth: [6, 3], say: 'Red is in a Dark age at level 37. Winning takes it out all the same.', checks: [gainsLevels('red', 2)] }),
  trade({ id: 'TRW-15a', title: 'Into a new age', covers: ['TRW-15'], red: { level: 35, leaders: { rome: ['artist'] } }, blue: { level: 35, leaders: { epirus: ['artist'] } }, cards: [157, 153], worth: [6, 3], say: 'Red goes from age 5 to age 6 and loses its leader. Blue stays where it is and keeps its own.', checks: [gainsLevels('red', 2), leaders('red', 0), leaders('blue', 1)] }),

  // ------------------------------------------------------------ gifts
  byHand({
    id: 'TRM-7a', title: 'The rulebook’s gift: from the winner', covers: ['TRM-7', 'TRM-9'], red: 153, blue: 156, worth: [3, 5],
    script: [play('Red lost. It gives nothing.', settles('red')), play('Blue won, and gives Red 4 money for its wars. With the 5 for the lost trade Red has 9 more.', settles('blue', { gift: 4 }), gainsMoney('red', 9), gainsMoney('blue', -4))],
  }),
  byHand({
    id: 'TRM-8a', title: 'A gift from the money of the trade', covers: ['TRM-7', 'TRM-8', 'TRM-10'], red: 153, blue: 157, worth: [3, 6], money: [2, 20],
    script: [
      refuse('Red has 2 money and gets 6 for the lost trade. It can’t give 9.', settles('red', { gift: 9 }), /between 0 and 8/),
      play('It gives all 8.', settles('red', { gift: 8 })),
      play('Blue settles, and the money changes hands.', settles('blue'), check('Red has nothing left', (s) => s.game.empires.red.money, 0), gainsMoney('blue', 8)),
    ],
  }),
  byHand({
    id: 'TRM-10a', title: 'The winner can only give what it has', covers: ['TRM-10', 'TRM-11'], red: 157, blue: 153, worth: [6, 3], money: [2, 5],
    script: [
      refuse('Red won: the trade pays it nothing, and it has 2.', settles('red', { gift: 3 }), /between 0 and 2/),
      play('It gives 2.', settles('red', { gift: 2 })),
      play('Blue gives 1 in return. It also gets 6 for the lost trade.', settles('blue', { gift: 1 }), check('Red has 1 money', (s) => s.game.empires.red.money, 1), check('Blue has 5, 6 and 2 less 1: 12', (s) => s.game.empires.blue.money, 12)),
    ],
  }),
  withDeck({ id: 'TRM-12a', title: 'No gifts to the deck', covers: ['TRM-12'], card: 153, deck: 7, script: [refuse('There is nobody to give money to.', settles('red', { gift: 1 }), /no one to gift/)], say: 'The trade is played out.', checks: [gainsMoney('red', 7)] }),
]
