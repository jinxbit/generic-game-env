// A panel over the whole screen, from its header alone (Lior, 26 Dec 2026:
// "allow long holding/hovering the panel headers to see a full screen preview
// of them in a pop up. Most relevant for hand, empires, progress"). A tab, a
// dock's title or a folded dock's button spreads usePanelPeek()(id) on itself:
//  - a mouse resting on it for HOVER_MS opens the preview (not with Shift held,
//    like every hover popup, ../tooltip.tsx);
//  - a long press (../longPress.tsx, which sends the header a hover) opens it
//    at once.
// Either way it stays until it is clicked or tapped, anywhere (Lior, 26 Dec
// 2026: "Make it stay until I click"), or Escape; the wheel or a drag scrolls
// it. The press has to begin on the preview: the click a phone may still send
// for the finger that opened it doesn't count.
// On a phone, holding an area on the map shows that area's details the same
// way (usePeekArea; Lior, 26 Dec 2026: "allow long holding an area to peek at
// the area panel"): the map's selection, the tab on show and the area the Area
// panel keeps all stay as they were.
// Most are only looked at: a click in them reaches nothing but the preview, so
// nothing in them can be pressed by the finger that opened or closes them, but
// what has a tooltip still shows it — hovered, or held on a phone, where a tap
// then closes that popup first (../longPress.tsx; Lior, 26 Dec 2026: "When a
// pop up is open, allow long holding a section of it for a nested pop up").
// The panels that are
// worked in rather than read (PREVIEWED leaves them out) have none — a second
// copy would not hold what is being planned or written in the first. The
// Reference is looked things up in, so its buttons, folds and search work
// (LIVE; Lior, 26 Dec 2026: "When showing reference full screen, allow
// clicking buttons without closing the panel"): pressing one of them keeps it
// open, and a tap anywhere else still closes it. In the Empires only the folds
// work: the Details of an empire, and those in them (Lior, 26 Dec 2026: "allow
// pressing somewhere to expand empire details"); its names and areas, which
// would move the map behind it, close it like the rest.
//
// The preview's state is this provider's own, so opening one draws neither
// the map nor the panels again.

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type MouseEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { touchPlacementNow } from '../tooltip.tsx'
import type { AreaId } from '../../types.ts'
import { PANEL_TITLE, type PanelId } from './layout.ts'

/** Longer than a pass of the mouse over the headers: the preview covers everything. */
const HOVER_MS = 600

const PREVIEWED = new Set<PanelId>(['cards', 'empires', 'progress', 'treasury', 'harvest', 'events', 'religions', 'reference', 'area', 'past', 'goals', 'combat', 'log'])

/** Previews with controls that work, and which: they only change what the preview itself shows, never the game or the map. */
const LIVE: { [id in PanelId]?: string } = {
  reference: 'button, input, summary, a[href]',
  empires: 'button[aria-expanded], summary',
}

type PeekHandlers = { onMouseEnter?: (e: MouseEvent<HTMLElement>) => void; onMouseLeave?: () => void; onMouseDown?: () => void }
const NONE: PeekHandlers = {}
const PeekContext = createContext<(id: PanelId) => PeekHandlers>(() => NONE)
const AreaPeekContext = createContext<(area: AreaId) => void>(() => {})

/** The handlers a panel's header takes to show its preview; none for a panel without one. */
export const usePanelPeek = () => useContext(PeekContext)

/** Opens the preview on an area's details, whichever area the Area panel keeps. */
export const usePeekArea = () => useContext(AreaPeekContext)

/** `render`: a panel's contents; with `area`, the Area panel's for that area. */
export function PanelPreviewProvider({ render, children }: { render: (id: PanelId, area?: AreaId) => ReactNode; children: ReactNode }) {
  const [peek, setPeek] = useState<{ id: PanelId; area?: AreaId } | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const close = useCallback(() => {
    clearTimeout(timer.current)
    setPeek(null)
  }, [])
  useEffect(() => () => clearTimeout(timer.current), [])
  const handlers = useMemo(() => {
    // Leaving or pressing the header before the preview is up calls it off.
    const leave = () => clearTimeout(timer.current)
    return (id: PanelId): PeekHandlers =>
      PREVIEWED.has(id)
        ? {
            onMouseEnter: (e) => {
              const anchor = e.currentTarget
              clearTimeout(timer.current)
              if (touchPlacementNow()) return setPeek({ id })
              if (!e.shiftKey) timer.current = setTimeout(() => anchor.isConnected && setPeek({ id }), HOVER_MS)
            },
            onMouseLeave: leave,
            onMouseDown: leave,
          }
        : NONE
  }, [])
  const peekArea = useCallback((area: AreaId) => setPeek({ id: 'area', area }), [])
  return (
    <PeekContext.Provider value={handlers}>
      <AreaPeekContext.Provider value={peekArea}>{children}</AreaPeekContext.Provider>
      {peek && (
        <Preview key={peek.id} title={PANEL_TITLE[peek.id]} live={LIVE[peek.id]} close={close}>
          {render(peek.id, peek.area)}
        </Preview>
      )}
    </PeekContext.Provider>
  )
}

/** `live`: the controls in it that work (LIVE); a press on anything else closes it. */
function Preview({ title, live, close, children }: { title: string; live?: string; close: () => void; children: ReactNode }) {
  const pressed = useRef(false)
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.stopPropagation()
      close()
    }
    window.addEventListener('keydown', key, true)
    return () => window.removeEventListener('keydown', key, true)
  }, [close])
  return createPortal(
    <div
      role="dialog"
      data-press-zone
      aria-label={`${title} preview`}
      onPointerDown={() => (pressed.current = true)}
      onClickCapture={(e) => {
        // The click for the finger that opened it presses nothing in it either (a key's click has no detail).
        if (live && (e.target as Element).closest(live) && (pressed.current || e.detail === 0)) return
        e.preventDefault()
        e.stopPropagation()
        if (pressed.current) close()
      }}
      className="fixed inset-0 z-[60] flex flex-col overflow-hidden bg-neutral-950 pt-[env(safe-area-inset-top)] text-neutral-100 select-none [-webkit-touch-callout:none] [&_input]:select-text"
    >
      <div className="flex shrink-0 items-center gap-2 border-b border-neutral-800 px-3 py-1.5">
        <span className="text-sm font-semibold text-amber-200">{title}</span>
        <span className="ml-auto text-[11px] text-neutral-500">{live ? 'Tap beside the buttons to close' : 'Tap to close'}</span>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] text-xs">
        <div className={live ? undefined : '[&_input]:pointer-events-none [&_select]:pointer-events-none [&_textarea]:pointer-events-none'}>{children}</div>
      </div>
    </div>,
    document.body,
  )
}
