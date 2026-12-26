// Uprisings and assassinations: both sides pick cards, each keeping the best
// it dares to, and the two are compared. The deck holds the few values a case
// needs, and the seeds make them come in the order it tells.

import { disordered, gainsGlory, lucky, play, refuse, waitsFor, type EffectCase } from '../kit.ts'
import { assassinate, assassinPick, civilising, event, leadersAre, picked, picking } from './parts.ts'

const red = { areas: ['rome'] }
const OFFICER = 'I’m very accident prone Officer'

export const cases: EffectCase[] = [
  // ------------------------------------------------------------ Uprising
  civilising({
    id: 'C45-1a',
    title: 'Uprising: each side keeps the best card it dares to',
    covers: ['C45-1', 'C45-2'],
    world: { red, blue: { areas: ['greece', 'epirus', 'thracia', 'achaea'], cities: { greece: 3, thracia: 1 }, units: { greece: [['spear', 1]], centralMediterranean: [['galley', 1]] } }, deck: [1, 2] },
    hand: [45],
    script: [
      lucky(119, play('Red stirs up Blue’s lands and picks a 1.', event('red', 45, 'blue'), picking('red'), picked('assassin', 1))),
      lucky(2, play('It throws it back and picks a 2.', assassinPick('red', false), picking('red'), picked('assassin', 2))),
      lucky(1, play('Red keeps the 2. Blue may pick up to 2 cards, its leader number: a 1.', assassinPick('red', true), waitsFor('blue'), picked('target', 1))),
      lucky(323, play('Blue throws it back, picks another 1, and has to keep it. Red’s card is 1 higher: 2 of Blue’s areas are disordered, those with a city.', assassinPick('blue', false), picking(null), disordered('greece', 'thracia'))),
    ],
  }),
  civilising({
    id: 'C45-1b',
    title: 'Uprising: the fourth card has to be kept',
    covers: ['C45-1', 'C45-3'],
    world: { red, blue: { areas: ['greece', 'epirus'], cities: { greece: 3 }, units: { epirus: [['spear', 1]], centralMediterranean: [['galley', 1]] } }, deck: [4] },
    hand: [45],
    script: [
      play('Every card in the deck is a 4. Red picks its first.', event('red', 45, 'blue'), picking('red')),
      play('It throws it back for a second,', assassinPick('red', false), picking('red')),
      play('a third,', assassinPick('red', false), picking('red')),
      play('and a fourth, which it has to keep. Now Blue picks.', assassinPick('red', false), waitsFor('blue')),
      play('Blue keeps its first. 4 against 4: one area is disordered, the one with the biggest city.', assassinPick('blue', true), disordered('greece')),
    ],
  }),
  civilising({
    id: 'C45-4a',
    title: 'Uprising: the owner’s card is higher',
    covers: ['C45-4', 'C45-5', 'C45-6'],
    world: { red, blue: { areas: ['greece', 'epirus'] }, green: { areas: ['honshu'] }, orange: { areas: ['carthage'], has: ['justRule'] }, deck: [1, 5] },
    hand: [45],
    script: [
      refuse('Green is in Honshu, out of Red’s Range.', event('red', 45, 'green'), /within Range/),
      refuse('Orange has Just rule.', event('red', 45, 'orange'), /Just rule/),
      lucky(84, play('On Blue. Red picks a 1.', event('red', 45, 'blue'), picked('assassin', 1))),
      lucky(1, play('It keeps it, hoping for the best. Blue picks a 5.', assassinPick('red', true), picked('target', 5))),
      play('Blue keeps the 5: the uprising is put down.', assassinPick('blue', true), disordered()),
    ],
  }),
  civilising({
    id: 'C45-2a',
    title: 'Uprising: twice the difference, on land',
    covers: ['C45-2'],
    world: { red, blue: { areas: ['greece', 'thracia'], cities: { greece: 1 }, units: { thracia: [['spear', 1]], greece: [['spear', 1]], centralMediterranean: [['galley', 1]], easternMediterranean: [['galley', 1]] } }, deck: [1, 2] },
    hand: [45],
    script: [
      lucky(1, play('Red picks a 2.', event('red', 45, 'blue'), picked('assassin', 2))),
      lucky(1, play('It keeps it. Blue picks a 1.', assassinPick('red', true), picked('target', 1))),
      play('Blue keeps the 1: 2 areas are disordered. Its two seas aren’t counted: Greece and Thracia are.', assassinPick('blue', true), disordered('greece', 'thracia')),
    ],
  }),
  civilising({
    id: 'C65-1a',
    title: 'Uprising (card 65): 3 cards at most',
    covers: ['C65-1'],
    world: { red, blue: { areas: ['greece', 'epirus'], cities: { greece: 3 } }, deck: [3] },
    hand: [65],
    script: [
      play('Every card in the deck is a 3. Red picks its first.', event('red', 65, 'blue'), picking('red')),
      play('It throws it back for a second,', assassinPick('red', false), picking('red')),
      play('and a third, which it has to keep.', assassinPick('red', false), waitsFor('blue')),
      play('Blue keeps its first: 3 against 3, one area.', assassinPick('blue', true), disordered('greece')),
    ],
  }),

  // ------------------------------------------------------------ assassinations
  civilising({
    id: 'C9-1a',
    title: 'Officer: the assassin’s card is higher',
    covers: ['C9-1', 'C9-3', 'C9-4'],
    world: { red, blue: { areas: ['greece'], leaders: { greece: ['tactician', 'artist'] } }, deck: [1, 5] },
    hand: [OFFICER],
    script: [
      play('Red hires an assassin.', event('red', OFFICER)),
      lucky(1, play('It sends them after Blue’s Tactician, and picks a 5.', assassinate('red', 'blue-greece-tactician-0'), picked('assassin', 5))),
      lucky(36, play('It keeps it. Blue may pick 2 cards, its leader number: first a 1.', assassinPick('red', true), waitsFor('blue'), picked('target', 1))),
      lucky(516, play('It throws it back and picks another 1. 5 against 1: the Tactician dies.', assassinPick('blue', false), picking(null), leadersAre('blue', 'Artist'), gainsGlory('red', 0))),
    ],
  }),
  civilising({
    id: 'C9-2a',
    title: 'Officer: four cards, and a tie saves the leader',
    covers: ['C9-2', 'C9-5', 'C9-6'],
    world: { red, blue: { areas: ['greece'], leaders: { greece: ['tactician'] } }, green: { areas: ['honshu'], leaders: { honshu: ['artist'] } }, deck: [3] },
    hand: [OFFICER],
    script: [
      play('Red hires an assassin.', event('red', OFFICER)),
      refuse('Green’s Artist in Honshu is out of Range.', assassinate('red', 'green-honshu-artist-0'), /within Range/),
      play('It sends them after Blue’s Tactician. Every card in the deck is a 3; it picks its first.', assassinate('red', 'blue-greece-tactician-0'), picking('red')),
      play('It throws it back for a second,', assassinPick('red', false), picking('red')),
      play('a third,', assassinPick('red', false), picking('red')),
      play('and a fourth, which it has to keep.', assassinPick('red', false), waitsFor('blue')),
      play('Blue keeps its first: 3 against 3. The Tactician lives.', assassinPick('blue', true), leadersAre('blue', 'Tactician')),
      refuse('That was the one attempt of the card.', assassinate('red', 'blue-greece-tactician-0'), /can’t attempt/),
    ],
  }),
  civilising({
    id: 'C19-1a',
    title: 'Open window?: 3 cards',
    covers: ['C19-1'],
    world: { red, blue: { areas: ['greece'], leaders: { greece: ['tactician'] } }, deck: [2, 6] },
    hand: ['Open window?'],
    script: [
      play('Red hires an assassin.', event('red', 'Open window?')),
      lucky(294, play('Against Blue’s Tactician it picks a 2.', assassinate('red', 'blue-greece-tactician-0'), picked('assassin', 2))),
      lucky(318, play('It throws it back: another 2.', assassinPick('red', false), picking('red'), picked('assassin', 2))),
      lucky(1, play('It throws that back too, and must keep its third, a 6. Blue picks a 2.', assassinPick('red', false), waitsFor('blue'), picked('assassin', 6), picked('target', 2))),
      play('Blue keeps the 2: the Tactician dies.', assassinPick('blue', true), leadersAre('blue')),
    ],
  }),
  civilising({
    id: 'C116-1a',
    title: 'What, this knife?: two leaders, one after the other',
    covers: ['C116-1', 'C116-2'],
    world: { red, blue: { areas: ['greece'], leaders: { greece: ['tactician', 'artist'] } }, deck: [4] },
    hand: ['What, this knife?'],
    script: [
      play('Red hires an assassin.', event('red', 'What, this knife?')),
      play('First against Blue’s Tactician. Every card in the deck is a 4.', assassinate('red', 'blue-greece-tactician-0'), picking('red')),
      play('Red keeps the 4.', assassinPick('red', true), waitsFor('blue')),
      play('So does Blue: the Tactician lives.', assassinPick('blue', true), leadersAre('blue', 'Tactician', 'Artist')),
      refuse('The knife has a second attempt, but not against the same leader.', assassinate('red', 'blue-greece-tactician-0'), /leader/),
      play('Against the Artist Red picks its first,', assassinate('red', 'blue-greece-artist-1'), picking('red')),
      play('a second,', assassinPick('red', false), picking('red')),
      play('and a third, which it has to keep.', assassinPick('red', false), waitsFor('blue')),
      play('4 against 4 again: the Artist lives too.', assassinPick('blue', true), leadersAre('blue', 'Tactician', 'Artist')),
      refuse('There is no third attempt.', assassinate('red', 'blue-greece-artist-1'), /can’t attempt/),
    ],
  }),
]
