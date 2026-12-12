// The Options page (Lior, 12 Dec 2026: "what was done and what can be
// done" for every option). Everything here is computed from what the lab
// already keeps: the runs index (each run's input, option vector and judge
// tallies), the option definitions, the recipes and the transforms' declared
// switches, and the judge reports. The one thing it stores is your call on
// a value, adopted or rejected (options.json in the runs folder); adopting
// never changes a baseline, which stays a change to the code.
//
// A judge record counts only comparisons that isolate the option: the two
// runs read the same input and differ in that option and nothing else. A
// comparison that also changed something else can't say which change did it,
// so a value judged only that way says "judged only with other changes", its
// coverage cell says "mixed", and "Suggested next" proposes splitting it.
import { existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { ANNALS_GUIDE_VERSION } from '@game-platform/seven-ages/lab'
import { MODELS } from './commands.ts'
import { DEFAULT_MODEL } from './env.ts'
import { differences, inputText, OPT_PREFIX, optionDefs, STEP_PREFIX, stepOptionDef, transformOptionDef, type OptionDef, type OptionStage, type RunInput } from './options.ts'
import { listRecipes, loadRecipe } from './recipe.ts'
import { readJson, rebuildIndex, writeJson, type IndexLine } from './store.ts'
import { declaredOptions } from './transforms.ts'

/** The fixed options, then each transform's declared switch (GET /api/options). */
export function allOptionDefs(): OptionDef[] {
  return [...optionDefs({ model: DEFAULT_MODEL, guide: ANNALS_GUIDE_VERSION }), ...declaredOptions().map(transformOptionDef)]
}

// ---- Your decisions (options.json) ----

export type Decision = { decision: 'adopted' | 'rejected'; note?: string; at: string }

const decisionsFile = (runs: string) => join(runs, 'options.json')

/** Your call on each option value, keyed `<option>=<value>` (e.g. `opt:frameBrief.noHindsight=on`). */
export function readDecisions(runs: string): Record<string, Decision> {
  return readJson<Record<string, Decision>>(decisionsFile(runs)) ?? {}
}

/**
 * Records (or clears) your call on an option value: `recipe=translate-scope-frame-tell adopted`.
 * The key splits at its first `=` (a formats value can hold one). A value
 * adopted here is only marked so: the baseline is what the code says.
 */
export function decide(runs: string, keyValue: string, decision: 'adopted' | 'rejected' | 'clear', note?: string): Record<string, Decision> {
  const at = keyValue.indexOf('=')
  if (at < 1 || at === keyValue.length - 1) throw new Error(`"${keyValue}" is not <option>=<value>, e.g. opt:frameBrief.noHindsight=on or recipe=translate-scope-frame-tell.`)
  const key = keyValue.slice(0, at)
  const known = allOptionDefs().map((d) => d.key)
  if (!known.includes(key) && !key.startsWith(STEP_PREFIX)) throw new Error(`No option "${key}". The options: ${known.join(', ')}, or step:<recipe>/<step>.`)
  if (decision !== 'adopted' && decision !== 'rejected' && decision !== 'clear') throw new Error(`A decision is adopted, rejected or clear, not "${decision}".`)
  const all = readDecisions(runs)
  if (decision === 'clear') delete all[keyValue]
  else all[keyValue] = { decision, ...(note?.trim() ? { note: note.trim() } : {}), at: new Date().toISOString() }
  writeJson(decisionsFile(runs), all)
  return all
}

// ---- The overview ----

/** Items won, lost, within the noise band, split, still waiting: as the judge counts them. */
export interface Record5 { won: number; lost: number; noise: number; split: number; pending: number; reports: number }

export interface ValueRow {
  value: string
  /** A recipe's description, for a recipe-like option. */
  description?: string
  baseline: boolean
  runs: number
  inputs: number
  /** Judge reports that isolate this option, from this value's side; absent when none. */
  record?: Record5
  /** The value was judged, but only against runs that also changed something else. */
  judgedOnlyMixed: boolean
  decision?: Decision
}

/**
 * `tryable`: a value of it can be tried on an input's baseline run ("Try this
 * on", a rerun with that one change); `tryRecipe`: for a transform's switch
 * the baseline recipe doesn't have, the plainest annals recipe that has it.
 */
export interface OptionCard { key: string; label: string; question: string; stage: OptionStage; baseline: string; values: ValueRow[]; tryable: boolean; tryRecipe?: string }

/** One option's value to try on a run (`#/run/<id>/try/<json>`), with the recipe a switch needs when the run's lacks its transform. */
export interface TryChange { key: string; value: string; recipe?: string }

/** Everything New run needs to start a run on an input with some options: what a suggestion's button opens. */
export interface Prefill { file: string; slices: string[]; steps?: number; label?: string; recipe?: string; relations?: string; sources?: string; stepOptions?: Record<string, boolean>; model?: string }

export type CellState = 'won' | 'lost' | 'noise' | 'run' | 'mixed' | 'not run'
export interface CoverageCell { state: CellState; link: string; record?: Record5 }
export interface CoverageRow { option: string; label: string; value: string; cells: CoverageCell[] }
/**
 * `baseline`: the run "Try this on" starts from: the run on this input with
 * the fewest options off their defaults (`off`; 0 is a defaults run), a
 * finished one first, then the one with the most steps, then the newest; `transforms`: what its annals recipe uses, so a
 * switch it already has keeps its recipe.
 */
export interface InputColumn { key: string; label: string; runs: number; prefill: Prefill; baseline?: { id: string; label: string; off: number; transforms: string[] } }

export interface Suggestion {
  rule: 'a' | 'b' | 'c' | 'd' | 'e'
  text: string
  reason: string
  action: { kind: 'compare'; a: string; b: string } | { kind: 'new'; prefill: Prefill } | { kind: 'run'; id: string }
}

export interface Overview { options: OptionCard[]; inputs: InputColumn[]; coverage: CoverageRow[]; suggestions: Suggestion[] }

/** Does a run's value of an option hold this value? A run's formats are a list: it holds each of them. */
export function holds(key: string, runValue: string | undefined, value: string): boolean {
  if (runValue === undefined) return false
  if (key === 'formats' && value !== 'none') return runValue.split(', ').some((f) => f.split('=')[0] === value)
  return runValue === value
}

/**
 * The options in which two runs differ (a key only one has counts), except
 * that a switch a run lacks (its recipes don't use the transform) is off: a
 * game-recipe run and a Frame run with Frame's switches off differ only in
 * their recipe.
 */
export function diffKeys(a: Record<string, string>, b: Record<string, string>): string[] {
  const of = (o: Record<string, string>, k: string) => o[k] ?? (k.startsWith(OPT_PREFIX) ? 'off' : undefined)
  return [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((k) => of(a, k) !== of(b, k)).sort()
}

const empty = (): Record5 => ({ won: 0, lost: 0, noise: 0, split: 0, pending: 0, reports: 0 })
const lean = (r: Record5): CellState => (r.won > r.lost ? 'won' : r.lost > r.won ? 'lost' : r.won + r.lost + r.noise + r.split === 0 ? 'run' : 'noise')

/** Options a run can be started with from New run (hand edits and the guide are not chosen there). */
const CHOOSABLE = (key: string) => key === 'recipe' || key === 'relations' || key === 'sources' || key === 'model' || key.startsWith(OPT_PREFIX)

export interface OverviewSource {
  lines: IndexLine[]
  defs: OptionDef[]
  /** Each recipe: the transforms its code steps use, and the switches its steps turn on (`frameBrief.noHindsight`). */
  recipes: { name: string; description: string; stage: string | null; transforms: string[]; switchesOn: string[] }[]
  decisions: Record<string, Decision>
  /** Judge reports where your marks and the judge disagreed: from judge.json's agreement. */
  disagreements: { a: string; b: string; turns: number; agreed: number }[]
  /** The runs folder: a prefill reads a run's own copy of its game (as a rerun does), the sample as `sample`. */
  runs?: string
}

/** The overview from the runs folder as it is now. */
export function optionsOverview(runs: string): Overview {
  const recipes = listRecipes(runs).map((r) => {
    let transforms: string[] = []
    let switchesOn: string[] = []
    try {
      const code = loadRecipe(runs, r.name).steps.filter((s) => s.kind === 'code' && s.use)
      transforms = code.map((s) => s.use!)
      switchesOn = code.flatMap((s) => Object.entries(s.options ?? {}).filter(([, v]) => v === true).map(([k]) => `${s.use}.${k}`))
    } catch {
      // a recipe that can't be read offers no switches
    }
    return { name: r.name, description: r.description, stage: r.stage, transforms, switchesOn }
  })
  const disagreements: OverviewSource['disagreements'] = []
  const dir = join(runs, 'compares')
  if (existsSync(dir)) {
    for (const d of readdirSync(dir, { withFileTypes: true })) {
      if (!d.isDirectory()) continue
      const r = readJson<{ a: { id: string }; b: { id: string }; agreement?: { turns: number; agreed: number } }>(join(dir, d.name, 'judge', 'judge.json'))
      if (r?.agreement && r.agreement.turns > r.agreement.agreed) disagreements.push({ a: r.a.id, b: r.b.id, ...r.agreement })
    }
  }
  return buildOverview({ lines: rebuildIndex(runs), defs: allOptionDefs(), recipes, decisions: readDecisions(runs), disagreements, runs })
}

/** The overview from what was read (no files: the tests call it directly). */
export function buildOverview(src: OverviewSource): Overview {
  const { lines, recipes, decisions } = src
  const byId = new Map(lines.map((l) => [l.id, l]))
  const known = new Map(src.defs.map((d) => [d.key, d]))
  // Per-step settings are options too, one per step some run chose.
  const stepKeys = [...new Set(lines.flatMap((l) => Object.keys(l.options).filter((k) => k.startsWith(STEP_PREFIX))))].sort()
  const defs = [...src.defs, ...stepKeys.map(stepOptionDef)]
  const label = (key: string) => known.get(key)?.label ?? key
  /** A value in words: a switch by its name ("Write while it happens", or "… off"), any other as `Annals recipe draft-then-revise`. */
  const said = (key: string, value: string) => (key.startsWith(OPT_PREFIX) ? (value === 'on' ? `“${label(key)}”` : `“${label(key)}” off`) : `${label(key)} ${value}`)

  // The inputs, the most runs first.
  const inputRuns = new Map<string, { input: RunInput; runs: IndexLine[] }>()
  for (const l of lines) {
    if (!l.input) continue
    const g = inputRuns.get(l.input.key) ?? { input: l.input, runs: [] }
    g.runs.push(l)
    inputRuns.set(l.input.key, g)
  }
  const inputsByUse = [...inputRuns.values()].sort((a, b) => b.runs.length - a.runs.length || a.input.key.localeCompare(b.input.key))
  const inputLabel = (i: RunInput) => `${i.game} · ${inputText(i)}`
  // The export a run was started from may be on another machine: the sample is `sample`, any other game the run's own copy.
  const prefillFor = (i: RunInput): Prefill => {
    const run = inputRuns.get(i.key)!.runs[0]
    const sample = /(^|[\\/])annals-game\.json$/.test(run.gameFile)
    return { file: sample ? 'sample' : src.runs ? join(src.runs, run.id, '0-game', 'game.json') : run.gameFile, slices: i.slices, ...(i.maxSteps !== undefined ? { steps: i.maxSteps } : {}) }
  }

  /** Every judge report seen from one of its runs, with the options the two runs differ in. */
  const seen = lines.flatMap((r) => (r.judged ?? []).flatMap((t) => {
    const o = byId.get(t.other)
    if (!o || !r.input || !o.input || o.input.key !== r.input.key) return []
    return [{ run: r, other: o, tally: t, diff: diffKeys(r.options, o.options) }]
  }))

  /** A run that changes only `key`: off the baselines in that option alone, or one option away from another run on its input. */
  const alone = (r: IndexLine, key: string) => {
    const off = Object.keys(differences(r.options, src.defs))
    if (off.length === 1 && off[0] === key) return true
    return (inputRuns.get(r.input?.key)?.runs ?? []).some((o) => {
      const d = diffKeys(r.options, o.options)
      return o.id !== r.id && d.length === 1 && d[0] === key
    })
  }

  const recordOf = (key: string, value: string, input?: string) => {
    const rec = empty()
    let mixed = false
    for (const s of seen) {
      if (!holds(key, s.run.options[key], value) || (input && s.run.input.key !== input) || !s.diff.includes(key)) continue
      if (s.diff.length === 1) {
        rec.won += s.tally.won
        rec.lost += s.tally.lost
        rec.noise += s.tally.noise
        rec.split += s.tally.split
        rec.pending += s.tally.pending
        rec.reports++
      } else mixed = true
    }
    return { rec, mixed }
  }

  const catalog = (d: OptionDef): { value: string; description?: string }[] => {
    const of = (stage: string, none: string) => [{ value: none }, ...recipes.filter((r) => r.stage === stage && r.name !== none).map((r) => ({ value: r.name, description: r.description }))]
    if (d.key === 'recipe') {
      const game = recipes.find((r) => r.name === 'game')
      return [{ value: 'game', ...(game ? { description: game.description } : {}) }, ...recipes.filter((r) => r.stage === 'annals' && r.name !== 'game').map((r) => ({ value: r.name, description: r.description }))]
    }
    if (d.key === 'relations') return of('relations', 'off')
    if (d.key === 'sources') return of('sources', 'off')
    if (d.key === 'formats') return of('formats', 'none')
    if (d.key === 'model') return [d.baseline, ...MODELS].map((value) => ({ value }))
    if (d.key.startsWith(OPT_PREFIX)) return [{ value: 'off' }, { value: 'on' }]
    return [{ value: d.baseline }]
  }

  /** A switch's transform missing from the baseline recipe: the plainest annals recipe with it (the game's first, then one with no switches on). */
  const tryRecipeFor = (key: string): string | undefined => {
    if (!key.startsWith(OPT_PREFIX)) return undefined
    const transform = key.slice(OPT_PREFIX.length).split('.')[0]
    const base = known.get('recipe')?.baseline ?? 'game'
    if (recipes.find((r) => r.name === base)?.transforms.includes(transform)) return undefined
    return recipes.filter((r) => r.stage === 'annals' && r.transforms.includes(transform) && !r.switchesOn.length).sort((a, b) => Number(b.name === 'game') - Number(a.name === 'game'))[0]?.name
  }
  const options: OptionCard[] = defs.map((d) => {
    const values = new Map<string, { value: string; description?: string }>()
    for (const v of catalog(d)) if (!values.has(v.value)) values.set(v.value, v)
    for (const l of lines) {
      const v = l.options[d.key]
      if (v === undefined) continue
      if (d.key === 'formats') {
        for (const f of v === 'none' ? ['none'] : v.split(', ').map((x) => x.split('=')[0])) if (!values.has(f)) values.set(f, { value: f })
      } else if (!values.has(v)) values.set(v, { value: v })
    }
    return {
      key: d.key,
      label: d.label,
      question: d.question,
      stage: d.stage,
      baseline: d.baseline,
      tryable: CHOOSABLE(d.key),
      ...(tryRecipeFor(d.key) ? { tryRecipe: tryRecipeFor(d.key) } : {}),
      values: [...values.values()].map((v) => {
        const using = lines.filter((l) => holds(d.key, l.options[d.key], v.value))
        const { rec, mixed } = recordOf(d.key, v.value)
        const decision = decisions[`${d.key}=${v.value}`]
        return { ...v, baseline: v.value === d.baseline, runs: using.length, inputs: new Set(using.map((l) => l.input?.key)).size, ...(rec.reports ? { record: rec } : {}), judgedOnlyMixed: !rec.reports && mixed, ...(decision ? { decision } : {}) }
      }),
    }
  })

  // Coverage: a value off its baseline that was run, or a declared switch, by input.
  const columns = inputsByUse.slice(0, 8)
  const offCount = (l: IndexLine) => Object.keys(differences(l.options, src.defs)).length
  // A finished run first; on an input with none, the one that got furthest is still worth starting from (its finished steps are reused).
  const baselineRun = (g: { runs: IndexLine[] }) => [...g.runs].sort((a, b) => Number(b.status === 'done') - Number(a.status === 'done') || offCount(a) - offCount(b) || b.steps - a.steps || b.createdAt.localeCompare(a.createdAt))[0]
  const inputs: InputColumn[] = columns.map((g) => {
    const base = baselineRun(g)
    const transforms = recipes.find((r) => r.name === (base?.options.recipe ?? 'game'))?.transforms ?? []
    return { key: g.input.key, label: inputLabel(g.input), runs: g.runs.length, prefill: prefillFor(g.input), ...(base ? { baseline: { id: base.id, label: base.label, off: offCount(base), transforms } } : {}) }
  })
  const groupLink = (key: string) => `#/input/${encodeURIComponent(key)}`
  const coverage: CoverageRow[] = options
    .filter((o) => o.key !== 'edits')
    .flatMap((o) => o.values.filter((v) => !v.baseline && (v.runs > 0 || (o.key.startsWith(OPT_PREFIX) && v.value === 'on'))).map((v) => ({
      option: o.key,
      label: o.label,
      value: v.value,
      cells: columns.map((g): CoverageCell => {
        const here = g.runs.filter((l) => holds(o.key, l.options[o.key], v.value))
        if (!here.length) return { state: 'not run', link: groupLink(g.input.key) }
        const { rec } = recordOf(o.key, v.value, g.input.key)
        if (rec.reports) {
          const s = seen.find((x) => x.run.input.key === g.input.key && holds(o.key, x.run.options[o.key], v.value) && x.diff.length === 1 && x.diff[0] === o.key)!
          return { state: lean(rec), link: `#/compare/${s.tally.compare.split('/').map(encodeURIComponent).join('/')}`, record: rec }
        }
        return { state: here.some((r) => alone(r, o.key)) ? 'run' : 'mixed', link: groupLink(g.input.key) }
      }),
    })))

  // Suggested next, the cheapest first.
  const suggestions: Suggestion[] = []
  const done = (l: IndexLine) => l.status === 'done'
  const isDefaults = (l: IndexLine) => Object.keys(differences(l.options, src.defs)).length === 0
  /** New run on this input with this one option (an opt: switch keeps the run's recipe, which has its transform). */
  const withOption = (i: RunInput, key: string, value: string, run?: IndexLine): Prefill => {
    const p: Prefill = { ...prefillFor(i), label: `${said(key, value)} alone` }
    if (key === 'recipe') p.recipe = value
    else if (key === 'relations' && value !== 'off') p.relations = value
    else if (key === 'sources' && value !== 'off') p.sources = value
    else if (key === 'model') p.model = value
    else if (key.startsWith(OPT_PREFIX)) {
      const switchKey = key.slice(OPT_PREFIX.length)
      const transform = switchKey.split('.')[0]
      // The run's recipe, else the plainest annals recipe with that transform (the game's first, then the fewest switches already on).
      const plain = recipes.filter((r) => r.stage === 'annals' && r.transforms.includes(transform) && !r.switchesOn.length).sort((a, b) => Number(b.name === 'game') - Number(a.name === 'game'))[0]
      const recipe = run?.options.recipe ?? plain?.name
      if (recipe && recipe !== 'game') p.recipe = recipe
      p.stepOptions = { [switchKey]: value === 'on' }
    }
    return p
  }
  // (a) one option away from a defaults run on the same input, never judged against it.
  for (const g of inputsByUse) {
    const defaults = g.runs.filter((l) => done(l) && isDefaults(l))
    for (const r of g.runs.filter((l) => done(l) && !isDefaults(l))) {
      const d = defaults.find((x) => diffKeys(r.options, x.options).length === 1)
      if (!d) continue
      const [key] = diffKeys(r.options, d.options)
      // Judged already against a run that isolates the same option (that defaults run or another): nothing to add.
      if (seen.some((x) => x.run.id === r.id && x.diff.length === 1 && x.diff[0] === key)) continue
      suggestions.push({ rule: 'a', text: `Judge ${r.label} vs defaults on ${inputLabel(g.input)}`, reason: `It differs from ${d.label} only in ${label(key)} (${r.options[key] ?? 'none'}), and was never judged against it.`, action: { kind: 'compare', a: d.id, b: r.id } })
    }
  }
  // (b) a comparison of runs that differ in two or more options: run each choosable one alone.
  const split = new Set<string>()
  for (const s of seen) {
    if (s.diff.length < 2 || s.run.id > s.other.id) continue
    for (const key of s.diff.filter(CHOOSABLE)) {
      const base = known.get(key)?.baseline
      const side = s.run.options[key] !== base ? s.run : s.other
      const value = side.options[key]
      if (value === undefined || value === base || split.has(`${key}=${value}|${s.run.input.key}`)) continue
      split.add(`${key}=${value}|${s.run.input.key}`)
      if (inputRuns.get(s.run.input.key)!.runs.some((r) => holds(key, r.options[key], value) && alone(r, key))) continue
      suggestions.push({ rule: 'b', text: `Split: run ${said(key, value)} alone on ${inputLabel(s.run.input)}`, reason: `${s.run.label} vs ${s.other.label} was judged, but they differ in ${s.diff.length} options (${s.diff.map(label).join(', ')}): the verdict can't say which one did it.`, action: { kind: 'new', prefill: withOption(s.run.input, key, value, side) } })
    }
  }
  // (c) judged only inside the noise band: try it on another input.
  for (const o of options.filter((x) => CHOOSABLE(x.key))) {
    for (const v of o.values.filter((x) => !x.baseline && x.record && !x.record.won && !x.record.lost && x.record.noise)) {
      const ran = new Set(lines.filter((l) => holds(o.key, l.options[o.key], v.value)).map((l) => l.input?.key))
      const next = inputsByUse.find((g) => !ran.has(g.input.key))
      if (!next) continue
      suggestions.push({ rule: 'c', text: `Run ${said(o.key, v.value)} on another input: ${inputLabel(next.input)}`, reason: `Judged only inside the noise band (${v.record!.noise} items) on ${ran.size} input${ran.size === 1 ? '' : 's'}.`, action: { kind: 'new', prefill: withOption(next.input, o.key, v.value) } })
    }
  }
  // (d) a declared switch, or a recipe, never run.
  const top = inputsByUse[0]?.input
  if (top) {
    for (const o of [...options.filter((x) => x.key.startsWith(OPT_PREFIX)), ...options.filter((x) => x.key === 'recipe')]) {
      for (const v of o.values.filter((x) => !x.baseline && !x.runs && (o.key === 'recipe' || x.value === 'on'))) {
        suggestions.push({ rule: 'd', text: `Try ${said(o.key, v.value)} on ${inputLabel(top)}`, reason: o.key === 'recipe' ? 'A recipe never run.' : 'A declared switch never run.', action: { kind: 'new', prefill: withOption(top, o.key, v.value) } })
      }
    }
  }
  // (e) your marks and the judge disagree: one more marked turn tells who is right.
  for (const d of src.disagreements) {
    const a = byId.get(d.a)
    const b = byId.get(d.b)
    if (!a || !b) continue
    suggestions.push({ rule: 'e', text: `Mark one more turn of ${a.label}`, reason: `Your marks and the judge disagree on ${d.turns - d.agreed} of ${d.turns} turns of ${a.label} vs ${b.label}.`, action: { kind: 'run', id: a.id } })
  }
  return { options, inputs, coverage, suggestions: suggestions.slice(0, 8) }
}
