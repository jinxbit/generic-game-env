// What a battle comes to from here, without fighting it out: for each side the
// chance to hold the area and what it will still lose. A small net of weights
// (./learned.ts) that learned it by fighting some hundred thousand rounds
// against itself (packages/seven-ages/scripts/train-combat.ts): first the
// last rounds of battles, which the rules decide, then the ones before them by
// what it had learned of those. Both sides are read by the same net, each from
// its own side of the field.

import { LEARNED } from './learned.ts'
import { chased, facing, mayLeave, strength, total, worthOf, type Battle, type Outcome, type Position, type Side } from './model.ts'

export interface Net {
  /** Weights of the hidden layer, `hidden` rows of inputs and one constant, then of the two answers. */
  hidden: number
  weights: ArrayLike<number>
}

export const INPUTS = 30

/** What the net is told, for the attacker (from 0) and for the defender (from INPUTS). */
export function features(battle: Battle, at: Position, into: Float64Array = new Float64Array(2 * INPUTS)): Float64Array {
  const all = ([0, 1] as const).map((s) => at.free[s].map((n, k) => n + at.set[s][k]))
  const face = [facing(battle.sides[0], at.free[0]), facing(battle.sides[1], at.free[1])]
  const whole = [facing(battle.sides[0], all[0]), facing(battle.sides[1], all[1])]
  const own = ([0, 1] as const).map((s) => {
    const f = battle.sides[s]
    const o = 1 - s
    const free = strength(f, at.free[s], face[o])
    const every = strength(f, all[s], whole[o])
    let [foot, fast, most, n] = [0, 0, 0, 0]
    f.kinds.forEach((k, i) => {
      for (const u of k.units) {
        n += all[s][i]
        if (u.foot) foot += all[s][i]
        if (u.fast) fast += all[s][i]
        if (at.free[s][i] && u.front > most) most = u.front
      }
    })
    return { free, every, freeN: total(at.free[s]), setN: total(at.set[s]), foot: foot / n, fast: fast / n, most, bonus: f.bonus + (whole[o].siege ? 0 : f.city), worth: worthOf(f, all[s]), leave: mayLeave(battle, at, s) ? 1 : 0, chased: f.escape ? chased(battle, at, s) : 0, escape: f.escape ? 1 : 0 }
  })
  for (const s of [0, 1] as const) {
    const o = (1 - s) as Side
    const [x, y] = [own[s], own[o]]
    const [mine, theirs] = [at.disorder[s], at.disorder[o]]
    // What each marker brings the other side, and how far ahead this one is: with everybody left, with everybody, with one against one.
    const now = x.free.units + x.bonus + theirs * x.free.best - y.free.units - y.bonus - mine * y.free.best
    const later = x.every.units + x.bonus + theirs * x.every.best - y.every.units - y.bonus - mine * y.every.best
    const one = x.most + x.bonus + theirs * x.free.best - y.most - y.bonus - mine * y.free.best
    const f = [
      now / 8, later / 8, one / 8, Math.tanh(now / 4), Math.tanh(later / 4), Math.tanh(one / 4),
      x.freeN / 5, y.freeN / 5, x.setN / 5, y.setN / 5, x.freeN === 1 ? 1 : 0, y.freeN === 1 ? 1 : 0,
      Math.log((x.freeN + x.setN) / (y.freeN + y.setN)), mine / 2, theirs / 2, x.free.best / 8, y.free.best / 8,
      x.leave, y.leave, x.escape, y.escape, battle.sides[s].stake / 6, battle.sides[o].stake / 6,
      x.foot * y.fast, y.foot * x.fast, at.tactician[s] ? 1 : 0, at.tactician[o] ? 1 : 0, x.worth / 6, y.worth / 6, s,
    ]
    into.set(f, s * INPUTS)
  }
  return into
}

const sigmoid = (x: number) => 1 / (1 + Math.exp(-x))

/** The net's two answers for one side: the chance to hold the area, and the share of its units it will lose. */
export function ask(net: Net, f: Float64Array, from: number): [number, number] {
  const { hidden, weights } = net
  const last = hidden * (INPUTS + 1)
  let [a, b] = [weights[last + hidden], weights[last + 2 * hidden + 1]]
  for (let h = 0; h < hidden; h++) {
    const row = h * (INPUTS + 1)
    let t = weights[row + INPUTS]
    for (let i = 0; i < INPUTS; i++) t += weights[row + i] * f[from + i]
    t = Math.tanh(t)
    a += weights[last + h] * t
    b += weights[last + hidden + 1 + h] * t
  }
  return [sigmoid(a), sigmoid(b)]
}

const room = new Float64Array(2 * INPUTS)

export function judged(net: Net, battle: Battle, at: Position): Outcome {
  const f = features(battle, at, room)
  const [a, la] = ask(net, f, 0)
  const [d, ld] = ask(net, f, INPUTS)
  const has = (s: Side) => worthOf(battle.sides[s], at.free[s]) + worthOf(battle.sides[s], at.set[s])
  // No more than one side holds it.
  const over = Math.max(1, a + d)
  return [a / over, d / over, la * has(0), ld * has(1)]
}

/** What it has learned so far. */
export const expected = (battle: Battle, at: Position): Outcome => judged(LEARNED, battle, at)
