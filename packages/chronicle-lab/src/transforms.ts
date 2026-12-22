// The transforms a recipe's code steps call by name (recipe.ts). Each is a
// named function of the pass and the outputs the step reads, so a recipe can
// only chain code the lab knows, and every run can be replayed.
//
// The annals and sources transforms wrap the game's own code ("wrap first", design doc
// decision 5): the pass carries the game state with the run's annals and
// ledger so far, as the game does, and keepAnnals keeps a reply through the
// game's own CHRONICLE_ANNALS action, keepSources through CHRONICLE_SOURCES.
// Later, one at a time, they take their inputs explicitly.
import { applyAction } from '@game-platform/sdk'
import { unfoldingBrief, varietyBrief } from '@game-platform/seven-ages/lab'
import { grudgeProblems, grudgesFed, actionFor, frameBrief as frameBriefOf, frameFixRequest, FRAME_SYSTEM, parseFrameReply, scopeOf, scopeText, actionText, toldFixRequest, toldProblems, withFrame as withFrameOf, parseRelationsReply, parseThreadsReply, threadsBrief as threadsBriefOf, threadsFixRequest, recordRolls, relationsBrief as relationsBriefOf, relationsFixRequest, withRelations, annalsAction, annalsFixRequest, parseReasonsReply, reasonsBrief as reasonsBriefOf, reasonsFixRequest, REASONS_SYSTEM, withReasons as withReasonsOf, annalsLedger, CHRONICLE_SYSTEM, critiqueRequest, expandBrief, nextPass, parseCritiqueReply, passMeta, sourcesAction, sourcesRequest, subjectName, type AIRequest, type AnnalCritiquePoint, type AnnalSource, type GameAction, type GameState, type NarrativeFeed, type ParsedSources, type Roll } from '@game-platform/seven-ages/lab'
import { checksOf, resultMarkdown, type StepChecks } from './annalsChecks.ts'
import { ledgerNames } from './metrics.ts'
import { STORYLINE_TRANSFORMS, type StorylineContext } from './storylines.ts'
import { FORMAT_TRANSFORMS, type FormatChecks, type FormatContext } from './formats.ts'

/** What a step hands on: its text (a brief, a reply, a result), the system prompt that goes with it, and data. */
export interface Output {
  text: string
  system?: string
  data?: Record<string, unknown>
}

/**
 * One pass: for the annals, one turn (what the engine asked for); for the
 * sources, one subject's meta-annal after that turn's annals were kept
 * (`subject`). The state is what the run carries from pass to pass.
 */
export interface PassContext {
  /** The pass's folder in the run (`2-annals/turn-04`, `3-sources/turn-05/empire-e69`). */
  pass: string
  /** A sources pass: the subject whose meta-annal it reinforces (`empire:e69`). */
  subject?: string
  turn: number
  through: number
  state: GameState
  feed: NarrativeFeed
  only?: number[]
  playerId: string
  /** The engine's request for this turn (annalsRequest), and the seeded rolls that put words in it. */
  request: AIRequest
  rolls: Roll[]
  /** The pass's events that the story tells. */
  events: number[]
  /** A formats pass (stage 4): its kind and what it is about. */
  format?: FormatContext
  /** A storylines pass: its thread, cast. */
  storyline?: StorylineContext
  /** The empires an empire slice narrows the run to (`empire:e69`). */
  sliceEmpires?: string[]
  /** The run's last period (the record's, or its slice's): where a looking-back relations pass ends a rivalry that never came to war. */
  lastTurn?: number
  /** A pass of one empire action: the state at the start of its period, before any of the period's actions was kept (frameBrief.periodStart). */
  periodState?: GameState
  /** A relations pass with relationsBrief.leadUp on: keepRelations reads the reply against the same pairs the brief gave. */
  leadUp?: boolean
}

export interface TransformResult {
  output: Output
  /** Files written into the step's folder. */
  files: Record<string, string>
  /** The pass can't go on: why. */
  failed?: string
  checks?: StepChecks
  /** A kept sources pass's checks. */
  sourcesChecks?: SourcesChecks
  /** A kept relations pass's checks. */
  relationsChecks?: RelationsChecks
  /** The state carried to the next pass (a step that keeps the annals). */
  state?: GameState
  /** A kept format's checks. */
  formatChecks?: FormatChecks
  /** The engine's request this step built (a format's brief): later steps' checks read its context. */
  request?: AIRequest
}

export interface Transform {
  name: string
  /** The stage whose recipes may use it (`any`: every stage). */
  stage: 'annals' | 'relations' | 'sources' | 'formats' | 'witnesses' | 'storylines' | 'any'
  description: string
  /** Keeps a pass's result: a recipe ends with one. */
  keeps?: boolean
  run(ctx: PassContext, inputs: Output[], options: Record<string, unknown>): TransformResult
  /**
   * The switches it takes (each a boolean, off unless a recipe step's
   * `options` or the run's `stepOptions` turn it on), declared so a run can
   * switch one without a recipe of its own, and the runs page can show it
   * as an option of its own (options.ts, `opt:<transform>.<name>`).
   */
  options?: { name: string; label: string; question: string }[]
  /** For an llm step's `fixWith`: a fix request when the reply can't be kept, else null. */
  check?(ctx: PassContext, reply: string): string | null
}

const json = (v: unknown) => JSON.stringify(v, null, 2) + '\n'

const annalsBrief: Transform = {
  name: 'annalsBrief',
  stage: 'annals',
  description: "The engine's annals brief for the turn, as the game builds it (annalsRequest), with its system prompt and the rolls that put words in it. Option unfolding: true adds \"You write while it happens\" (no hindsight; what is under way has no known outcome) to its task. Option variety: true adds \"Fresh words each time\" to its register, lists the phrases the annals so far have worn out at its end, and rewords the brief's \"tracked people\" line, which leaked into the annals.",
  options: [
    { name: 'unfolding', label: 'Write while it happens', question: 'Write while it happens: no hindsight; what is under way has no known outcome.' },
    { name: 'variety', label: 'Fresh words each time', question: 'Fresh words each time: no turn of phrase the annals have already worn out (listed in the brief), and no "tracked people".' },
  ],
  run: (ctx, _inputs, options = {}) => {
    const unfolded = options.unfolding ? unfoldingBrief(ctx.request.prompt) : ctx.request.prompt
    const prompt = options.variety ? varietyBrief(unfolded, ctx.state.game.annals ?? [], { names: ledgerNames(annalsLedger(ctx.state)) }) : unfolded
    return {
    output: { text: prompt, system: ctx.request.system, data: { effort: ctx.request.effort ?? 'medium', maxTokens: ctx.request.maxTokens ?? 32000 } },
    files: {
      'output.md': prompt,
      'system.md': ctx.request.system,
      'rolls.json': json([...new Map(ctx.rolls.map((r) => [`${r.seed}|${r.chosen}`, r])).values()]),
    },
    }
  },
}

const kept = (ctx: PassContext, reply: string) => annalsAction(reply, ctx.state, ctx.through, ctx.playerId, ctx.feed, false, ctx.only)

const keepAnnals: Transform = {
  name: 'keepAnnals',
  stage: 'annals',
  description: "Reads the reply it is given as the turn's annals, checks it, and keeps its entries and ledger changes through the game's own action, as the game does.",
  keeps: true,
  check: (ctx, reply) => {
    const k = kept(ctx, reply)
    return k.ok ? null : annalsFixRequest(k.parsed)
  },
  run: (ctx, inputs): TransformResult => {
    const reply = inputs.at(-1)?.text ?? ''
    const ledgerBefore = annalsLedger(ctx.state)
    const k = kept(ctx, reply)
    if (!k.ok) {
      const checks = checksOf(k.parsed, ctx.events, ledgerBefore, ledgerBefore, ctx.state.game.annals)
      const result = resultMarkdown(ctx.pass, k.parsed, checks)
      return { output: { text: result }, files: { 'checks.json': json(checks), 'result.md': result }, failed: k.error, checks }
    }
    const applied = applyAction(ctx.state, k.action as GameAction)
    if (!applied.ok) return { output: { text: '' }, files: {}, failed: `The game refused the annals: ${applied.error}` }
    const state = applied.state as GameState
    const checks = checksOf(k.parsed, ctx.events, ledgerBefore, annalsLedger(state), ctx.state.game.annals)
    const result = resultMarkdown(ctx.pass, k.parsed, checks)
    return {
      output: { text: result, data: { entries: k.parsed.entries.length } },
      files: { 'parsed.json': json({ entries: k.parsed.entries, ledger: k.parsed.ledger }), 'checks.json': json(checks), 'result.md': result },
      checks,
      state,
    }
  },
}

/** What the checks found in a reply, as lines a later step can read. The worn phrases and pipeline words stay out: a warning on the run page only, and a later step's prompt (so its reply) stays what it was. */
export function checkLines(checks: StepChecks): string[] {
  return [
    ...checks.errors.map((e) => `- Error (the reply can't be kept): ${e}`),
    ...checks.problems.map((p) => `- Problem: ${p}`),
    ...checks.gameWords.map((g) => `- ${g.id} uses game words: ${g.words.join(', ')}`),
    ...(checks.missingEvents.length ? [`- Events not told: ${checks.missingEvents.map((n) => `#${n}`).join(', ')}`] : []),
    ...(checks.lensMismatches ?? []).map((l) => `- Lens not the engine's: ${l}`),
    ...(checks.duplicateLines ? [`- ${checks.duplicateLines} lines repeat word for word`] : []),
  ]
}

const annalsChecks: Transform = {
  name: 'annalsChecks',
  stage: 'annals',
  description: "Runs the checks keepAnnals would run on the reply it is given (canon, every event told, game words, ids, lens) without keeping anything, and hands on what they found as a list, for a later step to fix.",
  run: (ctx, inputs): TransformResult => {
    const reply = inputs.at(-1)?.text ?? ''
    const k = kept(ctx, reply)
    const ledger = annalsLedger(ctx.state)
    const checks = checksOf(k.parsed, ctx.events, ledger, k.ok ? ledger + '\n' + (k.parsed.ledger ?? '') : ledger, ctx.state.game.annals)
    const lines = checkLines(checks)
    const text = lines.length ? `The checks found:\n\n${lines.join('\n')}\n` : 'The checks found nothing to fix.\n'
    return { output: { text, data: { found: lines.length } }, files: { 'output.md': text, 'checks.json': json(checks) } }
  },
}

/** keepAnnals, with the framed telling's own checks first (toldProblems): a strength ratio, a stock sickness, the dead left nowhere, a person acting long past their time. */
const keepTold: Transform = {
  ...keepAnnals,
  name: 'keepTold',
  description: "keepAnnals for a framed telling: before keeping, also asks for a fix when an entry gives a strength ratio, turns on a stock sickness, leaves the dead nowhere, or has a person acting long past the year they came to prominence (with no heir), or leaves a grudge the action feeds unwritten in the ledger.",
  check: (ctx, reply) => {
    const k = kept(ctx, reply)
    if (!k.ok) return annalsFixRequest(k.parsed)
    return toldFixRequest([...toldProblems(k.parsed.entries, k.parsed.ledger ?? annalsLedger(ctx.state)), ...grudgeProblems(ctx.state, grudgesFed(ctx.state, ctx.feed, ctx.events), k.parsed.ledger)])
  },
}

// ---------------------------------------------------------------- reasons (why first)

const reasonsScope = (ctx: PassContext) => (ctx.only ? { only: ctx.only, feed: ctx.feed } : { through: ctx.through, feed: ctx.feed })

const reasonsBriefT: Transform = {
  name: 'reasonsBrief',
  stage: 'annals',
  description: "The engine's reasons brief for the turn (chronicleReasons.ts): each venture with what the record shows, earlier contests in the same place or between the same peoples, what the annals and ledger hold between them, and what each people strove for. Asks Claude for every reason that fits, kept together.",
  run: (ctx): TransformResult => {
    const brief = reasonsBriefOf(ctx.state, reasonsScope(ctx))
    if (!brief) {
      const text = 'No ventures this turn: no reasons to gather.\n'
      return { output: { text, system: REASONS_SYSTEM, data: { ventures: 0 } }, files: { 'output.md': text } }
    }
    return {
      output: { text: brief.prompt, system: REASONS_SYSTEM, data: { ventures: brief.ventures.length, effort: 'medium', maxTokens: 16000 } },
      files: { 'output.md': brief.prompt, 'system.md': REASONS_SYSTEM, 'ventures.json': json(brief.ventures) },
    }
  },
}

const withReasonsT: Transform = {
  name: 'withReasons',
  stage: 'annals',
  description: 'Reads an annals brief and a reasons reply (in that order), checks the reasons against the turn\'s ventures, and hands on the annals brief with every reason under its venture\'s first event, the register\'s rule on motives turned to "the reasons come first", and the Motives lines for the ledger.',
  check: (ctx, reply) => reasonsFixRequest(parseReasonsReply(reply, ctx.state, reasonsScope(ctx))),
  run: (ctx, inputs): TransformResult => {
    const [brief, reasons] = inputs
    if (!brief) return { output: { text: '' }, files: {}, failed: 'withReasons reads an annals brief, then a reasons reply.' }
    if (/^No ventures this turn/.test(reasons?.text ?? '')) return { output: brief, files: { 'output.md': brief.text } }
    const parsed = parseReasonsReply(reasons?.text ?? '', ctx.state, reasonsScope(ctx))
    const files = { 'reasons.json': json(parsed) }
    if (parsed.errors.length) return { output: { text: '' }, files, failed: `The reasons can't be used: ${parsed.errors.join(' ')}` }
    const text = withReasonsOf(brief.text, ctx.state, parsed)
    return { output: { ...brief, text, data: { ...(brief.data ?? {}), reasons: parsed.reasons.length } }, files: { ...files, 'output.md': text } }
  },
}

// ---------------------------------------------------------------- translate, scope, frame, tell

const frameScope = (ctx: PassContext) => {
  if (!ctx.only) throw new Error('A frame transform runs in a pass of one empire action (a recipe with "each": "action").')
  return { only: ctx.only, feed: ctx.feed }
}

const noAction = (what: string): TransformResult => ({ output: { text: `No empire action in this pass: ${what}.\n` }, files: {} })

const actionT: Transform = {
  name: 'action',
  stage: 'annals',
  description: "The action (engine, before Scope; Translate is stage 1, the told events): the pass's empire action, its moves grouped into events by opponent or purpose, in the world's words (chronicleFrame.ts), with the action's other events of the season.",
  run: (ctx) => {
    const found = actionFor(ctx.state, frameScope(ctx).only)
    if (!found) return noAction('nothing to group')
    const text = actionText(ctx.state, found.action, found.told)
    return { output: { text, data: { actor: found.action.actor, events: found.told.map((g) => g.events) } }, files: { 'output.md': text, 'action.json': json(found) } }
  },
}

const scopeT: Transform = {
  name: 'scope',
  stage: 'annals',
  description: "Scope (engine, no AI): for each event, last period's events between the same peoples or in the same lands with the annals already written about them; each side's strength and holdings by region; the rulers' notes; what each people strives for.",
  run: (ctx) => {
    const found = actionFor(ctx.state, frameScope(ctx).only)
    if (!found) return noAction('nothing to scope')
    const scopes = found.told.map((g) => scopeOf(ctx.state, found.action.actor, g, found.action.turn))
    const text = scopeText(ctx.state, ctx.feed, found.action, scopes)
    return { output: { text, data: { scoped: scopes.reduce((n, s) => n + s.past.length, 0) } }, files: { 'output.md': text, 'scope.json': json(scopes) } }
  },
}

const frameBriefT: Transform = {
  name: 'frameBrief',
  stage: 'annals',
  description: "The frame brief (chronicleFrame.ts): the instructions (cached), then the scope, then the action's events. Asks Claude, per event, what each people remembers (only from the scope) and the motives ranked: main, secondary, risk, tension, link to the past; and one sentence on the season. Option noHindsight: true judges a belief mistaken only from what was known when the action was taken; option onlyKnownThen: true leaves out what came after the action (the period's harvest in the stakes, the season's later events, other peoples' notes of the period); option standingBonds: true adds what the relations fixed between the acting people and others in earlier periods (a treaty, a marriage, a grievance), for its motives to rest on, so the annals stop contradicting the relations.",
  options: [
    { name: 'noHindsight', label: 'No hindsight in Frame', question: 'A belief is judged mistaken only from what was known when the action was taken.' },
    { name: 'onlyKnownThen', label: 'Only what was known then', question: 'Frame gets nothing from after the action: no harvest of the period, only the season’s earlier events, only the acting people’s own notes.' },
    { name: 'standingBonds', label: 'Standing bonds in Frame', question: 'Frame gets what the relations fixed between the acting people and others in earlier periods (treaties, marriages, grievances), so the annals keep to them.' },
    { name: 'periodStart', label: 'Frames of a period in parallel', question: 'Every Frame of a period is built from the period as it began, so they are all asked at once (one batch); a later action’s Frame then misses the ledger lines the period’s earlier Tells wrote about its peoples.' },
  ],
  run: (ctx, _inputs, options = {}): TransformResult => {
    // Frames of a period in parallel (Lior, 12 Dec 2026, "parallelize llm calls that are not dependent on each other"): from the period's start, so the run can ask them all at once (run.ts).
    const brief = frameBriefOf(options.periodStart && ctx.periodState ? ctx.periodState : ctx.state, { ...frameScope(ctx), noHindsight: Boolean(options.noHindsight), onlyKnownThen: Boolean(options.onlyKnownThen), standingBonds: Boolean(options.standingBonds) })
    if (!brief) return { output: { text: '' }, files: {}, failed: 'Nothing in this pass to frame.' }
    return { output: { text: brief.prompt, system: FRAME_SYSTEM, data: { events: brief.told.length, effort: 'medium', maxTokens: 16000 } }, files: { 'output.md': brief.prompt, 'system.md': FRAME_SYSTEM } }
  },
}

const withFrameT: Transform = {
  name: 'withFrame',
  stage: 'annals',
  description: 'Reads an annals brief and a frame reply (in that order), checks the frame (every event framed, memories only from the scope), and hands on the annals brief with each event\'s frame under it, the rule on motives turned to "tell the frame", and its fixed instructions first, marked for caching.',
  check: (ctx, reply) => frameFixRequest(parseFrameReply(reply, ctx.state, frameScope(ctx))),
  run: (ctx, inputs): TransformResult => {
    const [brief, frame] = inputs
    if (!brief) return { output: { text: '' }, files: {}, failed: 'withFrame reads an annals brief, then a frame reply.' }
    const parsed = parseFrameReply(frame?.text ?? '', ctx.state, frameScope(ctx))
    const files = { 'frame.json': json(parsed) }
    if (parsed.errors.length) return { output: { text: '' }, files, failed: `The frame can't be used: ${parsed.errors.join(' ')}` }
    const text = withFrameOf(brief.text, ctx.state, parsed)
    return { output: { ...brief, text, data: { ...(brief.data ?? {}), framed: parsed.frames.length } }, files: { ...files, 'output.md': text } }
  },
}

// ---------------------------------------------------------------- sources

/** The checks of a kept sources pass: what the critique found, what was kept and rejected. */
export interface SourcesChecks {
  points: number
  sources: number
  rejected: number
  /** Critique points no kept source answers. */
  unanswered: string[]
  problems: string[]
  errors: string[]
  /** Words per kept source. */
  wordsPerSource: number
}

const subjectOf = (ctx: PassContext) => {
  if (!ctx.subject) throw new Error('A sources transform runs in a sources pass (a subject), not an annals pass.')
  return ctx.subject
}

const briefOutput = (req: AIRequest, extra: Record<string, unknown> = {}): TransformResult => ({
  output: { text: req.prompt, system: req.system, data: { effort: req.effort ?? 'medium', maxTokens: req.maxTokens ?? 16000, ...extra } },
  files: { 'output.md': req.prompt, 'system.md': req.system },
})

const critiqueBrief: Transform = {
  name: 'critiqueBrief',
  stage: 'sources',
  description: "The engine's critique brief for the subject's next pass (one turn late, or a deeper layer), as the game builds it (critiqueRequest): call 1 of the game's two.",
  run: (ctx) => {
    const req = critiqueRequest(ctx.state, subjectOf(ctx))
    return req ? briefOutput(req) : { output: { text: '' }, files: {}, failed: 'Nothing of this subject is due a pass.' }
  },
}

const sourcesBriefT: Transform = {
  name: 'sourcesBrief',
  stage: 'sources',
  description: "The engine's sources brief answering the critique it is given (sourcesRequest): call 2 of the game's two. Hands on the critique's points for keepSources.",
  run: (ctx, inputs) => {
    const subject = subjectOf(ctx)
    const critique = inputs.at(-1)?.text ?? ''
    const req = sourcesRequest(ctx.state, subject, critique)
    if (!req) {
      const pass = nextPass(ctx.state, subject)
      const errors = pass ? parseCritiqueReply(critique, ctx.state, subject, passMeta(ctx.state, subject, 'critique', { layer: pass.layer })).errors : ['Nothing of this subject is due a pass.']
      return { output: { text: '' }, files: {}, failed: `The critique can't be read: ${errors.join(' ')}` }
    }
    const c = req.context as { points: AnnalCritiquePoint[]; renamed: Record<string, string> }
    const r = briefOutput(req, { points: c.points, renamed: c.renamed })
    return { ...r, files: { ...r.files, 'critique.json': json(c.points) } }
  },
}

const expandBriefT: Transform = {
  name: 'expandBrief',
  stage: 'sources',
  description: "The engine's one-call brief: critique first, then the sources answering it, in one reply (expandBrief), the shape the two-call pass was compared with on 9 Dec 2026.",
  run: (ctx) => {
    const subject = subjectOf(ctx)
    const pass = nextPass(ctx.state, subject)
    const brief = pass ? expandBrief(ctx.state, subject, { layer: pass.layer }) : null
    if (!brief) return { output: { text: '' }, files: {}, failed: 'Nothing of this subject is due a pass.' }
    return briefOutput({ kind: 'sources', system: CHRONICLE_SYSTEM.sources, prompt: brief.prompt, context: {}, effort: 'medium', maxTokens: 16000 })
  },
}

/** The critique a sources reply answers: the points a sourcesBrief handed on, else the ones the reply itself carries (one call). */
function pointsFor(ctx: PassContext, inputs: Output[], reply: string): { points: AnnalCritiquePoint[]; renamed: Record<string, string> } {
  const given = inputs.find((i) => Array.isArray(i.data?.points))
  if (given) return { points: given.data!.points as AnnalCritiquePoint[], renamed: (given.data!.renamed as Record<string, string>) ?? {} }
  const subject = subjectOf(ctx)
  const pass = nextPass(ctx.state, subject)
  if (!pass) return { points: [], renamed: {} }
  const parsed = parseCritiqueReply(reply, ctx.state, subject, passMeta(ctx.state, subject, 'critique', { mode: 'one-call', layer: pass.layer }))
  return { points: parsed.points, renamed: Object.fromEntries(parsed.renamed) }
}

function sourcesMarkdown(ctx: PassContext, points: AnnalCritiquePoint[], parsed: ParsedSources | undefined, checks: SourcesChecks): string {
  const out = [`# ${ctx.pass}: sources for ${subjectName(ctx.state, subjectOf(ctx))} (\`${ctx.subject}\`)`, '']
  out.push(`${checks.points} critique points, ${checks.sources} sources kept, ${checks.rejected} rejected${checks.unanswered.length ? `; unanswered: ${checks.unanswered.join(', ')}` : ''}.`, '')
  for (const e of checks.errors) out.push(`- **Error:** ${e}`)
  for (const p of checks.problems) out.push(`- Problem: ${p}`)
  if (checks.errors.length || checks.problems.length) out.push('')
  out.push('## The critique', '')
  for (const p of points) out.push(`- \`${p.id}\` (${p.kind}, severity ${p.severity}) at ${p.at.join(' to ')}: ${p.problem}`)
  if (!points.length) out.push('_No points._')
  out.push('', '## The sources', '')
  for (const x of parsed?.sources ?? []) out.push(`### ${x.id} · ${x.kind} · ${x.confidence}`, '', `_${x.voice}; reads with ${x.attachesTo.join(', ')}; answers ${x.addresses.join(', ') || 'nothing'}; device: ${x.device || 'none named'}_`, '', x.text, '')
  for (const r of parsed?.rejected ?? []) out.push(`### Rejected`, '', `_${r.errors.join('; ')}_`, '', r.text + '…', '')
  return out.join('\n')
}

function checksOfSources(points: AnnalCritiquePoint[], parsed: ParsedSources | undefined, error?: string): SourcesChecks {
  const kept: AnnalSource[] = parsed?.sources ?? []
  const answered = new Set(kept.flatMap((x) => x.addresses))
  const words = kept.reduce((t, x) => t + x.text.split(/\s+/).filter(Boolean).length, 0)
  return {
    points: points.length,
    sources: kept.length,
    rejected: parsed?.rejected.length ?? 0,
    unanswered: points.filter((p) => !answered.has(p.id)).map((p) => p.id),
    problems: parsed?.problems ?? [],
    errors: [...(parsed?.errors ?? []), ...(error && !parsed?.errors.includes(error) ? [error] : [])],
    wordsPerSource: kept.length ? Math.round(words / kept.length) : 0,
  }
}

const keepSources: Transform = {
  name: 'keepSources',
  stage: 'sources',
  description: "Reads the reply it is given as the pass's sources (with the critique a sourcesBrief handed on, or the reply's own), checks each source against the annals and ledger, and keeps those that pass through the game's own action, as the game does.",
  keeps: true,
  check: (ctx, reply) => {
    const k = sourcesAction(reply, ctx.state, subjectOf(ctx), [], {}, ctx.playerId)
    return k.ok ? null : `Your reply can't be kept: ${k.error} Reply again with the whole JSON object, fixed.`
  },
  run: (ctx, inputs): TransformResult => {
    const reply = inputs.at(-1)?.text ?? ''
    const { points, renamed } = pointsFor(ctx, inputs, reply)
    const k = sourcesAction(reply, ctx.state, subjectOf(ctx), points, renamed, ctx.playerId)
    const checks = checksOfSources(points, k.parsed, k.ok ? undefined : k.error)
    const result = sourcesMarkdown(ctx, points, k.parsed, checks)
    const files = { 'parsed.json': json({ points, sources: k.parsed?.sources ?? [], rejected: k.parsed?.rejected ?? [], problems: k.parsed?.problems ?? [] }), 'checks.json': json(checks), 'result.md': result }
    if (!k.ok) return { output: { text: result }, files, failed: k.error, sourcesChecks: checks }
    const applied = applyAction(ctx.state, k.action as GameAction)
    if (!applied.ok) return { output: { text: '' }, files, failed: `The game refused the sources: ${applied.error}`, sourcesChecks: checks }
    return { output: { text: result, data: { sources: checks.sources } }, files, sourcesChecks: checks, state: applied.state as GameState }
  },
}

/** A relations pass's kept result: its pairs and their phases, length and the problems found. */
export interface RelationsChecks {
  pairs: number
  entries: number
  /** How many pairs were in each phase. */
  phases: Record<string, number>
  wordsPerEntry: number
  problems: string[]
  errors: string[]
}

const relationsBriefT: Transform = {
  name: 'relationsBrief',
  stage: 'relations',
  description: "The engine's relations brief for the period (chronicleRelations.ts): every pair of peoples that has met, with what each prizes, the rolled bond (a means to an end, by era), the period's phase (peace, war breaks out, war, aftermath) and its roll, what the annals tell of them, and their story so far. Option continuity: true asks each entry to open from its pair's last key fact (given as the thread to pick up) and say what became of it. Option leadUp: true tells a pair from when their lands come near, climbs a ladder of peace to friction and an incident, and grows each crisis from it, never with a cause already used.",
  options: [
    { name: 'continuity', label: 'Pick up the thread', question: 'Each relations entry opens from its pair’s last key fact and says what became of it (kept, used, broken, forgotten).' },
    { name: 'leadUp', label: 'Lead-up to the crisis', question: 'Pairs are told from when their lands come near; peace climbs a ladder (bond sought, sworn, bears fruit, friction, incident); each crisis grows from the last friction or incident, and no cause is used twice.' },
  ],
  run: (ctx, _inputs, options = {}): TransformResult => {
    // Every roll that put words in it (the bonds, the steps, the causes, the aftermaths), kept beside the brief.
    const { result: b, rolls } = recordRolls(() => relationsBriefOf(ctx.state, ctx.turn, { continuity: Boolean(options.continuity), leadUp: Boolean(options.leadUp) }))
    if (!b) return { output: { text: '' }, files: {}, failed: 'No pair of peoples has met yet.' }
    return { output: { text: b.prompt, system: b.system, data: { effort: 'medium', maxTokens: 16000 } }, files: { 'output.md': b.prompt, 'system.md': b.system, 'cues.json': json(b.cues), 'rolls.json': json(rolls) } }
  },
}

const keepRelationsT: Transform = {
  name: 'keepRelations',
  stage: 'relations',
  description: "Reads the reply it is given as the period's relation entries (one per pair the brief gave), checks them and keeps them apart from the annals (game.relations), which the annals never read.",
  keeps: true,
  check: (ctx, reply) => relationsFixRequest(parseRelationsReply(reply, ctx.state, ctx.turn, { leadUp: ctx.leadUp })),
  run: (ctx, inputs): TransformResult => {
    const p = parseRelationsReply(inputs.at(-1)?.text ?? '', ctx.state, ctx.turn, { leadUp: ctx.leadUp })
    const phases: Record<string, number> = {}
    for (const e of p.entries) phases[e.phase] = (phases[e.phase] ?? 0) + 1
    const words = p.entries.map((e) => e.text.split(/\s+/).filter(Boolean).length)
    const checks: RelationsChecks = { pairs: new Set([...p.entries.map((e) => e.pair)]).size + p.errors.filter((e) => / no entry\.$/.test(e)).length, entries: p.entries.length, phases, wordsPerEntry: words.length ? Math.round(words.reduce((a, b) => a + b, 0) / words.length) : 0, problems: p.problems, errors: p.errors }
    const result = ['# Relations, period ' + ctx.turn, '', ...p.entries.flatMap((e) => [`## ${e.pair}, ${e.phase}${e.year ? `, ${e.year}` : ''}`, '', e.text, '', ...(e.facts.length ? [e.facts.map((f) => `- ${f}`).join('\n'), ''] : [])]), ...(p.problems.length ? ['## Problems', '', ...p.problems.map((x) => `- ${x}`), ''] : []), ...(p.errors.length ? ['## Errors', '', ...p.errors.map((x) => `- ${x}`), ''] : [])].join('\n')
    const files = { 'parsed.json': json(p.entries), 'checks.json': json(checks), 'result.md': result }
    if (p.errors.length) return { output: { text: result }, files, failed: p.errors.join(' '), relationsChecks: checks }
    return { output: { text: result, data: { entries: p.entries.length } }, files, relationsChecks: checks, state: withRelations(ctx.state, ctx.turn, p.entries) }
  },
}

const threadsBriefT: Transform = {
  name: 'threadsBrief',
  stage: 'relations',
  description: "The engine's looking-back brief (chronicleThreads.ts): each pair whose war breaks out this period, or whose rivalry ends, with the beats the engine rolled for each quiet period between them (seeds planted, grown, or gone nowhere), the war's cause, and what the annals tell of them over those years.",
  run: (ctx): TransformResult => {
    const { result: b, rolls } = recordRolls(() => threadsBriefOf(ctx.state, ctx.turn, ctx.lastTurn))
    if (!b) return { output: { text: '' }, files: {}, failed: 'No thread ends this period.' }
    return { output: { text: b.prompt, system: b.system, data: { effort: 'medium', maxTokens: 16000 } }, files: { 'output.md': b.prompt, 'system.md': b.system, 'cues.json': json(b.cues), 'rolls.json': json(rolls) } }
  },
}

const keepThreadsT: Transform = {
  name: 'keepThreads',
  stage: 'relations',
  description: "Reads the reply it is given as the period's threads (one per pair the looking-back brief gave), checks them and keeps them apart from the annals (game.relations), with the periods each covers.",
  keeps: true,
  check: (ctx, reply) => threadsFixRequest(parseThreadsReply(reply, ctx.state, ctx.turn, ctx.lastTurn)),
  run: (ctx, inputs): TransformResult => {
    const p = parseThreadsReply(inputs.at(-1)?.text ?? '', ctx.state, ctx.turn, ctx.lastTurn)
    const phases: Record<string, number> = {}
    for (const e of p.entries) phases[e.phase === 'crisis' ? 'ending in war' : 'ending in peace'] = (phases[e.phase === 'crisis' ? 'ending in war' : 'ending in peace'] ?? 0) + 1
    const words = p.entries.map((e) => e.text.split(/\s+/).filter(Boolean).length)
    const checks: RelationsChecks = { pairs: new Set(p.entries.map((e) => e.pair)).size + p.errors.filter((e) => / no thread\.$/.test(e)).length, entries: p.entries.length, phases, wordsPerEntry: words.length ? Math.round(words.reduce((a, b) => a + b, 0) / words.length) : 0, problems: p.problems, errors: p.errors }
    const result = ['# Threads ending in period ' + ctx.turn, '', ...p.entries.flatMap((e) => [`## ${e.pair}, ${e.phase === 'crisis' ? 'ending in war' : 'ending in peace'}, periods ${e.covers?.[0] ?? e.turn} to ${e.turn}${e.year ? `, ${e.year}` : ''}`, '', ...(e.cause ? [`_Cause: ${e.cause}_`, ''] : []), e.text, '', ...(e.facts.length ? [e.facts.map((f) => `- ${f}`).join('\n'), ''] : [])]), ...(p.problems.length ? ['## Problems', '', ...p.problems.map((x) => `- ${x}`), ''] : []), ...(p.errors.length ? ['## Errors', '', ...p.errors.map((x) => `- ${x}`), ''] : [])].join('\n')
    const files = { 'parsed.json': json(p.entries), 'checks.json': json(checks), 'result.md': result }
    if (p.errors.length) return { output: { text: result }, files, failed: p.errors.join(' '), relationsChecks: checks }
    return { output: { text: result, data: { entries: p.entries.length } }, files, relationsChecks: checks, state: withRelations(ctx.state, ctx.turn, p.entries) }
  },
}

const pickBest: Transform = {
  name: 'pickBest',
  stage: 'any',
  description: 'Reads a judging reply (its first input) naming the best draft ("best": 2, or "Best: 2") and hands on that draft, of the drafts it reads after it.',
  run: (_ctx, inputs): TransformResult => {
    const [pick, ...drafts] = inputs
    const m = /"best"\s*:\s*"?(\d+)|\bbest\b[^\d\n]{0,20}(\d+)/i.exec(pick?.text ?? '')
    const n = m ? Number(m[1] ?? m[2]) : NaN
    if (!Number.isInteger(n) || n < 1 || n > drafts.length) return { output: { text: '' }, files: {}, failed: `The pick names no draft from 1 to ${drafts.length}. Edit its reply.md (for example "best": 2) and resume.` }
    const chosen = drafts[n - 1]
    const note = `Draft ${n} of ${drafts.length} was picked.\n`
    return { output: { ...chosen, data: { ...(chosen.data ?? {}), picked: n } }, files: { 'output.md': chosen.text, 'pick.md': note } }
  },
}

// ---------------------------------------------------------------- witnesses

/** The witnesses' steps are run by their own runner (witnesses.ts), by name; here they are declared (and their switches) for recipes and the options page. */
const byWitnessRunner = (name: string): TransformResult => ({ output: { text: '' }, files: {}, failed: `${name} runs only in a witnesses run (recipe stage "witnesses").` })

const witnessPlanT: Transform = {
  name: 'witnessPlan',
  stage: 'witnesses',
  description: "The witnesses' plan (engine, no AI, seeded; chronicleWitnesses.ts witnessPlan): about ten accounts a period, picked from the period's actions by how big they are; each a kind of account (a general's report, a lament, a ruler's memoir, a merchant's letter…), a side, an author's role and biases; series that go on while their author lives; what becomes of each record; the histories due after the period. Written to plan.json (edit it and resume) and plan.md. Recipe option accounts: a number (10).",
  options: [
    { name: 'fewer', label: 'Fewer accounts (6 a period)', question: 'Six accounts a period instead of ten.' },
    { name: 'more', label: 'More accounts (14 a period)', question: 'Fourteen accounts a period instead of ten.' },
    { name: 'twoSides', label: 'Two sides for a big event', question: 'A big event (a capital taken, a battle, a people falling) gets a second account from the opposite side.' },
  ],
  run: () => byWitnessRunner('witnessPlan'),
}

const keepWitnessesT: Transform = {
  name: 'keepWitnesses',
  stage: 'witnesses',
  description: 'Keeps the accounts and histories as files: witnesses.md (plans and accounts), histories.md (with the check\'s warnings), names.md (the names the histories fixed).',
  keeps: true,
  run: () => byWitnessRunner('keepWitnesses'),
}

export const TRANSFORMS: Record<string, Transform> = { annalsBrief, annalsChecks, keepAnnals, keepTold, reasonsBrief: reasonsBriefT, withReasons: withReasonsT, action: actionT, scope: scopeT, frameBrief: frameBriefT, withFrame: withFrameT, relationsBrief: relationsBriefT, keepRelations: keepRelationsT, threadsBrief: threadsBriefT, keepThreads: keepThreadsT, critiqueBrief, sourcesBrief: sourcesBriefT, expandBrief: expandBriefT, keepSources, pickBest, ...FORMAT_TRANSFORMS, witnessPlan: witnessPlanT, keepWitnesses: keepWitnessesT, ...STORYLINE_TRANSFORMS }

/** A declared transform option, by its key `<transform>.<name>` (e.g. `frameBrief.noHindsight`). */
export interface DeclaredOption { key: string; transform: string; name: string; label: string; question: string; stage: Transform['stage'] }

/** Every option a transform declares, in the registry's order. */
export function declaredOptions(): DeclaredOption[] {
  return Object.values(TRANSFORMS).flatMap((t) => (t.options ?? []).map((o) => ({ key: `${t.name}.${o.name}`, transform: t.name, name: o.name, label: o.label, question: o.question, stage: t.stage })))
}

/**
 * Checks a run's step options (`--option frameBrief.noHindsight[=on|off]`,
 * RunConfig.stepOptions): an unknown transform or option is refused with the
 * ones there are, so a typo never runs as if it were off.
 */
export function checkStepOptions(options: Record<string, unknown>): Record<string, boolean> {
  const known = new Map(declaredOptions().map((d) => [d.key, d]))
  const out: Record<string, boolean> = {}
  for (const [key, value] of Object.entries(options)) {
    if (!known.has(key)) {
      const [t] = key.split('.')
      const why = TRANSFORMS[t] ? `the transform "${t}" has no option "${key.slice(t.length + 1)}"` : `there is no transform "${t}"`
      throw new Error(`"${key}" is not a step option: ${why}. The step options: ${[...known.keys()].join(', ')}.`)
    }
    if (typeof value !== 'boolean') throw new Error(`The step option "${key}" is on or off, not ${JSON.stringify(value)}.`)
    out[key] = value
  }
  return out
}

/** `frameBrief.noHindsight`, `frameBrief.noHindsight=on` or `=off` (also true/false, yes/no, 1/0) into its key and value, checked. */
export function parseStepOption(text: string): [string, boolean] {
  const m = text.trim().match(/^([\w]+\.[\w]+)(?:=(on|off|true|false|yes|no|1|0))?$/i)
  if (!m) throw new Error(`"${text}" is not a step option: <transform>.<option>[=on|off], e.g. frameBrief.noHindsight. The step options: ${declaredOptions().map((d) => d.key).join(', ')}.`)
  const value = m[2] === undefined || /^(on|true|yes|1)$/i.test(m[2])
  const [[key, v]] = Object.entries(checkStepOptions({ [m[1]]: value }))
  return [key, v]
}

/** A code step's options as it runs: its recipe's, then the run's step options for its transform on top (the run wins). */
export function effectiveOptions(use: string, recipeOptions: Record<string, unknown> | undefined, stepOptions: Record<string, boolean> | undefined): Record<string, unknown> {
  const picked = Object.fromEntries(Object.entries(stepOptions ?? {}).filter(([k]) => k.startsWith(`${use}.`)).map(([k, v]) => [k.slice(use.length + 1), v]))
  return { ...(recipeOptions ?? {}), ...picked }
}
