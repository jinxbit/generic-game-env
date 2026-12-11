// Claude and a game's chronicle, for a game whose definition has a
// `chronicleAI` (packages/sdk/src/gameDefinition.ts) — in 7 Ages: the chapter
// written after every round, a question to the chronicler, "Tell it as one
// story" and the encyclopedia's articles.
//
// Request body: `{ gameId, kind, system, prompt, context?, effort?,
// maxTokens?, background? }` (ChronicleAIRequest, packages/sdk/src/ui.ts).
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
// Needs the `ANTHROPIC_API_KEY` secret (503 without it); see _shared/claude.ts.
// One log line per request (`evt: 'chronicle-ai'`) carries the tokens used and
// the time taken, to measure what a chapter or an article costs.
import { findGameDefinition, type Action, type ChronicleAI } from '@game-platform/sdk'
import type { SupabaseClient } from 'jsr:@supabase/supabase-js@2'
import {
  applyActionEnforced,
  corsHeaders,
  getCallerUserId,
  jsonResponse,
  loadGameContext,
  loadRandomSeed,
  redactedViewer,
  requiresOwnerOverride,
  sendViewPush,
  serviceRoleClient,
  viewPushMessages,
  writeGameStateCAS,
} from '../_shared/gameEnforcement.ts'
import { anthropicKey, askClaude, CHRONICLE_MODEL, emptyUsage, promptContent, type ClaudeMessage, type Effort } from '../_shared/claude.ts'

/** A brief for a long game runs to a few hundred thousand tokens; this keeps a runaway request from spending far more. */
const MAX_PROMPT = 3_000_000
const MAX_SYSTEM = 50_000
const WRITE_ATTEMPTS = 4

interface Body {
  gameId?: unknown
  kind?: unknown
  system?: unknown
  prompt?: unknown
  context?: unknown
  effort?: unknown
  maxTokens?: unknown
  background?: unknown
}

type Outcome = { status: number; body: Record<string, unknown> }

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })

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
  const { gameId, kind, system, prompt } = body
  if (typeof gameId !== 'string' || typeof kind !== 'string' || typeof system !== 'string' || typeof prompt !== 'string' || !prompt.trim()) {
    return jsonResponse(400, { ok: false, error: 'Request body must be { gameId, kind, system, prompt }.' })
  }
  if (prompt.length > MAX_PROMPT || system.length > MAX_SYSTEM) return jsonResponse(413, { ok: false, error: 'That request is too long.' })
  const effort: Effort = body.effort === 'low' || body.effort === 'high' ? body.effort : 'medium'
  const maxTokens = typeof body.maxTokens === 'number' && body.maxTokens >= 1000 && body.maxTokens <= 64000 ? Math.floor(body.maxTokens) : 32000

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

  const work = run({ supabase, gameId, callerUserId, ai, kind, system, prompt: fullPrompt, context: body.context, effort, maxTokens, playerId, apiKey })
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

async function run(p: {
  supabase: SupabaseClient
  gameId: string
  callerUserId: string
  ai: ChronicleAI
  kind: string
  system: string
  prompt: string
  context: unknown
  effort: Effort
  maxTokens: number
  playerId: string
  apiKey: string
}): Promise<Outcome> {
  const started = Date.now()
  const usage = emptyUsage()
  const log = (fields: Record<string, unknown>) =>
    console.log(JSON.stringify({ evt: 'chronicle-ai', gameId: p.gameId, kind: p.kind, model: CHRONICLE_MODEL, effort: p.effort, seconds: Math.round((Date.now() - started) / 1000), ...usage, ...fields }))
  const fail = (status: number, error: string, extra: Record<string, unknown> = {}): Outcome => {
    log({ ok: false, error })
    return { status, body: { ok: false, error, ...extra } }
  }
  try {
    const messages: ClaudeMessage[] = [{ role: 'user', content: promptContent(p.prompt) }]
    const ask = () => askClaude(p.apiKey, { system: p.system, messages, effort: p.effort, maxTokens: p.maxTokens, usage })
    let reply = await ask()
    let fixed = false
    for (let attempt = 0; attempt < WRITE_ATTEMPTS; attempt++) {
      const ctx = await loadGameContext(p.supabase, p.gameId, p.callerUserId)
      if (!ctx) return fail(404, 'The game is gone.')
      const state = ctx.gameState.state
      const kept = p.ai.keep(p.kind, reply, state, p.context, p.playerId, fixed)
      if (!kept.ok) {
        if (kept.fix && !fixed) {
          fixed = true
          messages.push({ role: 'user', content: kept.fix })
          reply = await ask()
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
      const version = await writeGameStateCAS(p.supabase, p.gameId, result.state, ctx.gameState.version)
      if (version !== null) {
        // Like every write endpoint's respondToWrite: each player gets their view of it pushed.
        await sendViewPush(viewPushMessages(ctx, result.state, version, state.actionHistory.length))
        log({ ok: true, stored: true, fixed })
        return { status: 200, body: { ok: true, text: kept.text, stored: true } }
      }
    }
    return fail(409, 'The game kept changing while this was stored. Try again.')
  } catch (error) {
    return fail(502, `Claude couldn’t answer: ${String((error as Error)?.message ?? error)}`)
  }
}
