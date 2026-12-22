// Claude and a game's chronicle, for a game whose definition has a
// `chronicleAI` (packages/sdk/src/gameDefinition.ts) — in 7 Ages: the chapter
// written after every round, a question to the chronicler, "Tell it as one
// story" and the encyclopedia's articles.
//
// Request body: `{ gameId, kind, system, prompt, context?, effort?,
// maxTokens?, model?, background?, batch? }` (ChronicleAIRequest,
// packages/sdk/src/gameDefinition.ts). `model` must be one the deployment
// allows (_shared/claude.ts); each step of a game's chronicle can name its
// own (Lior, 12 Dec 2026).
// The caller's view builds the prompt from the state and narrative it already
// holds: building it here would mean replaying the whole game, far past an
// Edge Function's 2 s of CPU. Only the game's players (or the room owner, or
// an admin) may ask. For a viewer whose view is redacted, the game's
// `hiddenContext` adds what that view lacks (other players' private notes),
// read straight from the stored state.
//
// The reply goes through the game's `keep`: an action to store it (a chapter,
// a retelling, an article), submitted for the caller's seat through
// applyActionEnforced and the same compare-and-swap write as apply-action's,
// then pushed to every player like any move; or nothing, for an answer that
// is only shown. When `keep` can't use a reply it may ask Claude once for a
// fix. Nothing is stored while another player's move sits undone (appending
// would discard it). `background`: answer 202 at once and do it all in
// EdgeRuntime.waitUntil (a chapter, which then arrives as a move does);
// otherwise answer `{ ok, text, stored }` when Claude has.
//
// `batch`: send it through the Message Batches API instead (half the price,
// the reply minutes later): the function submits a one-request batch, notes
// it in `chronicle_batches` (migration 0007) and answers 202 `{ pending,
// batch, batchRequest }` at once. `{ gameId, collect: true, wait? }` then
// collects: every batch of the game still pending is checked, and each that
// ended (up to COLLECT_PER_CALL a call) is claimed and kept exactly as a
// live reply is, its fix round, when `keep` asks for one, sent as another
// batch. It answers `{ ok, pending }` (how many are still out) and, for
// `wait` (a batchRequest id), that request's `status` and, once it ended,
// its `outcome` (what a live call would have answered). Any open view of the
// game polls it (GamePage.tsx), so a reply is kept when it ends if someone
// has the game open, else when someone next opens it.
//
// Needs the `ANTHROPIC_API_KEY` secret (503 without it); see _shared/claude.ts.
// One log line per request (`evt: 'chronicle-ai'`) carries the tokens used and
// the time taken, to measure what a chapter or an article costs.
import { findGameDefinition, type Action, type ChronicleAI } from '@game-platform/sdk'
import type { SupabaseClient } from 'jsr:@supabase/supabase-js@2'
import {
  applyActionEnforced,
  getCallerUserId,
  jsonResponse,
  historyStorageOf,
  loadGameContext,
  loadRandomSeed,
  redactedViewer,
  requiresOwnerOverride,
  sendViewPush,
  serveGameEndpoint,
  serviceRoleClient,
  viewPushMessages,
  writeGameStateCAS,
} from '../_shared/gameEnforcement.ts'
import { anthropicKey, askClaude, batchState, chronicleModel, EFFORTS, emptyUsage, promptContent, replyOf, submitBatch, type BatchState, type ClaudeMessage, type ClaudeRequest, type ClaudeUsage, type Effort } from '../_shared/claude.ts'

/** A brief for a long game runs to a few hundred thousand tokens; this keeps a runaway request from spending far more. */
const MAX_PROMPT = 3_000_000
const MAX_SYSTEM = 50_000
const WRITE_ATTEMPTS = 4
/** Ended batches kept in one collect call (each is a keep and a write: an Edge Function has 2 s of CPU). */
const COLLECT_PER_CALL = 3
/** A batch claimed this long ago and not finished was dropped by its collector (the function died): it can be claimed again. */
const STALE_CLAIM_MS = 5 * 60_000
/** Tries at keeping one batch's reply before it is given up as failed: without a limit, a reply that breaks its keep would be collected again at every poll, for good. */
const MAX_CLAIMS = 6
/** Claude keeps a batch's results for 29 days: one older than this that can't be read never will be. */
const BATCH_LIFETIME_MS = 30 * 24 * 60 * 60_000

interface Body {
  gameId?: unknown
  kind?: unknown
  system?: unknown
  prompt?: unknown
  context?: unknown
  effort?: unknown
  maxTokens?: unknown
  model?: unknown
  background?: unknown
  batch?: unknown
  collect?: unknown
  wait?: unknown
}

/** A row of chronicle_batches (migration 0007). */
interface BatchRow {
  id: string
  game_id: string
  caller_user_id: string
  player_id: string
  kind: string
  batch_id: string
  request: { system: string; prompt: string; model: string; effort: Effort; maxTokens: number }
  context: unknown
  fixed: boolean
  status: 'pending' | 'collecting' | 'done' | 'failed'
  claims: number
  outcome: Outcome | null
  created_at: string
  claimed_at: string | null
}

type Outcome = { status: number; body: Record<string, unknown> }

serveGameEndpoint('chronicle-ai', async (req) => {
  const apiKey = anthropicKey()
  if (!apiKey) return jsonResponse(503, { ok: false, error: 'Claude is not set up on this server (no ANTHROPIC_API_KEY).' })
  const callerUserId = await getCallerUserId(req)
  if (!callerUserId) return jsonResponse(401, { ok: false, error: 'Not authenticated.' })

  let body: Body
  try {
    body = await req.json()
  } catch {
    return jsonResponse(400, { ok: false, error: 'Invalid JSON body.' })
  }
  if (body.collect === true) {
    if (typeof body.gameId !== 'string') return jsonResponse(400, { ok: false, error: 'Request body must be { gameId, collect: true }.' })
    return collect(serviceRoleClient(), body.gameId, callerUserId, apiKey, typeof body.wait === 'string' ? body.wait : null)
  }
  const { gameId, kind, system, prompt } = body
  if (typeof gameId !== 'string' || typeof kind !== 'string' || typeof system !== 'string' || typeof prompt !== 'string' || !prompt.trim()) {
    return jsonResponse(400, { ok: false, error: 'Request body must be { gameId, kind, system, prompt }.' })
  }
  if (prompt.length > MAX_PROMPT || system.length > MAX_SYSTEM) return jsonResponse(413, { ok: false, error: 'That request is too long.' })
  const effort: Effort = EFFORTS.includes(body.effort as Effort) ? (body.effort as Effort) : 'medium'
  const maxTokens = typeof body.maxTokens === 'number' && body.maxTokens >= 1000 && body.maxTokens <= 128000 ? Math.floor(body.maxTokens) : 32000
  const model = chronicleModel(body.model)
  if (!model) return jsonResponse(400, { ok: false, error: `This server doesn’t offer the model ${String(body.model)}.` })

  const supabase = serviceRoleClient()
  const ctx = await loadGameContext(supabase, gameId, callerUserId)
  if (!ctx) return jsonResponse(404, { ok: false, error: 'Game not found, or has no state yet.' })
  const ownSeat = ctx.players.find((p) => p.user_id === callerUserId)?.id ?? null
  if (!ownSeat && !ctx.isOwnerOrAdmin) return jsonResponse(403, { ok: false, error: 'Only the players of this game may ask Claude about it.' })
  const state = ctx.gameState.state
  const ai = findGameDefinition(state.gameType, state.rulesVersion)?.chronicleAI
  if (!ai) return jsonResponse(400, { ok: false, error: 'This game has no chronicle for Claude.' })
  const playerId = ownSeat ?? state.turnOrder[0]

  // What the caller's own view couldn't put in the prompt.
  const viewer = redactedViewer(ctx, callerUserId, state)
  const hidden = viewer && ai.hiddenContext ? ai.hiddenContext(state, viewer.viewerId) : ''
  const fullPrompt = hidden ? `${prompt}\n\n${hidden}` : prompt

  if (body.batch === true) {
    const request = { system, prompt: fullPrompt, model, effort, maxTokens }
    try {
      const batchId = await submitBatch(apiKey, { ...request, messages: [{ role: 'user', content: promptContent(fullPrompt) }] })
      const { data, error } = await supabase.from('chronicle_batches').insert({ game_id: gameId, caller_user_id: callerUserId, player_id: playerId, kind, batch_id: batchId, request, context: body.context ?? null }).select('id').single()
      if (error || !data) return jsonResponse(500, { ok: false, error: `The batch was sent but couldn’t be noted: ${error?.message ?? 'no row'}.` })
      console.log(JSON.stringify({ evt: 'chronicle-ai', gameId, kind, model, effort, batch: batchId, submitted: true }))
      return jsonResponse(202, { ok: true, text: '', stored: false, pending: true, batch: true, batchRequest: (data as { id: string }).id, note: 'Sent as a batch: Claude answers within minutes, at most a day.' })
    } catch (error) {
      return jsonResponse(502, { ok: false, error: `Claude couldn’t take the batch: ${String((error as Error)?.message ?? error)}` })
    }
  }

  const work = run({ supabase, gameId, callerUserId, ai, kind, system, prompt: fullPrompt, context: body.context, effort, maxTokens, model, playerId, apiKey })
  if (body.background === true) {
    const edgeRuntime = (globalThis as unknown as { EdgeRuntime?: { waitUntil(promise: Promise<unknown>): void } }).EdgeRuntime
    if (edgeRuntime) {
      edgeRuntime.waitUntil(work)
      return jsonResponse(202, { ok: true, text: '', stored: false, pending: true, note: 'Claude is writing it.' })
    }
  }
  const outcome = await work
  return jsonResponse(outcome.status, outcome.body)
})

interface KeepParams {
  supabase: SupabaseClient
  gameId: string
  callerUserId: string
  ai: ChronicleAI
  kind: string
  context: unknown
  playerId: string
}

type Logger = (fields: Record<string, unknown>) => void

/**
 * Keeps a reply: through the game's `keep`, then the action it gives
 * submitted for the asker's seat and written with compare-and-swap, pushed to
 * every player. `fix` asks Claude once more when `keep` can't use a reply
 * and says how to fix it: it returns the new reply, or an Outcome when the
 * fix goes on elsewhere (a batch).
 */
async function keepReply(p: KeepParams, first: string, fixed: boolean, fix: (message: string) => Promise<string | Outcome>, log: Logger): Promise<Outcome> {
  const fail = (status: number, error: string, extra: Record<string, unknown> = {}): Outcome => {
    log({ ok: false, error })
    return { status, body: { ok: false, error, ...extra } }
  }
  let reply = first
  for (let attempt = 0; attempt < WRITE_ATTEMPTS; attempt++) {
    const ctx = await loadGameContext(p.supabase, p.gameId, p.callerUserId)
    if (!ctx) return fail(404, 'The game is gone.')
    const state = ctx.gameState.state
    const kept = p.ai.keep(p.kind, reply, state, p.context, p.playerId, fixed)
    if (!kept.ok) {
      if (kept.fix && !fixed) {
        fixed = true
        const again = await fix(kept.fix)
        if (typeof again !== 'string') return again
        reply = again
        attempt--
        continue
      }
      return fail(422, kept.error, { text: reply })
    }
    if (!kept.action) {
      log({ ok: true, stored: false })
      return { status: 200, body: { ok: true, text: kept.text, stored: false } }
    }
    if (ctx.game.play_mode !== 'hotseat' && requiresOwnerOverride(state.actionHistory, p.playerId)) {
      log({ ok: true, stored: false, why: 'undone move' })
      return { status: 200, body: { ok: true, text: kept.text, stored: false, note: 'Not kept: a move is undone and waiting to be redone.' } }
    }
    const result = applyActionEnforced(state, kept.action as Action, await loadRandomSeed(p.supabase, p.gameId), ctx)
    if (!result.ok) return fail(422, result.error, { text: kept.text })
    const version = await writeGameStateCAS(p.supabase, p.gameId, result.state, ctx.gameState.version, historyStorageOf(ctx))
    if (version !== null) {
      // Like every write endpoint's respondToWrite: each player gets their view of it pushed.
      await sendViewPush(viewPushMessages(ctx, result.state, version, state.actionHistory.length))
      log({ ok: true, stored: true, fixed })
      return { status: 200, body: { ok: true, text: kept.text, stored: true } }
    }
  }
  return fail(409, 'The game kept changing while this was stored. Try again.')
}

async function run(p: KeepParams & { system: string; prompt: string; effort: Effort; maxTokens: number; model: string; apiKey: string }): Promise<Outcome> {
  const started = Date.now()
  const usage = emptyUsage()
  const log: Logger = (fields) => console.log(JSON.stringify({ evt: 'chronicle-ai', gameId: p.gameId, kind: p.kind, model: p.model, effort: p.effort, seconds: Math.round((Date.now() - started) / 1000), ...usage, ...fields }))
  try {
    const messages: ClaudeMessage[] = [{ role: 'user', content: promptContent(p.prompt) }]
    const ask = () => askClaude(p.apiKey, { system: p.system, messages, model: p.model, effort: p.effort, maxTokens: p.maxTokens, usage })
    const reply = await ask()
    return await keepReply(p, reply, false, (message) => (messages.push({ role: 'user', content: message }), ask()), log)
  } catch (error) {
    const message = `Claude couldn’t answer: ${String((error as Error)?.message ?? error)}`
    log({ ok: false, error: message })
    return { status: 502, body: { ok: false, error: message } }
  }
}

/**
 * The game's batches: each still pending is checked, and each that ended
 * (up to COLLECT_PER_CALL) is claimed (by bumping `claims` from the value
 * read, so only one caller keeps it) and kept. Answers how many are still
 * out, and `wait`'s status and outcome.
 */
async function collect(supabase: SupabaseClient, gameId: string, callerUserId: string, apiKey: string, wait: string | null): Promise<Response> {
  // Every open view asks once: with nothing out, that is one indexed select, not a load of the whole game.
  const { data, error } = await supabase.from('chronicle_batches').select('*').eq('game_id', gameId).in('status', ['pending', 'collecting']).order('created_at', { ascending: true })
  if (error) return jsonResponse(500, { ok: false, error: error.message })
  const rows = (data ?? []) as BatchRow[]
  if (!rows.length && !wait) return jsonResponse(200, { ok: true, pending: 0 })
  const ctx = await loadGameContext(supabase, gameId, callerUserId)
  if (!ctx) return jsonResponse(404, { ok: false, error: 'Game not found, or has no state yet.' })
  if (!ctx.players.some((p) => p.user_id === callerUserId) && !ctx.isOwnerOrAdmin) return jsonResponse(403, { ok: false, error: 'Only the players of this game may collect its batches.' })
  const ai = findGameDefinition(ctx.gameState.state.gameType, ctx.gameState.state.rulesVersion)?.chronicleAI
  // The request someone is waiting on first.
  rows.sort((a, b) => Number(b.id === wait) - Number(a.id === wait))
  let pending = 0
  let collected = 0
  for (const row of rows) {
    const claimedAgo = row.claimed_at ? Date.now() - Date.parse(row.claimed_at) : Infinity
    if ((row.status === 'collecting' && claimedAgo < STALE_CLAIM_MS) || collected >= COLLECT_PER_CALL) {
      pending++
      continue
    }
    let state: BatchState
    try {
      state = await batchState(apiKey, row.batch_id)
    } catch (error) {
      if (Date.now() - Date.parse(row.created_at) < BATCH_LIFETIME_MS) {
        pending++
        continue
      }
      state = { state: 'ended', error: `its results are gone (${String((error as Error)?.message ?? error)})` }
    }
    if (state.state === 'processing') {
      pending++
      continue
    }
    const { data: claimed } = await supabase.from('chronicle_batches').update({ status: 'collecting', claims: row.claims + 1, claimed_at: new Date().toISOString() }).eq('id', row.id).eq('claims', row.claims).select('id')
    if (!claimed?.length) {
      pending++
      continue
    }
    collected++
    let outcome: Outcome | 'resent'
    try {
      // Collectors that died on it (out of CPU time) left no error behind, only the count.
      if (row.claims >= MAX_CLAIMS) throw new Error('every try at it was cut off')
      outcome = ai ? await finishBatch(supabase, apiKey, ai, row, state) : { status: 400, body: { ok: false, error: 'This game has no chronicle for Claude.' } }
    } catch (error) {
      // One row's failure must not stop the others, nor leave it to be retried for ever.
      console.error('[chronicle-ai] collect', row.id, error)
      if (row.claims + 1 < MAX_CLAIMS) {
        await supabase.from('chronicle_batches').update({ status: 'pending', claimed_at: null }).eq('id', row.id)
        pending++
        continue
      }
      outcome = { status: 500, body: { ok: false, error: `Claude’s answer couldn’t be kept: ${String((error as { message?: unknown } | null)?.message ?? error)}` } }
    }
    if (outcome === 'resent') pending++
    else await supabase.from('chronicle_batches').update({ status: outcome.status < 300 ? 'done' : 'failed', outcome, ended_at: new Date().toISOString() }).eq('id', row.id)
  }
  let waited: { status: string; outcome: Outcome | null } | null = null
  if (wait) {
    const { data: row } = await supabase.from('chronicle_batches').select('status, outcome').eq('id', wait).eq('game_id', gameId).maybeSingle()
    waited = row ? { status: (row as BatchRow).status, outcome: (row as BatchRow).outcome } : { status: 'missing', outcome: null }
  }
  return jsonResponse(200, { ok: true, pending, ...(waited ? { request: waited } : {}) })
}

/** Keeps an ended batch's reply; a fix round goes out as another batch ('resent': the row is pending again). */
async function finishBatch(supabase: SupabaseClient, apiKey: string, ai: ChronicleAI, row: BatchRow, state: Exclude<BatchState, { state: 'processing' }>): Promise<Outcome | 'resent'> {
  const usage: ClaudeUsage = emptyUsage()
  const r = row.request
  const log: Logger = (fields) => console.log(JSON.stringify({ evt: 'chronicle-ai', gameId: row.game_id, kind: row.kind, model: r.model, effort: r.effort, batch: row.batch_id, ...usage, ...fields }))
  const failed = (error: string): Outcome => {
    log({ ok: false, error })
    return { status: 502, body: { ok: false, error } }
  }
  if ('error' in state) return failed(`Claude couldn’t answer the batch: ${state.error}`)
  const messages: ClaudeMessage[] = [{ role: 'user', content: promptContent(r.prompt) }]
  let reply: string
  try {
    reply = replyOf(state.message, messages, usage)
  } catch (error) {
    return failed(`Claude couldn’t answer: ${String((error as Error)?.message ?? error)}`)
  }
  const p: KeepParams = { supabase, gameId: row.game_id, callerUserId: row.caller_user_id, ai, kind: row.kind, context: row.context, playerId: row.player_id }
  let resent = false
  const outcome = await keepReply(p, reply, row.fixed, async (message) => {
    messages.push({ role: 'user', content: message })
    const request: ClaudeRequest = { system: r.system, messages, model: r.model, effort: r.effort, maxTokens: r.maxTokens }
    try {
      const batchId = await submitBatch(apiKey, request)
      await supabase.from('chronicle_batches').update({ batch_id: batchId, fixed: true, status: 'pending', claimed_at: null }).eq('id', row.id)
      log({ ok: true, fixing: batchId })
      resent = true
      return { status: 202, body: { ok: true, text: '', stored: false, pending: true } }
    } catch (error) {
      return failed(`Claude couldn’t take the fix: ${String((error as Error)?.message ?? error)}`)
    }
  }, log)
  return resent ? 'resent' : outcome
}
