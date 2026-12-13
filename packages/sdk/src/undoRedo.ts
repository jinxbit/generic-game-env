import { gameplayWalk, resolveHistory } from './historyFold.ts'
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
 * How many gameplay entries an Undo submitted now takes back: the last one in
 * effect, and each one before it that the game's `undoTogether` says goes
 * with the one after it — so one press reverts one decision, not one log
 * entry (7 Ages: both sides' secret commitments of a conflict round). 0 when
 * there is nothing to undo. Kept on the UNDO_ACTION (`steps`) rather than
 * asked again on replay, so a later change to the game's grouping never
 * changes what an existing log replays to.
 */
export function undoSteps(state: GameState): number {
  const { substantive, pointer } = gameplayWalk(state.actionHistory)
  if (pointer === 0) return 0
  const together = definitionFor(state).undoTogether
  let steps = 1
  while (together && pointer - steps > 0 && together(substantive[pointer - steps - 1], substantive[pointer - steps])) steps += 1
  return steps
}

/** undoSteps' mirror: how many undone entries a Redo submitted now brings back — the next one, and each after it the game takes back together with the one before. 0 when there is nothing to redo. */
export function redoSteps(state: GameState): number {
  const { substantive, pointer } = gameplayWalk(state.actionHistory)
  if (pointer >= substantive.length) return 0
  const together = definitionFor(state).undoTogether
  let steps = 1
  while (together && pointer + steps < substantive.length && together(substantive[pointer + steps - 1], substantive[pointer + steps])) steps += 1
  return steps
}

/** `{ steps }` for an UNDO_ACTION/REDO_ACTION payload, left out when it is the default 1 (so the entry reads exactly as before). */
function stepsField(steps: number): { steps?: number } {
  return steps > 1 ? { steps } : {}
}

/**
 * The gameplay entries an Undo submitted now would take back, oldest first
 * (undoSteps of them) — empty when there is nothing to undo.
 */
export function undoTargets(state: GameState): LoggedAction[] {
  const { substantive, pointer } = gameplayWalk(state.actionHistory)
  return substantive.slice(pointer - undoSteps(state), pointer)
}

/**
 * Submits one UNDO_ACTION entry against `state`: appends the entry, then
 * re-derives the whole GameState via replayActions, which folds it in (see
 * resolveHistory, ./historyFold.ts). `genesis` — rebuilt by the caller with
 * buildGenesisState (src/lib/gameGenesis.ts) — is needed because undoing
 * isn't a step forward from `state`; it's a shorter replay from the start.
 *
 * One call reverts one log entry, including any forced follow-ups folded
 * into it (see applyAction's doc comment) — or, where the game groups them
 * (undoSteps above), the entries that make up one decision.
 */
export function applyUndoAction(genesis: GameState, state: GameState, playerId: string | null, options?: ReplayOptions): ActionResult {
  if (!resolveHistory(state.actionHistory).canUndo) {
    return { ok: false, error: 'Nothing left to undo.' }
  }
  return { ok: true, state: replayActions(genesis, historyWithUndo(state, playerId), options) }
}

/**
 * The raw history an Undo by `playerId` would leave — `state`'s plus the
 * UNDO_ACTION entry — for a caller that wants to know what it will replay
 * before it does (the undo-action Edge Function picks a replay checkpoint for
 * it, ./replayCheckpoints.ts).
 */
export function historyWithUndo(state: GameState, playerId: string | null): LoggedAction[] {
  return [...state.actionHistory, { action: { type: 'UNDO_ACTION' as const, playerId, ...stepsField(undoSteps(state)) }, turn: state.turn, timestamp: new Date().toISOString(), ...adminModeStamp(state) }]
}

/** historyWithUndo's mirror for Redo. */
export function historyWithRedo(state: GameState, playerId: string | null): LoggedAction[] {
  return [...state.actionHistory, { action: { type: 'REDO_ACTION' as const, playerId, ...stepsField(redoSteps(state)) }, turn: state.turn, timestamp: new Date().toISOString(), ...adminModeStamp(state) }]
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
 * 2. **Random information would be taken back.** A move being undone drew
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
 * hard limit (a 500 with no error of ours in the log).
 */
export function isUndoLockedByReveal(genesis: GameState, state: GameState, undone?: GameState): boolean {
  if (!state.lockRevealedInformationEnabled) return false
  const targets = undoTargets(state)
  if (!targets.length) return false
  const game = definitionFor(state)
  const viewers = state.players.map((p) => p.id)

  if (targets.some((target) => target.random && target.random.length > 0 && viewers.some((viewer) => !game.isActionSecret(target, state, viewer)))) return true

  let after = undone
  if (!after) {
    const result = applyUndoAction(genesis, state, null)
    if (!result.ok) return false
    after = result.state
  }
  return resolveHistory(after.actionHistory).effective.some((entry) =>
    viewers.some((viewer) => !game.isActionSecret(entry, state, viewer) && game.isActionSecret(entry, after, viewer)),
  )
}
