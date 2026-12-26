// A panel over the whole screen, from its header alone (Lior, 26 Dec 2026:
// "allow long holding/hovering the panel headers to see a full screen preview
// of them in a pop up. Most relevant for hand, empires, progress"). A tab, a
// dock's title or a folded dock's button spreads usePanelPeek()(id) on itself:
//  - a mouse resting on it for HOVER_MS opens the preview; it lets the mouse
//    through, so leaving the header (or clicking it) closes it, and the wheel
//    scrolls it. Shift keeps it shut, like every hover popup (../tooltip.tsx);
//  - a long press (../longPress.tsx, which sends the header a hover) opens it
//    at once, and it stays after the finger lifts: a drag scrolls it, a tap
//    anywhere closes it.
// It is only looked at: its contents are `inert`, so nothing in it can be
// pressed by the finger that opened or closes it, and the panels that are
// worked in rather than read (PREVIEWED leaves them out) have none — a second
// copy would not hold what is being planned or written in the first.
//
// The preview's state is this provider's own, so opening one draws neither
// the map nor the panels again.

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type MouseEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { touchPlacementNow, useAnchorGone, useShiftHeld } from '../tooltip.tsx'
import { PANEL_TITLE, type PanelId } from './layout.ts'

/** Longer than a pass of the mouse over the headers: the preview covers everything. */
const HOVER_MS = 600

const PREVIEWED = new Set<PanelId>(['cards', 'empires', 'progress', 'treasury', 'harvest', 'events', 'religions', 'reference', 'area', 'past', 'combat', 'log'])

type PeekHandlers = { onMouseEnter?: (e: MouseEvent<HTMLElement>) => void; onMouseLeave?: () => void; onMouseDown?: () => void }
const NONE: PeekHandlers = {}
const PeekContext = createContext<(id: PanelId) => PeekHandlers>(() => NONE)

/** The handlers a panel's header takes to show its preview; none for a panel without one. */
export const usePanelPeek = () => useContext(PeekContext)

export function PanelPreviewProvider({ render, children }: { render: (id: PanelId) => ReactNode; children: ReactNode }) {
  /** `held`: opened by a long press, so it stays until tapped. */
  const [peek, setPeek] = useState<{ id: PanelId; anchor: HTMLElement; held: boolean } | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const close = useCallback(() => {
    clearTimeout(timer.current)
    setPeek(null)
  }, [])
  useEffect(() => () => clearTimeout(timer.current), [])
  const handlers = useMemo(() => {
    const leave = () => {
      clearTimeout(timer.current)
      setPeek((x) => (x?.held ? x : null))
    }
    return (id: PanelId): PeekHandlers =>
      PREVIEWED.has(id)
        ? {
            onMouseEnter: (e) => {
              const anchor = e.currentTarget
              clearTimeout(timer.current)
              if (touchPlacementNow()) return setPeek({ id, anchor, held: true })
              timer.current = setTimeout(() => setPeek({ id, anchor, held: false }), HOVER_MS)
            },
            onMouseLeave: leave,
            onMouseDown: leave,
          }
        : NONE
  }, [])
  return (
    <PeekContext.Provider value={handlers}>
      {children}
      {peek && (
        <Preview key={peek.id} title={PANEL_TITLE[peek.id]} anchor={peek.anchor} held={peek.held} close={close}>
          {render(peek.id)}
        </Preview>
      )}
    </PeekContext.Provider>
  )
}

function Preview({ title, anchor, held, close, children }: { title: string; anchor: HTMLElement; held: boolean; close: () => void; children: ReactNode }) {
  const shift = useShiftHeld()
  // A header that goes away sends no mouseleave. A held preview doesn't hang on its header.
  useAnchorGone(held ? null : anchor, close)
  const body = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.stopPropagation()
      close()
    }
    const wheel = (e: WheelEvent) => void (!held && body.current && (body.current.scrollTop += e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY))
    window.addEventListener('keydown', key, true)
    window.addEventListener('wheel', wheel, { passive: true })
    return () => {
      window.removeEventListener('keydown', key, true)
      window.removeEventListener('wheel', wheel)
    }
  }, [held, close])
  if (shift && !held) return null
  return createPortal(
    <div
      role="dialog"
      aria-label={`${title} preview`}
      onClick={close}
      className={`fixed z-[60] flex flex-col overflow-hidden bg-neutral-950 text-neutral-100 select-none [-webkit-touch-callout:none] ${held ? 'inset-0 pt-[env(safe-area-inset-top)]' : 'pointer-events-none inset-3 rounded-lg border border-neutral-600 shadow-2xl'}`}
    >
      <div className="flex shrink-0 items-center gap-2 border-b border-neutral-800 px-3 py-1.5">
        <span className="text-sm font-semibold text-amber-200">{title}</span>
        <span className="ml-auto text-[11px] text-neutral-500">{held ? 'Tap to close' : 'Wheel scrolls'}</span>
      </div>
      <div ref={body} className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] text-xs">
        <div inert>{children}</div>
      </div>
    </div>,
    document.body,
  )
}
