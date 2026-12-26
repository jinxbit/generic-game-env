// Specials that count when an empire takes land from another: what the other
// loses, what the empire gains, and the glory its card gives at once for it.

import { ageOf } from '../../src/data/progress.ts'
import { UNIT_TYPE } from '../../src/engine/query.ts'
import { answer, check, endMovement, flip, gainsGlory, gainsLevels, hasElites, holds, idOf, march, Name, placeName, play, unitsIn, until, world, type Check, type EffectCase, type EmpireSpec, type ScriptStep, type Seat } from '../kit.ts'
import { empire, fightOver, nameOf } from './parts.ts'

type Fighters = [type: string, n: number]

interface Conquest {
  /** A barbarian empire is asked whether it destroys the city it took first: it keeps it, and then come the other battles with what they bring. */
  sacks?: { say: string; checks: Check[] }
  id: string
  no: number
  covers: string[]
  title: string
  /** Red's level, and Blue's: the comparison many of these turn on. */
  level: number
  blueLevel: number
  /** What Red takes, from whom, and the city there. */
  takes: { area: string; from?: Seat; city?: number; units?: Fighters[] }[]
  red?: Partial<EmpireSpec>
  blue?: Partial<EmpireSpec>
  green?: Partial<EmpireSpec>
  /** What Red attacks each area with. */
  with?: Fighters
  say: string
  checks: Check[]
}

/** Red marches from Austria into the lands around it and takes them. */
function conquers(o: Conquest): EffectCase {
  const base = 'austria'
  const [type, n] = o.with ?? ['sword', 4]
  const theirs = (seat: Seat) => o.takes.filter((t) => (t.from ?? 'blue') === seat)
  const lands = (seat: Seat, capital: string, spec: Partial<EmpireSpec> = {}): EmpireSpec => {
    const own = theirs(seat)
    return { areas: [capital, ...own.map((t) => t.area)], level: o.blueLevel, cities: Object.fromEntries(own.filter((t) => t.city).map((t) => [t.area, t.city!])), units: Object.fromEntries(own.map((t) => [t.area, t.units ?? [['spear', 1]]])), ...spec }
  }
  const from = (seat: Seat) => theirs(seat).map((t) => `${placeName(t.area)}${t.city ? ` with a city of ${t.city}` : ''}`).join(' and ')
  return {
    id: o.id,
    title: `${nameOf(o.no)}: ${o.title}`,
    covers: o.covers,
    start: () => world({ red: empire(o.no, { areas: [base], level: o.level, capital: undefined, units: { [base]: [['archer', 1], [type, n * o.takes.length]] }, ...o.red }), blue: lands('blue', 'england', o.blue), green: lands('green', 'tasmania', o.green), markers: [['red', 'manoeuvre'], ['green', 'civilise']] }),
    script: [
      play(`Red, the ${nameOf(o.no)}, on level ${o.level}, in age ${ageOf(o.level)}, manoeuvres. Blue, on level ${o.blueLevel}, holds ${from('blue')}${theirs('green').length ? `; Green, as far, ${from('green')}` : ''}.`, flip('red', 'manoeuvre')),
      ...o.takes.map((t): ScriptStep => play(`${n} ${UNIT_TYPE[type].name} units go into ${placeName(t.area)}.`, march('red', base, [t.area], { count: n, type }))),
      play('Red has finished moving.', endMovement('red')),
      until(`${o.sacks || o.takes.length === 1 ? 'The battle is' : 'The battles are'} fought out and Red wins${o.sacks ? ` in ${placeName(o.takes[0].area)}` : o.takes.length > 1 ? ' them all' : ''}. ${o.say}`, fightOver, ...o.takes.slice(0, o.sacks ? 1 : undefined).map((t) => holds('red', t.area)), ...o.checks),
      ...(o.sacks ? [play('A barbarian empire may destroy a city it takes. Red keeps it.', answer('red', 'keep')), until(o.sacks.say, fightOver, ...o.takes.slice(1).map((t) => holds('red', t.area)), ...o.sacks.checks)] : []),
    ],
  }
}
/** Two areas of Blue's land. */
const TWO = [{ area: 'hungary' }, { area: 'poland' }]
const infantry = (area: string, n: number) => check(`Red has ${n || 'no'} infantry in ${placeName(area)}`, (s) => Object.values(s.game.units).filter((u) => u.empireId === idOf(s.game, 'red') && u.area === area && UNIT_TYPE[u.type].cls === 'infantry').length, n)
const has1 = (seat: Seat, area: string, type: string, n: number) => check(`${Name(seat)} has ${n || 'no'} ${UNIT_TYPE[type].name} in ${placeName(area)}`, (s) => Object.values(s.game.units).filter((u) => u.empireId === idOf(s.game, seat) && u.area === area && u.type === type).length, n)

/** Land from a more advanced empire: what each area costs it and brings Red, and nothing from another. */
function land(no: number, level: number, o: { penalty?: number; even?: number; glory: number }): EffectCase[] {
  const at = (k: number) => `E${no}-${k}`
  return [
    conquers({ id: `${at(o.penalty ?? o.glory)}a`, no, covers: [...(o.penalty ? [at(o.penalty)] : []), at(o.glory)], title: 'land of a more advanced empire', level, blueLevel: level + 4, takes: TWO, say: `Blue is more advanced: ${o.penalty ? '1 level less and ' : ''}1 glory for each area.`, checks: [gainsLevels('blue', o.penalty ? -2 : 0), gainsGlory('red', 2)] }),
    conquers({ id: `${at(o.even ?? o.glory)}${o.even ? 'a' : 'b'}`, no, covers: [at(o.even ?? o.glory), ...(o.even ? [at(o.glory)] : [])], title: 'land of an empire that isn’t more advanced', level, blueLevel: level, takes: TWO, say: 'Blue is no more advanced: nothing.', checks: [gainsLevels('blue', 0), gainsGlory('red', 0)] }),
  ]
}
/** Once a turn for each enemy, however much land. */
const onceEach = (id: string, no: number, covers: string[], glory: number, blueLevel: number, title: string, say: string): EffectCase =>
  conquers({ id, no, covers, title, level: 12, blueLevel, takes: [...TWO, { area: 'germany', from: 'green' }], say, checks: [gainsLevels('blue', -1), gainsLevels('green', -1), gainsGlory('red', glory)] })

export const cases: EffectCase[] = [
  ...land(20, 12, { penalty: 2, even: 3, glory: 4 }),
  ...land(51, 30, { penalty: 5, even: 6, glory: 7 }),
  ...land(53, 12, { penalty: 3, even: 4, glory: 5 }),
  ...land(14, 12, { glory: 4 }),
  ...land(75, 23, { glory: 4 }),
  ...land(115, 12, { glory: 3 }),
  ...land(132, 16, { glory: 2 }),
  onceEach('E19-5a', 19, ['E19-5', 'E19-8'], 3, 12, 'one level from each enemy, and glory for each battle', 'Blue loses 1 level for its 2 areas, Green 1 for its one; Red gains 1 glory for each of its 3 battles.'),
  onceEach('E130-4a', 130, ['E130-4', 'E130-5'], 3, 16, 'one level from each enemy, and glory for each area', 'Blue loses 1 level for its 2 areas, Green 1 for its one; both are more advanced, so Red gains 1 glory for each area.'),
  conquers({ id: 'E130-5a', no: 130, covers: ['E130-5', 'E130-4'], title: 'no glory from an empire that isn’t more advanced', level: 23, blueLevel: 23, takes: TWO, say: 'Blue still loses 1 level.', checks: [gainsLevels('blue', -1), gainsGlory('red', 0)] }),
  onceEach('E144-4a', 144, ['E144-4', 'E144-5'], 3, 16, 'one level from each enemy, and glory for each area', 'Blue loses 1 level for its 2 areas, Green 1 for its one; both are more advanced, so Red gains 1 glory for each area.'),
  conquers({ id: 'E30-5a', no: 30, covers: ['E30-5'], title: 'land of a more advanced empire in age 2', level: 12, blueLevel: 16, takes: TWO, say: 'Blue is more advanced: 1 level for each area.', checks: [gainsLevels('blue', -2)] }),
  conquers({ id: 'E30-5b', no: 30, covers: ['E30-5'], title: 'land of a more advanced empire in age 3', level: 16, blueLevel: 20, takes: TWO, say: 'Blue is more advanced: 1 level for each area.', checks: [gainsLevels('blue', -2)] }),
  conquers({ id: 'E30-6a', no: 30, covers: ['E30-6'], title: 'land of a more advanced empire in age 4', level: 23, blueLevel: 27, takes: TWO, say: 'Blue is more advanced, but the Vikings are in age 4.', checks: [gainsLevels('blue', 0)] }),
  conquers({ id: 'E41-5a', no: 41, covers: ['E41-5', 'E41-9'], title: 'a city of a more advanced empire', level: 16, blueLevel: 20, takes: [{ area: 'hungary', city: 1 }], say: 'Blue loses 1 level for its city; it is more advanced, so Red gains 1 glory for the land and 1 for the city.', checks: [gainsLevels('blue', -1), gainsGlory('red', 2)] }),
  conquers({ id: 'E41-6a', no: 41, covers: ['E41-6', 'E41-9'], title: 'land without a city of a more advanced empire', level: 16, blueLevel: 20, takes: TWO, say: 'Blue loses no level; Red gains 1 glory for each area.', checks: [gainsLevels('blue', 0), gainsGlory('red', 2)] }),
  conquers({ id: 'E41-9a', no: 41, covers: ['E41-9', 'E41-5'], title: 'no glory from an empire that isn’t more advanced', level: 16, blueLevel: 16, takes: [{ area: 'hungary', city: 1 }], say: 'Blue loses 1 level for its city, but it is no more advanced.', checks: [gainsLevels('blue', -1), gainsGlory('red', 0)] }),
  conquers({ id: 'E68-6a', no: 68, sacks: { say: 'Red wins in Poland too, which has no city: Blue loses no level and Red gains no glory.', checks: [gainsLevels('blue', 0), gainsGlory('red', 0)] }, covers: ['E68-6', 'E68-7', 'E68-10'], title: 'cities bring their value in glory', level: 12, blueLevel: 17, takes: [{ area: 'hungary', city: 3 }, { area: 'poland' }], say: 'Blue loses 1 level for its city; Red gains 3 glory, its value.', checks: [gainsLevels('blue', -1), gainsGlory('red', 3)] }),
  conquers({ id: 'E68-11a', no: 68, covers: ['E68-11', 'E68-6'], title: 'twice the value when the empire falls into a lower age', level: 12, blueLevel: 15, takes: [{ area: 'hungary', city: 3 }], say: 'Blue, on the first level of age 3, loses 1 level and falls into age 2: twice 3 glory.', checks: [gainsLevels('blue', -1), gainsGlory('red', 6)] }),
  conquers({ id: 'E7-3a', no: 7, covers: ['E7-3'], title: '3 glory for the last area of an empire', level: 12, blueLevel: 12, takes: [{ area: 'hungary' }], blue: { areas: ['hungary'], capital: false }, say: 'It was Blue’s last area.', checks: [gainsGlory('red', 3)] }),
  conquers({ id: 'E7-3b', no: 7, covers: ['E7-3'], title: 'no glory for another area', level: 12, blueLevel: 12, takes: [{ area: 'hungary' }], say: 'Blue still has England.', checks: [gainsGlory('red', 0)] }),
  // ------------------------------------------------------------ the Romans' elites
  conquers({ id: 'E12-3a', no: 12, covers: ['E12-3'], title: 'one elite marker for a Manoeuvre, whatever it liberates', level: 12, blueLevel: 12, takes: TWO, say: 'It has liberated 2 areas in this Manoeuvre: 1 elite marker.', checks: [hasElites('red', 1)] }),
  conquers({ id: 'E12-5a', no: 12, covers: ['E12-5'], title: 'no fourth elite marker', level: 12, blueLevel: 12, takes: [{ area: 'hungary' }], red: { elites: 3 }, say: 'It has 3 elite markers already.', checks: [hasElites('red', 3)] }),
  // ------------------------------------------------------------ free infantry
  conquers({ id: 'E47-7a', no: 47, covers: ['E47-7'], title: 'a free infantry for each area of a Christian empire', level: 23, blueLevel: 23, takes: TWO, with: ['knight', 3], blue: { has: ['christianity'] }, say: 'Blue is Christian: a Sword appears in each area, the best infantry Red can build.', checks: [infantry('hungary', 1), infantry('poland', 1), has1('red', 'hungary', 'sword', 1)] }),
  conquers({ id: 'E47-8a', no: 47, covers: ['E47-8'], title: 'none for an area of another empire', level: 23, blueLevel: 23, takes: [{ area: 'hungary' }], with: ['knight', 3], blue: { has: ['judaism'] }, say: 'Blue is not Christian.', checks: [infantry('hungary', 0)] }),
  conquers({ id: 'E47-9a', no: 47, covers: ['E47-9'], title: 'none in age 6', level: 36, blueLevel: 36, takes: [{ area: 'hungary' }], with: ['knight', 3], blue: { has: ['christianity'] }, say: 'Blue is Christian, but Red is in age 6.', checks: [infantry('hungary', 0)] }),
  conquers({ id: 'E131-1a', no: 131, covers: ['E131-1', 'E131-3'], title: 'a free infantry for a city of another religion', level: 17, blueLevel: 17, takes: [{ area: 'hungary', city: 1 }, { area: 'poland' }], with: ['knight', 3], red: { has: ['islam'] }, blue: { has: ['christianity'] }, say: 'Red has Islam and Blue Christianity: a Sword appears in Hungary, which had a city, and none in Poland, which had none.', checks: [infantry('hungary', 1), infantry('poland', 0)] }),
  conquers({ id: 'E131-2a', no: 131, covers: ['E131-2'], title: 'none for a city of its own religion', level: 17, blueLevel: 17, takes: [{ area: 'hungary', city: 1 }], with: ['knight', 3], red: { has: ['islam'] }, blue: { has: ['islam'] }, say: 'Both have Islam.', checks: [infantry('hungary', 0)] }),
  // ------------------------------------------------------------ lost enemy units
  ...([[6, 5], [10, 1]] as const).flatMap(([no, k]) => [
    conquers({ id: `E${no}-${k}a`, no, covers: [`E${no}-${k}`], title: 'a lost enemy unit is replaced by one of its own', level: 16, blueLevel: 16, takes: [{ area: 'hungary', units: [['archer', 2]] }], say: 'Blue has lost 2 Archers, which Red could build: 1 Archer of Red’s appears.', checks: [has1('red', 'hungary', 'archer', 1)] }),
    conquers({ id: `E${no}-${k + 1}a`, no, covers: [`E${no}-${k + 1}`], title: 'no replacement for units it couldn’t build', level: 12, blueLevel: 17, takes: [{ area: 'hungary', units: [['knight', 1]] }], say: no === 10 ? 'Blue has lost a Knight. Red can’t build cavalry.' : 'Blue has lost a Knight, which Red can’t build before level 17.', checks: [has1('red', 'hungary', 'knight', 0)] }),
  ]),
  ...[6, 10].map((no): EffectCase => ({
    id: `E${no}-${no === 6 ? 5 : 1}b`,
    title: `${nameOf(no)}: a replacement after defending as well`,
    covers: [`E${no}-${no === 6 ? 5 : 1}`],
    start: () => world({ red: empire(no, { areas: ['hungary'], level: 16, capital: undefined, units: { hungary: [['sword', 5]] } }), blue: { areas: ['austria'], level: 16, units: { austria: [['sword', 1], ['archer', 2]] } }, green: { areas: ['tasmania'], level: 16 }, markers: [['blue', 'manoeuvre'], ['green', 'civilise']] }),
    script: [
      play(`Blue manoeuvres. Red, the ${nameOf(no)}, holds Hungary.`, flip('blue', 'manoeuvre')),
      play('2 Archers of Blue go into Hungary.', march('blue', 'austria', ['hungary'], { count: 2, type: 'archer' })),
      play('Blue has finished moving.', endMovement('blue')),
      until('The battle is fought out and Red wins. If Archers of Blue were lost, 1 Archer of Red’s appears.', fightOver, holds('red', 'hungary'), has1('red', 'hungary', 'archer', 1)),
    ],
  })),
  // ------------------------------------------------------------ glory for battles
  conquers({ id: 'E112-4a', no: 112, covers: ['E112-4'], title: '1 glory for each battle won on land', level: 12, blueLevel: 12, takes: TWO, say: 'Two battles on land won: 2 glory.', checks: [gainsGlory('red', 2)] }),
  ...[19, 112].map((no): EffectCase => ({
    id: `E${no}-${no === 19 ? 8 : 4}b`,
    title: `${nameOf(no)}: glory for a battle won defending`,
    covers: [`E${no}-${no === 19 ? 8 : 4}`],
    start: () => world({ red: empire(no, { areas: ['hungary'], level: 12, capital: undefined, units: { hungary: [['sword', 5]] } }), blue: { areas: ['austria'], level: 12, units: { austria: [['spear', 3]] } }, green: { areas: ['tasmania'], level: 12 }, markers: [['blue', 'manoeuvre'], ['green', 'civilise']] }),
    script: [
      play(`Blue manoeuvres. Red, the ${nameOf(no)}, holds Hungary.`, flip('blue', 'manoeuvre')),
      play('2 Spears of Blue go into Hungary.', march('blue', 'austria', ['hungary'], { count: 2 })),
      play('Blue has finished moving.', endMovement('blue')),
      until('The battle is fought out and Red wins.', fightOver, holds('red', 'hungary'), gainsGlory('red', 1)),
    ],
  })),
  ...[19, 112].map((no): EffectCase => ({
    id: `E${no}-${no === 19 ? 8 : 4}c`,
    title: `${nameOf(no)}: no glory for a battle won at sea`,
    covers: [`E${no}-${no === 19 ? 8 : 4}`],
    start: () => world({ red: empire(no, { areas: ['denmark'], level: 12, capital: undefined, units: { denmark: [['spear', 1]], balticSea: [['galley', 5]] } }), blue: { areas: ['england', 'northSea'], level: 12, units: { northSea: [['galley', 1]] } }, green: { areas: ['tasmania'], level: 12 }, markers: [['red', 'manoeuvre'], ['green', 'civilise']] }),
    script: [
      play(`Red, the ${nameOf(no)}, manoeuvres.`, flip('red', 'manoeuvre')),
      play('5 Galleys sail into the North Sea, where Blue has one.', march('red', 'balticSea', ['northSea'])),
      play('Red has finished moving.', endMovement('red')),
      until('The battle is fought out and Red wins.', fightOver, unitsIn('blue', 'northSea', 0), gainsGlory('red', 0)),
    ],
  })),
]
