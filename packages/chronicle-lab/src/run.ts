// Running a run: stage 0 and 1 (game.ts), then stage 2, the base annals, one
// pass per turn, each pass running the run's recipe (recipe.ts): by default
// `game`, the chain the game runs (annalsBrief builds the brief, one call to
// Claude, keepAnnals parses, checks and keeps the reply through the game's
// own CHRONICLE_ANNALS action). A recipe with `"each": "action"` runs one
// pass per empire action instead (actionPasses: Translate's split), each told
// through `only`, in `2-annals/turn-05-e27/`. With the step option
// frameBrief.periodStart ("Frames of a period in parallel"), every pass of a
// period first runs up to its Frame at once, each Frame built from the period
// as it began; the passes then run in order, each finding its Frame kept.
// The formats are made at once too, none reading another.
//
// Stage 3, the sources (the invented annals), runs when the run names a
// sources recipe: as in the game, after each turn's annals are kept, every
// subject whose meta-annal has a first pass due (one turn late) gets one
// pass of that recipe, kept through the game's CHRONICLE_SOURCES action, in
// `3-sources/turn-05/empire-e69/`. The annals never read the sources, so
// they come out the same with or without this stage.
//
// Stage 4, the formats (formats.ts), runs when the run asks for any: after
// every annals turn (and its sources) is kept, each format the run names (a
// story, a podcast episode, an article) runs its formats recipe once, from
// the state the annals and sources left, in `4-formats/story/picked/`. A run
// without sources makes them from the base annals alone. Formats never feed
// the annals, the sources or each other.
//
// Every step of a pass writes its own folder (`2-annals/turn-04/2-write/`)
// with a step.json, and the pass writes pass.json: its status, the chain of
// steps, summed metrics and the kept result's checks.
//
// A run can always be resumed, and resuming is how edits re-run what
// follows them. Code steps run again every time (they are the engine's, and
// free). An llm step remembers the hash of the prompt it sent and of the
// reply it kept:
// - same prompt, reply.md present: the reply is reused ("cached", or
//   "edited" when reply.md was changed by hand, or "pasted" for a manual
//   reply);
// - the prompt changed (an earlier step or pass was edited, the code
//   changed, or a brief.override.md was added): the old reply is stale and
//   the writer is asked again.
// Edit a step's reply.md, resume, and only what follows it changes. A code
// step's output can be edited too (output.override.md beside its
// output.md: handed on in place of what the transform made), and so can the
// run's own recipe.json (its templates and settings), so any arrow of the
// chain can be forked. A run stops at the first step that waits for a
// pasted reply or can't be kept.
import { cpSync, existsSync, mkdirSync, readdirSync, renameSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { UNTOLD_KINDS, ANNALS_GUIDE_VERSION, annalsLedger, annalsThrough, annalsRequest, empireActions, nextPass, recordRolls, relationCues, relationsMarkdown, threadsDue, annalsCauseSection, sourcesDue, type GameState } from '@game-platform/seven-ages/lab'
import { entryMarkdown, type StepChecks } from './annalsChecks.ts'
import { hashOf, parseSlice, prepare, recalledFeed, sliceLabel, storyMarkdown } from './game.ts'
import { ledgerNames, usd, type CallMetrics } from './metrics.ts'
import { fill, GAME_RECIPE, loadRecipe, readsOf, stepFolder, type Recipe, type StepDef } from './recipe.ts'
import { listRuns, readJson, readText, runConfig, subfolders, writeJson, writeText, type RunConfig } from './store.ts'
import { formatPass, formatsMarkdownAll, formatText, type FormatChecks, type FormatKind } from './formats.ts'
import { effectiveOptions, TRANSFORMS, type Output, type PassContext, type RelationsChecks, type SourcesChecks } from './transforms.ts'
import { addMetrics, askHash, type Writer } from './writers.ts'
import type { StepApi } from './commands.ts'
import { runStorylines } from './storylinesRun.ts'
import { runWitnesses, type WitnessChecks } from './witnesses.ts'

export { subfolders } from './store.ts'
export type { StepChecks } from './annalsChecks.ts'

/** `reused`: the reply of the run being rerun, whose step had the same prompt. */
export type StepStatus = 'new' | 'cached' | 'edited' | 'pasted' | 'reused' | 'waiting' | 'failed'

/** One step of a pass, as the pass record lists it. */
export interface ChainStep {
  name: string
  kind: 'llm' | 'code'
  use?: string
  /** Its folder in the pass (`2-write`). */
  folder: string
  status: StepStatus | 'done' | 'not run'
  why?: string
  metrics?: CallMetrics | null
}

/** A pass (one turn of annals): pass.json, and a line of the run summary. Runs made before recipes kept it as step.json, with no chain. */
export interface StepRecord {
  step: string
  turn: number
  through: number
  status: StepStatus
  /** The hash of the first llm step's prompt. */
  briefHash: string
  replyHash?: string
  /** Tokens of every llm step's prompt, counted from the text. */
  briefTokens: number
  /** Summed over the pass's llm steps. */
  metrics: CallMetrics | null
  /** The kept result's checks. */
  checks: StepChecks | null
  why?: string
  at: string
  /** The recipe's steps as this pass ran them. */
  chain?: ChainStep[]
  /** A relations pass's kept result's checks. */
  relations?: RelationsChecks | null
  /** A sources pass: its subject, and its kept result's checks. */
  subject?: string
  sources?: SourcesChecks | null
  /** A format (stage 4): its recipe, as asked (`podcast=the fall of Kush`), and its kept result's checks. */
  recipe?: string
  asked?: string
  format?: FormatChecks | null
  /** A witnesses period (witnesses.ts): its accounts, histories and checks. */
  witnesses?: WitnessChecks
}

/** The run's settings as its steps read them: the model, whether the run chose it, each llm step's (`<recipe>/<step>`), and its step options (the transforms' switches, over the recipe's). */
export type RunApi = { model: string; chosen: boolean; steps?: Record<string, StepApi>; stepOptions?: Record<string, boolean> }
const runApi = (c: RunConfig): RunApi => ({ model: c.model, chosen: Boolean(c.api?.model), ...(c.api?.steps ? { steps: c.api.steps } : {}), ...(c.stepOptions ? { stepOptions: c.stepOptions } : {}) })

/** An llm step's step.json. */
/** `reusedFrom`: the run a reused reply came from; `thinkingFrom`: the run its thinking.md was copied from (a reused or replayed reply). */
interface LlmRecord { name: string; kind: 'llm'; status: StepStatus; inputHash: string; replyHash?: string; metrics: CallMetrics | null; why?: string; reusedFrom?: string; thinkingFrom?: string; at: string }

export interface RunSummary {
  id: string
  status: 'done' | 'waiting' | 'failed'
  guide: string
  /** The recipe the run ran (older runs: none, which is the game's). */
  recipe?: string
  /** The relations recipe, and its passes (after each turn's annals), when the run has one. */
  relationsRecipe?: string
  relationPasses?: StepRecord[]
  /** The sources recipe, and its passes (stage 3), when the run has one. */
  sourcesRecipe?: string
  sourcePasses?: StepRecord[]
  /** The formats (stage 4), when the run asks for any. */
  formatPasses?: StepRecord[]
  slice: string
  steps: StepRecord[]
  /** Cost, time and tokens cover every stage; `sources` = sources kept (stage 3), `formats` = formats kept (stage 4). */
  totals: { steps: number; entries: number; usd: number | null; seconds: number | null; input: number; output: number; errors: number; problems: number; gameWords: number; estimated: boolean; sources?: number; relations?: number; formats?: number; accounts?: number; histories?: number }
  names: string[]
  reusedNames: { name: string; runs: string[] }[]
}

const pad = (n: number) => String(n).padStart(2, '0')

/** Steps' folders under 2-annals, by name. */
function passFolders(dir: string): string[] {
  const root = join(dir, '2-annals')
  return existsSync(root) ? readdirSync(root).filter((n) => n.startsWith('turn-')).sort() : []
}

/**
 * A run made before recipes kept a turn's files in one folder. It ran the
 * game's recipe, so its files move into that recipe's step folders, and it
 * resumes as if it had been made with it (its replies stay cached).
 */
export function upgradeLegacyRun(dir: string): void {
  for (const name of passFolders(dir)) {
    const pdir = join(dir, '2-annals', name)
    const old = readJson<StepRecord>(join(pdir, 'step.json'))
    if (!existsSync(join(pdir, 'brief.md')) || existsSync(join(pdir, '2-write'))) continue
    const move = (file: string, to: string, as = file) => {
      if (!existsSync(join(pdir, file))) return
      mkdirSync(join(pdir, to), { recursive: true })
      renameSync(join(pdir, file), join(pdir, to, as))
    }
    mkdirSync(join(pdir, '1-brief'), { recursive: true })
    cpSync(join(pdir, 'brief.md'), join(pdir, '1-brief', 'output.md'))
    if (existsSync(join(pdir, 'system.md'))) cpSync(join(pdir, 'system.md'), join(pdir, '1-brief', 'system.md'))
    move('rolls.json', '1-brief')
    for (const f of ['system.md', 'brief.md', 'brief.override.md', 'reply.md', 'reply.fixed.md', 'fix.md', 'metrics.json']) move(f, '2-write')
    for (const f of ['parsed.json', 'result.md', 'checks.json']) move(f, '3-keep')
    if (old) {
      const llm: LlmRecord = { name: 'write', kind: 'llm', status: old.status, inputHash: old.briefHash, ...(old.replyHash ? { replyHash: old.replyHash } : {}), metrics: old.metrics, at: old.at }
      writeJson(join(pdir, '2-write', 'step.json'), llm)
      writeJson(join(pdir, 'pass.json'), old)
      rmSync(join(pdir, 'step.json'), { force: true })
    }
  }
}

/** The status a pass shows, from its llm steps' (the most telling wins). */
function passStatus(statuses: StepStatus[]): StepStatus {
  for (const s of ['failed', 'waiting', 'new', 'edited', 'pasted', 'reused'] as const) if (statuses.includes(s)) return s
  return statuses.length ? 'cached' : 'new'
}

/** How a log line names a pass: its turn, and a sources pass's subject. */
const where = (ctx: PassContext) => (ctx.format ? `Format ${ctx.pass.replace(/^4-formats\//, '')}` : ctx.subject ? `Turn ${ctx.turn} sources for ${ctx.subject}` : `Turn ${ctx.turn}`)

export type LlmResult = { kind: 'done'; output: Output; record: LlmRecord } | { kind: 'waiting' | 'failed'; record: LlmRecord }

/** runLlm's shape, for the witnesses runner (witnesses.ts). */
export type RunLlm = typeof runLlm

/** Runs one llm step in its folder: fills its templates, reuses or asks for the reply, fixes it if the recipe says so. */
export async function runLlm(def: StepDef, sdir: string, stepPath: string, inputs: Output[], outputs: Map<string, Output>, ctx: PassContext, writer: Writer, api: RunApi, key: string, log: (line: string) => void): Promise<LlmResult> {
  const first = inputs[0]
  const system = def.system !== undefined ? fill(def.system, outputs) : (first?.system ?? '')
  const engine = def.prompt !== undefined ? fill(def.prompt, outputs) : (first?.text ?? '')
  writeText(join(sdir, 'system.md'), system)
  writeText(join(sdir, 'brief.md'), engine)
  const prompt = readText(join(sdir, 'brief.override.md')) ?? engine
  // The step's own settings (recipe, else its brief), then the run's where it chose others (Lior, 11 Dec 2026; the model per step, 12 Dec).
  const baseEffort = def.effort ?? (first?.data?.effort as string | undefined) ?? 'medium'
  const baseMax = def.maxTokens ?? (first?.data?.maxTokens as number | undefined) ?? 32000
  const set = api.steps?.[key]
  const effort = set?.effort ?? baseEffort
  const maxTokens = set?.maxTokens ?? baseMax
  // The model: the step's own in the run's settings, else the recipe's, else the run's.
  const baseModel = def.model ?? api.model
  const model = set?.model ?? baseModel
  const settings = [(api.chosen && !def.model) || model !== baseModel ? `model=${model}` : '', effort !== baseEffort ? `effort=${effort}` : '', maxTokens !== baseMax ? `maxTokens=${maxTokens}` : ''].filter(Boolean).join(' ')
  const ask = { system, prompt, effort, maxTokens, model, ...(settings ? { settings } : {}) }
  const inputHash = askHash(ask)
  const tokens = Math.round((system.length + prompt.length) / 4)
  const prev = readJson<LlmRecord>(join(sdir, 'step.json'))
  const at = () => new Date().toISOString()
  let reply = readText(join(sdir, 'reply.md'))
  let metrics: CallMetrics
  let status: StepStatus
  // Where a reused reply and its reasoning came from, kept while the step is kept.
  let from: Pick<LlmRecord, 'reusedFrom' | 'thinkingFrom'> = {}
  if (reply !== null && prev?.inputHash === inputHash) {
    const fixed = readText(join(sdir, 'reply.fixed.md'))
    status = !prev.replyHash ? 'pasted' : hashOf(reply) === prev.replyHash ? 'cached' : 'edited'
    if (fixed !== null) reply = fixed
    from = { ...(prev.reusedFrom ? { reusedFrom: prev.reusedFrom } : {}), ...(prev.thinkingFrom ? { thinkingFrom: prev.thinkingFrom } : {}) }
    metrics = status === 'pasted' || !prev.metrics ? { model: ask.model, effort, input: tokens, output: Math.round(reply.length / 4), cacheRead: 0, cacheWrite: 0, usd: null, ms: null, firstTokenMs: null, fixRounds: 0, estimated: true } : prev.metrics
  } else {
    for (const f of ['reply.md', 'reply.fixed.md', 'fix.md', 'metrics.json', 'thinking.md', 'thinking.fixed.md']) rmSync(join(sdir, f), { force: true })
    const answer = await writer.write(ask, stepPath, (line) => log(`${where(ctx)}, ${def.name}: ${line}`))
    if (answer.kind === 'waiting') {
      // What asking Claude would cost: the prompt is known, the reply is not.
      const cost = usd(ask.model, { input: tokens, output: 0, cacheRead: 0, cacheWrite: 0 })
      const why = `${answer.why} (The prompt is about ${tokens.toLocaleString('en')} tokens${cost !== null ? `, about $${cost.toFixed(2)} to send, plus the reply` : ''}.)`
      const record: LlmRecord = { name: def.name, kind: 'llm', status: 'waiting', inputHash, metrics: null, why, at: at() }
      writeJson(join(sdir, 'step.json'), record)
      log(`${where(ctx)}, ${def.name}: waiting. The prompt is ${join(sdir, 'brief.md')} (system prompt: system.md). ${why}`)
      return { kind: 'waiting', record }
    }
    reply = answer.reply
    metrics = answer.metrics
    status = answer.reusedFrom ? 'reused' : 'new'
    log(answer.reusedFrom ? `${where(ctx)}, ${def.name}: same prompt as in ${answer.reusedFrom}, its reply reused.` : `${where(ctx)}, ${def.name}: written by the ${writer.name} writer (${tokens.toLocaleString('en')} tokens in the prompt).`)
    writeText(join(sdir, 'reply.md'), reply)
    from = { ...(answer.reusedFrom ? { reusedFrom: answer.reusedFrom } : {}), ...(answer.thinkingFrom ? { thinkingFrom: answer.thinkingFrom } : {}) }
    // What Claude thought, for debugging only: never read by a later step (a reused or replayed reply's is copied from its run).
    if (answer.thinking) writeText(join(sdir, 'thinking.md'), answer.thinking)
    const check = def.fixWith && !answer.reusedFrom ? TRANSFORMS[def.fixWith].check : undefined
    const message = check?.(ctx, reply)
    if (message && answer.fix) {
      writeText(join(sdir, 'fix.md'), message)
      log(`${where(ctx)}, ${def.name}: the reply doesn't pass ${def.fixWith}; asking for a fix…`)
      const again = await answer.fix(message)
      writeText(join(sdir, 'reply.fixed.md'), again.reply)
      if (again.thinking) writeText(join(sdir, 'thinking.fixed.md'), again.thinking)
      metrics = addMetrics(metrics, again.metrics)
      reply = again.reply
    }
  }
  writeJson(join(sdir, 'metrics.json'), metrics)
  const record: LlmRecord = { name: def.name, kind: 'llm', status, inputHash, replyHash: hashOf(readText(join(sdir, 'reply.md')) ?? reply), metrics, ...from, at: at() }
  writeJson(join(sdir, 'step.json'), record)
  return { kind: 'done', output: { text: reply, system }, record }
}

/**
 * Runs one pass of a recipe in its folder (`pdir`): every step in order,
 * each in its own folder, until one waits or fails; writes pass.json. The
 * state comes back with whatever the keeping step kept.
 */
/**
 * `until`: run only the steps up to that one (a Frame asked ahead of its
 * pass, frameBrief.periodStart): its folders are written, the pass is not
 * (no pass.json, no folder removed); the pass itself runs later, in order.
 */
async function runPass(recipe: Recipe, pdir: string, ctx: PassContext, writer: Writer, api: RunApi, log: (line: string) => void, opts: { until?: number } = {}): Promise<{ record: StepRecord; ended: 'waiting' | 'failed' | null; why?: string; state: GameState }> {
  const outputs = new Map<string, Output>()
  const chain: ChainStep[] = recipe.steps.map((s, k) => ({ name: s.name, kind: s.kind, ...(s.use ? { use: s.use } : {}), folder: stepFolder(recipe, k), status: 'not run' }))
  const llm: LlmRecord[] = []
  let checks: StepChecks | null = null
  let sourcesChecks: SourcesChecks | null = null
  let relationsChecks: RelationsChecks | null = null
  let formatChecks: FormatChecks | null = null
  let why: string | undefined
  let ended: 'waiting' | 'failed' | null = null
  for (const [k, def] of recipe.steps.entries()) {
    if (opts.until !== undefined && k > opts.until) break
    const sdir = join(pdir, chain[k].folder)
    const inputs = readsOf(recipe, k).map((r) => outputs.get(r)!)
    if (def.kind === 'llm') {
      // The step it reads says there is nothing to ask (storylines.ts threadFrame): its reply is empty.
      if (inputs[0]?.data?.skip) {
        outputs.set(def.name, { text: '' })
        continue
      }
      const r = await runLlm(def, sdir, `${ctx.pass}/${chain[k].folder}`, inputs, outputs, ctx, writer, api, `${recipe.name}/${def.name}`, log)
      llm.push(r.record)
      Object.assign(chain[k], { status: r.record.status, metrics: r.record.metrics, ...(r.record.why ? { why: r.record.why } : {}) })
      if (r.kind !== 'done') {
        ended = r.kind
        why = r.record.why
        break
      }
      outputs.set(def.name, r.output)
      continue
    }
    const t = TRANSFORMS[def.use!]
    // The run's step options win over the recipe's. Nothing more is needed to re-run what follows a switch: code steps run every time, and an llm step reading a changed brief has another prompt hash, so it is written again.
    const options = effectiveOptions(def.use!, def.options, api.stepOptions)
    const result = t.run(ctx, inputs, options)
    // An edited output (output.override.md) is handed on in place of the transform's; a keeping step's output is its result, never edited.
    const override = t.keeps ? null : readText(join(sdir, 'output.override.md'))
    if (override !== null && !result.failed) result.output = { ...result.output, text: override }
    // A code step's folder holds only what it wrote this time, and your edit.
    rmSync(sdir, { recursive: true, force: true })
    for (const [f, text] of Object.entries(result.files)) writeText(join(sdir, f), text)
    if (override !== null) writeText(join(sdir, 'output.override.md'), override)
    const done = result.failed ? 'failed' : override !== null ? 'edited' : 'done'
    writeJson(join(sdir, 'step.json'), { name: def.name, kind: 'code', use: def.use, ...(Object.keys(options).length ? { options } : {}), status: done, ...(result.failed ? { why: result.failed } : {}), at: new Date().toISOString() })
    Object.assign(chain[k], { status: done, ...(result.failed ? { why: result.failed } : {}) })
    if (result.checks) checks = result.checks
    if (result.state) ctx.state = result.state
    if (result.sourcesChecks) sourcesChecks = result.sourcesChecks
    if (result.relationsChecks) relationsChecks = result.relationsChecks
    if (result.formatChecks) formatChecks = result.formatChecks
    if (result.request) ctx.request = result.request
    if (result.failed) {
      ended = 'failed'
      why = result.failed
      break
    }
    outputs.set(def.name, result.output)
  }
  // Asked ahead: only its steps so far are written; the pass is kept when it runs in order.
  if (opts.until !== undefined) return { record: { step: ctx.pass, turn: ctx.turn, through: ctx.through, status: ended ?? 'new', briefHash: '', briefTokens: 0, metrics: null, checks: null, at: new Date().toISOString(), chain }, ended, why, state: ctx.state }
  // Steps after the one the pass stopped at hold stale files: removed, so the folder shows what ran.
  for (const c of chain) if (c.status === 'not run') rmSync(join(pdir, c.folder), { recursive: true, force: true })

  const metrics = llm.map((r) => r.metrics).filter((m): m is CallMetrics => m !== null).reduce<CallMetrics | null>((a, b) => (a ? addMetrics(a, b) : b), null)
  const record: StepRecord = {
    step: ctx.pass,
    turn: ctx.turn,
    through: ctx.through,
    status: ended === 'failed' ? 'failed' : passStatus(llm.map((r) => r.status)),
    briefHash: llm[0]?.inputHash ?? '',
    ...(llm[0]?.replyHash ? { replyHash: llm[0].replyHash } : {}),
    briefTokens: recipe.steps.flatMap((s, k) => (s.kind === 'llm' && existsSync(join(pdir, chain[k].folder, 'brief.md')) ? [Math.round(((readText(join(pdir, chain[k].folder, 'system.md')) ?? '').length + (readText(join(pdir, chain[k].folder, 'brief.override.md')) ?? readText(join(pdir, chain[k].folder, 'brief.md')) ?? '').length) / 4)] : [])).reduce((a, b) => a + b, 0),
    metrics,
    checks,
    ...(why ? { why } : {}),
    at: new Date().toISOString(),
    chain,
    ...(recipe.stage === 'relations' ? { relations: relationsChecks } : {}),
    ...(ctx.subject ? { subject: ctx.subject, sources: sourcesChecks } : {}),
    ...(ctx.storyline ? { recipe: recipe.name, format: formatChecks } : {}),
    ...(ctx.format ? { recipe: recipe.name, asked: formatText({ recipe: recipe.name, ...(ctx.format.about ? { about: ctx.format.about } : {}) }), format: formatChecks } : {}),
  }
  writeJson(join(pdir, 'pass.json'), record)
  return { record, ended, why, state: ctx.state }
}

/** Runs (or resumes) a run with `writer`. */
export async function executeRun(runs: string, id: string, writer: Writer, log: (line: string) => void = console.log): Promise<RunSummary> {
  const dir = join(runs, id)
  const config = runConfig(runs, id)
  const exportText = readText(join(dir, '0-game', 'game.json'))
  if (exportText === null) throw new Error(`The run ${id} has no 0-game/game.json.`)
  // The recipe: the run's own copy once it has run, else the named one (the game's for runs made before recipes).
  let recipe = readJson<Recipe>(join(dir, 'recipe.json'))
  if (!recipe) {
    upgradeLegacyRun(dir)
    recipe = loadRecipe(runs, config.recipe ?? GAME_RECIPE)
    writeJson(join(dir, 'recipe.json'), recipe)
  }
  // The sources recipe (stage 3), the same way: its own copy once it has run.
  let sourcesRecipe = config.sources ? readJson<Recipe>(join(dir, 'recipe.sources.json')) : null
  if (config.sources && !sourcesRecipe) {
    sourcesRecipe = loadRecipe(runs, config.sources)
    if (sourcesRecipe.stage !== 'sources') throw new Error(`"${config.sources}" is not a sources recipe.`)
    writeJson(join(dir, 'recipe.sources.json'), sourcesRecipe)
  }
  // The relations recipe, the same way.
  let relationsRecipe = config.relations ? readJson<Recipe>(join(dir, 'recipe.relations.json')) : null
  if (config.relations && !relationsRecipe) {
    relationsRecipe = loadRecipe(runs, config.relations)
    if (relationsRecipe.stage !== 'relations') throw new Error(`"${config.relations}" is not a relations recipe.`)
    writeJson(join(dir, 'recipe.relations.json'), relationsRecipe)
  }
  // The lead-up (relationsBrief.leadUp) widens the pairs: what is due, and what keepRelations reads the reply against, follow it.
  const leadUp = Boolean(relationsRecipe && effectiveOptions('relationsBrief', relationsRecipe.steps.find((st) => st.use === 'relationsBrief')?.options, runApi(config).stepOptions).leadUp)
  // The formats' recipes (stage 4), the same way: the run's own copies once it has run them.
  const formatRecipes = readJson<Record<string, Recipe>>(join(dir, 'recipe.formats.json')) ?? {}
  for (const f of config.formats ?? []) {
    if (formatRecipes[f.recipe]) continue
    formatRecipes[f.recipe] = loadRecipe(runs, f.recipe)
    if (formatRecipes[f.recipe].stage !== 'formats') throw new Error(`"${f.recipe}" is not a formats recipe.`)
  }
  if (config.formats?.length) writeJson(join(dir, 'recipe.formats.json'), formatRecipes)
  const slices = config.slices.map(parseSlice)
  log(`Stage 1: replaying the game for the engine story (${sliceLabel(slices)})…`)
  const prepared = prepare(exportText, slices)
  const { feed, slice } = prepared
  log(prepared.replay ? `The export's moves could not be replayed on today's engine (${prepared.replay}); using the export's chronicle as it is.` : 'The export\'s moves replayed on today\'s engine: its chronicle is what the engine records now.')
  writeJson(join(dir, '0-game', 'slice.json'), { slices: config.slices, events: slice })
  writeText(join(dir, '1-story', 'events.jsonl'), prepared.story.map((e) => JSON.stringify(e)).join('\n') + '\n')
  writeText(join(dir, '0-game', 'record.md'), storyMarkdown(prepared.story, sliceLabel(slices), true))
  writeText(join(dir, '1-story', 'events.md'), storyMarkdown(prepared.story, sliceLabel(slices)))

  let state = prepared.state
  const playerId = state.players[0].id
  // The witnesses and compilers (recipe stage "witnesses") take the annals' place: their own runner, period by period.
  if (recipe.stage === 'witnesses') return finishWitnesses(runs, id, config.label, recipe, sliceLabel(slices), await runWitnesses({ dir, recipe, writer, api: runApi(config), runLlm, state, feed, story: prepared.story, playerId, ...(config.maxSteps !== undefined ? { maxSteps: config.maxSteps } : {}), log, onPeriod: (w) => finishWitnesses(runs, id, config.label, recipe, sliceLabel(slices), { ...w, status: 'waiting' }) }))
  // The storylines (stage "storylines") take it too: one pass per thread, kept beside the formats.
  if (recipe.stage === 'storylines') {
    const w = await runStorylines({ dir, recipe, writer, api: runApi(config), runPass, state, feed, recalled: () => recalledFeed(exportText, state), story: prepared.story, playerId, ...(config.maxSteps !== undefined ? { maxSteps: config.maxSteps } : {}), log })
    const summary: RunSummary = { ...summarize(runs, id, w.status, sliceLabel(slices), [], state, [], w.passes), recipe: recipe.name, formatPasses: w.passes }
    writeJson(join(dir, 'summary.json'), summary)
    writeText(join(dir, 'summary.md'), summaryMarkdown(config.label, summary))
    return summary
  }
  const passes: StepRecord[] = []
  const sourcePasses: StepRecord[] = []
  const relationPasses: StepRecord[] = []
  const visitedRelations = new Set<string>()
  const visited = new Set<string>()
  const visitedSources = new Set<string>()
  // An empire slice narrows the sources too: only those peoples' meta-annals get passes (the game would reinforce every people the entries were known to).
  const sliceEmpires = slices.flatMap((s) => (s.kind === 'empire' ? s.empires.map((id) => `empire:${id}`) : []))
  let status: RunSummary['status'] = 'done'
  const sliceTurns = slice ? [...new Set(state.game.chronicle.filter((e) => slice.includes(e.seq)).map((e) => e.turn))].sort((a, b) => a - b) : null
  // A recipe run by empire action: a pass per action (Translate's split), each told through `only` (the slice's events, else every told event), in order.
  // The run's last period: the slice's, else the record's. A looking-back relations pass tells a rivalry still at peace there as a story of peace.
  const lastRunTurn = sliceTurns?.at(-1) ?? Math.max(0, ...state.game.chronicle.map((e) => e.turn))
  const byAction = recipe.each === 'action' ? actionPasses(state, slice ?? prepared.story.map((s) => s.seq)) : null

  // Frames of a period in parallel (frameBrief.periodStart, off by default): each Frame is built from the period as it began, so all of a period's Frames are asked at once, then each Tell in order finds its Frame's reply kept.
  const frameAt = recipe.steps.findIndex((s) => s.use === 'frameBrief')
  const frameCall = frameAt < 0 ? -1 : recipe.steps.findIndex((s, k) => k > frameAt && s.kind === 'llm')
  const periodFrames = Boolean(byAction && frameCall >= 0 && effectiveOptions('frameBrief', recipe.steps[frameAt].options, runApi(config).stepOptions).periodStart)
  let periodTurn = -1
  let periodState = state

  /** The i-th annals pass on the state `st`: its folder and context, or null past the last. */
  const annalsPass = (i: number, st: GameState) => {
    const only = byAction ? (byAction[i]?.only ?? null) : sliceTurns ? (i < sliceTurns.length ? slice!.filter((seq) => st.game.chronicle.find((e) => e.seq === seq)!.turn === sliceTurns[i]) : null) : undefined
    if (only === null) return null
    // The engine's request, with every seeded roll that put words in it (rolls.json: what was chosen, from what).
    const { result: built, rolls } = recordRolls(() => annalsRequest(st, { feed, ...(only ? { only } : {}) }))
    if (!built) return null
    let request = built
    const through = (request.context as { through: number }).through
    const turn = st.game.chronicle.find((e) => e.seq === through)!.turn
    const folder = byAction ? `turn-${pad(turn)}-${byAction[i].actor ?? 'world'}` : `turn-${pad(turn)}`
    const pass = `2-annals/${folder}`
    const from = annalsThrough(st)
    const events = (only ?? st.game.chronicle.filter((e) => e.seq > from && e.seq <= through).map((e) => e.seq)).filter((seq) => prepared.story.some((s) => s.seq === seq))
    // A hindsight relations recipe gives the annals each war's cause, for one plain line (Lior's notes, 11 Dec 2026, section 3); the live one gives them nothing.
    if (relationsRecipe?.annalsCause) {
      const causes = recordRolls(() => annalsCauseSection(st, turn, lastRunTurn, events))
      rolls.push(...causes.rolls)
      if (causes.result) request = { ...request, prompt: `${request.prompt.trimEnd()}\n\n${causes.result}` }
    }
    const ctx: PassContext = { pass, turn, through, state: st, feed, ...(only ? { only } : {}), playerId, request, rolls, events, lastTurn: lastRunTurn, ...(byAction ? { periodState } : {}) }
    return { folder, pass, pdir: join(dir, pass), turn, ctx }
  }

  for (let i = 0; config.maxSteps === undefined || i < config.maxSteps; i++) {
    if (byAction?.[i] && byAction[i].turn !== periodTurn) {
      periodTurn = byAction[i].turn
      periodState = state
      if (periodFrames) {
        // Every pass of the period up to its Frame call, at once (one batch with the batch writer); the passes then run in order as always.
        const ahead: number[] = []
        for (let j = i; byAction[j]?.turn === periodTurn && (config.maxSteps === undefined || j < config.maxSteps); j++) ahead.push(j)
        if (ahead.length > 1) {
          log(`Period ${periodTurn}: asking its ${ahead.length} Frames at once (Frames of a period in parallel).`)
          await Promise.all(ahead.map((j) => {
            const p = annalsPass(j, state)
            return p ? runPass(recipe, p.pdir, p.ctx, writer, runApi(config), log, { until: frameCall }) : null
          }))
        }
      }
    }
    const next = annalsPass(i, state)
    if (!next) break
    const { folder, pdir, turn, ctx } = next
    visited.add(folder)

    const r = await runPass(recipe, pdir, ctx, writer, runApi(config), log)
    state = r.state
    const record = r.record
    const { ended, why } = r
    const checks = record.checks
    const metrics = record.metrics
    passes.push(record)
    if (ended) {
      status = ended
      if (ended === 'failed') log(`Turn ${turn}: failed: ${why} Edit the reply.md of a step in ${pdir} and resume.`)
      break
    }
    log(`Turn ${turn}: ${record.status}, ${checks?.entries ?? 0} entries${metrics?.usd != null ? `, $${metrics.usd.toFixed(4)}` : ''}${checks?.problems.length ? `, ${checks.problems.length} problems` : ''}.`)

    // The relations, once the turn's annals are all kept (a run by empire action has several passes a turn): one pass for the turn, before its sources.
    const turnOf = (seq: number) => state.game.chronicle.find((e) => e.seq === seq)?.turn
    const turnDone = !prepared.story.some((s) => turnOf(s.seq) === turn && s.seq > annalsThrough(state) && (!slice || slice.includes(s.seq)))
    const due = !relationsRecipe ? 0 : relationsRecipe.mode === 'hindsight' ? threadsDue(state, turn, lastRunTurn).length : relationCues(state, turn, { leadUp }).length
    if (relationsRecipe && turnDone && !visitedRelations.has(`turn-${pad(turn)}`) && due) {
      const rpass = `2-relations/turn-${pad(turn)}`
      visitedRelations.add(`turn-${pad(turn)}`)
      const rr = await runPass(relationsRecipe, join(dir, rpass), { ...ctx, pass: rpass, state, ...(leadUp ? { leadUp } : {}) }, writer, runApi(config), log)
      state = rr.state
      relationPasses.push(rr.record)
      if (rr.ended) {
        status = rr.ended
        if (rr.ended === 'failed') log(`Turn ${turn} relations: failed: ${rr.why} Edit the reply.md of a step in ${join(dir, rpass)} and resume.`)
        break
      }
      const c = rr.record.relations
      log(`Turn ${turn} relations: ${rr.record.status}, ${c?.entries ?? 0} entries (${Object.entries(c?.phases ?? {}).map(([k, n]) => `${n} ${k}`).join(', ')})${rr.record.metrics?.usd != null ? `, $${rr.record.metrics.usd.toFixed(4)}` : ''}${c?.problems.length ? `, ${c.problems.length} problems` : ''}.`)
    }

    // Stage 3, as the game does after a round's annals: each subject with a first pass due (one turn late), one at a time.
    if (!sourcesRecipe) continue
    for (let guard = 0; guard < 50; guard++) {
      const subject = sourcesDue(state).find((x) => nextPass(state, x)?.layer === 1 && (!sliceEmpires.length || sliceEmpires.includes(x)) && !visitedSources.has(`turn-${pad(turn)}/${slug(x)}`))
      if (!subject) break
      const spass = `3-sources/turn-${pad(turn)}/${slug(subject)}`
      visitedSources.add(`turn-${pad(turn)}/${slug(subject)}`)
      const sr = await runPass(sourcesRecipe, join(dir, spass), { ...ctx, pass: spass, subject, state }, writer, runApi(config), log)
      state = sr.state
      sourcePasses.push(sr.record)
      if (sr.ended) {
        status = sr.ended
        if (sr.ended === 'failed') log(`Turn ${turn} sources for ${subject}: failed: ${sr.why} Edit the reply.md of a step in ${join(dir, spass)} and resume.`)
        break
      }
      const c = sr.record.sources
      log(`Turn ${turn} sources for ${subject}: ${sr.record.status}, ${c?.sources ?? 0} sources kept of ${(c?.sources ?? 0) + (c?.rejected ?? 0)}, ${c?.points ?? 0} critique points${sr.record.metrics?.usd != null ? `, $${sr.record.metrics.usd.toFixed(4)}` : ''}.`)
    }
    if (status !== 'done') break
  }

  // Stage 4, the formats: once the annals (and sources) are all kept, each format from the state they left; none feeds another.
  const annalsDone = status === 'done'
  const formatPasses: StepRecord[] = []
  const visitedFormats = new Set<string>()
  const formatTexts: { pass: string; recipe: string; text: string | null; why?: string }[] = []
  if (status === 'done') {
    const lastTurn = Math.max(0, ...passes.map((p) => p.turn))
    // Every format at once (one batch with the batch writer): none reads another, each starts from the state the annals left.
    const asked = (config.formats ?? []).map((f) => {
      const recipe = formatRecipes[f.recipe]
      const kind = recipe.each as FormatKind
      const fpass = formatPass(kind, f.about)
      visitedFormats.add(fpass)
      const fctx: PassContext = { pass: fpass, turn: lastTurn, through: annalsThrough(state), state, feed, playerId, request: { kind: 'format', system: '', prompt: '', context: {} } as unknown as PassContext['request'], rolls: [], events: [], format: { kind, recipe: f.recipe, ...(f.about ? { about: f.about } : {}) }, sliceEmpires }
      return { f, fpass, run: runPass(recipe, join(dir, fpass), fctx, writer, runApi(config), log) }
    })
    if (asked.length > 1) log(`Formats: ${asked.length} made at once.`)
    // Kept in the order the run names them, whatever order they finish in.
    const ran = await Promise.all(asked.map((a) => a.run))
    for (const [k, { f, fpass }] of asked.entries()) {
      const fr = ran[k]
      formatPasses.push(fr.record)
      formatTexts.push({ pass: fpass, recipe: f.recipe, text: fr.ended ? null : readText(join(dir, fpass, fr.record.chain!.at(-1)!.folder, 'result.md')), ...(fr.why ? { why: fr.why } : {}) })
      if (fr.ended) {
        // A format that waits or fails stops only itself: the others don't read it.
        if (fr.ended === 'failed') log(`Format ${formatText(f)}: failed: ${fr.why} Edit the reply.md of a step in ${join(dir, fpass)} and resume.`)
        if (status === 'done') status = fr.ended
        continue
      }
      const c = fr.record.format
      log(`Format ${formatText(f)}: ${fr.record.status}, "${c?.title ?? ''}", ${c?.words ?? 0} words from ${c?.material.entries ?? 0} entries and ${c?.material.sources ?? 0} sources${fr.record.metrics?.usd != null ? `, $${fr.record.metrics.usd.toFixed(4)}` : ''}${c?.problems.length ? `, ${c.problems.length} problems` : ''}.`)
    }
  }

  // Passes a finished run no longer has (a slice or the code changed) are old: removed.
  if (annalsDone) for (const f of passFolders(dir)) if (!visited.has(f)) rmSync(join(dir, '2-annals', f), { recursive: true, force: true })
  if (annalsDone) for (const t of subfolders(join(dir, '3-sources'))) for (const x of subfolders(join(dir, '3-sources', t))) if (!visitedSources.has(`${t}/${x}`)) rmSync(join(dir, '3-sources', t, x), { recursive: true, force: true })
  if (status === 'done') for (const k of subfolders(join(dir, '4-formats'))) for (const x of subfolders(join(dir, '4-formats', k))) if (!visitedFormats.has(`4-formats/${k}/${x}`)) rmSync(join(dir, '4-formats', k, x), { recursive: true, force: true })
  if (annalsDone) for (const t of subfolders(join(dir, '2-relations'))) if (!visitedRelations.has(t)) rmSync(join(dir, '2-relations', t), { recursive: true, force: true })
  if (relationsRecipe) writeText(join(dir, 'relations.md'), relationsMarkdown(state))
  if (sourcesRecipe) writeText(join(dir, 'sources.md'), sourcesMarkdownAll(state))
  if (config.formats?.length) writeText(join(dir, 'formats.md'), formatsMarkdownAll(formatTexts))
  writeText(join(dir, 'annals.md'), `# Annals\n\n${(state.game.annals ?? []).map(entryMarkdown).join('\n')}`)
  writeText(join(dir, 'ledger.md'), annalsLedger(state))
  const summary = { ...summarize(runs, id, status, sliceLabel(slices), passes, state, sourcePasses, formatPasses, relationPasses), recipe: recipe.name, ...(relationsRecipe ? { relationsRecipe: relationsRecipe.name, relationPasses } : {}), ...(sourcesRecipe ? { sourcesRecipe: sourcesRecipe.name, sourcePasses } : {}), ...(formatPasses.length ? { formatPasses } : {}) }
  writeJson(join(dir, 'summary.json'), summary)
  writeText(join(dir, 'summary.md'), summaryMarkdown(config.label, summary))
  return summary
}

/** A witnesses run's summary (summary.json, summary.md): its periods, accounts and histories, cost over every call. */
function finishWitnesses(runs: string, id: string, label: string, recipe: Recipe, slice: string, w: Awaited<ReturnType<typeof runWitnesses>>): RunSummary {
  const metrics = w.steps.map((s) => s.metrics).filter((m): m is CallMetrics => m !== null)
  const summary: RunSummary = {
    id,
    status: w.status,
    guide: ANNALS_GUIDE_VERSION,
    recipe: recipe.name,
    slice,
    steps: w.steps,
    totals: {
      steps: w.steps.length,
      entries: w.accounts,
      usd: metrics.length && metrics.every((m) => m.usd !== null) ? Math.round(metrics.reduce((t, m) => t + m.usd!, 0) * 10000) / 10000 : metrics.length ? null : 0,
      seconds: metrics.length && metrics.every((m) => m.ms !== null) ? Math.round(metrics.reduce((t, m) => t + m.ms!, 0) / 1000) : null,
      input: metrics.reduce((t, m) => t + m.input + m.cacheRead + m.cacheWrite, 0),
      output: metrics.reduce((t, m) => t + m.output, 0),
      errors: 0,
      problems: w.steps.reduce((t, s) => t + (s.witnesses?.problems.length ?? 0), 0),
      gameWords: 0,
      estimated: metrics.some((m) => m.estimated),
      accounts: w.accounts,
      histories: w.histories,
    },
    names: [],
    reusedNames: [],
  }
  writeJson(join(runs, id, 'summary.json'), summary)
  writeText(join(runs, id, 'summary.md'), summaryMarkdown(label, summary))
  return summary
}

/**
 * The passes of a recipe run by empire action: each action's told events (of
 * `told`), in the order the actions came. The annals keep a stretch that
 * starts where they stopped, so an action whose events reach back before the
 * last event of the pass before it joins that pass (told together; only the
 * first action is framed), as the game does (periodPasses, framedPeriod.ts).
 * Without that, a period whose actions interleave (one people's events 17
 * and 20, another's 19) failed at the later one: "The annals already reach
 * event 20" (12 Dec 2026).
 */
export function actionPasses(state: GameState, told: number[]): { turn: number; actor: string | null; only: number[] }[] {
  const keep = new Set(told)
  const turns = [...new Set(state.game.chronicle.filter((e) => keep.has(e.seq)).map((e) => e.turn))].sort((a, b) => a - b)
  return turns.flatMap((t) => {
    const out: { turn: number; actor: string | null; only: number[] }[] = []
    for (const a of empireActions(state.game.chronicle.filter((e) => e.turn === t && e.text && !UNTOLD_KINDS.has(e.kind)))) {
      const only = a.events.filter((s) => keep.has(s))
      if (!only.length) continue
      const last = out.at(-1)
      if (last && Math.min(...only) < Math.max(...last.only)) last.only = [...last.only, ...only].sort((x, y) => x - y)
      else out.push({ turn: t, actor: a.actor, only })
    }
    return out
  })
}

/** A subject's folder name: `empire:e69` -> `empire-e69`. */
export const slug = (subject: string) => subject.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase()

/** Every source the run kept, by subject, as one readable file (sources.md). */
function sourcesMarkdownAll(state: GameState): string {
  const out = ['# Sources', '']
  const all = state.game.annalSources ?? []
  if (!all.length) out.push('_None kept yet._')
  for (const x of all) out.push(`## ${x.id} · ${x.subject} · ${x.kind} · ${x.confidence}`, '', `_${x.voice}; reads with ${x.attachesTo.join(', ')}; device: ${x.device || 'none named'}_`, '', x.text, '')
  return out.join('\n') + '\n'
}

function summarize(runs: string, id: string, status: RunSummary['status'], slice: string, steps: StepRecord[], state: GameState, sourcePasses: StepRecord[] = [], formatPasses: StepRecord[] = [], relationPasses: StepRecord[] = []): RunSummary {
  const annalsKept = steps.filter((s) => s.checks)
  // Cost and time cover every pass that ran, annals, sources and formats alike.
  const kept = [...annalsKept, ...relationPasses.filter((s) => s.relations && !s.relations.errors.length), ...sourcePasses.filter((s) => s.sources), ...formatPasses.filter((s) => s.format && !s.format.errors.length)]
  const money = kept.map((s) => s.metrics?.usd ?? null)
  const secs = kept.map((s) => s.metrics?.ms ?? null)
  const names = ledgerNames(annalsLedger(state))
  const config = runConfig(runs, id)
  const others = new Map<string, string[]>()
  for (const other of listRuns(runs)) {
    if (other === id || runConfig(runs, other).gameHash !== config.gameHash) continue
    for (const n of readJson<RunSummary>(join(runs, other, 'summary.json'))?.names ?? []) others.set(n, [...(others.get(n) ?? []), other])
  }
  return {
    id,
    status,
    guide: ANNALS_GUIDE_VERSION,
    slice,
    steps,
    totals: {
      steps: annalsKept.length,
      entries: annalsKept.reduce((t, s) => t + (s.checks?.entries ?? 0), 0),
      usd: money.length && money.every((m) => m !== null) ? Math.round(money.reduce((t, m) => t! + m!, 0)! * 10000) / 10000 : null,
      seconds: secs.length && secs.every((m) => m !== null) ? Math.round(secs.reduce((t, m) => t! + m!, 0)! / 1000) : null,
      input: kept.reduce((t, s) => t + (s.metrics?.input ?? 0) + (s.metrics?.cacheRead ?? 0) + (s.metrics?.cacheWrite ?? 0), 0),
      output: kept.reduce((t, s) => t + (s.metrics?.output ?? 0), 0),
      errors: steps.reduce((t, s) => t + (s.checks?.errors.length ?? 0), 0),
      problems: annalsKept.reduce((t, s) => t + (s.checks?.problems.length ?? 0), 0),
      gameWords: annalsKept.reduce((t, s) => t + (s.checks?.gameWords.length ?? 0) + (s.checks?.pipelineWords?.length ?? 0), 0),
      estimated: kept.some((s) => s.metrics?.estimated),
      ...(relationPasses.length ? { relations: relationPasses.reduce((t, s) => t + (s.relations?.entries ?? 0), 0) } : {}),
      ...(sourcePasses.length ? { sources: sourcePasses.reduce((t, s) => t + (s.sources?.sources ?? 0), 0) } : {}),
      ...(formatPasses.length ? { formats: formatPasses.filter((s) => s.format && !s.format.errors.length).length } : {}),
    },
    names,
    reusedNames: names.filter((n) => others.has(n)).map((n) => ({ name: n, runs: others.get(n)! })),
  }
}

const money = (n: number | null | undefined) => (n == null ? '–' : `$${n.toFixed(4)}`)
const num = (n: number | null | undefined) => (n == null ? '–' : n.toLocaleString('en'))

export function summaryMarkdown(label: string, s: RunSummary): string {
  const t = s.totals
  const out = [`# ${label}`, '', `Run \`${s.id}\` · ${s.status} · recipe: ${s.recipe ?? GAME_RECIPE} · slice: ${s.slice} · annals guide ${s.guide}`, '']
  out.push(`**Totals:** ${t.steps} steps, ${t.entries} entries, ${money(t.usd)}, ${t.seconds ?? '–'} s, ${num(t.input)} tokens in, ${num(t.output)} out${t.estimated ? ' (some counted from pasted text)' : ''}; ${t.errors} errors, ${t.problems} problems, ${t.gameWords} entries with game words.`, '')
  out.push('| Step | Status | Entries | Events told | Brief tokens | In | Out | Cost | Seconds | Words/entry | Repeated 6-grams | Worn phrases | Problems | Game words | New names |', '| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |')
  for (const st of s.steps) {
    const c = st.checks
    const m = st.metrics
    out.push(`| ${st.step} | ${st.status} | ${c?.entries ?? '–'} | ${c ? `${c.eventsTold}/${c.eventsInStep}` : '–'} | ${num(st.briefTokens)} | ${num(m ? m.input + m.cacheRead + m.cacheWrite : null)}${m?.estimated ? '~' : ''} | ${num(m?.output)}${m?.estimated ? '~' : ''} | ${money(m?.usd)} | ${m?.ms != null ? Math.round(m.ms / 1000) : '–'} | ${c?.wordsPerEntry ?? '–'} | ${c ? `${c.repeated6gramPct}%` : '–'} | ${c?.wornPhrases?.length ?? '–'} | ${c ? c.problems.length + c.errors.length : '–'} | ${c ? c.gameWords.length + (c.pipelineWords?.length ?? 0) : '–'} | ${c?.newNames.length ?? '–'} |`)
  }
  if (s.steps.some((st) => st.witnesses)) {
    out.push('', `## Witnesses (recipe ${s.recipe})`, '', `${t.accounts ?? 0} accounts, ${t.histories ?? 0} histories (witnesses.md, histories.md).`, '', '| Period | Status | Accounts | Words/account | Records lost by the end | Histories | Problems | Warnings | Cost |', '| --- | --- | --- | --- | --- | --- | --- | --- | --- |')
    for (const st of s.steps) {
      const w = st.witnesses
      out.push(`| ${st.step} | ${st.status} | ${w?.accounts ?? '–'} | ${w?.wordsPerAccount ?? '–'} | ${w?.lost ?? '–'} | ${w?.histories ?? '–'} | ${w?.problems.length ?? '–'} | ${w?.warnings.length ?? '–'} | ${money(st.metrics?.usd)} |`)
    }
  }
  if (s.relationPasses?.length) {
    out.push('', `## Relations (recipe ${s.relationsRecipe})`, '', `${t.relations ?? 0} entries kept.`, '', '| Pass | Status | Entries | Phases | Words/entry | Problems | Cost |', '| --- | --- | --- | --- | --- | --- | --- |')
    for (const st of s.relationPasses) {
      const c = st.relations
      out.push(`| ${st.step} | ${st.status} | ${c?.entries ?? '–'} | ${c ? Object.entries(c.phases).map(([k, n]) => `${n} ${k}`).join(', ') : '–'} | ${c?.wordsPerEntry ?? '–'} | ${c ? c.problems.length + c.errors.length : '–'} | ${money(st.metrics?.usd)} |`)
    }
  }
  if (s.sourcePasses?.length) {
    out.push('', `## Sources (stage 3, recipe ${s.sourcesRecipe})`, '', `${t.sources ?? 0} sources kept.`, '', '| Pass | Status | Critique points | Kept | Rejected | Unanswered | Words/source | Problems | Cost |', '| --- | --- | --- | --- | --- | --- | --- | --- | --- |')
    for (const st of s.sourcePasses) {
      const c = st.sources
      out.push(`| ${st.step} | ${st.status} | ${c?.points ?? '–'} | ${c?.sources ?? '–'} | ${c?.rejected ?? '–'} | ${c?.unanswered.length ?? '–'} | ${c?.wordsPerSource ?? '–'} | ${c ? c.problems.length + c.errors.length : '–'} | ${money(st.metrics?.usd)} |`)
    }
  }
  if (s.formatPasses?.length) {
    out.push('', s.formatPasses[0].step.startsWith('4-formats/storyline/') ? '## Storylines (threads.md, storylines.md)' : '## Formats (stage 4)', '', `${t.formats ?? 0} kept of ${s.formatPasses.length}.`, '', '| Format | Recipe | Status | Title | About | Words | Entries / sources given | Referenced | Problems | Cost |', '| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |')
    for (const st of s.formatPasses) {
      const c = st.format
      out.push(`| ${st.step} | ${st.recipe ?? '–'} | ${st.status} | ${c?.title.replace(/\|/g, '/') || '–'} | ${c?.about.replace(/\|/g, '/') ?? '–'} | ${c?.words ?? '–'} | ${c ? `${c.material.entries} / ${c.material.sources}` : '–'} | ${c?.references ?? '–'} | ${c ? c.problems.length + c.errors.length + c.gameWords.length : '–'} | ${money(st.metrics?.usd)} |`)
    }
  }
  const waiting = [...s.steps, ...(s.sourcePasses ?? []), ...(s.formatPasses ?? [])].find((st) => st.status === 'waiting' || st.status === 'failed')
  if (waiting) out.push('', `**${waiting.status === 'waiting' ? 'Waiting' : 'Failed'} at ${waiting.step}:** ${waiting.why ?? ''}`)
  if (s.reusedNames.length) out.push('', `**Names also minted in earlier runs of this game:** ${s.reusedNames.map((n) => `${n.name} (${n.runs.length})`).join(', ')}`)
  out.push('', '`~` = counted from the text (a pasted reply), not reported by the API.', '')
  return out.join('\n')
}

