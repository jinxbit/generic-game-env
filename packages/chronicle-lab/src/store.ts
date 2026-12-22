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
//     3-sources/turn-NN/<subject>/   a sources pass (stage 3), when the run has them
//     4-formats/<kind>/<what>/       a format (stage 4): a story, a podcast episode, an article
//     4-formats/storyline/<thread>/  a storyline's story (a storylines run: threads.json, threads.md, storylines.md)
//     annals.md, ledger.md   the annals and ledger the run wrote, whole (sources.md, formats.md)
import { runSpent } from './budget.ts'
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { execSync } from 'node:child_process'
import { REPO_ROOT } from './env.ts'
import type { FormatAsk } from './formats.ts'
import type { WriterName } from './writers.ts'
import { stepChosen, type ApiSettings } from './commands.ts'
import { optionVector, runInput, type RunInput } from './options.ts'
import { GAME_RECIPE, loadRecipe, type Recipe } from './recipe.ts'
import { checkStepOptions, declaredOptions } from './transforms.ts'

export interface RunConfig {
  id: string
  label: string
  createdAt: string
  /** The export file the run was started from. */
  gameFile: string
  gameHash: string
  slices: string[]
  /** `reuse`: a run whose replies are reused where a step's prompt is unchanged (a rerun); the writer writes the rest. */
  writer: { name: WriterName; from?: string; reuse?: string }
  model: string
  /** The API settings chosen for this run (commands.ts): its model (then also \`model\`) and each llm step's effort and reply budget. */
  api?: ApiSettings
  /**
   * The run's own switches for its code steps' transforms (transforms.ts,
   * each transform's declared `options`): `<transform>.<option>` on or off,
   * e.g. `frameBrief.noHindsight`. They win over a recipe step's `options`,
   * so one recipe can be compared with an option on and off.
   */
  stepOptions?: Record<string, boolean>
  /** The recipe the annals run (recipe.ts); the game's when left out. */
  recipe?: string
  /** The relations recipe (after each turn's annals, before its sources): the story between peoples laid over the annals; none when left out. */
  relations?: string
  /** The sources recipe (stage 3, after each turn's annals); no sources when left out. */
  sources?: string
  /** The formats (stage 4) made after all the annals: each a formats recipe and what it is about (the engine picks when left out). */
  formats?: FormatAsk[]
  /** Stop after this many annals steps (turns); all by default. */
  maxSteps?: number
  /** The most the run may spend on Claude, in USD (budget.ts); none when left out. `budgetFrom`: the lab's default when the run was made, or the run's own (also an own none). */
  budget?: number
  budgetFrom?: 'default' | 'run'
  parent?: { id: string }
  /** The repo commit the run's code came from (a dirty tree is marked). */
  commit: string
}

/** Folders directly inside a folder. */
export function subfolders(dir: string): string[] {
  return existsSync(dir) ? readdirSync(dir).filter((d) => statSync(join(dir, d)).isDirectory()).sort() : []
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
export function forkRun(runs: string, id: string, label: string, api?: ApiSettings, stepOptions?: Record<string, boolean>): string {
  const parent = runConfig(runs, id)
  const child = newRunId(runs, label)
  cpSync(join(runs, id), join(runs, child), { recursive: true, preserveTimestamps: true })
  for (const f of ['summary.md', 'summary.json']) rmSync(join(runs, child, f), { force: true })
  // Other API settings on a fork: its steps whose settings changed are written again when it is resumed (their inputs hash differently).
  // Step options the same way: a transform whose options changed makes another brief, so what reads it is written again.
  const settings = withStepOptions(api ? withApi(parent, api) : parent, stepOptions && checkStepOptions(stepOptions))
  writeJson(join(runs, child, 'run.json'), { ...settings, id: child, label, createdAt: new Date().toISOString(), parent: { id } } satisfies RunConfig)
  return child
}

/** A run's config with these step options laid over its own (a rerun or fork changes some, keeps the rest); none left: the field is dropped. */
export function withStepOptions(c: RunConfig, stepOptions: Record<string, boolean> | undefined): RunConfig {
  if (!stepOptions) return c
  const merged = { ...(c.stepOptions ?? {}), ...stepOptions }
  const { stepOptions: _old, ...rest } = c
  void _old
  return { ...rest, ...(Object.keys(merged).length ? { stepOptions: merged } : {}) }
}

/** A run's config with these API settings (empty ones dropped); its model follows the settings' model. */
export function withApi(c: RunConfig, api: ApiSettings): RunConfig {
  const steps = Object.fromEntries(Object.entries(api.steps ?? {}).filter(([, s]) => stepChosen(s)))
  const clean: ApiSettings = { ...(api.model ? { model: api.model } : {}), ...(Object.keys(steps).length ? { steps } : {}) }
  const { api: _old, ...rest } = c
  void _old
  return { ...rest, ...(api.model ? { model: api.model } : {}), ...(Object.keys(clean).length ? { api: clean } : {}) }
}

/**
 * What you said about a run (marks.json): a star, a note, and a mark from 1
 * to 5 with a note for any turn (`turn-04`), the ground truth the judge is
 * held to (judge.ts).
 */
/** `hidden`: moved to the runs list's collapsed Hidden section (kept, just out of the way). */
export interface Marks { starred?: boolean; hidden?: boolean; note?: string; turns?: Record<string, { mark: number; note?: string }> }

/** `turn-04` from `4`, `04` or `turn-04`. */
export const turnKey = (turn: string | number) => (String(turn).includes('/') ? String(turn) : `turn-${String(turn).replace(/^turn-/, '').padStart(2, '0')}`)

export function readMarks(runs: string, id: string): Marks {
  return readJson<Marks>(join(runs, id, 'marks.json')) ?? {}
}

/** Changes a run's marks: `turn` with `mark` (0 removes it) and `note` marks a turn; without `turn`, `note` is the run's. */
export function setMarks(runs: string, id: string, change: { starred?: boolean; hidden?: boolean; note?: string; turn?: string | number; mark?: number }): Marks {
  const file = join(runs, id, 'marks.json')
  const marks = readMarks(runs, id)
  if (change.starred === true) marks.starred = true
  if (change.starred === false) delete marks.starred
  if (change.hidden === true) marks.hidden = true
  if (change.hidden === false) delete marks.hidden
  if (change.turn !== undefined) {
    const key = turnKey(change.turn)
    const turns = { ...(marks.turns ?? {}) }
    const was = turns[key]
    const mark = change.mark ?? was?.mark
    if (mark !== undefined && (!Number.isInteger(mark) || mark < 0 || mark > 5)) throw new Error('A mark is a whole number from 1 to 5 (0 removes it).')
    const note = change.note !== undefined ? change.note.trim() : was?.note
    if (!mark) delete turns[key]
    else turns[key] = { mark, ...(note ? { note } : {}) }
    if (Object.keys(turns).length) marks.turns = turns
    else delete marks.turns
  } else if (change.note !== undefined) {
    if (change.note.trim()) marks.note = change.note
    else delete marks.note
  }
  writeJson(file, marks)
  rebuildIndex(runs)
  return marks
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
  /** The run this one is a rerun of (same input, its unchanged steps reused). */
  rerunOf?: string
  steps: number
  entries: number
  usd: number | null
  seconds: number | null
  errors: number
  problems: number
  gameWords: number
  starred?: boolean
  hidden?: boolean
  note?: string
  gameFile: string
  /** The run's input (options.ts): the runs page groups runs by it. */
  input: RunInput
  /** The run's value for every option (options.ts), baseline or not. */
  options: Record<string, string>
  /** The mean of the run's turn marks, when it has any. */
  meanMark?: number
  /** What the run has spent on Claude (budget.ts: its own asks, reused replies aside), and its budget when it has one. */
  spent?: number
  budget?: number
  budgetFrom?: 'default' | 'run'
  /** The blind judge's verdicts between this run and others (compares/<a>--<b>/judge/judge.json), seen from this run. */
  judged?: JudgeTally[]
}

/** One judge report between two runs, from one of them: the items it won, lost, left within the noise band or split on. */
export interface JudgeTally { other: string; compare: string; won: number; lost: number; noise: number; split: number; pending: number }

/** Every judge report in the runs folder, as a tally for each of its two runs. */
export function judgeTallies(runs: string): Map<string, JudgeTally[]> {
  const out = new Map<string, JudgeTally[]>()
  const dir = join(runs, 'compares')
  if (!existsSync(dir)) return out
  for (const d of readdirSync(dir, { withFileTypes: true })) {
    if (!d.isDirectory()) continue
    const r = readJson<{ a: { id: string }; b: { id: string }; totals: { a: number; b: number; noise: number; split: number; pending: number } }>(join(dir, d.name, 'judge', 'judge.json'))
    if (!r?.a?.id || !r.b?.id || !r.totals) continue
    const t = r.totals
    const add = (id: string, tally: JudgeTally) => out.set(id, [...(out.get(id) ?? []), tally])
    add(r.a.id, { other: r.b.id, compare: `${r.a.id}/${r.b.id}`, won: t.a, lost: t.b, noise: t.noise, split: t.split, pending: t.pending })
    add(r.b.id, { other: r.a.id, compare: `${r.a.id}/${r.b.id}`, won: t.b, lost: t.a, noise: t.noise, split: t.split, pending: t.pending })
  }
  return out
}

/** The places in a run edited by hand: each folder holding a `*.override.*` file (a brief or reply override), relative to the run. */
export function handEdits(runs: string, id: string): string[] {
  const out: string[] = []
  const walk = (dir: string, rel: string) => {
    for (const d of readdirSync(dir, { withFileTypes: true })) {
      if (d.isDirectory()) walk(join(dir, d.name), rel ? `${rel}/${d.name}` : d.name)
      else if (d.name.includes('.override.') && !out.includes(rel || '.')) out.push(rel || '.')
    }
  }
  walk(join(runs, id), '')
  return out.sort()
}

/**
 * What the recipes of a run say for each declared transform option
 * (`frameBrief.noHindsight`: true when a step using frameBrief turns it on),
 * for the transforms some code step of them uses; options.ts lays the run's
 * own stepOptions over it. Read from the run's copies of its recipes
 * (recipe.json, recipe.relations.json, recipe.sources.json), or the named
 * recipes before it has run; a recipe that can't be read is skipped.
 */
export function recipeStepOptions(runs: string, c: RunConfig): Record<string, boolean> {
  const dir = join(runs, c.id)
  const named = (file: string, name: string | undefined): Recipe | null => {
    const kept = existsSync(join(dir, file)) ? readJson<Recipe>(join(dir, file)) : null
    if (kept || !name) return kept
    try {
      return loadRecipe(runs, name)
    } catch {
      return null
    }
  }
  const recipes = [named('recipe.json', c.recipe ?? GAME_RECIPE), named('recipe.relations.json', c.relations), named('recipe.sources.json', c.sources)].filter((r): r is Recipe => r !== null)
  const out: Record<string, boolean> = {}
  for (const d of declaredOptions()) {
    const steps = recipes.flatMap((r) => r.steps ?? []).filter((s) => s.kind === 'code' && s.use === d.transform)
    if (steps.length) out[d.key] = steps.some((s) => Boolean(s.options?.[d.name]))
  }
  return out
}

/** RUNS.md, which explains the runs folder; copied into it as README.md. */
const RUNS_README = join(import.meta.dirname, '..', 'RUNS.md')

/** Rewrites index.jsonl from the run folders, and the folder's README.md from RUNS.md when they differ. */
export function rebuildIndex(runs: string): IndexLine[] {
  const readme = readText(RUNS_README)
  if (readme !== null && readText(join(runs, 'README.md')) !== readme) writeText(join(runs, 'README.md'), readme)
  const lines: IndexLine[] = []
  const tallies = judgeTallies(runs)
  for (const id of listRuns(runs)) {
    const c = runConfig(runs, id)
    const s = readJson<{ status: string; guide: string | null; totals: { steps: number; entries: number; usd: number | null; seconds: number | null; errors: number; problems: number; gameWords: number } }>(join(runs, id, 'summary.json'))
    const m = readMarks(runs, id)
    const marks = { ...(m.starred ? { starred: true } : {}), ...(m.hidden ? { hidden: true } : {}), ...(m.note ? { note: m.note } : {}) }
    const turnMarks = Object.values(m.turns ?? {}).map((t) => t.mark)
    const meanMark = turnMarks.length ? Math.round((turnMarks.reduce((a, b) => a + b, 0) / turnMarks.length) * 10) / 10 : undefined
    const options = optionVector(c, { guide: s?.guide ?? null, edits: handEdits(runs, id), recipeOptions: recipeStepOptions(runs, c) })
    lines.push({ id, label: c.label, createdAt: c.createdAt, status: s?.status ?? 'not run', slices: c.slices, writer: c.writer.name, model: c.model, commit: c.commit, guide: s?.guide ?? null, parent: c.parent?.id ?? null, ...(c.writer.reuse ? { rerunOf: c.writer.reuse } : {}), ...(s?.totals ?? { steps: 0, entries: 0, usd: null, seconds: null, errors: 0, problems: 0, gameWords: 0 }), ...marks, gameFile: c.gameFile, input: runInput(c), options, ...(meanMark !== undefined ? { meanMark } : {}), ...(tallies.has(id) ? { judged: tallies.get(id) } : {}), spent: runSpent(join(runs, id)), ...(c.budget !== undefined ? { budget: c.budget } : {}), ...(c.budgetFrom ? { budgetFrom: c.budgetFrom } : {}) })
  }
  writeText(join(runs, 'index.jsonl'), lines.map((l) => JSON.stringify(l)).join('\n') + (lines.length ? '\n' : ''))
  return lines
}
