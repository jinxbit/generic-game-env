// The stance box: before an empire finishes its action, the Orders show every
// other player's empire with the acting empire's stance toward it (Lior,
// 11 Dec 2026). The first is highlighted; a number key sets its stance and
// the highlight moves to the next, Tab skips one unchanged (Shift+Tab, the
// arrows go back and forth), Enter opens a line for the belief behind it.
// The number keys work from anywhere on the table while the box is shown,
// unless you are typing.
//
// Story only (../../stances.ts): it never adds a step. Changes wait here and
// go with the empire's next move, as one STANCE action ahead of it (the same
// way the turn note does, ./TurnNote.tsx); "Save stances" sends them on their own.
// They are private when the game allows private notes.

import { useEffect, useRef, useState } from 'react'
import type { EmpireId, GameAction, PlayerId, Stance } from '../../types.ts'
import type { GameState } from '../../rules.ts'
import { MAX_BELIEF, STANCES, STANCE_LABEL, stancesOf, stanceTargets } from '../../stances.ts'
import { unitColour } from '../Board.tsx'

type Draft = { stance: Stance; belief: string }
type OnAction = (a: GameAction) => unknown

const isNarrative = (a: GameAction) => a.type === 'NOTE' || a.type === 'STANCE' || a.type === 'NOTEBOOK' || a.type.startsWith('CHRONICLE')

/** The acting empire, when it is the viewer's and they may act now. */
export function stanceHolder(state: GameState, me: PlayerId | null): EmpireId | null {
  const g = state.game
  if (!me || state.status !== 'active' || !state.pendingPlayerIds.includes(me)) return null
  const s = g.step
  const acting = s.kind !== 'gameOver' && 'empireId' in s && typeof s.empireId === 'string' ? s.empireId : null
  return acting && g.empires[acting]?.owner === me ? acting : null
}

export interface Stances {
  /** The empire whose stances are shown, or null (the box is hidden). */
  holder: EmpireId | null
  targets: EmpireId[]
  /** The stance toward a target as the box shows it: the draft, else the stored one. */
  get: (target: EmpireId) => Draft & { changed: boolean }
  set: (target: EmpireId, change: Partial<Draft>) => void
  changes: number
  privateAllowed: boolean
  save: () => void
  /** Submit an action, sending the acting empire's changed stances first. */
  send: (a: GameAction) => unknown
}

export function useStances(state: GameState, me: PlayerId | null, onAction: OnAction): Stances {
  const g = state.game
  const holder = stanceHolder(state, me)
  const [drafts, setDrafts] = useState<Record<EmpireId, Record<EmpireId, Draft>>>({})
  const latest = useRef(onAction)
  useEffect(() => {
    latest.current = onAction
  })
  const stored = holder ? stancesOf(g, holder) : new Map()
  const targets = holder ? stanceTargets(g, holder) : []
  const storedOf = (t: EmpireId): Draft => ({ stance: stored.get(t)?.stance ?? 'none', belief: stored.get(t)?.belief ?? '' })
  const mine = (holder && drafts[holder]) || {}
  const changedList = targets.filter((t) => mine[t] && (mine[t].stance !== storedOf(t).stance || mine[t].belief.trim() !== storedOf(t).belief))
  const privateAllowed = Boolean(state.options.privateNotes)
  const action = (): GameAction | null =>
    me && holder && changedList.length
      ? { type: 'STANCE', playerId: me, empireId: holder, private: privateAllowed, set: changedList.map((t) => ({ target: t, stance: mine[t].stance, ...(mine[t].belief.trim() ? { belief: mine[t].belief.trim().slice(0, MAX_BELIEF) } : {}) })) }
      : null
  const clear = () => holder && setDrafts((d) => ({ ...d, [holder]: {} }))
  return {
    holder,
    targets,
    get: (t) => {
      const d = mine[t] ?? storedOf(t)
      const s = storedOf(t)
      return { ...d, changed: d.stance !== s.stance || d.belief.trim() !== s.belief }
    },
    set: (t, change) => {
      if (!holder) return
      setDrafts((d) => {
        const forHolder = d[holder] ?? {}
        return { ...d, [holder]: { ...forHolder, [t]: { ...(forHolder[t] ?? storedOf(t)), ...change } } }
      })
    },
    changes: changedList.length,
    privateAllowed,
    save: () => {
      const s = action()
      if (!s) return
      clear()
      onAction(s)
    },
    send: (a) => {
      const s = isNarrative(a) || a.playerId !== me ? null : action()
      if (!s) return onAction(a)
      clear()
      // As the turn note does: the move once the stances are written (a host that returns no promise gets it straight away).
      const sent = onAction(s)
      if (sent instanceof Promise) return sent.then(() => latest.current(a))
      return onAction(a)
    },
  }
}

const SHORT: Record<Stance, string> = {
  none: 'None',
  threat: 'Threat',
  existential: 'Existential',
  shared: 'Shared',
  'shared-threat': 'Shared + threat',
  'shared-existential': 'Shared + existential',
}

const TONE: Record<Stance, string> = {
  none: 'text-neutral-500',
  threat: 'text-amber-300',
  existential: 'text-rose-300',
  shared: 'text-emerald-300',
  'shared-threat': 'text-lime-300',
  'shared-existential': 'text-orange-300',
}

function typing(el: Element | null): boolean {
  const x = el as HTMLElement | null
  return Boolean(x && (x.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(x.tagName)))
}

/** The box, under the Orders while one of the viewer's empires acts. */
export function StanceBox({ stances, empireName, counterSet, submitting }: { stances: Stances; empireName: (id: EmpireId) => string; counterSet: (id: EmpireId) => string; submitting: boolean }) {
  const { holder, targets } = stances
  const [at, setAt] = useState(0)
  const [editing, setEditing] = useState<EmpireId | null>(null)
  const [open, setOpen] = useState(true)
  const list = useRef<HTMLUListElement>(null)
  // A new empire acting starts at its first row.
  useEffect(() => {
    setAt(0)
    setEditing(null)
  }, [holder])
  const row = Math.min(at, Math.max(0, targets.length - 1))
  const current = targets[row]

  const choose = (stance: Stance) => {
    if (!current) return
    stances.set(current, { stance })
    setAt(row + 1 < targets.length ? row + 1 : row)
  }
  const digit = (key: string) => {
    const n = key.length === 1 ? '012345'.indexOf(key) : -1
    return n >= 0 ? STANCES[n] : null
  }

  // Number keys from anywhere on the table (not while typing), and the box takes the focus for Tab.
  const ref = useRef({ choose, digit, open })
  ref.current = { choose, digit, open }
  useEffect(() => {
    if (!holder) return
    const down = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.altKey || e.metaKey || e.repeat || !ref.current.open) return
      if (typing(e.target as Element) || (e.target instanceof Node && list.current?.contains(e.target))) return
      const s = ref.current.digit(e.key)
      if (!s) return
      e.preventDefault()
      ref.current.choose(s)
      list.current?.focus()
    }
    window.addEventListener('keydown', down)
    return () => window.removeEventListener('keydown', down)
  }, [holder])

  if (!holder || !targets.length) return null
  const onKey = (e: React.KeyboardEvent) => {
    if (e.ctrlKey || e.altKey || e.metaKey) return
    const s = digit(e.key)
    if (s) {
      e.preventDefault()
      e.stopPropagation()
      choose(s)
      return
    }
    const forward = (e.key === 'Tab' && !e.shiftKey) || e.key === 'ArrowDown'
    const back = (e.key === 'Tab' && e.shiftKey) || e.key === 'ArrowUp'
    // Tab past the last row (or before the first) leaves the box as usual.
    if (forward && row + 1 < targets.length) {
      e.preventDefault()
      setAt(row + 1)
    } else if (back && row > 0) {
      e.preventDefault()
      setAt(row - 1)
    } else if (e.key === 'Enter' && current) {
      e.preventDefault()
      setEditing(current)
    }
  }

  return (
    <section className="shrink-0 rounded border border-neutral-800 bg-neutral-900/80 px-2 py-1.5 text-xs" aria-label={`Stances of the ${empireName(holder)}`}>
      <div className="flex items-center gap-2">
        <button type="button" className="font-semibold text-neutral-200" onClick={() => setOpen(!open)} aria-expanded={open}>
          {open ? '▾' : '▸'} Stances of the {empireName(holder)}
        </button>
        {stances.changes > 0 && <span className="text-amber-300">{stances.changes} changed, go with your next move</span>}
        <button type="button" className="ml-auto rounded border border-neutral-600 px-2 py-0.5 text-neutral-200 hover:bg-neutral-800 disabled:opacity-40" disabled={submitting || !stances.changes} onClick={stances.save} title="Save the stances now, without a move">
          Save stances
        </button>
      </div>
      {open && (
        <>
          <p className="mt-1 text-[11px] text-neutral-500">
            {STANCES.map((s, i) => `${i} ${SHORT[s]}`).join(' · ')} · Tab skip · Enter belief{stances.privateAllowed ? ' · private until the game ends' : ''}
          </p>
          <ul ref={list} role="listbox" tabIndex={0} aria-activedescendant={current ? `stance-${current}` : undefined} className="mt-1 flex flex-col gap-0.5 rounded outline-none focus:ring-1 focus:ring-amber-600" onKeyDown={onKey}>
            {targets.map((t, i) => {
              const s = stances.get(t)
              const on = i === row
              return (
                <li key={t} id={`stance-${t}`} role="option" aria-selected={on} className={`rounded px-1.5 py-0.5 ${on ? 'bg-amber-900/40 ring-1 ring-amber-600' : ''}`} onClick={() => setAt(i)}>
                  <div className="flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 shrink-0 rounded-sm ring-1 ring-black/40" style={{ background: unitColour(counterSet(t)) }} />
                    <span className="min-w-0 flex-1 truncate text-neutral-200">{empireName(t)}</span>
                    <span className="flex gap-0.5">
                      {STANCES.map((x, n) => (
                        <button key={x} type="button" tabIndex={-1} title={`${n}: ${STANCE_LABEL[x]}`} className={`rounded px-1 ${s.stance === x ? `bg-neutral-700 ${TONE[x]}` : 'text-neutral-600 hover:text-neutral-300'}`} onClick={(e) => { e.stopPropagation(); setAt(i); stances.set(t, { stance: x }) }}>
                          {n}
                        </button>
                      ))}
                    </span>
                    <span className={`w-28 shrink-0 truncate text-right ${TONE[s.stance]}`}>{SHORT[s.stance]}{s.changed ? ' •' : ''}</span>
                    <button type="button" tabIndex={-1} title="The belief behind it (Enter)" className={`px-0.5 ${s.belief ? 'text-amber-300' : 'text-neutral-600 hover:text-neutral-300'}`} onClick={(e) => { e.stopPropagation(); setAt(i); setEditing(editing === t ? null : t) }}>
                      ✎
                    </button>
                  </div>
                  {editing === t ? (
                    <input
                      autoFocus
                      className="mt-0.5 w-full rounded border border-neutral-700 bg-neutral-950 px-1.5 py-0.5 text-neutral-100 placeholder:text-neutral-500 focus:border-amber-600 focus:outline-none"
                      placeholder={`Why? What the ${empireName(holder)} believe about the ${empireName(t)}… (Enter: next)`}
                      value={s.belief}
                      maxLength={MAX_BELIEF}
                      onChange={(e) => stances.set(t, { belief: e.target.value })}
                      onKeyDown={(e) => {
                        e.stopPropagation()
                        if (e.key === 'Enter' || e.key === 'Escape') {
                          e.preventDefault()
                          setEditing(null)
                          if (e.key === 'Enter' && i + 1 < targets.length) setAt(i + 1)
                          list.current?.focus()
                        }
                      }}
                    />
                  ) : (
                    s.belief && <p className="truncate pl-4 text-[11px] text-neutral-400 italic">“{s.belief}”</p>
                  )}
                </li>
              )
            })}
          </ul>
        </>
      )}
    </section>
  )
}
