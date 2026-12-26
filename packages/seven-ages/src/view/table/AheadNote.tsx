// Notes for next turn (../../notePlan.ts, JournalNote.ahead; Lior, 25 Dec
// 2026): while one of your empires takes its action, a small button under the
// Orders (on a phone, the pencil always at the panel's top right, which opens
// EmpireNotes for any of your empires at any time) opens a box for what it should do next turn. The note is shown beside that
// empire's marker at the next action selection (AheadReminder).
//
// Like the turn note (./TurnNote.tsx) it adds no step: what is written goes
// with your next move, before it (MapTable's `send`), or at once with "Save
// now". The box always holds the note as it reads now, so it can be changed
// later in the same action; emptied, the note is taken back.
//
// What isn't sent yet is a draft in this browser (localStorage, one per game,
// seat and empire). A draft remembers the saved note it was written over, so
// one overtaken by a change made on another device is dropped; one that
// couldn't be sent stays in the box and goes with the next move. If the
// empire's action ended on someone else's move, the draft is still shown at
// the next action selection on this device.

import { useState } from 'react'
import { aheadNote, currentPlan } from '../../notePlan.ts'
import type { EmpireId, GameAction, PlayerId } from '../../types.ts'
import type { GameState } from '../../rules.ts'
import { unitColour } from '../Board.tsx'
import type { Table } from './context.ts'
import { swatch } from '../counterStripes.tsx'

const MAX = 20000

/** `base`: the saved note when writing began; `sent`: what was last sent of it. */
interface Draft {
  turn: number
  text: string
  base: string
  sent?: string
}

type Drafts = Record<EmpireId, Draft>

const draftsKey = (gameId: string, me: PlayerId) => `seven-ages:ahead-notes:${gameId}:${me}`

function readDrafts(key: string | null): Drafts {
  if (!key) return {}
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(key) ?? '{}')
    return saved && typeof saved === 'object' ? (saved as Drafts) : {}
  } catch {
    return {}
  }
}

export interface AheadNotes {
  /** The note written this turn for one of your empires, as its box reads: the draft, else the saved one. */
  text: (empire: EmpireId) => string
  setText: (empire: EmpireId, text: string) => void
  /** Whether the box holds something not saved yet. */
  unsaved: (empire: EmpireId) => boolean
  /** The note written for this empire last turn, for this turn's action selection; '' when there is none. */
  fromLastTurn: (empire: EmpireId) => string
  /** The notes still to send (one empire's, or all), marked as sent. */
  take: (empire?: EmpireId) => GameAction[]
}

export function useAheadNotes(state: GameState, me: PlayerId | null): AheadNotes {
  const g = state.game
  const key = me ? draftsKey(state.gameId, me) : null
  const [held, setHeld] = useState<{ key: string | null; drafts: Drafts }>(() => ({ key, drafts: readDrafts(key) }))
  // A new seat (hotseat hand-off) or game: that one's own drafts.
  const drafts = held.key === key ? held.drafts : readDrafts(key)
  const saved = (e: EmpireId, turn: number) => (me ? (aheadNote(g, me, e, turn)?.text ?? '') : '')
  /** The draft for this empire and turn, unless the saved note has changed under it. */
  const draftOf = (e: EmpireId, turn: number): Draft | null => {
    const d = drafts[e]
    if (!d || d.turn !== turn) return null
    const now = saved(e, turn)
    return d.base === now || d.sent === now ? d : null
  }
  const body = (d: Draft) => d.text.trim().slice(0, MAX)
  const read = (e: EmpireId, turn: number) => draftOf(e, turn)?.text ?? saved(e, turn)
  const unsaved = (e: EmpireId) => {
    const d = draftOf(e, g.turn)
    return d !== null && body(d) !== saved(e, g.turn)
  }
  const keep = (next: Drafts) => {
    setHeld({ key, drafts: next })
    if (!key) return
    try {
      localStorage.setItem(key, JSON.stringify(next))
    } catch {
      // A full or blocked storage only loses the draft on reload.
    }
  }
  return {
    text: (e) => read(e, g.turn),
    setText: (e, text) => {
      const d = draftOf(e, g.turn)
      keep({ ...drafts, [e]: { turn: g.turn, text, base: d?.base ?? saved(e, g.turn), ...(d?.sent !== undefined ? { sent: d.sent } : {}) } })
    },
    unsaved,
    fromLastTurn: (e) => read(e, g.turn - 1).trim(),
    take: (only) => {
      if (!me || state.status !== 'active') return []
      const going = Object.keys(drafts).filter((e) => (only === undefined || e === only) && g.empires[e]?.owner === me && unsaved(e))
      if (!going.length) return []
      keep({ ...drafts, ...Object.fromEntries(going.map((e) => [e, { ...drafts[e], sent: body(drafts[e]) }])) })
      return going.map((e) => ({ type: 'NOTE', playerId: me, text: body(drafts[e]), private: Boolean(state.options.privateNotes), empireId: e, ahead: true }))
    },
  }
}

/** The empire of yours taking its action now, or null. */
export function actingOwnEmpire(t: Table): EmpireId | null {
  const s = t.g.step
  if (!t.me || !t.myTurn || s.kind === 'markers' || s.kind === 'flip') return null
  const e = 'empireId' in s && typeof s.empireId === 'string' ? s.empireId : null
  return e && t.g.empires[e]?.owner === t.me ? e : null
}

/** A small button under the Orders, opening into the box. It takes none of the keyboard's keys (../keyHints.tsx), so those of the moves stay where they are. */
export function AheadNoteInput({ t, empireId }: { t: Table; empireId: EmpireId }) {
  const [open, setOpen] = useState(false)
  const name = t.empireName(empireId)
  const text = t.aheadNotes.text(empireId)
  if (!open) {
    return (
      <button type="button" data-keys-skip className="max-w-full min-w-0 self-start truncate rounded border border-neutral-700 px-2 py-0.5 text-left text-xs text-neutral-300 hover:bg-neutral-800 pointer-coarse:py-1.5" onClick={() => setOpen(true)} aria-label={`Note for ${name} next turn`} title={text || 'Shown beside this empire when you next choose actions'}>
        ✎ {text.trim() ? <>Next turn: <span className="text-amber-100/90 italic">{text}</span></> : `Note for ${name} next turn`}
      </button>
    )
  }
  return <AheadNoteBox t={t} empireId={empireId} close={() => setOpen(false)} focus />
}

/** The box itself. `close`: after saving, or without anything to save. `focus`: ready to type at once (not under the pencil: a phone's keyboard would cover what one came to read). */
function AheadNoteBox({ t, empireId, close, focus = false }: { t: Table; empireId: EmpireId; close: () => void; focus?: boolean }) {
  const name = t.empireName(empireId)
  const text = t.aheadNotes.text(empireId)
  const unsaved = t.aheadNotes.unsaved(empireId)
  const save = () => {
    const [n] = t.aheadNotes.take(empireId)
    if (n) t.onAction(n)
    close()
  }
  return (
    <section data-keys-skip className="w-full shrink-0 rounded border border-neutral-800 bg-neutral-900/80 px-2 py-1.5" aria-label={`Note for ${name} next turn`}>
      <textarea
        autoFocus={focus}
        aria-label={`Your note for ${name} next turn`}
        className="h-16 w-full resize-none rounded border border-neutral-700 bg-neutral-950 px-2 py-1 text-xs text-neutral-100 placeholder:text-neutral-500 focus:border-amber-600 focus:outline-none"
        placeholder={`What ${name} should do next turn`}
        value={text}
        maxLength={MAX}
        onChange={(e) => t.aheadNotes.setText(empireId, e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
            e.preventDefault()
            if (!t.submitting) save()
          }
        }}
      />
      <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-neutral-400">
        <button type="button" className="rounded border border-neutral-600 px-2 py-0.5 text-neutral-200 hover:bg-neutral-800 disabled:opacity-40" disabled={t.submitting} onClick={save} title="Save it now (Ctrl+Enter)">
          {unsaved ? 'Save now' : 'Close'}
        </button>
        <span className="text-neutral-500">
          {unsaved ? 'Or it goes with your next move. ' : ''}
          {t.turnNote.privateAllowed ? 'You’ll see it when you next choose actions.' : 'Public: everyone can read it.'}
        </span>
      </div>
    </section>
  )
}

/** Whether the acting empire of yours has a note to read: its plan this turn, or one for its next. The phone's pencil is lit then. */
export function hasEmpireNote(t: Table): boolean {
  const e = actingOwnEmpire(t)
  return Boolean(e && t.me && (currentPlan(t.g, t.me, e) || t.aheadNotes.text(e).trim()))
}

/**
 * Your empires' notes, laid over the phone's panel by the pencil at its top right (Lior, 25 Dec 2026: "always there"; ./MapTable.tsx MobileTable).
 * It opens on the acting empire (while choosing actions, on the highlighted one), and any other of yours is a tap away: its plan for this turn,
 * and the box for its next.
 */
export function EmpireNotes({ t, close }: { t: Table; close: () => void }) {
  const mine = Object.values(t.g.empires).filter((e) => e.owner === t.me)
  const [picked, setPicked] = useState<EmpireId | null>(null)
  const start = actingOwnEmpire(t) ?? t.markerFocus
  const shown = mine.find((e) => e.id === picked) ?? mine.find((e) => e.id === start) ?? mine[0]
  if (!shown || !t.me) return <p className="pr-9 text-neutral-400">You have no empire to write a note for.</p>
  const plan = currentPlan(t.g, t.me, shown.id)
  const before = t.g.step.kind === 'markers' ? t.aheadNotes.fromLastTurn(shown.id) : ''
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-1 pr-9" role="group" aria-label="Empire notes">
        {mine.map((e) => (
          <button key={e.id} type="button" aria-pressed={e.id === shown.id} onClick={() => setPicked(e.id)} className={`flex items-center gap-1.5 rounded border px-2 py-1.5 ${e.id === shown.id ? 'border-amber-400 bg-amber-950/60 text-amber-100' : 'border-neutral-700 text-neutral-300'}`}>
            <span className="h-2.5 w-2.5 rounded-sm" style={{ background: swatch(unitColour(e.counterSet)) }} />
            {e.name}
          </button>
        ))}
      </div>
      {plan && (
        <p className="border-l-2 border-amber-700 pl-2 whitespace-pre-wrap text-amber-100/90 select-text">
          <span className="font-semibold text-amber-300">This turn:</span> {plan.text}
        </p>
      )}
      {before && <AheadReminder t={t} empireId={shown.id} />}
      <AheadNoteBox key={shown.id} t={t} empireId={shown.id} close={close} />
    </div>
  )
}

/** What you noted for this empire during its last action, beside its marker at the action selection; nothing when there is none. */
export function AheadReminder({ t, empireId }: { t: Table; empireId: EmpireId }) {
  const text = t.aheadNotes.fromLastTurn(empireId)
  if (!text) return null
  return (
    <p className="border-l-2 border-amber-700 pl-2 text-xs whitespace-pre-wrap text-amber-100/90 select-text" aria-label={`Your note from last turn for ${t.empireName(empireId)}`}>
      <span className="font-semibold text-amber-300">✎ From last turn:</span> {text}
    </p>
  )
}
