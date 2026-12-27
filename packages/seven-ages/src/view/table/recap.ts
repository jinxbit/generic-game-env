// The steps of "What happened" (./Recap.tsx): the log of the game
// (./gameLog.ts) as single things to see one after the other, where the
// viewer's last turn ended among them, their numbers for the map, and the
// marches of a step as arrows.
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
 * stepped over first, so it finds what the others did last. The Harvest is
 * nobody's: when `me`'s own move brought it on, it is all that came since, and
 * stepping back from it leads on to the rest. Without a seat, the first step
 * of the turn.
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

/** How many steps `me` has not been there for: none when the last thing that happened is theirs. */
export function newsFor(steps: RecapStep[], me: PlayerId | null): number {
  if (!me || steps[steps.length - 1]?.entry.player === me) return 0
  return steps.length - sinceTurnOf(steps, me)
}

export interface EventBadge {
  text: string
  tone: 'ok' | 'off' | 'danger'
  /** Drawn as an event's number (../Board.tsx `badges`). */
  number: true
}

/** Numbers written out on one area; more than this end in "+n". */
const NUMBERS = 3

/**
 * The numbers of the events since `start` (its own is 1, as in the list and
 * the "3 of 9" of ./Recap.tsx) on the areas each had to do with. On the opening
 * page (`at` before `start`) all alike; at a step its own number stands out,
 * alone on its areas, and the others are dim. `changed`: where the step
 * changed the map, marked when the log names no area for it.
 */
export function eventNumbers(steps: RecapStep[], start: number, at: number, changed: AreaId[] = []): Record<AreaId, EventBadge> {
  const on = new Map<AreaId, number[]>()
  for (let i = start; i < steps.length; i++) for (const a of new Set([...steps[i].beat.areas, ...steps[i].beat.battles])) on.set(a, [...(on.get(a) ?? []), i - start + 1])
  const out: Record<AreaId, EventBadge> = {}
  for (const [a, ns] of on) out[a] = { text: ns.slice(0, NUMBERS).join(' · ') + (ns.length > NUMBERS ? ` +${ns.length - NUMBERS}` : ''), tone: at < start ? 'ok' : 'off', number: true }
  const step = at >= start ? steps[at] : undefined
  if (step) {
    const { areas, battles } = step.beat
    const n = at - start + 1
    for (const a of areas.length || battles.length ? areas : changed) out[a] = { text: `${n}`, tone: 'ok', number: true }
    for (const a of battles) out[a] = { text: `${n} ⚔`, tone: 'danger', number: true }
  }
  return out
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
