// Every empire card started once in each age it may start in, and refused in
// the ages beside them and where its conditions don't hold. The expected
// numbers come from ./cards.ts, copied from the printed cards.

import { ageOf } from '../../src/data/progress.ts'
import { build, endAction, holds, placeName, play, refuse, until, type EffectCase } from '../kit.ts'
import { nameOf, STARTS, type Place, type Start } from './cards.ts'
import { before, levelIs, moneyIs, setUp, start, startsIn, TOP, turnOver } from './parts.ts'

/** The set-up number while the game is in this age. */
export const setupIn = (c: Start, age: number) => c.by?.[age] ?? c.setup

const behind = (n: number) => (n === 0 ? 'level with the most advanced empire' : `${Math.abs(n)} level${Math.abs(n) === 1 ? '' : 's'} ${n < 0 ? 'behind' : 'ahead of'} the most advanced empire`)

const position = (c: Start, age: number, p: Partial<Place> = {}) => () => before({ cards: [c.no], top: TOP[age], at: c.at, blue: { ...c.blue, ...p.blue }, green: p.green, kingdoms: p.kingdom ? [p.kingdom] : [] })

/** The card starts in this age, from the positions its set-up number and money give it. */
function rising(c: Start, age: number, at: string[]) {
  const n = setupIn(c, age)
  const level = Math.max(1, TOP[age] + n)
  const money = c.money + (c.perAge ?? 0) * ageOf(level)
  const leaves = c.oneOf || c.pick
  return play(`Red starts the ${nameOf(c.no)}${leaves ? ` in ${at.map(placeName).join(' and ')}` : ''}.`, start(c.no, leaves ? { starts: at } : {}), levelIs('red', level, TOP[age] + n < 1 ? 'never lower than the first space' : behind(n)), moneyIs('red', money), startsIn(...at))
}

function inAge(c: Start, age: number, i: number): EffectCase {
  const at = c.oneOf ? [c.at[i % c.at.length]] : c.at
  return {
    id: `S${c.no}-1${'abcdefg'[i]}`,
    title: `${nameOf(c.no)}: started in age ${age}`,
    covers: [`S${c.no}-1`],
    start: position(c, age),
    script: [
      turnOver,
      rising(c, age, at),
      ...at.map((a) => play(`A Spear is set up in ${placeName(a)}.`, build('red', 'spear', a))),
      play('Red has built all it wants.', endAction('red')),
      until('The set-up is finished.', setUp, ...at.map((a) => holds('red', a))),
    ],
  }
}

const neighbours = (c: Start) => [Math.min(...c.ages) - 1, Math.max(...c.ages) + 1].filter((age) => age >= 1 && age <= 7 && age !== c.also?.age)

const notIn = (c: Start, age: number, i: number): EffectCase => ({
  id: `S${c.no}-2${'ab'[i]}`,
  title: `${nameOf(c.no)}: not in age ${age}`,
  covers: [`S${c.no}-2`],
  start: position(c, age),
  script: [turnOver, refuse(`The game is in age ${age}, so the ${nameOf(c.no)} can’t start.`, start(c.no, c.oneOf || c.pick ? { starts: [c.at[0]] } : {}), /can't start in age/)],
})

/** "& 3 if …": started where it holds (3), refused where it doesn’t (4). */
function also(c: Start): EffectCase[] {
  const x = c.also
  if (!x) return []
  const at = c.oneOf ? [c.at[0]] : c.at
  return [
    ...x.yes.map((p, i): EffectCase => ({ id: `S${c.no}-3${'abc'[i]}`, title: `${nameOf(c.no)}: also in age ${x.age}`, covers: [`S${c.no}-3`], start: position(c, x.age, p), script: [turnOver, { ...rising(c, x.age, at), say: `${p.say}. ${rising(c, x.age, at).say}` }] })),
    ...x.no.map((p, i): EffectCase => ({ id: `S${c.no}-4${'abc'[i]}`, title: `${nameOf(c.no)}: not always in age ${x.age}`, covers: [`S${c.no}-4`], start: position(c, x.age, p), script: [turnOver, refuse(`${p.say}, so the ${nameOf(c.no)} can’t start in age ${x.age}.`, start(c.no, c.oneOf || c.pick ? { starts: at } : {}), /can't start in age|No area fits/)] })),
  ]
}

const never = (c: Start): EffectCase[] =>
  c.notWith
    ? [{ id: `S${c.no}-5a`, title: `${nameOf(c.no)}: not beside the ${nameOf(c.notWith)}`, covers: [`S${c.no}-5`], start: position(c, c.ages[0], { blue: { card: c.notWith } }), script: [turnOver, refuse(`Blue plays the ${nameOf(c.notWith)}, so the ${nameOf(c.no)} can’t start.`, start(c.no, c.oneOf ? { starts: [c.at[0]] } : {}), /can't start while/)] }]
    : []

const oneOf = (c: Start): EffectCase[] =>
  c.oneOf
    ? [{ id: `S${c.no}-6a`, title: `${nameOf(c.no)}: not in both`, covers: [`S${c.no}-6`], start: position(c, c.ages[0]), script: [turnOver, refuse(`The card says “or”, so they can’t start in ${c.at.map(placeName).join(' and ')} together.`, start(c.no, { starts: c.at }), /isn't a start area/)] }]
    : []

export const cases: EffectCase[] = STARTS.flatMap((c) => [...c.ages.map((age, i) => inAge(c, age, i)), ...neighbours(c).map((age, i) => notIn(c, age, i)), ...also(c), ...never(c), ...oneOf(c)])
