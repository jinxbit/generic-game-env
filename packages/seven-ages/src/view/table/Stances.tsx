// The stance window: how an empire sees the others (../../stances.ts). It
// is not asked every action (Lior, 11 Dec 2026). When an empire's last move of
// its action is pressed (the move that ends it), the move is held and the
// window takes the plan's place in the Orders panel — not a modal, so the map
// stays usable — only if there is something to ask:
// 1. an empire this one has never rated (a new one has appeared), or
// 2. an empire it doesn't rate a threat that it fought this period.
// Only those are listed. Otherwise the move goes at once; the "Rate empires"
// button in the plan opens the window on demand with every empire in reach.
// Only empires the holder could meet are ever asked about (../../stanceReach.ts:
// Range, or the fastest unit that can get there), the same player's own
// other empires included.
//
// Nothing needs a click or a focus: the first empire is highlighted, a number
// key (0-5) sets its stance and moves on, Tab skips one unchanged (Shift+Tab
// and the arrows go back), B (or ✎) opens a line for the belief behind it,
// and Enter sends — the changed stances as one STANCE action, then the held
// move (if any). Esc goes back to the plan, the move unsent.
//
// 0 is "No relationship", a choice like any other: an empire never rated shows
// "Not rated" with no number picked, and pressing 0 records it (so it is not
// asked again). Lior, 13 Dec 2026: "None means no relationship, not that
// nothing was chosen".
//
// The same player's other empires start as "Shared interests" when never rated
// (Lior, 23 Dec 2026): sending the window records it like a stance picked by
// hand. A stance already given is never replaced.
//
// Which move is the last: the rules dry-run it on the current state (as
// ../probe.ts does): when the game has moved past this empire's action marker
// afterwards, its action is over. A move made in a battle (a commit, a retreat)
// is never held, even when it ends the action: the battle comes first, and the
// window in its place read as Commit not working (Lior, 23 Dec 2026). If the
// dry run can't tell (a hidden-state throw),
// a move that says it ends (END_ACTION, `end: true`) counts.
//
// Story only: it never adds a rules step. Private when the game allows
// private notes.

import { createRandom } from '@game-platform/sdk'
import { useEffect, useRef, useState } from 'react'
import type { EmpireId, GameAction, PlayerId, Stance } from '../../types.ts'
import { gameDefinition, type GameState } from '../../rules.ts'
import { MAX_BELIEF, STANCES, STANCE_LABEL, stancesOf, stanceTargets } from '../../stances.ts'
import { stanceReach } from '../../stanceReach.ts'
import { unitColour } from '../Board.tsx'
import { swatch } from '../counterStripes.tsx'
import { empireBand } from '../empireButton.ts'

/** `stance` null: never rated. 'none' is a choice (no relationship), not the lack of one (Lior, 13 Dec 2026). */
type Draft = { stance: Stance | null; belief: string }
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

/** The action marker a step belongs to, if any. */
const markerOf = (step: GameState['game']['step']): string | null => ('marker' in step && typeof step.marker === 'string' ? step.marker : null)

/**
 * Whether this move ends `holder`'s action (see the header): the game moves
 * past its marker. Never a move made in a battle: it may hand the turn to the
 * defender mid-action (Lior's bug, 11 Dec 2026), or resolve the last round at
 * once when the defender has already committed, such as its lone unit
 * (committed automatically), and neither may wait on the window (23 Dec 2026).
 */
export function endsAction(state: GameState, me: PlayerId, holder: EmpireId, a: GameAction): boolean {
  if (state.game.step.kind === 'conflicts') return false
  try {
    const r = gameDefinition.applyAction(state, a, createRandom('ui-stance', state.actionHistory.length))
    if (!r.ok) return false
    const marker = markerOf(state.game.step)
    if (marker) return markerOf(r.state.game.step) !== marker
    return stanceHolder(r.state, me) !== holder && !(r.state.pendingPlayerIds.length && r.state.game.step.kind !== 'gameOver' && 'empireId' in r.state.game.step && r.state.game.step.empireId === holder)
  } catch {
    return a.type === 'END_ACTION' || ('end' in a && a.end === true)
  }
}

/** Rated a threat (alone or with shared interests). */
const isThreat = (s: Stance | undefined) => s === 'threat' || s === 'existential' || s === 'shared-threat' || s === 'shared-existential'

/**
 * What to ask `holder` at the end of its action (see the header): empire ->
 * why. Empty: nothing to ask, the move goes at once.
 */
export function stancePrompts(state: GameState, holder: EmpireId): Map<EmpireId, string> {
  const g = state.game
  const rated = new Set((g.stances ?? []).filter((x) => x.holder === holder).map((x) => x.target))
  const now = stancesOf(g, holder)
  const fought = new Set(g.chronicle.filter((e) => e.kind === 'battle' && e.turn === g.turn && (e.empires ?? []).includes(holder)).flatMap((e) => e.empires ?? []))
  const out = new Map<EmpireId, string>()
  const targets = stanceTargets(g, holder)
  for (const t of targets) if (fought.has(t) && !isThreat(now.get(t)?.stance)) out.set(t, 'fought this period')
  const unrated = targets.filter((t) => !rated.has(t) && !out.has(t))
  for (const t of unrated.length ? stanceReach(state, holder, unrated) : []) out.set(t, 'never rated')
  // In the order of the table's empires.
  return new Map(targets.filter((t) => out.has(t)).map((t) => [t, out.get(t)!]))
}

export interface Stances {
  /** A move is waiting on the window (it opened by itself), else it was opened on demand. */
  held: boolean
  /** The empire whose stances the window shows, else null (closed). */
  holder: EmpireId | null
  /** Counts up each time a move opens the window again while it is open: the move pressed once more, from where the window doesn't show (a phone's other tabs). */
  opened: number
  targets: EmpireId[]
  /** Why each listed empire is asked about, when the window opened by itself. */
  why: (target: EmpireId) => string | null
  /** The acting empire the "Rate empires" button would open the window for, else null. */
  canRate: EmpireId | null
  /** Open the window on demand: every empire in reach. */
  rate: () => void
  /** The stance toward a target as the window shows it: the draft, else the stored one, else the default for an own empire. */
  get: (target: EmpireId) => Draft & { changed: boolean }
  set: (target: EmpireId, change: Partial<Draft>) => void
  changes: number
  privateAllowed: boolean
  /** Send the changed stances, then the held move (if any). */
  submit: () => void
  /** Back to the plan: a held move is not sent (the stances set so far stay as drafts). */
  cancel: () => void
  /** Submit an action; the empire's last one is held for the stance window when there is something to ask. */
  send: (a: GameAction) => unknown
}

export function useStances(state: GameState, me: PlayerId | null, onAction: OnAction): Stances {
  const g = state.game
  const acting = stanceHolder(state, me)
  const [open, setOpen] = useState<{ action: GameAction | null; holder: EmpireId; at: GameState; targets: EmpireId[]; why: Record<EmpireId, string>; n: number } | null>(null)
  // The window belongs to the state it was opened on: once the game moves on, it closes.
  const live = open && open.at === state ? open : null
  const holder = live?.holder ?? null
  const [drafts, setDrafts] = useState<Record<EmpireId, Record<EmpireId, Draft>>>({})
  const latest = useRef(onAction)
  useEffect(() => {
    latest.current = onAction
  })
  const stored = holder ? stancesOf(g, holder) : new Map()
  const targets = live?.targets ?? []
  const storedOf = (t: EmpireId): Draft => ({ stance: stored.get(t)?.stance ?? null, belief: stored.get(t)?.belief ?? '' })
  /** What a row starts from: the stored stance, else shared interests for the holder's own player's empires. */
  const startOf = (t: EmpireId): Draft => {
    const s = storedOf(t)
    return s.stance === null && holder && g.empires[t]?.owner === g.empires[holder]?.owner ? { ...s, stance: 'shared' } : s
  }
  const mine = (holder && drafts[holder]) || {}
  const draftOf = (t: EmpireId): Draft => mine[t] ?? startOf(t)
  const changed = (t: EmpireId): boolean => {
    const d = draftOf(t)
    const s = storedOf(t)
    return d.stance !== null && (d.stance !== s.stance || d.belief.trim() !== s.belief)
  }
  // A belief alone can't be kept for an empire never rated: it needs a stance (the row says so).
  const changedList = targets.filter(changed)
  const privateAllowed = Boolean(state.options.privateNotes)
  return {
    held: Boolean(live?.action),
    holder,
    opened: live?.n ?? 0,
    targets,
    why: (t) => live?.why[t] ?? null,
    canRate: acting && !live ? acting : null,
    rate: () => {
      if (!acting) return
      const all = stanceTargets(g, acting)
      setOpen({ action: null, holder: acting, at: state, targets: stanceReach(state, acting, all), why: {}, n: 1 })
    },
    get: (t) => ({ ...draftOf(t), changed: changed(t) }),
    set: (t, change) => {
      if (!holder) return
      setDrafts((d) => {
        const forHolder = d[holder] ?? {}
        return { ...d, [holder]: { ...forHolder, [t]: { ...(forHolder[t] ?? startOf(t)), ...change } } }
      })
    },
    changes: changedList.length,
    privateAllowed,
    submit: () => {
      if (!live || !me) return
      const move = live.action
      setOpen(null)
      setDrafts((d) => ({ ...d, [live.holder]: {} }))
      if (!changedList.length) return void (move && onAction(move))
      const stance: GameAction = { type: 'STANCE', playerId: me, empireId: live.holder, private: privateAllowed, set: changedList.map((t) => {
        const d = draftOf(t)
        return { target: t, stance: d.stance!, ...(d.belief.trim() ? { belief: d.belief.trim().slice(0, MAX_BELIEF) } : {}) }
      }) }
      // As the turn note does: the move once the stances are written (a host that returns no promise gets it straight away).
      const sent = onAction(stance)
      if (!move) return
      if (sent instanceof Promise) void sent.then(() => latest.current(move))
      else onAction(move)
    },
    cancel: () => setOpen(null),
    send: (a) => {
      if (!me || !acting || isNarrative(a) || a.playerId !== me || !endsAction(state, me, acting, a)) return onAction(a)
      const ask = stancePrompts(state, acting)
      if (!ask.size) return onAction(a)
      setOpen((was) => ({ action: a, holder: acting, at: state, targets: [...ask.keys()], why: Object.fromEntries(ask), n: (was?.n ?? 0) + 1 }))
    },
  }
}

const SHORT: Record<Stance, string> = {
  none: 'No relationship',
  threat: 'Threat',
  existential: 'Existential',
  shared: 'Shared',
  'shared-threat': 'Shared + threat',
  'shared-existential': 'Shared + existential',
}

const TONE: Record<Stance, string> = {
  none: 'text-sky-200',
  threat: 'text-amber-300',
  existential: 'text-rose-300',
  shared: 'text-emerald-300',
  'shared-threat': 'text-lime-300',
  'shared-existential': 'text-orange-300',
}

function typing(el: EventTarget | null): boolean {
  const x = el as HTMLElement | null
  return Boolean(x && x.tagName && (x.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(x.tagName)))
}

const digit = (key: string): Stance | null => {
  const n = key.length === 1 ? '012345'.indexOf(key) : -1
  return n >= 0 ? STANCES[n] : null
}

/** The window in the plan while an empire's last move is held. */
export function StanceWindow({ stances, empireName, counterSet, isMine, submitting }: { stances: Stances; empireName: (id: EmpireId) => string; counterSet: (id: EmpireId) => string; isMine: (id: EmpireId) => boolean; submitting: boolean }) {
  const { holder, targets } = stances
  // The highlighted row; `targets.length` is the Send button (where the highlight lands once the last is set).
  const [at, setAt] = useState(0)
  const [editing, setEditing] = useState<EmpireId | null>(null)
  useEffect(() => {
    setAt(0)
    setEditing(null)
  }, [holder])
  const row = Math.min(at, targets.length)
  const current = targets[row] as EmpireId | undefined

  // Its keys go to the window while it is open (captured ahead of the table's shortcuts), except while writing a belief; other keys still reach the table.
  const ref = useRef({ row, current, targets, stances, submitting })
  ref.current = { row, current, targets, stances, submitting }
  useEffect(() => {
    if (!holder) return
    const down = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.altKey || e.metaKey || typing(e.target)) return
      const { row, current, targets, stances, submitting } = ref.current
      const s = digit(e.key)
      const forward = (e.key === 'Tab' && !e.shiftKey) || e.key === 'ArrowDown'
      const back = (e.key === 'Tab' && e.shiftKey) || e.key === 'ArrowUp'
      if (s && current) {
        stances.set(current, { stance: s })
        setAt(row + 1)
      } else if (forward) setAt(Math.min(row + 1, targets.length))
      else if (back) setAt(Math.max(row - 1, 0))
      else if ((e.key === 'b' || e.key === 'B') && current) setEditing(current)
      else if (e.key === 'Enter') {
        if (!submitting && !e.repeat) stances.submit()
      } else if (e.key === 'Escape') stances.cancel()
      else return
      e.preventDefault()
      e.stopImmediatePropagation()
    }
    window.addEventListener('keydown', down, true)
    return () => window.removeEventListener('keydown', down, true)
  }, [holder])

  if (!holder) return null
  const asked = targets.some((t) => stances.why(t))
  return (
    <div>
      <section role="dialog" data-keys-pause aria-label={`Stances of the ${empireName(holder)}`} className="rounded-lg border border-amber-700 bg-neutral-900 p-3 text-xs">
        <h2 className="text-sm leading-snug font-semibold text-neutral-100">How do the {empireName(holder)} see {asked ? 'these empires' : 'the empires in reach'}?</h2>
        <p className="mt-0.5 text-[11px] text-neutral-500">
          {asked ? 'Asked before their action ends. ' : ''}Story only{stances.privateAllowed ? ', private until the game ends' : ''}.
        </p>
        {!targets.length && <p className="mt-2 text-neutral-400">No empire is in reach of the {empireName(holder)}.</p>}
        {/* The key: each number's stance, in its colour. */}
        <ul className="mt-2 grid grid-cols-2 gap-x-3 gap-y-0.5 text-[11px]">
          {STANCES.map((x, n) => (
            <li key={x} className="flex items-baseline gap-1.5 whitespace-nowrap">
              <span className="w-3 text-right font-mono text-neutral-500">{n}</span>
              <span className={TONE[x]}>{SHORT[x]}</span>
            </li>
          ))}
        </ul>
        <ul role="listbox" aria-activedescendant={current ? `stance-${current}` : undefined} className="mt-2 flex flex-col gap-1.5">
          {targets.map((t, i) => {
            const s = stances.get(t)
            const on = i === row
            const why = stances.why(t)
            return (
              <li
                key={t}
                id={`stance-${t}`}
                role="option"
                aria-selected={on}
                className={`rounded-md border-l-4 py-1.5 pr-2 pl-2 ${on ? 'bg-amber-950/50 ring-1 ring-amber-600' : 'bg-neutral-800/60'}`}
                style={empireBand(unitColour(counterSet(t)), 4)}
                onClick={() => setAt(i)}
              >
                <div className="flex items-center gap-2">
                  <span className="h-3 w-3 shrink-0 rounded-sm ring-1 ring-black/50" style={{ background: swatch(unitColour(counterSet(t))) }} />
                  <span className="min-w-0 truncate text-[13px] font-semibold text-neutral-100">{empireName(t)}</span>
                  {isMine(t) && <span className="shrink-0 rounded bg-neutral-700 px-1 text-[10px] text-neutral-300">yours</span>}
                  {why && <span className="shrink-0 rounded bg-amber-900/60 px-1 text-[10px] text-amber-300">{why}</span>}
                  <span className={`ml-auto shrink-0 text-right ${s.stance ? TONE[s.stance] : 'text-neutral-500 italic'}`}>
                    {s.stance ? SHORT[s.stance] : s.belief.trim() ? 'Not rated: pick one to keep the belief' : 'Not rated'}
                    {s.changed && <span className="text-amber-300" title="Changed"> •</span>}
                  </span>
                </div>
                <div className="mt-1.5 flex items-center gap-1">
                  <span className="grid flex-1 grid-cols-6 gap-1">
                    {STANCES.map((x, n) => (
                      <button
                        key={x}
                        type="button"
                        tabIndex={-1}
                        title={`${n}: ${STANCE_LABEL[x]}`}
                        aria-pressed={s.stance === x}
                        className={`h-7 rounded font-mono text-[13px] ${s.stance === x ? `bg-neutral-600 font-semibold ring-1 ring-current ${TONE[x]}` : 'bg-neutral-900/70 text-neutral-500 hover:bg-neutral-700 hover:text-neutral-200'}`}
                        onClick={(e) => {
                          e.stopPropagation()
                          stances.set(t, { stance: x })
                          setAt(i + 1)
                        }}
                      >
                        {n}
                      </button>
                    ))}
                  </span>
                  <button
                    type="button"
                    tabIndex={-1}
                    title="The belief behind it (B)"
                    className={`h-7 w-8 shrink-0 rounded ${s.belief || editing === t ? 'bg-neutral-700 text-amber-300' : 'bg-neutral-900/70 text-neutral-500 hover:bg-neutral-700 hover:text-neutral-200'}`}
                    onClick={(e) => {
                      e.stopPropagation()
                      setAt(i)
                      setEditing(editing === t ? null : t)
                    }}
                  >
                    ✎
                  </button>
                </div>
                {editing === t ? (
                  <input
                    autoFocus
                    className="mt-1.5 w-full rounded border border-neutral-700 bg-neutral-950 px-1.5 py-1 text-neutral-100 placeholder:text-neutral-500 focus:border-amber-600 focus:outline-none"
                    placeholder={`Why? What the ${empireName(holder)} believe about the ${empireName(t)}… (Enter: done)`}
                    value={s.belief}
                    maxLength={MAX_BELIEF}
                    onChange={(e) => stances.set(t, { belief: e.target.value })}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === 'Escape') {
                        e.preventDefault()
                        e.stopPropagation()
                        setEditing(null)
                        ;(e.target as HTMLInputElement).blur()
                      }
                    }}
                  />
                ) : (
                  s.belief && <p className="mt-1 text-[11px] text-neutral-400 italic">“{s.belief}”</p>
                )}
              </li>
            )
          })}
        </ul>
        {/* Keys: hidden on a touch screen, which has none. */}
        <p className="mt-2 text-[11px] text-neutral-500 pointer-coarse:hidden">
          <Key>0</Key>–<Key>5</Key> rate · <Key>Tab</Key> skip · <Key>B</Key> belief · <Key>Esc</Key> back to the plan
        </p>
        <div className="mt-2 flex items-center gap-2">
          {stances.changes > 0 ? <span className="text-amber-300">{stances.changes} changed</span> : <span className="text-neutral-500">Nothing changed</span>}
          <button type="button" title="Back to the plan (Esc)" className="ml-auto rounded border border-neutral-600 px-2.5 py-1 whitespace-nowrap text-neutral-300 hover:bg-neutral-800" onClick={stances.cancel}>
            Back
          </button>
          <button type="button" disabled={submitting} className={`rounded px-3 py-1 font-semibold whitespace-nowrap text-neutral-950 disabled:opacity-40 ${row === targets.length ? 'bg-amber-400 ring-2 ring-amber-200' : 'bg-amber-600'}`} onClick={stances.submit}>
            {stances.held ? 'Send' : 'Save'} <span className="font-normal opacity-70 pointer-coarse:hidden">⏎</span>
          </button>
        </div>
      </section>
    </div>
  )
}

const Key = ({ children }: { children: string }) => <kbd className="rounded border border-neutral-700 bg-neutral-800 px-1 font-mono text-[10px] text-neutral-300">{children}</kbd>
