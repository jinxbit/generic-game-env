import { resolveHistory, undoTargets } from './historyFold.ts'
import { applyLoggedAction } from './applyAction.ts'
import { definitionFor } from './registry.ts'
import { replayActions, type ReplayOptions } from './replay.ts'
import type { LoggedAction } from './actions.ts'
import type { ActionResult, GameState } from './types.ts'

/** Same `viaAdminMode` stamp applyActionWithSteps gives every other entry logged while admin mode is on. */
function adminModeStamp(state: GameState): { viaAdminMode?: true } {
  return state.adminModeActive ? { viaAdminMode: true } : {}
}

export type { ResolvedHistory } from './historyFold.ts'
export { resolveHistory } from './historyFold.ts'

/**
 * Submits one UNDO_ACTION entry against `state`: appends the entry, then
 * re-derives the whole GameState via replayActions, which folds it in (see
 * resolveHistory, ./historyFold.ts). `genesis` — rebuilt by the caller with
 * buildGenesisState (src/lib/gameGenesis.ts) — is needed because undoing
 * isn't a step forward from `state`; it's a shorter replay from the start.
 *
 * One call reverts `steps` log entries (one, unless the player went back to an
 * earlier point of the log), each including any forced follow-ups folded into
 * it (see applyAction's doc comment).
 */
export function applyUndoAction(genesis: GameState, state: GameState, playerId: string | null, options?: ReplayOptions, steps = 1): ActionResult {
  if (!resolveHistory(state.actionHistory).canUndo) {
    return { ok: false, error: 'Nothing left to undo.' }
  }
  return { ok: true, state: replayActions(genesis, historyWithUndo(state, playerId, steps), options) }
}

/**
 * The raw history an Undo by `playerId` would leave — `state`'s plus the
 * UNDO_ACTION entry — for a caller that wants to know what it will replay
 * before it does (the undo-action Edge Function picks a replay checkpoint for
 * it, ./replayCheckpoints.ts).
 */
export function historyWithUndo(state: GameState, playerId: string | null, steps = 1): LoggedAction[] {
  return [...state.actionHistory, { action: { type: 'UNDO_ACTION' as const, playerId, ...(steps > 1 ? { steps } : {}) }, turn: state.turn, timestamp: new Date().toISOString(), ...adminModeStamp(state) }]
}

/** historyWithUndo's mirror for Redo. */
export function historyWithRedo(state: GameState, playerId: string | null): LoggedAction[] {
  return [...state.actionHistory, { action: { type: 'REDO_ACTION' as const, playerId }, turn: state.turn, timestamp: new Date().toISOString(), ...adminModeStamp(state) }]
}

/** Submits one REDO_ACTION against `state` — the mirror of applyUndoAction above. */
export function applyRedoAction(genesis: GameState, state: GameState, playerId: string | null, options?: ReplayOptions): ActionResult {
  if (!resolveHistory(state.actionHistory).canRedo) {
    return { ok: false, error: 'Nothing left to redo.' }
  }
  return { ok: true, state: replayActions(genesis, historyWithRedo(state, playerId), options) }
}

/**
 * Whether a bare Undo right now would take back information some player has
 * already seen — only ever true for a game created with
 * `lockRevealedInformationEnabled` on. Such an undo needs the room owner or
 * an admin with room admin mode on (the undo-action Edge Function enforces
 * it; GamePage.tsx disables the button to match); everyone else is refused.
 * Two ways an undo can do that, both judged by the game's own
 * `isActionSecret`, so the framework needs to know nothing about the game:
 *
 * 1. **Hidden information would be re-hidden.** The move being undone
 *    revealed something — some earlier entry that isn't secret from a player
 *    now becomes secret from them again in the state the undo lands on (in
 *    Unique Pick: the last pick of a round, which revealed everyone's picks).
 *    Undoing it would let players choose again knowing what they saw.
 * 2. **Random information would be taken back.** The move being undone drew
 *    random numbers (`LoggedAction.random`) and some player can see it — they
 *    have seen how the dice fell. The server would draw the same numbers again
 *    for a move at the same position (seededSource, ./random.ts), but a
 *    player could still make a different move knowing the outcome.
 *
 * Only players count as viewers: a spectator seeing something re-hidden gives
 * no one at the table an edge they didn't already have.
 *
 * Check 2 needs the state the undo would land on, which is a whole replay
 * from genesis. A caller that is about to undo anyway should run
 * applyUndoAction first and pass its state as `undone`, so the game is
 * replayed once rather than twice: on a long game one replay is most of the
 * Edge Function's CPU budget, and two pushed undo-action past the runtime's
 * hard limit (a 500 with no error of ours in the log). `steps`: how many moves
 * the undo takes back; one of them revealing something is enough.
 */
export function isUndoLockedByReveal(genesis: GameState, state: GameState, undone?: GameState, steps = 1): boolean {
  if (!state.lockRevealedInformationEnabled) return false
  const targets = undoTargets(state.actionHistory, steps)
  if (!targets.length) return false
  const game = definitionFor(state)
  const viewers = state.players.map((p) => p.id)

  if (targets.some((target) => target.random && target.random.length > 0 && viewers.some((viewer) => !game.isActionSecret(target, state, viewer)))) return true

  let after = undone
  if (!after) {
    const result = applyUndoAction(genesis, state, null, undefined, steps)
    if (!result.ok) return false
    after = result.state
  }
  // Several moves are judged at every point they are taken back through: a secret and the move that
  // revealed it may both be among them, and then only the point between the two still shows it as secret.
  const kept = resolveHistory(after.actionHistory).effective
  const all = [...kept, ...targets]
  const seen = all.map((entry) => viewers.filter((viewer) => !game.isActionSecret(entry, state, viewer)))
  let at = after
  for (let count = kept.length; count < all.length; count++) {
    if (count > kept.length) {
      const result = applyLoggedAction(at, all[count - 1])
      // It was in effect a moment ago; if it can't be followed, better refused than let through.
      if (!result.ok) return true
      at = result.state
    }
    for (let i = 0; i < count; i++) if (seen[i].some((viewer) => game.isActionSecret(all[i], at, viewer))) return true
  }
  return false
}
