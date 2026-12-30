// A battle reduced to what its rules turn on, so that thousands of rounds can
// be thought through in a moment: how strong each kind of unit is where it
// fights, what each side adds, and who may still be sent in. Read from the
// game by ./read.ts; no rule is decided here that isn't in engine/conflict.ts,
// and combatModel.test.ts holds the two against each other.
//
// What makes a battle more than one throw (Lior, 29 Dec 2026: "committing
// everything in the first round is a mistake - because of the combat disorder
// rule, as well as some mind games with cavalry and other effects, as well as
// the strength of the chosen card"):
//   - whoever loses a round loses what it sent in, and only that;
//   - whoever has sent in everything starts over with a disorder marker, which
//     gives the other side its best front and best support again in every
//     round to come, and the right to retreat;
//   - foot against nothing but cavalry fights at half its front, and light
//     cavalry against elephants at none;
//   - each side knows its own card before it sends anybody.

import { halve } from '../../engine/context.ts'

/** The attacker is 0 and the defender 1, in every pair of this folder. */
export type Side = 0 | 1
export type Pair<T> = [T, T]

export interface Fighter {
  front: number
  support: number
  foot: boolean
  fast: boolean
  elephant: boolean
  /** No front against elephants. */
  shy: boolean
  siege: boolean
  /** What losing it costs, an ordinary ancient unit being about 1. */
  worth: number
}

/** Units that are alike, or a ship with those aboard, who fight together (06.049). */
export interface Kind {
  units: Fighter[]
  worth: number
}

export interface Force {
  kinds: Kind[]
  /** What it adds to every round: elites, a later age and, for the defender, land, river, landing and fort. */
  bonus: number
  /** The defender's city, which siege units make up for. */
  city: number
  tactician: boolean
  /** Whether it has anywhere to retreat to. */
  escape: boolean
  /** What holding the area is worth to it, in ordinary units. */
  stake: number
  /** The chance of each card, 0 to 7, as its own next one. */
  cards: number[]
  /** What the enemy's losses count for beside its own, where not the usual `ENEMY`. */
  pain?: number
}

export interface Battle {
  sides: Pair<Force>
  /** Pursuit (option 6) and what the land takes off it. */
  pursuit: false | 'open' | 'forest' | 'mountain'
}

/** Who may still be sent in and who has been, by kind; the disorder markers each side has. */
export interface Position {
  free: Pair<number[]>
  set: Pair<number[]>
  disorder: Pair<number>
  tactician: Pair<boolean>
}

/** How a battle ends, on average: the chance that each side holds the area, and what each loses. */
export type Outcome = [heldByAttacker: number, heldByDefender: number, lostByAttacker: number, lostByDefender: number]

/** What a side sends in for a round: how many of each kind. */
export interface Commitment {
  counts: number[]
  tactician: boolean
}

/** What the enemy's losses count for beside one's own. */
export const ENEMY = 0.5
/** What a fallen Tactician costs, in ordinary units. */
export const TACTICIAN = 1

export const utility = (battle: Battle, side: Side, o: Outcome): number => battle.sides[side].stake * o[side] - o[2 + side] + (battle.sides[side].pain ?? ENEMY) * o[3 - side]

export const total = (counts: number[]): number => counts.reduce((n, x) => n + x, 0)

/** What matters about the units sent in against a side. */
export interface Facing {
  elephant: boolean
  allFast: boolean
  siege: boolean
}

export function facing(force: Force, counts: number[]): Facing {
  let [elephant, siege, allFast] = [false, false, true]
  counts.forEach((n, k) => {
    if (n) for (const u of force.kinds[k].units) {
      elephant ||= u.elephant
      siege ||= u.siege
      allFast &&= u.fast
    }
  })
  return { elephant, siege, allFast }
}

/** What units come to in a round: the better half in front, the rest in support; and their best front and support, which each disorder marker of the enemy adds once more. */
export function strength(force: Force, counts: number[], against: Facing): { units: number; best: number } {
  const fronts: number[] = []
  let [n, supports, bestFront, bestSupport, foot] = [0, 0, 0, 0, true]
  counts.forEach((count, k) => {
    if (count) for (const u of force.kinds[k].units) {
      const front = u.shy && against.elephant ? 0 : u.front
      for (let i = 0; i < count; i++) fronts.push(front - u.support)
      n += count
      supports += count * u.support
      if (front > bestFront) bestFront = front
      if (u.support > bestSupport) bestSupport = u.support
      foot &&= u.foot
    }
  })
  fronts.sort((a, b) => b - a)
  let gain = 0
  const half = Math.ceil(n / 2)
  if (foot && against.allFast) {
    // Half the front: the line is still chosen by the full values, as the rules' engine does.
    const values: { front: number; support: number }[] = []
    counts.forEach((count, k) => {
      for (const u of count ? force.kinds[k].units : []) for (let i = 0; i < count; i++) values.push({ front: u.shy && against.elephant ? 0 : u.front, support: u.support })
    })
    values.sort((a, b) => b.front - b.support - (a.front - a.support))
    const sum = values.reduce((t, v, i) => t + (i < half ? v.front / 2 : v.support), 0)
    return { units: Math.floor(sum + 0.5), best: Math.ceil(bestFront / 2) + bestSupport }
  }
  for (let i = 0; i < half; i++) gain += fronts[i]
  return { units: supports + gain, best: bestFront + bestSupport }
}

/** The most ways of sending units in that are thought through. */
const MOST = 20

/** The ways a side could send units in: every mix where there are few, else some of each size. */
export function commitments(battle: Battle, at: Position, side: Side): Commitment[] {
  const free = at.free[side]
  const { kinds } = battle.sides[side]
  let mixes: number[][] = [[]]
  for (const n of free) {
    mixes = mixes.flatMap((m) => Array.from({ length: n + 1 }, (_, i) => [...m, i]))
    if (mixes.length > 4000) break
  }
  mixes = mixes.map((m) => [...m, ...free.slice(m.length).map(() => 0)]).filter((m) => total(m) > 0)
  if (mixes.length > MOST) {
    // Of each size: the strongest, the cheapest, and those of one sort only, which is what the rules on cavalry and foot turn on.
    const plain: Facing = { elephant: false, allFast: false, siege: false }
    const rated = mixes.map((m) => ({ m, n: total(m), s: strength(battle.sides[side], m, plain).units, w: m.reduce((t, x, k) => t + x * kinds[k].worth, 0), f: facing(battle.sides[side], m), foot: m.every((x, k) => !x || kinds[k].units.every((u) => u.foot)) }))
    const picked = new Set<number[]>([free.slice()])
    const all = total(free)
    const sizes = [...new Set([1, 2, 3, 4, 5, 6].map((i) => Math.max(1, Math.round((i * all) / 6))))].reverse()
    const take = (list: typeof rated, by: (x: (typeof rated)[number]) => number) => {
      if (picked.size < MOST && list.length) picked.add(list.reduce((a, b) => (by(b) > by(a) ? b : a)).m)
    }
    for (const read of [(x: (typeof rated)[number]) => x.s, (x: (typeof rated)[number]) => x.s - 2.5 * x.w] as const) for (const n of sizes) take(rated.filter((x) => x.n === n), read)
    for (const n of sizes) take(rated.filter((x) => x.n === n && x.f.allFast), (x) => x.s)
    for (const n of sizes) take(rated.filter((x) => x.n === n && x.foot), (x) => x.s)
    const seen = new Set<string>()
    mixes = [...picked].filter((m) => !seen.has(m.join()) && seen.add(m.join()))
  }
  const ways = mixes.map((counts) => ({ counts, tactician: false }))
  return at.tactician[side] ? [...ways, ...ways.map((w) => ({ ...w, tactician: true }))] : ways
}

/** What a retreating side loses to its pursuers, in worth (06.047); all it has where it can't get away. */
export function chased(battle: Battle, at: Position, side: Side): number {
  const own = battle.sides[side]
  const units: Fighter[] = []
  own.kinds.forEach((k, i) => {
    for (let n = at.free[side][i] + at.set[side][i]; n > 0; n--) units.push(...k.units)
  })
  const all = units.reduce((n, u) => n + u.worth, 0)
  if (!own.escape) return all + (at.tactician[side] ? TACTICIAN : 0)
  if (!battle.pursuit) return 0
  const other = (1 - side) as Side
  const fast = battle.sides[other].kinds.reduce((n, k, i) => n + (at.free[other][i] + at.set[other][i]) * k.units.filter((u) => u.fast).length, 0)
  let owed = Math.floor(fast / 2)
  // Rounded as every half is: .5 up (04.008).
  if (battle.pursuit === 'mountain') owed = halve(owed)
  if (battle.pursuit === 'forest') owed = Math.max(0, owed - 1)
  let lost = 0
  for (const u of units.sort((a, b) => a.front - b.front)) {
    if (owed <= 0) break
    owed -= u.fast ? 2 : 1
    lost += u.worth
  }
  return lost
}

/** What a side has left, in worth. */
export const worthOf = (force: Force, counts: number[]): number => counts.reduce((n, x, k) => n + x * force.kinds[k].worth, 0)

/** Whether a side may retreat before the next round (06.046). */
export const mayLeave = (battle: Battle, at: Position, side: Side): boolean => battle.sides[side].escape && (at.disorder[1 - side] > 0 || (at.tactician[side] && at.disorder[side] > 0))

/** How it ends when a side leaves now. */
export function leaving(battle: Battle, at: Position, side: Side): Outcome {
  const lost = chased(battle, at, side)
  return side === 0 ? [0, 1, lost, 0] : [1, 0, 0, lost]
}

/**
 * What follows a round: where the battle goes on, and what was lost on the
 * way there; `next` null when it is over. `result`: 1 the attacker won it, 0 a
 * tie, -1 the defender did.
 */
export function follow(battle: Battle, at: Position, ways: Pair<Commitment>, result: -1 | 0 | 1): { next: Position | null; end: Outcome } {
  const lost: Pair<number> = [0, 0]
  const next: Position = { free: [[], []], set: [[], []], disorder: [...at.disorder], tactician: [...at.tactician] }
  const routed: Pair<boolean> = [false, false]
  for (const s of [0, 1] as const) {
    const { counts, tactician } = ways[s]
    const beaten = result === 0 ? !tactician : (result === 1) === (s === 1)
    next.free[s] = at.free[s].map((n, k) => n - counts[k])
    next.set[s] = beaten ? at.set[s] : at.set[s].map((n, k) => n + counts[k])
    if (!beaten) continue
    lost[s] = worthOf(battle.sides[s], counts)
    if (tactician) {
      lost[s] += TACTICIAN
      next.tactician[s] = false
    }
    routed[s] = counts.some((n, k) => n > 0 && battle.sides[s].kinds[k].units.some((u) => u.elephant))
  }
  const left = ([0, 1] as const).map((s) => total(next.free[s]) + total(next.set[s]) > 0)
  if (!left[0] || !left[1]) return { next: null, end: [left[0] ? 1 : 0, left[1] ? 1 : 0, lost[0], lost[1]] }
  // An elephant lost: the rest of its side retreats at once (06.043); both sides', and nobody is left.
  if (routed[0] || routed[1]) {
    const both = routed[0] && routed[1]
    const open = { ...battle, pursuit: both ? (false as const) : battle.pursuit }
    return { next: null, end: [routed[0] ? 0 : 1, routed[1] ? 0 : 1, lost[0] + (routed[0] ? chased(open, next, 0) : 0), lost[1] + (routed[1] ? chased(open, next, 1) : 0)] }
  }
  for (const s of [0, 1] as const) if (!total(next.free[s])) {
    next.disorder[s] += 1
    next.free[s] = next.set[s]
    next.set[s] = next.free[s].map(() => 0)
  }
  return { next, end: [0, 0, lost[0], lost[1]] }
}
