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

/** Every step of the game, oldest first. Actions that came to nothing are left out: there is nothing to see. Each player's choice of actions is a step (Lior, 28 Dec 2026: to see why an empire chose its action). */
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

/** How many sub-steps `me` has not been there for: none when the last thing that happened is theirs. Choosing actions is no news: everybody does each turn. */
export function newsFor(steps: RecapStep[], me: PlayerId | null): number {
  if (!me || steps[steps.length - 1]?.entry.player === me) return 0
  return bitCount(steps.slice(sinceTurnOf(steps, me)).filter((s) => !s.beat.choice))
}

/** Where the turn of step `i` begins among the steps, and where the next one does. */
export function turnAround(steps: RecapStep[], i: number): [start: number, end: number] {
  const turn = steps[i]?.entry.turn
  const start = steps.findIndex((s) => s.entry.turn === turn)
  const next = steps.findIndex((s, k) => k > start && s.entry.turn !== turn)
  return [Math.max(0, start), next < 0 ? steps.length : next]
}

/** The turns there is something to see of, the first one first. */
export const turnsOf = (steps: RecapStep[]): number[] => [...new Set(steps.map((s) => s.entry.turn))]

const bitCount = (steps: RecapStep[]) => steps.reduce((n, s) => n + s.beat.bits.length, 0)

/**
 * The number of a step's first sub-step (LogBit), counted from the first of
 * step `start`: each march, build, battle or trade has its own (Lior, 27 Dec
 * 2026). For the end of `steps`, one more than there are.
 */
export function numberOf(steps: RecapStep[], start: number, i: number): number {
  return bitCount(steps.slice(start, i)) + 1
}

export interface EventBadge {
  text: string
  tone: 'ok' | 'off' | 'danger'
  /** Drawn as an event's number (../Board.tsx `badges`). */
  number: true
}

/** Numbers written out on one area; more than this end in "+n". */
const NUMBERS = 3
const written = (ns: number[]) => ns.slice(0, NUMBERS).join(' · ') + (ns.length > NUMBERS ? ` +${ns.length - NUMBERS}` : '')

/**
 * The numbers of the sub-steps since `start` (as in ./Recap.tsx's list) on the
 * area each happened in. On the opening page (`at` before `start`) all alike;
 * at a step its own stand out, alone on their areas, and the others are dim.
 * `changed`: where the step changed the map, marked when it is one thing the
 * log names no area for.
 */
export function eventNumbers(steps: RecapStep[], start: number, at: number, changed: AreaId[] = []): Record<AreaId, EventBadge> {
  const on = new Map<AreaId, number[]>()
  const own = new Map<AreaId, number[]>()
  const fought = new Set<AreaId>()
  let n = 0
  for (let i = start; i < steps.length; i++) {
    const { bits, areas } = steps[i].beat
    for (const bit of bits) {
      n++
      const where = i === at && bits.length === 1 && !areas.length ? changed : bit.areas
      for (const a of new Set(where)) {
        const to = i === at ? own : on
        to.set(a, [...(to.get(a) ?? []), n])
        if (i === at && bit.battle) fought.add(a)
      }
    }
  }
  const out: Record<AreaId, EventBadge> = {}
  for (const [a, ns] of on) out[a] = { text: written(ns), tone: at < start ? 'ok' : 'off', number: true }
  for (const [a, ns] of own) out[a] = { text: `${written(ns)}${fought.has(a) ? ' ⚔' : ''}`, tone: fought.has(a) ? 'danger' : 'ok', number: true }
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
