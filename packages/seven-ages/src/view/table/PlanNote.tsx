// Plan notes on the table (../../notePlan.ts): a note box under each of your
// empires while you place the action markers — what you mean that empire to do
// with its action this turn — and the note shown back to you when that
// empire's marker comes up: beside the marker when you may flip it, and above
// the Orders while the empire takes its action.
//
// Lock in sends each changed note as a NOTE with `plan` (private when the game
// allows private notes, and then naming the marker's face for the chronicle),
// ahead of the markers (Table.act's `before`). After an Undo of the markers the
// boxes start from the notes already written, and only a changed one is sent
// again.

import { useState } from 'react'
import { currentPlan } from '../../notePlan.ts'
import type { EmpireId, GameAction, MarkerFace } from '../../types.ts'
import type { Table } from './context.ts'

const MAX = 20000

/** The note box under one empire's marker. */
export function PlanNoteInput({ empireName, value, onChange, privateNote }: { empireName: string; value: string; onChange: (text: string) => void; privateNote: boolean }) {
  const [focused, setFocused] = useState(false)
  const open = focused || value.length > 0
  return (
    <div>
      <textarea
        aria-label={`Your note for ${empireName}`}
        className={`w-full resize-none rounded border border-neutral-700 bg-neutral-950 px-2 py-1 text-xs text-neutral-100 placeholder:text-neutral-500 focus:border-amber-600 focus:outline-none ${open ? 'h-16' : 'h-7'}`}
        placeholder={`✎ Why this action for ${empireName}? (optional, shown again when it comes up)`}
        value={value}
        maxLength={MAX}
        onChange={(e) => onChange(e.target.value)}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
      />
      {open && !privateNote && <p className="text-[11px] text-neutral-500">Private notes are off in this game: everyone can read it.</p>}
    </div>
  )
}

/** The notes to send with the markers: each one written and changed since the last lock-in, in empire order. */
export function planNoteActions(t: Table, notes: Record<string, string>, faces: Record<string, MarkerFace | null>, empires: EmpireId[]): GameAction[] {
  const me = t.me
  if (!me) return []
  const isPrivate = t.turnNote.privateAllowed
  return empires.flatMap((e) => {
    const text = (notes[e] ?? '').trim().slice(0, MAX)
    if (!text || currentPlan(t.g, me, e)?.text === text) return []
    return [{ type: 'NOTE', playerId: me, text, private: isPrivate, empireId: e, plan: { action: isPrivate ? (faces[e] ?? null) : null } } as GameAction]
  })
}

/** Your plan note for an empire this turn, as a reminder; nothing when there is none. */
export function PlanReminder({ t, empireId, compact = false }: { t: Table; empireId: EmpireId; compact?: boolean }) {
  const note = t.me ? currentPlan(t.g, t.me, empireId) : null
  if (!note) return null
  if (compact) {
    return (
      <p className="mt-1 border-l-2 border-amber-700 pl-2 text-xs whitespace-pre-wrap text-amber-100/90 italic" aria-label={`Your note for ${t.empireName(empireId)}`}>
        ✎ {note.text}
      </p>
    )
  }
  return (
    <section className="shrink-0 rounded border border-amber-800/70 bg-amber-950/40 px-2 py-1.5" aria-label={`Your note for ${t.empireName(empireId)}`}>
      <div className="text-[11px] font-semibold tracking-wide text-amber-300 uppercase">✎ Your plan for {t.empireName(empireId)}</div>
      <p className="mt-0.5 text-xs whitespace-pre-wrap text-amber-50">{note.text}</p>
    </section>
  )
}

/** The empire whose action you are taking now, when it is yours and you wrote it a plan note. */
export function actingPlanEmpire(t: Table): EmpireId | null {
  const s = t.g.step
  if (!t.me || !t.myTurn || s.kind === 'markers' || s.kind === 'flip') return null
  const e = 'empireId' in s && typeof s.empireId === 'string' ? s.empireId : null
  return e && t.g.empires[e]?.owner === t.me && currentPlan(t.g, t.me, e) ? e : null
}
