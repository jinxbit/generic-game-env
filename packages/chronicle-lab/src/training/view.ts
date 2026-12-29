// The Computer player page's data: every round with its result as far as its
// games go. It reads the training folder only, never the AI, so the page shows
// rounds played by any version of it, while they are being played.
import { existsSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { candidateSeats, dealOf } from './rounds.ts'
import { effects, estimate, testResult, type Effect, type Estimate, type TestResult } from './stats.ts'
import { listRounds, readGames, readRound, roundDir, trainingDir } from './store.ts'
import type { GameResult, Round } from './types.ts'

export interface RoundLine {
  round: Round
  played: number
  /** When its last game ended, and how many ended in the hour before that. */
  last: string | null
  perHour: number
  test?: TestResult
  /** test: the margin after each number of deals, as it settled. */
  settling?: (Estimate & { games: number })[]
  effects?: Effect[]
}

export interface GameLine {
  n: number
  glory: number[]
  curve: number[][]
  /** Seats played by the candidate. */
  candidate: number[]
  empires: GameResult['empires']
  seconds: number
  at: string
  changes: GameResult['seats']
  /** Whether its moves were kept, to watch it. */
  watchable: boolean
}

/** Seats of a game played by the changed AI; none where somebody else sat at the table. */
const changedSeats = (round: Round, n: number) => (round.kind === 'test' && !round.outside ? candidateSeats(n, round.players) : [])

const settled = (round: Round, games: GameResult[]): RoundLine['settling'] => {
  const deals = new Map<number, GameResult[]>()
  for (const g of games) deals.set(dealOf(g.n, round.players), [...(deals.get(dealOf(g.n, round.players)) ?? []), g])
  const margins = [...deals.values()].map((list) => testResult(round, list).margin.value)
  let played = 0
  return [...deals.values()].map((list, i) => {
    played += list.length
    return { ...estimate(margins.slice(0, i + 1)), games: played }
  })
}

const seen = new Map<string, { stamp: string; line: RoundLine }>()

function lineOf(round: Round, dir: string): RoundLine {
  const folder = roundDir(round.id, dir)
  const stamp = readdirSync(folder).filter((f) => f !== 'thoughts').map((f) => `${f}:${statSync(join(folder, f)).size}:${statSync(join(folder, f)).mtimeMs}`).join()
  const known = seen.get(folder)
  if (known?.stamp === stamp) return known.line
  const games = readGames(round.id, dir)
  const ends = games.map((g) => Date.parse(g.at)).sort((a, b) => a - b)
  const last = ends.at(-1)
  const recent = last === undefined ? [] : ends.filter((t) => t > last - 3_600_000)
  const span = last === undefined ? 0 : (last - recent[0]) / 3_600_000
  const line: RoundLine = {
    round,
    played: games.length,
    last: last === undefined ? null : new Date(last).toISOString(),
    perHour: span > 0.02 ? Math.round((recent.length - 1) / span) : 0,
    ...(games.length && round.kind === 'test' && !round.outside ? { test: testResult(round, games), settling: settled(round, games) } : {}),
    ...(games.length && round.kind === 'learn' ? { effects: effects(round, games) } : {}),
  }
  seen.set(folder, { stamp, line })
  return line
}

/** Every round, the newest first. */
export function trainingView(dir = trainingDir()): { rounds: RoundLine[]; now: string } {
  return { rounds: listRounds(dir).map((r) => lineOf(r, dir)).reverse(), now: new Date().toISOString() }
}

/** What the board needs to play a game back (ui/watch.tsx). */
export interface WatchData {
  n: number
  seed: number
  players: number
  turns: number
  rulesVersion?: number
  candidate: number[]
  /** Who sits where, the seats that weren't the AI's, and why those made their moves (seat.ts). */
  names?: string[]
  options?: Round['options']
  outside?: number[]
  reasons?: GameResult['reasons']
  /** Whether it is over; while it isn't, the board asks for its new moves. */
  finished: boolean
  /** When it ended: what the AI weighed is saved under it (thoughts.ts). */
  at: string
  /** The numbers each seat played with. */
  numbers: GameResult['seats']
  log: string
}

export function trainingGame(id: string, n: number, dir = trainingDir()): WatchData {
  const round = readRound(id, dir)
  const game = readGames(id, dir).find((g) => g.n === n)
  if (!game) throw new Error('There is no such game.')
  if (!game.log) throw new Error('This game was played before the moves were kept, so it can’t be watched.')
  return { n, seed: game.seed, players: round.players, turns: round.turns, rulesVersion: game.rulesVersion, candidate: changedSeats(round, n), names: round.names, options: round.options, outside: round.outside, reasons: game.reasons, finished: game.finished, at: game.at, numbers: game.seats.map((s) => ({ ...round.base, ...s })), log: game.log }
}

/** The games of a round, the newest first. */
export function trainingGames(id: string, dir = trainingDir()): GameLine[] {
  if (!existsSync(join(roundDir(id, dir), 'round.json'))) return []
  const round = readRound(id, dir)
  return readGames(id, dir)
    .sort((a, b) => b.at.localeCompare(a.at))
    .map((g) => ({ n: g.n, glory: g.glory, curve: g.curve, candidate: changedSeats(round, g.n), empires: g.empires, seconds: g.seconds, at: g.at, changes: g.seats, watchable: Boolean(g.log) }))
}
