// What the AI weighed at each move, kept beside a round's games (Lior, 29 Dec
// 2026: "Can you persist the ai decisions, so that you don’t need to
// recalculate when watching in the lab?"): `thoughts/<game>.json.gz`, by the
// move's place in the log. A game played since then has it from the AI that
// played it, noted as it chose, so it holds whatever becomes of the AI. For an
// older game, or one played by hand, the page works a move out the first time
// it is looked at and hands it in here.
//
// An answer worked out later by an AI that would have moved otherwise is only as
// good as that AI: it goes with the AI's code, and is asked anew once that has
// changed.
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { gunzipSync, gzipSync } from 'node:zlib'
import type { Thought } from '@game-platform/seven-ages/why'
import { roundDir, trainingDir } from './store.ts'

/** Without the move: the log has it. */
export type KeptThought = Omit<Thought, 'action'>
type Stored = KeptThought & { by?: string }
/** `at`: when the game ended. One played anew under the same number has thoughts of its own. */
interface File { at: string; thoughts: Record<number, Stored> }

const fileOf = (round: string, n: number, dir: string) => {
  if (!Number.isInteger(n) || n < 0) throw new Error('There is no such game.')
  return join(roundDir(round, dir), 'thoughts', `${n}.json.gz`)
}

/** What is kept of the game that ended at `at`, or of one played since. */
function read(path: string, at: string): File {
  try {
    const file = JSON.parse(gunzipSync(readFileSync(path)).toString()) as File
    if (file.at >= at) return file
  } catch {
    // None yet, or cut off as its program stopped: they can be worked out again.
  }
  return { at, thoughts: {} }
}

function write(path: string, file: File): void {
  mkdirSync(join(path, '..'), { recursive: true })
  // Whole or not at all; three decimals of a glory are plenty.
  writeFileSync(`${path}.${process.pid}`, gzipSync(JSON.stringify(file, (_, x: unknown) => (typeof x === 'number' ? Math.round(x * 1000) / 1000 : x))))
  renameSync(`${path}.${process.pid}`, path)
}

/** The code of the AI here, in a word. */
export function aiVersion(): string {
  const root = resolve(import.meta.dirname, '../../../seven-ages/src/ai')
  const hash = createHash('sha256')
  for (const f of (readdirSync(root, { recursive: true }) as string[]).filter((x) => x.endsWith('.ts')).sort()) hash.update(f).update(readFileSync(join(root, f)))
  return hash.digest('hex').slice(0, 12)
}

/** A game's, from the AI that played it. */
export function saveThoughts(round: string, n: number, at: string, thoughts: Record<number, KeptThought>, dir = trainingDir()): void {
  write(fileOf(round, n, dir), { at, thoughts })
}

/** Those that still hold. */
export function readThoughts(round: string, n: number, at: string, dir = trainingDir()): Record<number, KeptThought> {
  const path = fileOf(round, n, dir)
  if (!existsSync(path)) return {}
  const file = read(path, at)
  if (file.at !== at) return {}
  const here = aiVersion()
  return Object.fromEntries(Object.entries(file.thoughts).filter(([, x]) => !x.by || x.by === here).map(([i, { by: _, ...x }]) => [i, x]))
}

/** Worked out afterwards, by the page or by `reasons` (reasons.ts). What the AI that played noted itself stays. */
export function keepThoughts(round: string, n: number, at: string, found: Record<number, KeptThought>, dir = trainingDir()): void {
  if (typeof at !== 'string' || !existsSync(join(roundDir(round, dir), 'round.json'))) throw new Error('There is no such game.')
  const path = fileOf(round, n, dir)
  const file = read(path, at)
  // From a page opened before the game was played anew.
  if (file.at > at) return
  const here = aiVersion()
  for (const [i, thought] of Object.entries(found)) {
    if (!/^\d+$/.test(i) || typeof thought?.same !== 'boolean' || !Array.isArray(thought.choices) || !Array.isArray(thought.said)) throw new Error('That is no thought of a move.')
    const { same, choices, said } = thought
    if (!file.thoughts[Number(i)] || file.thoughts[Number(i)].by) file.thoughts[Number(i)] = { same, choices, said, ...(same ? {} : { by: here }) }
  }
  write(path, file)
}
