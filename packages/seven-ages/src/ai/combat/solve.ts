// How to fight a round when the other side thinks too. Both send their units
// in at once and unseen, each knowing its own card: there is no best way, only
// a best mix of ways, or the other side would see it coming. `solve` finds
// that mix by letting both sides regret (regret matching, 100 times over):
// what each would rather have done counts for more the next time, until
// neither has much to regret. What follows the round is judged by ./worth.ts,
// or by solving the next round as well where `depth` asks for it.

import { commitments, facing, follow, leaving, mayLeave, strength, utility, type Battle, type Commitment, type Outcome, type Pair, type Position, type Side } from './model.ts'

export type Judge = (battle: Battle, at: Position) => Outcome

export interface Solution {
  ways: Pair<Commitment[]>
  /** For each card 0-7, how often to go which way. */
  mix: Pair<Float64Array[]>
  /** What it comes to with each card, for each side, in its own utility. */
  byCard: Pair<number[]>
  /** What the round and all after it come to on average. */
  outcome: Outcome
}

const CARDS = 8
const ROUNDS = 100

/** `only`: the ways one side is known to be held to. */
export function solveRound(battle: Battle, at: Position, judge: Judge, only: Pair<Commitment[] | null> = [null, null], rounds = ROUNDS): Solution {
  const ways: Pair<Commitment[]> = [only[0] ?? commitments(battle, at, 0), only[1] ?? commitments(battle, at, 1)]
  const [n, m] = [ways[0].length, ways[1].length]
  const cards: Pair<number[]> = [battle.sides[0].cards, battle.sides[1].cards]
  const faces = ways.map((list, s) => list.map((w) => facing(battle.sides[s], w.counts)))
  const [a, d] = battle.sides
  /** How far the attacker is ahead before the cards. */
  const lead = new Int32Array(n * m)
  /** What each pair of ways ends in: won, tied, lost for the attacker. */
  const ends: Outcome[][] = [new Array(n * m), new Array(n * m), new Array(n * m)]
  const pay: Pair<Float64Array[]> = [[0, 1, 2].map(() => new Float64Array(n * m)), [0, 1, 2].map(() => new Float64Array(n * m))]
  const known = new Map<string, Outcome>()
  const later = (next: Position): Outcome => {
    const key = `${next.free[0]}|${next.free[1]}|${next.set[0]}|${next.set[1]}|${next.disorder}|${next.tactician}`
    let o = known.get(key)
    if (!o) known.set(key, (o = judge(battle, next)))
    return o
  }
  const power = new Map<string, { units: number; best: number }>()
  const powerOf = (s: Side, i: number, j: number) => {
    const f = faces[1 - s][j]
    const key = `${s}|${i}|${f.elephant}|${f.allFast}`
    let p = power.get(key)
    if (!p) power.set(key, (p = strength(battle.sides[s], ways[s][i].counts, f)))
    return p
  }
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) {
    const at0 = i * m + j
    const [x, y] = [powerOf(0, i, j), powerOf(1, j, i)]
    lead[at0] = x.units + a.bonus + at.disorder[1] * x.best - (y.units + d.bonus + (faces[0][i].siege ? 0 : d.city) + at.disorder[0] * y.best)
    for (const [r, result] of ([1, 0, -1] as const).entries()) {
      const { next, end } = follow(battle, at, [ways[0][i], ways[1][j]], result)
      let o = end
      if (next) {
        const l = later(next)
        o = [l[0], l[1], end[2] + l[2], end[3] + l[3]]
      }
      ends[r][at0] = o
      pay[0][r][at0] = utility(battle, 0, o)
      pay[1][r][at0] = utility(battle, 1, o)
    }
  }
  const size = [n, m]
  const regret = size.map((k) => new Float64Array(CARDS * k))
  const sum = size.map((k) => new Float64Array(CARDS * k))
  const now = size.map((k) => new Float64Array(CARDS * k).fill(1 / k))
  const gains = size.map((k) => new Float64Array(CARDS * k))
  const chance = new Float64Array(CARDS + 1)
  /** What every way with every card brings a side against the other's mix. */
  const read = (s: Side, theirs: Float64Array): Float64Array => {
    const out = gains[s].fill(0)
    const [k, l] = [size[s], size[1 - s]]
    const p = cards[1 - s]
    for (let j = 0; j < l; j++) {
      chance[0] = 0
      for (let y = 0; y < CARDS; y++) chance[y + 1] = chance[y] + p[y] * theirs[y * l + j]
      const all = chance[CARDS]
      if (all < 1e-9) continue
      for (let i = 0; i < k; i++) {
        const c = s === 0 ? i * m + j : j * m + i
        const ahead = s === 0 ? lead[c] : -lead[c]
        const [won, tied, lost] = s === 0 ? [pay[0][0][c], pay[0][1][c], pay[0][2][c]] : [pay[1][2][c], pay[1][1][c], pay[1][0][c]]
        for (let x = 0; x < CARDS; x++) {
          const t = ahead + x
          // The other's cards below t lose to it, t itself ties.
          const below = t <= 0 ? 0 : t >= CARDS ? all : chance[t]
          const same = t >= 0 && t < CARDS ? chance[t + 1] - chance[t] : 0
          out[x * k + i] += won * below + tied * same + lost * (all - below - same)
        }
      }
    }
    return out
  }
  for (let round = 1; round <= rounds; round++) for (const s of [0, 1] as const) {
    const k = size[s]
    const u = read(s, now[1 - s])
    for (let x = 0; x < CARDS; x++) {
      let mean = 0
      for (let i = 0; i < k; i++) mean += now[s][x * k + i] * u[x * k + i]
      let positive = 0
      for (let i = 0; i < k; i++) positive += regret[s][x * k + i] = Math.max(0, regret[s][x * k + i] + u[x * k + i] - mean)
      for (let i = 0; i < k; i++) {
        now[s][x * k + i] = positive > 0 ? regret[s][x * k + i] / positive : 1 / k
        sum[s][x * k + i] += round * now[s][x * k + i]
      }
    }
  }
  const mean = size.map((k, s) => {
    const out = new Float64Array(CARDS * k)
    for (let x = 0; x < CARDS; x++) {
      let t = 0
      for (let i = 0; i < k; i++) t += sum[s][x * k + i]
      for (let i = 0; i < k; i++) out[x * k + i] = sum[s][x * k + i] / t
    }
    return out
  })
  const byCard = ([0, 1] as const).map((s) => {
    const u = read(s, mean[1 - s])
    return Array.from({ length: CARDS }, (_, x) => {
      let t = 0
      for (let i = 0; i < size[s]; i++) t += mean[s][x * size[s] + i] * u[x * size[s] + i]
      return t
    })
  }) as Pair<number[]>
  const outcome: Outcome = [0, 0, 0, 0]
  for (let x = 0; x < CARDS; x++) for (let i = 0; i < n; i++) {
    const p = cards[0][x] * mean[0][x * n + i]
    if (p < 1e-7) continue
    for (let y = 0; y < CARDS; y++) for (let j = 0; j < m; j++) {
      const q = p * cards[1][y] * mean[1][y * m + j]
      if (q < 1e-9) continue
      const c = i * m + j
      const t = lead[c] + x - y
      const o = ends[t > 0 ? 0 : t === 0 ? 1 : 2][c]
      for (let z = 0; z < 4; z++) outcome[z] += q * o[z]
    }
  }
  return { ways, mix: ([0, 1] as const).map((s) => Array.from({ length: CARDS }, (_, x) => mean[s].slice(x * size[s], (x + 1) * size[s]))) as Pair<Float64Array[]>, byCard, outcome }
}

/** What a battle comes to from the start of a round, retreats offered first (the attacker's, then the defender's), when both sides fight on as `fight` says. */
export function withRetreats(battle: Battle, at: Position, fight: () => Outcome): Outcome {
  let o = fight()
  for (const s of [1, 0] as const) {
    if (!mayLeave(battle, at, s)) continue
    const away = leaving(battle, at, s)
    if (utility(battle, s, away) > utility(battle, s, o)) o = away
  }
  return o
}

/** The outcome by looking so many rounds ahead, and by `judge` from there on. With a depth beyond the number of units it is exact. */
export function lookAhead(battle: Battle, judge: Judge, depth: number, rounds = ROUNDS): Judge {
  const known = new Map<string, Outcome>()
  const value = (at: Position, left: number): Outcome => {
    if (left <= 0) return judge(battle, at)
    const key = `${left > 50 ? 'all' : left}|${JSON.stringify(at)}`
    let o = known.get(key)
    if (!o) known.set(key, (o = withRetreats(battle, at, () => solveRound(battle, at, (_, next) => value(next, left - 1), [null, null], rounds).outcome)))
    return o
  }
  return (_, at) => value(at, depth)
}
