// Events of a Production: played by its owner once the income is in and
// before anything is built, or by a neighbour at its start. The sums are
// worked out in each step from the printed incomes: fertile land 3, mountain
// 2, sea 3, a city its value, oil 4 (age 7), and 1 a unit for upkeep.

import { build, by, check, disordered, endAction, endMovement, flip, gainsMoney, hasElites, holds, march, play, refuse, unitsIn, world, type EffectCase } from '../kit.ts'
import { armyIs, event, mayPlay, passWindow, producing } from './parts.ts'

const FINANCIER = 'Brilliant Financier'
const FISHY = 'Something’s Fishy'
const blue = { areas: ['greece'] }

export const cases: EffectCase[] = [
  producing({
    id: 'C107-1a',
    title: 'Brilliant Financier: the income once more',
    covers: ['C107-1', 'C107-3', 'C107-4'],
    world: { red: { areas: ['rome', 'sicily'] }, blue },
    hand: [FINANCIER],
    script: [
      refuse('It isn’t Blue’s Production.', event('red', FINANCIER, 'blue'), /this action|own|whose/i),
      play('Rome paid 3 and 1 for its city, Sicily 3: 7 more. Upkeep isn’t income.', event('red', FINANCIER, 'red'), gainsMoney('red', 7)),
    ],
  }),
  producing({
    id: 'C107-2a',
    title: 'Brilliant Financier: under Autocracy',
    covers: ['C107-2'],
    world: { red: { areas: ['rome', 'sicily'], has: ['autocracy'] }, blue },
    hand: [FINANCIER],
    script: [play('Autocracy halved Red’s income of 7 to 4. It gets another 4, not 7.', event('red', FINANCIER, 'red'), gainsMoney('red', 4))],
  }),
  producing({
    id: 'C107-4a',
    title: 'Brilliant Financier: too late once building has begun',
    covers: ['C107-4'],
    world: { red: { areas: ['rome', 'sicily'] }, blue },
    hand: [FINANCIER],
    script: [
      play('Red builds a Sword in Rome.', build('red', 'sword', 'rome')),
      refuse('Now it is too late for the financier.', event('red', FINANCIER, 'red'), /before/),
    ],
  }),

  producing({
    id: 'C58-1a',
    title: 'Bumper Harvest: what the land itself pays',
    covers: ['C58-1', 'C58-2', 'C58-3', 'C58-4'],
    world: { red: { areas: ['rome', 'dacia'], age: 7, cities: { rome: 5 }, units: { rome: [['rifle', 1]], dacia: [['rifle', 1]], centralMediterranean: [['cruiser', 1]] } }, blue: { ...blue, age: 7 }, green: { areas: ['honshu'], age: 7 } },
    hand: ['Bumper Harvest'],
    script: [play('Rome pays 3 more and Dacia 3. The city of 5 in Rome, the oil in Dacia and the sea pay nothing more.', event('red', 'Bumper Harvest', 'red'), gainsMoney('red', 6))],
  }),

  // ------------------------------------------------------------ Drought
  {
    id: 'C100-1a',
    title: 'Drought: a neighbour halves what the land pays',
    covers: ['C100-1', 'C100-2', 'C100-3'],
    start: () => world({ red: { areas: ['rome', 'sicily'], cities: { rome: 3 }, units: { rome: [['spear', 1]], sicily: [['spear', 1]], centralMediterranean: [['galley', 1]] } }, blue, markers: [['red', 'production']], hands: { blue: ['Drought'] } }),
    script: [
      play('Red turns to Production. Blue, in Range, may play a card first.', flip('red', 'production'), mayPlay('blue')),
      play('It plays Drought on Red.', event('blue', 'Drought', 'red')),
      play('Blue is done, and the income comes in: Rome’s 3 and its city’s 3 are halved, and Sicily’s 3, to 4.5. The sea pays its 3: 7.5, rounded to 8. Upkeep takes 3.', passWindow('blue'), gainsMoney('red', 5)),
    ],
  },

  // ------------------------------------------------------------ Colonial Taxes
  producing({
    id: 'C122-1a',
    title: 'Colonial Taxes: twice from abroad',
    covers: ['C122-1', 'C122-2', 'C122-4'],
    world: { red: { areas: ['rome', 'sicily', 'carthage', 'numidia'], units: { centralMediterranean: [['galley', 1]] } }, blue },
    hand: ['Colonial Taxes'],
    script: [play('Carthage pays its 3 again and Numidia its 2, both in Africa. Rome, Sicily and the sea pay nothing more. Carthage, which paid the most, is disordered.', event('red', 'Colonial Taxes', 'red'), gainsMoney('red', 5), disordered('carthage'))],
  }),
  producing({
    id: 'C122-3a',
    title: 'Colonial Taxes: which land is disordered',
    covers: ['C122-3'],
    world: { red: { areas: ['rome', 'carthage', 'syria', 'numidia'] }, blue },
    hand: ['Colonial Taxes'],
    script: [
      refuse('Numidia paid only 2: it can’t be the one.', event('red', 'Colonial Taxes', 'red', 'numidia'), /choose/),
      play('Carthage and Syria paid 3 each. Red lets it fall on Syria.', event('red', 'Colonial Taxes', 'red', 'syria'), gainsMoney('red', 8), disordered('syria')),
    ],
  }),
  producing({
    id: 'C122-5a',
    title: 'Colonial Taxes: no capital, no colonies',
    covers: ['C122-5'],
    world: { red: { areas: ['rome', 'carthage'] }, blue, edit: (g) => { g.empires.red.capital = null; g.areas.rome.capitalOf = null } },
    hand: ['Colonial Taxes'],
    script: [refuse('Red has lost its capital.', event('red', 'Colonial Taxes', 'red'), /no capital/)],
  }),

  // ------------------------------------------------------------ the sea
  {
    id: 'C25-1a',
    title: 'Something’s Fishy: half from the sea, and its oil',
    covers: ['C25-1', 'C25-2', 'C25-3'],
    start: () => world({ red: { areas: ['rome'], age: 7, units: { rome: [['rifle', 1]], northSea: [['cruiser', 1]], bayOfBiscay: [['cruiser', 1]] } }, blue: { ...blue, age: 7 }, green: { areas: ['honshu'], age: 7 }, markers: [['red', 'production']], hands: { blue: [FISHY] } }),
    script: [
      play('Red turns to Production. Blue may play a card first.', flip('red', 'production'), mayPlay('blue')),
      play('It plays Something’s Fishy.', event('blue', FISHY)),
      play('Blue is done, and the income comes in: the North Sea with its oil pays 7 and the Bay of Biscay 3, so 5 instead of 10. Rome pays its 4 in full. Upkeep takes 3.', passWindow('blue'), gainsMoney('red', 6)),
    ],
  },
  producing({
    id: 'C158-1a',
    title: 'Fruits de Mer: twice from the sea, and its oil',
    covers: ['C158-1', 'C158-2'],
    world: { red: { areas: ['rome'], age: 7, units: { rome: [['rifle', 1]], northSea: [['cruiser', 1]], bayOfBiscay: [['cruiser', 1]] } }, blue: { ...blue, age: 7 }, green: { areas: ['honshu'], age: 7 } },
    hand: ['Fruits de Mer'],
    script: [play('The North Sea with its oil pays 7 more and the Bay of Biscay 3. Rome pays nothing more.', event('red', 'Fruits de Mer', 'red'), gainsMoney('red', 10))],
  }),

  // ------------------------------------------------------------ Militia
  producing({
    id: 'C83-1a',
    title: 'Militia: no upkeep',
    covers: ['C83-1', 'C83-2'],
    world: { red: { areas: ['rome'], units: { rome: [['spear', 6]] }, elites: 2 }, blue },
    hand: ['Militia'],
    script: [play('Red gets back the 6 it paid for its units, and loses one of its 2 elite markers.', event('red', 'Militia', 'red'), gainsMoney('red', 6), hasElites('red', 1))],
  }),
  producing({
    id: 'C83-3a',
    title: 'Militia: units that couldn’t be paid',
    covers: ['C83-3', 'C83-4'],
    world: { red: { areas: ['rome'], money: 0, units: { rome: [['spear', 9]] } }, blue },
    hand: ['Militia'],
    script: [play('Red has 4 money for 9 units, and would have to send 5 home. With the militia it keeps them all, and its money. It has no elite marker to lose.', event('red', 'Militia', 'red'), unitsIn('red', 'rome', 9), check('Red has 4 money', (s) => s.game.empires.red.money, 4), hasElites('red', 0))],
  }),

  // ------------------------------------------------------------ Patrie en Danger
  producing({
    id: 'C145-1a',
    title: 'Patrie en Danger: units at half cost',
    covers: ['C145-1', 'C145-2', 'C145-3'],
    world: { red: { areas: ['rome', 'sicily', 'apulia'], elites: 1 }, blue },
    hand: ['Patrie en Danger'],
    script: [
      play('Red plays it, and loses its elite marker.', event('red', 'Patrie en Danger', 'red'), hasElites('red', 0), gainsMoney('red', 0)),
      play('An Archer in Rome costs 1.5, not 3: 2 for now.', build('red', 'archer', 'rome'), gainsMoney('red', -2)),
      play('A second one in Sicily makes 3 for the two: 1 more.', build('red', 'archer', 'sicily'), gainsMoney('red', -1)),
      play('A third in Apulia makes 4.5, so 5: 2 more.', build('red', 'archer', 'apulia'), gainsMoney('red', -2)),
    ],
  }),
  producing({
    id: 'C145-4a',
    title: 'Patrie en Danger: not in a World war',
    covers: ['C145-4'],
    world: { red: { areas: ['rome'], age: 7 }, blue: { ...blue, age: 7, has: ['worldWar'] }, green: { areas: ['honshu'], age: 7 } },
    hand: ['Patrie en Danger'],
    script: [refuse('Blue has a World war on its card.', event('red', 'Patrie en Danger', 'red'), /World War/i)],
  }),

  // ------------------------------------------------------------ Mass Mobilisation
  producing({
    id: 'C97-1a',
    title: 'Mass Mobilisation: as many as you like',
    covers: ['C97-1', 'C97-2', 'C97-3'],
    world: { red: { areas: ['rome', 'apulia', 'hungary'] }, blue },
    hand: ['Mass Mobilisation'],
    script: [
      play('Red builds a Spear in Apulia, which has no city.', build('red', 'spear', 'apulia')),
      refuse('A second one there is too many.', build('red', 'spear', 'apulia'), /Apulia|area/),
      play('It mobilises the masses.', event('red', 'Mass Mobilisation', 'red')),
      play('Now 2 Archers more go to Apulia.', build('red', 'archer', 'apulia', 2), unitsIn('red', 'apulia', 4)),
      refuse('A Galley still can’t be built inland, in Hungary.', build('red', 'galley', 'hungary'), /Hungary|sea|coast/i),
    ],
  }),

  // ------------------------------------------------------------ Mercenaries
  producing({
    id: 'C3-1a',
    title: 'Mercenaries: what a neighbour can build',
    covers: ['C3-1', 'C3-2'],
    world: { red: { areas: ['rome'], age: 2 }, blue: { ...blue, level: 17 }, green: { areas: ['honshu'], level: 28 } },
    hand: ['Mercenaries'],
    script: [
      refuse('Red, at level 8, can’t build Knights.', build('red', 'knight', 'rome'), /Knight/),
      play('It hires mercenaries.', event('red', 'Mercenaries', 'red')),
      play('Blue in Greece, at level 17, builds Knights: now Red does too.', build('red', 'knight', 'rome'), armyIs('red', 'rome', { spear: 1, knight: 1 }, 'A Knight stands in Rome')),
      refuse('Green in Honshu builds Rifles, but it is out of Range.', build('red', 'rifle', 'rome'), /Rifle/),
    ],
  }),
  // ------------------------------------------------------------ Mechanica Miraculum
  producing({
    id: 'C61-1a',
    title: 'Mechanica Miraculum: four levels ahead',
    covers: ['C61-1'],
    world: { red: { areas: ['rome'], level: 8 }, blue },
    hand: ['Mechanica Miraculum'],
    script: [
      refuse('Red, at level 8, can’t build Swords, of level 12.', build('red', 'sword', 'rome'), /Sword/),
      play('It marvels at its machines.', event('red', 'Mechanica Miraculum', 'red')),
      play('Now it builds a Sword.', build('red', 'sword', 'rome'), unitsIn('red', 'rome', 2)),
    ],
  }),
  producing({
    id: 'C61-2a',
    title: 'Mechanica Miraculum: not five',
    covers: ['C61-2'],
    world: { red: { areas: ['rome'], level: 20 }, blue },
    hand: ['Mechanica Miraculum'],
    script: [
      play('Red, at level 20, marvels at its machines.', event('red', 'Mechanica Miraculum', 'red')),
      play('A Ship-of-the-line, of level 23, is within its 4.', build('red', 'shipOfTheLine', 'rome')),
      refuse('A Cannon, of level 25, isn’t.', build('red', 'cannon', 'rome'), /Cannon/),
    ],
  }),

  // ------------------------------------------------------------ Secret Mobilisation
  producing({
    id: 'C79-1a',
    title: 'Secret Mobilisation: a reserve for anybody’s Manoeuvre',
    covers: ['C79-1', 'C79-2', 'C79-4'],
    world: { red: { areas: ['rome', 'apulia'] }, blue },
    later: [['blue', 'manoeuvre'], ['green', 'civilise']],
    hand: ['Secret Mobilisation'],
    script: [
      play('Red mobilises in secret.', event('red', 'Secret Mobilisation', 'red')),
      play('A Sword for Rome and', build('red', 'sword', 'rome'), unitsIn('red', 'rome', 1)),
      play('one for Apulia go to its card, not to the map.', build('red', 'sword', 'apulia'), unitsIn('red', 'apulia', 1), check('Red has 2 units in reserve', (s) => s.game.empires.red.reserve?.length, 2)),
      play('Red ends its action.', endAction('red')),
      play('Blue turns to Manoeuvre. Red is asked first.', flip('blue', 'manoeuvre'), mayPlay('red')),
      refuse('Cisalpine isn’t Red’s.', by('red', { type: 'PLACE_RESERVE', empireId: 'red', area: 'cisalpine' }), /controls/),
      play('It puts both in Apulia, opposite Greece.', by('red', { type: 'PLACE_RESERVE', empireId: 'red', area: 'apulia' }), armyIs('red', 'apulia', { spear: 1, sword: 2 }, 'A Spear and 2 Swords stand in Apulia')),
    ],
  }),
  producing({
    id: 'C79-3a',
    title: 'Secret Mobilisation: placed in one’s own movement, and off they go',
    covers: ['C79-3'],
    world: { red: { areas: ['rome'], cities: { rome: 3 } }, blue, edit: (g) => void g.markers.push({ id: 'm9', owner: 'p1', face: 'manoeuvre', empireId: 'red', flipped: false, usedAs: null }) },
    later: [['green', 'civilise']],
    hand: ['Secret Mobilisation'],
    script: [
      play('Red mobilises in secret.', event('red', 'Secret Mobilisation', 'red')),
      play('It builds 2 Swords.', build('red', 'sword', 'rome', 2)),
      play('Red ends its action.', endAction('red')),
      play('It turns to Manoeuvre with its second marker.', flip('red', 'manoeuvre')),
      play('It places its reserve in Rome,', by('red', { type: 'PLACE_RESERVE', empireId: 'red', area: 'rome' }), unitsIn('red', 'rome', 3)),
      play('and marches both Swords on to Cisalpine.', march('red', 'rome', ['cisalpine'], { count: 2, type: 'sword' }), armyIs('red', 'cisalpine', { sword: 2 }, '2 Swords stand in Cisalpine')),
      play('Red ends its movement.', endMovement('red'), holds('red', 'cisalpine')),
    ],
  }),
]
