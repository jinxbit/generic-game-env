// The run store: one folder per run under the runs folder, plain files only,
// so a run reads in any editor without the lab. Runs are never deleted by
// the lab. `index.jsonl` holds one line per run (rebuilt from the folders
// after every command), the history Lior can scan and filter.
//
//   <runs>/<date>-<time>-<label>/
//     run.json            what was asked (game, slice, writer, model, parent)
//     summary.md/.json    metrics per step and totals, checks failed
//     0-game/game.json    the game export the run read (a copy)
//     1-story/            events.jsonl, events.md
//     2-annals/turn-NN/   system.md, brief.md, reply.md, result.md, parsed.json, checks.json, metrics.json, step.json
//     annals.md, ledger.md   the annals and ledger the run wrote, whole
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { execSync } from 'node:child_process'
import { REPO_ROOT } from './env.ts'

export interface RunConfig {
  id: string
  label: string
  createdAt: string
  /** The export file the run was started from. */
  gameFile: string
  gameHash: string
  slices: string[]
  /** `reuse`: a run whose replies are reused where a step's prompt is unchanged (a rerun); the writer writes the rest. */
  writer: { name: 'api' | 'manual' | 'replay'; from?: string; reuse?: string }
  model: string
  /** The recipe the annals run (recipe.ts); the game's when left out. */
  recipe?: string
  /** Stop after this many annals steps (turns); all by default. */
  maxSteps?: number
  parent?: { id: string }
  /** The repo commit the run's code came from (a dirty tree is marked). */
  commit: string
}

export function writeText(file: string, text: string): void {
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, text)
}

export function writeJson(file: string, value: unknown): void {
  writeText(file, JSON.stringify(value, null, 2) + '\n')
}

export function readText(file: string): string | null {
  return existsSync(file) ? readFileSync(file, 'utf8') : null
}

export function readJson<T>(file: string): T | null {
  const t = readText(file)
  return t === null ? null : (JSON.parse(t) as T)
}

export function commit(): string {
  try {
    const sha = execSync('git rev-parse --short HEAD', { cwd: REPO_ROOT, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim()
    const dirty = execSync('git status --porcelain', { cwd: REPO_ROOT, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim() !== ''
    return dirty ? `${sha}+changes` : sha
  } catch {
    return 'unknown'
  }
}

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'run'

/** A new, empty run folder; its id is its folder name. */
export function newRunId(runs: string, label: string, now = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0')
  const base = `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}-${p(now.getHours())}${p(now.getMinutes())}-${slug(label)}`
  let id = base
  for (let i = 2; existsSync(join(runs, id)); i++) id = `${base}-${i}`
  mkdirSync(join(runs, id), { recursive: true })
  return id
}

export function runConfig(runs: string, id: string): RunConfig {
  const c = readJson<RunConfig>(join(runs, id, 'run.json'))
  if (!c) throw new Error(`No run "${id}" in ${runs}.`)
  return c
}

/** Finds a run by its id or a unique part of it ("kush" for 2026-12-10-0915-kush-annals). */
export function findRun(runs: string, name: string): string {
  if (existsSync(join(runs, name, 'run.json'))) return name
  const all = listRuns(runs)
  const ends = all.filter((id) => id.endsWith(name))
  if (ends.length === 1) return ends[0]
  const hits = all.filter((id) => id.includes(name))
  if (hits.length === 1) return hits[0]
  throw new Error(hits.length ? `"${name}" matches several runs: ${hits.join(', ')}` : `No run matches "${name}" in ${runs}.`)
}

export function listRuns(runs: string): string[] {
  if (!existsSync(runs)) return []
  return readdirSync(runs, { withFileTypes: true }).filter((d) => d.isDirectory() && existsSync(join(runs, d.name, 'run.json'))).map((d) => d.name).sort()
}

/**
 * A fork: a copy of the run under a new id, with the parent recorded. Edit
 * any file in it (a reply, a brief override) and resume it: steps whose
 * brief and reply are unchanged are kept, the first changed step and every
 * step after it run again.
 */
export function forkRun(runs: string, id: string, label: string): string {
  const parent = runConfig(runs, id)
  const child = newRunId(runs, label)
  cpSync(join(runs, id), join(runs, child), { recursive: true, preserveTimestamps: true })
  for (const f of ['summary.md', 'summary.json']) rmSync(join(runs, child, f), { force: true })
  writeJson(join(runs, child, 'run.json'), { ...parent, id: child, label, createdAt: new Date().toISOString(), parent: { id } } satisfies RunConfig)
  return child
}

export interface IndexLine {
  id: string
  label: string
  createdAt: string
  status: string
  slices: string[]
  writer: string
  model: string
  commit: string
  guide: string | null
  parent: string | null
  steps: number
  entries: number
  usd: number | null
  seconds: number | null
  errors: number
  problems: number
  gameWords: number
  starred?: boolean
  note?: string
}

/** RUNS.md, which explains the runs folder; copied into it as README.md. */
const RUNS_README = join(import.meta.dirname, '..', 'RUNS.md')

/** Rewrites index.jsonl from the run folders, and the folder's README.md from RUNS.md when they differ. */
export function rebuildIndex(runs: string): IndexLine[] {
  const readme = readText(RUNS_README)
  if (readme !== null && readText(join(runs, 'README.md')) !== readme) writeText(join(runs, 'README.md'), readme)
  const lines: IndexLine[] = []
  for (const id of listRuns(runs)) {
    const c = runConfig(runs, id)
    const s = readJson<{ status: string; guide: string | null; totals: { steps: number; entries: number; usd: number | null; seconds: number | null; errors: number; problems: number; gameWords: number } }>(join(runs, id, 'summary.json'))
    const marks = readJson<{ starred?: boolean; note?: string }>(join(runs, id, 'marks.json')) ?? {}
    lines.push({ id, label: c.label, createdAt: c.createdAt, status: s?.status ?? 'not run', slices: c.slices, writer: c.writer.name, model: c.model, commit: c.commit, guide: s?.guide ?? null, parent: c.parent?.id ?? null, ...(s?.totals ?? { steps: 0, entries: 0, usd: null, seconds: null, errors: 0, problems: 0, gameWords: 0 }), ...marks })
  }
  writeText(join(runs, 'index.jsonl'), lines.map((l) => JSON.stringify(l)).join('\n') + (lines.length ? '\n' : ''))
  return lines
}
