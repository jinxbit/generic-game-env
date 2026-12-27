import type { LoggedAction } from './actions.ts'

/**
 * The result of folding UNDO_ACTION/REDO_ACTION entries out of a raw
 * `actionHistory` (see UndoAction's doc comment in ./actions.ts for why
 * undo/redo are logged entries rather than a client-local truncation):
 * `effective` is what GameState is actually derived from.
 */
export interface ResolvedHistory {
  /**
   * Every entry currently "in effect", in order — replay this (not the raw
   * history) to get the current GameState. The gameplay prefix the undo
   * pointer currently keeps, plus every `SET_ADMIN_MODE` entry
   * unconditionally (see walkHistory).
   */
  effective: LoggedAction[]
  /** Whether UNDO_ACTION has any gameplay entry left to revert (a `SET_ADMIN_MODE` entry never counts). */
  canUndo: boolean
  /** Whether REDO_ACTION has anything left to advance into. */
  canRedo: boolean
}

/**
 * Walks raw `history` once, maintaining a "pointer" into the gameplay
 * actions seen so far: each UNDO_ACTION moves it back one (never below 0),
 * each REDO_ACTION forward one (never past the gameplay actions seen), and
 * every other action either extends the list (pointer at its tip — the
 * ordinary case) or branches (pointer behind the tip: the un-redone tail is
 * abandoned). Branched-away entries stay in `history` — nothing is ever
 * deleted — they're just no longer reachable by REDO_ACTION.
 *
 * `SET_ADMIN_MODE` never joins the gameplay list and never moves the
 * pointer: it's not a gameplay step, so a bare Undo right after switching
 * admin mode on reaches the real action underneath instead of silently
 * switching it back off. It is still replayed (resolveHistory keeps it in
 * `.effective`), since it can carry forced follow-ups like any other entry.
 */
function walkHistory(history: LoggedAction[]): { substantive: LoggedAction[]; pointer: number } {
  const substantive: LoggedAction[] = []
  let pointer = 0
  for (const entry of history) {
    if (entry.action.type === 'UNDO_ACTION') {
      pointer = Math.max(0, pointer - stepsOf(entry))
    } else if (entry.action.type === 'REDO_ACTION') {
      pointer = Math.min(substantive.length, pointer + stepsOf(entry))
    } else if (entry.action.type === 'SET_ADMIN_MODE') {
      // Excluded from the pointer walk entirely — see this function's own doc comment.
    } else {
      substantive.length = pointer // no-op at the tip; drops the un-redone tail otherwise
      substantive.push(entry)
      pointer += 1
    }
  }
  return { substantive, pointer }
}

/**
 * How many gameplay entries an UNDO_ACTION/REDO_ACTION entry moves the
 * pointer by: 1, unless it carries `steps`. An Undo made from the log goes
 * back several moves at once (undoStepsTo) and carries it; so do a few entries
 * from the grouped undo of PR 159, since reverted.
 */
export function stepsOf(entry: LoggedAction): number {
  const steps = (entry.action as { steps?: unknown }).steps
  return typeof steps === 'number' && Number.isInteger(steps) && steps > 0 ? steps : 1
}

/** The one place that interprets UNDO_ACTION/REDO_ACTION — replayActions (./replay.ts) delegates here. */
export function resolveHistory(history: LoggedAction[]): ResolvedHistory {
  const { substantive, pointer } = walkHistory(history)
  const keptGameplay = new Set(substantive.slice(0, pointer))
  const effective = history.filter((entry) => entry.action.type === 'SET_ADMIN_MODE' || keptGameplay.has(entry))
  return { effective, canUndo: pointer > 0, canRedo: pointer < substantive.length }
}

/**
 * How many moves are currently in effect — the position the next
 * submitted gameplay action will take. Undoing a move and making another
 * puts it at the same position, which is what lets the server derive a
 * move's random numbers from its position (seededSource, ./random.ts) so
 * that undo can't be used to reroll. A CHANGE_RULES isn't counted: it is
 * nobody's move, and slipping one in (or undoing one) would otherwise shift
 * the numbers of the move after it.
 */
export function gameplayPosition(history: LoggedAction[]): number {
  const { substantive, pointer } = walkHistory(history)
  return substantive.slice(0, pointer).filter((entry) => entry.action.type !== 'CHANGE_RULES').length
}

/**
 * The gameplay entry a bare Undo would revert right now — the last one in
 * effect — or null when there's nothing to undo.
 */
export function undoTarget(history: LoggedAction[]): LoggedAction | null {
  return undoTargets(history, 1)[0] ?? null
}

/** The gameplay entries an Undo of `steps` moves would revert right now, oldest first. */
export function undoTargets(history: LoggedAction[], steps: number): LoggedAction[] {
  const { substantive, pointer } = walkHistory(history)
  return substantive.slice(Math.max(0, pointer - steps), pointer)
}

/**
 * How many moves an Undo has to take back for the game to stand where it did
 * just before raw log entry `index`: the moves in effect now beyond those in
 * effect then (a Redo since may have brought back one logged before `index`).
 * 0 when there is none, or when no Undo leads there: some move in effect then
 * has been taken back and played over since.
 */
export function undoStepsTo(history: LoggedAction[], index: number): number {
  const now = walkHistory(history)
  const then = walkHistory(history.slice(0, Math.max(0, index)))
  for (let i = 0; i < then.pointer; i++) if (i >= now.pointer || now.substantive[i] !== then.substantive[i]) return 0
  return now.pointer - then.pointer
}

/**
 * The gameplay entries currently sitting behind the tip — exactly what a
 * fresh action submitted right now would push out of reach of REDO_ACTION.
 * The owner-override check (requiresOwnerOverride,
 * supabase/functions/_shared/gameEnforcement.ts) uses this to decide whether
 * a submission would discard another player's undone action. Empty whenever
 * `canRedo` is false; never contains a `SET_ADMIN_MODE` entry.
 */
export function redoableTail(history: LoggedAction[]): LoggedAction[] {
  const { substantive, pointer } = walkHistory(history)
  return substantive.slice(pointer)
}

/**
 * The action `playerId` submitted that an Undo has just taken back, when it
 * is the next thing a Redo would restore — so it was submitted from exactly
 * the state now in effect. A view can offer it again as the starting point of
 * the plan it came from ("edit instead of starting over"). Null when the
 * next redoable entry is someone else's, a hidden placeholder, or there is
 * none. Works on a redacted viewer's log too: a player's own entries reach
 * them with their payload.
 */
export function lastUndoneOwnAction(history: LoggedAction[], playerId: string | null): LoggedAction['action'] | null {
  if (!playerId) return null
  const next = redoableTail(history)[0]
  if (!next || (next.action.type as string) === 'HIDDEN_ACTION') return null
  return (next.action as { playerId?: string }).playerId === playerId ? next.action : null
}
