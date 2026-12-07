// A room's MCP connector: lets a player connect their own Claude (claude.ai,
// Settings > Connectors > Add custom connector) to one game and ask it about
// the story. Read-only: the tools are the game's (GameDefinition.chronicleAI.tools)
// and read the stored state, nothing else. Lior, 8 Dec 2026: "connect to a
// specific room, and ask questions about the narrative".
//
// Two ways in:
// - POST `{ gameId }` with a player's JWT (the game's "Connect your Claude"
//   button): answers `{ ok, url }`, the room's private connector link.
// - The link itself, `/functions/v1/chronicle-mcp/<gameId>/<key>`: an MCP
//   server over Streamable HTTP (JSON responses, no streaming), with no other
//   sign-in, so anyone holding the link can read that room's chronicle. The
//   key is an HMAC of the game id under the service-role key, so it can't be
//   guessed and needs no table; it can't be revoked short of rotating that key.
//
// `verify_jwt = false` in config.toml, because claude.ai sends no Supabase
// token: this function checks the caller itself, by JWT or by key.
import { findGameDefinition, type ChronicleTool, type GameState } from '@game-platform/sdk'
import { corsHeaders, getCallerUserId, jsonResponse, loadGameContext, serviceRoleClient } from '../_shared/gameEnforcement.ts'

/** No signed-in user behind a link call (profiles.user_id is a uuid, so not ''). */
const NO_USER = '00000000-0000-0000-0000-000000000000'
const PROTOCOL_VERSIONS = ['2025-06-18', '2025-03-26', '2024-11-05']

async function roomKey(gameId: string): Promise<string> {
  const secret = new TextEncoder().encode(Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
  const key = await crypto.subtle.importKey('raw', secret, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  const mac = new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`chronicle-mcp:${gameId}`)))
  return btoa(String.fromCharCode(...mac)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '').slice(0, 32)
}

function same(a: string, b: string): boolean {
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return diff === 0
}

const rpc = (id: unknown, result: unknown) => jsonResponse(200, { jsonrpc: '2.0', id, result })
const rpcError = (id: unknown, code: number, message: string) => jsonResponse(200, { jsonrpc: '2.0', id: id ?? null, error: { code, message } })

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: { ...corsHeaders, 'Access-Control-Allow-Headers': `${corsHeaders['Access-Control-Allow-Headers']}, mcp-protocol-version, mcp-session-id` } })
  const path = new URL(req.url).pathname.split('/').filter(Boolean)
  const at = path.indexOf('chronicle-mcp')
  const [gameId, key] = at >= 0 ? path.slice(at + 1) : []

  // The button: a player of the game asks for its link.
  if (!gameId) {
    if (req.method !== 'POST') return jsonResponse(405, { ok: false, error: 'POST { gameId } to get a room’s connector link.' })
    const caller = await getCallerUserId(req)
    if (!caller) return jsonResponse(401, { ok: false, error: 'Not authenticated.' })
    let body: { gameId?: unknown }
    try {
      body = await req.json()
    } catch {
      return jsonResponse(400, { ok: false, error: 'Invalid JSON body.' })
    }
    if (typeof body.gameId !== 'string') return jsonResponse(400, { ok: false, error: 'Request body must be { gameId }.' })
    const ctx = await loadGameContext(serviceRoleClient(), body.gameId, caller)
    if (!ctx) return jsonResponse(404, { ok: false, error: 'Game not found.' })
    if (!ctx.isOwnerOrAdmin && !ctx.players.some((p) => p.user_id === caller)) return jsonResponse(403, { ok: false, error: 'Only the players of this game get its connector.' })
    if (!findGameDefinition(ctx.gameState.state.gameType, ctx.gameState.state.rulesVersion)?.chronicleAI?.tools?.length) return jsonResponse(400, { ok: false, error: 'This game has no chronicle to connect to.' })
    return jsonResponse(200, { ok: true, url: `${Deno.env.get('SUPABASE_URL')}/functions/v1/chronicle-mcp/${body.gameId}/${await roomKey(body.gameId)}` })
  }

  // The connector itself.
  if (!key || !same(key, await roomKey(gameId))) return jsonResponse(404, { error: 'Unknown connector link.' })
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

  const ctx = await loadGameContext(serviceRoleClient(), gameId, NO_USER)
  if (!ctx) return rpcError(id, -32001, 'This game is gone.')
  const state = ctx.gameState.state as GameState
  const ai = findGameDefinition(state.gameType, state.rulesVersion)?.chronicleAI
  const tools: ChronicleTool[] = ai?.tools ?? []

  switch (method) {
    case 'initialize': {
      const asked = typeof params.protocolVersion === 'string' ? params.protocolVersion : ''
      return rpc(id, {
        protocolVersion: PROTOCOL_VERSIONS.includes(asked) ? asked : PROTOCOL_VERSIONS[0],
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: 'game-chronicle', version: '1.0.0' },
        instructions: ai?.connectorInstructions ?? 'Read-only tools over one game’s chronicle.',
      })
    }
    case 'ping':
      return rpc(id, {})
    case 'tools/list':
      return rpc(id, { tools: tools.map((t) => ({ name: t.name, description: t.description, inputSchema: t.inputSchema, annotations: { readOnlyHint: true } })) })
    case 'tools/call': {
      const tool = tools.find((t) => t.name === params.name)
      if (!tool) return rpcError(id, -32602, `Unknown tool: ${String(params.name)}`)
      try {
        const text = tool.run(state, (params.arguments ?? {}) as Record<string, unknown>)
        return rpc(id, { content: [{ type: 'text', text }] })
      } catch (error) {
        return rpc(id, { content: [{ type: 'text', text: `That failed: ${String((error as Error)?.message ?? error)}` }], isError: true })
      }
    }
    case 'resources/list':
      return rpc(id, { resources: [] })
    case 'prompts/list':
      return rpc(id, { prompts: [] })
    default:
      return rpcError(id, -32601, `Method not found: ${String(method)}`)
  }
})
