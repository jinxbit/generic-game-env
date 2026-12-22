// Recipes: a stage's chain of steps as a file (design doc, "Recipes", Lior
// 10 Dec 2026). The game's chronicle is a fixed chain hidden in code: for
// the annals, build the brief, call Claude, parse and keep the reply. A
// recipe writes that chain down so the lab can run another one:
//
//   input -llm-> output -code-> transformed output -llm-> output -code-> result
//
// A step is either
// - `llm`: one call to Claude. Its prompt and system prompt are templates:
//   `{{brief}}` is the output of the step named brief, `{{brief.system}}`
//   its system prompt. Without a prompt it sends the output of the step it
//   reads; without a system prompt, that step's system prompt. Effort and
//   max tokens come from the step, else from the step it reads (the
//   engine's brief says what the game uses), else medium and 32k.
// - `code`: one transform from the registry (transforms.ts), called by name.
//   A recipe cannot carry its own code, so every run can be replayed.
//
// A stage runs its recipe once per pass (for the annals, once per turn; for
// the sources, once per subject whose meta-annal is due after a turn's
// annals, as the game does; for a format, once per format the run asks for,
// after all the annals: `"each"` is its kind, story, podcast or article),
// carrying what passes share (the annals, ledger and sources so far) from
// one to the next; formats carry nothing. The last step must be a
// transform of that stage that keeps the pass's result.
//
// A `witnesses` recipe (stage "witnesses", each "turn") takes the annals'
// place: its runner (witnesses.ts) calls its steps by name, period by period
// (plan, culture, setting, frame, witness, then compile-setting, compile and
// names for each history due), so a step's model, effort and system prompt
// come from the recipe while its brief comes from the engine.
//
// A `storylines` recipe (stage "storylines", each "thread") takes the annals'
// place too: its runner (storylines.ts) finds and casts the game's threads and
// runs the steps once per thread, all at once.
//
// Built-in recipes are in packages/chronicle-lab/recipes/; your own go in
// <runs>/recipes/ and win over a built-in of the same name. A prompt or
// system value ending in `.md` is read from a file beside the recipe. A run
// keeps a copy of its recipe, with those files read in (recipe.json), so it
// still shows what it ran after the file changes.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { FORMAT_KINDS, type FormatKind } from './formats.ts'
import { TRANSFORMS } from './transforms.ts'

export interface StepDef {
  /** Lowercase letters, digits and dashes; names the step's folder (`2-write`) and its output in templates. */
  name: string
  kind: 'llm' | 'code'
  /** What the step does, in a line (shown on the Run page). */
  note?: string
  /** Earlier steps whose outputs it reads; the step before it when left out. */
  reads?: string[]
  /** code: the transform's name. */
  use?: string
  /** code: the transform's options. */
  options?: Record<string, unknown>
  /** llm: the prompt template, or a .md file beside the recipe. */
  prompt?: string
  /** llm: the system prompt template, or a .md file beside the recipe. */
  system?: string
  model?: string
  effort?: string
  maxTokens?: number
  /** llm: a transform whose check the reply must pass; when it fails, Claude is asked to fix it in the same conversation (api writer), as the game does. */
  fixWith?: string
}

export interface Recipe {
  name: string
  description: string
  /** The stage it runs: the base annals (stage 2), the relations laid over them (after each turn's annals), the sources (stage 3, the invented annals) or a format players read (stage 4). */
  stage: 'annals' | 'relations' | 'sources' | 'formats' | 'witnesses' | 'storylines'
  /**
   * What one pass covers: an annals turn, or one empire's action in a turn
   * (`action`: Translate's split, chronicleFrame.ts, a pass per action, its
   * folder `turn-05-e27`); for the sources, one subject whose meta-annal is due
   * after a turn's annals; for the relations, a turn; for a format, its kind (one pass per format the
   * run asks for, after all the annals); for storylines, one thread.
   */
  each: 'turn' | 'action' | 'subject' | 'thread' | FormatKind
  /**
   * A relations recipe's mode: `live` (the default) writes every pair each
   * period as it happens (chronicleRelations.ts); `hindsight` writes a pair's
   * thread once, looking back, when its war breaks out or its rivalry ends
   * (chronicleThreads.ts), so a pass runs only in a period where one is due.
   */
  mode?: 'live' | 'hindsight'
  /** A hindsight relations recipe: the annals brief names each war's cause, for one plain line in the annals. */
  annalsCause?: boolean
  /** What one pass hands to the next (for the record: today the transforms carry it). */
  carry: string[]
  steps: StepDef[]
}

/** The steps a witnesses recipe must have, by name (witnesses.ts calls each in its place). */
export const WITNESS_STEP_NAMES = ['plan', 'culture', 'setting', 'frame', 'witness', 'compile-setting', 'compile', 'names', 'keep']

/** The stages that take the annals' place and run alone: no annals, relations, sources or formats beside them. */
export const takesAnnalsPlace = (stage: string | null | undefined) => stage === 'witnesses' || stage === 'storylines'

/** The recipe the game runs today; a run without one (made before recipes) ran this. */
export const GAME_RECIPE = 'game'

const BUILT_IN = join(import.meta.dirname, '..', 'recipes')
const own = (runs: string) => join(runs, 'recipes')

/** Where a recipe's file is: the runs folder's own first, then the built-in ones. */
function recipeFile(runs: string, name: string): string | null {
  for (const dir of [own(runs), BUILT_IN]) {
    const file = join(dir, `${name}.json`)
    if (existsSync(file)) return file
  }
  return null
}

export interface RecipeListing { name: string; description: string; builtIn: boolean; steps: string[]; stage: Recipe['stage'] | null }

/** Every recipe the lab can run, own ones first. */
export function listRecipes(runs: string): RecipeListing[] {
  const seen = new Set<string>()
  const out: RecipeListing[] = []
  for (const [dir, builtIn] of [[own(runs), false], [BUILT_IN, true]] as const) {
    if (!existsSync(dir)) continue
    for (const f of readdirSync(dir).filter((f) => f.endsWith('.json')).sort()) {
      const name = f.slice(0, -5)
      if (seen.has(name)) continue
      seen.add(name)
      try {
        const r = loadRecipe(runs, name)
        out.push({ name, description: r.description, builtIn, stage: r.stage, steps: r.steps.map((s) => `${s.name} (${s.kind === 'code' ? s.use : 'llm'})`) })
      } catch (e) {
        out.push({ name, description: `Can't be run: ${e instanceof Error ? e.message : String(e)}`, builtIn, stage: null, steps: [] })
      }
    }
  }
  return out
}

/** A recipe by name, its .md files read in, checked. */
export function loadRecipe(runs: string, name: string): Recipe {
  const file = recipeFile(runs, name)
  if (!file) throw new Error(`No recipe "${name}" (looked in ${own(runs)} and ${BUILT_IN}).`)
  const recipe = JSON.parse(readFileSync(file, 'utf8')) as Recipe
  const read = (v: string | undefined) => {
    if (v === undefined || !/\.md$/.test(v.trim())) return v
    const path = join(dirname(file), v.trim())
    if (!existsSync(path)) throw new Error(`The recipe "${name}" names ${v}, which isn't beside it.`)
    return readFileSync(path, 'utf8')
  }
  const full: Recipe = { ...recipe, name, steps: (recipe.steps ?? []).map((s) => ({ ...s, ...(s.prompt !== undefined ? { prompt: read(s.prompt) } : {}), ...(s.system !== undefined ? { system: read(s.system) } : {}) })) }
  checkRecipe(full)
  return full
}

/** The slots of a template: `{{name}}` and `{{name.system}}`. */
export function slotsOf(template: string): { step: string; part: 'text' | 'system' }[] {
  return [...template.matchAll(/\{\{\s*([a-z][a-z0-9-]*)(\.system)?\s*\}\}/g)].map((m) => ({ step: m[1], part: m[2] ? 'system' : 'text' }))
}

/** The steps a step reads: its own list, the steps its templates name, or the one before it. */
export function readsOf(recipe: Recipe, index: number): string[] {
  const s = recipe.steps[index]
  const named = [...(s.reads ?? []), ...slotsOf(`${s.prompt ?? ''}\n${s.system ?? ''}`).map((x) => x.step)]
  if (named.length) return [...new Set(named)]
  return index > 0 ? [recipe.steps[index - 1].name] : []
}

/** Throws with every mistake in a recipe, so a bad one never starts a run. */
export function checkRecipe(recipe: Recipe): void {
  const problems: string[] = []
  if (recipe.stage !== 'annals' && recipe.stage !== 'relations' && recipe.stage !== 'sources' && recipe.stage !== 'formats' && !takesAnnalsPlace(recipe.stage)) problems.push(`stage "${recipe.stage}": "annals", "relations", "sources", "formats", "witnesses" or "storylines"`)
  const each: string[] = recipe.stage === 'relations' || recipe.stage === 'witnesses' ? ['turn'] : recipe.stage === 'storylines' ? ['thread'] : recipe.stage === 'sources' ? ['subject'] : recipe.stage === 'formats' ? [...FORMAT_KINDS] : ['turn', 'action']
  if (!each.includes(recipe.each)) problems.push(`each "${recipe.each}": ${recipe.stage} passes are by ${each.map((e) => `"${e}"`).join(' or ')}`)
  if (recipe.mode !== undefined && (recipe.stage !== 'relations' || (recipe.mode !== 'live' && recipe.mode !== 'hindsight'))) problems.push(`mode "${recipe.mode}": only a relations recipe has one, "live" or "hindsight"`)
  if (recipe.annalsCause && recipe.mode !== 'hindsight') problems.push('annalsCause: only a hindsight relations recipe gives the annals a cause')
  // A witnesses or storylines recipe reuses the annals' Frame (its frame step's fixWith is withFrame).
  const fits = (t: string | undefined) => !!t && !!TRANSFORMS[t] && (TRANSFORMS[t].stage === 'any' || TRANSFORMS[t].stage === recipe.stage || (takesAnnalsPlace(recipe.stage) && TRANSFORMS[t].stage === 'annals' && !TRANSFORMS[t].keeps))
  if (!recipe.steps?.length) problems.push('it has no steps')
  const names = new Set<string>()
  recipe.steps?.forEach((s, i) => {
    const at = `step ${i + 1} (${s.name ?? '?'})`
    if (!/^[a-z][a-z0-9-]*$/.test(s.name ?? '')) problems.push(`${at}: a name is lowercase letters, digits and dashes`)
    if (names.has(s.name)) problems.push(`${at}: the name is used twice`)
    for (const r of readsOf(recipe, i)) if (!names.has(r)) problems.push(`${at}: reads "${r}", which is not an earlier step`)
    names.add(s.name)
    if (s.kind === 'code') {
      if (!s.use || !TRANSFORMS[s.use]) problems.push(`${at}: no transform "${s.use ?? ''}" (there are: ${Object.keys(TRANSFORMS).join(', ')})`)
      else if (!fits(s.use)) problems.push(`${at}: "${s.use}" is a ${TRANSFORMS[s.use].stage} transform, and this is a ${recipe.stage} recipe`)
      if (s.prompt !== undefined || s.system !== undefined) problems.push(`${at}: a code step has no prompt`)
    } else if (s.kind === 'llm') {
      if (s.use) problems.push(`${at}: an llm step uses no transform (did you mean "fixWith"?)`)
      if (s.fixWith && !TRANSFORMS[s.fixWith]?.check) problems.push(`${at}: "${s.fixWith}" has no check to fix against`)
      else if (s.fixWith && !fits(s.fixWith)) problems.push(`${at}: "${s.fixWith}" is not a ${recipe.stage} transform`)
      if (i === 0 && s.prompt === undefined) problems.push(`${at}: the first step needs a prompt`)
    } else problems.push(`${at}: kind is "llm" or "code"`)
  })
  // The witnesses runner calls its steps by name (witnesses.ts WITNESS_STEPS).
  if (recipe.stage === 'witnesses') for (const n of WITNESS_STEP_NAMES) if (!recipe.steps?.some((s) => s.name === n)) problems.push(`a witnesses recipe has a step named "${n}"`)
  const last = recipe.steps?.at(-1)
  if (last && !(last.kind === 'code' && last.use && TRANSFORMS[last.use]?.keeps && fits(last.use))) problems.push(`the last step must keep the pass (a code step using ${Object.values(TRANSFORMS).filter((t) => t.keeps && (t.stage === recipe.stage || t.stage === 'any')).map((t) => t.name).join(' or ')})`)
  if (problems.length) throw new Error(`The recipe "${recipe.name}" can't be run: ${problems.join('; ')}.`)
}

/** A step's folder in its pass: `2-write` for the second step, named write. */
export const stepFolder = (recipe: Recipe, index: number) => `${index + 1}-${recipe.steps[index].name}`

/** Fills a template's slots from earlier outputs. */
export function fill(template: string, outputs: Map<string, { text: string; system?: string }>): string {
  return template.replace(/\{\{\s*([a-z][a-z0-9-]*)(\.system)?\s*\}\}/g, (_, step: string, system?: string) => {
    const o = outputs.get(step)
    return (system ? o?.system : o?.text) ?? ''
  })
}

export interface RecipeView {
  recipe: Recipe
  /** A built-in recipe (packages/chronicle-lab/recipes), not one of yours. */
  builtIn: boolean
  /** One of yours with a built-in's name: yours is the one that runs. */
  overridesBuiltIn: boolean
  file: string
}

/** A recipe as the Recipes page shows it: its templates read in, and where it comes from. */
export function recipeView(runs: string, name: string): RecipeView {
  const file = recipeFile(runs, name)
  if (!file) throw new Error(`No recipe "${name}".`)
  const builtIn = file.startsWith(BUILT_IN)
  return { recipe: loadRecipe(runs, name), builtIn, overridesBuiltIn: !builtIn && existsSync(join(BUILT_IN, `${name}.json`)), file }
}

/**
 * Saves one of your recipes into <runs>/recipes/<name>.json, its templates
 * written inline, after checking it the way a run would: a recipe that
 * can't run is never saved. A built-in recipe is never written.
 */
export function saveRecipe(runs: string, name: string, recipe: Omit<Recipe, 'name'> & { name?: string }): Recipe {
  if (!/^[a-z][a-z0-9-]*$/.test(name)) throw new Error('A recipe name is lowercase letters, digits and dashes.')
  const full: Recipe = { ...recipe, name }
  checkRecipe(full)
  const { name: _, ...stored } = full
  mkdirSync(own(runs), { recursive: true })
  writeFileSync(join(own(runs), `${name}.json`), JSON.stringify(stored, null, 2) + '\n')
  return full
}
