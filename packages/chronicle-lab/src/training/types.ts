// What a training round keeps on disk (store.ts), read by the page as it is.
import type { Weights } from '@game-platform/seven-ages/training'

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
  /** test: what the candidate changes. */
  candidate?: Partial<Weights>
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
  finished: boolean
  seconds: number
  at: string
  looks?: TurnRow[]
}
