// Ships and what they carry, coasts, canals without option 16, Galleys far
// from home and oceans.

import { by, check, endMovement, flip, holds, play, refuse, unitsIn, world, type EffectCase } from '../kit.ts'
import { commit, send } from '../combat/parts.ts'
import { cant, count, done, go, has, NO_POINTS, quiet, red, spent } from './parts.ts'

const SAME_START = /start the action in the same area/
const LATER = { markers: [['red', 'manoeuvre'], ['green', 'civilise']] as [['red', 'manoeuvre'], ['green', 'civilise']] }
const printed = { options: { artefactEffects: false } }
const lonely = /from sea to sea/
/** Somebody opens or closes a canal. */
const canal = (seat: 'red' | 'blue' | 'green', price: number | null) => by(seat, { type: 'SET_CANAL', canal: 'suez', price })

export const cases: EffectCase[] = [
  // ------------------------------------------------------- transport
  {
    id: 'CAR-1a', title: 'One ship, one land unit', covers: ['CAR-1', 'CAR-2', 'CAR-3', 'CAR-5'],
    start: () => quiet({ areas: ['rome'], units: { rome: [['spear', 2], ['galley', 4], ['ltHorse', 1], ['archer', 1], ['elephant', 1]] } }),
    script: [
      red,
      cant('Without a ship a Spear can’t enter the sea.', 'rome', ['centralMediterranean', 'epirus'], [['spear', 1]], /need ships/),
      cant('One Galley can’t take two units.', 'rome', ['centralMediterranean', 'epirus'], [['galley', 1], ['spear', 1], ['ltHorse', 1]], /carries one land unit/),
      go('Four Galleys land a Spear, a Light horse, an Archer and an Elephant in Epirus. The mountains cost the units ashore nothing.', 'rome', ['centralMediterranean', 'epirus'], [['galley', 4], ['spear', 1], ['ltHorse', 1], ['archer', 1], ['elephant', 1]], unitsIn('red', 'epirus', 8), spent('galley', 2), spent('elephant', 0)),
    ],
  },
  {
    id: 'CAR-4a', title: 'A unit that walked to the harbour is too late', covers: ['CAR-4'],
    start: () => quiet({ areas: ['cisalpine', 'rome'], units: { cisalpine: [['spear', 1], ['ltHorse', 1]], rome: [['spear', 2], ['galley', 1]] } }),
    script: [
      red,
      go('A Light horse goes from Cis-Alpine to Rome.', 'cisalpine', ['rome'], [['ltHorse', 1]]),
      cant('It can’t board the Galley there.', 'rome', ['centralMediterranean', 'epirus'], [['galley', 1], ['ltHorse', 1]], SAME_START),
      go('A Spear that was in Rome can.', 'rome', ['centralMediterranean', 'epirus'], [['galley', 1], ['spear', 1]], has('red', 'epirus', ['galley', 'spear'])),
    ],
  },
  {
    id: 'CAR-4b', title: 'A ship that has moved picks nobody up', covers: ['CAR-4'],
    start: () => quiet({ areas: ['rome', 'sicily'], units: { rome: [['spear', 1], ['galley', 1]], sicily: [['spear', 2]] } }),
    script: [red, go('A Galley sails from Rome to Sicily.', 'rome', ['centralMediterranean', 'sicily'], [['galley', 1]]), cant('It has a point left, but can’t take a Spear out from there.', 'sicily', ['centralMediterranean'], [['galley', 1], ['spear', 1]], SAME_START)],
  },
  {
    id: 'CAR-6a', title: 'Ashore for this action; the ship sails on', covers: ['CAR-6', 'CAR-7'],
    start: () => quiet({ areas: ['rome'], units: { rome: [['spear', 1], ['galley', 1], ['ltHorse', 1]] } }),
    script: [
      red,
      go('A Galley lands a Light horse in Carthage.', 'rome', ['centralMediterranean', 'carthage'], [['galley', 1], ['ltHorse', 1]]),
      cant('It can’t ride on to Tripolitania.', 'carthage', ['tripolitania'], [['ltHorse', 1]], /landed from ships/),
      go('The Galley, with 1 point left, goes back to sea.', 'carthage', ['centralMediterranean'], [['galley', 1]], has('red', 'carthage', ['ltHorse']), spent('galley', 3)),
    ],
  },
  {
    id: 'CAR-8a', title: 'A stop at sea', covers: ['CAR-8', 'CAR-9'],
    start: () => quiet({ areas: ['rome'], units: { rome: [['spear', 2], ['galley', 1]] } }),
    script: [
      red,
      go('A Galley sails into the Central Mediterranean with a Spear and stops.', 'rome', ['centralMediterranean'], [['galley', 1], ['spear', 1]]),
      cant('The Spear can’t go ashore without it.', 'centralMediterranean', ['carthage'], [['spear', 1]], /need ships/),
      go('Together they go on to Carthage.', 'centralMediterranean', ['carthage'], [['galley', 1], ['spear', 1]], has('red', 'carthage', ['galley', 'spear'])),
      cant('There the Spear has landed: it goes no further.', 'carthage', ['tripolitania'], [['spear', 1]], /landed from ships/),
    ],
  },
  {
    id: 'CAR-10a', title: 'Left at sea, lost at sea', covers: ['CAR-10'],
    start: () => quiet({ areas: ['rome'], units: { rome: [['spear', 2], ['galley', 2], ['elephant', 1]] } }, LATER),
    script: [
      red,
      go('Two Galleys sail out with a Spear and an Elephant.', 'rome', ['centralMediterranean'], [['galley', 2], ['spear', 1], ['elephant', 1]], unitsIn('red', 'centralMediterranean', 4)),
      done('The action ends. The Galleys stay; both land units are lost.', has('red', 'centralMediterranean', ['galley', 'galley'])),
    ],
  },
  {
    id: 'CAR-11a', title: 'A Battleship takes a Fighter further', covers: ['CAR-11', 'CAR-12'],
    start: () => quiet({ areas: ['dacia'], age: 7, units: { dacia: [['rifle', 2], ['battleship', 1], ['fighter', 2]] } }),
    script: [
      red,
      cant('The Bay of Biscay, 6 away, is too far for a Fighter alone.', 'dacia', ['blackSea', 'easternMediterranean', 'centralMediterranean', 'westernMediterranean', 'pillarsOfHercules', 'bayOfBiscay'], [['fighter', 1]], NO_POINTS),
      cant('One Battleship can’t take both a Rifle and a Fighter there.', 'dacia', ['blackSea', 'easternMediterranean', 'centralMediterranean', 'westernMediterranean', 'pillarsOfHercules', 'bayOfBiscay'], [['battleship', 1], ['fighter', 1], ['rifle', 1]], /Fighter hasn't the movement points/),
      go('With a Rifle aboard it goes 3 areas; a Fighter flies along by itself.', 'dacia', ['blackSea', 'easternMediterranean', 'centralMediterranean'], [['battleship', 1], ['fighter', 1], ['rifle', 1]], unitsIn('red', 'centralMediterranean', 3)),
    ],
  },
  {
    id: 'CAR-11b', title: 'Carried, it has moved', covers: ['CAR-11'],
    start: () => quiet({ areas: ['dacia'], age: 7, units: { dacia: [['rifle', 1], ['battleship', 1], ['fighter', 1]] } }),
    script: [
      red,
      go('A Battleship carries a Fighter from Dacia to the Bay of Biscay, 6 areas.', 'dacia', ['blackSea', 'easternMediterranean', 'centralMediterranean', 'westernMediterranean', 'pillarsOfHercules', 'bayOfBiscay'], [['battleship', 1], ['fighter', 1]], unitsIn('red', 'bayOfBiscay', 2)),
      cant('The Fighter can’t take off again in this action.', 'bayOfBiscay', ['normandy'], [['fighter', 1]], /can’t move again/),
    ],
  },
  // ------------------------------------------------------- coasts
  {
    id: 'COA-1a', title: 'Not inland', covers: ['COA-1'],
    start: () => quiet({ areas: ['rome'], units: { rome: [['spear', 1], ['galley', 1]] } }),
    script: [red, cant('A Galley can’t go to the Alps by way of Cis-Alpine.', 'rome', ['cisalpine', 'alps'], [['galley', 1]], /Ships can’t move over land/), go('To the coast of Cis-Alpine it can.', 'rome', ['westernMediterranean', 'cisalpine'], [['galley', 1]], count('red', 'galley', 'cisalpine', 1))],
  },
  {
    id: 'COA-2a', title: 'Not over Yucatan', covers: ['COA-2', 'COA-4'],
    start: () => quiet({ areas: ['cuba', 'yucatan'], units: { cuba: [['spear', 1], ['galley', 2]], yucatan: [['spear', 1]] } }),
    script: [
      red,
      cant('A Galley can’t sail from the Gulf of Mexico through Yucatan to the Gulf of Panama.', 'cuba', ['gulfOfMexico', 'yucatan', 'gulfOfPanama'], [['galley', 1]], /Ships can’t/),
      go('It may go to Yucatan.', 'cuba', ['gulfOfMexico', 'yucatan'], [['galley', 1]]),
      cant('It lies on the north coast now, and can’t leave on the other side.', 'yucatan', ['gulfOfPanama'], [['galley', 1]], lonely),
      go('Back to the Gulf of Mexico it can.', 'yucatan', ['gulfOfMexico'], [['galley', 1]], count('red', 'galley', 'gulfOfMexico', 1)),
    ],
  },
  ...([
    ['a', 'finland', 'poland', 'balticSea', 'arcticOcean', 'Finland', 'the Baltic Sea', 'the Arctic Ocean', ['balticSea', 'finland']],
    ['b', 'georgia', 'dacia', 'blackSea', 'caspianSea', 'Georgia', 'the Black Sea', 'the Caspian Sea', ['blackSea', 'georgia']],
    ['c', 'quebec', 'appalacians', 'northAmericanBasin', 'hudsonBay', 'Quebec', 'the North American Basin', 'Hudson Bay', ['northAmericanBasin', 'quebec']],
  ] as const).map(([x, land, home, sea, other, Land, Sea, Other, path]): EffectCase => ({
    id: `COA-3${x}`, title: `Nor over ${Land}`, covers: ['COA-3', 'COA-4'],
    start: () => quiet({ areas: [home, land], units: { [home]: [['spear', 1], ['galley', 1]] } }),
    script: [
      red,
      go(`A Galley sails over ${Sea} to ${Land}.`, home, [...path], [['galley', 1]]),
      cant(`${Land} lies on ${Other} too, but the Galley can’t cross the land.`, land, [other], [['galley', 1]], lonely),
      go(`It goes back to ${Sea}.`, land, [sea], [['galley', 1]], count('red', 'galley', sea, 1)),
    ],
  })),
  {
    id: 'COA-5a', title: 'A new ship chooses its coast', covers: ['COA-5'],
    start: () => quiet({ areas: ['finland'], units: { finland: [['spear', 1], ['galley', 2]] } }),
    script: [red, go('One Galley built in Finland sails into the Baltic Sea.', 'finland', ['balticSea'], [['galley', 1]], count('red', 'galley', 'balticSea', 1)), go('The other into the Arctic Ocean.', 'finland', ['arcticOcean'], [['galley', 1]], count('red', 'galley', 'arcticOcean', 1))],
  },
  {
    id: 'COA-6a', title: 'Along the coast', covers: ['COA-6', 'COA-8'],
    start: () => quiet({ areas: ['greece'], units: { greece: [['spear', 3], ['galley', 1], ['ltHorse', 1]] } }),
    script: [
      red,
      go('A Galley goes along the coast from Greece to Epirus, with two Spears and a Light horse. They walk: Epirus, mountains, costs them 2, and the Galley 1.', 'greece', ['epirus'], [['galley', 1], ['spear', 2], ['ltHorse', 1]], unitsIn('red', 'epirus', 4), spent('galley', 1), spent('ltHorse', 2, 'Light horse')),
      go('The Light horse wasn’t landed, so it rides on to Thracia with its last point.', 'epirus', ['thracia'], [['ltHorse', 1]], has('red', 'thracia', ['ltHorse'])),
    ],
  },
  {
    id: 'COA-7a', title: 'Not from one sea to another over land', covers: ['COA-7'],
    start: () => quiet({ areas: ['castile'], units: { castile: [['spear', 1], ['galley', 1]] } }),
    script: [
      red,
      cant('Castile lies on the Bay of Biscay, Andalucia on other seas.', 'castile', ['andalucia'], [['galley', 1]], /unless both face the same sea/),
      go('Round Portugal the Galley gets there.', 'castile', ['bayOfBiscay', 'pillarsOfHercules', 'andalucia'], [['galley', 1]], count('red', 'galley', 'andalucia', 1)),
    ],
  },
  // ------------------------------------------------------- canals without option 16
  {
    id: 'CNL-1a', title: 'Through Suez from age 5', covers: ['CNL-1'],
    start: () => quiet({ areas: ['greece'], age: 5, units: { greece: [['rifle', 1], ['shipOfTheLine', 1]] } }, printed),
    script: [red, go('A Ship-of-the-line sails from the Eastern Mediterranean to the Red Sea and on to Yemen.', 'greece', ['easternMediterranean', 'redSea', 'yemen'], [['shipOfTheLine', 1]], spent('shipOfTheLine', 3, 'Ship-of-the-line'), unitsIn('red', 'yemen', 1))],
  },
  {
    id: 'CNL-2a', title: 'Not in age 4', covers: ['CNL-2'],
    start: () => quiet({ areas: ['greece'], age: 4, units: { greece: [['spear', 1], ['shipOfTheLine', 1]] } }, printed),
    script: [red, cant('There is no canal yet for an empire of age 4.', 'greece', ['easternMediterranean', 'redSea'], [['shipOfTheLine', 1]], /canal is closed/)],
  },
  {
    id: 'CNL-3a', title: 'Egypt says no', covers: ['CNL-3', 'CNL-5'],
    start: () => quiet({ areas: ['greece'], age: 5, units: { greece: [['rifle', 1], ['shipOfTheLine', 1]] } }, { ...printed, blue: { areas: ['egypt'], age: 2 } }),
    script: [
      refuse('Green holds no land beside the canal: it can’t close it.', canal('green', null), /no land beside that canal/),
      play('Blue, in Egypt, closes the Suez canal.', canal('blue', null)),
      red,
      cant('Red’s ship can’t pass.', 'greece', ['easternMediterranean', 'redSea'], [['shipOfTheLine', 1]], /canal is closed/),
      play('Blue changes its mind.', canal('blue', 0)),
      go('Now it can.', 'greece', ['easternMediterranean', 'redSea'], [['shipOfTheLine', 1]], unitsIn('red', 'redSea', 1)),
    ],
  },
  {
    id: 'CNL-4a', title: 'Closed to others, not to yourself', covers: ['CNL-4', 'CNL-5'],
    start: () => quiet({ areas: ['palestine'], age: 5, units: { palestine: [['rifle', 4]] } }, { ...printed, orange: { areas: ['greece'], age: 5, owner: 'red', units: { greece: [['rifle', 1], ['shipOfTheLine', 1]] } }, blue: { areas: ['honshu', 'egypt'], age: 5, units: { redSea: [['shipOfTheLine', 1]], egypt: [['archer', 1]] } }, markers: [['orange', 'manoeuvre'], ['red', 'manoeuvre'], ['blue', 'manoeuvre']], deck: [4] }),
    script: [
      play('Red, in Palestine, closes the canal to other players.', canal('red', null)),
      play('Blue, in Egypt, closes it too.', canal('blue', null)),
      play('Orange, of the same player as Red, manoeuvres.', flip('orange', 'manoeuvre')),
      refuse('Red’s word doesn’t stop it, but Blue’s does.', send('orange', 'greece', ['easternMediterranean', 'redSea'], [['shipOfTheLine', 1]]), /canal is closed/),
      play('Orange stays home.', endMovement('orange')),
      red,
      play('Three Rifles march into Egypt.', send('red', 'palestine', ['egypt'], [['rifle', 3]])),
      play('They fight.', endMovement('red')),
      play('Red commits all three.', commit('red', [['rifle', 3]]), holds('red', 'egypt')),
      play('Blue manoeuvres.', flip('blue', 'manoeuvre')),
      refuse('Blue, which has lost Egypt, has no more say; but Red’s word stops its ship now.', send('blue', 'redSea', ['easternMediterranean'], [['shipOfTheLine', 1]]), /canal is closed/),
      play('Red opens the canal. Blue’s own refusal is over too, with its land.', canal('red', 0), check('Nobody beside the canal closes it', (s) => (s.game.canalsDenied ?? []).filter((d) => ['egypt', 'palestine'].some((a) => s.game.areas[a].heldBy === d.empireId)).length, 0)),
      play('Blue’s ship passes.', send('blue', 'redSea', ['easternMediterranean'], [['shipOfTheLine', 1]]), unitsIn('blue', 'easternMediterranean', 1)),
    ],
  },
  {
    id: 'CNL-6a', title: 'Round Denmark in any age', covers: ['CNL-6'],
    start: () => quiet({ areas: ['poland', 'england'], age: 1, units: { poland: [['spear', 1], ['galley', 1]] } }),
    script: [red, go('A Galley of age 1 sails from Poland through the Baltic Sea and the North Sea to England.', 'poland', ['balticSea', 'northSea', 'england'], [['galley', 1]], count('red', 'galley', 'england', 1))],
  },
  // ------------------------------------------------------- Galleys and oceans
  {
    id: 'GAL-1a', title: 'Galleys and the ocean', covers: ['GAL-1'],
    start: () => quiet({ areas: ['portugal'], age: 5, has: ['rutters'], units: { portugal: [['rifle', 1], ['galley', 1], ['shipOfTheLine', 1]] } }),
    script: [
      red,
      cant('Red has Rutters. Still no Galley enters the North Atlantic.', 'portugal', ['bayOfBiscay', 'northAtlantic'], [['galley', 1]], /Galleys can’t enter ocean/),
      go('A Ship-of-the-line does.', 'portugal', ['bayOfBiscay', 'northAtlantic'], [['shipOfTheLine', 1]], unitsIn('red', 'northAtlantic', 1)),
    ],
  },
  {
    id: 'GAL-2a', title: 'Without option 16 nobody needs Rutters', covers: ['GAL-2', 'GAL-1'],
    start: () => quiet({ areas: ['portugal'], age: 5, units: { portugal: [['rifle', 1], ['galley', 1], ['shipOfTheLine', 1]] } }, printed),
    script: [
      red,
      go('A Ship-of-the-line sails into the North Atlantic.', 'portugal', ['bayOfBiscay', 'northAtlantic'], [['shipOfTheLine', 1]], unitsIn('red', 'northAtlantic', 1)),
      cant('A Galley can’t.', 'portugal', ['bayOfBiscay', 'northAtlantic'], [['galley', 1]], /Galleys can’t enter ocean/),
    ],
  },
  {
    id: 'GAL-3a', title: 'Too far from home', covers: ['GAL-3', 'GAL-4', 'GAL-6'],
    start: () => quiet({ areas: ['rome'], age: 5, units: { rome: [['rifle', 1], ['galley', 4], ['shipOfTheLine', 1], ['sword', 1]] } }, { ...LATER, options: { marines: true } }),
    script: [
      red,
      go('A Galley with a Sword and a Ship-of-the-line stop in the Eastern Mediterranean, where Red holds no coast.', 'rome', ['centralMediterranean', 'easternMediterranean'], [['galley', 1], ['shipOfTheLine', 1], ['sword', 1]], unitsIn('red', 'easternMediterranean', 3)),
      go('Another Galley goes through it to Asia Minor.', 'rome', ['centralMediterranean', 'easternMediterranean', 'asiaMinor'], [['galley', 1]], unitsIn('red', 'asiaMinor', 1)),
      go('A third stays in the Western Mediterranean, beside Rome.', 'rome', ['westernMediterranean'], [['galley', 1]]),
      go('And the last, by way of Asia Minor’s sea, to the Black Sea.', 'rome', ['centralMediterranean', 'easternMediterranean', 'blackSea'], [['galley', 1]]),
      done('The action ends. Asia Minor makes the Eastern Mediterranean and the Black Sea home waters: nobody is lost.', unitsIn('red', 'blackSea', 1), count('red', 'galley', 'easternMediterranean', 1), unitsIn('red', 'westernMediterranean', 1)),
    ],
  },
  {
    id: 'GAL-3b', title: 'Lost, with the Sword aboard', covers: ['GAL-3', 'GAL-6'],
    start: () => quiet({ areas: ['rome'], age: 5, units: { rome: [['rifle', 1], ['galley', 1], ['shipOfTheLine', 1], ['sword', 1]] } }, { ...LATER, options: { marines: true } }),
    script: [
      red,
      go('A Galley with a Sword aboard (option 14) and a Ship-of-the-line stop in the Eastern Mediterranean.', 'rome', ['centralMediterranean', 'easternMediterranean'], [['galley', 1], ['sword', 1], ['shipOfTheLine', 1]]),
      done('The action ends. Red holds no coast there: the Galley is lost and the Sword with it. The Ship-of-the-line stays.', has('red', 'easternMediterranean', ['shipOfTheLine'])),
    ],
  },
  {
    id: 'GAL-5a', title: 'A coast taken in time', covers: ['GAL-5'],
    start: () => world({ red: { areas: ['rome'], units: { rome: [['spear', 1], ['galley', 3], ['sword', 2]] } }, blue: { areas: ['honshu', 'cyprus'], units: { cyprus: [['spear', 1]] } }, green: { areas: ['java'] }, ...LATER, deck: [4] }),
    script: [
      red,
      go('Two Galleys land two Swords in Cyprus.', 'rome', ['centralMediterranean', 'easternMediterranean', 'cyprus'], [['galley', 2], ['sword', 2]]),
      go('A third waits in the Eastern Mediterranean.', 'rome', ['centralMediterranean', 'easternMediterranean'], [['galley', 1]]),
      done('Movement is over: the battle for Cyprus.', unitsIn('red', 'easternMediterranean', 1)),
      play('Red commits everybody and takes Cyprus. The Galley outside has a coast of its own.', commit('red', [['galley', 2], ['sword', 2]]), holds('red', 'cyprus'), unitsIn('red', 'easternMediterranean', 1)),
    ],
  },
  {
    id: 'GAL-7a', title: 'The last harbour falls', covers: ['GAL-7'],
    start: () => world({ red: { areas: ['greece'], units: { greece: [['spear', 1], ['sword', 4]] } }, blue: { areas: ['honshu', 'achaea'], units: { achaea: [['spear', 1]], easternMediterranean: [['galley', 1], ['shipOfTheLine', 1]] } }, green: { areas: ['java'] }, ...LATER, deck: [4] }),
    script: [
      red,
      go('Four Swords march on Achaea, Blue’s only land by the Eastern Mediterranean.', 'greece', ['achaea'], [['sword', 4]], count('blue', 'galley', 'easternMediterranean', 1)),
      done('The battle.'),
      play('Red commits all and takes it. Blue’s Galley at sea is lost, its Ship-of-the-line isn’t.', commit('red', [['sword', 4]]), holds('red', 'achaea'), has('blue', 'easternMediterranean', ['shipOfTheLine'])),
    ],
  },
]
