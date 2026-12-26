// Events on artefacts, cities and lands.

import { check, cityIs, disordered, endAction, endMovement, flip, gainsGlory, gainsLevels, gainsMoney, harvested, has, hasElites, hasNot, holds, march, nextTurn, play, refuse, unitsIn, until, world, type EffectCase } from '../kit.ts'
import { armyIs, civilising, event, kingdom, placeMarkers } from './parts.ts'
import type { GameData } from '../../src/types.ts'

const red = { areas: ['rome'] }
/** Cisalpine pays tribute to Red's Rome. */
const tribute = (g: GameData) => void (g.tributes = [{ held: 'rome', neutral: 'cisalpine', empireId: 'red', neutralBy: null }])

export const cases: EffectCase[] = [
  // ------------------------------------------------------------ Chaos
  civilising({
    id: 'E68-1a',
    title: 'Chaos: a wonder is lost',
    covers: ['E68-1', 'E68-2', 'E68-3', 'E68-4'],
    world: { red, blue: { areas: ['greece', 'epirus'], onMap: { greece: ['greatWall', 'summerPalace'] } } },
    hand: ['Chaos'],
    script: [
      refuse('There is no artefact in Epirus.', event('red', 'Chaos', 'epirus'), /area with an artefact/),
      play('Of the two in Greece Red takes the Summer Palace. Blue goes back a level; its Great Wall stands.', event('red', 'Chaos', 'greece', 'summerPalace'), hasNot('blue', 'summerPalace'), has('blue', 'greatWall'), gainsLevels('blue', -1)),
    ],
  }),

  // ------------------------------------------------------------ Land Reforms
  civilising({
    id: 'E91-1a',
    title: 'Land Reforms: all disorder',
    covers: ['E91-1'],
    world: { red: { areas: ['rome', 'sicily', 'apulia'], disordered: ['rome', 'sicily'] }, blue: { areas: ['greece'], disordered: ['greece'] } },
    hand: ['Land Reforms'],
    script: [play('Red calms its own lands: Rome and Sicily. Blue’s Greece stays in disorder.', event('red', 'Land Reforms', 'red', 'disorder'), disordered('greece'))],
  }),
  ...([['revolution', 'E91-2', 'concentratedOwnership'], ['concentratedOwnership', 'E91-3', 'revolution']] as const).map(([gone, effect, kept]) =>
    civilising({
      id: `${effect}a`,
      title: `Land Reforms: instead, ${gone === 'revolution' ? 'the Revolution' : 'Concentrated ownership'}`,
      covers: [effect],
      world: { red: { areas: ['rome', 'sicily'], has: [...(gone === 'revolution' ? ['revolution', 'concentratedOwnership'] : ['concentratedOwnership', 'revolution'])], disordered: ['sicily'] }, blue: { areas: ['greece'] } },
      hand: ['Land Reforms'],
      script: [play(`It is gone. The other red artefact stays, and so does the disorder in Sicily.`, event('red', 'Land Reforms', 'red', gone), hasNot('red', gone), has('red', kept), disordered('sicily'))],
    }),
  ),

  // ------------------------------------------------------------ Vital Heir
  civilising({
    id: 'E2-1a',
    title: 'Vital Heir: every city, even one past the age’s limit',
    covers: ['E2-1', 'E2-2', 'E2-3'],
    world: { red: { areas: ['rome', 'sicily', 'apulia', 'cisalpine'], cities: { rome: 3, sicily: 1, cisalpine: 5 } }, blue: { areas: ['greece'] } },
    hand: ['Vital Heir'],
    script: [play('In age 3 Red may build cities up to 3. Rome’s grows to 5 all the same, Sicily’s to 3; the 5 in Cisalpine, already past the limit, doesn’t grow. Apulia still has none.', event('red', 'Vital Heir', 'red'), cityIs('rome', 5), cityIs('sicily', 3), cityIs('cisalpine', 5), cityIs('apulia', 0))],
  }),

  // ------------------------------------------------------------ Heimat
  civilising({
    id: 'E157-1a',
    title: 'Heimat: a new homeland that pays',
    covers: ['E157-1', 'E157-2', 'E157-4'],
    world: { red: { card: 68, areas: ['rome', 'sicily'] }, blue: { areas: ['greece'] } },
    hand: ['Heimat'],
    script: [
      refuse('Blue’s Greece isn’t Red’s to choose.', event('red', 'Heimat', 'greece'), /own empires/),
      play('Red’s card has no glory for a homeland. Now Sicily is its homeland.', event('red', 'Heimat', 'sicily'), check('Red’s homeland is Sicily', (s) => s.game.empires.red.homeland, 'sicily')),
      play('Red ends its action.', endAction('red')),
      until('At Harvest it takes 1 glory for it.', nextTurn, harvested('red', 'homeland', 1)),
    ],
  }),
  civilising({
    id: 'E157-3a',
    title: 'Heimat: a homeland lost',
    covers: ['E157-3'],
    world: { red: { card: 68, areas: ['rome', 'sicily'], disordered: ['sicily'] }, blue: { areas: ['greece', 'apulia'] }, hands: { blue: ['Anschluss!'] } },
    later: [['blue', 'civilise']],
    hand: ['Heimat'],
    script: [
      play('Red makes Sicily its homeland.', event('red', 'Heimat', 'sicily')),
      play('Red ends its action.', endAction('red')),
      play('Blue civilises.', flip('blue', 'civilise')),
      play('It takes over Sicily, which is in disorder.', event('blue', 'Anschluss!', 'blue', 'sicily'), holds('blue', 'sicily')),
      play('Blue ends its action.', endAction('blue')),
      until('At Harvest Red loses 1 glory for its homeland.', nextTurn, harvested('red', 'homeland', -1)),
    ],
  }),

  // ------------------------------------------------------------ Freikorps
  civilising({
    id: 'E155-1a',
    title: 'Freikorps: a unit in every quiet city',
    covers: ['E155-1', 'E155-2', 'E155-3', 'E155-4'],
    world: { red: { areas: ['rome', 'sicily', 'apulia', 'cisalpine'], cities: { sicily: 3, cisalpine: 1 }, disordered: ['cisalpine'] }, blue: { areas: ['greece'] } },
    hand: ['Freikorps'],
    script: [
      refuse('In age 3 it can’t raise Rifles.', event('red', 'Freikorps', 'red', 'rifle'), /choose/),
      play('Swords come to Rome and Sicily. Apulia has no city and Cisalpine is in disorder: none there. Red gets an elite marker, and pays nothing.', event('red', 'Freikorps', 'red', 'sword'), armyIs('red', 'rome', { spear: 1, sword: 1 }, 'A Sword joins the Spear in Rome'), armyIs('red', 'sicily', { spear: 1, sword: 1 }, 'And in Sicily'), unitsIn('red', 'apulia', 1), unitsIn('red', 'cisalpine', 1), hasElites('red', 1), gainsMoney('red', 0)),
    ],
  }),

  // ------------------------------------------------------------ Anschluss!
  civilising({
    id: 'E112-1a',
    title: 'Anschluss!: a neighbour in disorder comes over',
    covers: ['E112-1', 'E112-2', 'E112-3', 'E112-5'],
    world: { red, blue: { areas: ['greece', 'cisalpine', 'apulia', 'alps'], units: { cisalpine: [['spear', 2]] }, disordered: ['cisalpine', 'alps'] } },
    hand: ['Anschluss!'],
    script: [
      refuse('Apulia is Blue’s, but not in disorder.', event('red', 'Anschluss!', 'red', 'apulia'), /choose/),
      refuse('The Alps are, but not next to Red’s Rome.', event('red', 'Anschluss!', 'red', 'alps'), /choose/),
      play('Cisalpine goes over to Red with its 2 Spears.', event('red', 'Anschluss!', 'red', 'cisalpine'), holds('red', 'cisalpine'), unitsIn('red', 'cisalpine', 2), unitsIn('blue', 'cisalpine', 0)),
    ],
  }),
  civilising({
    id: 'E112-3a',
    title: 'Anschluss!: not with a leader there, not a capital',
    covers: ['E112-3', 'E112-4'],
    world: { red: { areas: ['rome'] }, blue: { areas: ['greece', 'cisalpine'], disordered: ['cisalpine'], leaders: { cisalpine: ['artist'] } }, green: { areas: ['apulia'], disordered: ['apulia'] } },
    hand: ['Anschluss!'],
    script: [
      refuse('Blue’s Cisalpine is in disorder, but its Artist is there.', event('red', 'Anschluss!', 'red', 'cisalpine'), /choose|nothing|no /i),
      refuse('Green’s Apulia is its capital.', event('red', 'Anschluss!', 'red', 'apulia'), /choose|nothing|no /i),
    ],
  }),
  civilising({
    id: 'E112-6a',
    title: 'Anschluss!: a neutral kingdom, with option 10',
    covers: ['E112-6'],
    world: { red, blue: { areas: ['greece'] }, options: { neutralKingdoms: true }, edit: kingdom('apulia', 'archer', 2) },
    hand: ['Anschluss!'],
    script: [play('The kingdom in Apulia, quiet as it is, joins Red with its 2 Archers.', event('red', 'Anschluss!', 'red', 'apulia'), holds('red', 'apulia'), unitsIn('red', 'apulia', 2))],
  }),

  // ------------------------------------------------------------ Union
  civilising({
    id: 'E154-1a',
    title: 'Union: a unit in each empty land next door',
    covers: ['E154-1', 'E154-2'],
    world: { red: { areas: ['gaul'] }, blue: { areas: ['greece', 'alps'] } },
    hand: ['Union'],
    script: [play('Around Gaul lie Aragon, Cisalpine, Gascony, Burgundy and Normandy, all empty, and the Alps, which Blue holds. Red raises a Sword in each of the five.', event('red', 'Union', 'gaul', 'unit:sword'), ...['aragon', 'cisalpine', 'gascony', 'burgundy', 'normandy'].flatMap((a) => [holds('red', a), unitsIn('red', a, 1)]), holds('blue', 'alps'), unitsIn('red', 'alps', 0), gainsMoney('red', 0))],
  }),
  civilising({
    id: 'E154-3a',
    title: 'Union: a kingdom instead, with option 10',
    covers: ['E154-3'],
    world: { red, blue: { areas: ['greece'] }, options: { neutralKingdoms: true }, edit: kingdom('apulia', 'archer', 2) },
    hand: ['Union'],
    script: [play('Red takes over the kingdom in Apulia. Then Cisalpine, empty, gets nothing.', event('red', 'Union', 'rome', 'convert:apulia'), holds('red', 'apulia'), unitsIn('red', 'apulia', 2), unitsIn('red', 'cisalpine', 0))],
  }),

  // ------------------------------------------------------------ New World
  civilising({
    id: 'E16-1a',
    title: 'New World: four lands across the sea',
    covers: ['E16-1', 'E16-3'],
    world: { red: { areas: ['rome', 'sicily', 'egypt'], units: { rome: [['spear', 1]], egypt: [['spear', 6]] } }, blue: { areas: ['greece'] } },
    hand: ['New World'],
    script: [
      refuse('Sicily is on the capital’s own continent.', event('red', 'New World', 'sicily', 'apulia'), /another continent|choose/),
      refuse('Five are too many.', event('red', 'New World', 'egypt', 'cyrenaica|nubia|sudan|palestine|arabia'), /at most 4|choose/),
      play('From Egypt, in Africa, Red takes Cyrenaica, Nubia, Sudan and Palestine, with a Spear from Egypt in each.', event('red', 'New World', 'egypt', 'cyrenaica|nubia|sudan|palestine'), ...['cyrenaica', 'nubia', 'sudan', 'palestine'].flatMap((a) => [holds('red', a), unitsIn('red', a, 1)]), unitsIn('red', 'egypt', 2)),
    ],
  }),
  civilising({
    id: 'E16-2a',
    title: 'New World: no area is left empty',
    covers: ['E16-2'],
    world: { red: { areas: ['rome', 'egypt'], units: { egypt: [['spear', 3]] } }, blue: { areas: ['greece'] } },
    hand: ['New World'],
    script: [
      refuse('With one Spear in Rome and 3 in Egypt Red can spare 2, not 3.', event('red', 'New World', 'egypt', 'cyrenaica|nubia|sudan'), /without leaving an area empty/),
      play('It takes Nubia and Sudan.', event('red', 'New World', 'egypt', 'nubia|sudan'), holds('red', 'nubia'), holds('red', 'sudan'), unitsIn('red', 'egypt', 1), unitsIn('red', 'rome', 1)),
    ],
  }),
  civilising({
    id: 'E16-4a',
    title: 'New World: a kingdom counts for two, with option 10',
    covers: ['E16-4'],
    world: { red: { areas: ['rome', 'egypt'], units: { egypt: [['spear', 6]] } }, blue: { areas: ['greece'] }, options: { neutralKingdoms: true }, edit: kingdom('nubia', 'archer', 2) },
    hand: ['New World'],
    script: [
      refuse('The kingdom in Nubia and 3 empty areas make 5.', event('red', 'New World', 'egypt', 'nubia|cyrenaica|sudan|palestine'), /counts as 2/),
      play('With 2 empty areas it is 4. Nubia joins with its own 2 Archers.', event('red', 'New World', 'egypt', 'nubia|cyrenaica|sudan'), armyIs('red', 'nubia', { archer: 2 }, 'Red’s 2 Archers stand in Nubia'), holds('red', 'cyrenaica'), holds('red', 'sudan'), unitsIn('red', 'egypt', 4)),
    ],
  }),

  // ------------------------------------------------------------ Tribute
  civilising({
    id: 'E27-4a',
    title: 'Tribute: a marker between a neutral land and one that is held',
    covers: ['E27-4'],
    world: { red, blue: { areas: ['greece', 'apulia'] } },
    hand: ['Tribute'],
    script: [
      refuse('Apulia next to Rome is Blue’s, not neutral.', event('red', 'Tribute', 'rome', 'apulia'), /choose/),
      refuse('Nobody holds Epirus.', event('red', 'Tribute', 'epirus', 'thracia'), /./),
      play('Cisalpine is to pay tribute to Rome.', event('red', 'Tribute', 'rome', 'cisalpine'), check('Cisalpine pays tribute to Red’s Rome', (s) => s.game.tributes?.map((t) => [t.neutral, t.held, t.empireId]) ?? [], [['cisalpine', 'rome', 'red']]), holds('red', 'cisalpine', false)),
    ],
  }),
  {
    id: 'E27-1a',
    title: 'Tribute: it pays as if it were held',
    covers: ['E27-1'],
    start: () => world({ red, blue: { areas: ['greece'] }, markers: [['red', 'production']], edit: tribute }),
    script: [play('Red produces: 3 for Rome, 1 for its city and 3 for Cisalpine, less 1 for its Spear.', flip('red', 'production'), gainsMoney('red', 6), unitsIn('red', 'cisalpine', 0))],
  },
  {
    id: 'E27-2a',
    title: 'Tribute: broken by whoever takes the land',
    covers: ['E27-2', 'E27-3'],
    start: () => world({ red, blue: { areas: ['greece', 'gaul'], units: { gaul: [['spear', 2]] } }, markers: [['blue', 'manoeuvre'], ['green', 'civilise']], edit: tribute }),
    script: [
      play('Blue manoeuvres.', flip('blue', 'manoeuvre')),
      play('A Spear goes from Gaul to Cisalpine: the tribute is broken, and Blue loses 1 glory.', march('blue', 'gaul', ['cisalpine'], { count: 1 }), holds('blue', 'cisalpine'), gainsGlory('blue', -1), gainsGlory('red', 0)),
      play('Blue ends its movement.', endMovement('blue'), check('There is no tribute marker left', (s) => s.game.tributes ?? [], [])),
      until('The turn ends.', nextTurn),
      play('In the next turn Red places its marker,', placeMarkers('red', { red: 'production' })),
      play('and Blue,', placeMarkers('blue', { blue: 'civilise' })),
      play('and Green.', placeMarkers('green', { green: 'civilise' })),
      play('Red produces: 3 for Rome and 1 for its city, less 1 for its Spear. Cisalpine pays nothing any more.', flip('red', 'production'), gainsMoney('red', 3)),
    ],
  },
]
