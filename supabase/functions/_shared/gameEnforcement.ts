// Shared plumbing for the apply-action/undo-action/redo-action/
// get-game-state/start-game Edge Functions — caller-seat resolution, the
// owner/admin-override check, redaction of responses, and the game_state
// compare-and-swap write, all in one place so the functions (each its own
// independent deploy unit, per Supabase's `_shared/` convention) don't
// duplicate them. Imports `@game-platform/sdk`, the registered games and `src/lib/` directly and
// unmodified: there is no rule-logic duplication between client and server.
//
// The Edge Runtime does NOT honor `sloppy-imports`: every relative import
// reachable from here must carry an explicit `.ts` extension (safe, since
// `tsconfig.app.json` sets `allowImportingTsExtensions`), and JSON imports
// need `with { type: 'json' }`. A missing extension only fails at deploy
// time, not in CI.
import { createClient, type SupabaseClient } from 'jsr:@supabase/supabase-js@2'
import './games.ts'
import { applyActionWithSteps, CHECKPOINT_INTERVAL, checkpointFits, checkpointPosition, replayCheckpointHere, replayCheckpointOf, resolveHistory, flippedSince, gameplayPosition, hasViewLog, recordEntryViews, redoableTail, seededSource, viewerEntry, viewOf, type Uint32Source, redactStateForPlayer, revealedGameStateView, toClientGameState, unredactedPrefix, buildInFlightOverlay, needsInFlightOverlay, type Action, type LoggedAction, type RedactedGameState, type RedactedGameStateDelta, type ActionResult, type GameState } from '@game-platform/sdk'
import { hashGameStateView } from '../../../src/lib/gameStateHash.ts'
import { buildGenesisState } from '../../../src/lib/gameGenesis.ts'
import type { GameRow as FullGameRow, PlayerRow as FullPlayerRow } from '../../../src/lib/dbTypes.ts'
import { compressGameStateForStorage, decompressGameStateFromStorage, storedStubbedTo, type StoredGameState } from '../../../src/lib/gameStateCompression.ts'
import { hasHistoryStubsFrom, hydrateStateHistory, stubLargeEntries, type HistoryEntryReader, type StoredHistory } from '../../../src/lib/historyStubs.ts'
import { generateRandomSeed } from '../../../src/lib/randomSource.ts'
import { gunzipFromBase64, gzipToBase64 } from '../../../src/lib/gzip.ts'
import { VIEW_PUSH_EVENT, viewPushTopic } from '../../../src/lib/viewPush.ts'

export const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  // Lets the browser reuse a preflight instead of sending an OPTIONS before
  // every move (Chrome keeps it at most 2 hours, Firefox 24).
  'Access-Control-Max-Age': '86400',
}

export function jsonResponse(status: number, body: unknown, extraHeaders: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json', ...extraHeaders } })
}

/**
 * Serves one game endpoint: answers the CORS preflight, and turns anything
 * `handle` throws (a database error, a move's rules failing outright) into a
 * JSON 500. Left to the runtime, such an error is answered without this
 * function's CORS headers, so the browser hides it and the player only reads
 * "Failed to send a request to the Edge Function". Logged as well, since a
 * caught error no longer shows up in the function's logs by itself.
 * `preflightHeaders`: for an endpoint whose callers send headers of their own.
 */
export function serveGameEndpoint(name: string, handle: (req: Request) => Promise<Response>, preflightHeaders: Record<string, string> = corsHeaders): void {
  Deno.serve(async (req) => {
    if (req.method === 'OPTIONS') return new Response('ok', { headers: preflightHeaders })
    try {
      return await handle(req)
    } catch (error) {
      console.error(`[${name}]`, error)
      // supabase-js hands back query errors as plain objects, not Error instances.
      const message = (error as { message?: unknown } | null)?.message
      return jsonResponse(500, { ok: false, error: typeof message === 'string' && message ? message : 'Unexpected server error.' })
    }
  })
}

/** Every table row this module needs — deliberately narrower than dbTypes.ts's full GameRow/PlayerRow, just the columns actually selected below. */
export interface GameRow {
  id: string
  play_mode: 'hotseat' | 'live' | 'async'
  created_by: string
  /** Room lifecycle status — only get-game-state's read-visibility check (mirroring game_state's SELECT RLS policy) uses this; apply-action/undo-action/redo-action ignore it. */
  status: 'lobby' | 'active' | 'completed' | 'canceled'
}
export interface PlayerRow {
  id: string
  user_id: string
}
/** The row's logical (decompressed) shape — see loadGameContext, which decompresses before this ever reaches a caller. */
export interface GameStateRow {
  state: GameState
  version: number
  /** The log as stored, stubs included, and how far it was measured for stubbing — what writeGameStateCAS needs to store the next state (src/lib/historyStubs.ts). */
  stored: StoredHistory
}

/** The row's actual on-disk shape, before loadGameContext decompresses it — see gameStateCompression.ts. */
interface RawGameStateRow {
  state: StoredGameState
  version: number
}

/** Service-role client — every DB read/write these functions do is against this, not the caller's own RLS-scoped session (these functions enforce authorization themselves). */
export function serviceRoleClient(): SupabaseClient {
  return createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
}

/**
 * Resolves the calling user's id from their JWT (`Authorization` header),
 * via a client scoped to that JWT rather than the service-role one — this is
 * what actually verifies the token, exactly like GamePage.tsx's `session`
 * resolves `auth.uid()` client-side. Returns null for a missing/invalid
 * token; callers should reject with 401 in that case (verify_jwt is on by
 * default for these functions, so an invalid JWT normally never reaches this
 * point at all — this is a defensive fallback for that assumption, not the
 * primary check).
 */
export async function getCallerUserId(req: Request): Promise<string | null> {
  const authHeader = req.headers.get('Authorization')
  if (!authHeader) return null
  const anonClient = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: authHeader } },
  })
  const { data, error } = await anonClient.auth.getUser()
  if (error || !data.user) return null
  return data.user.id
}

export interface GameContext {
  game: GameRow
  players: PlayerRow[]
  gameState: GameStateRow
  /** profiles.is_admin, checked from the DB rather than trusted from the client. The one caller get-game-state trusts with still-secret information — unlike isOwnerOrAdmin below, the room owner does NOT get this: an owner is still just a player, with no reason to see another player's hidden information. */
  isAdmin: boolean
  /** games.created_by or profiles.is_admin — the write-side act-as-any-player/history-override carve-out. Deliberately broader than isAdmin: forcing an action through (e.g. for a stuck/AFK player) is an owner responsibility, unrelated to reading someone else's still-secret state (see isAdmin above). */
  isOwnerOrAdmin: boolean
}

/** Reads large log entries kept out of game_state (0009_game_history_entries.sql) — the service role's read for hydrateHistory. */
export function historyEntryReader(supabase: SupabaseClient): HistoryEntryReader {
  return async (ids) => {
    const rows: { id: string; entry: string }[] = []
    // A few dozen ids per request keeps the URL short.
    for (let start = 0; start < ids.length; start += 50) {
      const { data, error } = await supabase.from('game_history_entries').select('id, entry').in('id', ids.slice(start, start + 50))
      if (error) throw error
      rows.push(...((data ?? []) as { id: string; entry: string }[]))
    }
    return rows
  }
}

/**
 * `state` with its log hydrated from the first entry respondWithState will
 * send for `request`: from the caller's cursor for a delta, from the start
 * for anything sent whole. Mirrors respondWithState's choice — a delta needs
 * a cursor no further than the log and no undo or redo after it (those are
 * answered whole, 'refold') — and respondWithState refuses a stub anyway
 * (refuseStubs), so a mismatch fails loudly instead of sending one.
 *
 * Only for games whose entries reach the caller unmasked: a game that keeps a
 * view log is never stubbed (writeGameStateCAS), so its log has none.
 */
export async function hydrateForResponse(supabase: SupabaseClient, state: GameState, request: StateResponseRequest): Promise<GameState> {
  const history = state.actionHistory
  const cursor = request.sinceActionIndex
  let from = 0
  if (typeof cursor === 'number' && Number.isInteger(cursor) && cursor >= 0 && cursor <= history.length) {
    const refolds = history.slice(cursor).some((entry) => entry.action.type === 'UNDO_ACTION' || entry.action.type === 'REDO_ACTION')
    if (!refolds) from = cursor
  }
  if (!hasHistoryStubsFrom(history, from)) return state
  return hydrateStateHistory(historyEntryReader(supabase), state, from)
}

/** What loadGameContext should do about stubs in the log (src/lib/historyStubs.ts). */
export interface LoadGameOptions {
  /**
   * Fill every stub in with its whole entry (the default): what a replay, the
   * chronicle functions or any other reader of old entries needs. apply-action
   * and get-game-state pass false and hydrate only what their answer sends
   * (hydrateForResponse), which is what keeps a move from reading the large
   * entries back at all.
   */
  hydrate?: boolean
}

/** Loads everything apply-action/undo-action/redo-action/get-game-state need about one game in one place, or null if the game/its state doesn't exist. */
export async function loadGameContext(supabase: SupabaseClient, gameId: string, callerUserId: string, options: LoadGameOptions = {}): Promise<GameContext | null> {
  // All four reads at once: each is a round trip to the database, and every
  // move waits for this before anything else can happen.
  const [{ data: game, error: gameError }, { data: players, error: playersError }, { data: gameState, error: stateError }, { data: profile, error: profileError }] = await Promise.all([
    supabase.from('games').select('id, play_mode, created_by, status').eq('id', gameId).maybeSingle(),
    supabase.from('players').select('id, user_id').eq('game_id', gameId),
    supabase.from('game_state').select('state, version').eq('game_id', gameId).maybeSingle(),
    supabase.from('profiles').select('is_admin').eq('user_id', callerUserId).maybeSingle(),
  ])
  if (gameError) throw gameError
  if (playersError) throw playersError
  if (stateError) throw stateError
  if (profileError) throw profileError
  if (!game || !players || !gameState) return null

  const isAdmin = profile?.is_admin ?? false
  const rawGameState = gameState as RawGameStateRow
  const storedState = await decompressGameStateFromStorage(rawGameState.state)
  const stored: StoredHistory = { history: storedState.actionHistory, stubbedTo: storedStubbedTo(rawGameState.state) }
  const state = options.hydrate === false ? storedState : await hydrateStateHistory(historyEntryReader(supabase), storedState)
  return {
    game,
    players,
    gameState: { state, version: rawGameState.version, stored },
    isAdmin,
    isOwnerOrAdmin: game.created_by === callerUserId || isAdmin,
  }
}

/**
 * Is `callerUserId` entitled to submit `playerId`'s action? In hotseat one
 * shared `auth.uid()` covers every local seat, so any player enrolled in a
 * hotseat game may act for any seat in it. Live/async requires an exact
 * (game, seat, caller) match. The room owner or a site admin may act for
 * anyone (e.g. to unstick an AFK player).
 */
export function isAuthorizedToActAs(ctx: GameContext, callerUserId: string, playerId: string): boolean {
  if (ctx.isOwnerOrAdmin) return true
  if (ctx.game.play_mode === 'hotseat') return ctx.players.some((p) => p.user_id === callerUserId)
  return ctx.players.some((p) => p.id === playerId && p.user_id === callerUserId)
}

/**
 * get-game-state's read-visibility check — mirrors `game_state`'s SELECT RLS
 * policies (seated player, or any signed-in user once the game is past
 * 'lobby'; an admin, of anything, always) exactly, since a service-role-client Edge
 * Function bypasses RLS entirely and so has to reimplement whatever gate RLS
 * would otherwise have provided. Deliberately keyed on `isAdmin`, not the
 * broader `isOwnerOrAdmin` — RLS itself gives the room owner no special read
 * access beyond being a seated player, so neither should this.
 */
export function canReadGameState(ctx: GameContext, callerUserId: string): boolean {
  if (ctx.isAdmin) return true
  if (ctx.players.some((p) => p.user_id === callerUserId)) return true
  return ctx.game.status !== 'lobby'
}

/**
 * Write-side mirror of `get-game-state`'s redaction gate: apply-action/
 * undo-action/redo-action hand the caller back the very state their own
 * compare-and-swap just wrote, so without this the write response would leak
 * exactly what the read path withholds. Keyed on the caller's own seat, not
 * the action's `playerId` — the owner/admin override lets someone submit on
 * another seat's behalf, but the response lands in *this* caller's browser.
 *
 * Always wraps in the `RedactedGameState` shape, even when nothing is masked
 * (`revealedGameStateView`), so every caller gets one predictable shape and
 * `gameApi.ts` can unconditionally run it through `toClientGameState`.
 */
export function redactedResponseState(ctx: GameContext, callerUserId: string, state: GameState): RedactedGameState {
  const shouldRedact = state.hiddenInformationEnabled && ctx.game.play_mode !== 'hotseat'
  if (ctx.isAdmin || !shouldRedact) return revealedGameStateView(state)
  const callerPlayerId = ctx.players.find((p) => p.user_id === callerUserId)?.id ?? null
  return redactStateForPlayer(state, callerPlayerId)
}

/**
 * Whether appending `submittedByPlayerId`'s new action would discard another
 * player's undone action. Appending to the raw `actionHistory` while the undo
 * pointer sits behind the tip prunes the un-redone tail automatically
 * (resolveHistory, packages/sdk/src/historyFold.ts) — this checks, before that
 * happens, whether that tail contains anyone else's action.
 *
 * Only decides WHETHER an override is needed, not whether the caller has one:
 * that takes the room owner or a site admin (`ctx.isOwnerOrAdmin`) *with*
 * room admin mode switched on (`GameState.adminModeActive`, toggled by
 * SET_ADMIN_MODE) — checked by apply-action itself. Also unconditional on
 * play mode: apply-action skips calling this for a hotseat game, where one
 * shared `auth.uid()` covers every seat and there's no second human whose
 * undone move could be discarded. An undone CHANGE_RULES is nobody's move:
 * the owner can make it again at any time, so it holds nobody up.
 */
export function requiresOwnerOverride(rawHistory: LoggedAction[], submittedByPlayerId: string): boolean {
  return redoableTail(rawHistory).some((entry) => entry.action.type !== 'CHANGE_RULES' && actionPlayerId(entry.action) !== submittedByPlayerId)
}

function actionPlayerId(action: Action): string | null {
  return 'playerId' in action ? action.playerId : null
}

/**
 * Applies `action` against `state` via applyAction (packages/sdk/src/applyAction.ts)
 * — the same entry point GamePage.tsx's submitAction uses client-side, so
 * forced follow-ups fold into the same actionHistory entry here and there.
 * Any random numbers the rules draw come from the game's secret seed
 * (moveRandomSource) and are recorded on the new entry.
 */
export function applyActionEnforced(state: GameState, action: Action, randomSeed: string, ctx: Pick<GameContext, 'game'>): ActionResult {
  const result = applyActionWithSteps(state, action, { random: moveRandomSource(randomSeed, state, action) })
  if (!result.ok) return result
  return { ok: true, state: withViewLog(ctx, state, result.state, result.steps) }
}

/**
 * Whether this game keeps a per-viewer view log (packages/sdk/src/viewLog.ts)
 * — exactly the games whose reads are redacted: hidden information on, and
 * not hotseat (see redactedResponseState).
 */
export function keepsViewLog(ctx: Pick<GameContext, 'game'>, state: GameState): boolean {
  return state.hiddenInformationEnabled && ctx.game.play_mode !== 'hotseat'
}

/**
 * `after` with its newest entry's per-viewer views and narration recorded
 * (recordEntryViews), for a game that keeps a view log; unchanged otherwise.
 * Every write path calls this with the states it already holds, and the
 * result goes out in the same compare-and-swap write — the view log costs no
 * database round trip, which is what sank the earlier state-patch attempt
 * (issue #648).
 */
export function withViewLog(ctx: Pick<GameContext, 'game'>, before: GameState, after: GameState, steps?: Parameters<typeof recordEntryViews>[2]): GameState {
  return keepsViewLog(ctx, after) ? recordEntryViews(before, after, steps) : after
}

/**
 * The random numbers a move submitted against `state` draws: a stream of
 * the game's secret seed keyed by the position the move takes
 * (gameplayPosition), so undoing a move and making it — or another — again
 * draws the very same numbers, and undo can't be used to reroll. Admin-mode
 * switches don't take a gameplay position, so they're keyed by their raw
 * log index instead, apart from the moves. A rules change doesn't either; its
 * stream is its own, so it never draws the numbers of the move after it.
 */
export function moveRandomSource(randomSeed: string, state: GameState, action: Action): Uint32Source {
  if (action.type === 'SET_ADMIN_MODE') return seededSource(randomSeed, 'admin', state.actionHistory.length)
  return seededSource(randomSeed, action.type === 'CHANGE_RULES' ? 'rules' : 'move', gameplayPosition(state.actionHistory))
}

/**
 * The game's secret random seed (`game_secrets`,
 * supabase/migrations/0002_game_secrets.sql), rolled and stored the first
 * time it's asked for — at Start, or on the first move of a room that was
 * copied rather than started (duplicate-as-hotseat). No client can read the
 * table, so what a game will draw next stays unpredictable even though every
 * number already drawn is in its log. Two callers racing to create it both
 * end up with whichever insert won.
 */
export async function loadRandomSeed(supabase: SupabaseClient, gameId: string): Promise<string> {
  const read = () => readRandomSeed(supabase, gameId)
  const existing = await read()
  if (existing) return existing
  const { error } = await supabase.from('game_secrets').insert({ game_id: gameId, random_seed: generateRandomSeed() })
  if (error && error.code !== '23505') throw error
  const created = await read()
  if (!created) throw new Error("Could not create the game's random seed.")
  return created
}

/** The game's secret random seed if it has one yet — loadRandomSeed without the create. */
export async function readRandomSeed(supabase: SupabaseClient, gameId: string): Promise<string | null> {
  const { data, error } = await supabase.from('game_secrets').select('random_seed').eq('game_id', gameId).maybeSingle()
  if (error) throw error
  return (data as { random_seed: string } | null)?.random_seed ?? null
}

/**
 * game_state's existing compare-and-swap write (mirrors writeGameState in
 * src/lib/gameApi.ts): succeeds only if `expectedVersion` still matches the
 * row's current version, same optimistic-concurrency contract clients use
 * today. Returns the new version, or null if another write raced this one
 * (caller should re-fetch and retry, or surface a 409 to the client — this
 * is expected to happen occasionally under concurrent submissions, not a bug).
 *
 * This is the one path (shared by apply-action/undo-action/redo-action, and
 * only ever invoked for `ruleEnforcementEnabled` games) that gzip+base64-compresses
 * `state` before it's written, shrinking the stored row — which shrinks both
 * every subscribed client's Realtime broadcast of it and every later REST
 * read (getGameState/listMyGames/etc. in gameApi.ts). A client-trusted game's
 * direct writes (gameApi.ts's writeGameState/insertGameState) are unaffected
 * — see gameStateCompression.ts's doc comment for why this is scoped here
 * rather than to every write.
 *
 * A write that brings the effective history to a multiple of
 * CHECKPOINT_INTERVAL also keeps that state as a replay checkpoint
 * (keepReplayCheckpoints, after the response), so undo and redo on a long
 * game don't replay it from genesis. Every CHECKPOINT_GAP_CHECK entries in
 * between, a write also keeps its state if the game has no checkpoint within
 * CHECKPOINT_INTERVAL of it: a game whose checkpoints were cleared, or that
 * predates them, otherwise had none until the next multiple, and every undo
 * meanwhile replayed from genesis and ran out of CPU (Lior, 13 Dec 2026).
 */
export async function writeGameStateCAS(supabase: SupabaseClient, gameId: string, state: GameState, expectedVersion: number, storage?: HistoryStorage): Promise<number | null> {
  let toStore = state
  if (storage?.stubbing) {
    const { history, rows } = await stubLargeEntries(gameId, state.actionHistory, storage.stored)
    // The rows go first: a stored stub must always have its row. A write
    // that then loses the compare-and-swap leaves its rows unreferenced,
    // which costs only their space.
    if (rows.length > 0) {
      const { error: rowsError } = await supabase.from('game_history_entries').insert(rows)
      if (rowsError) throw rowsError
    }
    if (history !== state.actionHistory) toStore = { ...state, actionHistory: history }
  }
  const compressed = await compressGameStateForStorage(toStore, storage?.stubbing ? toStore.actionHistory.length : undefined)
  const { data, error } = await supabase
    .from('game_state')
    .update({ state: compressed, turn: state.turn, active_player_id: state.activePlayerId, version: expectedVersion + 1 })
    .eq('game_id', gameId)
    .eq('version', expectedVersion)
    .select('version')
    .maybeSingle()
  if (error) throw error
  if (!data) return null
  // The checkpoint is cut from a hydrated state. apply-action loads the game
  // unhydrated, and a checkpoint drops each entry's `stubOf` (checkpointEntry,
  // packages/sdk/src/replayCheckpoints.ts), so one cut from `state` kept its
  // stubs' small actions with no way back to the whole entries. It then never
  // fit the hydrated log an undo replays, every undo started from the last
  // good checkpoint far behind and ran out of CPU (a 500), and the bad one
  // also stopped the gap check below from keeping a good one (Lior,
  // 17 and 19 Dec 2026: "can't undo").
  if (replayCheckpointOf(state)) keepStateCheckpointLater(supabase, gameId, state, replayCheckpointOf)
  else if (checkpointGapCheckDue(state)) {
    // Off the grid: kept only if the game has no checkpoint near here (see keepReplayCheckpoints' `onlyIfNoneWithin`).
    keepStateCheckpointLater(supabase, gameId, state, replayCheckpointHere, { onlyIfNoneWithin: CHECKPOINT_INTERVAL })
  }
  return data.version
}

/**
 * How writeGameStateCAS stores a game's log: whether large entries become
 * stubs (src/lib/historyStubs.ts), and the log as it was loaded. Built from
 * the loaded game by historyStorageOf.
 */
export interface HistoryStorage {
  stubbing: boolean
  stored: StoredHistory
}

/**
 * The HistoryStorage for writing `ctx`'s game. Games that keep a view log
 * are not stubbed: their responses and pushes slice entries by cursor and by
 * recorded secrecy flips across the whole log, and a stub would have to be
 * hydrated on every such path. They store their log whole, as before.
 */
export function historyStorageOf(ctx: Pick<GameContext, 'game' | 'gameState'>): HistoryStorage {
  return { stubbing: !keepsViewLog(ctx, ctx.gameState.state), stored: ctx.gameState.stored }
}

/** How often (in effective entries) a write off the checkpoint grid checks whether the game lacks a checkpoint nearby — see writeGameStateCAS. Each check reads the game's checkpoint row after the response. */
const CHECKPOINT_GAP_CHECK = 5

function checkpointGapCheckDue(state: GameState): boolean {
  const length = resolveHistory(state.actionHistory).effective.length
  // Genesis counts as a checkpoint at 0: within the first interval, replaying from it is short anyway.
  return length > CHECKPOINT_INTERVAL && length % CHECKPOINT_GAP_CHECK === 0
}

/** One stored replay checkpoint (game_replay_checkpoints.checkpoints, 0008): its position, and the state gzip+base64. */
export interface StoredReplayCheckpoint {
  position: number
  gz: string
}

/** How many checkpoints a game keeps — the newest ones saved; at CHECKPOINT_INTERVAL apart that covers undoing ~120 moves back cheaply. */
const KEPT_REPLAY_CHECKPOINTS = 6

/** Also kept, besides those: the newest few at a multiple of this position, so an undo further back than the newest ones still starts nearby rather than from genesis. */
const ANCHOR_INTERVAL = 100
const KEPT_ANCHORS = 4

/**
 * A game's stored replay checkpoints (packages/sdk/src/replayCheckpoints.ts,
 * supabase/migrations/0008_game_replay_checkpoints.sql), oldest saved first.
 * A cache: any failure to read them reads as none, which only means undo
 * replays from genesis.
 */
export async function loadReplayCheckpoints(supabase: SupabaseClient, gameId: string): Promise<StoredReplayCheckpoint[]> {
  const { data, error } = await supabase.from('game_replay_checkpoints').select('checkpoints').eq('game_id', gameId).maybeSingle()
  if (error || !data) return []
  const checkpoints = (data as { checkpoints: unknown }).checkpoints
  return Array.isArray(checkpoints) ? (checkpoints as StoredReplayCheckpoint[]) : []
}

/**
 * The furthest stored checkpoint that fits `history` (checkpointFits): the
 * one an undo or redo replaying `history` can start from. Unpacks candidates
 * furthest first and stops at the first that fits, so normally only one is
 * unpacked. Null when none fits — replay from genesis.
 */
export async function replayCheckpointFor(stored: StoredReplayCheckpoint[], history: LoggedAction[]): Promise<GameState | null> {
  // A replay needs whole entries: undo and redo load the game hydrated.
  refuseStubs(history, 0)
  const effective = resolveHistory(history).effective
  const candidates = stored.filter((c) => c.position > 0 && c.position <= effective.length).sort((a, b) => b.position - a.position)
  for (const candidate of candidates) {
    try {
      const state = JSON.parse(await gunzipFromBase64(candidate.gz)) as GameState
      if (checkpointPosition(state) === candidate.position && checkpointFits(state, effective)) return state
    } catch {
      // An unreadable checkpoint is skipped like a stale one.
    }
  }
  return null
}

/**
 * keepReplayCheckpoints for the checkpoint `make` cuts from `state`, after the
 * response and on a later macrotask, so packing it never delays a write's answer: `state`'s stubs are filled in first (when it has any), since a
 * checkpoint cut from a stubbed log can't be hydrated later — see
 * writeGameStateCAS.
 */
function keepStateCheckpointLater(supabase: SupabaseClient, gameId: string, state: GameState, make: (state: GameState) => GameState | null, options: KeepCheckpointOptions = {}): void {
  inBackground(new Promise((resolve) => setTimeout(resolve, 0)).then(async () => {
    try {
      const hydrated = hasHistoryStubsFrom(state.actionHistory) ? await hydrateStateHistory(historyEntryReader(supabase), state) : state
      const checkpoint = make(hydrated)
      if (checkpoint) await keepReplayCheckpoints(supabase, gameId, [checkpoint], options)
    } catch (error) {
      console.error(`[replay checkpoints] could not keep a checkpoint for game ${gameId}:`, error)
    }
  }))
}

export interface KeepCheckpointOptions {
  /** Keep nothing if the game already has a checkpoint at most this many entries before (or at) the first one given. */
  onlyIfNoneWithin?: number
}

/**
 * `existing` plus `added` (a newer one replaces one at the same position):
 * the newest KEPT_REPLAY_CHECKPOINTS saved, and before them the newest
 * KEPT_ANCHORS of the rest that sit at a multiple of ANCHOR_INTERVAL. Oldest
 * saved first, as stored.
 */
export function mergeReplayCheckpoints(existing: StoredReplayCheckpoint[], added: StoredReplayCheckpoint[]): StoredReplayCheckpoint[] {
  const replaced = new Set(added.map((c) => c.position))
  const all = [...existing.filter((c) => !replaced.has(c.position)), ...added]
  const recent = all.slice(-KEPT_REPLAY_CHECKPOINTS)
  const anchors = all.slice(0, -KEPT_REPLAY_CHECKPOINTS).filter((c) => c.position % ANCHOR_INTERVAL === 0).slice(-KEPT_ANCHORS)
  return [...anchors, ...recent]
}

/**
 * Adds `checkpoints` to the game's stored ones (mergeReplayCheckpoints: a
 * newer one replaces one at the same position; the newest
 * KEPT_REPLAY_CHECKPOINTS and a few anchors further back are kept). Called
 * after the response from writeGameStateCAS, so it costs a move no latency,
 * and before it from undo/redo when their replay passed some (see there); two racing saves can drop one checkpoint, which only costs a
 * longer replay later. Never throws.
 */
export async function keepReplayCheckpoints(supabase: SupabaseClient, gameId: string, checkpoints: GameState[], options: KeepCheckpointOptions = {}): Promise<void> {
  if (checkpoints.length === 0) return
  try {
    const { data: existingRow, error: readError } = await supabase.from('game_replay_checkpoints').select('checkpoints').eq('game_id', gameId).maybeSingle()
    if (readError) throw readError
    const existing = Array.isArray((existingRow as { checkpoints?: unknown } | null)?.checkpoints) ? ((existingRow as { checkpoints: StoredReplayCheckpoint[] }).checkpoints) : []
    if (options.onlyIfNoneWithin !== undefined) {
      const at = checkpointPosition(checkpoints[0])
      if (existing.some((c) => c.position <= at && c.position > at - options.onlyIfNoneWithin!)) return
    }
    const added: StoredReplayCheckpoint[] = []
    // A checkpoint is matched against a hydrated log (checkpointFits), so it
    // must be cut from a hydrated state: a stub's action would never match
    // its entry, and a checkpoint keeps no `stubOf` to hydrate it by later.
    // Undo and redo replay hydrated; writeGameStateCAS hydrates first
    // (keepStateCheckpointLater).
    for (const state of checkpoints) added.push({ position: checkpointPosition(state), gz: await gzipToBase64(JSON.stringify(state)) })
    const merged = mergeReplayCheckpoints(existing, added)
    const { error } = existingRow
      ? await supabase.from('game_replay_checkpoints').update({ checkpoints: merged }).eq('game_id', gameId)
      : await supabase.from('game_replay_checkpoints').insert({ game_id: gameId, checkpoints: merged })
    if (error) throw error
  } catch (error) {
    console.error(`[replay checkpoints] could not keep a checkpoint for game ${gameId}:`, error)
  }
}

/**
 * Full game/player rows, beyond loadGameContext's narrow projection — needed
 * only by undo-action/redo-action/start-game, to rebuild genesis
 * (buildGenesisState, src/lib/gameGenesis.ts) the same way GamePage.tsx's
 * handleUndo/handleRedo do client-side. apply-action never needs genesis: a live submission
 * only ever steps forward from the current stored GameState.
 */
export async function loadFullGameAndPlayers(supabase: SupabaseClient, gameId: string): Promise<{ game: FullGameRow; players: FullPlayerRow[] } | null> {
  const [{ data: game, error: gameError }, { data: players, error: playersError }] = await Promise.all([
    supabase.from('games').select().eq('id', gameId).maybeSingle(),
    supabase.from('players').select().eq('game_id', gameId).order('seat_index', { ascending: true }),
  ])
  if (gameError) throw gameError
  if (playersError) throw playersError
  if (!game || !players) return null
  return { game: game as FullGameRow, players: players as FullPlayerRow[] }
}

export { buildGenesisState }

/**
 * Why a caller ended up asking for a whole state instead of a delta, as the
 * client reports it (gameApi.ts sets it when `applyReplayDelta` gives up).
 *
 * The point of carrying this at all: the server cannot otherwise tell a
 * healthy cold start — a client with no cache yet, which is expected — from a client whose local rebuild
 * *disagreed with the server*. Both arrive as "protocol 2, no cursor". The
 * second is the one worth watching: a hash mismatch means this client's engine
 * and ours produced different states from the same actions, which is exactly
 * what the hash is there to catch and is otherwise completely silent —
 * everything keeps working, just at the old cost, and nothing says so.
 */
export type StateFallbackReason = 'hash-mismatch' | 'replay-failed' | 'cursor-mismatch' | 'length-mismatch' | 'other'

const KNOWN_FALLBACK_REASONS: readonly string[] = ['hash-mismatch', 'replay-failed', 'cursor-mismatch', 'length-mismatch']

/**
 * Client-supplied, therefore not trusted into a log line as-is: anything
 * unrecognised collapses to 'other' rather than letting an arbitrary string
 * (newlines, forged JSON, unbounded length) reach the log and either break a
 * query or fake a record.
 */
function normalizeFallbackReason(raw: unknown): StateFallbackReason | undefined {
  if (typeof raw !== 'string' || raw.length === 0) return undefined
  return KNOWN_FALLBACK_REASONS.includes(raw) ? (raw as StateFallbackReason) : 'other'
}

/** What the caller asked for, and why — everything respondWithState needs beyond the state itself. */
export interface StateResponseRequest {
  sinceActionIndex?: number
  protocol?: number
  fallbackReason?: string
  /** Protocol 3: the caller's cached state is a view-log state, so `sinceActionIndex` is a cursor into *that*. */
  viewLog?: boolean
  /** Protocol 3, get-game-state only: send the viewer's view of genesis and every entry's patch, for history review. */
  history?: boolean
}

/**
 * Protocol 3: a redacted viewer's response built from the view log
 * (packages/sdk/src/viewLog.ts) rather than a replay. Three shapes:
 *
 *   - a delta, when the caller holds a view-log state up to `sinceActionIndex`:
 *     each newer entry in their form with its patch, `revised` for earlier
 *     entries whose secrecy for them has since flipped, and a hash of the view
 *     the patches should land on;
 *   - a cold read otherwise: their current view and every entry, no patches;
 *   - `history`: their view of genesis and every entry with its patch, which
 *     is all history review needs. `genesis` must be passed for it.
 *
 * Returns null when the log isn't a complete view log (a game started before
 * it existed): the caller answers with respondWithState's older shapes, which
 * every client still understands.
 */
export function respondWithViewLog(
  fn: string,
  trueState: GameState,
  viewerId: string | null,
  version: number,
  request: StateResponseRequest,
  genesis?: GameState,
): Response | null {
  if ((request.protocol ?? 1) < 3 || !hasViewLog(trueState.actionHistory)) return null
  const history = trueState.actionHistory
  const view = viewOf(trueState, viewerId)
  const stateHash = viewHash(trueState, viewerId)
  const tagged = (shape: string, body: Record<string, unknown>, extra: Record<string, unknown> = {}) => {
    logStateResponse({ fn, shape, reason: 'view-log', protocol: 3, ...extra })
    return jsonResponse(200, { ok: true, viewLog: true, ...body, version }, { 'x-state-shape': shape, 'x-state-reason': 'view-log' })
  }

  if (request.history && genesis) {
    return tagged('view-history', { genesisView: viewOf(genesis, viewerId), entries: history.map((entry) => viewerEntry(entry, trueState, viewerId)), stateHash })
  }

  const from = request.sinceActionIndex
  if (request.viewLog && typeof from === 'number' && Number.isInteger(from) && from >= 0 && from <= history.length) {
    const { entries, revised } = viewDeltaParts(trueState, viewerId, from)
    return tagged('view-delta', { from, entries, ...(revised.length > 0 ? { revised } : {}), stateHash }, { append: entries.length, revised: revised.length })
  }

  return tagged('view-full', { view, entries: history.map((entry) => viewerEntry(entry, trueState, viewerId, false)), stateHash })
}

/**
 * The hash of `viewerId`'s view of `state` that a view-log response carries
 * (hashGameStateView over viewOf), once per state and viewer: the write's own
 * response and the caller's view push need the same one, and hashing a whole
 * view is one of a move's bigger server costs.
 */
function viewHash(state: GameState, viewerId: string | null): string {
  const key = viewerId ?? ''
  let byViewer = viewHashes.get(state)
  const cached = byViewer?.get(key)
  if (cached !== undefined) return cached
  const hash = hashGameStateView({ ...viewOf(state, viewerId), actionHistory: state.actionHistory })
  if (!byViewer) viewHashes.set(state, (byViewer = new Map()))
  byViewer.set(key, hash)
  return hash
}
const viewHashes = new WeakMap<GameState, Map<string, string>>()

/** A view-delta's entries from `from` on, in `viewerId`'s form, and the earlier entries whose secrecy for them has flipped since. */
function viewDeltaParts(trueState: GameState, viewerId: string | null, from: number) {
  const history = trueState.actionHistory
  const entries = history.slice(from).map((entry) => viewerEntry(entry, trueState, viewerId))
  const revised = flippedSince(history, from, viewerId).map((index) => {
    const { action, lines } = viewerEntry(history[index], trueState, viewerId, false)
    return { index, action, lines }
  })
  return { entries, revised }
}

/** View-push bodies bigger than this aren't pushed (Realtime caps a message's size); that viewer pulls instead. */
const VIEW_PUSH_MAX_BYTES = 200_000

/**
 * One push message per seated user: their view-delta of `state` from `from`
 * on; empty when the game keeps no view log.
 *
 * The view push: after a write to a game that keeps a view log, each seated
 * player is sent their own view-delta (the same body get-game-state would
 * answer them with, from the log length before the write) on a private
 * Realtime Broadcast topic only they may join.
 *
 * WHY: without it, every write made every other client of the game call
 * get-game-state, and each such call loads, gunzips and parses the whole
 * stored row only to slice one entry out of it — N-1 full-row reads per move,
 * which dominated a hidden-information game's traffic (the stored row carries
 * every entry's per-viewer patches). The writer already holds the state, so
 * it can hand every viewer their slice directly. Measured on 7 Ages bot
 * games, it cuts the Edge Function <-> database traffic of a 7-player game
 * from about 1.35 GB to about 0.35 GB
 * (packages/seven-ages/src/__tests__/bandwidth.sim.test.ts).
 *
 * It is an optimisation, never the source of truth: the realtime
 * game_state_meta ping still fires, and a client that missed a push, got one
 * it can't apply (cursor or hash mismatch), or isn't subscribed falls back to
 * get-game-state exactly as before (gameApi.ts's subscribeToGameState). So a
 * failed push only logs; it never fails the write.
 *
 * Secrecy: a viewer's body is built by viewDeltaParts/viewOf for their seat
 * only, the same as their own get-game-state read, and goes to
 * `viewPushTopic(gameId, userId)`, which the realtime.messages RLS policy
 * (migration 0004_view_push.sql) lets only that user join. Seats are resolved
 * the way redactedViewer resolves a caller: a user's first seat. Spectators
 * are not pushed to (they have no user-scoped seat); they keep pulling.
 *
 * Not on the write's critical path: the broadcast is one HTTP call to the
 * Realtime API (no database round trip — see this file's hidden-information
 * notes on #648), started after the response is built and handed to
 * EdgeRuntime.waitUntil so the caller doesn't wait for it.
 */
export function viewPushMessages(ctx: Pick<GameContext, 'game' | 'players'>, state: GameState, version: number, from: number): { topic: string; event: string; payload: unknown; private: true }[] {
  if (!keepsViewLog(ctx, state) || !hasViewLog(state.actionHistory) || from < 0 || from > state.actionHistory.length) return []
  const seatOf = new Map<string, string>()
  for (const p of ctx.players) if (!seatOf.has(p.user_id)) seatOf.set(p.user_id, p.id)
  const messages: { topic: string; event: string; payload: unknown; private: true }[] = []
  for (const [userId, viewerId] of seatOf) {
    const { entries, revised } = viewDeltaParts(state, viewerId, from)
    const stateHash = viewHash(state, viewerId)
    const payload = { ok: true, viewLog: true, from, entries, ...(revised.length > 0 ? { revised } : {}), stateHash, version }
    if (JSON.stringify(payload).length > VIEW_PUSH_MAX_BYTES) continue
    messages.push({ topic: viewPushTopic(ctx.game.id, userId), event: VIEW_PUSH_EVENT, payload, private: true })
  }
  return messages
}

/** Sends the messages in one Realtime Broadcast REST call, with the service-role key (which may send to private topics). Never throws. */
export async function sendViewPush(messages: { topic: string; event: string; payload: unknown; private: true }[]): Promise<void> {
  if (messages.length === 0) return
  try {
    const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    const res = await fetch(`${Deno.env.get('SUPABASE_URL')}/realtime/v1/api/broadcast`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: key, Authorization: `Bearer ${key}` },
      body: JSON.stringify({ messages }),
    })
    if (!res.ok) console.log(JSON.stringify({ evt: 'view_push_failed', status: res.status, body: (await res.text()).slice(0, 300) }))
    else console.log(JSON.stringify({ evt: 'view_push', messages: messages.length }))
  } catch (error) {
    console.log(JSON.stringify({ evt: 'view_push_failed', error: String(error) }))
  }
}

/** Runs `task` after the response, where the Edge Runtime allows it (EdgeRuntime.waitUntil); otherwise just lets it run. */
function inBackground(task: Promise<void>): void {
  const runtime = (globalThis as { EdgeRuntime?: { waitUntil(promise: Promise<unknown>): void } }).EdgeRuntime
  if (runtime) runtime.waitUntil(task)
  else void task
}

/** Who a response is for: the caller's seat when their view is redacted, or null when they see the true state (admin, hotseat, no hidden information). */
export function redactedViewer(ctx: GameContext, callerUserId: string, state: GameState): { viewerId: string | null } | null {
  if (ctx.isAdmin || !keepsViewLog(ctx, state)) return null
  return { viewerId: ctx.players.find((p) => p.user_id === callerUserId)?.id ?? null }
}

/**
 * The one response for every write endpoint: the view-log shape for a
 * redacted caller that asked for it, otherwise respondWithState's. Every
 * write also starts the view push (viewPushMessages above) for a game that
 * keeps a view log — here, because every write endpoint ends here.
 */
export function respondToWrite(fn: string, ctx: GameContext, callerUserId: string, state: GameState, version: number, request: StateResponseRequest): Response {
  const viewer = redactedViewer(ctx, callerUserId, state)
  const viewLogResponse = viewer ? respondWithViewLog(fn, state, viewer.viewerId, version, request) : null
  const response = viewLogResponse ?? respondWithState(fn, state, redactedResponseState(ctx, callerUserId, state), version, request)
  // `ctx.gameState` is the row this write replaced, so its log length is
  // where every caught-up client's cursor stands.
  // Built on a later macrotask, not a microtask, so the response is handed
  // over first: building every seat's push (a view and a hash each) cost as
  // much again as the response, and the mover used to wait for it.
  inBackground(new Promise<void>((resolve) => setTimeout(resolve, 0)).then(() => sendViewPush(viewPushMessages(ctx, state, version, ctx.gameState.state.actionHistory.length))))
  return response
}

/**
 * One line per state response, into the Edge Function logs.
 *
 * Deliberately a log line and not a counter table: a row per request would put
 * a PostgREST round trip back on the hot path. stdout costs nothing and
 * Supabase already collects it.
 *
 * `evt` is a fixed string so the Logs Explorer has something exact to filter
 * on.
 */
function logStateResponse(fields: Record<string, unknown>): void {
  console.log(JSON.stringify({ evt: 'state_response', ...fields }))
}

/**
 * The single response builder for every endpoint that hands a caller a game
 * state: `get-game-state` reading one, and `apply-action`/`undo-action`/
 * `redo-action` handing back the state their own compare-and-swap just wrote.
 *
 * Shared rather than copied because the clamping below is subtle and getting
 * it wrong in one of four places is the kind of bug that only shows up as a
 * leak. `view` is whatever that endpoint already decided the caller may see —
 * `redactedResponseState` for a write, `redactStateForPlayer`/
 * `revealedGameStateView` for a read — and `trueState` is the unredacted state
 * it was derived from, needed only to decide whether an overlay is required.
 *
 * Three response shapes, picked by what the caller asked for:
 *
 *   - `protocol: 2` with a usable `sinceActionIndex`: the actions
 *     it may replay, an overlay for what a replay cannot reach, and a hash to
 *     check the result against. No materialised state at all.
 *   - `sinceActionIndex` alone: `stateWithoutHistory` plus the
 *     appended log.
 *   - Neither: the whole view, as it always was.
 *
 * A caller that sends nothing new gets byte-for-byte what it got before, which
 * is what lets a stale PWA bundle keep working with no coordinated rollout.
 */
export function respondWithState(
  fn: string,
  trueState: GameState,
  view: RedactedGameState,
  version: number,
  request: StateResponseRequest,
): Response {
  const { sinceActionIndex, protocol } = request
  const fallbackReason = normalizeFallbackReason(request.fallbackReason)
  const protocolVersion = protocol ?? 1

  // `x-state-shape` / `x-state-reason` mirror the log line into the response
  // itself, so the network tab answers "is this actually sending a delta right
  // now" without a trip to the Logs Explorer. Aggregates come from the log;
  // this is for looking at one request.
  const tagged = (shape: string, reason: string, body: unknown, extra: Record<string, unknown>) => {
    logStateResponse({ fn, shape, reason, protocol: protocolVersion, ...extra })
    return jsonResponse(200, body, { 'x-state-shape': shape, 'x-state-reason': reason })
  }

  if (typeof sinceActionIndex === 'number' && Number.isInteger(sinceActionIndex) && sinceActionIndex >= 0) {
    const safePrefixLength = unredactedPrefix(view.actionHistory).length
    // `<=`, not `<`: the safe prefix is NOT monotonic. Masking derives
    // strictly from the *current* state (see redactStateForPlayer's doc
    // comment), so an undo can re-mask entries this viewer was already shown
    // and move the prefix backwards. A caller asking from beyond it falls through to a full
    // response here, which is exactly right — it has entries it is no longer
    // entitled to replay from.
    if (sinceActionIndex <= safePrefixLength) {
      const { actionHistory, ...stateWithoutHistory } = view
      const actionHistoryAppend = actionHistory.slice(sinceActionIndex, safePrefixLength)
      if (protocolVersion >= 2) {
        const clientView = toClientGameState(view)
        const overlayNeeded = needsInFlightOverlay(trueState, clientView)
        // An undo or redo in the append makes the client re-fold its whole
        // log, which it can only do by replaying every entry from genesis
        // (extendReplay): seconds on a long game, on the main thread. The
        // view is ready here, so send it instead, as the client's new base.
        if (!overlayNeeded && actionHistoryAppend.some((entry) => entry.action.type === 'UNDO_ACTION' || entry.action.type === 'REDO_ACTION')) {
          refuseStubs(actionHistory, 0)
          return tagged('full', 'refold', { ok: true, state: view, stateHash: hashGameStateView(clientView), stateIsBase: true, version }, {})
        }
        const overlay = overlayNeeded ? buildInFlightOverlay(clientView) : undefined
        refuseStubs(actionHistoryAppend, 0)
        return tagged(
          'delta',
          'ok',
          {
            ok: true,
            actionHistoryFrom: sinceActionIndex,
            actionHistoryAppend,
            actionHistoryLength: safePrefixLength,
            ...(overlay ? { overlay } : {}),
            stateHash: hashGameStateView(clientView),
            version,
          },
          { append: actionHistoryAppend.length, overlay: Boolean(overlay) },
        )
      }
      refuseStubs(actionHistoryAppend, 0)
      const delta: RedactedGameStateDelta = {
        state: stateWithoutHistory,
        actionHistoryFrom: sinceActionIndex,
        actionHistoryAppend,
        actionHistoryLength: safePrefixLength,
      }
      return tagged('history-delta', 'protocol-1', { ok: true, ...delta, version }, { append: actionHistoryAppend.length })
    }
    // Asked from beyond the safe prefix: entries this caller already held
    // were re-masked. Distinct from a cold start, and worth counting
    // separately.
    refuseStubs(view.actionHistory, 0)
    if (protocolVersion >= 2) return tagged('full', 'prefix-moved-back', fullStateBody(trueState, view, version), {})
    return tagged('full', 'prefix-moved-back', { ok: true, state: view, version }, {})
  }

  refuseStubs(view.actionHistory, 0)
  // No cursor at all. Either a genuine cold start, or the client rebuilt a
  // delta and didn't like the result — `fallbackReason` is the only thing that
  // tells those apart, and the second is the one that matters.
  const reason = fallbackReason ?? (protocolVersion >= 2 ? 'cold-start' : 'protocol-1')
  if (protocolVersion >= 2) return tagged('full', reason, fullStateBody(trueState, view, version), {})
  return tagged('full', reason, { ok: true, state: view, version }, {})
}

/**
 * Throws if a stub (src/lib/historyStubs.ts) sits at `from` or later in a log
 * about to be sent — the caller should have hydrated it (hydrateForResponse).
 * A stub is only a placeholder; sending one would hand the browser a log
 * entry it can't replay. Checked even where respondWithState then answers
 * whole, which is stricter than needed but keeps one rule: what may be sent
 * holds no stub.
 */
function refuseStubs(history: readonly unknown[], from: number): void {
  if (hasHistoryStubsFrom(history, from)) throw new Error('A log entry was about to be sent unhydrated')
}

/**
 * A protocol-2 full response. `stateIsBase` tells the client that the view
 * needs no in-flight overlay, so it is exactly the state the client's own
 * replay of its log would reach: the client keeps it as its delta base
 * instead of replaying the whole log from genesis to rebuild one
 * (deriveBaseFromView, src/lib/replayDelta.ts), which froze a cold open of a
 * long game for seconds.
 */
function fullStateBody(trueState: GameState, view: RedactedGameState, version: number) {
  const clientView = toClientGameState(view)
  return { ok: true, state: view, stateHash: hashGameStateView(clientView), ...(needsInFlightOverlay(trueState, clientView) ? {} : { stateIsBase: true }), version }
}
