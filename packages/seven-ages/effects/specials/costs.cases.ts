// Specials that change what an empire pays for its units, from which level it
// can build them, and what it sets up with.

import { ageOf } from '../../src/data/progress.ts'
import { UNIT_TYPE } from '../../src/engine/query.ts'
import { build, by, endMovement, flip, hasElites, march, placeName, play, refuse, type EffectCase, type EmpireSpec, type ScriptStep } from '../kit.ts'
import { actionOver, alone, beforeStart, empire, freeManoeuvres, hasFort, home, levelFrom, nameOf, orders, rise, settled, starts, unitName, type Order, type Rising } from './parts.ts'

/** What the units cost other empires, from the map. */
const USUAL: Record<string, number> = { infantry: 2, missile: 3, cavalry: 4, ship: 5, aircraft: 7, elephant: 4 }
const usual = (type: string) => USUAL[UNIT_TYPE[type].cls]
/** Coastal areas for the ships of empires whose first start area is inland. */
const PORT: Record<number, string> = { 36: 'normandy' }

/** The empire builds in a Production: units its special makes cheaper, then one it doesn't. */
function production(o: { id: string; no: number; covers: string[]; title: string; level: number; startAge?: number; build: Order[]; also?: Order[]; spec?: Partial<EmpireSpec> }): EffectCase {
  const at = PORT[o.no] ?? home(o.no)
  const age = ageOf(o.level)
  const when = o.startAge === undefined ? '' : o.startAge === age ? `, still in age ${age}, the age they started in` : `, now in age ${age}; they started in age ${o.startAge}`
  return {
    id: o.id,
    title: `${nameOf(o.no)}: ${o.title}`,
    covers: o.covers,
    start: () => alone(empire(o.no, { level: o.level, startAge: o.startAge, money: 60, cities: { [at]: 5 }, leaders: { [at]: ['artist'] }, ...o.spec }), { markers: [['red', 'production']], ...(o.build.some(([t]) => t === 'elephant') ? { options: { kingdomsUnits: true } } : {}) }),
    script: [play(`Red, the ${nameOf(o.no)}${when || `, in age ${age}`}, produces.`, flip('red', 'production')), ...orders('red', [...o.build, ...(o.also ?? [])], at)],
  }
}

/** A cost that always holds. */
const cheap = (no: number, k: number, level: number, list: Order[], also: Order[] = [['spear', 2]], spec?: Partial<EmpireSpec>): EffectCase =>
  production({ id: `E${no}-${k}a`, no, covers: [`E${no}-${k}`], title: `${list.map(([t]) => unitName(t)).join(' and ')} at ${list[0][1]}`, level, build: list, also, spec })

/** A cost that holds in some ages and not in the next. */
const byAge = (no: number, k: number, unit: string, cost: number, ages: number[], after: number): EffectCase[] => [
  ...ages.map((age, i) => production({ id: `E${no}-${k}${'abc'[i]}`, no, covers: [`E${no}-${k}`], title: `${unitName(unit)} at ${cost} in age ${age}`, level: levelFrom(age, UNIT_TYPE[unit].level), build: [[unit, cost]], also: [['spear', 2]] })),
  production({ id: `E${no}-${k + 1}a`, no, covers: [`E${no}-${k + 1}`], title: `${unitName(unit)} at the usual cost in age ${after}`, level: levelFrom(after, UNIT_TYPE[unit].level), build: [[unit, usual(unit)]] }),
]

/** Set-up: what it costs, and what the empire gets for free. */
interface SetUp extends Rising {
  covers: string[]
  title: string
  build?: Order[]
  elites?: number
  fort?: boolean
  manoeuvres?: number
  /** Where a free Manoeuvre goes, from its first start area. */
  to?: string
  /** A letter other than ‘a’ for a second case under the same first effect. */
  letter?: string
}
function setUp(o: SetUp): EffectCase {
  const at = (o.at ?? starts(o.no))[0]
  const n = o.manoeuvres ?? 0
  const moves: ScriptStep[] = Array.from({ length: n }, (_, i) => [
    play(`${i ? 'Another' : 'A'} unit moves to ${placeName(o.to!)}.`, march('red', at, [o.to!], { count: 1 })),
    play(`That was ${n === 1 ? 'the' : i ? 'the second' : 'the first'} free Manoeuvre.`, endMovement('red'), ...(i < n - 1 ? [freeManoeuvres(n - 1 - i)] : [actionOver])),
  ]).flat()
  return {
    id: `${o.covers[0]}${o.letter ?? 'a'}`,
    title: `${nameOf(o.no)}: ${o.title}`,
    covers: o.covers,
    start: () => beforeStart(o),
    script: [...rise(o), ...orders('red', o.build ?? [['spear', 2, 1 + Math.max(1, n)]], at), ...settled({ no: o.no, age: o.age, at: [at] }, ...(o.elites === undefined ? [] : [hasElites('red', o.elites)]), ...(o.fort ? [hasFort(at)] : []), ...(o.manoeuvres === undefined ? [] : [freeManoeuvres(n)])), ...moves],
  }
}

/** An ‘initial’ cost in a Production: still in the starting age, and in the age after it. */
const later = (no: number, ks: [now: number | number[], after: number], age: number, units: [type: string, cost: number][], next = age + 1): EffectCase[] => {
  const now = (Array.isArray(ks[0]) ? ks[0] : [ks[0]]).map((k) => `E${no}-${k}`)
  const what = units.map(([t]) => unitName(t)).join(', ')
  const high = Math.max(...units.map(([t]) => UNIT_TYPE[t].level))
  // A Barbarian empire has no city, unless it took one.
  return [
    production({ id: `${now[0]}b`, no, covers: now, title: `${what} cheaper all through the age it started in`, level: levelFrom(age, high), startAge: age, build: units.map(([t, c]) => [t, c]) }),
    production({ id: `E${no}-${ks[1]}a`, no, covers: [`E${no}-${ks[1]}`], title: `${what} at the usual cost from its next age on`, level: levelFrom(next, high), startAge: age, build: units.map(([t]) => [t, usual(t)]) }),
  ]
}

/** Units it can build before others can: at that level, not a level sooner, and not by another empire. */
function sooner(no: number, k: number, unit: string, level: number): EffectCase[] {
  const at = home(no)
  const it = `E${no}-${k}`
  const usualLevel = UNIT_TYPE[unit].level
  const pick = UNIT_TYPE[unit].cls === 'ship' ? 'tasmania' : 'tasmania'
  return [
    {
      id: `${it}a`,
      title: `${nameOf(no)}: a ${unitName(unit)} at level ${level}`,
      covers: [it],
      start: () => alone(empire(no, { level }), { markers: [['red', 'production'], ['blue', 'production']], blue: { areas: [pick], level } }),
      script: [
        play(`Red, the ${nameOf(no)}, on level ${level}, produces.`, flip('red', 'production')),
        play(`It builds a ${unitName(unit)}, which others can from level ${usualLevel}.`, build('red', unit, at)),
        play('Red ends its Production.', by('red', { type: 'END_ACTION' })),
        play('Blue, on the same level, produces.', flip('blue', 'production')),
        refuse(`Blue can’t build a ${unitName(unit)} yet.`, build('blue', unit, pick), /level/),
      ],
    },
    ...(level > 1
      ? [{
          id: `${it}b`,
          title: `${nameOf(no)}: no ${unitName(unit)} at level ${level - 1}`,
          covers: [it],
          start: () => alone(empire(no, { level: level - 1 }), { markers: [['red', 'production']] }),
          script: [play(`Red, the ${nameOf(no)}, on level ${level - 1}, produces.`, flip('red', 'production')), refuse(`It is a level too early for a ${unitName(unit)}.`, build('red', unit, at), /level/)],
        }]
      : []),
  ]
}

export const cases: EffectCase[] = [
  // ------------------------------------------------------------ always
  cheap(1, 1, 3, [['chariot', 3, 2]]),
  cheap(5, 1, 8, [['galley', 4, 2]]),
  cheap(6, 1, 3, [['chariot', 3, 2]]),
  cheap(8, 1, 3, [['chariot', 3, 2]]),
  cheap(9, 1, 8, [['galley', 3, 2]]),
  cheap(17, 1, 10, [['elephant', 3]], [['chariot', 4]], { areas: ['hyderabad', 'sind'] }),
  cheap(24, 1, 16, [['hsArcher', 3, 2]], [['ltHorse', 4]]),
  cheap(25, 1, 16, [['elephant', 3]], [['ltHorse', 4]], { areas: ['cambodia', 'siam'] }),
  cheap(27, 1, 16, [['galley', 4, 2]]),
  cheap(34, 3, 23, [['ltHorse', 3, 2]], [['knight', 4]]),
  cheap(38, 1, 23, [['knight', 3, 2]], [['ltHorse', 4]]),
  cheap(39, 1, 23, [['ltHorse', 3], ['knight', 3]], [['hsArcher', 4]]),
  cheap(43, 1, 23, [['galley', 3], ['shipOfTheLine', 3]]),
  cheap(49, 1, 23, [['galley', 4], ['shipOfTheLine', 4]]),
  cheap(56, 1, 8, [['galley', 3, 2]]),
  cheap(62, 1, 4, [['galley', 4]]),
  cheap(75, 1, 23, [['ltHorse', 3], ['hsArcher', 3], ['knight', 3]]),
  cheap(90, 1, 3, [['chariot', 3, 2]]),
  cheap(92, 1, 8, [['galley', 3, 2]]),
  cheap(93, 1, 17, [['ltHorse', 3], ['hsArcher', 3]], [['knight', 4]]),
  cheap(96, 1, 36, [['cruiser', 4, 2]]),
  cheap(105, 3, 17, [['ltHorse', 3], ['hsArcher', 3]], [['knight', 4]]),
  cheap(114, 1, 8, [['ltHorse', 3, 2]], [['hsArcher', 4]]),
  cheap(117, 2, 8, [['ltHorse', 3], ['hsArcher', 3]], [['chariot', 4]]),
  cheap(120, 1, 3, [['archer', 2, 2]], [['chariot', 4]]),
  cheap(132, 1, 17, [['ltHorse', 3, 2]], [['hsArcher', 4]]),
  cheap(147, 1, 23, [['ltHorse', 3, 2]], [['hsArcher', 4]]),
  cheap(165, 1, 23, [['galley', 4], ['shipOfTheLine', 4]]),
  // ------------------------------------------------------------ in some ages
  ...byAge(23, 1, 'galley', 3, [2], 3),
  ...byAge(35, 3, 'galley', 3, [4], 5),
  ...byAge(40, 1, 'galley', 3, [4], 5),
  ...byAge(64, 1, 'galley', 4, [2, 3], 4),
  ...byAge(72, 3, 'catapult', 5, [2, 3], 4),
  ...byAge(160, 1, 'galley', 4, [3], 4),
  production({ id: 'E37-2a', no: 37, covers: ['E37-2'], title: 'ships at 3 in age 5', level: 29, build: [['galley', 3], ['shipOfTheLine', 3]], also: [['spear', 2]] }),
  production({ id: 'E37-2b', no: 37, covers: ['E37-2'], title: 'ships at 3 in age 6', level: 36, build: [['cruiser', 3]], also: [['spear', 2]] }),
  production({ id: 'E37-3a', no: 37, covers: ['E37-3'], title: 'ships at the usual cost in age 4', level: 23, build: [['galley', 5], ['shipOfTheLine', 5]] }),
  // ------------------------------------------------------------ in the starting age
  ...later(16, [1, 2], 2, [['chariot', 3], ['ltHorse', 3]]),
  ...later(19, [1, 2], 2, [['ltHorse', 2], ['hsArcher', 2]]),
  ...later(29, [1, 2], 6, [['spear', 1], ['rifle', 1]]),
  ...later(30, [1, 2], 3, [['galley', 3]]),
  ...later(31, [1, 2], 3, [['spear', 1], ['sword', 1]]),
  ...later(34, [4, 5], 4, [['spear', 1], ['sword', 1]]),
  ...later(36, [[1, 2], 3], 3, [['knight', 2], ['archer', 2], ['galley', 3]]),
  ...later(41, [1, 2], 3, [['ltHorse', 2], ['hsArcher', 2]]),
  ...later(47, [1, 2], 4, [['ltHorse', 2], ['knight', 2]]),
  ...later(48, [1, 2], 4, [['ltHorse', 3], ['knight', 3]]),
  ...later(51, [1, 2], 5, [['spear', 1], ['rifle', 1]]),
  ...later(53, [1, 2], 2, [['ltHorse', 3], ['chariot', 3]]),
  ...later(55, [1, 2], 3, [['ltHorse', 2], ['knight', 2]]),
  ...later(68, [[2, 1], 3], 2, [['ltHorse', 3], ['catapult', 5]]),
  ...later(69, [1, 2], 3, [['ltHorse', 3], ['knight', 3]]),
  ...later(70, [1, 2], 4, [['galley', 3]]),
  ...later(72, [1, 2], 3, [['ltHorse', 3], ['hsArcher', 3]]),
  ...later(73, [1, 2], 2, [['galley', 4]]),
  ...later(86, [1, 2], 4, [['ltHorse', 3], ['knight', 3]]),
  ...later(106, [1, 2], 2, [['ltHorse', 3], ['chariot', 3]]),
  ...later(116, [1, 2], 2, [['spear', 1], ['sword', 1]]),
  ...later(119, [1, 2], 1, [['galley', 4]]),
  ...later(127, [1, 2], 3, [['ltHorse', 3], ['hsArcher', 3]]),
  ...later(130, [1, 2], 4, [['ltHorse', 3], ['knight', 3]]),
  production({ id: 'E134-4b', no: 134, covers: ['E134-4'], title: 'infantry cheaper all through the age it started in', level: 44, startAge: 7, build: [['spear', 1], ['rifle', 1]], also: [['ltHorse', 4]] }),
  ...later(140, [1, 2], 6, [['cruiser', 4]]),
  ...later(144, [1, 2], 1, [['galley', 4]]),
  ...later(156, [1, 2], 3, [['galley', 4]]),
  ...later(157, [1, 2], 3, [['galley', 3]]),
  // ------------------------------------------------------------ setting up
  setUp({ no: 2, age: 1, covers: ['E2-1'], title: 'a free fort', fort: true }),
  setUp({ no: 6, age: 1, covers: ['E6-4'], title: 'an elite marker to start with', elites: 1 }),
  setUp({ no: 8, age: 1, covers: ['E8-2'], title: 'an elite marker to start with', elites: 1 }),
  setUp({ no: 12, age: 2, covers: ['E12-1'], title: 'a free Manoeuvre', manoeuvres: 1, to: 'cisalpine' }),
  setUp({ no: 13, age: 2, covers: ['E13-1', 'E13-2'], title: 'an elite marker and a free Manoeuvre', elites: 1, manoeuvres: 1, to: 'makram' }),
  setUp({ no: 15, age: 2, covers: ['E15-3', 'E15-4'], title: '3 elite markers and 2 free Manoeuvres', elites: 3, manoeuvres: 2, to: 'thracia' }),
  setUp({ no: 16, age: 2, covers: ['E16-1'], title: 'cheaper cavalry as it sets up', build: [['chariot', 3], ['spear', 2]] }),
  setUp({ no: 19, age: 2, covers: ['E19-1', 'E19-3', 'E19-4'], title: 'its set-up', build: [['ltHorse', 2, 2], ['spear', 2]], elites: 1, manoeuvres: 1, to: 'bashkir' }),
  setUp({ no: 21, age: 3, at: ['burgundy'], covers: ['E21-1'], title: 'a free Manoeuvre', build: [['spear', 2, 3]], manoeuvres: 1, to: 'gaul' }),
  setUp({ no: 22, age: 2, covers: ['E22-1'], title: 'an elite marker to start with', elites: 1 }),
  setUp({ no: 24, age: 3, covers: ['E24-3', 'E24-4'], title: '2 elite markers and 2 free Manoeuvres', elites: 2, manoeuvres: 2, to: 'mecca' }),
  setUp({ no: 28, age: 4, covers: ['E28-2'], title: 'an elite marker when it starts in age 4', elites: 1 }),
  setUp({ no: 28, age: 5, covers: ['E28-2'], title: 'an elite marker when it starts in age 5', elites: 1, letter: 'b' }),
  setUp({ no: 28, age: 3, covers: ['E28-3'], title: 'no elite marker when it starts in age 3', elites: 0 }),
  setUp({ no: 29, age: 6, at: ['honan'], covers: ['E29-1', 'E29-3'], title: 'cheaper infantry and a free Manoeuvre', build: [['spear', 1, 2], ['ltHorse', 4]], manoeuvres: 1, to: 'shansi' }),
  setUp({ no: 30, age: 3, covers: ['E30-1'], title: 'cheaper ships as it sets up', build: [['galley', 3, 2], ['spear', 2]] }),
  setUp({ no: 31, age: 3, covers: ['E31-1'], title: 'cheaper infantry as it sets up', build: [['spear', 1, 2], ['archer', 3]] }),
  setUp({ no: 32, age: 4, covers: ['E32-3'], title: 'a free Manoeuvre', manoeuvres: 1, to: 'gaul' }),
  setUp({ no: 33, age: 3, covers: ['E33-3'], title: 'a free Manoeuvre', manoeuvres: 1, to: 'germany' }),
  setUp({ no: 34, age: 4, at: ['muscovy'], covers: ['E34-4'], title: 'cheaper infantry as it sets up', build: [['spear', 1, 2], ['archer', 3]] }),
  setUp({ no: 36, age: 3, covers: ['E36-1', 'E36-2', 'E36-4'], title: 'its set-up', build: [['knight', 2], ['archer', 2], ['galley', 3], ['spear', 2]], elites: 1 }),
  setUp({ no: 41, age: 3, covers: ['E41-1', 'E41-3', 'E41-4'], title: 'its set-up', build: [['ltHorse', 2, 2], ['spear', 2, 2]], elites: 1, manoeuvres: 2, to: 'buryat' }),
  setUp({ no: 47, age: 4, covers: ['E47-1', 'E47-4', 'E47-5'], title: 'its set-up in age 4', build: [['ltHorse', 2, 2], ['spear', 2, 2]], elites: 1, manoeuvres: 2, to: 'asiaMinor' }),
  setUp({ no: 47, age: 5, covers: ['E47-6'], title: 'no free Manoeuvre when it starts in age 5', elites: 1, manoeuvres: 0 }),
  setUp({ no: 48, age: 4, covers: ['E48-1', 'E48-3', 'E48-6'], title: 'its set-up', build: [['ltHorse', 3, 2], ['spear', 2]], elites: 1, manoeuvres: 1, to: 'kalmyk' }),
  setUp({ no: 51, age: 5, covers: ['E51-1', 'E51-3', 'E51-4'], title: 'its set-up', build: [['spear', 1, 2], ['archer', 3]], elites: 1, manoeuvres: 1, to: 'theCape' }),
  setUp({ no: 53, age: 2, covers: ['E53-1'], title: 'cheaper cavalry as it sets up', build: [['chariot', 3, 2], ['spear', 2]] }),
  setUp({ no: 55, age: 3, covers: ['E55-1'], title: 'cheaper cavalry as it sets up', build: [['ltHorse', 2, 2], ['spear', 2]] }),
  setUp({ no: 68, age: 2, covers: ['E68-1', 'E68-2', 'E68-4', 'E68-5'], title: 'its set-up', build: [['catapult', 5], ['ltHorse', 3], ['spear', 2]], elites: 1, manoeuvres: 1, to: 'bashkir' }),
  setUp({ no: 69, age: 3, covers: ['E69-1'], title: 'cheaper cavalry as it sets up', build: [['ltHorse', 3, 2], ['spear', 2]] }),
  setUp({ no: 70, age: 4, covers: ['E70-1'], title: 'cheaper ships as it sets up', build: [['galley', 3, 2], ['spear', 2]] }),
  setUp({ no: 72, age: 3, covers: ['E72-1', 'E72-6'], title: 'its set-up', build: [['ltHorse', 3, 2], ['spear', 2]], manoeuvres: 1, to: 'bashkir' }),
  setUp({ no: 73, age: 2, at: ['luzon'], covers: ['E73-1'], title: 'cheaper ships as it sets up', build: [['galley', 4], ['spear', 2]] }),
  setUp({ no: 84, age: 3, covers: ['E84-1'], title: 'an elite marker to start with', elites: 1 }),
  setUp({ no: 86, age: 4, covers: ['E86-1', 'E86-3', 'E86-4'], title: 'its set-up', build: [['ltHorse', 3, 2], ['spear', 2]], elites: 1, manoeuvres: 1, to: 'persia' }),
  setUp({ no: 96, age: 6, covers: ['E96-2'], title: 'an elite marker to start with', elites: 1 }),
  setUp({ no: 100, age: 2, covers: ['E100-3'], title: 'a free fort', fort: true }),
  setUp({ no: 105, age: 3, covers: ['E105-4'], title: 'a free Manoeuvre', manoeuvres: 1, to: 'makram' }),
  setUp({ no: 106, age: 2, covers: ['E106-1'], title: 'cheaper cavalry as it sets up', build: [['chariot', 3, 2], ['spear', 2]] }),
  setUp({ no: 109, age: 3, covers: ['E109-1'], title: 'a free fort', fort: true }),
  setUp({ no: 112, age: 2, covers: ['E112-1'], title: '3 elite markers to start with', elites: 3 }),
  setUp({ no: 116, age: 2, at: ['thracia'], covers: ['E116-1'], title: 'cheaper infantry as it sets up', build: [['spear', 1, 2], ['archer', 3]] }),
  setUp({ no: 119, age: 1, covers: ['E119-1'], title: 'cheaper ships as it sets up', build: [['galley', 4], ['spear', 2]] }),
  setUp({ no: 121, age: 1, covers: ['E121-3'], title: 'a free Manoeuvre', manoeuvres: 1, to: 'syria' }),
  setUp({ no: 124, age: 3, covers: ['E124-3'], title: 'a free Manoeuvre', manoeuvres: 1, to: 'cisalpine' }),
  setUp({ no: 125, age: 3, covers: ['E125-1'], title: 'an elite marker to start with', elites: 1 }),
  setUp({ no: 126, age: 4, covers: ['E126-1', 'E126-4'], title: 'an elite marker and a free Manoeuvre', elites: 1, manoeuvres: 1, to: 'kalmyk' }),
  setUp({ no: 127, age: 3, covers: ['E127-1', 'E127-3', 'E127-6'], title: 'its set-up', build: [['ltHorse', 3, 2], ['spear', 2]], elites: 1, manoeuvres: 1, to: 'bashkir' }),
  setUp({ no: 128, age: 4, covers: ['E128-1'], title: 'an elite marker when it starts in age 4', elites: 1 }),
  setUp({ no: 128, age: 3, covers: ['E128-2'], title: 'no elite marker when it starts in age 3', elites: 0 }),
  setUp({ no: 130, age: 4, covers: ['E130-1', 'E130-3'], title: 'its set-up', build: [['ltHorse', 3, 2], ['spear', 2]], manoeuvres: 1, to: 'ukraine' }),
  setUp({ no: 134, age: 7, covers: ['E134-4'], title: 'cheaper infantry as it sets up', build: [['spear', 1, 2], ['ltHorse', 4]] }),
  setUp({ no: 140, age: 6, covers: ['E140-1'], title: 'cheaper ships as it sets up', build: [['galley', 4], ['spear', 2]] }),
  setUp({ no: 144, age: 1, at: ['cyprus'], covers: ['E144-1'], title: 'cheaper ships as it sets up', build: [['galley', 4], ['spear', 2]] }),
  setUp({ no: 156, age: 3, covers: ['E156-1'], title: 'cheaper ships as it sets up', build: [['galley', 4], ['spear', 2]] }),
  setUp({ no: 157, age: 3, covers: ['E157-1'], title: 'cheaper ships as it sets up', build: [['galley', 3], ['spear', 2]] }),
  {
    id: 'E52-1a',
    title: 'Etruscans: no cavalry as it sets up',
    covers: ['E52-1'],
    start: () => beforeStart({ no: 52, age: 2 }),
    script: [...rise({ no: 52, age: 2 }), refuse('It tries to build a Chariot.', build('red', 'chariot', 'cisalpine'), /cavalry/i), ...orders('red', [['spear', 2]], 'cisalpine')],
  },
  {
    id: 'E52-1b',
    title: 'Etruscans: no cavalry all through the age they started in',
    covers: ['E52-1'],
    start: () => alone(empire(52, { level: 11, startAge: 2 }), { markers: [['red', 'production']] }),
    script: [play('Red, the Etruscans, still in age 2, the age they started in, produces.', flip('red', 'production')), refuse('It tries to build a Chariot.', build('red', 'chariot', 'cisalpine'), /cavalry/i)],
  },
  production({ id: 'E52-2a', no: 52, covers: ['E52-2'], title: 'cavalry from its next age on', level: 16, startAge: 2, build: [['ltHorse', 4]] }),
  // ------------------------------------------------------------ units before their time
  ...sooner(6, 2, 'chariot', 1),
  ...sooner(6, 3, 'catapult', 8),
  ...sooner(16, 3, 'knight', 11),
  ...sooner(47, 3, 'cannon', 24),
  ...sooner(59, 3, 'ltHorse', 3),
  ...sooner(62, 2, 'galley', 1),
  ...sooner(90, 2, 'chariot', 1),
  ...sooner(104, 1, 'shipOfTheLine', 20),
  ...sooner(113, 1, 'chariot', 1),
  ...sooner(113, 2, 'ltHorse', 5),
  ...sooner(117, 1, 'ltHorse', 3),
  ...sooner(119, 3, 'galley', 1),
  ...sooner(144, 3, 'galley', 1),
]
