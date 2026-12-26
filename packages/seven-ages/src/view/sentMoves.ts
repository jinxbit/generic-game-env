// The moves this Manoeuvre has already sent, for the plan to list above
// what is still being planned (./table/Orders.tsx MoveFlow; Lior, 25 Dec 2026:
// after an Undo of the step that followed them, "No moves planned yet" stood
// over a combat those moves had made), and for the map to draw as it draws the
// plan (./useMovePlan.ts `sentArrows`; 26 Dec 2026). Read from the log's entries still in
// effect, back to whatever opened this pass of movement — a card flipped, a
// conflict fought before the Strategist's second movement. A player's own
// entries keep their payload in a redacted log too. Where a move started isn't
// in its action: that comes from the movement's chronicle event, which lists the
// same moves in the same order.

import { resolveHistory, undoTarget } from '@game-platform/sdk'
import type { GameState } from '../rules.ts'
import type { AreaId, GameAction, LeaderId, PlayerId, UnitId } from '../types.ts'

export interface SentMove {
  unitIds: UnitId[]
  leaderIds: LeaderId[]
  path: AreaId[]
  /** The area it started from, when the chronicle tells. */
  from?: AreaId
}

/** What may be logged in the middle of a pass of movement without ending it. HIDDEN_ACTION is someone's secret note or answer. */
const WITHIN_PASS = new Set<string>(['PLAY_EVENT', 'REACT', 'PASS_WINDOW', 'ASK_REACTION', 'PLACE_RESERVE', 'ANSWER_ARTEFACT', 'SET_CANAL', 'REMOVE_DISORDER', 'NOTE', 'STANCE', 'SET_ADMIN_MODE', 'CHANGE_RULES', 'HIDDEN_ACTION'])

/** The moves sent in this pass, in order; `undoable`: the next Undo takes back the last ones sent. */
export function sentMoves(state: GameState, me: PlayerId | null): { moves: SentMove[]; submissions: number; undoable: boolean } {
  const moves: SentMove[] = []
  let submissions = 0
  const s = state.game.step
  if (!me || s.kind !== 'move' || s.player !== me) return { moves, submissions, undoable: false }
  const { effective } = resolveHistory(state.actionHistory)
  for (let i = effective.length - 1; i >= 0; i--) {
    const a = effective[i].action as GameAction
    if ((a.type === 'MOVES' || a.type === 'MOVE') && a.playerId === me) {
      const sent = a.type === 'MOVES' ? a.moves : [a]
      moves.unshift(...sent.map((mv) => ({ unitIds: mv.unitIds, leaderIds: mv.leaderIds ?? [], path: mv.path })))
      if (sent.length) submissions++
    } else if (!WITHIN_PASS.has(a.type)) break
  }
  // Matched from the end: the chronicle's latest moves are these.
  const told = state.game.chronicle.flatMap((e) => (e.kind === 'movement' ? ((e.data as { moves?: { from: AreaId; to: AreaId; unitIds?: UnitId[] }[] } | undefined)?.moves ?? []) : []))
  moves.forEach((mv, i) => {
    const t = told[told.length - moves.length + i]
    if (t && t.to === mv.path[mv.path.length - 1] && t.unitIds?.join() === mv.unitIds.join()) mv.from = t.from
  })
  const last = undoTarget(state.actionHistory)?.action.type as string | undefined
  // Where revealed information is locked, an Undo may be refused: don't promise one.
  return { moves, submissions, undoable: submissions > 0 && !state.lockRevealedInformationEnabled && (last === 'MOVES' || last === 'MOVE') }
}
