// Events of a Destiny, and of starting and discarding an empire.

import { by, check, endAction, flip, gainsMoney, has, play, playArtefact, refuse, unitsIn, world, type EffectCase } from '../kit.ts'
import { discarded, event, handOf, inDestiny, inHand, mayPlay, newborn, newbornHas, onNewborn, passWindow, raise, starting } from './parts.ts'

const red = { areas: ['rome'] }
const blue = { areas: ['greece'] }
const draw = by('red', { type: 'DESTINY', discard: [] })
const card = (keep: boolean) => by('red', { type: 'KISMET', keep })
const doneSetUp = by('red', { type: 'END_ACTION' })
const nobodyNew = check('No new empire is on the map', (s) => newborn(s) === null)
const newLevel = (n: number) => check(`The new empire is at level ${n}`, (s) => newborn(s)?.level, n)

export const cases: EffectCase[] = [
  // ------------------------------------------------------------ New Administrator
  inDestiny({
    id: 'C86-1a',
    title: 'New Administrator: three cards more',
    covers: ['C86-1', 'C86-2'],
    world: { red, blue },
    hand: ['New Administrator', 'Fire', 'Flood'],
    script: [
      refuse('It isn’t Blue’s Destiny.', event('red', 'New Administrator', 'blue'), /./),
      play('Red welcomes its new administrator.', event('red', 'New Administrator', 'red')),
      play('With 2 cards left in hand it would draw 4, up to 6. It draws 7.', draw, handOf('red', 9)),
    ],
  }),

  // ------------------------------------------------------------ Gods' Favourite
  inDestiny({
    id: 'C108-1a',
    title: 'Gods’ Favourite: cards first, as if civilising',
    covers: ['C108-1', 'C108-2', 'C108-3', 'C108-4'],
    world: { red, blue },
    hand: ['Gods’ Favourite', 'Copper Mine', 'summerPalace'],
    script: [
      play('Red is the gods’ favourite.', event('red', 'Gods’ Favourite', 'red')),
      play('A Copper Mine pays 10, as in Civilise, not 5.', event('red', 'Copper Mine', 'red'), gainsMoney('red', 10)),
      play('It builds the Summer Palace in Rome.', playArtefact('red', 'summerPalace', 'red', 'rome'), has('red', 'summerPalace')),
      refuse('It can’t draw a leader,', by('red', { type: 'DRAW_LEADER' }), /./),
      refuse('nor build up its city.', by('red', { type: 'URBANISE', areas: ['rome'] }), /./),
      play('It is done with its cards.', endAction('red')),
      play('Now it fills its hand to 6.', draw, handOf('red', 6)),
    ],
  }),

  // ------------------------------------------------------------ Kismet!
  inDestiny({
    id: 'C7-1a',
    title: 'Kismet!: one card at a time',
    covers: ['C7-1', 'C7-2', 'C7-3'],
    world: { red, blue },
    hand: ['Kismet!', 'Fire', 'Flood', 'Drought'],
    script: [
      play('Red trusts in fate.', event('red', 'Kismet!', 'p1')),
      play('It has room for 3 cards, and looks at the first.', draw, handOf('red', 3)),
      play('It keeps it, and looks at the next.', card(true), handOf('red', 4)),
      play('It throws that back, and looks at another,', card(false), handOf('red', 4)),
      play('throws that back too,', card(false), handOf('red', 4)),
      play('and a third. That was the last it may throw back: the 2 it still draws are for keeps, and its hand is full.', card(false), handOf('red', 6), check('Kismet! and 3 cards are on the discard pile', (s) => s.game.discard.length, 4)),
    ],
  }),
  inDestiny({
    id: 'C7-3a',
    title: 'Kismet!: a full hand ends it',
    covers: ['C7-3'],
    world: { red, blue },
    hand: ['Kismet!', 'Fire', 'Flood', 'Drought', 'Volcano', 'Hurricane'],
    script: [
      play('Red trusts in fate.', event('red', 'Kismet!', 'p1')),
      play('It has room for 1 card, and looks at it.', draw, handOf('red', 5)),
      play('It keeps it: its hand is full and its Destiny over.', card(true), handOf('red', 6), check('The action is over', (s) => s.game.step.kind !== 'destiny')),
    ],
  }),

  // ------------------------------------------------------------ Corrupt Administration
  {
    id: 'C72-1a',
    title: 'Corrupt Administration: three cards fewer',
    covers: ['C72-1'],
    start: () => world({ red, blue, markers: [['red', 'destiny'], ['green', 'civilise']], hands: { red: ['Fire'], blue: ['Corrupt Administration'] } }),
    script: [
      play('Red turns to Destiny. Blue may play a card first.', flip('red', 'destiny'), mayPlay('blue')),
      play('Red’s officials are corrupt.', event('blue', 'Corrupt Administration', 'p1')),
      play('Blue is done.', passWindow('blue')),
      play('With 1 card in hand Red would draw 5. It draws 2.', draw, handOf('red', 3)),
    ],
  },
  {
    id: 'C72-2a',
    title: 'Corrupt Administration: none at the least',
    covers: ['C72-2'],
    start: () => world({ red, blue, markers: [['red', 'destiny'], ['green', 'civilise']], hands: { red: ['Fire', 'Flood', 'Drought', 'Volcano'], blue: ['Corrupt Administration'] } }),
    script: [
      play('Red turns to Destiny.', flip('red', 'destiny')),
      play('Red’s officials are corrupt.', event('blue', 'Corrupt Administration', 'p1')),
      play('Blue is done.', passWindow('blue')),
      play('With 4 cards Red would draw 2. It draws none, and keeps what it has.', draw, handOf('red', 4)),
    ],
  },
  {
    id: 'C72-3a',
    title: 'Corrupt Administration: not under Just rule',
    covers: ['C72-3'],
    start: () => world({ red: { ...red, has: ['justRule'], leaders: { rome: ['artist'] } }, blue, markers: [['red', 'destiny'], ['green', 'civilise']], hands: { blue: ['Corrupt Administration'] } }),
    script: [
      play('Red turns to Destiny.', flip('red', 'destiny')),
      refuse('Its rule is just.', event('blue', 'Corrupt Administration', 'p1'), /Just rule/),
    ],
  },
  inDestiny({
    id: 'C72-4a',
    title: 'Corrupt Administration: not on one’s own Destiny',
    covers: ['C72-4'],
    world: { red, blue },
    hand: ['Corrupt Administration'],
    script: [refuse('Red holds the card, and its own Destiny has begun.', event('red', 'Corrupt Administration', 'p1'), /./)],
  }),

  // ------------------------------------------------------------ setting up a new empire
  starting({
    id: 'C95-1a',
    title: 'Brilliant Birth: two levels ahead',
    covers: ['C95-1'],
    world: { red, blue: { ...blue, level: 20 } },
    hand: ['Brilliant Birth', 82],
    script: [
      play('Red raises the Hausa States, 5 levels behind Blue’s 20.', raise(82), newLevel(15)),
      play('A brilliant birth: they begin at 17.', onNewborn('Brilliant Birth'), newLevel(17)),
    ],
  }),
  starting({
    id: 'C153-1a',
    title: 'Prodigy: as far as the most advanced',
    covers: ['C153-1'],
    world: { red, blue: { ...blue, level: 20 } },
    hand: ['Prodigy', 83],
    script: [
      play('Red raises Kanem, 6 levels behind Blue’s 20.', raise(83), newLevel(14)),
      play('A prodigy: they begin at 20 too.', onNewborn('Prodigy'), newLevel(20)),
    ],
  }),
  starting({
    id: 'C153-2a',
    title: 'Prodigy: nobody to catch up with',
    covers: ['C153-2'],
    world: { red, blue },
    hand: ['Prodigy', 43],
    script: [
      play('Red raises the Venetians, one level ahead of everybody at 16.', raise(43), newLevel(17)),
      refuse('There is nothing for a prodigy to do.', onNewborn('Prodigy'), /as advanced as anyone/),
    ],
  }),
  starting({
    id: 'C24-1a',
    title: 'Time Ripple: an empire one age early',
    covers: ['C24-1'],
    world: { red, blue },
    hand: ['Time Ripple', 81],
    script: [
      refuse('It is age 3. The Kongo belongs to ages 4 to 6.', raise(81), /can't start in age 3/),
      play('Time ripples around Red.', event('red', 'Time Ripple', 'p1')),
      play('Now the Kongo rises in Gabon.', raise(81), newLevel(10)),
    ],
  }),
  starting({
    id: 'C24-2a',
    title: 'Time Ripple: an empire one age late, not two',
    covers: ['C24-2', 'C24-3'],
    world: { red, blue },
    hand: ['Time Ripple', 63, 51],
    script: [
      refuse('It is age 3. Satavahana belongs to age 2.', raise(63), /can't start in age 3/),
      play('Time ripples around Red.', event('red', 'Time Ripple', 'p1')),
      refuse('The Zulus, of ages 5 to 7, are two ages off.', raise(51), /can't start in age 3/),
      play('Satavahana rises in Pallava.', raise(63), newLevel(11)),
    ],
  }),
  starting({
    id: 'C23-1a',
    title: 'Near Enough: next door will do',
    covers: ['C23-1', 'C23-2', 'C23-3'],
    world: { red, blue },
    hand: ['Near Enough', 82],
    script: [
      play('Red raises the Hausa States, whose start area is Hausa.', raise(82)),
      refuse('Egypt isn’t next to Hausa.', onNewborn('Near Enough', 'hausa>egypt'), /choose/),
      play('Chad is near enough.', onNewborn('Near Enough', 'hausa>chad')),
      play('It raises a Spear there.', by('red', { type: 'BUILD', unitType: 'spear', area: 'chad', count: 1 }), newbornHas('The new empire has a Spear in Chad', 'chad', 1)),
      play('Its set-up is done: Chad is its capital and its homeland.', doneSetUp, check('Its capital and homeland are Chad', (s) => [newborn(s)?.capital, newborn(s)?.homeland], ['chad', 'chad'])),
    ],
  }),
  starting({
    id: 'C3-3a',
    title: 'Mercenaries in a set-up',
    covers: ['C3-3'],
    world: { red, blue: { areas: ['greece', 'egypt'], level: 22 }, green: { areas: ['honshu'], level: 16 } },
    hand: ['Mercenaries', 83],
    script: [
      play('Red raises Kanem in Chad, at level 16.', raise(83), newLevel(16)),
      refuse('It can’t build Knights, of level 17,', by('red', { type: 'BUILD', unitType: 'knight', area: 'chad', count: 1 }), /Knight/),
      play('but it can hire mercenaries.', onNewborn('Mercenaries')),
      play('Blue in Egypt, at level 22, builds Knights: now it does too.', by('red', { type: 'BUILD', unitType: 'knight', area: 'chad', count: 1 }), newbornHas('A Knight stands in Chad', 'chad', 1)),
    ],
  }),
  starting({
    id: 'C61-3a',
    title: 'Mechanica Miraculum in a set-up',
    covers: ['C61-3'],
    world: { red, blue: { ...blue, level: 21 } },
    hand: ['Mechanica Miraculum', 82],
    script: [
      play('Red raises the Hausa States, at level 16.', raise(82), newLevel(16)),
      refuse('They can’t build Knights, of level 17,', by('red', { type: 'BUILD', unitType: 'knight', area: 'hausa', count: 1 }), /Knight/),
      play('until they marvel at their machines.', onNewborn('Mechanica Miraculum')),
      play('Now they can.', by('red', { type: 'BUILD', unitType: 'knight', area: 'hausa', count: 1 }), newbornHas('A Knight stands in Hausa', 'hausa', 1)),
    ],
  }),

  // ------------------------------------------------------------ Shooting Star
  starting({
    id: 'C37-1a',
    title: 'Shooting Star: an empire that never rises',
    covers: ['C37-1', 'C37-2', 'C37-4'],
    world: { red, blue, hands: { blue: ['Shooting Star'] }, deck: [3] },
    later: [['green', 'civilise']],
    hand: [82],
    script: [
      play('Red chooses the Hausa States. Only now Blue is asked.', raise(82), mayPlay('blue'), nobodyNew),
      play('A star falls.', event('blue', 'Shooting Star', 'p1')),
      play('Blue is done. The card picked is a 3, more than their leader number of 2: they never rise, and their card is discarded.', passWindow('blue'), nobodyNew, inHand('red', 82, false), discarded(82)),
    ],
  }),
  starting({
    id: 'C37-3a',
    title: 'Shooting Star: a good omen after all',
    covers: ['C37-3'],
    world: { red, blue, hands: { blue: ['Shooting Star'] }, deck: [2] },
    hand: [82],
    script: [
      play('Red chooses the Hausa States.', raise(82), mayPlay('blue')),
      play('A star falls.', event('blue', 'Shooting Star', 'p1')),
      play('Blue is done. The card picked is a 2, not more than their leader number: they rise.', passWindow('blue'), newLevel(11)),
    ],
  }),

  // ------------------------------------------------------------ Friendly Natives, Loyal Satrap
  starting({
    id: 'C141-1a',
    title: 'Friendly Natives: they join the newcomers',
    covers: ['C141-1'],
    world: { red, blue: { areas: ['greece', 'hausa'], units: { hausa: [['spear', 3]] } } },
    hand: ['Friendly Natives', 82],
    script: [
      play('Red raises the Hausa States. Blue holds their land, with 3 Spears.', raise(82), mayPlay('red')),
      play('The natives are friendly.', event('red', 'Friendly Natives', 'hausa')),
      play('Red is done: all 3 Spears go over.', passWindow('red'), unitsIn('blue', 'hausa', 0), newbornHas('The new empire has the 3 Spears', 'hausa', 3)),
    ],
  }),
  starting({
    id: 'C141-2a',
    title: 'Friendly Natives: not where a leader is',
    covers: ['C141-2'],
    world: { red, blue: { areas: ['greece', 'hausa'], units: { hausa: [['spear', 3]] }, leaders: { hausa: ['artist'] } } },
    hand: ['Friendly Natives', 82],
    script: [
      play('Red raises the Hausa States. Blue’s 3 Spears there have an Artist with them.', raise(82), mayPlay()),
      refuse('They aren’t to be won over.', event('red', 'Friendly Natives', 'hausa'), /./),
    ],
  }),
  starting({
    id: 'C141-3a',
    title: 'Friendly Natives: not in a capital',
    covers: ['C141-3'],
    world: { red, blue: { areas: ['hausa'], units: { hausa: [['spear', 3]] } } },
    hand: ['Friendly Natives', 82],
    script: [
      play('Red raises the Hausa States, in what is Blue’s capital.', raise(82), mayPlay()),
      refuse('Its people aren’t to be won over.', event('red', 'Friendly Natives', 'hausa'), /./),
    ],
  }),
  starting({
    id: 'C140-1a',
    title: 'Loyal Satrap: nobody changes sides',
    covers: ['C140-1'],
    world: { red: { ...red, age: 2 }, blue: { card: 5, areas: ['greece', 'sicily'], age: 2, units: { sicily: [['spear', 3]] } }, green: { areas: ['honshu'], age: 2 }, hands: { blue: ['Loyal Satrap'] } },
    hand: [56],
    script: [
      play('Red raises the Syracusans, whose card converts the Hellenes in Sicily. Blue is the Hellenes.', raise(56), mayPlay('blue')),
      play('Its satrap in Sicily is loyal.', event('blue', 'Loyal Satrap', 'sicily')),
      play('Blue is done. Its 3 Spears stay Blue’s.', passWindow('blue'), unitsIn('blue', 'sicily', 3), newbornHas('The new empire has none', 'sicily', 0)),
    ],
  }),
  starting({
    id: 'C140-1b',
    title: 'Without a Loyal Satrap: they go over',
    covers: ['C140-1'],
    world: { red: { ...red, age: 2 }, blue: { card: 5, areas: ['greece', 'sicily'], age: 2, units: { sicily: [['spear', 3]] } }, green: { areas: ['honshu'], age: 2 }, hands: { blue: ['Loyal Satrap'] } },
    hand: [56],
    script: [
      play('Red raises the Syracusans, whose card converts the Hellenes in Sicily.', raise(56), mayPlay('blue')),
      play('Blue keeps its card: the 3 Spears go over.', passWindow('blue'), unitsIn('blue', 'sicily', 0), newbornHas('The new empire has the 3 Spears', 'sicily', 3)),
    ],
  }),

  // ------------------------------------------------------------ Phoenix
  {
    id: 'C78-1a',
    title: 'Phoenix: out of the ashes',
    covers: ['C78-1'],
    start: () => world({ red, blue, markers: [['red', 'discard'], ['green', 'discard']], hands: { red: ['Phoenix', 82] } }),
    script: [
      play('Red is to be discarded. Its player may play a card first.', flip('red', 'discard'), mayPlay('red')),
      play('A phoenix is seen.', event('red', 'Phoenix', 'red')),
      play('Red is done: the empire is gone, and its player starts another.', passWindow('red'), check('Red’s empire is gone', (s) => s.game.empires.red === undefined), check('A new empire may be started', (s) => s.game.step.kind, 'startEmpire')),
      play('It raises the Hausa States.', raise(82), check('The Hausa States are being set up', (s) => newborn(s)?.cardId, 1082)),
    ],
  },
  {
    id: 'C78-2a',
    title: 'Without a Phoenix: nothing but ashes',
    covers: ['C78-2'],
    start: () => world({ red, blue, markers: [['red', 'discard'], ['green', 'discard']], hands: { red: ['Phoenix', 82] } }),
    script: [
      play('Red is to be discarded.', flip('red', 'discard'), mayPlay('red')),
      play('Its player keeps the card: the empire is gone, and the action is over.', passWindow('red'), check('Red’s empire is gone', (s) => s.game.empires.red === undefined), check('The next marker is to be turned over', (s) => s.game.step.kind, 'flip')),
    ],
  },
]
