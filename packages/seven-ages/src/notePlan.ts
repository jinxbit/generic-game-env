// Plan notes: what a player writes for one of their empires while placing the
// action markers (JournalNote.plan) — what that empire means to do with this
// turn's action, and why. The table shows the note again to its author when
// the empire's marker comes up (view/table/PlanReminder.tsx); the chronicle
// reads it as the ruler's stated intent before the act, tied to the empire,
// the turn and (on a private note) the action it was for.
//
// The other way round, a note for next turn (JournalNote.ahead) is written
// while an empire takes its action and shown beside it at the next action
// selection (view/table/AheadNote.tsx).
//
// Narrative only: the rules store it in the journal like any NOTE and never
// read it.

import { ACTION_LABEL } from './engine/turn.ts'
import type { EmpireId, GameData, JournalNote, PlayerId } from './types.ts'

/**
 * How a chronicle brief names a note's occasion: '' for an ordinary note,
 * else ", planning this turn’s Trade and progress" (or "this turn’s action"
 * when the face isn't kept or is Wild) — so a note reads as intent before
 * the act, and can be matched to that empire's action in the same turn. A
 * note for next turn says so.
 */
export function planOccasion(n: JournalNote): string {
  if (n.ahead) return ', thinking ahead to next turn'
  if (!n.plan) return ''
  const face = n.plan.action
  return face && face !== 'wild' ? `, planning this turn’s ${ACTION_LABEL[face]}` : ', planning this turn’s action'
}

/** This turn's plan notes, newest last: all of them, or one empire's. */
export function planNotes(g: GameData, author: PlayerId, empireId?: EmpireId): JournalNote[] {
  return g.journal.filter((n) => n.plan && n.author === author && n.turn === g.turn && (empireId === undefined || n.empireId === empireId))
}

/** The note an empire's plan reads as now: the latest one written for it this turn (a lock-in again after an Undo writes a new one). */
export function currentPlan(g: GameData, author: PlayerId, empireId: EmpireId): JournalNote | null {
  const notes = planNotes(g, author, empireId)
  return notes[notes.length - 1] ?? null
}

/** The note for next turn written for an empire in `turn`, or null. */
export function aheadNote(g: GameData, author: PlayerId, empireId: EmpireId, turn: number): JournalNote | null {
  return g.journal.find((n) => n.ahead && n.author === author && n.empireId === empireId && n.turn === turn) ?? null
}
