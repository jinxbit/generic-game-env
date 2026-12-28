// Which game is played with what: the design of a round, all of it a function
// of the round and the game's number, so any machine can play any game of it.
import type { Weights } from '@game-platform/seven-ages/training'
import type { Job } from './play.ts'
import type { EmpireRow, Round } from './types.ts'

/** A small generator of numbers from 0 to 1, for the design only (mulberry32). */
export function numbers(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/**
 * Seats of a test game that the candidate takes, over the same deal: at a table of three each seat alone, then each
 * pair; at a bigger one about half the seats, moved round the table, then the others.
 */
export function candidateSeats(n: number, players: number): number[] {
  const k = n % (2 * players)
  const seats = Array.from({ length: players }, (_, i) => i)
  const mine = Array.from({ length: Math.floor(players / 2) }, (_, i) => ((k % players) + 2 * i) % players)
  return seats.filter((i) => mine.includes(i) === k < players)
}

/** Games of a test that share a deal: compared with each other, they take most of its luck out. */
export const dealOf = (n: number, players: number) => Math.floor(n / (2 * players))

/** The lower and the higher value a learning round tries a number at: half and double, unless it names two. */
export function triedAt(round: Pick<Round, 'base' | 'spread' | 'levels'>, k: keyof Weights): [low: number, high: number] {
  const spread = round.spread ?? 2
  return round.levels?.[k] ?? [round.base[k]! / spread, round.base[k]! * spread]
}

export function jobOf(round: Round, n: number): Job {
  if (round.kind === 'test') {
    const mine = candidateSeats(n, round.players)
    return { n, seed: round.seed + dealOf(n, round.players), turns: round.turns, cut: round.cut, options: round.options, seats: Array.from({ length: round.players }, (_, i) => (mine.includes(i) ? { ...round.candidate } : {})) }
  }
  const roll = numbers(round.seed + n * 7919)
  const seats = Array.from({ length: round.players }, () =>
    Object.fromEntries((round.shaken ?? []).map((k) => [k, triedAt(round, k)[roll() < 0.5 ? 1 : 0]])) as Partial<Weights>)
  return { n, seed: round.seed + n, turns: round.turns, cut: round.cut, options: round.options, seats, positions: true }
}

/**
 * What an empire has earned in all, from the start of the turn it began in to the end of a game of `turns` turns: it
 * is paid once a turn from its first one on, and keeps its last score once it is gone. Undefined for a game kept
 * before each Harvest was.
 */
export function empireCurve(e: Pick<EmpireRow, 'started' | 'paid'>, turns: number): number[] | undefined {
  if (!e.paid) return undefined
  const curve = [0]
  for (let i = 0; i <= turns - e.started; i++) curve.push(curve[i] + (e.paid[i] ?? 0))
  return curve
}
