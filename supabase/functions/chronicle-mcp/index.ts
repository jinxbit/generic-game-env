// The chronicle connector: lets a player connect their own Claude (claude.ai,
// Settings > Connectors > Add custom connector) to their games and ask it about
// the story. The tools are the games' own (GameDefinition.chronicleAI.tools)
// and read the stored state. A game's `write` tools (Lior, 9 Dec 2026: "Can
// the MCP trigger actions? If yes, allow it to do the ux's actions") also
// return an action: on a player's own link it is submitted for that player's
// seat through the same enforced path as any move (applyActionEnforced, a
// compare-and-swap write, the view push), re-running the tool on the fresh
// state if the game moved meanwhile. A room link has no player behind it,
// so it lists and runs the read tools only.
// Lior, 8 Dec 2026: first "connect to a specific room, and ask questions about
// the narrative", then, the same night, one connector for all his games, so
// that no game needs setting up on its own.
//
// Three ways in:
// - POST `{}` with a player's JWT (the game's "Connect your own Claude"
//   button): answers `{ ok, url }`, the player's own connector link,
//   `/functions/v1/chronicle-mcp/u/<userId>/<key>`. Its tools take a `game`
//   (room name, room code or id; `list_games` lists them) and reach every game
//   the player sits in or owns, as long as they still do.
// - The room link of the first version, `/functions/v1/chronicle-mcp/<gameId>/<key>`
//   (POST `{ gameId }` still hands it out): one game, tools without `game`.
// Both links are MCP servers over Streamable HTTP (JSON responses, no
// streaming) with no other sign-in, so anyone holding one can read what it
// reaches. Each key is an HMAC under the service-role key, so it can't be
// guessed and needs no table; it can't be revoked short of rotating that key.
//
// `verify_jwt = false` in config.toml, because claude.ai sends no Supabase
// token: this function checks the caller itself, by JWT or by key.
import { findGameDefinition, listGames, type Action, type ChronicleTool, type ChronicleToolResult, type GameState } from '@game-platform/sdk'
import type { SupabaseClient } from 'jsr:@supabase/supabase-js@2'
import { selectByIds } from '../../../src/lib/idBatches.ts'
import { applyActionEnforced, corsHeaders, getCallerUserId, historyStorageOf, jsonResponse, loadGameContext, loadRandomSeed, requiresOwnerOverride, sendViewPush, serveGameEndpoint, serviceRoleClient, viewPushMessages, writeGameStateCAS } from '../_shared/gameEnforcement.ts'

/** No signed-in user behind a room-link call (profiles.user_id is a uuid, so not ''). */
const NO_USER = '00000000-0000-0000-0000-000000000000'
const PROTOCOL_VERSIONS = ['2025-06-18', '2025-03-26', '2024-11-05']

async function linkKey(subject: string): Promise<string> {
  const secret = new TextEncoder().encode(Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
  const key = await crypto.subtle.importKey('raw', secret, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  const mac = new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(subject)))
  return btoa(String.fromCharCode(...mac)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '').slice(0, 32)
}
const roomKey = (gameId: string) => linkKey(`chronicle-mcp:${gameId}`)
const userKey = (userId: string) => linkKey(`chronicle-mcp-user:${userId}`)

function same(a: string, b: string): boolean {
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return diff === 0
}

const rpc = (id: unknown, result: unknown) => jsonResponse(200, { jsonrpc: '2.0', id, result })
const rpcError = (id: unknown, code: number, message: string) => jsonResponse(200, { jsonrpc: '2.0', id: id ?? null, error: { code, message } })
const toolText = (id: unknown, text: string, isError = false) => rpc(id, { content: [{ type: 'text', text }], ...(isError ? { isError: true } : {}) })

const WRITE_ATTEMPTS = 3

/**
 * Run a game's tool for a caller: a read tool on the stored state; a write
 * tool's action submitted for the caller's seat, as chronicle-ai stores
 * Claude's replies (the same enforced apply and compare-and-swap write).
 */
async function runTool(supabase: SupabaseClient, gameId: string, userId: string | null, name: string, args: Record<string, unknown>): Promise<{ text: string; isError?: boolean } | { unknown: true }> {
  for (let attempt = 0; attempt < WRITE_ATTEMPTS; attempt++) {
    const ctx = await loadGameContext(supabase, gameId, userId ?? NO_USER)
    if (!ctx) return { text: 'That game has no state yet.', isError: true }
    const state = ctx.gameState.state as GameState
    const tool = (findGameDefinition(state.gameType, state.rulesVersion)?.chronicleAI?.tools ?? []).find((t) => t.name === name)
    if (!tool || (tool.write && !userId)) return { unknown: true }
    const playerId = userId ? (ctx.players.find((p) => p.user_id === userId)?.id ?? null) : null
    const raw = tool.run(state, args, { playerId })
    const result: ChronicleToolResult = typeof raw === 'string' ? { text: raw } : raw
    if (!result.action || result.isError) return result
    if (!tool.write || !playerId) return { text: 'Only a player of this game can change it.', isError: true }
    if (ctx.game.play_mode !== 'hotseat' && requiresOwnerOverride(state.actionHistory, playerId)) return { text: 'Not kept: a move is undone and waiting to be redone.', isError: true }
    const applied = applyActionEnforced(state, result.action as Action, await loadRandomSeed(supabase, gameId), ctx)
    if (!applied.ok) return { text: `Not kept: ${applied.error}`, isError: true }
    const version = await writeGameStateCAS(supabase, gameId, applied.state, ctx.gameState.version, historyStorageOf(ctx))
    if (version !== null) {
      await sendViewPush(viewPushMessages(ctx, applied.state, version, state.actionHistory.length))
      return { text: result.text }
    }
  }
  return { text: 'The game kept changing while this was stored. Try again.', isError: true }
}

/** Game types whose definition offers chronicle tools. */
const chronicleGameTypes = () => listGames().filter((d) => d.chronicleAI?.tools?.length).map((d) => d.id)

interface RoomRow {
  id: string
  name: string
  room_code: string
  game_type: string
  status: string
  created_by: string
}

/** The rooms a user sits in or owns, of games with a chronicle, newest first. */
async function roomsOf(supabase: SupabaseClient, userId: string): Promise<RoomRow[]> {
  const types = chronicleGameTypes()
  if (!types.length) return []
  const { data: seats, error: seatError } = await supabase.from('players').select('game_id').eq('user_id', userId)
  if (seatError) throw seatError
  const ids = [...new Set((seats ?? []).map((s: { game_id: string }) => s.game_id))]
  const columns = 'id, name, room_code, game_type, status, created_by, created_at'
  const [seated, owned] = await Promise.all([
    selectByIds<RoomRow & { created_at: string }>(ids, (batch) => supabase.from('games').select(columns).in('id', batch).in('game_type', types)),
    supabase.from('games').select(columns).eq('created_by', userId).in('game_type', types),
  ])
  if (owned.error) throw owned.error
  const byId = new Map<string, RoomRow & { created_at: string }>()
  for (const g of [...seated, ...((owned.data ?? []) as (RoomRow & { created_at: string })[])]) byId.set(g.id, g)
  return [...byId.values()].filter((g) => g.status !== 'lobby' && g.status !== 'canceled').sort((a, b) => b.created_at.localeCompare(a.created_at))
}

/** A room by id, room code or name (case-insensitive; a unique start of the name will do). */
function pickRoom(rooms: RoomRow[], wanted: string): RoomRow | string {
  const w = wanted.trim().toLowerCase()
  if (!w) return 'Say which game: its name, room code or id (`list_games` lists them).'
  const exact = rooms.filter((r) => r.id === w || r.room_code.toLowerCase() === w || r.name.toLowerCase() === w)
  if (exact.length === 1) return exact[0]
  const partial = exact.length ? exact : rooms.filter((r) => r.name.toLowerCase().includes(w))
  if (partial.length === 1) return partial[0]
  if (!partial.length) return `None of your games is called “${wanted}”. Your games: ${rooms.map((r) => `${r.name} (${r.room_code})`).join(', ') || 'none'}.`
  return `Several of your games match “${wanted}”: ${partial.map((r) => `${r.name} (room code ${r.room_code})`).join(', ')}. Name one by its room code.`
}

const LIST_GAMES = {
  name: 'list_games',
  description: 'Start here: the games you play or host that have a chronicle, newest first, with their room codes. Pass a game’s name or room code as `game` to the other tools.',
  inputSchema: { type: 'object', properties: {} },
}

const ALL_GAMES_INSTRUCTIONS = [
  'This connects you to the board games this player plays on their game site, and to each game’s chronicle: the game’s history as dated annals and the sources found about them, with an encyclopedia.',
  'Call `list_games` first to see their games, then pass `game` (its name or room code) to the other tools. If the player doesn’t say which game, use the newest, and say which one you used.',
].join('\n')

serveGameEndpoint('chronicle-mcp', handleRequest, { ...corsHeaders, 'Access-Control-Allow-Headers': `${corsHeaders['Access-Control-Allow-Headers']}, mcp-protocol-version, mcp-session-id` })

async function handleRequest(req: Request): Promise<Response> {
  const path = new URL(req.url).pathname.split('/').filter(Boolean)
  const at = path.indexOf('chronicle-mcp')
  const rest = at >= 0 ? path.slice(at + 1) : []

  // The button: a player asks for their link (or, with a gameId, a room's).
  if (!rest.length) {
    if (req.method !== 'POST') return jsonResponse(405, { ok: false, error: 'POST to get your connector link.' })
    const caller = await getCallerUserId(req)
    if (!caller) return jsonResponse(401, { ok: false, error: 'Not authenticated.' })
    let body: { gameId?: unknown }
    try {
      body = await req.json()
    } catch {
      body = {}
    }
    const base = `${Deno.env.get('SUPABASE_URL')}/functions/v1/chronicle-mcp`
    if (typeof body.gameId !== 'string') return jsonResponse(200, { ok: true, url: `${base}/u/${caller}/${await userKey(caller)}` })
    const ctx = await loadGameContext(serviceRoleClient(), body.gameId, caller)
    if (!ctx) return jsonResponse(404, { ok: false, error: 'Game not found.' })
    if (!ctx.isOwnerOrAdmin && !ctx.players.some((p) => p.user_id === caller)) return jsonResponse(403, { ok: false, error: 'Only the players of this game get its connector.' })
    if (!findGameDefinition(ctx.gameState.state.gameType, ctx.gameState.state.rulesVersion)?.chronicleAI?.tools?.length) return jsonResponse(400, { ok: false, error: 'This game has no chronicle to connect to.' })
    return jsonResponse(200, { ok: true, url: `${base}/${body.gameId}/${await roomKey(body.gameId)}` })
  }

  // The connector itself: a player's link (u/<userId>/<key>) or a room's (<gameId>/<key>).
  const userId = rest[0] === 'u' ? rest[1] : null
  const gameId = userId ? null : rest[0]
  const key = userId ? rest[2] : rest[1]
  const expected = userId ? await userKey(userId) : await roomKey(gameId!)
  if (!key || !same(key, expected)) return jsonResponse(404, { error: 'Unknown connector link.' })
  if (req.method === 'GET') return new Response('This MCP server answers POST only (no event stream).', { status: 405, headers: { ...corsHeaders, Allow: 'POST' } })
  if (req.method === 'DELETE') return new Response(null, { status: 204, headers: corsHeaders })
  if (req.method !== 'POST') return jsonResponse(405, { error: 'POST only.' })

  let message: { jsonrpc?: string; id?: unknown; method?: string; params?: Record<string, unknown> }
  try {
    message = await req.json()
  } catch {
    return rpcError(null, -32700, 'Parse error')
  }
  if (Array.isArray(message)) return rpcError(null, -32600, 'Batches are not supported.')
  const { id, method, params = {} } = message
  // Notifications (no id) get no answer.
  if (id === undefined || id === null) return new Response(null, { status: 202, headers: corsHeaders })

  const supabase = serviceRoleClient()
  // The tools on offer: a room's game's own; across games, every chronicle game's (by name), each taking a `game`.
  let tools: ChronicleTool[] = []
  let instructions = ALL_GAMES_INSTRUCTIONS
  if (gameId) {
    const ctx = await loadGameContext(supabase, gameId, NO_USER)
    if (!ctx) return rpcError(id, -32001, 'This game is gone.')
    const ai = findGameDefinition(ctx.gameState.state.gameType, ctx.gameState.state.rulesVersion)?.chronicleAI
    tools = (ai?.tools ?? []).filter((t) => !t.write)
    instructions = ai?.connectorInstructions ?? 'Read-only tools over one game’s chronicle.'
  } else {
    const seen = new Set<string>()
    for (const d of listGames()) {
      for (const t of d.chronicleAI?.tools ?? []) {
        if (seen.has(t.name)) continue
        seen.add(t.name)
        tools.push(t as ChronicleTool)
      }
      if (d.chronicleAI?.connectorInstructions) instructions += `\n\n${d.chronicleAI.connectorInstructions}`
    }
  }

  switch (method) {
    case 'initialize': {
      const asked = typeof params.protocolVersion === 'string' ? params.protocolVersion : ''
      return rpc(id, {
        protocolVersion: PROTOCOL_VERSIONS.includes(asked) ? asked : PROTOCOL_VERSIONS[0],
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: 'game-chronicle', version: '2.0.0' },
        instructions,
      })
    }
    case 'ping':
      return rpc(id, {})
    case 'tools/list': {
      const listed = tools.map((t) => {
        const schema = t.inputSchema as { properties?: Record<string, unknown>; required?: string[] }
        const inputSchema = gameId ? t.inputSchema : { ...schema, type: 'object', properties: { game: { type: 'string', description: 'The game: its name or room code (see list_games).' }, ...(schema.properties ?? {}) }, required: ['game', ...(schema.required ?? [])] }
        return { name: t.name, description: t.description, inputSchema, annotations: { readOnlyHint: !t.write, ...(t.write ? { destructiveHint: !!t.destructive } : {}) } }
      })
      return rpc(id, { tools: gameId ? listed : [{ ...LIST_GAMES, annotations: { readOnlyHint: true } }, ...listed] })
    }
    case 'tools/call': {
      const args = (params.arguments ?? {}) as Record<string, unknown>
      try {
        let room: string
        if (gameId) room = gameId
        else {
          const rooms = await roomsOf(supabase, userId!)
          if (params.name === LIST_GAMES.name) {
            if (!rooms.length) return toolText(id, 'You have no started games with a chronicle yet.')
            const meta = await selectByIds<{ game_id: string; status: string; turn: number; updated_at: string }>(rooms.map((r) => r.id), (batch) => supabase.from('game_state_meta').select('game_id, status, turn, updated_at').in('game_id', batch))
            const metaOf = new Map(meta.map((m) => [m.game_id, m]))
            return toolText(id, rooms.map((r) => {
              const m = metaOf.get(r.id)
              // The room's own status stays 'active' when its game ends (GameRow, src/lib/dbTypes.ts).
              return `- **${r.name}** (room code ${r.room_code}, ${r.game_type}, ${m?.status === 'completed' ? 'finished' : 'in play'}${m ? `, turn ${m.turn}, last move ${m.updated_at.slice(0, 10)}` : ''}${r.created_by === userId ? ', you host it' : ''})`
            }).join('\n'))
          }
          const picked = pickRoom(rooms, String(args.game ?? rooms[0]?.id ?? ''))
          if (typeof picked === 'string') return toolText(id, picked, true)
          // Still seated or still the owner: roomsOf only returns such rooms.
          room = picked.id
        }
        const out = await runTool(supabase, room, userId, String(params.name), args)
        if ('unknown' in out) return rpcError(id, -32602, `Unknown tool for this game: ${String(params.name)}`)
        return toolText(id, out.text, !!out.isError)
      } catch (error) {
        return toolText(id, `That failed: ${String((error as Error)?.message ?? error)}`, true)
      }
    }
    case 'resources/list':
      return rpc(id, { resources: [] })
    case 'prompts/list':
      return rpc(id, { prompts: [] })
    default:
      return rpcError(id, -32601, `Method not found: ${String(method)}`)
  }
}
