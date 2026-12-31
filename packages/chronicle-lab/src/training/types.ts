// What a training round keeps on disk (store.ts), read by the page as it is.
import type { Weights } from '@game-platform/seven-ages/training'
import type { KeptThought } from './thoughts.ts'

/** `learn`: every seat plays with its own shaken-up weights, to see which numbers matter. `test`: a candidate against today's AI. */
export type RoundKind = 'learn' | 'test'

export interface Round {
  id: string
  kind: RoundKind
  title: string
  /** In plain words: what this round tries, and why. */
  note?: string
  created: string
  /** Turns each game lasts, and seats at the table. */
  turns: number
  /**
   * Stop a game after this many of its turns, though the AI plays as if it went on to the last: late turns take most
   * of the time, and the standing by then tells most of the end. A seat's glory then counts its last Harvest
   * `carry` times more, for the Harvests that were left (stats.ts `scoreOf`).
   */
  cut?: number
  carry?: number
  /** Room options its games have beside a new room's, such as Total History or a most of three empires each; `fromAge` begins them in a later age (begin.ts). */
  options?: Record<string, boolean | number>
  players: number
  /** Games it wants, and the seed the first one is played with. */
  games: number
  seed: number
  /** The commit of the AI that played it. */
  code?: string
  /** Today's weights as the round began: what the changes are counted from. */
  base: Weights
  /** What each number is, in plain words, as the AI had it then (the page never loads the AI). */
  info?: Record<string, { label: string; group: string; means: string }>
  /** learn: the weights shaken up, each by half to double (`spread` 2). */
  shaken?: (keyof Weights & string)[]
  spread?: number
  /** learn: the two values of a number tried at others than half and double, such as a new rule off and on. */
  levels?: Partial<Record<string, [low: number, high: number]>>
  /** test: what the candidate changes. */
  candidate?: Partial<Weights>
  /** Who sits where, and the seats the AI didn't play, for a game someone else sat in (seat.ts). */
  names?: string[]
  outside?: number[]
  /** Set once decided. */
  verdict?: { kept: boolean; text: string; at: string }
}

/** One empire at the start of a turn, and what it was paid at this Harvest and each one after. */
export interface TurnRow {
  turn: number
  empire: string
  seat: number
  /** Glory it would take at a Harvest now, smoothed as the AI does. */
  rate: number
  /** How much of each thing the AI weighs it has. */
  has: Record<string, number>
  later: number[]
}

export interface EmpireRow {
  name: string
  /** Its card, the age it started in, and what each of its Harvests paid (games before 27 Dec 2026, 20:00 lack them). */
  card?: number
  age?: number
  paid?: number[]
  seat: number
  started: number
  harvests: number
  glory: number
  alive: boolean
}

export interface GameResult {
  n: number
  seed: number
  seats: Partial<Weights>[]
  glory: number[]
  /** Glory by seat at the start of each turn, and at the end. */
  curve: number[][]
  empires: EmpireRow[]
  turns: number
  moves: number
  /** By seat: battles its empires began, those they won, those won against the player with the most glory as the turn began, and the land areas they held at the end. */
  battles?: { begun: number[]; won: number[]; leader?: number[]; lands: number[] }
  finished: boolean
  seconds: number
  at: string
  /** Every move with the numbers drawn for it (the state's actionHistory), gzip and base64: the game can be watched whatever becomes of the AI. */
  log?: string
  rulesVersion?: number
  /** Moves of the AI that the rules refused, and why: bugs of the AI. The plain test bot moved instead. */
  refused?: string[]
  /** Why a seat that isn't the AI's made its moves, by their place in the log (seat.ts). */
  reasons?: Record<number, string>
  looks?: TurnRow[]
  /** What the AI weighed at its moves, by their place in the log: saved in a file of its own (thoughts.ts), not in the game's line. */
  thoughts?: Record<number, KeptThought>
}
