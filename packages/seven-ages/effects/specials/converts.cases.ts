// Specials that win over the units found in the start areas: whose units come
// over as the empire starts, and whose stay and fight.

import type { LeaderType } from '../../src/types.ts'
import { holds, placeName, play, unitsIn, until, build, endAction, type EffectCase, type EmpireSpec } from '../kit.ts'
import { beforeStart, far, fightOver, home, inBattle, nameOf, quiet, rise, settled, starts, type Rising } from './parts.ts'

interface Meeting {
  id: string
  no: number
  age: number
  covers: string[]
  title: string
  /** Who they are, for the first step. */
  who: string
  /** The empire whose units are in the start area. */
  blue: Partial<EmpireSpec>
  at?: string
  /** All the start areas, when the card leaves the choice. */
  yes: boolean
  leaders?: LeaderType[]
  spec?: Rising['spec']
}

/** Cards whose start areas are printed with “or”: the empire starts in one of them (rules version 61). */
const ONE_START = [34, 35]

const meets = (o: Meeting): EffectCase => {
  const at = o.at ?? home(o.no)
  const away = far(0, at)
  const others = starts(o.no).length > 1 && o.no !== 50 && !ONE_START.includes(o.no)
  const rising: Rising = { no: o.no, age: o.age, ...(o.at && !others ? { at: [o.at] } : {}), spec: o.spec, blue: { areas: [away], ...o.blue, units: { [at]: [['spear', 2]] }, ...(o.leaders ? { leaders: { [at]: o.leaders } } : {}) } }
  const where = others ? undefined : [at]
  const [flipStep, startStep] = rise({ ...rising, at: where })
  return {
    id: o.id,
    title: `${nameOf(o.no)}: ${o.title}`,
    covers: o.covers,
    start: () => beforeStart(rising),
    script: [
      flipStep,
      { ...startStep, say: `${startStep.say} ${o.who}`, checks: [...startStep.checks, ...(o.yes ? [unitsIn('red', at, 2), unitsIn('blue', at, 0), holds('red', at)] : [unitsIn('red', at, 0), unitsIn('blue', at, 2)])] },
      play(`Red builds 2 Spears in ${placeName(at)}.`, build('red', 'spear', at, 2), unitsIn('red', at, o.yes ? 4 : 2)),
      ...(o.yes ? settled({ no: o.no, age: o.age, at: [at] }, quiet) : [play('Red has built all it wants. Both empires have units there, so they fight.', endAction('red'), inBattle(at)), until('The battle is fought out.', fightOver)]),
    ],
  }
}

/** Specials that name the empires (by card): a case for each, and one for another empire. */
function named(no: number, k: number, age: number, cards: number[], where: Record<number, string> = {}): EffectCase[] {
  return [
    ...cards.map((card, i) => meets({ id: `E${no}-${k}${'abcd'[i]}`, no, age, covers: [`E${no}-${k}`], title: `the ${nameOf(card)} come over`, who: `Blue, the ${nameOf(card)}, has 2 units in ${placeName(where[card] ?? home(no))}: they become Red’s.`, blue: { card, capital: undefined }, at: where[card], yes: true })),
    meets({ id: `E${no}-${k + 1}a`, no, age, covers: [`E${no}-${k + 1}`], title: 'another empire’s units fight', who: `Blue, another empire, has 2 units in ${placeName(where[cards[0]] ?? home(no))}: they stay Blue’s.`, blue: {}, at: where[cards[0]], yes: false }),
  ]
}

/** Specials that go by where the other empire's capital is. */
const byCapital = (no: number, k: number, age: number, region: string, outside: string, inside: string): EffectCase[] => [
  meets({ id: `E${no}-${k}a`, no, age, covers: [`E${no}-${k}`], title: `units of an empire from outside ${region} come over`, who: `Blue, whose capital is in ${placeName(outside)}, has 2 units in ${placeName(home(no))}: they become Red’s.`, blue: { areas: [outside] }, yes: true }),
  meets({ id: `E${no}-${k + 1}a`, no, age, covers: [`E${no}-${k + 1}`], title: `units of an empire from ${region} fight`, who: `Blue, whose capital is in ${placeName(inside)}, has 2 units in ${placeName(home(no))}: they stay Blue’s.`, blue: { areas: [inside] }, yes: false }),
]

/** Specials that go by the other empire's religion. */
const byFaith = (no: number, k: number, age: number, faith: string, name: string, at?: string): EffectCase[] => [
  meets({ id: `E${no}-${k}a`, no, age, covers: [`E${no}-${k}`], title: `units of an empire with ${name} come over`, who: `Blue has ${name} and 2 units in ${placeName(at ?? home(no))}: they become Red’s.`, blue: { has: [faith] }, at, yes: true }),
  meets({ id: `E${no}-${k + 1}a`, no, age, covers: [`E${no}-${k + 1}`], title: 'units of another empire fight', who: `Blue has Hinduism and 2 units in ${placeName(at ?? home(no))}: they stay Blue’s.`, blue: { has: ['hinduism'] }, at, yes: false }),
]

/** Specials that win over everybody. */
const all = (no: number, k: number, age: number, at?: string): EffectCase => meets({ id: `E${no}-${k}a`, no, age, covers: [`E${no}-${k}`], title: 'all units come over', who: `Blue has 2 units in ${placeName(at ?? home(no))}: they become Red’s.`, blue: {}, at, yes: true })

export const cases: EffectCase[] = [
  ...named(4, 1, 1, [111]),
  ...named(32, 1, 4, [21]),
  ...named(33, 1, 3, [21]),
  ...named(35, 1, 4, [156, 157], { 156: 'aragon', 157: 'castile' }),
  ...named(44, 1, 4, [12, 43, 89, 155]),
  ...named(46, 1, 4, [21, 33]),
  ...named(48, 4, 4, [126]),
  ...named(54, 1, 3, [5, 15, 12]),
  ...named(56, 2, 2, [5]),
  ...named(61, 1, 3, [60]),
  ...named(69, 3, 3, [24]),
  ...named(70, 3, 4, [30]),
  ...named(91, 1, 5, [34, 134, 26]),
  ...named(92, 3, 2, [9]),
  ...named(100, 1, 2, [108]),
  ...named(105, 1, 3, [24]),
  ...named(108, 1, 2, [4]),
  ...named(121, 1, 1, [2]),
  ...named(124, 1, 3, [20]),
  ...named(125, 2, 3, [20]),
  ...named(126, 2, 4, [41]),
  ...named(127, 4, 3, [41]),
  ...named(133, 1, 7, [47]),
  ...named(134, 1, 7, [34]),
  ...named(150, 1, 2, [108]),
  ...named(158, 1, 2, [8]),
  all(37, 1, 4),
  all(153, 1, 7),
  all(164, 1, 7),
  all(151, 1, 7),
  all(152, 1, 7),
  ...byFaith(89, 1, 3, 'christianity', 'Christianity'),
  ...byFaith(146, 2, 3, 'christianity', 'Christianity', 'syria'),
  ...byFaith(149, 1, 7, 'judaism', 'Judaism'),
  ...byCapital(135, 1, 6, 'America', 'rome', 'quebec'),
  ...byCapital(136, 1, 6, 'America', 'rome', 'quebec'),
  ...byCapital(137, 1, 6, 'America', 'rome', 'quebec'),
  ...byCapital(138, 1, 6, 'America', 'rome', 'peru'),
  ...byCapital(139, 1, 7, 'Africa', 'rome', 'egypt'),
  ...byCapital(141, 1, 7, 'Asia', 'rome', 'korea'),
  ...byCapital(142, 1, 6, 'America', 'rome', 'quebec'),
  ...byCapital(143, 1, 6, 'Africa', 'rome', 'egypt'),
  // ------------------------------------------------------------ by capital and leaders
  ...([[50, 6, 'badlands', 'rome', 'quebec', 'outside North America'], [122, 4, undefined, 'greatPlains', 'rome', 'in North America']] as [number, number, string | undefined, string, string, string][]).flatMap(([no, age, at, right, wrong, words]) => [
    meets({ id: `E${no}-1a`, no, age, at, covers: [`E${no}-1`], title: `units without a leader come over from an empire ${words}`, who: `Blue, whose capital is in ${placeName(right)}, has 2 units there and no leader: they become Red’s.`, blue: { areas: [right] }, yes: true }),
    meets({ id: `E${no}-2a`, no, age, at, covers: [`E${no}-2`], title: 'units with a leader fight', who: `Blue, whose capital is in ${placeName(right)}, has 2 units there with a leader: they stay Blue’s.`, blue: { areas: [right] }, leaders: ['artist'], yes: false }),
    meets({ id: `E${no}-3a`, no, age, at, covers: [`E${no}-3`], title: `units fight whose capital isn’t ${words}`, who: `Blue, whose capital is in ${placeName(wrong)}, has 2 units there and no leader: they stay Blue’s.`, blue: { areas: [wrong] }, yes: false }),
  ]),
  // ------------------------------------------------------------ a start area in disorder
  meets({ id: 'E34-1a', no: 34, age: 4, covers: ['E34-1'], title: 'units in a start area in disorder come over', who: 'Blue has 2 units in Novgorod, which is in disorder: they become Red’s.', blue: { disordered: ['novgorod'] }, at: 'novgorod', yes: true }),
  meets({ id: 'E34-2a', no: 34, age: 4, covers: ['E34-2'], title: 'units in a calm start area fight', who: 'Blue has 2 units in Novgorod, which is not in disorder: they stay Blue’s.', blue: {}, at: 'novgorod', yes: false }),
]
