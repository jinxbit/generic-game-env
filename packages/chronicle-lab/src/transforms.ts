// The transforms a recipe's code steps call by name (recipe.ts). Each is a
// named function of the pass and the outputs the step reads, so a recipe can
// only chain code the lab knows, and every run can be replayed.
//
// The annals transforms wrap the game's own code ("wrap first", design doc
// decision 5): the pass carries the game state with the run's annals and
// ledger so far, as the game does, and keepAnnals keeps a reply through the
// game's own CHRONICLE_ANNALS action. Later, one at a time, they take their
// inputs explicitly.
import { applyAction } from '@game-platform/sdk'
import { annalsAction, annalsFixRequest, annalsLedger, type AIRequest, type GameAction, type GameState, type NarrativeFeed, type Roll } from '@game-platform/seven-ages/lab'
import { checksOf, resultMarkdown, type StepChecks } from './annalsChecks.ts'

/** What a step hands on: its text (a brief, a reply, a result), the system prompt that goes with it, and data. */
export interface Output {
  text: string
  system?: string
  data?: Record<string, unknown>
}

/** One annals pass (one turn): what the engine asked for, and the state the run carries from pass to pass. */
export interface PassContext {
  /** The pass's folder in the run (`2-annals/turn-04`). */
  pass: string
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
}

export interface TransformResult {
  output: Output
  /** Files written into the step's folder. */
  files: Record<string, string>
  /** The pass can't go on: why. */
  failed?: string
  checks?: StepChecks
  /** The state carried to the next pass (a step that keeps the annals). */
  state?: GameState
}

export interface Transform {
  name: string
  description: string
  /** Keeps a pass's result: a recipe ends with one. */
  keeps?: boolean
  run(ctx: PassContext, inputs: Output[], options: Record<string, unknown>): TransformResult
  /** For an llm step's `fixWith`: a fix request when the reply can't be kept, else null. */
  check?(ctx: PassContext, reply: string): string | null
}

const json = (v: unknown) => JSON.stringify(v, null, 2) + '\n'

const annalsBrief: Transform = {
  name: 'annalsBrief',
  description: "The engine's annals brief for the turn, as the game builds it (annalsRequest), with its system prompt and the rolls that put words in it.",
  run: (ctx) => ({
    output: { text: ctx.request.prompt, system: ctx.request.system, data: { effort: ctx.request.effort ?? 'medium', maxTokens: ctx.request.maxTokens ?? 32000 } },
    files: {
      'output.md': ctx.request.prompt,
      'system.md': ctx.request.system,
      'rolls.json': json([...new Map(ctx.rolls.map((r) => [`${r.seed}|${r.chosen}`, r])).values()]),
    },
  }),
}

const kept = (ctx: PassContext, reply: string) => annalsAction(reply, ctx.state, ctx.through, ctx.playerId, ctx.feed, false, ctx.only)

const keepAnnals: Transform = {
  name: 'keepAnnals',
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
      const checks = checksOf(k.parsed, ctx.events, ledgerBefore, ledgerBefore, ctx.request.prompt)
      const result = resultMarkdown(ctx.pass, k.parsed, checks)
      return { output: { text: result }, files: { 'checks.json': json(checks), 'result.md': result }, failed: k.error, checks }
    }
    const applied = applyAction(ctx.state, k.action as GameAction)
    if (!applied.ok) return { output: { text: '' }, files: {}, failed: `The game refused the annals: ${applied.error}` }
    const state = applied.state as GameState
    const checks = checksOf(k.parsed, ctx.events, ledgerBefore, annalsLedger(state), ctx.request.prompt)
    const result = resultMarkdown(ctx.pass, k.parsed, checks)
    return {
      output: { text: result, data: { entries: k.parsed.entries.length } },
      files: { 'parsed.json': json({ entries: k.parsed.entries, ledger: k.parsed.ledger }), 'checks.json': json(checks), 'result.md': result },
      checks,
      state,
    }
  },
}

/** What the checks found in a reply, as lines a later step can read. */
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
  description: "Runs the checks keepAnnals would run on the reply it is given (canon, every event told, game words, ids, lens) without keeping anything, and hands on what they found as a list, for a later step to fix.",
  run: (ctx, inputs): TransformResult => {
    const reply = inputs.at(-1)?.text ?? ''
    const k = kept(ctx, reply)
    const ledger = annalsLedger(ctx.state)
    const checks = checksOf(k.parsed, ctx.events, ledger, k.ok ? ledger + '\n' + (k.parsed.ledger ?? '') : ledger, ctx.request.prompt)
    const lines = checkLines(checks)
    const text = lines.length ? `The checks found:\n\n${lines.join('\n')}\n` : 'The checks found nothing to fix.\n'
    return { output: { text, data: { found: lines.length } }, files: { 'output.md': text, 'checks.json': json(checks) } }
  },
}

export const TRANSFORMS: Record<string, Transform> = { annalsBrief, annalsChecks, keepAnnals }
