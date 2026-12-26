// Specials about land: its Range, what areas pay, which ones count at Harvest,
// where the empire may build two cities at once, and how it moves.

import { CE_MAP } from '../../src/data/maps/ce.ts'
import { by, check, cityIs, endAction, flip, gainsMoney, harvested, march, nextTurn, placeName, play, refuse, tradeWith, unitsIn, until, world, type EffectCase, type EmpireSpec, type Move, type Seat } from '../kit.ts'
import { actionOver, alone, barbarian, beforeStart, empire, far, home, nameOf, orders, rise } from './parts.ts'

const urbanise = (seat: Seat, ...areas: string[]): Move => by(seat, { type: 'URBANISE', areas })

/** Its Range: a partner as far as its Range goes, and one an area further. */
const reaches = (no: number, k: number, age: number, bonus: number, near: string, beyond: string, letter = 'a'): EffectCase => ({
  id: `E${no}-${k}${letter}`,
  title: `${nameOf(no)}: Range ${age + bonus} in age ${age}`,
  covers: [`E${no}-${k}`],
  start: () => world({ red: empire(no, { areas: [home(no)], age }), blue: { areas: [near], age }, green: { areas: [beyond], age }, markers: [['red', 'trade']], hands: { red: [153], blue: [152], green: [155] } }),
  script: [
    play(`Red, the ${nameOf(no)}, in age ${age}, trades.`, flip('red', 'trade')),
    refuse(`Green, in ${placeName(beyond)}, is ${age + bonus + 1} areas from ${placeName(home(no))}: too far.`, tradeWith('red', 'green'), /within Range/),
    play(`Blue, in ${placeName(near)}, is ${age + bonus} areas away.`, tradeWith('red', 'blue'), check('Red trades with Blue', (s) => s.game.step.kind, 'trade')),
  ],
})

// What land pays by the rulebook's terrain chart, up to age 5.
const PAYS: Record<string, number> = { fertile: 3, forest: 2, jungle: 2, mountain: 2, steppe: 2, tundra: 1, desert: 0 }
const areaOf = (id: string) => CE_MAP.areas.find((a) => a.id === id)!

/** A Production where some land pays more than the chart says: its home with its capital, and the areas in question. */
function pays(no: number, k: number, terrain: string, each: number, areas: string[], letter = 'a'): EffectCase {
  const age = [2, 3, 4, 5].find((a) => !barbarian(no, a))!
  const at = home(no)
  const homeIs = areaOf(at).terrain === terrain
  const base = homeIs ? each : PAYS[areaOf(at).terrain!]
  const grain = areaOf(at).resources?.includes('grain') && (areaOf(at).terrain === 'fertile' || age >= 5) ? 2 : 0
  const all = [at, ...areas]
  return {
    id: `E${no}-${k}${letter}`,
    title: `${nameOf(no)}: ${terrain} pays ${each}`,
    covers: [`E${no}-${k}`],
    start: () => alone(empire(no, { areas: all, age }), { markers: [['red', 'production']] }),
    script: [play(`Red, the ${nameOf(no)}, in age ${age}, produces. ${placeName(at)}${homeIs ? `, ${terrain} too,` : ''} pays ${base}${grain ? ', 2 for its grain' : ''} and 1 for its city; ${areas.map(placeName).join(' and ')}, ${terrain}, ${each}${areas.length > 1 ? ' each' : ''}; less ${all.length} for its units.`, flip('red', 'production'), gainsMoney('red', base + grain + 1 + each * areas.length - all.length))],
  }
}

/** At Harvest its desert or tundra counts: more areas than Blue with it, fewer without. */
function counts(o: { no: number; k: number; age: number; what: string; where: string; glory: number; barren: string[]; blue: string[]; terrain?: string; faith?: string; yes?: boolean; blueAge?: number }): EffectCase {
  const at = home(o.no)
  const terrain = o.terrain ?? 'desert'
  const areas = [...new Set([at, ...o.barren])]
  const plain = areas.filter((a) => areaOf(a).terrain !== terrain)
  const yes = o.yes ?? true
  return {
    id: `E${o.no}-${o.k}a`,
    title: `${nameOf(o.no)}: ${terrain} ${yes ? 'counts' : 'doesn’t count'} at Harvest`,
    covers: [`E${o.no}-${o.k}`],
    start: () => alone(empire(o.no, { areas, age: o.age, ...(o.faith ? { has: [o.faith] } : {}) }), { blue: { areas: o.blue.length ? o.blue : [far(0, ...areas)], ...(o.faith ? { has: [o.faith] } : {}) }, markers: [['green', 'civilise']] }),
    script: [
      until(
        `The turn is played to its Harvest. The card of Red, the ${nameOf(o.no)}, pays ${o.glory} for the most ${o.where}. Red has ${areas.length === 1 ? `one, ${placeName(at)}, which is ${terrain}` : `${areas.length}${plain.length ? `, of which only ${plain.map(placeName).join(' and ')} is not ${terrain}` : `, all ${terrain}`}`}; Blue has ${o.blue.length ? `${o.blue.length} of other land` : 'none'}. The ${terrain} ${yes ? 'counts for Red' : 'pays Red money but doesn’t count, so it comes second'}.`,
        nextTurn,
        harvested('red', o.what, yes ? o.glory : o.glory - 1),
      ),
    ],
  }
}

/** Leaving a land area empty, in one age. */
const leaves = (no: number, k: number, letter: string, age: number, to: string, yes: boolean): EffectCase => ({
  id: `E${no}-${k}${letter}`,
  title: `${nameOf(no)}: in age ${age} land ${yes ? 'may' : 'may not'} be left empty`,
  covers: [`E${no}-${k}`],
  start: () => alone(empire(no, { areas: [home(no)], age }), { markers: [['red', 'manoeuvre']] }),
  script: [
    play(`Red, the ${nameOf(no)}, in age ${age}, manoeuvres, with one unit in ${placeName(home(no))}.`, flip('red', 'manoeuvre')),
    yes
      ? play(`The unit goes to ${placeName(to)} and leaves ${placeName(home(no))} empty.`, march('red', home(no), [to]), unitsIn('red', home(no), 0), unitsIn('red', to, 1))
      : refuse(`The unit can’t leave ${placeName(home(no))} empty.`, march('red', home(no), [to]), /Leave at least one unit/),
  ],
})
/** The ages in which it may, and the one after them. */
const vacates = (no: number, k: number, ages: number[], after: number, to: string): EffectCase[] => [...ages.map((age, i) => leaves(no, k, 'abc'[i], age, to, true)), leaves(no, k + 1, 'a', after, to, false)]

/** Two cities in one Civilise on land that others may build only one on. */
const twoCities = (no: number, k: number, what: string, age: number, pair: [string, string], blues: [string, string]): EffectCase => ({
  id: `E${no}-${k}a`,
  title: `${nameOf(no)}: cities in 2 ${what} areas in one Civilise`,
  covers: [`E${no}-${k}`],
  start: () => world({ red: empire(no, { areas: [home(no), ...pair.filter((a) => a !== home(no))], age }), blue: { areas: blues, age }, green: { areas: [far(1, ...pair)], age }, markers: [['red', 'civilise'], ['blue', 'civilise']] }),
  script: [
    play(`Red, the ${nameOf(no)}, civilises.`, flip('red', 'civilise')),
    play(`It builds in ${pair.map(placeName).join(' and ')} at once.`, urbanise('red', ...pair), ...pair.map((a) => cityIs(a, a === home(no) ? 3 : 1))),
    play('Red ends its Civilise.', endAction('red')),
    play('Blue civilises.', flip('blue', 'civilise')),
    refuse(`Blue can’t build in 2 ${what} areas at once.`, urbanise('blue', ...blues), /Urbanise either 2 fertile areas or 1 other/),
  ],
})

/** A capital one step bigger than the age allows (cards 57 and 107). */
const bigCapital = (no: number, second: string, build: string, level?: number): EffectCase[] => [
  {
    id: `E${no}-1a`,
    title: `${nameOf(no)}: a capital of 5 in age 2`,
    covers: [`E${no}-1`],
    start: () => beforeStart({ no, age: 2, level }),
    script: [...rise({ no, age: 2 }), ...orders('red', [[build, 2, 2]], home(no)), play('Red has built all it wants. Its capital is placed: 3 is the most in age 2 for others.', endAction('red'), cityIs(home(no), 5))],
  },
  {
    id: `E${no}-2a`,
    title: `${nameOf(no)}: the capital grows past what the age allows`,
    covers: [`E${no}-2`],
    start: () => alone(empire(no, { areas: [home(no), second], age: 2, cities: { [home(no)]: 3, [second]: 3 } }), { markers: [['red', 'civilise']] }),
    script: [play(`Red, the ${nameOf(no)}, in age 2, civilises. Cities go up to 3 in this age.`, flip('red', 'civilise')), play('Its capital grows from 3 to 5.', urbanise('red', home(no)), cityIs(home(no), 5))],
  },
  {
    id: `E${no}-3a`,
    title: `${nameOf(no)}: another city doesn’t`,
    covers: [`E${no}-3`],
    start: () => alone(empire(no, { areas: [home(no), second], age: 2, cities: { [home(no)]: 3, [second]: 3 } }), { markers: [['red', 'civilise']] }),
    script: [play(`Red, the ${nameOf(no)}, in age 2, civilises.`, flip('red', 'civilise')), refuse(`The city of 3 in ${placeName(second)} can’t grow.`, urbanise('red', second), /can’t grow further/)],
  },
]

/** Two moves over the same ground: Red may, Blue may not. */
const marches = (o: { id: string; no: number; covers: string[]; title: string; age: number; red: Partial<EmpireSpec>; blue: EmpireSpec; path: string[]; bluePath: string[]; type?: string; say: string; sayBlue: string; because: RegExp; there?: number }): EffectCase => ({
  id: o.id,
  title: `${nameOf(o.no)}: ${o.title}`,
  covers: o.covers,
  start: () => world({ red: empire(o.no, { age: o.age, ...o.red }), blue: { age: o.age, ...o.blue }, green: { areas: ['tasmania'], age: o.age }, markers: [['red', 'manoeuvre'], ['blue', 'manoeuvre']] }),
  script: [
    play(`Red, the ${nameOf(o.no)}, manoeuvres.`, flip('red', 'manoeuvre')),
    play(o.say, march('red', o.path[0], o.path.slice(1), { count: 1, type: o.type }), unitsIn('red', o.path.at(-1)!, o.there ?? 1)),
    play('Red has finished moving.', by('red', { type: 'END_MOVEMENT' }), actionOver),
    play('Blue manoeuvres.', flip('blue', 'manoeuvre')),
    refuse(o.sayBlue, march('blue', o.bluePath[0], o.bluePath.slice(1), { count: 1, type: o.type }), o.because),
  ],
})

export const cases: EffectCase[] = [
  // ------------------------------------------------------------ Range
  reaches(2, 2, 1, 1, 'syria', 'yemen'),
  reaches(3, 1, 1, 1, 'hyderabad', 'yunnan'),
  reaches(43, 2, 3, 1, 'baltic', 'smolensk'),
  reaches(63, 1, 2, 1, 'yunnan', 'szechwan'),
  reaches(65, 1, 2, 1, 'tibet', 'egypt'),
  reaches(67, 1, 3, 1, 'theCape', 'england'),
  reaches(92, 2, 2, 1, 'portugal', 'blackForest'),
  reaches(103, 1, 3, 1, 'hyderabad', 'volga'),
  reaches(109, 2, 3, 2, 'sicily', 'andalucia'),
  reaches(147, 2, 4, 1, 'aragon', 'portugal'),
  reaches(155, 1, 3, 1, 'yemen', 'pandya'),
  reaches(161, 1, 2, 1, 'zimbabwe', 'bengal'),
  // ------------------------------------------------------------ what land pays
  pays(3, 2, 'desert', 2, ['makram']),
  pays(18, 1, 'desert', 1, ['makram', 'sind']),
  pays(24, 5, 'desert', 1, ['arabia', 'mecca']),
  pays(31, 3, 'desert', 1, ['niger', 'getulia']),
  pays(45, 1, 'desert', 1, ['somaliland', 'sudan']),
  pays(75, 2, 'desert', 1, ['texas', 'sonora']),
  pays(78, 1, 'desert', 1, ['uluru', 'woomera']),
  pays(80, 3, 'desert', 1, ['chad', 'cyrenaica']),
  pays(82, 1, 'desert', 1, ['niger', 'sahara']),
  pays(83, 1, 'desert', 1, ['hausa', 'sudan']),
  pays(95, 2, 'desert', 1, ['sudan', 'chad']),
  pays(105, 5, 'desert', 1, ['makram', 'kalmyk']),
  pays(115, 1, 'desert', 1, ['kalmyk', 'makram']),
  pays(123, 1, 'desert', 1, ['texas', 'sonora']),
  pays(153, 2, 'desert', 1, ['hormuz', 'mecca']),
  pays(164, 2, 'desert', 1, ['mecca', 'makram']),
  pays(110, 1, 'mountain', 3, ['ecuador', 'chile']),
  pays(70, 6, 'tundra', 2, ['lapland', 'komi']),
  {
    id: 'E140-3a',
    title: 'New Zealand: an ocean pays 3',
    covers: ['E140-3'],
    start: () => world({ red: empire(140, { areas: ['newZealand', 'greatSouthernOcean'], age: 6, units: { greatSouthernOcean: [['cruiser', 1]] } }), blue: { areas: ['tasmania', 'roaringForties'], age: 6, units: { roaringForties: [['cruiser', 1]] } }, green: { areas: ['iceland'], age: 6 }, markers: [['red', 'production'], ['blue', 'production']] }),
    script: [
      play(`Red, New Zealand, produces: 2 for its mountains, 1 for its city, 3 for ${placeName('greatSouthernOcean')}; less 2 for its units.`, flip('red', 'production'), gainsMoney('red', 4)),
      play('Red builds nothing.', endAction('red')),
      play(`Blue produces: Tasmania 3, its city 1, 2 for ${placeName('roaringForties')}; less 2 for its units.`, flip('blue', 'production'), gainsMoney('blue', 4)),
    ],
  },
  {
    id: 'E143-3a',
    title: 'South Africa: 3 more from its homeland',
    covers: ['E143-3'],
    start: () => alone(empire(143, { areas: ['theCape', 'zululand'], age: 6, homeland: 'theCape' }), { markers: [['red', 'production']] }),
    script: [play('Red, South Africa, produces. Its homeland, The Cape, pays 3 and 3 more, and 1 for its city; Zululand 3; less 2 for its units.', flip('red', 'production'), gainsMoney('red', 8))],
  },
  {
    id: 'E143-3b',
    title: 'South Africa: nothing extra once the homeland is lost',
    covers: ['E143-3'],
    start: () => alone(empire(143, { areas: ['zululand'], age: 6, homeland: 'theCape' }), { blue: { areas: ['theCape'] }, markers: [['red', 'production']] }),
    script: [play('Red, South Africa, produces. Blue holds its homeland, The Cape. Zululand pays 3 and 1 for its city; less 1 for its unit.', flip('red', 'production'), gainsMoney('red', 3))],
  },
  {
    id: 'E158-3a',
    title: 'Lydians: 1 more from each city',
    covers: ['E158-3', 'E158-4'],
    start: () => alone(empire(158, { areas: ['asiaMinor', 'achaea', 'cappadocia', 'thracia'], age: 2, cities: { achaea: 1, thracia: 1 }, disordered: ['thracia'] }), { markers: [['red', 'production']] }),
    script: [play('Red, the Lydians, produces: Asia Minor 3, its city 1 and 1 more; Achaea 2, its city 1 and 1 more; Cappadocia, with no city, 2; Thracia, in disorder, nothing for its land or its city; less 4 for its units.', flip('red', 'production'), gainsMoney('red', 7))],
  },
  {
    id: 'E163-1a',
    title: 'Oxus Civilisation: 1 more from cities by a river',
    covers: ['E163-1', 'E163-2', 'E163-3'],
    start: () => alone(empire(163, { areas: ['oxiana', 'mesopotamia', 'yemen', 'assyria'], age: 2, cities: { mesopotamia: 1, yemen: 1, assyria: 1 }, disordered: ['assyria'] }), { markers: [['red', 'production']] }),
    script: [play('Red, the Oxus Civilisation, produces: Oxiana, on the Oxus, 2, its city 1 and 1 more; Mesopotamia, on the Euphrates, 3 and 2 for its grain, its city 1 and 1 more; Yemen, away from rivers, 2 and its city 1; Assyria, in disorder, nothing; less 4 for its units.', flip('red', 'production'), gainsMoney('red', 10))],
  },
  {
    id: 'E71-1a',
    title: 'Koreans: money from their cities in Destiny',
    covers: ['E71-1', 'E71-2'],
    start: () => alone(empire(71, { areas: ['korea', 'manchuria', 'honshu'], age: 4, cities: { korea: 5, manchuria: 3, honshu: 3 }, disordered: ['honshu'] }), { markers: [['red', 'destiny'], ['blue', 'destiny']], blue: { areas: ['tasmania'], cities: { tasmania: 5 } } }),
    script: [
      play('Red, the Koreans, takes Destiny. Half of 5 in Korea is 3, half of 3 in Manchuria 2; Honshu is in disorder.', flip('red', 'destiny'), gainsMoney('red', 5)),
      play('Red draws its cards.', by('red', { type: 'DESTINY', discard: [] })),
      play('Blue takes Destiny too: its city pays nothing.', flip('blue', 'destiny'), gainsMoney('blue', 0)),
    ],
  },
  // ------------------------------------------------------------ Harvest
  counts({ no: 3, k: 3, age: 1, what: 'all areas in india', where: 'areas in India', glory: 1, barren: [], blue: [] }),
  counts({ no: 18, k: 2, age: 5, what: 'land areas in asia', where: 'land in Asia', glory: 3, barren: ['makram', 'sind', 'kalmyk'], blue: ['tibet', 'yunnan'] }),
  counts({ no: 24, k: 6, age: 3, what: 'all areas in world', where: 'areas in the world', glory: 2, barren: ['mecca', 'arabia', 'hormuz'], blue: ['tibet', 'yunnan'] }),
  counts({ no: 28, k: 1, age: 3, what: 'all areas in europe', where: 'areas in Europe', glory: 2, barren: ['lapland', 'komi', 'yamal'], blue: ['gaul', 'portugal'], terrain: 'tundra' }),
  counts({ no: 30, k: 4, age: 3, what: 'all areas in britain', where: 'areas in Britain', glory: 1, barren: ['iceland'], blue: [], terrain: 'tundra' }),
  counts({ no: 31, k: 4, age: 3, what: 'all areas in africa', where: 'areas in Africa', glory: 2, barren: ['niger', 'hausa', 'sahara'], blue: ['kenya', 'tanzania'] }),
  counts({ no: 34, k: 8, age: 4, what: 'land areas in asia', where: 'land in Asia', glory: 2, barren: ['putorana', 'yakutsk', 'kolymskoye'], blue: ['tibet', 'yunnan'], terrain: 'tundra' }),
  counts({ no: 45, k: 2, age: 3, what: 'all areas in africa', where: 'areas in Africa', glory: 2, barren: ['sudan', 'somaliland', 'chad'], blue: ['mauretania', 'numidia'] }),
  counts({ no: 70, k: 5, age: 4, what: 'all areas in europe', where: 'areas in Europe', glory: 2, barren: ['lapland', 'komi', 'yamal'], blue: ['gaul', 'portugal'], terrain: 'tundra' }),
  counts({ no: 75, k: 3, age: 4, what: 'all areas in americas', where: 'areas in America', glory: 2, barren: ['texas', 'sonora', 'baja'], blue: ['quebec', 'peru'] }),
  counts({ no: 78, k: 2, age: 5, what: 'all areas in asia', where: 'areas in Asia', glory: 2, barren: ['uluru', 'woomera', 'theNullabor'], blue: ['tibet', 'yunnan'] }),
  counts({ no: 80, k: 4, age: 4, what: 'all areas in africa', where: 'areas in Africa', glory: 1, barren: ['chad', 'hausa', 'niger'], blue: ['kenya', 'tanzania'] }),
  counts({ no: 82, k: 2, age: 3, what: 'land areas in africa', where: 'land in Africa', glory: 1, barren: ['chad', 'niger', 'sahara'], blue: ['kenya', 'tanzania'] }),
  counts({ no: 83, k: 2, age: 3, what: 'all areas in africa', where: 'areas in Africa', glory: 2, barren: ['hausa', 'niger', 'sahara'], blue: ['kenya', 'tanzania'] }),
  counts({ no: 88, k: 2, age: 3, what: 'land areas in americas', where: 'land in America', glory: 1, barren: ['baffinIs', 'northwestTerritories'], blue: ['quebec', 'peru'], terrain: 'tundra' }),
  counts({ no: 94, k: 2, age: 2, what: 'land areas in europe', where: 'land in Europe', glory: 1, barren: ['lapland', 'komi', 'yamal'], blue: ['gaul', 'portugal'], terrain: 'tundra' }),
  counts({ no: 95, k: 3, age: 2, what: 'land areas in africa', where: 'land in Africa', glory: 1, barren: ['sudan', 'chad', 'cyrenaica'], blue: ['kenya', 'tanzania'] }),
  counts({ no: 105, k: 6, age: 3, what: 'all areas in world', where: 'areas in the world', glory: 2, barren: ['makram', 'kalmyk', 'hormuz'], blue: ['kenya', 'tanzania'], yes: false }),
  counts({ no: 115, k: 2, age: 3, what: 'land areas in asia', where: 'land in Asia', glory: 2, barren: ['kalmyk', 'makram'], blue: ['tibet', 'yunnan'] }),
  counts({ no: 123, k: 2, age: 3, what: 'land areas in northAmerica', where: 'land in North America', glory: 1, barren: ['texas', 'sonora', 'baja'], blue: ['quebec', 'newEngland'] }),
  counts({ no: 134, k: 6, age: 7, what: 'all areas in asia', where: 'areas in Asia', glory: 2, barren: ['putorana', 'yakutsk', 'kolymskoye'], blue: ['tibet', 'yunnan'], terrain: 'tundra' }),
  counts({ no: 138, k: 3, age: 6, what: 'all areas in northAmerica', where: 'areas in North America', glory: 2, barren: ['keewatin', 'baffinIs', 'dungavaPeninsula'], blue: ['california', 'newEngland'], terrain: 'tundra' }),
  counts({ no: 153, k: 3, age: 7, what: 'all areas in asia', where: 'areas in Asia', glory: 1, barren: ['mecca', 'hormuz'], blue: ['tibet', 'yunnan'] }),
  counts({ no: 164, k: 3, age: 7, what: 'islam', where: 'areas of an empire with Islam', glory: 1, barren: ['mecca', 'makram'], blue: ['tibet', 'yunnan'], faith: 'islam' }),
  // ------------------------------------------------------------ leaving land empty
  ...vacates(7, 1, [1], 2, 'oxiana'),
  ...vacates(19, 6, [1, 2, 3], 4, 'bashkir'),
  ...vacates(41, 7, [1, 2, 3], 4, 'buryat'),
  ...vacates(59, 1, [1], 2, 'donBasin'),
  ...vacates(68, 8, [1, 2, 3], 4, 'bashkir'),
  ...vacates(93, 2, [1, 2], 3, 'transOxiana'),
  ...vacates(117, 3, [1, 2], 3, 'bashkir'),
  ...vacates(118, 1, [1, 2, 3], 4, 'niger'),
  ...vacates(127, 7, [1, 2, 3], 4, 'bashkir'),
  {
    id: 'E145-1a',
    title: 'Early Israel: without its homeland it may leave land empty',
    covers: ['E145-1'],
    start: () => alone(empire(145, { areas: ['syria'], age: 2, homeland: 'palestine' }), { blue: { areas: ['palestine'] }, markers: [['red', 'manoeuvre']] }),
    script: [play('Red, Early Israel, manoeuvres. Blue holds its homeland, Palestine.', flip('red', 'manoeuvre')), play('Its only unit leaves Syria empty.', march('red', 'syria', ['assyria']), unitsIn('red', 'syria', 0), unitsIn('red', 'assyria', 1))],
  },
  {
    id: 'E145-2a',
    title: 'Early Israel: with its homeland it may not',
    covers: ['E145-2'],
    start: () => alone(empire(145, { areas: ['palestine', 'syria'], age: 2, homeland: 'palestine' }), { markers: [['red', 'manoeuvre']] }),
    script: [play('Red, Early Israel, manoeuvres. It holds its homeland, Palestine.', flip('red', 'manoeuvre')), refuse('The unit in Syria can’t leave it empty.', march('red', 'syria', ['assyria']), /Leave at least one unit/)],
  },
  // ------------------------------------------------------------ cities
  twoCities(11, 1, 'mountain', 4, ['ecuador', 'chile'], ['alps', 'scotland']),
  twoCities(32, 4, 'forest', 4, ['england', 'normandy'], ['sweden', 'poland']),
  twoCities(58, 1, 'jungle', 3, ['yucatan', 'centralAmerica'], ['java', 'borneo']),
  twoCities(77, 1, 'jungle', 3, ['burma', 'champa'], ['java', 'borneo']),
  twoCities(81, 1, 'jungle', 4, ['sanga', 'congo'], ['java', 'borneo']),
  twoCities(135, 3, 'jungle', 6, ['bahia', 'granChaco'], ['java', 'borneo']),
  twoCities(139, 3, 'jungle', 7, ['ghana', 'ivoryCoast'], ['java', 'borneo']),
  twoCities(96, 3, 'other', 6, ['alps', 'sind'], ['scotland', 'arabia']),
  ...bigCapital(57, 'grandCanyon', 'spear', 16),
  ...bigCapital(107, 'assyria', 'spear'),
  // ------------------------------------------------------------ moving
  marches({ id: 'E88-1a', no: 88, covers: ['E88-1'], title: 'tundra for 1 movement point', age: 3, red: { units: { keewatin: [['spear', 2]], northwestTerritories: [['spear', 1]] } }, blue: { areas: ['yamal'], units: { yamal: [['spear', 2]], putorana: [['spear', 1]] } }, path: ['keewatin', 'northwestTerritories', 'alaska'], bluePath: ['yamal', 'putorana', 'yakutsk'], say: 'A Spear, with 2 movement points, goes through one tundra area into another.', sayBlue: 'A Spear of Blue can’t: tundra costs it 2 each.', because: /movement/i }),
  marches({ id: 'E94-1a', no: 94, covers: ['E94-1'], title: 'tundra for 1 movement point', age: 2, red: { areas: ['finland', 'lapland'], units: { komi: [['spear', 1]], karelia: [['spear', 2]] } }, blue: { areas: ['keewatin'], units: { keewatin: [['spear', 2]], northwestTerritories: [['spear', 1]] } }, path: ['karelia', 'komi', 'yamal'], bluePath: ['keewatin', 'northwestTerritories', 'alaska'], say: 'A Spear, with 2 movement points, goes through one tundra area into another.', sayBlue: 'A Spear of Blue can’t: tundra costs it 2 each.', because: /movement/i }),
  marches({ id: 'E101-1a', no: 101, covers: ['E101-1'], title: 'its own mountains for 1 movement point', age: 2, red: { areas: ['shansi', 'shensi', 'honan'], units: { shensi: [['spear', 2]] } }, blue: { areas: ['peru', 'ecuador', 'llanos'], units: { peru: [['spear', 2]] } }, path: ['shensi', 'shansi', 'honan'], there: 2, bluePath: ['peru', 'ecuador', 'llanos'], say: 'A Spear, with 2 movement points, goes through one mountain area of its empire into another.', sayBlue: 'A Spear of Blue can’t, though the mountains are its own: they cost it 2 each.', because: /movement/i }),
  {
    id: 'E101-2a',
    title: 'Han: other mountains for 2',
    covers: ['E101-2'],
    start: () => alone(empire(101, { areas: ['shensi'], age: 2, units: { shensi: [['spear', 2]] } }), { markers: [['red', 'manoeuvre']] }),
    script: [play('Red, the Han, manoeuvres. It holds Shensi only.', flip('red', 'manoeuvre')), refuse('A Spear can’t go through Shansi, which nobody holds, into Honan.', march('red', 'shensi', ['shansi', 'honan'], { count: 1 }), /movement/i), play('It gets as far as Shansi, for 2.', march('red', 'shensi', ['shansi'], { count: 1 }), unitsIn('red', 'shansi', 1))],
  },
  ...([[30, 3, 4, 'northSea', ['norwegianCoast', 'baffinBay']], [73, 3, 4, 'theSolomons', ['melanesianBasin']], [160, 3, 4, 'coralSea', ['pacificIslands']]] as [number, number, number, string, string[]][]).map(([no, k, age, sea, path]) =>
    marches({ id: `E${no}-${k}a`, no, covers: [`E${no}-${k}`], title: 'Galleys in oceans', age, red: { units: { [home(no)]: [['spear', 1]], [sea]: [['galley', 1]] } }, blue: { areas: ['ireland', 'bayOfBiscay'], has: ['rutters'], units: { bayOfBiscay: [['galley', 1]] } }, path: [sea, ...path], bluePath: ['bayOfBiscay', 'northAtlantic'], type: 'galley', say: `A Galley sails from ${placeName(sea)} to ${placeName(path.at(-1)!)}, an ocean. It needs no Rutters.`, sayBlue: 'A Galley of Blue can’t enter an ocean, though Blue has Rutters.', because: /Galleys can’t enter ocean/ })),
]
