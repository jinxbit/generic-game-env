// Which position a computer player's move was worked out for, and whether the
// game has gone on since. A game open and on screen on two devices of its
// owner's has both work out the computers' moves (src/hooks/useComputerPlayer.ts).
// The version check on the write (`game_state.version`) only stops two writes
// based on the same read: a move that arrives a moment later is applied to the
// newer state, and where the same computer acts twice in a row the rules may
// take it as its next move, though it was chosen for the one before. So such a
// move carries its position, and whoever applies it (apply-action,
// redo-action, or GamePage.tsx for a client-trusted game) refuses it when late.
//
// Imported by the Edge Functions: no browser code here.
import { isFrameworkAction, pendingActorIds, type GameState, type LoggedAction } from '@game-platform/sdk'

export interface MovePosition {
  playerId: string
  /** How long the log was. */
  historyLength: number
  /** How many of its entries were this player's own, or the framework's (an undo, a redo, a concession): what makes the move late whoever else was to act. */
  ownEntries: number
  /** Whether others could act at the same time. Their moves don't make this one late: a simultaneous choice waits for nobody (whoseMove, stillWanted in computerPlayers.ts). */
  alongside: boolean
}

function ownEntries(history: LoggedAction[], playerId: string): number {
  return history.filter(({ action }) => action.playerId === playerId || isFrameworkAction(action)).length
}

export function movePosition(state: GameState, playerId: string): MovePosition {
  return { playerId, historyLength: state.actionHistory.length, ownEntries: ownEntries(state.actionHistory, playerId), alongside: pendingActorIds(state).length > 1 }
}

/** Whether a move made for `position` comes too late for the game as it is now. Without a position (a person's move, or a page from before there were any) it never does. */
export function isLateMove(history: LoggedAction[], position: MovePosition | null | undefined): boolean {
  if (!position) return false
  return position.ownEntries !== ownEntries(history, position.playerId) || (!position.alongside && position.historyLength !== history.length)
}

export const LATE_MOVE_ERROR = 'The game moved on before this move arrived. Please try again.'
