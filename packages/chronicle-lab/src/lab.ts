// What the command line and the workbench page share: starting a run and
// choosing its writer.
import { budgeted, newRunBudget } from './budget.ts'
import { existsSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { model, REPO_ROOT } from './env.ts'
import { hashOf, parseSlice } from './game.ts'
import { formatPass, formatText, parseFormat, type FormatAsk, type FormatKind } from './formats.ts'
import { GAME_RECIPE, loadRecipe, takesAnnalsPlace } from './recipe.ts'
import { commit, findRun, newRunId, runConfig, withApi, writeJson, writeText, type RunConfig } from './store.ts'
import type { ApiSettings } from './commands.ts'
import { checkStepOptions } from './transforms.ts'
import { apiWriter, batchWriter, manualWriter, replayWriter, reuseWriter, type Writer, type WriterName } from './writers.ts'

/** The recorded Ancient Citadel game (5 turns, 40 told events): `sample` in place of an export path. */
export const SAMPLE_GAME = resolve(REPO_ROOT, 'packages/seven-ages/src/__tests__/fixtures/annals-game.json')

export function exportPath(file: string): string {
  return file === 'sample' ? SAMPLE_GAME : resolve(file)
}

export interface NewRun {
  /** A game export file, or `sample`. */
  file: string
  label?: string
  slices?: string[]
  writer?: WriterName
  /** For the replay writer: the run whose replies are reused. */
  from?: string
  /** Stop after this many annals turns (0 = the engine story only). */
  steps?: number
  /** The recipe the annals run (recipe.ts); the game's when left out. */
  recipe?: string
  /** A relations recipe: after each turn's annals, the story between peoples laid over them (none when left out). */
  relations?: string
  /** A sources recipe: stage 3 runs after each turn's annals (none when left out). */
  sources?: string
  /** Formats (stage 4), after all the annals: `story`, `podcast=the fall of Kush`, `article=empire:e69`. */
  formats?: (string | FormatAsk)[]
  /** How the run calls the API: its model, and each llm step's effort and reply budget (commands.ts). */
  api?: ApiSettings
  /** The run's switches for its transforms (`frameBrief.noHindsight`: on or off), over its recipes' step options (RunConfig.stepOptions). */
  stepOptions?: Record<string, boolean>
  /** The most the run may spend, in USD, or null for none (budget.ts); the lab's default when left out. */
  budget?: number | null
}

/**
 * The formats asked for, checked: each a formats recipe, and no two of the
 * same kind about the same thing (they would share a folder).
 */
export function checkFormats(runs: string, asked: (string | FormatAsk)[]): FormatAsk[] {
  const out: FormatAsk[] = []
  const seen = new Map<string, string>()
  for (const a of asked) {
    const f = typeof a === 'string' ? parseFormat(a) : { recipe: a.recipe.trim(), ...(a.about?.trim() ? { about: a.about.trim() } : {}) }
    const recipe = loadRecipe(runs, f.recipe)
    if (recipe.stage !== 'formats') throw new Error(`"${f.recipe}" is ${recipe.stage === 'sources' ? 'a sources' : 'an annals'} recipe, not a format (the formats: story, podcast, article, or one of yours).`)
    const pass = formatPass(recipe.each as FormatKind, f.about)
    if (seen.has(pass)) throw new Error(`"${formatText(f)}" and "${seen.get(pass)}" are the same kind of format about the same thing; run them in two runs to compare them.`)
    seen.set(pass, formatText(f))
    out.push(f)
  }
  return out
}

/**
 * A witnesses run takes the annals' place and runs nothing after them: no
 * relations (its histories read the engine's relation cues themselves), no
 * sources (its accounts are the sources) and no formats (they are made from
 * annals). A storylines run likewise: its stories come straight from the
 * engine's threads. Asking for one is refused, so it is never silently ignored.
 */
const ALONE = 'A witnesses or storylines recipe runs on its own: it takes the annals\' place, and runs no relations, sources or formats. Leave out --relations, --sources and --format.'

/**
 * Adds formats to a run (resume --format): they run after its annals, which
 * stay as they are (a format never changes them). Formats it already has
 * are kept.
 */
export function addFormats(runs: string, id: string, asked: (string | FormatAsk)[]): RunConfig {
  const c = runConfig(runs, id)
  if (c.recipe && takesAnnalsPlace(loadRecipe(runs, c.recipe).stage)) throw new Error(ALONE)
  const formats = checkFormats(runs, [...(c.formats ?? []), ...asked.filter((a) => !(c.formats ?? []).some((f) => formatText(f) === (typeof a === 'string' ? formatText(parseFormat(a)) : formatText(a))))])
  const config: RunConfig = { ...c, formats }
  writeJson(join(runs, id, 'run.json'), config)
  return config
}

/** Creates a run folder (run.json and a copy of the export); running it is executeRun's job. */
export function createRun(runs: string, r: NewRun): RunConfig {
  const file = exportPath(r.file)
  if (!existsSync(file)) throw new Error(`No game export at ${file}. Use the JSON file from "Copy game export", or "sample".`)
  const text = readFileSync(file, 'utf8')
  const slices = (r.slices ?? []).map((s) => s.trim()).filter(Boolean)
  slices.forEach(parseSlice)
  const recipe = r.recipe?.trim() || GAME_RECIPE
  const stage = loadRecipe(runs, recipe).stage
  // A witnesses or storylines recipe takes the annals' place (witnesses.ts, storylines.ts).
  if (stage !== 'annals' && !takesAnnalsPlace(stage)) throw new Error(`"${recipe}" is a ${stage} recipe: give it as ${stage === 'sources' ? 'the sources recipe (--sources)' : stage === 'relations' ? 'the relations recipe (--relations)' : 'a format (--format)'}.`)
  const relations = r.relations?.trim() || undefined
  if (relations && loadRecipe(runs, relations).stage !== 'relations') throw new Error(`"${relations}" is not a relations recipe.`)
  const sources = r.sources?.trim() || undefined
  if (sources && loadRecipe(runs, sources).stage !== 'sources') throw new Error(`"${sources}" is not a sources recipe.`)
  const formats = checkFormats(runs, r.formats ?? [])
  if (takesAnnalsPlace(stage) && (relations || sources || formats.length)) throw new Error(ALONE)
  const stepOptions = checkStepOptions(r.stepOptions ?? {})
  const label = r.label?.trim() || [slices.length ? slices.join(' ') : 'whole game', recipe !== GAME_RECIPE ? recipe : '', relations ?? '', sources ?? '', formats.map((f) => f.recipe).join(' ')].filter(Boolean).join(', ')
  const id = newRunId(runs, label)
  const writer = r.writer ?? 'manual'
  const base: RunConfig = { id, label, createdAt: new Date().toISOString(), gameFile: file, gameHash: hashOf(text), slices, writer: { name: writer, ...(r.from ? { from: findRun(runs, r.from) } : {}) }, model: model(), ...(r.steps !== undefined && Number.isFinite(r.steps) ? { maxSteps: r.steps } : {}), ...(recipe !== GAME_RECIPE ? { recipe } : {}), ...(relations ? { relations } : {}), ...(sources ? { sources } : {}), ...(formats.length ? { formats } : {}), ...(Object.keys(stepOptions).length ? { stepOptions } : {}), ...newRunBudget(runs, r.budget), commit: commit() }
  const config = r.api ? withApi(base, r.api) : base
  writeJson(join(runs, id, 'run.json'), config)
  writeText(join(runs, id, '0-game', 'game.json'), text)
  return config
}

/** `about`: what its batches are sent for, for the batch log and the ntfy notices (batchLog.ts). */
/** `budget`: the most the run (`about.run`) may spend; checked before each ask the writer would pay for, so a reused reply (free) never waits on it (budget.ts). */
export function writerFor(name: WriterName, from: string | undefined, runs: string, reuse?: string, about: { run?: string; label?: string } = {}, budget?: number): Writer {
  const base = name === 'api' ? apiWriter(undefined, { batches: join(runs, '.batches') }) : name === 'batch' ? batchWriter(join(runs, '.batches'), about) : name === 'replay' ? replayFrom(from, runs) : manualWriter()
  const writer = budget !== undefined && about.run ? budgeted(base, join(runs, about.run), budget, about) : base
  return reuse ? reuseWriter(join(runs, findRun(runs, reuse)), writer) : writer
}

/** A run's budget changed (resume --budget, the run's page): a sum, or null for none; the run's own from then on. */
export function setRunBudget(runs: string, id: string, budget: number | null): RunConfig {
  const { budget: _old, budgetFrom: _from, ...c } = runConfig(runs, id)
  const config: RunConfig = { ...c, ...(budget !== null ? { budget } : {}), budgetFrom: 'run' }
  writeJson(join(runs, id, 'run.json'), config)
  return config
}

function replayFrom(from: string | undefined, runs: string): Writer {
  if (!from) throw new Error('The replay writer needs a run to replay (--from <run>).')
  return replayWriter(join(runs, findRun(runs, from)))
}

/** A run's writer as its run.json says, or with another name (resume --writer). */
export function writerForRun(runs: string, config: RunConfig, name?: WriterName, from?: string): Writer {
  return writerFor(name ?? config.writer.name, from ?? config.writer.from, runs, config.writer.reuse, { run: config.id, label: config.label }, config.budget)
}

/**
 * A new run like `id` (same game, slices, recipe and length) on the code as
 * it is now. Each step whose prompt comes out the same as in `id` gets `id`'s
 * reply back, free; from the first step whose prompt changed, `writer`
 * writes (manual by default: the run stops there and says what it would
 * cost, and resuming with the api writer goes on). A different recipe can
 * be given: its steps reuse the replies of steps with the same name. Step
 * options given are laid over `id`'s (the rest are kept): a switched brief
 * has another prompt, so its step and what follows are written again.
 */
export function rerunRun(runs: string, id: string, options: { recipe?: string; relations?: string; sources?: string; formats?: (string | FormatAsk)[]; label?: string; writer?: 'api' | 'batch' | 'manual'; api?: ApiSettings; stepOptions?: Record<string, boolean>; budget?: number | null } = {}): RunConfig {
  const c = runConfig(runs, id)
  const recipe = options.recipe ?? c.recipe
  // A witnesses or storylines recipe runs alone: the input's relations, sources and formats are not carried over to it.
  const alone = takesAnnalsPlace(loadRecipe(runs, recipe || GAME_RECIPE).stage)
  const relations = options.relations ?? (alone ? undefined : c.relations)
  const sources = options.sources ?? (alone ? undefined : c.sources)
  const formats = options.formats ?? (alone ? undefined : c.formats)
  const stepOptions = { ...(c.stepOptions ?? {}), ...(options.stepOptions ?? {}) }
  const config = createRun(runs, { file: join(runs, id, '0-game', 'game.json'), label: options.label?.trim() || `${c.label} (rerun)`, slices: c.slices, writer: options.writer ?? 'manual', ...(c.maxSteps !== undefined ? { steps: c.maxSteps } : {}), ...(recipe ? { recipe } : {}), ...(relations ? { relations } : {}), ...(sources ? { sources } : {}), ...(formats?.length ? { formats } : {}), ...((options.api ?? c.api) ? { api: options.api ?? c.api } : {}), ...(Object.keys(stepOptions).length ? { stepOptions } : {}), ...(options.budget !== undefined ? { budget: options.budget } : {}) })
  const full: RunConfig = { ...config, gameFile: c.gameFile, writer: { ...config.writer, reuse: id } }
  writeJson(join(runs, config.id, 'run.json'), full)
  return full
}
