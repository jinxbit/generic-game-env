// Writes the next chapter of a game's chronicle with Claude, on the server,
// for a game whose definition has a `chronicleWriter`
// (packages/sdk/src/gameDefinition.ts) — 7 Ages after every full round.
//
// Called two ways:
// - by apply-action, with the service-role key, right after a write the
//   game's `chronicleWriter.due` says ends a round (fire and forget);
// - by a seated player (or the room owner, or an admin) with their own JWT,
//   from the game's "Write a chapter now" button.
//
// Request body: `{ gameId: string }`. It answers 202 at once and does the
// work in the background (EdgeRuntime.waitUntil), so neither caller waits for
// the model: the chapter reaches the players the way every move does, as a
// write to game_state.
//
// The chapter is stored as an ordinary logged action, built by the game
// (`chronicleWriter.toAction`) and applied through applyActionEnforced and the
// same compare-and-swap write as apply-action's, so replay, the view log and
// undo treat it like any other move. It is not written while a move is undone
// and waiting to be redone: appending would discard that move.
//
// Needs the `ANTHROPIC_API_KEY` secret (`supabase secrets set`). Without it the
// function answers 503 and apply-action never calls it. `CHRONICLE_MODEL`
// (default claude-opus-5-5) and `CHRONICLE_EFFORT` (default medium) tune it.
// One log line per chapter (`evt: 'chronicle'`) carries the tokens used and the
// time taken, to measure what a chapter costs.
import Anthropic from 'npm:@anthropic-ai/sdk@1.17.0'
import { findGameDefinition, redoableTail, type Action, type ChronicleChatLine, type ChronicleWriter, type GameState } from '@game-platform/sdk'
import type { SupabaseClient } from 'jsr:@supabase/supabase-js@2'
import {
  applyActionEnforced,
  corsHeaders,
  getCallerUserId,
  jsonResponse,
  loadGameContext,
  loadRandomSeed,
  sendViewPush,
  serviceRoleClient,
  viewPushMessages,
  writeGameStateCAS,
} from '../_shared/gameEnforcement.ts'

/** The Edge Runtime's background-task hook; absent outside it (the in-process test stack). */
const edgeRuntime = (globalThis as unknown as { EdgeRuntime?: { waitUntil(promise: Promise<unknown>): void } }).EdgeRuntime

const MODEL = Deno.env.get('CHRONICLE_MODEL') || 'claude-opus-5-5'
const EFFORT = (Deno.env.get('CHRONICLE_EFFORT') || 'medium') as 'low' | 'medium' | 'high' | 'xhigh' | 'max'
/** How many times to retry the compare-and-swap write when a move lands while the chapter is stored. */
const WRITE_ATTEMPTS = 4

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })

  const apiKey = Deno.env.get('ANTHROPIC_API_KEY')
  if (!apiKey) return jsonResponse(503, { ok: false, error: 'The chronicler is not set up on this server (no ANTHROPIC_API_KEY).' })

  let gameId: string
  try {
    gameId = (await req.json())?.gameId
  } catch {
    return jsonResponse(400, { ok: false, error: 'Invalid JSON body.' })
  }
  if (typeof gameId !== 'string' || !gameId) return jsonResponse(400, { ok: false, error: 'Request body must be { gameId }.' })

  const supabase = serviceRoleClient()
  const internal = req.headers.get('Authorization') === `Bearer ${Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')}`
  let callerUserId = ''
  if (!internal) {
    const caller = await getCallerUserId(req)
    if (!caller) return jsonResponse(401, { ok: false, error: 'Not authenticated.' })
    callerUserId = caller
  }
  const ctx = await loadGameContext(supabase, gameId, callerUserId)
  if (!ctx) return jsonResponse(404, { ok: false, error: 'Game not found, or has no state yet.' })
  if (!internal && !ctx.isOwnerOrAdmin && !ctx.players.some((p) => p.user_id === callerUserId)) {
    return jsonResponse(403, { ok: false, error: 'Only the players of this game may ask for a chapter.' })
  }
  const writer = chronicleWriterOf(ctx.gameState.state)
  if (!writer) return jsonResponse(400, { ok: false, error: 'This game has no chronicler.' })

  const work = writeChapter(supabase, gameId, writer, new Anthropic({ apiKey })).catch((error) => {
    console.error(JSON.stringify({ evt: 'chronicle', gameId, ok: false, error: String(error?.message ?? error) }))
  })
  if (edgeRuntime) {
    edgeRuntime.waitUntil(work)
    return jsonResponse(202, { ok: true, status: 'writing' })
  }
  await work
  return jsonResponse(200, { ok: true, status: 'done' })
})

function chronicleWriterOf(state: GameState): ChronicleWriter | null {
  return findGameDefinition(state.gameType, state.rulesVersion)?.chronicleWriter ?? null
}

async function writeChapter(supabase: SupabaseClient, gameId: string, writer: ChronicleWriter, client: Anthropic): Promise<void> {
  const started = Date.now()
  const first = await loadGameContext(supabase, gameId, '')
  if (!first) return
  const request = writer.request(first.gameState.state, { chat: await loadChat(supabase, gameId) })
  if (!request) {
    console.log(JSON.stringify({ evt: 'chronicle', gameId, ok: true, skipped: 'nothing new' }))
    return
  }

  const messages: Anthropic.Beta.BetaMessageParam[] = [{ role: 'user', content: request.brief }]
  const usage = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 }
  const ask = async (): Promise<string> => {
    const message = await client.beta.messages
      .stream({
        model: MODEL,
        max_tokens: 64000,
        betas: ['server-side-fallback-2026-07-01'],
        fallbacks: 'default',
        thinking: { type: 'adaptive' },
        output_config: { effort: EFFORT },
        // The instructions and the brief's stable head are cached between the first answer and a fix.
        cache_control: { type: 'ephemeral' },
        system: request.system,
        messages,
      })
      .finalMessage()
    usage.input += message.usage.input_tokens
    usage.output += message.usage.output_tokens
    usage.cacheRead += message.usage.cache_read_input_tokens ?? 0
    usage.cacheWrite += message.usage.cache_creation_input_tokens ?? 0
    if (message.stop_reason === 'refusal') throw new Error('The model declined to write the chapter.')
    if (message.stop_reason === 'max_tokens') throw new Error('The chapter ran past the token limit.')
    messages.push({ role: 'assistant', content: message.content })
    return message.content.flatMap((block) => (block.type === 'text' ? [block.text] : [])).join('')
  }

  let reply = await ask()
  let fixed = false
  for (let attempt = 0; attempt < WRITE_ATTEMPTS; attempt++) {
    const ctx = await loadGameContext(supabase, gameId, '')
    if (!ctx) return
    const state = ctx.gameState.state
    if (redoableTail(state.actionHistory).length) {
      log(gameId, started, usage, { ok: false, skipped: 'a move is undone; the next round’s chapter will cover this one' })
      return
    }
    const built = writer.toAction(reply, state, request.context)
    if (!built.ok) {
      if (built.fix && !fixed) {
        fixed = true
        messages.push({ role: 'user', content: built.fix })
        reply = await ask()
        attempt--
        continue
      }
      log(gameId, started, usage, { ok: false, error: built.error })
      return
    }
    const result = applyActionEnforced(state, built.action as Action, await loadRandomSeed(supabase, gameId), ctx)
    if (!result.ok) {
      log(gameId, started, usage, { ok: false, error: result.error })
      return
    }
    const version = await writeGameStateCAS(supabase, gameId, result.state, ctx.gameState.version)
    if (version !== null) {
      // Like every write endpoint's respondToWrite: each player gets their view of the new chapter pushed.
      await sendViewPush(viewPushMessages(ctx, result.state, version, state.actionHistory.length))
      log(gameId, started, usage, { ok: true, fixed })
      return
    }
  }
  log(gameId, started, usage, { ok: false, error: 'The game kept changing while the chapter was stored.' })
}

function log(gameId: string, started: number, usage: Record<string, number>, fields: Record<string, unknown>): void {
  console.log(JSON.stringify({ evt: 'chronicle', gameId, model: MODEL, effort: EFFORT, seconds: Math.round((Date.now() - started) / 1000), ...usage, ...fields }))
}

/** The room's chat, oldest first, each sender by their seat's name. */
async function loadChat(supabase: SupabaseClient, gameId: string): Promise<ChronicleChatLine[]> {
  const [{ data: rows, error }, { data: players }] = await Promise.all([
    supabase.from('chat_messages').select('sender_id, body, created_at').eq('game_id', gameId).order('created_at', { ascending: true }).limit(5000),
    supabase.from('players').select('user_id, display_name').eq('game_id', gameId),
  ])
  if (error) return []
  const names = new Map(((players ?? []) as { user_id: string; display_name: string }[]).map((p) => [p.user_id, p.display_name]))
  return ((rows ?? []) as { sender_id: string; body: string; created_at: string }[]).map((r) => ({ author: names.get(r.sender_id) ?? 'Player', text: r.body, at: r.created_at }))
}
