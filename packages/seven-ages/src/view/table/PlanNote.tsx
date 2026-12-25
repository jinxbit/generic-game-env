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

import { createContext, useContext, useState, type ReactNode } from 'react'
import { currentPlan } from '../../notePlan.ts'
import type { EmpireId, GameAction, JournalNote, MarkerFace } from '../../types.ts'
import { actingOwnEmpire } from './AheadNote.tsx'
import { PhoneOrders } from './PlanDock.tsx'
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
        className={`w-full resize-none rounded border border-neutral-700 bg-neutral-950 px-2 py-1 text-xs text-neutral-100 placeholder:text-neutral-500 focus:border-amber-600 focus:outline-none ${open ? 'h-16' : 'h-6'}`}
        placeholder="Note (optional)"
        value={value}
        maxLength={MAX}
        onChange={(e) => onChange(e.target.value)}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
      />
      {open && !privateNote && <p className="text-[11px] text-neutral-500">Public: everyone can read it.</p>}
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

const CLOSED_KEY = 'seven-ages:closedPlanNotes'
/** Closed notes remembered: more than one turn's worth in several games. */
const CLOSED_MAX = 60

/** The notes closed at this device, until reopened or rewritten; kept in the browser, so a reload doesn't open them again. */
const closedNotes = new Set<string>(readClosed())

function readClosed(): string[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(CLOSED_KEY) ?? '[]')
    return Array.isArray(saved) ? saved.filter((x) => typeof x === 'string') : []
  } catch {
    return []
  }
}

function setClosed(key: string, closed: boolean) {
  closedNotes.delete(key)
  if (closed) closedNotes.add(key)
  try {
    localStorage.setItem(CLOSED_KEY, JSON.stringify([...closedNotes].slice(-CLOSED_MAX)))
  } catch {
    // Storage off or full: closed until the page reloads.
  }
}

/** Names a note without its text: a rewritten one (which may reuse the seq after an Undo) reads as another. */
function noteKey(gameId: string, note: JournalNote): string {
  let hash = 0
  for (let i = 0; i < note.text.length; i++) hash = (hash * 31 + note.text.charCodeAt(i)) | 0
  return `${gameId}|${note.empireId}|${note.turn}|${note.seq}|${hash}`
}

/** Your plan note for an empire this turn, beside its marker; nothing when there is none. */
export function PlanReminder({ t, empireId }: { t: Table; empireId: EmpireId }) {
  const note = t.me ? currentPlan(t.g, t.me, empireId) : null
  if (!note) return null
  return (
    <p className="mt-1 border-l-2 border-amber-700 pl-2 text-xs whitespace-pre-wrap text-amber-100/90 italic" aria-label={`Your note for ${t.empireName(empireId)}`}>
      ✎ {note.text}
    </p>
  )
}

/** Opens the closed note again; null while there is none to open. */
const ReopenNote = createContext<(() => void) | null>(null)

/**
 * The Orders with your plan note for the acting empire above them. ✕ closes the note; it then takes no row of its own
 * (Lior, 25 Dec 2026): the step's heading carries a small ✎ that opens it again (PlanHeading). On a phone the panel's
 * own pencil does that (./AheadNote.tsx EmpireNotes), and the note leaves it its corner.
 */
export function WithPlanNote({ t, empireId, children }: { t: Table; empireId: EmpireId; children: ReactNode }) {
  const note = t.me ? currentPlan(t.g, t.me, empireId) : null
  const [, redraw] = useState(0)
  const phone = useContext(PhoneOrders)
  const key = note ? noteKey(t.state.gameId, note) : ''
  const fold = (on: boolean) => {
    setClosed(key, on)
    redraw((n) => n + 1)
  }
  const folded = closedNotes.has(key)
  return (
    <div className="flex h-full min-h-0 flex-col gap-2">
      {note && !folded && (
        <section className={`shrink-0 rounded border border-amber-800/70 bg-amber-950/40 px-2 py-1.5 ${phone ? 'mr-9' : ''}`} aria-label={`Your note for ${t.empireName(empireId)}`}>
          <div className="flex items-start gap-2">
            <div className="min-w-0 flex-1 text-[11px] font-semibold tracking-wide text-amber-300 uppercase">✎ Your plan for {t.empireName(empireId)}</div>
            <button type="button" className="-my-1.5 -mr-2 px-2.5 py-1.5 text-sm leading-none text-amber-300/80" onClick={() => fold(true)} aria-label="Close your note">
              ✕
            </button>
          </div>
          <p className="mt-0.5 text-xs whitespace-pre-wrap text-amber-50">{note.text}</p>
        </section>
      )}
      <div className="min-h-0 flex-1">
        <ReopenNote.Provider value={note && folded ? () => fold(false) : null}>{children}</ReopenNote.Provider>
      </div>
    </div>
  )
}

/** A step's heading line, with the ✎ of a closed plan note at its end. The button's touch area reaches past the line without making it taller. */
export function PlanHeading({ children }: { children: ReactNode }) {
  const reopen = useContext(ReopenNote)
  const phone = useContext(PhoneOrders)
  if (!reopen || phone) return children
  return (
    <div className="flex items-start gap-1">
      <div className="min-w-0 flex-1">{children}</div>
      <button type="button" className="-my-1.5 shrink-0 px-3 py-1.5 text-base leading-snug text-amber-300" onClick={reopen} aria-label="Open your plan note" title="Your plan">
        ✎
      </button>
    </div>
  )
}

/** The empire whose action you are taking now, when it is yours and you wrote it a plan note. */
export function actingPlanEmpire(t: Table): EmpireId | null {
  const e = actingOwnEmpire(t)
  return e && t.me && currentPlan(t.g, t.me, e) ? e : null
}
