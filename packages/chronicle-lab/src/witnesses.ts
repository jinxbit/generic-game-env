// The witnesses-and-compilers run (recipe `witnesses`, stage "witnesses"):
// the chronicle told by people who lived it, then gathered into histories
// (Lior, 13 Dec 2026; the engine side is packages/seven-ages/src/
// chronicleWitnesses.ts, which says why). It takes the annals' place: a run
// with this recipe writes no annals.
//
// After Translate (stage 1, the engine story), period by period:
//   plan      the engine's plan (no AI): 2-witnesses/turn-03/plan.json, and
//             plan.md to read. plan.json is yours to edit: the run keeps an
//             edited plan (it differs from plan.engine.json, what the engine
//             made last) and writes again only what reads the entries you
//             changed (their prompts change; every other reply is reused).
//   culture   a culture sheet per people and age, cached across periods
//             (2-witnesses/cultures/e20-age-1/).
//   setting   the author of each account (2-witnesses/turn-03/w03-02/1-setting/).
//   frame     the annals' Frame, once per action a planned account needs it
//             for (2-witnesses/turn-03/frames/e36-30/).
//   witness   the account itself (…/w03-02/2-witness/).
//   then, for each history due after the period (a people's fall, an age's
//   end, the game's end), in 2-witnesses/compile/fall-e20/:
//   compile-setting  the compiler (1-setting/)
//   compile   the history (2-compile/)
//   names     the names it fixes, for later witnesses' name sheet, and
//             where it strays from the skeleton: warnings only (3-names/).
// Calls of one phase go out at once (one batch with the batch writer). Every
// llm call is an llm step as in any recipe (run.ts runLlm): reused while its
// prompt is the same, asked again when it changes, its reply.md editable.
// The readable whole: witnesses.md (plans and accounts), histories.md,
// names.md at the top of the run, rewritten after every period, and the
// lab's summary with them (onPeriod), so a run still going shows what is back.
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { accountChecks, aRole, calendar, checkWitnessPlan, compileBrief, compileMaterial, compileSettingBrief, cultureBrief, frameBrief, frameKey, FRAME_SYSTEM, recordsAsOf, gameWords, nameSheet, namesBrief, parseFrameReply, parseNamesReply, planMarkdown, settingBrief, settingLine, witnessBrief, witnessPlan, worldAge, yearText, yearWarnings, ACCOUNTS_FEWER, ACCOUNTS_MORE, ACCOUNTS_PER_PERIOD, type CompileTrigger, type GameState, type KeptName, type NarrativeFeed, type ParsedFrame, type WitnessEntry, type WitnessPlan } from '@game-platform/seven-ages/lab'
import type { StoryEvent } from './game.ts'
import { addMetrics, type Writer } from './writers.ts'
import type { CallMetrics } from './metrics.ts'
import type { Recipe, StepDef } from './recipe.ts'
import { readJson, readText, writeJson, writeText } from './store.ts'
import { effectiveOptions, type PassContext } from './transforms.ts'
import type { RunApi, RunLlm, RunSummary, StepRecord } from './run.ts'

/** A period's checks, for the run summary. */
export interface WitnessChecks {
  accounts: number
  wordsPerAccount: number
  /** Accounts whose record is lost or known only as once told by the end. */
  lost: number
  histories: number
  names: number
  problems: string[]
  warnings: string[]
}

const pad = (n: number) => String(n).padStart(2, '0')

/** The plan's options: the recipe's, then the run's switches (fewer, more, twoSides). */
export function planOptions(recipe: Recipe, stepOptions: Record<string, boolean> | undefined): { accounts: number; twoSides: boolean } {
  const def = recipe.steps.find((s) => s.name === 'plan')
  const o = effectiveOptions('witnessPlan', def?.options, stepOptions)
  const accounts = o.fewer ? ACCOUNTS_FEWER : o.more ? ACCOUNTS_MORE : typeof o.accounts === 'number' ? o.accounts : ACCOUNTS_PER_PERIOD
  return { accounts, twoSides: Boolean(o.twoSides) }
}

/**
 * The period's plan: the engine's, unless plan.json was edited since the
 * engine last wrote it (it differs from plan.engine.json), then the edited
 * one, checked. plan.md always shows the plan used.
 */
export function resolvePlan(state: GameState, pdir: string, engine: WitnessPlan, years: string, earlier: WitnessPlan[] = []): { plan: WitnessPlan; edited: boolean } {
  const file = join(pdir, 'plan.json')
  const engineFile = join(pdir, 'plan.engine.json')
  const mine = readText(file)
  const lastEngine = readText(engineFile)
  const fresh = JSON.stringify(engine, null, 2) + '\n'
  let plan = engine
  let edited = false
  if (mine !== null && lastEngine !== null && mine !== lastEngine) {
    plan = checkWitnessPlan(state, JSON.parse(mine), engine.turn)
    edited = true
  }
  writeText(engineFile, fresh)
  if (!edited) writeText(file, fresh)
  writeText(join(pdir, 'plan.md'), planMarkdown(state, plan, years, earlier))
  return { plan, edited }
}

/** A step's reply as kept (the fixed one when it had a fix round). */
const replyOf = (sdir: string) => readText(join(sdir, 'reply.fixed.md')) ?? readText(join(sdir, 'reply.md')) ?? ''

export interface WitnessRunInput {
  dir: string
  recipe: Recipe
  writer: Writer
  api: RunApi
  runLlm: RunLlm
  state: GameState
  feed: NarrativeFeed
  story: StoryEvent[]
  playerId: string
  maxSteps?: number
  log: (line: string) => void
  /** Called after each period, with the run so far: the lab writes its summary, so a run in progress shows what came back. */
  onPeriod?: (sofar: { steps: StepRecord[]; accounts: number; histories: number }) => void
}

/** Runs (or resumes) the witnesses: every period in order, each phase's calls at once. */
export async function runWitnesses(o: WitnessRunInput): Promise<{ status: RunSummary['status']; steps: StepRecord[]; accounts: number; histories: number }> {
  const { dir, recipe, state, feed, log } = o
  const told = o.story.filter((s) => s.inSlice).map((s) => s.seq)
  const toldText = new Map(o.story.map((s) => [s.seq, s.text]))
  const turns = [...new Set(o.story.filter((s) => s.inSlice).map((s) => s.turn))].sort((a, b) => a - b).slice(0, o.maxSteps ?? Infinity)
  const lastTurn = turns.at(-1) ?? 0
  const spans = calendar(state.gameId, feed.records, Math.max(lastTurn, 1))
  const years = (t: number) => {
    const s = spans.find((x) => x.turn === t)
    return s ? `c. ${yearText(s.from)} to c. ${yearText(s.to)}` : ''
  }
  const step = (name: string): StepDef => {
    const def = recipe.steps.find((s) => s.name === name)
    if (!def) throw new Error(`The witnesses recipe has no step "${name}".`)
    return def
  }
  const opts = planOptions(recipe, o.api.stepOptions)
  const plans: WitnessPlan[] = []
  const accountText = new Map<string, string>()
  const settingText = new Map<string, string>()
  const cultures = new Map<string, string>()
  const kept: KeptName[] = []
  const records: StepRecord[] = []
  let status: RunSummary['status'] = 'done'
  let histories = 0

  // The readable whole, rewritten after every period (not only at the end), so a run still going shows
  // the accounts and histories already back: a whole-game batch run takes an hour (13 Dec 2026).
  const readable = () => {
    writeText(join(dir, 'witnesses.md'), witnessesMarkdown(state, plans.map((p) => ({ ...p, entries: recordsAsOf(state, p.entries, plans.at(-1)?.turn ?? p.turn) })), years, accountText, settingText))
    writeText(join(dir, 'histories.md'), historiesMarkdown(dir, plans.flatMap((p) => p.compiles)))
    writeText(join(dir, 'names.md'), ['# Names the histories fixed', '', ...(kept.length ? kept.map((k) => `- **${k.name}** (${k.kind}, from ${k.from}): ${k.note}`) : ['_None yet._']), ''].join('\n'))
  }

  for (const turn of turns) {
    const pass = `2-witnesses/turn-${pad(turn)}`
    const pdir = join(dir, pass)
    const ctxBase: PassContext = { pass, turn, through: 0, state, feed, playerId: o.playerId, request: { kind: 'witnesses', system: '', prompt: '', context: {} } as unknown as PassContext['request'], rolls: [], events: told.filter((s) => state.game.chronicle.find((e) => e.seq === s)?.turn === turn) }
    const { plan, edited } = resolvePlan(state, pdir, witnessPlan(state, turn, { ...opts, told, lastTurn }, plans), years(turn), plans)
    plans.push(plan)
    log(`Period ${turn}: ${plan.entries.length} accounts planned${edited ? ' (your edited plan.json)' : ''}${plan.compiles.length ? `; then ${plan.compiles.map((c) => c.title).join(', ')}` : ''}.`)
    let metrics: CallMetrics | null = null
    const problems: string[] = []
    const warnings: string[] = []
    let stop: 'waiting' | 'failed' | null = null
    const call = async (name: string, sdir: string, label: string, brief: { prompt: string; system: string }, ctx: PassContext = ctxBase): Promise<string | null> => {
      const r = await o.runLlm(step(name), sdir, `${sdir.slice(dir.length + 1)}`, [{ text: brief.prompt, system: brief.system }], new Map(), { ...ctx, pass: `${pass} ${label}` }, o.writer, o.api, `${recipe.name}/${name}`, log)
      if (r.record.metrics) metrics = metrics ? addMetrics(metrics, r.record.metrics) : r.record.metrics
      if (r.kind !== 'done') {
        stop = stop === 'failed' ? 'failed' : r.kind
        return null
      }
      return r.output.text
    }

    // Culture sheets: one per people and age, kept across periods.
    const ageNow = worldAge(state, turn)
    const peoples = [...new Set(plan.entries.map((e) => e.people))]
    await Promise.all(peoples.map(async (p) => {
      const key = `${p}-age-${ageNow}`
      if (cultures.has(key)) return
      const text = await call('culture', join(dir, '2-witnesses', 'cultures', key), `culture ${key}`, cultureBrief(state, p, ageNow))
      if (text !== null) cultures.set(key, text)
    }))
    if (stop) {
      records.push(record(pass, turn, stop, metrics, plan, 0, problems, warnings))
      status = stop
      break
    }
    const cultureOf = (p: string) => cultures.get(`${p}-age-${ageNow}`) ?? ''

    // Settings and Frames at once: neither reads the other.
    const frames = new Map<string, ParsedFrame | null>()
    const frameOnly = new Map<string, number[]>()
    for (const e of plan.entries) {
      const k = frameKey(e)
      if (k && e.frame !== 'none' && e.frameEvents) frameOnly.set(k, e.frameEvents)
    }
    await Promise.all([
      ...plan.entries.map(async (e) => {
        const text = await call('setting', join(pdir, e.id, '1-setting'), `${e.id} setting`, settingBrief(state, e, { culture: cultureOf(e.people), years: years(turn), told: toldText, ...(e.continues && settingText.has(e.continues) ? { earlier: settingText.get(e.continues) } : {}) }))
        if (text !== null) settingText.set(e.id, text)
      }),
      ...[...frameOnly].map(async ([k, only]) => {
        const brief = frameBrief(state, { only, feed, noHindsight: true })
        if (!brief) return frames.set(k, null)
        const text = await call('frame', join(pdir, 'frames', k), `frame ${k}`, { prompt: brief.prompt, system: frameSystem(recipe) }, { ...ctxBase, only })
        if (text === null) return
        const parsed = parseFrameReply(text, state, { only, feed, noHindsight: true })
        if (parsed.errors.length) problems.push(`frame ${k}: ${parsed.errors.join(' ')} (its accounts get no reasons)`)
        frames.set(k, parsed.errors.length ? null : parsed)
      }),
    ])
    if (stop) {
      records.push(record(pass, turn, stop, metrics, plan, 0, problems, warnings))
      status = stop
      break
    }

    // The accounts, at once: a series reads only its author's earlier periods.
    const names = nameSheet(state, turn, years, kept)
    writeText(join(pdir, 'names.md'), names + '\n')
    let words = 0
    await Promise.all(plan.entries.map(async (e) => {
      const earlier = plans.flatMap((p) => p.entries).filter((x) => x.author === e.author && x.turn < turn && accountText.has(x.id)).map((x) => ({ id: x.id, text: accountText.get(x.id)! }))
      const k = frameKey(e)
      const text = await call('witness', join(pdir, e.id, '2-witness'), `${e.id} witness`, witnessBrief(state, e, { setting: settingText.get(e.id) ?? '', culture: cultureOf(e.people), names, years: years(turn), told: toldText, frame: k ? (frames.get(k) ?? null) : null, earlier }))
      if (text === null) return
      accountText.set(e.id, text)
      const c = accountChecks(text, gameWords)
      words += c.words
      writeJson(join(pdir, e.id, 'checks.json'), c)
      for (const p of c.problems) problems.push(`${e.id}: ${p}`)
    }))
    if (stop) {
      records.push(record(pass, turn, stop, metrics, plan, words, problems, warnings))
      status = stop
      break
    }

    // The histories due after this period: the compiler's setting, the history, then its names and check.
    await Promise.all(plan.compiles.map(async (t) => {
      const cdir = join(dir, '2-witnesses', 'compile', t.id)
      const span = spans.find((s) => s.turn === t.turn)
      const setting = await call('compile-setting', join(cdir, '1-setting'), `${t.id} setting`, compileSettingBrief(state, t, { years, endYear: span?.to ?? null }))
      if (setting === null) return
      const m = compileMaterial(state, t, plans)
      const brief = compileBrief(state, t, { setting, accounts: m.kept.filter((e) => accountText.has(e.id)).map((entry) => ({ entry, setting: settingText.get(entry.id) ?? '', text: accountText.get(entry.id)! })), onceTold: m.onceTold.map((entry) => ({ entry, setting: settingText.get(entry.id) ?? '' })), names: nameSheet(state, t.turn + 1, years, kept), years })
      writeJson(join(cdir, 'material.json'), { kept: m.kept.map((e) => e.id), onceTold: m.onceTold.map((e) => e.id), lost: m.lost.map((e) => e.id), peoples: brief.peoples })
      writeText(join(cdir, 'skeleton.md'), brief.skeleton + '\n')
      const history = await call('compile', join(cdir, '2-compile'), `${t.id} compile`, brief)
      if (history === null) return
      const check = await call('names', join(cdir, '3-names'), `${t.id} names`, namesBrief(history, brief.skeleton, nameSheet(state, t.turn + 1, years, kept)))
      if (check === null) return
      const parsed = parseNamesReply(check, t.id, t.turn)
      const first = spans.find((s) => s.turn === 1)
      const own = yearWarnings(history, first?.from ?? -4000, (span?.to ?? 0) + 100)
      const result = { names: parsed.names, warnings: [...parsed.warnings, ...own] }
      writeJson(join(cdir, 'result.json'), result)
      histories++
    }))
    // Names join the sheet in the order the run names the compiles, whatever order they finished in.
    for (const t of plan.compiles) {
      const r = readJson<{ names: KeptName[]; warnings: string[] }>(join(dir, '2-witnesses', 'compile', t.id, 'result.json'))
      if (!r || !existsSync(join(dir, '2-witnesses', 'compile', t.id, '3-names', 'step.json'))) continue
      for (const n of r.names) if (!kept.some((k) => k.name === n.name)) kept.push(n)
      for (const w of r.warnings) warnings.push(`${t.id}: ${w}`)
    }
    const rec = record(pass, turn, stop ?? 'done', metrics, plan, words, problems, warnings)
    records.push(rec)
    writeJson(join(pdir, 'pass.json'), rec)
    if (!stop && turn !== lastTurn) {
      readable()
      o.onPeriod?.({ steps: records, accounts: accountText.size, histories })
    }
    log(`Period ${turn}: ${stop ?? 'done'}, ${plan.entries.length} accounts${plan.compiles.length ? `, ${plan.compiles.length} histories` : ''}${rec.metrics?.usd != null ? `, $${rec.metrics.usd.toFixed(4)}` : ''}${problems.length ? `, ${problems.length} problems` : ''}${warnings.length ? `, ${warnings.length} warnings` : ''}.`)
    if (stop) {
      status = stop
      break
    }
  }

  readable()
  return { status, steps: records, accounts: accountText.size, histories }
}

/** Frame's system prompt: the recipe's frame step's own, else the annals' Frame's. */
function frameSystem(recipe: Recipe): string {
  return recipe.steps.find((s) => s.name === 'frame')?.system ?? FRAME_SYSTEM
}


function record(step: string, turn: number, status: StepRecord['status'] | 'done', metrics: CallMetrics | null, plan: WitnessPlan, words: number, problems: string[], warnings: string[]): StepRecord {
  const w: WitnessChecks = { accounts: plan.entries.length, wordsPerAccount: plan.entries.length ? Math.round(words / plan.entries.length) : 0, lost: plan.entries.filter((e) => e.fate !== 'kept').length, histories: plan.compiles.length, names: 0, problems, warnings }
  return { step, turn, through: 0, status: status === 'done' ? (metrics ? 'new' : 'cached') : status, briefHash: '', briefTokens: 0, metrics, checks: null, at: new Date().toISOString(), witnesses: w }
}

/** Every period's plan and accounts, as one file to read. */
export function witnessesMarkdown(state: GameState, plans: WitnessPlan[], years: (t: number) => string, accounts: Map<string, string>, settings: Map<string, string>): string {
  const out = ['# Witnesses', '', '_Each period: the accounts the plan asked for, each with its author (the setting) and the account. Records lost by the last period run are marked; a history only reads what survived when it was written._', '']
  for (const p of plans) {
    out.push(`## Period ${p.turn} (${years(p.turn)})`, '')
    for (const e of p.entries) {
      const name = settingLine(settings.get(e.id) ?? '', 'Name')
      out.push(`### ${e.id}: ${e.kind}, by ${name ? `${name}, ` : ''}${aRole(e.role)} of the ${state.game.empires[e.people]?.name ?? state.game.fallen.find((f) => f.id === e.people)?.name ?? e.people} (${e.side})`, '', `_${e.headline}${e.fate !== 'kept' ? ` · record ${e.lostWhy}` : ''}_`, '', accounts.get(e.id)?.trim() ?? '_Not written yet._', '')
    }
  }
  return out.join('\n')
}

/** Every history kept, with its warnings. */
function historiesMarkdown(dir: string, triggers: CompileTrigger[]): string {
  const out = ['# Histories', '']
  if (!triggers.length) out.push('_None due yet: a history is compiled when a people falls, an age ends, or the game ends._', '')
  for (const t of triggers) {
    const cdir = join(dir, '2-witnesses', 'compile', t.id)
    const text = readText(join(cdir, '2-compile', 'reply.fixed.md')) ?? readText(join(cdir, '2-compile', 'reply.md'))
    const r = readJson<{ warnings: string[] }>(join(cdir, 'result.json'))
    const m = readJson<{ kept: string[]; onceTold: string[]; lost: string[] }>(join(cdir, 'material.json'))
    out.push(`## ${t.title} (\`${t.id}\`, after period ${t.turn})`, '')
    if (m) out.push(`_From ${m.kept.length} surviving accounts; ${m.onceTold.length} known only as once told; ${m.lost.length} lost._`, '')
    out.push(text?.trim() ?? '_Not written yet._', '')
    if (r?.warnings.length) out.push('**Check (warnings only):**', '', ...r.warnings.map((w) => `- ${w}`), '')
  }
  return out.join('\n')
}

/** The texts a test or the run page reads back: an account's reply. */
export const accountReply = (dir: string, turn: number, id: string) => replyOf(join(dir, '2-witnesses', `turn-${pad(turn)}`, id, '2-witness'))
export const readPlan = (dir: string, turn: number) => JSON.parse(readFileSync(join(dir, '2-witnesses', `turn-${pad(turn)}`, 'plan.json'), 'utf8')) as WitnessPlan
export type { WitnessEntry }
