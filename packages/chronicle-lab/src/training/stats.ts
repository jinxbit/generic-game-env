// What the games of a round say, and how surely. Everything here is plain
// arithmetic over the saved games; the page and the command line show the same.
import type { Weights } from '@game-platform/seven-ages/training'
import { candidateSeats, dealOf, triedAt } from './rounds.ts'
import type { GameResult, Round, TurnRow } from './types.ts'

/** What a seat made of a game: its glory, and in a game cut short what its last Harvests promise for the ones left. */
export function scoreOf(round: Pick<Round, 'cut' | 'carry'>, g: GameResult, seat: number): number {
  const before = g.curve.at(-2)
  return g.glory[seat] + (round.cut && before ? (round.carry ?? 0) * (g.glory[seat] - before[seat]) : 0)
}

const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0)

export interface Estimate {
  value: number
  /** Half the width of the 95% interval; null with too little to tell. */
  give: number | null
  n: number
}

/** 97.5% point of Student's t, close enough for any number of degrees of freedom. */
export function tail(df: number): number {
  if (df < 1) return Infinity
  const exact = [12.71, 4.3, 3.18, 2.78, 2.57, 2.45, 2.36, 2.31, 2.26, 2.23]
  return exact[df - 1] ?? 1.96 + 2.4 / df + 3 / df ** 2
}

export function estimate(xs: number[]): Estimate {
  const m = mean(xs)
  if (xs.length < 3) return { value: m, give: null, n: xs.length }
  const variance = xs.reduce((n, x) => n + (x - m) ** 2, 0) / (xs.length - 1)
  return { value: m, give: tail(xs.length - 1) * Math.sqrt(variance / xs.length), n: xs.length }
}

/** The standard normal's distribution function (Abramowitz and Stegun 26.2.17). */
export function below(z: number): number {
  const t = 1 / (1 + 0.2316419 * Math.abs(z))
  const p = (Math.exp((-z * z) / 2) / Math.sqrt(2 * Math.PI)) * t * (0.31938153 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))))
  return z > 0 ? 1 - p : p
}

export interface TestResult {
  games: number
  deals: number
  /** Glory a seat earns with the candidate more than with today's AI. */
  margin: Estimate
  candidateGlory: number
  todayGlory: number
  /** How likely the candidate is really the better one, by these games. */
  sure: number | null
  /** Glory an empire earns at each Harvest, the candidate's and today's. */
  perHarvest: { candidate: number; today: number; margin: Estimate }
  /** Games a candidate seat had the most glory in, against what luck alone would give. */
  wins: number
  fairWins: number
}

const fold = (games: GameResult[], players: number, of: (g: GameResult) => number | null): number[] => {
  const deals = new Map<number, number[]>()
  for (const g of games) {
    const v = of(g)
    if (v !== null) deals.set(dealOf(g.n, players), [...(deals.get(dealOf(g.n, players)) ?? []), v])
  }
  // A deal only partly played hasn't had the candidate in every seat, and would count for as much as a whole one.
  const whole = [...deals.values()].filter((d) => d.length === 2 * players)
  return (whole.length > 2 ? whole : [...deals.values()]).map(mean)
}

export function testResult(round: Round, games: GameResult[]): TestResult {
  const mine = (g: GameResult) => candidateSeats(g.n, round.players)
  const split = (g: GameResult, of: (seat: number) => number) => {
    const c = mine(g)
    const all = g.glory.map((_, i) => i)
    return { candidate: mean(c.map(of)), today: mean(all.filter((i) => !c.includes(i)).map(of)) }
  }
  const rate = (g: GameResult) => split(g, (seat) => {
    const own = g.empires.filter((e) => e.seat === seat)
    return own.reduce((n, e) => n + e.glory, 0) / Math.max(1, own.reduce((n, e) => n + e.harvests, 0))
  })
  const scores = (g: GameResult) => g.glory.map((_, i) => scoreOf(round, g, i))
  const glory = (g: GameResult) => split(g, (seat) => scoreOf(round, g, seat))
  // Deals are what is independent, not games: six games share each deal.
  const margin = estimate(fold(games, round.players, (g) => glory(g).candidate - glory(g).today))
  return {
    games: games.length,
    deals: margin.n,
    margin,
    candidateGlory: mean(games.map((g) => glory(g).candidate)),
    todayGlory: mean(games.map((g) => glory(g).today)),
    sure: margin.give === null || margin.give === 0 ? null : below(margin.value / (margin.give / tail(margin.n - 1))),
    perHarvest: { candidate: mean(games.map((g) => rate(g).candidate)), today: mean(games.map((g) => rate(g).today)), margin: estimate(fold(games, round.players, (g) => rate(g).candidate - rate(g).today)) },
    wins: games.filter((g) => mine(g).includes(scores(g).indexOf(Math.max(...scores(g))))).length,
    fairWins: games.reduce((n, g) => n + mine(g).length / round.players, 0),
  }
}

/** Solves a small set of linear equations (Gauss-Jordan); returns the inverse too. */
export function invert(a: number[][]): number[][] {
  const n = a.length
  const m = a.map((row, i) => [...row, ...row.map((_, j) => (i === j ? 1 : 0))])
  for (let c = 0; c < n; c++) {
    let p = c
    for (let r = c + 1; r < n; r++) if (Math.abs(m[r][c]) > Math.abs(m[p][c])) p = r
    if (Math.abs(m[p][c]) < 1e-12) throw new Error('These numbers cannot be told apart yet.')
    ;[m[c], m[p]] = [m[p], m[c]]
    const d = m[c][c]
    m[c] = m[c].map((x) => x / d)
    for (let r = 0; r < n; r++) if (r !== c) {
      const f = m[r][c]
      if (f) m[r] = m[r].map((x, j) => x - f * m[c][j])
    }
  }
  return m.map((row) => row.slice(n))
}

export interface Effect extends Estimate {
  weight: string
}

/** What doubling each weight rather than halving it did to a seat's glory, against the others at its table, all weights weighed together. */
export function effects(round: Round, games: GameResult[], of: (g: GameResult, seat: number) => number = (g, seat) => scoreOf(round, g, seat)): Effect[] {
  const shaken = round.shaken ?? []
  // A number of 0 stays the same however it is shaken, and nothing can be learned of it.
  const names = shaken.filter((k) => triedAt(round, k)[0] < triedAt(round, k)[1])
  const rows: { x: number[]; y: number; game: number }[] = []
  for (const g of games) {
    const xs = g.seats.map((s) => names.map((k) => (s[k] === triedAt(round, k)[1] ? 0.5 : -0.5)))
    const at = names.map((_, j) => mean(xs.map((x) => x[j])))
    const scores = g.glory.map((_, i) => of(g, i))
    const y = mean(scores)
    scores.forEach((v, i) => rows.push({ x: xs[i].map((v2, j) => v2 - at[j]), y: v - y, game: g.n }))
  }
  const tooFew = () => names.map((weight) => ({ weight, value: 0, give: null, n: games.length }))
  if (games.length * (round.players - 1) < names.length + 5) return tooFew()
  const xx = names.map((_, i) => names.map((_, j) => rows.reduce((n, r) => n + r.x[i] * r.x[j], 0)))
  let inverse: number[][]
  try {
    inverse = invert(xx)
  } catch {
    // Two numbers that went the same way in every seat so far: more games tell them apart, and the page shows its other rounds meanwhile.
    return tooFew()
  }
  const xy = names.map((_, i) => rows.reduce((n, r) => n + r.x[i] * r.y, 0))
  const b = inverse.map((row) => row.reduce((n, v, j) => n + v * xy[j], 0))
  // Two seats' worth of freedom in a game of three: their glory is counted from the table's mean.
  const df = games.length * (round.players - 1) - names.length
  const rest = rows.reduce((n, r) => n + (r.y - r.x.reduce((m, v, j) => m + v * b[j], 0)) ** 2, 0) / df
  return names.map((weight, i) => ({ weight, value: b[i], give: tail(df) * Math.sqrt(rest * inverse[i][i]), n: games.length }))
}

/**
 * The candidate a learning round proposes: each number moved the way its games
 * point, all the way to what was tried where that stands clear of luck, part
 * of the way where it only leans. Moving many by a little is worth more than
 * waiting for each to be proven alone; a test round judges them together.
 */
export function proposal(round: Round, found: Effect[], least = 0.5): Partial<Weights> {
  const spread = round.spread ?? 2
  const out: Partial<Weights> = {}
  for (const e of found) {
    if (!e.give) continue
    const z = (1.96 * e.value) / e.give
    if (Math.abs(z) < least) continue
    const k = e.weight as keyof Weights
    // Of two named values, the better one: there is nothing between a rule off and on.
    if (round.levels?.[k]) {
      out[k] = triedAt(round, k)[z > 0 ? 1 : 0]
      continue
    }
    out[k] = Number((round.base[k] * spread ** Math.max(-1, Math.min(1, z / 2))).toPrecision(2))
  }
  return out
}

export interface Lesson {
  weight: keyof Weights & string
  /** Glory it was followed by, each. */
  value: number
  give: number | null
}

/**
 * What followed from what empires had: the glory each earned over its next
 * `ahead` Harvests, against its standing at the start of the turn, all at
 * once. It says what goes with glory, not what brings it, so it only proposes;
 * test games decide. Empires of a game aren't independent: the spread is taken
 * between games.
 */
export function lessons(games: GameResult[], ahead: number, names: string[]): Lesson[] {
  const columns = ['horizon', ...names]
  const byGame: { xx: number[][]; xy: number[] }[] = []
  for (const g of games) {
    const rows = (g.looks ?? []).filter((r: TurnRow) => r.turn + ahead - 1 <= g.turns)
    const xs = rows.map((r) => [r.rate, ...names.map((k) => r.has[k] ?? 0), 1])
    const ys = rows.map((r) => r.later.slice(0, ahead).reduce((a, b) => a + b, 0))
    const size = columns.length + 1
    const xx = Array.from({ length: size }, (_, i) => Array.from({ length: size }, (_, j) => xs.reduce((n, x) => n + x[i] * x[j], 0)))
    byGame.push({ xx, xy: Array.from({ length: size }, (_, i) => xs.reduce((n, x, r) => n + x[i] * ys[r], 0)) })
  }
  const solve = (parts: typeof byGame) => {
    const size = columns.length + 1
    const xx = Array.from({ length: size }, (_, i) => Array.from({ length: size }, (_, j) => parts.reduce((n, p) => n + p.xx[i][j], 0) + (i === j ? 1e-6 : 0)))
    const xy = Array.from({ length: size }, (_, i) => parts.reduce((n, p) => n + p.xy[i], 0))
    return invert(xx).map((row) => row.reduce((n, v, j) => n + v * xy[j], 0))
  }
  if (!byGame.length) return []
  const all = solve(byGame)
  // Leaving out a tenth of the games at a time (jackknife).
  const folds = Math.min(10, byGame.length)
  const left = folds < 3 ? [] : Array.from({ length: folds }, (_, f) => solve(byGame.filter((_, i) => i % folds !== f)))
  return columns.map((weight, i) => {
    const m = mean(left.map((b) => b[i]))
    const se = Math.sqrt(((folds - 1) / folds) * left.reduce((n, b) => n + (b[i] - m) ** 2, 0))
    return { weight: weight as keyof Weights & string, value: all[i], give: left.length ? tail(folds - 1) * se : null }
  })
}
