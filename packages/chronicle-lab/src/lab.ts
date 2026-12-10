// What the command line and the workbench page share: starting a run and
// choosing its writer.
import { existsSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { model, REPO_ROOT } from './env.ts'
import { hashOf, parseSlice } from './game.ts'
import { GAME_RECIPE, loadRecipe } from './recipe.ts'
import { commit, findRun, newRunId, runConfig, writeJson, writeText, type RunConfig } from './store.ts'
import { apiWriter, manualWriter, replayWriter, reuseWriter, type Writer, type WriterName } from './writers.ts'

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
  /** A sources recipe: stage 3 runs after each turn's annals (none when left out). */
  sources?: string
}

/** Creates a run folder (run.json and a copy of the export); running it is executeRun's job. */
export function createRun(runs: string, r: NewRun): RunConfig {
  const file = exportPath(r.file)
  if (!existsSync(file)) throw new Error(`No game export at ${file}. Use the JSON file from "Copy game export", or "sample".`)
  const text = readFileSync(file, 'utf8')
  const slices = (r.slices ?? []).map((s) => s.trim()).filter(Boolean)
  slices.forEach(parseSlice)
  const recipe = r.recipe?.trim() || GAME_RECIPE
  if (loadRecipe(runs, recipe).stage !== 'annals') throw new Error(`"${recipe}" is a sources recipe: give it as the sources recipe (--sources).`)
  const sources = r.sources?.trim() || undefined
  if (sources && loadRecipe(runs, sources).stage !== 'sources') throw new Error(`"${sources}" is not a sources recipe.`)
  const label = r.label?.trim() || [slices.length ? slices.join(' ') : 'whole game', recipe !== GAME_RECIPE ? recipe : '', sources ?? ''].filter(Boolean).join(', ')
  const id = newRunId(runs, label)
  const writer = r.writer ?? 'manual'
  const config: RunConfig = { id, label, createdAt: new Date().toISOString(), gameFile: file, gameHash: hashOf(text), slices, writer: { name: writer, ...(r.from ? { from: findRun(runs, r.from) } : {}) }, model: model(), ...(r.steps !== undefined && Number.isFinite(r.steps) ? { maxSteps: r.steps } : {}), ...(recipe !== GAME_RECIPE ? { recipe } : {}), ...(sources ? { sources } : {}), commit: commit() }
  writeJson(join(runs, id, 'run.json'), config)
  writeText(join(runs, id, '0-game', 'game.json'), text)
  return config
}

export function writerFor(name: WriterName, from: string | undefined, runs: string, reuse?: string): Writer {
  const writer = name === 'api' ? apiWriter() : name === 'replay' ? replayFrom(from, runs) : manualWriter()
  return reuse ? reuseWriter(join(runs, findRun(runs, reuse)), writer) : writer
}

function replayFrom(from: string | undefined, runs: string): Writer {
  if (!from) throw new Error('The replay writer needs a run to replay (--from <run>).')
  return replayWriter(join(runs, findRun(runs, from)))
}

/** A run's writer as its run.json says, or with another name (resume --writer). */
export function writerForRun(runs: string, config: RunConfig, name?: WriterName, from?: string): Writer {
  return writerFor(name ?? config.writer.name, from ?? config.writer.from, runs, config.writer.reuse)
}

/**
 * A new run like `id` (same game, slices, recipe and length) on the code as
 * it is now. Each step whose prompt comes out the same as in `id` gets `id`'s
 * reply back, free; from the first step whose prompt changed, `writer`
 * writes (manual by default: the run stops there and says what it would
 * cost, and resuming with the api writer goes on). A different recipe can
 * be given: its steps reuse the replies of steps with the same name.
 */
export function rerunRun(runs: string, id: string, options: { recipe?: string; sources?: string; label?: string; writer?: 'api' | 'manual' } = {}): RunConfig {
  const c = runConfig(runs, id)
  const recipe = options.recipe ?? c.recipe
  const sources = options.sources ?? c.sources
  const config = createRun(runs, { file: join(runs, id, '0-game', 'game.json'), label: options.label?.trim() || `${c.label} (rerun)`, slices: c.slices, writer: options.writer ?? 'manual', ...(c.maxSteps !== undefined ? { steps: c.maxSteps } : {}), ...(recipe ? { recipe } : {}), ...(sources ? { sources } : {}) })
  const full: RunConfig = { ...config, gameFile: c.gameFile, writer: { ...config.writer, reuse: id } }
  writeJson(join(runs, config.id, 'run.json'), full)
  return full
}
