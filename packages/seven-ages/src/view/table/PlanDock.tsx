// The plan dock: every plan-then-submit flow in the Orders panel (set-up and
// Production builds with their upkeep, the manoeuvre, Civilise, markers,
// glory, heresy, Destiny's discards, the sub-deck and cadence drafts) is laid
// out the same way — what you can choose on top, scrolling on its own, and
// the plan directly below it (no gap; kept in view at the panel's bottom when
// the choices are long): the planned items (✕ drops one), Clear, the
// running totals, the "restored from your undone plan" note, and the button
// that sends it. However long the choices get, the plan and its button stay
// in view without scrolling (on the mobile bottom sheet too). The plan's own
// list scrolls inside the dock when it is long, and its header folds it away
// (the button stays).
//
// On a phone the plan is a tab of its own (Lior, 13 Dec 2026): the panel
// provides a place for it (PlanDockTarget, ./MapTable.tsx MobileTable) and
// the dock is drawn there through a portal, so the Orders tab keeps the
// choices and the Plan tab the plan and its button — one React tree, one plan.
//
// The combat board and the trade table are overlays with their own pinned
// footers; they don't use this.

import { createContext, useContext, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Restored } from './Restored.tsx'
import { areaHover } from './areaHover.ts'
import type { Table } from './context.ts'

/** Where the dock is drawn instead of under the choices (the phone's Plan tab); null: in place. */
export const PlanDockTarget = createContext<HTMLElement | null>(null)

/** True in a phone's Orders tab (./MapTable.tsx MobileTable): flows that lay out differently there read it. */
export const PhoneOrders = createContext(false)

/** One planned item: what it is, an optional figure on the right, and how to drop it. */
export type PlanItem = {
  label: ReactNode
  /** On the right: a price, a count, "conflict". */
  figure?: ReactNode
  /** Highlighted (a move that starts a conflict). */
  warn?: boolean
  /** Drops the item; without it the item has no ✕. */
  onDrop?: () => void
  /** Accessible name of the ✕ button. */
  dropLabel?: string
  /** The area it is about: hovered, its card shows; right-clicked, the map goes there. */
  area?: string
}

/**
 * A flow with its plan right under the choices: the choices take only the
 * height they need (no gap above the plan), and when they are taller than the
 * panel they scroll while the dock stays in view at the bottom.
 */
export function PlanFlow({ children, dock }: { children: ReactNode; dock: ReactNode }) {
  return (
    <div className="flex h-full min-h-0 flex-col gap-2">
      <div className="min-h-0 flex-initial overflow-auto pr-0.5">{children}</div>
      {dock}
    </div>
  )
}

export function PlanDock({
  t,
  title = 'Your plan',
  items,
  empty = 'Nothing planned yet.',
  restored = false,
  onClear,
  totals,
  error,
  children,
  actions,
  reason,
}: {
  /** The table, for the items' areas (../areaHover.ts). */
  t?: Table
  title?: string
  items: PlanItem[]
  /** What the list says when nothing is planned. */
  empty?: ReactNode
  /** Opened again from a plan an Undo took back (../undone.ts). */
  restored?: boolean
  /** Clears the whole plan; offered while something is planned. */
  onClear?: () => void
  /** Running totals, at the right of the header (treasury after, counts). */
  totals?: ReactNode
  /** Why the plan as it stands won't be accepted. */
  error?: string | null
  /** More about the plan, under the list (what it will do). */
  children?: ReactNode
  /** The send button (and any next to it); none while a question in the choices must be answered first. */
  actions?: ReactNode
  /** Why the send button is disabled, under it. */
  reason?: string | null
}) {
  const [open, setOpen] = useState(true)
  const target = useContext(PlanDockTarget)
  const dock = (
    <section className="flex max-h-[55%] min-h-0 flex-none flex-col rounded border border-amber-700/50 bg-neutral-900 shadow-[0_-6px_14px_rgba(0,0,0,0.4)]" aria-label={title}>
      {/* In the phone's Plan tab the header leaves room for the panel's pencil (./MapTable.tsx MobileTable). */}
      <div className={`flex shrink-0 items-center gap-2 border-b border-neutral-800 py-1 pl-2 ${target ? 'pr-10' : 'pr-2'}`}>
        <button type="button" className="text-xs font-semibold text-amber-200 hover:text-amber-100" onClick={() => setOpen(!open)} aria-expanded={open}>
          {open ? '▾' : '▸'} {title}
          {items.length ? <span className="ml-1 rounded-full bg-amber-700 px-1.5 text-[10px] text-white">{items.length}</span> : null}
        </button>
        {totals && <span className="ml-auto text-xs text-neutral-300">{totals}</span>}
      </div>
      {open && (restored || items.length > 0 || empty || error || children) && (
        <div className="min-h-0 flex-1 overflow-auto px-2 py-1.5 text-xs text-neutral-300">
          <Restored show={restored} onClear={onClear ?? (() => {})} />
          {items.length ? (
            <ol className="flex flex-col gap-0.5">
              {items.map((it, i) => (
                <li key={i} {...(t ? areaHover(t, it.area) : {})} className={`flex items-center gap-1 rounded px-0.5 ${it.warn ? 'bg-rose-950/50' : ''} ${it.area ? 'hover:bg-neutral-800' : ''}`}>
                  {it.onDrop ? (
                    <button type="button" className="rounded px-1 text-neutral-500 hover:bg-neutral-800 hover:text-rose-300" onClick={it.onDrop} aria-label={it.dropLabel ?? 'Drop this'} title="Drop this">
                      ✕
                    </button>
                  ) : (
                    <span className="w-4" />
                  )}
                  <span className="min-w-0">{it.label}</span>
                  {it.figure !== undefined && it.figure !== null && <span className="ml-auto shrink-0 tabular-nums">{it.figure}</span>}
                </li>
              ))}
            </ol>
          ) : (
            <p className="text-neutral-500">{empty}</p>
          )}
          {error && <p className="mt-1 text-rose-300">{error}</p>}
          {children}
        </div>
      )}
      <div className="shrink-0 border-t border-neutral-800 px-2 py-1.5" hidden={!actions}>
        {/* Enter presses the first button here, the one that sends the plan (../keyHints.tsx). */}
        <div className="flex flex-wrap items-center gap-2" data-key-submit>
          {actions}
          {onClear && items.length > 0 && (
            <button type="button" className="ml-auto rounded border border-neutral-600 px-2 py-1 text-xs text-neutral-200 hover:bg-neutral-800" onClick={onClear}>
              Clear
            </button>
          )}
        </div>
        {reason && <p className="mt-1 text-xs text-rose-300">{reason}</p>}
      </div>
    </section>
  )
  return target ? createPortal(dock, target) : dock
}
