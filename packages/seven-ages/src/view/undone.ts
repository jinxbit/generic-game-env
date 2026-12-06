// The plan an Undo just took back, to start the planner again from it.
//
// Undo is a logged action, so the action undone is still in the log, and the
// next one a Redo would restore was submitted from exactly the state now in
// effect (lastUndoneOwnAction, @game-platform/sdk). A planner that finds its
// own kind of action there opens filled with it — the player edits their plan
// instead of starting over. Own entries keep their payload in a redacted
// viewer's log too, so this works in hidden-information games.

import { lastUndoneOwnAction } from '@game-platform/sdk'
import type { GameState } from '../rules.ts'
import type { GameAction, PlayerId } from '../types.ts'

export function undone<T extends GameAction['type']>(state: GameState, me: PlayerId | null, type: T): Extract<GameAction, { type: T }> | null {
  const a = lastUndoneOwnAction(state.actionHistory, me) as GameAction | null
  return a && a.type === type ? (a as Extract<GameAction, { type: T }>) : null
}
