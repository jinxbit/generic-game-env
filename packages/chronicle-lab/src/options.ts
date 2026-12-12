// The options a run is made of (Lior, 12 Dec 2026: "all of these changes
// need to be configurable and tested against each other"). Every way two
// runs can differ in what gets written is an option here, with its baseline:
// the value the game runs today. A run's option vector is read from what its
// run.json already stores, so runs made before this file have one too, and
// the runs page groups runs by their input (the game and the chosen events)
// and shows, inside each input, only the options a run changed (a sparse
// matrix under the defaults).
//
// Two kinds are kept apart: `story` options change what is written and count
// as a difference; `run` settings (the writer, the code's commit) only say
// how and when it was written, and are shown beside a run, never counted.
//
// A transform's declared switches (transforms.ts: unfolding, noHindsight,
// onlyKnownThen) are options of their own, `opt:<transform>.<name>`, off by
// default: "every chronicle change is an option you can switch per run and
// compare" (Lior, 12 Dec 2026). A run has one only when a code step of its
// recipes uses that transform, so a recipe without Frame never shows Frame's
// switches; its value is the run's own stepOptions, else what the recipe's
// step says, else off.
//
// No Node imports: the workbench page imports this module too.
import { apiSettingText, type ApiSettings } from './commands.ts'
import type { FormatAsk } from './formats.ts'

export type OptionStage = 'annals' | 'relations' | 'sources' | 'formats' | 'claude' | 'hand'

export interface OptionDef {
  key: string
  label: string
  /** The question the option answers. */
  question: string
  stage: OptionStage
  /** The value the game runs today (for `step:` options: what the step's recipe says). */
  baseline: string
}

/** What a run is made from, for the options (a subset of RunConfig, so the page can call it too). */
export interface OptionSource {
  gameFile: string
  gameHash: string
  slices: string[]
  model: string
  api?: ApiSettings
  recipe?: string
  relations?: string
  sources?: string
  formats?: FormatAsk[]
  maxSteps?: number
  parent?: { id: string }
  stepOptions?: Record<string, boolean>
}

/** The fixed options. Per-step Claude settings are added per run as `step:<recipe>/<step>`. */
export function optionDefs(defaults: { model: string; guide: string }): OptionDef[] {
  return [
    { key: 'recipe', label: 'Annals recipe', question: 'Which chain of steps writes each turn’s annals.', stage: 'annals', baseline: 'game' },
    { key: 'guide', label: 'Annals guide', question: 'Which round of the storytelling guide the annals follow (packages/seven-ages/src/STORYTELLING_CHANGES.md).', stage: 'annals', baseline: defaults.guide },
    { key: 'relations', label: 'Relations', question: 'Is a story between peoples laid over the annals, and how.', stage: 'relations', baseline: 'off' },
    { key: 'sources', label: 'Sources', question: 'Are subjects reinforced with sources after each turn, and how.', stage: 'sources', baseline: 'off' },
    { key: 'formats', label: 'Formats', question: 'Which formats players read are made after the annals.', stage: 'formats', baseline: 'none' },
    { key: 'model', label: 'Model', question: 'The model every step uses unless a step says otherwise.', stage: 'claude', baseline: defaults.model },
    { key: 'edits', label: 'Hand edits', question: 'Was anything in the run edited by hand (a brief or reply override)?', stage: 'hand', baseline: 'none' },
  ]
}

export const STEP_PREFIX = 'step:'
export const STEP_BASELINE = 'as its recipe says'

/** One per-step setting as an option of its own. */
export function stepOptionDef(key: string): OptionDef {
  return { key, label: key.slice(STEP_PREFIX.length), question: 'This step’s effort, reply budget and model.', stage: 'claude', baseline: STEP_BASELINE }
}

export const OPT_PREFIX = 'opt:'

/** A transform's declared switch as an option (`opt:frameBrief.noHindsight`, labelled in plain words, "No hindsight in Frame", baseline off). */
export function transformOptionDef(d: { key: string; name: string; label?: string; question: string; stage: string }): OptionDef {
  const stage: OptionStage = d.stage === 'relations' || d.stage === 'sources' || d.stage === 'formats' ? d.stage : 'annals'
  return { key: OPT_PREFIX + d.key, label: d.label ?? d.name, question: d.question, stage, baseline: 'off' }
}

const shortModel = (m: string) => m.replace(/^claude-/, '')

/**
 * A run's value for every option it has: the fixed ones always, and one
 * `step:` option per llm step whose settings the run chose. `guide` is the
 * annals guide its summary recorded (null: never run, unknown).
 * `recipeOptions`: what the run's recipes say for each declared transform
 * option whose transform one of their code steps uses (store.ts reads them);
 * the run's own stepOptions win.
 */
export function optionVector(c: OptionSource, extra: { guide: string | null; edits: string[]; recipeOptions?: Record<string, boolean> }): Record<string, string> {
  const v: Record<string, string> = {
    recipe: c.recipe ?? 'game',
    guide: extra.guide ?? '?',
    relations: c.relations ?? 'off',
    sources: c.sources ?? 'off',
    formats: c.formats?.length ? c.formats.map((f) => (f.about ? `${f.recipe}=${f.about}` : f.recipe)).join(', ') : 'none',
    model: c.api?.model ?? c.model,
    edits: extra.edits.length ? extra.edits.join(', ') : 'none',
  }
  for (const [k, inRecipe] of Object.entries(extra.recipeOptions ?? {})) v[OPT_PREFIX + k] = (c.stepOptions?.[k] ?? inRecipe) ? 'on' : 'off'
  for (const [k, s] of Object.entries(c.api?.steps ?? {})) {
    const text = apiSettingText(k, { ...s, model: s.model ? shortModel(s.model) : undefined }).slice(k.length + 1)
    if (text) v[STEP_PREFIX + k] = text
  }
  return v
}

/** The options that differ from their baseline in this vector. */
export function differences(vector: Record<string, string>, defs: OptionDef[]): Record<string, string> {
  const base = new Map(defs.map((d) => [d.key, d.baseline]))
  const out: Record<string, string> = {}
  for (const [k, value] of Object.entries(vector)) {
    const b = base.get(k) ?? (k.startsWith(STEP_PREFIX) ? STEP_BASELINE : undefined)
    if (value !== b) out[k] = value
  }
  return out
}

/** A run's input: the game it reads and the events it tells. Runs on the same input are compared with each other. */
export interface RunInput {
  key: string
  /** The game's name: its export file without folders and `.json`. */
  game: string
  gameHash: string
  slices: string[]
  maxSteps?: number
}

export function runInput(c: OptionSource): RunInput {
  const file = c.gameFile.split(/[\\/]/).pop()!.replace(/\.json$/, '') || c.gameFile
  const game = file === 'annals-game' ? 'Ancient Citadel (sample)' : file
  const slices = [...c.slices].sort()
  return { key: [c.gameHash, slices.join(' '), c.maxSteps ?? ''].join('|'), game, gameHash: c.gameHash, slices, ...(c.maxSteps !== undefined ? { maxSteps: c.maxSteps } : {}) }
}

/** "empire:e69 turns:3-5 · first 2 turns", or "whole game". */
export const inputText = (i: RunInput) => [i.slices.join(' ') || 'whole game', ...(i.maxSteps !== undefined ? [i.maxSteps === 0 ? 'engine story only' : `first ${i.maxSteps} turn${i.maxSteps === 1 ? '' : 's'}`] : [])].join(' · ')
