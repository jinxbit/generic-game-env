// The turn note: a small box pinned under the Orders, right by the button
// that sends your move, asking what you are thinking — your strategy, doubts,
// mistakes. It stores nothing new: it is the journal's NOTE action (private
// when the game allows it, so the others see it only when the game ends), the
// same notes the Chronicle panel writes and the annals/chapters read.
//
// It never adds a step. Left empty it is one quiet line and nothing happens.
// Written in, the note goes with your next move: whatever button you press
// sends the NOTE first and then the move (useTurnNote's `send`), so it lands
// in the journal under the turn it was written in, and an Undo of the move
// leaves the note. "Save" (or Ctrl+Enter) sends it on its own, for a
// thought while you wait. A flow can hand `send` notes of its own to go
// before the move too (the per-empire plan notes of the markers flow,
// ./MarkersFlow): they are sent in order, each after the last has gone
// through, and the move last. The draft lives in this browser (localStorage, per
// game and seat) until it is sent, so a reload or a hotseat hand-off keeps it,
// and a note that couldn't be sent comes back to the box (../keepUnsent.ts).

import { useEffect, useRef, useState } from 'react'
import type { GameAction, PlayerId } from '../../types.ts'
import type { GameState } from '../../rules.ts'
import { noteStored, useKeepUnsent } from '../keepUnsent.ts'

const MAX = 20000

/** Actions a note never rides on: the narrative ones (notes, the chronicle). */
export function isNarrative(a: GameAction): boolean {
  return a.type === 'NOTE' || a.type === 'STANCE' || a.type === 'NOTEBOOK' || a.type.startsWith('CHRONICLE')
}

const draftKey = (gameId: string, me: PlayerId) => `seven-ages:turn-note:${gameId}:${me}`
const PRIVATE_KEY = 'seven-ages:turn-note:private'

function readDraft(key: string | null): string {
  if (!key) return ''
  try {
    return localStorage.getItem(key) ?? ''
  } catch {
    return ''
  }
}

export interface TurnNote {
  text: string
  setText: (text: string) => void
  /** Private (hidden from the others until the game ends); only offered when the game allows private notes. */
  isPrivate: boolean
  setPrivate: (on: boolean) => void
  privateAllowed: boolean
  /** Send the note now, on its own. */
  save: () => void
  /** Submit an action, sending the note first when there is one, then `before` (more notes) in order, then the action. */
  send: (a: GameAction, before?: GameAction[]) => void
}

type OnAction = (a: GameAction) => void

export function useTurnNote(state: GameState, me: PlayerId | null, onAction: OnAction): TurnNote {
  const key = me ? draftKey(state.gameId, me) : null
  const [draft, setDraft] = useState<{ key: string | null; text: string }>(() => ({ key, text: readDraft(key) }))
  // A new seat (hotseat hand-off) or game: that one's own draft.
  const text = draft.key === key ? draft.text : readDraft(key)
  const privateAllowed = Boolean(state.options.privateNotes)
  const [privatePref, setPrivatePref] = useState(() => {
    try {
      return localStorage.getItem(PRIVATE_KEY) !== '0'
    } catch {
      return true
    }
  })
  const isPrivate = privateAllowed && privatePref
  // The latest onAction, for the move sent after the note has gone through.
  const latest = useRef(onAction)
  useEffect(() => {
    latest.current = onAction
  })

  const setText = (next: string) => {
    setDraft({ key, text: next })
    if (!key) return
    try {
      if (next) localStorage.setItem(key, next)
      else localStorage.removeItem(key)
    } catch {
      // A full or blocked storage only loses the draft on reload.
    }
  }
  const keep = useKeepUnsent(state)
  /** The note is on its way (`sent`: the platform's answer to come): back into the box if it didn't arrive, unless something new was written there. */
  const keepNote = (n: GameAction, sent: unknown) => {
    if (n.type !== 'NOTE' || !me) return
    keep(sent, noteStored(state, me, n.text), () => {
      if (readDraft(key)) return
      setDraft((d) => (d.key === key && d.text ? d : { key, text: n.text }))
      try {
        if (key) localStorage.setItem(key, n.text)
      } catch {
        // As in setText.
      }
    })
  }
  const note = (): GameAction | null => {
    const body = text.trim().slice(0, MAX)
    if (!me || !body || state.status !== 'active') return null
    return { type: 'NOTE', playerId: me, text: body, private: isPrivate, empireId: null }
  }
  return {
    text,
    setText,
    isPrivate,
    setPrivate: (on) => {
      setPrivatePref(on)
      try {
        localStorage.setItem(PRIVATE_KEY, on ? '1' : '0')
      } catch {
        // Only the preference is lost.
      }
    },
    privateAllowed,
    save: () => {
      const n = note()
      if (!n) return
      setText('')
      keepNote(n, onAction(n))
    },
    send: (a, before = []) => {
      const n = isNarrative(a) || a.playerId !== me ? null : note()
      if (n) setText('')
      const queue = [...(n ? [n] : []), ...before]
      // The platform's onAction returns a promise that settles once the write is done (@game-platform/sdk's ui.ts); a host that returns nothing gets the next one straight away.
      const next = (i: number, fn: OnAction) => {
        if (i >= queue.length) return void fn(a)
        const sent = fn(queue[i]) as unknown
        if (queue[i] === n) keepNote(n, sent)
        if (sent instanceof Promise) void sent.then(() => next(i + 1, latest.current))
        else next(i + 1, fn)
      }
      next(0, onAction)
    },
  }
}

/** The box itself, for the bottom of the Orders panel. */
/** `expanded`: always open and tall (the phone's Thoughts tab). */
export function TurnNoteBox({ note, submitting, myTurn, expanded = false }: { note: TurnNote; submitting: boolean; myTurn: boolean; expanded?: boolean }) {
  const [focused, setFocused] = useState(false)
  const open = expanded || focused || note.text.length > 0
  return (
    <section className="shrink-0 rounded border border-neutral-800 bg-neutral-900/80 px-2 py-1.5" aria-label="Your note this turn">
      <textarea
        className={`w-full resize-none rounded border border-neutral-700 bg-neutral-950 px-2 py-1 text-xs text-neutral-100 placeholder:text-neutral-500 focus:border-amber-600 focus:outline-none ${expanded ? 'h-40' : open ? 'h-20' : 'h-7'}`}
        placeholder="✎ Your thoughts this turn: plans, doubts, mistakes… (optional)"
        value={note.text}
        maxLength={MAX}
        onChange={(e) => note.setText(e.target.value)}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
            e.preventDefault()
            note.save()
          }
        }}
      />
      {open && (
        <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-neutral-400">
          {note.privateAllowed ? (
            <label className="flex items-center gap-1" title="Private notes are shown to the others only when the game ends; they still feed the chronicle.">
              <input type="checkbox" checked={note.isPrivate} onChange={(e) => note.setPrivate(e.target.checked)} /> private until the game ends
            </label>
          ) : (
            <span>Everyone can read it.</span>
          )}
          <span className="text-neutral-500">{myTurn ? 'Goes into the journal with your next move.' : 'Kept here until your next move.'}</span>
          <button type="button" className="ml-auto rounded border border-neutral-600 px-2 py-0.5 text-neutral-200 hover:bg-neutral-800 disabled:opacity-40" disabled={submitting || !note.text.trim()} onMouseDown={(e) => e.preventDefault()} onClick={note.save} title="Save it now (Ctrl+Enter)">
            Save now
          </button>
        </div>
      )}
    </section>
  )
}
