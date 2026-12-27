// The steps of "What happened" (./Recap.tsx): the log of the game
// (./gameLog.ts) as single things to see one after the other, where the
// viewer's last turn ended among them, and the marches of a step as arrows.
//
// No React, no I/O.

import { resolveHistory, type LoggedAction } from '@game-platform/sdk'
import type { AreaId, EmpireId, GameAction, GameData, PlayerId, UnitId } from '../../types.ts'
import type { PlannedArrow } from '../Board.tsx'
import type { LogBeat, LogEntry } from './gameLog.ts'

export interface RecapStep {
  entry: LogEntry
  beat: LogBeat
  /** Which beat of its entry it is, from 0. */
  part: number
}

/** Every step of the game, oldest first. Actions that came to nothing and markers being placed are left out: there is nothing to see. */
export function recapSteps(log: LogEntry[]): RecapStep[] {
  return log.flatMap((entry) => entry.beats.flatMap((beat, part) => (beat.parts.length || beat.details.length ? [{ entry, beat, part }] : [])))
}

/**
 * The first step after `me`'s last turn, looking back from `end`: what `me`
 * did right before it (the action under way, or the turn just ended) is
 * stepped over first, so it always finds what the others did last. Without a
 * seat, the first step of the turn.
 */
export function sinceTurnOf(steps: RecapStep[], me: PlayerId | null, end = steps.length): number {
  let i = end
  if (!me) {
    while (i > 0 && steps[i - 1].entry.turn === steps[end - 1].entry.turn) i--
    return i
  }
  while (i > 0 && steps[i - 1].entry.player === me) i--
  while (i > 0 && steps[i - 1].entry.player !== me) i--
  return i
}

/** How many actions (or turns' ends) `me` has not been there for: none when the last thing that happened is theirs. */
export function newsFor(steps: RecapStep[], me: PlayerId | null): number {
  if (!me || steps[steps.length - 1]?.entry.player === me) return 0
  return new Set(steps.slice(sinceTurnOf(steps, me)).map((s) => s.entry)).size
}

/** The marches of a beat, a line for each group of units: `before` is the game as it stood when the beat began. */
export function marchArrows(history: LoggedAction[], beat: LogBeat, before: GameData): PlannedArrow[] {
  const inEffect = new Set(resolveHistory(history).effective)
  const at = new Map<UnitId, AreaId>()
  const out: PlannedArrow[] = []
  for (const logged of history.slice(beat.from, beat.to + 1)) {
    const a = logged.action as GameAction
    if (!inEffect.has(logged) || (a.type !== 'MOVE' && a.type !== 'MOVES')) continue
    for (const move of a.type === 'MOVES' ? a.moves : [a]) {
      const end = move.path[move.path.length - 1]
      const groups = new Map<AreaId, UnitId[]>()
      for (const id of move.unitIds) {
        const from = at.get(id) ?? before.units[id]?.area
        if (from && from !== end) groups.set(from, [...(groups.get(from) ?? []), id])
        at.set(id, end)
      }
      for (const [from, ids] of groups) {
        const units = ids.flatMap((id) => (before.units[id] ? [{ type: before.units[id].type }] : []))
        out.push({ from, path: move.path, count: ids.length, danger: beat.battles.includes(end), empireId: before.units[ids[0]]?.empireId, units, sent: true })
      }
    }
  }
  return out
}

/** The empires of `me` a step of someone else's had to do with. */
export function yoursIn(step: RecapStep, g: GameData, me: PlayerId | null): EmpireId[] {
  if (!me || step.entry.player === me || step.entry.kind === 'end') return []
  return step.beat.empires.filter((id) => (g.empires[id] ?? g.fallen.find((e) => e.id === id))?.owner === me)
}
