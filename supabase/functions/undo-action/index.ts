// Undoes the last action of a rule-enforced game, server-side.
// Undo/redo are logged actions (UNDO_ACTION/REDO_ACTION) folded in by
// resolveHistory (packages/sdk/src/historyFold.ts), not a splice of the log, so
// this needs the game's genesis (buildGenesisState, src/lib/gameGenesis.ts):
// it's a shorter/longer replay from the start, not a step forward from the
// current state — mirroring GamePage.tsx's client-trusted handleUndo/
// handleRedo.
//
// Allowed for any seated player (or the room owner/an admin), at any time:
// moving the pointer is non-destructive. Discarding the undone tail only
// happens when a *new* action is submitted behind the tip — that's gated in
// apply-action, not here. The one exception: in a game created with
// `lockRevealedInformationEnabled`, undoing a move that revealed hidden or
// random information (isUndoLockedByReveal, packages/sdk/src/undoRedo.ts)
// takes the room owner or an admin with room admin mode on — the same
// override, and the same hotseat exemption, as apply-action's check.
//
// Request body: `{ gameId: string }` — no action payload, by design. The
// response's `state` is redacted the same way apply-action's is.
import { applyUndoAction, isUndoLockedByReveal } from '@game-platform/sdk'
import {
  buildGenesisState,
  corsHeaders,
  getCallerUserId,
  jsonResponse,
  loadFullGameAndPlayers,
  loadGameContext,
  respondToWrite,
  withViewLog,
  serviceRoleClient,
  writeGameStateCAS,
} from '../_shared/gameEnforcement.ts'

interface UndoActionRequest {
  gameId: string
  /**
   * The caller's own cached `actionHistory` prefix length, and which delta
   * contract it speaks — both forwarded straight to `respondWithState`
   * (../_shared/gameEnforcement.ts), which is the same builder the read path
   * uses — so the response can be a delta rather than the whole state.
   */
  sinceActionIndex?: number
  protocol?: number
  /** Why the caller could not use a delta, when it could not — see StateFallbackReason (../_shared/gameEnforcement.ts). */
  fallbackReason?: string
  /** Protocol 3: the caller's `sinceActionIndex` is a cursor into a view-log state — see respondWithViewLog (../_shared/gameEnforcement.ts). */
  viewLog?: boolean
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })

  const callerUserId = await getCallerUserId(req)
  if (!callerUserId) return jsonResponse(401, { ok: false, error: 'Not authenticated.' })

  let body: UndoActionRequest
  try {
    body = await req.json()
  } catch {
    return jsonResponse(400, { ok: false, error: 'Invalid JSON body.' })
  }
  const { gameId, sinceActionIndex, protocol, fallbackReason, viewLog } = body
  if (!gameId) return jsonResponse(400, { ok: false, error: 'Request body must be { gameId }.' })

  const supabase = serviceRoleClient()
  const ctx = await loadGameContext(supabase, gameId, callerUserId)
  if (!ctx) return jsonResponse(404, { ok: false, error: 'Game not found, or has no state yet (still in the lobby?).' })

  const isSeated = ctx.players.some((p) => p.user_id === callerUserId)
  if (!isSeated && !ctx.isOwnerOrAdmin) {
    return jsonResponse(403, { ok: false, error: 'Only a seated player (or the room owner/an admin) may undo.' })
  }

  const genesisInputs = await loadFullGameAndPlayers(supabase, gameId)
  if (!genesisInputs) return jsonResponse(404, { ok: false, error: 'Game not found.' })
  const genesis = buildGenesisState(genesisInputs.game, genesisInputs.players, ctx.gameState.state.setupRandom)

  // Narration-only (never checked for legality) — the caller's own seat if
  // they have one, otherwise null (e.g. an owner/admin undoing without
  // being seated themselves), same as GamePage.tsx's `me?.id ?? null`.
  const callerPlayerId = ctx.players.find((p) => p.user_id === callerUserId)?.id ?? null

  // The undo is replayed before the reveal-lock check and handed to it, so
  // the game is replayed from genesis once, not twice: two replays of a long
  // 7 Ages game went over the Edge Runtime's CPU hard limit, which kills the
  // worker and answers 500 (see isUndoLockedByReveal's doc comment).
  const result = applyUndoAction(genesis, ctx.gameState.state, callerPlayerId)
  if (!result.ok) return jsonResponse(400, { ok: false, error: result.error })

  const ownerOverrideAvailable = ctx.isOwnerOrAdmin && Boolean(ctx.gameState.state.adminModeActive)
  if (ctx.game.play_mode !== 'hotseat' && !ownerOverrideAvailable && isUndoLockedByReveal(genesis, ctx.gameState.state, result.state)) {
    return jsonResponse(403, {
      ok: false,
      error: 'That move revealed information to the players, so undoing it takes the room owner or an admin, with room admin mode on.',
    })
  }

  const written = withViewLog(ctx, ctx.gameState.state, result.state)

  const newVersion = await writeGameStateCAS(supabase, gameId, written, ctx.gameState.version)
  if (newVersion === null) {
    return jsonResponse(409, { ok: false, error: 'Game state changed concurrently — refetch and retry.' })
  }

  // Same write-side redaction as apply-action — see redactedResponseState.
  return respondToWrite('undo-action', ctx, callerUserId, written, newVersion, { sinceActionIndex, protocol, fallbackReason, viewLog })
})
