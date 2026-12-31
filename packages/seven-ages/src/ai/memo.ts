// What the computer player has worked out for a position in this very decision, to be told again when the same position comes up: two plans of one
// action often end alike, a plan is weighed against others more than once, and an empire is tried out in the same place for each of its player's others.
// On turn 36 of a full game (29 Dec 2026) a third of the forecasts were for a position, down to the last unit, that had had one.
//
// The same position means all of it, compared whole and not by a chosen part: an answer by the parts that seemed to matter was wrong seven times in 127.

import { APPEND_ONLY, type Ctx } from '../engine/context.ts'
import type { GameData } from '../types.ts'
import { WEIGHTS } from './weights.ts'

/** The game that the logs of all others are told from, as they are long and every position of a decision only adds to them. */
let base: GameData | null = null
let answers = new Map<string, unknown>()
/** Answers kept at most. The same position may come up again a thousand questions later. */
const MOST = 6000
/**
 * Log entries beyond the first game's before the answers start afresh. A program that plays whole games keeps the logs it began with otherwise: on turn 65 every
 * position was written out with 4.8 million letters of history, thirty times the position itself, and one march took two hours (31 Dec 2026).
 */
const LONGEST = 400

/** What a log has more than the first game's, or null if it doesn't begin like it. Entries are never changed, only copied by reference (engine/context.ts `cloneGame`). */
function more(log: unknown, first: unknown): unknown {
  if (!Array.isArray(log) || !Array.isArray(first)) return log === first ? [] : null
  if (log.length < first.length) return null
  for (let i = first.length - 1; i >= 0; i--) if (log[i] !== first[i]) return null
  return log.slice(first.length)
}

function logsOf(g: GameData): unknown[] | null {
  const first = base
  if (!first || first.map !== g.map) return null
  const out: unknown[] = []
  for (const k of APPEND_ONLY) {
    const x = more(g[k], first[k])
    if (x === null) return null
    out.push(x)
  }
  return out.reduce<number>((n, x) => n + (x as unknown[]).length, 0) > LONGEST ? null : out
}

/** A text of 100 KB, as a position is, in two numbers of 32 bits and its length (MurmurHash3's mixing): too many for two positions of a decision to share them by chance, and thousands can be kept. */
function printOf(text: string): string {
  let [a, b] = [0x9e3779b9, 0x243f6a88]
  for (let i = 0; i < text.length; i++) {
    const x = text.charCodeAt(i)
    a = Math.imul(a ^ x, 0x85ebca6b)
    a ^= a >>> 13
    b = Math.imul(b ^ x, 0xcc9e2d51)
    b ^= b >>> 15
  }
  return `${a}|${b}|${text.length}`
}

/** The answer `work` gives for a position, `asked` naming the question and all it is asked with. The answer may be told again, so nobody may change it. */
export function onceFor<T>({ g, opts, seats, names, hidden }: Omit<Ctx, 'rng'>, asked: unknown[], work: () => T): T {
  let logs = logsOf(g)
  if (!logs) {
    // Another decision, or another game. Its logs are kept as they are now.
    base = { ...g }
    answers = new Map()
    logs = logsOf(g)
  }
  const rest: Record<string, unknown> = { ...g, map: undefined }
  for (const k of APPEND_ONLY) rest[k] = undefined
  const key = printOf(JSON.stringify([asked, WEIGHTS, opts, seats, names, hidden, logs, rest]))
  if (answers.has(key)) return answers.get(key) as T
  const answer = work()
  if (answers.size >= MOST) for (const old of answers.keys()) {
    answers.delete(old)
    break
  }
  answers.set(key, answer)
  return answer
}
