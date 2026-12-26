// What the cases of the empire specials share: an empire on its own ground, an
// empire started during the case, and one function for each family of specials
// (a cost, a Range, a value in battle…) that makes the family's cases. The
// numbers in the calls come from the cards and the rulebook, never from
// ../../src/data/cards/ce/specials.ts, which is what they test.

import { cardById } from '../../src/data/cards/index.ts'
import { ageOf, firstLevelOf, isDark } from '../../src/data/progress.ts'
import { UNIT_TYPE } from '../../src/engine/query.ts'
import type { GameState } from '../../src/rules.ts'
import type { GameData } from '../../src/types.ts'
import { battleOver, build, by, cardId, check, empireOf, endAction, endMovement, flip, gainsMoney, march, Name, placeName, play, rounds, world, type Check, type EffectCase, type EmpireSpec, type Move, type ScriptStep, type Seat, type WorldSpec } from '../kit.ts'

// ------------------------------------------------------------ the empires

/** Where an empire whose card names no start area begins in these cases. */
const RULE_STARTS: Record<number, string> = { 7: 'transOxiana', 19: 'westSiberia', 29: 'honan', 50: 'badlands', 68: 'volga', 88: 'keewatin', 98: 'cyprus', 99: 'cuba', 144: 'cyprus', 146: 'syria', 151: 'pallava', 162: 'sicily' }
export const starts = (no: number): string[] => {
  const named = cardById(1000 + no).empire.starts
  return named.length ? named : [RULE_STARTS[no]]
}
export const home = (no: number) => starts(no)[0]
export const nameOf = (no: number) => cardById(1000 + no).empire.name

/** The ages a card's empire is Barbarian in, from the ‘no cities’ icon on the cards: every age before this one. */
const BARBARIAN_BEFORE: Record<number, number> = { 7: 8, 59: 8, 94: 8, 106: 8, 116: 8, 14: 3, 20: 3, 21: 3, 23: 3, 26: 3, 28: 3, 53: 3, 93: 3, 115: 3, 117: 3, 119: 3, 19: 4, 30: 4, 38: 4, 41: 4, 47: 4, 55: 4, 68: 4, 74: 4, 75: 4, 118: 4, 127: 4, 78: 5, 73: 6, 79: 6, 88: 6, 160: 6 }
export const barbarian = (no: number, age: number) => age < (BARBARIAN_BEFORE[no] ?? 0)

/** The card's empire as a case places it: in its own start areas, with a capital only if it isn't Barbarian. */
export function empire(no: number, spec: Partial<EmpireSpec> = {}): EmpireSpec {
  const age = spec.level ? ageOf(spec.level) : (spec.age ?? 3)
  return { card: no, areas: starts(no), ...(barbarian(no, age) ? { capital: false as const } : {}), ...spec }
}

/** The first level of an age at or past `from` that isn't a Dark age. */
export function levelFrom(age: number, from = 1): number {
  let level = Math.max(firstLevelOf(age), from)
  while (isDark(level)) level++
  return level
}

/** Places nobody in these cases is near: the first of them an empire doesn't already hold. */
const FAR = ['tasmania', 'newZealand', 'hawaii', 'falklandIs', 'iceland']
export const far = (n: number, ...taken: string[]) => FAR.filter((a) => !taken.includes(a))[n]

/** A world for a case about Red alone: Blue and Green stay out of the way. */
export function alone(red: EmpireSpec, spec: Omit<WorldSpec, 'red' | 'blue'> & { blue?: Partial<EmpireSpec> }): GameState {
  const { blue, ...rest } = spec
  const at = [...red.areas]
  return world({ red, blue: { areas: [far(0, ...at)], age: red.age, level: red.level, ...blue }, green: { areas: [far(1, ...at)], age: red.age, level: red.level }, ...rest })
}

// ------------------------------------------------------------ starting one

/** The level the most advanced empire must be on for this card's empire to start in `age`: the highest there is. */
export function topFor(no: number, age: number): number {
  const e = cardById(1000 + no).empire
  for (let top = 49; top >= 1; top--) if (e.ages.includes(ageOf(top)) && ageOf(Math.max(1, top + e.setup)) === age) return top
  throw new Error(`The ${e.name} can’t start in age ${age}.`)
}

export interface Rising {
  no: number
  age: number
  /** Where it starts, for a card that leaves a choice. */
  at?: string[]
  /** The most advanced empire's level, where the card allows an age only in this position. */
  level?: number
  blue?: Partial<EmpireSpec>
  green?: Partial<EmpireSpec>
  orange?: EmpireSpec
  spec?: Partial<WorldSpec>
}

/** Red's player has a Start empire marker and this empire's card, and nothing on the map. */
export function beforeStart(o: Rising): GameState {
  const at = o.at ?? starts(o.no)
  const level = o.level ?? topFor(o.no, o.age)
  return world({
    blue: { areas: [far(0, ...at)], level, ...o.blue },
    green: { areas: [far(1, ...at)], level: Math.min(level, firstLevelOf(ageOf(level))), ...o.green },
    ...(o.orange ? { orange: { level: firstLevelOf(ageOf(level)), ...o.orange } } : {}),
    markers: [['red', 'start'], ['green', 'discard']],
    hands: { red: [o.no] },
    ...o.spec,
  })
}

/** Red's player starts the empire of a card. */
export const startWith = (no: number, extra: { starts?: string[]; startsWith?: string } = {}): Move => by('red', { type: 'START_EMPIRE', cardId: cardId(no), counterSet: 'red-dark', ...(cardById(1000 + no).empire.starts.length ? {} : { starts: [home(no)] }), ...extra })

/** The two steps every start begins with. */
export const rise = (o: Rising, ...checks: Check[]): ScriptStep[] => [
  play('Red turns over its Start empire marker.', flip('red', 'start')),
  play(`Red starts the ${nameOf(o.no)}, in ${(o.at ?? starts(o.no)).map(placeName).join(' and ')}.`, startWith(o.no, o.at ? { starts: o.at } : {}), check(`They start in age ${o.age}`, (s) => ageOf(empireOf(s.game, 'red').level), o.age), ...checks),
]
/** The set-up is over: the capital goes where there is a choice of places. */
export const settled = (o: { no: number; age: number; at?: string[] }, ...checks: Check[]): ScriptStep[] => {
  const at = o.at ?? starts(o.no)
  return at.length < 2 || barbarian(o.no, o.age) ? [play('Red has built all it wants.', endAction('red'), ...checks)] : [play('Red has built all it wants.', endAction('red')), play(`It puts its capital in ${placeName(at[0])}.`, by('red', { type: 'SETUP_CAPITAL', area: at[0] }), ...checks)]
}

export const freeManoeuvres = (n: number) => check(n ? `Red has ${n} free Manoeuvre${n === 1 ? '' : 's'}` : 'Red has no free Manoeuvre: the action is over', (s) => (s.game.step.kind === 'move' ? s.game.step.specialLeft : 0), n)
export const actionOver = check('The action is over', (s) => s.game.step.kind, 'flip')
export const hasFort = (area: string, yes = true) => check(`${placeName(area)} has ${yes ? 'a' : 'no'} fort`, (s) => s.game.areas[area].fort, yes)
export const unitName = (type: string) => UNIT_TYPE[type].name
const plural = (type: string, n: number) => (n === 1 ? unitName(type) : /infantry|horse$/.test(unitName(type)) ? `${n} ${unitName(type)}` : `${n} ${unitName(type).replace('-of-the-line', '')}s${type === 'shipOfTheLine' ? '-of-the-line' : ''}`)

/** One order in a build: how many of what, where, and what each costs. */
export type Order = [type: string, cost: number, n?: number, area?: string]
export const orders = (seat: Seat, list: Order[], where: string): ScriptStep[] =>
  list.map(([type, cost, n = 1, area = where]) => play(`${Name(seat)} builds ${n === 1 ? 'a' : ''} ${plural(type, n)} in ${placeName(area)}, at ${cost}${n === 1 ? '' : ' each'}.`.replace('  ', ' ').replace(/a (Ar|El|ar)/, 'an $1'), build(seat, type, area, n), gainsMoney(seat, -cost * n)))

// ------------------------------------------------------------ battles

/** Commit every unit there, each side in its turn. */
const commit = (seat: Seat, count?: number): Move =>
  by(seat, (s) => {
    const step = s.game.step
    const c = step.kind === 'conflicts' ? step.conflict : null
    const id = empireOf(s.game, seat).id
    const side = c?.active.empireId === id ? c.active : c?.defender
    const units = Object.values(s.game.units).filter((u) => u.area === c?.area && u.empireId === id && !side?.setAside.includes(u.id)).map((u) => u.id)
    return { type: 'COMMIT', prompt: c?.prompt ?? -1, unitIds: units.slice(0, count ?? units.length), tactician: false }
  })
export { commit }

/** What a side's units of a type counted in the battle's round `n` (from 0), as front/support. */
export const valueOf = (side: 'active' | 'defender', type: string, front: number, support: number, n = 0) =>
  check(`${side === 'active' ? 'The attacker' : 'The defender'}’s ${unitName(type)} counts ${front} in front and ${support} in support`, (s) => {
    const u = rounds(s)[n]?.[side].detail?.units.find((x) => x.type === type)
    return u && [u.front, u.support]
  }, [front, support])

/** Blue (or Red) attacks: the steps up to the battle. */
export const attack = (seat: Seat, from: string, to: string, n: number, say?: string): ScriptStep[] => [
  play(`${Name(seat)} manoeuvres.`, flip(seat, 'manoeuvre')),
  play(say ?? `${n === 1 ? 'A unit moves' : `${n} units move`} from ${placeName(from)} into ${placeName(to)}.`, march(seat, from, [to], { count: n })),
  play(`${Name(seat)} has finished moving.`, endMovement(seat)),
]
export const inBattle = (area: string) => check(`There is a battle in ${placeName(area)}`, (s) => (s.game.step.kind === 'conflicts' ? s.game.step.conflict?.area : null), area)
export const quiet = check('There is no battle', (s) => s.game.step.kind === 'conflicts', false)
/** Every battle of the action is over. */
export const fightOver = (s: GameState) => battleOver(s)
export const edit = (g: GameData, seat: Seat, change: Partial<GameData['empires'][string]>) => void Object.assign(g.empires[seat], change)

export type Cases = EffectCase[]
