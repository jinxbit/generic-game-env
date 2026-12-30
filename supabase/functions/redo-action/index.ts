// Redoes the last undone action of a rule-enforced game, server-side.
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
// apply-action, not here.
//
// Request body: `{ gameId: string }` — no action payload, by design — with a
// `position` when a computer player redoes its own move. The response's `state` is redacted the same way apply-action's is.
import { applyRedoAction, historyWithRedo, movesRulesChange, RULES_CHANGE_OWNER_ONLY, type GameState as EngineGameState } from '@game-platform/sdk'
import { isLateMove, LATE_MOVE_ERROR, type MovePosition } from '../../../src/lib/movePosition.ts'
import {
  buildGenesisState,
  getCallerUserId,
  jsonResponse,
  loadFullGameAndPlayers,
  historyStorageOf,
  loadGameContext,
  loadReplayCheckpoints,
  keepReplayCheckpoints,
  replayCheckpointFor,
  respondToWrite,
  withViewLog,
  serveGameEndpoint,
  serviceRoleClient,
  writeGameStateCAS,
} from '../_shared/gameEnforcement.ts'

interface RedoActionRequest {
  gameId: string
  /** A computer player's redo of its own move: the position it was decided at. It is refused (409) once the game has gone on from there (src/lib/movePosition.ts), as it would bring back the move after. */
  position?: MovePosition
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

serveGameEndpoint('redo-action', async (req) => {
  const callerUserId = await getCallerUserId(req)
  if (!callerUserId) return jsonResponse(401, { ok: false, error: 'Not authenticated.' })

  let body: RedoActionRequest
  try {
    body = await req.json()
  } catch {
    return jsonResponse(400, { ok: false, error: 'Invalid JSON body.' })
  }
  const { gameId, position, sinceActionIndex, protocol, fallbackReason, viewLog } = body
  if (!gameId) return jsonResponse(400, { ok: false, error: 'Request body must be { gameId }.' })

  const supabase = serviceRoleClient()
  // Genesis's inputs and the game's replay checkpoints are read alongside
  // the game rather than after the checks below: the replay then starts from
  // the furthest checkpoint that fits instead of from genesis.
  const [ctx, genesisInputs, storedCheckpoints] = await Promise.all([loadGameContext(supabase, gameId, callerUserId), loadFullGameAndPlayers(supabase, gameId), loadReplayCheckpoints(supabase, gameId)])
  if (!ctx) return jsonResponse(404, { ok: false, error: 'Game not found, or has no state yet (still in the lobby?).' })

  const isSeated = ctx.players.some((p) => p.user_id === callerUserId)
  if (!isSeated && !ctx.isOwnerOrAdmin) {
    return jsonResponse(403, { ok: false, error: 'Only a seated player (or the room owner/an admin) may redo.' })
  }
  if (isLateMove(ctx.gameState.state.actionHistory, position)) return jsonResponse(409, { ok: false, error: LATE_MOVE_ERROR })
  if (!ctx.isOwnerOrAdmin && movesRulesChange(ctx.gameState.state.actionHistory, 'redo')) {
    return jsonResponse(403, { ok: false, error: RULES_CHANGE_OWNER_ONLY })
  }

  if (!genesisInputs) return jsonResponse(404, { ok: false, error: 'Game not found.' })
  const genesis = buildGenesisState(genesisInputs.game, genesisInputs.players, ctx.gameState.state.setupRandom)

  const callerPlayerId = ctx.players.find((p) => p.user_id === callerUserId)?.id ?? null

  // Replays from the furthest replay checkpoint that fits rather than from
  // genesis (packages/sdk/src/replayCheckpoints.ts): a full replay of a long
  // 7 Ages game went past the Edge Runtime's CPU hard limit, which kills the
  // worker and answers 500. Checkpoints the replay passes are kept, so the
  // next redo is cheap even when this one had to start from genesis.
  const from = await replayCheckpointFor(storedCheckpoints, historyWithRedo(ctx.gameState.state, callerPlayerId))
  const passed: EngineGameState[] = []
  const result = applyRedoAction(genesis, ctx.gameState.state, callerPlayerId, { from, onCheckpoint: (checkpoint) => passed.push(checkpoint) })
  if (!result.ok) return jsonResponse(400, { ok: false, error: result.error })
  // Kept before anything else runs, not after the response: a long replay
  // leaves little of the runtime's CPU budget, and a worker killed on the way
  // to answering never ran its after-response work, so every following press
  // replayed from the start again and was killed too (Lior, 13 Dec 2026:
  // "undo takes many presses"). Only the furthest two: the ones an undo from
  // here will reach first. A cache write, so it never fails the request.
  if (passed.length > 0) await keepReplayCheckpoints(supabase, gameId, passed.slice(-2))
  const written = withViewLog(ctx, ctx.gameState.state, result.state)

  const newVersion = await writeGameStateCAS(supabase, gameId, written, ctx.gameState.version, historyStorageOf(ctx))
  if (newVersion === null) {
    return jsonResponse(409, { ok: false, error: 'Game state changed concurrently — refetch and retry.' })
  }

  // Same write-side redaction as apply-action — see redactedResponseState.
  return respondToWrite('redo-action', ctx, callerUserId, written, newVersion, { sinceActionIndex, protocol, fallbackReason, viewLog })
})
