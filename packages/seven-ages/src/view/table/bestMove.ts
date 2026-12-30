// What a "Best move" is about (./BestMove.tsx): a whole action, or a player's
// choice of actions, from its first move to its last. The tests of the
// computer player judge the whole of it too, as there is often more than one
// good order to make the moves in.
//
// No React, no I/O.

import { resolveHistory, type GameState as PlatformState, type LoggedAction } from '@game-platform/sdk'
import type { PlatformSlots, ReplayStart } from '@game-platform/sdk/ui'
import type { GameState } from '../../rules.ts'
import type { GameData, PlayerId } from '../../types.ts'
import { gameLogOnce } from './gameLog.ts'
import type { RecapStep } from './recap.ts'

/** The moves meant, by their places in the log, and whose they are. */
export interface Meant {
  player: PlayerId
  from: number
  to: number
}

/** What is kept with a best move (MoveReport.notes); the lab reads it (packages/chronicle-lab/src/moveReports.ts). */
export interface BestMoveNotes {
  /** 'played': as in the game; 'replayed': played again on the side, by hand. */
  best: 'played' | 'replayed'
  player: PlayerId
  /** What had been played there instead, of a replayed one. */
  instead?: LoggedAction[]
}

/** The action a step of "What happened" belongs to; null for the Harvest and the like, which are nobody's move. */
export function meantBy({ entry, beat }: RecapStep): Meant | null {
  if (beat.choice) return { player: beat.choice.player, from: beat.choice.at, to: beat.choice.at }
  return entry.kind !== 'end' && entry.player ? { player: entry.player, from: entry.from, to: entry.to } : null
}

/** Whether an empire's action is under way: every such step knows the marker it came from. */
const inAction = (g: GameData): boolean => 'marker' in g.step && g.step.marker !== null

/** The viewer's own action under way from its beginning, else the game as it stands. */
export function meantNow(state: GameState, me: PlayerId, platform: PlatformSlots): Meant {
  const now = { player: me, from: state.actionHistory.length, to: state.actionHistory.length - 1 }
  const told = platform.logEvents
  if (!told || !inAction(state.game)) return now
  const last = gameLogOnce(told.events, told.state).findLast((x) => x.kind === 'action')
  return last?.player === me ? { player: me, from: last.from, to: last.to } : now
}

/** The choice of actions, or an action from its flipped marker (or from inside it) to its end. */
export function turnDone(before: PlatformState, now: PlatformState, moves: LoggedAction[], player: PlayerId): boolean {
  if (now.status !== 'active') return true
  if (inAction(now.game as GameData)) return false
  return inAction(before.game as GameData) || moves.some(({ action: { type, playerId } }) => playerId === player && /^(PLACE_MARKERS|FLIP|PASS_ACTION)$/.test(type))
}

/** The turn meant, to be played again; `history` is the game's log. */
export function replayOf({ player, from, to }: Meant, history: LoggedAction[]): ReplayStart {
  const effective = new Set(resolveHistory(history).effective)
  const instead = history.slice(from, to + 1).filter((x) => effective.has(x))
  const notes: BestMoveNotes = { best: 'replayed', player, ...(instead.length ? { instead } : {}) }
  return { from, playerId: player, notes, done: (before, now, moves) => turnDone(before, now, moves, player) }
}
