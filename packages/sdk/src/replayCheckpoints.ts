import type { LoggedAction } from './actions.ts'
import { resolveHistory } from './historyFold.ts'
import type { GameState } from './types.ts'

/**
 * Replay checkpoints: a saved GameState partway through a game's effective
 * history, so undo and redo can replay from it instead of from genesis.
 *
 * Undo and redo are a fresh replay (replayActions, ./replay.ts), and a replay
 * costs one applyAction per effective entry. On a long game that is most of
 * an Edge Function's CPU budget: a 7 Ages game of ~250 moves took ~1.3 s, and
 * the runtime's 2 s hard limit killed undo-action with a bare 500 (Lior,
 * 12 Dec 2026). A checkpoint every CHECKPOINT_INTERVAL entries bounds an
 * undo's replay to roughly that many steps, however long the game.
 *
 * A checkpoint is just the state after its first `n` effective entries, with
 * `actionHistory` set to those `n` entries (each cut to the fields that say
 * which move it was: no per-viewer views or narration). That is the state a
 * replay from genesis would hold at that point, since applyAction is a pure
 * function of state and entry (invariant 3): replaying the remaining entries
 * from it gives the same state as replaying everything. Its `actionHistory`
 * is also how a checkpoint is matched (checkpointFits): it is only used when
 * those `n` entries are exactly the first `n` of the history being replayed,
 * so a checkpoint from a branch an undo has since abandoned is never used.
 *
 * Checkpoints are a cache. The framework never stores one; the Edge
 * Functions keep a few per game in a server-only table
 * (supabase/migrations/0008_game_replay_checkpoints.sql, see
 * keepReplayCheckpoints in supabase/functions/_shared/gameEnforcement.ts),
 * and a missing, stale or unreadable one just means replaying from genesis.
 */

/** A checkpoint is kept at every this-many effective entries. */
export const CHECKPOINT_INTERVAL = 20

/** One entry as a checkpoint records it: only what identifies the move and what replaying it needs. */
function checkpointEntry(entry: LoggedAction): LoggedAction {
  return {
    action: entry.action,
    turn: entry.turn,
    timestamp: entry.timestamp,
    ...(entry.viaAdminMode ? { viaAdminMode: entry.viaAdminMode } : {}),
    ...(entry.random ? { random: entry.random } : {}),
  }
}

function entryKey(entry: LoggedAction): string {
  return JSON.stringify(checkpointEntry(entry))
}

/** The checkpoint for `state` after the first `position` entries of `effective`. */
export function checkpointState(state: GameState, effective: readonly LoggedAction[], position: number): GameState {
  return { ...state, actionHistory: effective.slice(0, position).map(checkpointEntry) }
}

/** How many effective entries a checkpoint stands for. */
export function checkpointPosition(checkpoint: GameState): number {
  return checkpoint.actionHistory.length
}

/**
 * The checkpoint `state` itself makes, when its effective history has just
 * reached a multiple of CHECKPOINT_INTERVAL; null otherwise. `state` must be a
 * state as stored (its effective entries are what produced it), which every
 * write path's state is.
 */
export function replayCheckpointOf(state: GameState): GameState | null {
  const effective = resolveHistory(state.actionHistory).effective
  if (effective.length === 0 || effective.length % CHECKPOINT_INTERVAL !== 0) return null
  return checkpointState(state, effective, effective.length)
}

/**
 * The checkpoint `state` makes wherever its effective history stands (null at
 * the very start): kept off the CHECKPOINT_INTERVAL grid when a game has no
 * stored checkpoint near its tip — one that predates checkpoints, or whose
 * checkpoints were cleared — so the next undo is short however it got there.
 * Same contract as replayCheckpointOf.
 */
export function replayCheckpointHere(state: GameState): GameState | null {
  const effective = resolveHistory(state.actionHistory).effective
  return effective.length === 0 ? null : checkpointState(state, effective, effective.length)
}

/** Whether `checkpoint` stands for exactly the first entries of `effective` (an effective history, see resolveHistory). */
export function checkpointFits(checkpoint: GameState, effective: readonly LoggedAction[]): boolean {
  const prefix = checkpoint.actionHistory
  if (prefix.length > effective.length) return false
  for (let i = prefix.length - 1; i >= 0; i--) {
    if (entryKey(prefix[i]) !== entryKey(effective[i])) return false
  }
  return true
}
