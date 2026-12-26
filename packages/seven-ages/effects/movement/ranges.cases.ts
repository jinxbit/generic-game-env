// How far each unit goes and what the land costs.

import { UNIT_TYPES } from '../../src/data/units.ts'
import { placeName, unitsIn, type EffectCase } from '../kit.ts'
import { cant, count, go, NO_POINTS, quiet, red, spent } from './parts.ts'

/** Nine areas that cost 1 each: over the desert for land units, by sea and on over the Arctic for ships and aircraft. */
const DESERT = ['cyrenaica', 'tripolitania', 'sahara', 'mali', 'senegal']
const WATER = ['blackSea', 'easternMediterranean', 'centralMediterranean', 'westernMediterranean', 'pillarsOfHercules', 'bayOfBiscay', 'northSea', 'norwegianCoast', 'arcticOcean', 'yamal']
/** The printed movement points, as the list has them. */
const POINTS: Record<string, number> = {
  spear: 2, rifle: 2, sword: 2, motorised: 3, archer: 2, cannon: 2, catapult: 2, artillery: 2, chariot: 3, knight: 3, ltHorse: 3, tank: 4, hsArcher: 3, horseArtillery: 3,
  galley: 3, cruiser: 5, shipOfTheLine: 4, battleship: 6, fighter: 5, bomber: 7, elephant: 2, nuke: 9,
}

const ranges = UNIT_TYPES.filter((t) => t.id !== 'starwars').map((t, i): EffectCase => {
  const n = POINTS[t.id]
  const byLand = !['ship', 'aircraft', 'nuke'].includes(t.cls)
  const [home, way] = byLand ? ['egypt', DESERT] : ['dacia', WATER]
  return {
    id: `PTS-${i + 1}a`, title: `${t.name}: ${n} movement points`, covers: [`PTS-${i + 1}`],
    start: () => quiet({ areas: [home, ...(byLand ? DESERT : [])], age: 7, units: { [home]: [['motorised', 1], [t.id, t.id === 'motorised' ? 2 : 1]] } }),
    script: [
      red,
      cant(`Every area on the way to ${placeName(way[n])} costs 1. It is ${n + 1} away: too far.`, home, way.slice(0, n + 1), [[t.id, 1]], NO_POINTS),
      go(`${placeName(way[n - 1])}, ${n} away, it reaches${t.id === 'rifle' ? ', where another Rifle stands guard' : ''}.`, home, way.slice(0, n), [[t.id, 1]], count('red', t.id, way[n - 1], t.id === 'rifle' ? 2 : 1, t.name)),
    ],
  }
})

/** A Spear (2 points) goes into an area of this land and on into the next one. */
interface Land { land: string; cost: number; from: string; to: string; next: string; then?: string }
const LANDS: Land[] = [
  { land: 'Fertile land', cost: 1, from: 'mesopotamia', to: 'assyria', next: 'syria', then: 'palestine' },
  { land: 'Forest', cost: 1, from: 'karelia', to: 'smolensk', next: 'muscovy', then: 'gorky' },
  { land: 'Jungle', cost: 2, from: 'siam', to: 'champa', next: 'cambodia' },
  { land: 'Mountains', cost: 2, from: 'cisalpine', to: 'alps', next: 'austria' },
  { land: 'Steppe', cost: 1, from: 'volga', to: 'mordovia', next: 'bashkir', then: 'kalmyk' },
  { land: 'Tundra', cost: 2, from: 'finland', to: 'lapland', next: 'sweden' },
  { land: 'Desert', cost: 1, from: 'egypt', to: 'cyrenaica', next: 'tripolitania', then: 'sahara' },
]

const lands = LANDS.map(({ land, cost, from, to, next, then }, i): EffectCase => ({
  id: `CST-${i + 1}a`, title: `${land}: ${cost}`, covers: [`CST-${i + 1}`],
  start: () => quiet({ areas: [from, to, next, ...(then ? [then] : [])], units: { [from]: [['spear', 3]] } }),
  script: [
    red,
    go(`A Spear goes from ${placeName(from)} to ${placeName(to)}.`, from, [to], [['spear', 1]], spent('spear', cost)),
    ...(then
      ? [go(`Another goes through it to ${placeName(next)}, which costs 1 too.`, from, [to, next], [['spear', 1]], spent('spear', 2)), cant(`Its 2 points are used: ${placeName(then)} is too far.`, next, [then], [['spear', 2]], NO_POINTS)]
      : [cant(`Another can’t go through it to ${placeName(next)}: ${placeName(to)} takes both its points.`, from, [to, next], [['spear', 1]], NO_POINTS)]),
  ],
}))

export const cases: EffectCase[] = [
  ...ranges,
  {
    id: 'PTS-23a', title: 'Star Wars: anywhere, in one move', covers: ['PTS-23'],
    start: () => quiet({ areas: ['rome'], age: 7, level: 49, units: { rome: [['motorised', 1], ['starwars', 1]] } }),
    script: [red, go('Star Wars go from Rome straight to Peru.', 'rome', ['peru'], [['starwars', 1]], unitsIn('red', 'peru', 1)), go('And from there on to the South Pacific.', 'peru', ['southPacific'], [['starwars', 1]], unitsIn('red', 'southPacific', 1))],
  },
  ...lands,
  {
    id: 'CST-8a', title: 'Ships and aircraft pay 1 for mountains and jungle too', covers: ['CST-8'],
    start: () => quiet({ areas: ['rome'], age: 7, units: { rome: [['motorised', 1], ['galley', 1], ['fighter', 1]] } }),
    script: [
      red,
      go('A Galley sails over the Central Mediterranean to Epirus, a mountain coast.', 'rome', ['centralMediterranean', 'epirus'], [['galley', 1]], spent('galley', 2)),
      go('A Fighter flies over Apulia, the sea and Epirus to Dacia: two mountains, a sea and a forest.', 'rome', ['apulia', 'centralMediterranean', 'epirus', 'dacia'], [['fighter', 1]], spent('fighter', 4)),
    ],
  },
  {
    id: 'CST-9a', title: 'One point left isn’t enough for a mountain', covers: ['CST-9'],
    start: () => quiet({ areas: ['rome', 'cisalpine'], units: { rome: [['spear', 2]] } }),
    script: [
      red,
      go('A Spear goes from Rome to Cis-Alpine, for 1 of its 2 points.', 'rome', ['cisalpine'], [['spear', 1]], spent('spear', 1)),
      cant('The Alps cost 2.', 'cisalpine', ['alps'], [['spear', 2]], NO_POINTS),
      go('Gaul, a forest, costs 1.', 'cisalpine', ['gaul'], [['spear', 1]], unitsIn('red', 'gaul', 1)),
    ],
  },
  {
    id: 'CST-10a', title: 'A river and a crossing arrow are free', covers: ['CST-10'],
    start: () => quiet({ areas: ['egypt', 'andalucia', 'cyrenaica'], units: { egypt: [['spear', 2]], andalucia: [['spear', 2]] } }),
    script: [
      red,
      go('A Spear crosses the Nile to Cyrenaica, a desert.', 'egypt', ['cyrenaica'], [['spear', 1]], spent('spear', 1)),
      go('Another crosses the strait from Andalucia to Mauretania, a mountain: 2, as ever.', 'andalucia', ['mauretania'], [['spear', 1]], spent('spear', 2), unitsIn('red', 'mauretania', 1)),
    ],
  },
]
