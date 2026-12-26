// Where the map table's panels are drawn (see ./layout.ts for the registry):
//  - DockContent: a dock's panels — Orders (or, without it, the Empires) on
//    top, resizable against the rest, the others as tabs;
//  - PanelMoves: every panel's own buttons to send it elsewhere (left, right,
//    bottom, float over the map, pop out) — buttons, never a menu;
//  - FloatingPanels: panels floating over the map, dragged by their title,
//    resized from their corner;
//  - PopoutWindow: panels popped out into a second browser window — a React
//    portal into it, so they run on the same game state as everything else.
// Resting the mouse on a panel's title or tab shows it over the whole screen
// (./PanelPreview.tsx).

import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Group, Panel, Separator } from 'react-resizable-panels'
import { headOf, PANEL_TITLE, panelsIn, saveSizes, savedSizes, type Dock, type PanelId, type TableLayoutApi } from './layout.ts'
import { usePanelPeek } from './PanelPreview.tsx'

export type RenderPanel = (id: PanelId) => ReactNode

const DOCK_BUTTONS: { dock: Dock; icon: string; title: string }[] = [
  { dock: 'left', icon: '◧', title: 'Move to the left dock' },
  { dock: 'right', icon: '◨', title: 'Move to the right dock' },
  { dock: 'bottom', icon: '⬓', title: 'Move to the bottom dock' },
  { dock: 'float', icon: '⧉', title: 'Float over the map' },
  { dock: 'popout', icon: '↗', title: 'Pop out into a second window' },
]

export function PanelMoves({ id, api }: { id: PanelId; api: TableLayoutApi }) {
  const here = api.layout.dock[id]
  return (
    <span className="ml-auto flex shrink-0 items-center gap-0.5 opacity-60 hover:opacity-100">
      {DOCK_BUTTONS.filter((b) => b.dock !== here).map((b) => (
        <button key={b.dock} type="button" title={b.title} aria-label={`${PANEL_TITLE[id]}: ${b.title.toLowerCase()}`} onClick={() => api.move(id, b.dock)} className="h-5 w-5 rounded text-[11px] leading-none text-neutral-400 hover:bg-neutral-800 hover:text-neutral-100">
          {b.icon}
        </button>
      ))}
    </span>
  )
}

/** A set of panels as tabs, the row wrapping so every tab shows; `badges` put a number on a tab (unread chat). */
export function Tabs({ dock, ids, api, render, badges }: { dock: Dock; ids: PanelId[]; api: TableLayoutApi; render: RenderPanel; badges?: Partial<Record<PanelId, number>> }) {
  const active = ids.includes(api.layout.tab[dock] as PanelId) ? (api.layout.tab[dock] as PanelId) : ids[0]
  const peek = usePanelPeek()
  if (!active) return null
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex shrink-0 flex-wrap items-center gap-0.5 border-b border-neutral-800 px-1" role="tablist">
        {ids.map((id) => (
          <button key={id} type="button" role="tab" aria-selected={id === active} onClick={() => api.showTab(dock, id)} {...(dock === 'popout' ? {} : peek(id))} className={`relative rounded-t px-2 py-1 text-xs ${id === active ? 'bg-neutral-800 text-amber-200' : 'text-neutral-400 hover:text-neutral-200'}`}>
            {PANEL_TITLE[id]}
            {badges?.[id] ? <span className="ml-1 rounded-full bg-sky-600 px-1 text-[10px] font-semibold text-white">{badges[id]}</span> : null}
          </button>
        ))}
        <PanelMoves id={active} api={api} />
      </div>
      <div className="min-h-0 flex-1 overflow-auto p-2">{render(active)}</div>
    </div>
  )
}

/**
 * One dock's panels: its head panel (Orders, else the Empires) on top, the
 * others as tabs under it, resizable against each other. Orders gets the
 * whole column when it is alone.
 */
export function DockContent({ dock, api, render, badges, gameType }: { dock: Dock; api: TableLayoutApi; render: RenderPanel; badges?: Partial<Record<PanelId, number>>; gameType: string }) {
  const ids = panelsIn(api.layout, dock)
  const head = headOf(api.layout, dock)
  const rest = ids.filter((id) => id !== head)
  const peek = usePanelPeek()
  if (!head) return <Tabs dock={dock} ids={rest} api={api} render={render} badges={badges} />
  const top = (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex shrink-0 items-center border-b border-neutral-800 px-2 py-1">
        <span {...peek(head)} className="text-xs font-semibold tracking-wide text-amber-200 uppercase">{PANEL_TITLE[head]}</span>
        <PanelMoves id={head} api={api} />
      </div>
      <div className="min-h-0 flex-1 overflow-auto p-2">{render(head)}</div>
    </div>
  )
  if (!rest.length) return top
  const key = `${api.layout.preset}:${dock}:${head}`
  return (
    <Group key={`${key}:${api.generation}`} orientation="vertical" id={`dock-${dock}`} defaultLayout={savedSizes(gameType, key)} onLayoutChanged={(l) => saveSizes(gameType, key, l)} className="h-full">
      <Panel id={head} defaultSize={head === 'orders' ? '58' : '50'} minSize="15">
        {top}
      </Panel>
      <Separator className="h-1 bg-neutral-800 transition-colors hover:bg-amber-600" />
      <Panel id="tabs" defaultSize={head === 'orders' ? '42' : '50'} minSize="10">
        <Tabs dock={dock} ids={rest} api={api} render={render} badges={badges} />
      </Panel>
    </Group>
  )
}

/** Panels floating over the map. */
export function FloatingPanels({ api, render }: { api: TableLayoutApi; render: RenderPanel }) {
  const ids = panelsIn(api.layout, 'float')
  return (
    <>
      {ids.map((id, i) => (
        <FloatingPanel key={id} id={id} index={i} api={api} render={render} />
      ))}
    </>
  )
}

function FloatingPanel({ id, index, api, render }: { id: PanelId; index: number; api: TableLayoutApi; render: RenderPanel }) {
  const peek = usePanelPeek()
  const rect = api.layout.float[id] ?? { x: 60 + index * 30, y: 70 + index * 30, w: 360, h: 320 }
  const drag = useRef<{ x: number; y: number; left: number; top: number } | null>(null)
  const box = useRef<HTMLDivElement>(null)
  const down = (e: ReactPointerEvent) => {
    if ((e.target as HTMLElement).closest('button')) return
    drag.current = { x: e.clientX, y: e.clientY, left: rect.x, top: rect.y }
    ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
  }
  const moveTo = (e: ReactPointerEvent) => {
    const d = drag.current
    if (!d || !box.current) return
    box.current.style.left = `${Math.max(0, d.left + e.clientX - d.x)}px`
    box.current.style.top = `${Math.max(0, d.top + e.clientY - d.y)}px`
  }
  const up = (e: ReactPointerEvent) => {
    const d = drag.current
    drag.current = null
    if (!d || !box.current) return
    api.setFloat(id, { x: Math.max(0, d.left + e.clientX - d.x), y: Math.max(0, d.top + e.clientY - d.y), w: box.current.offsetWidth, h: box.current.offsetHeight })
  }
  return (
    <div
      ref={box}
      className="absolute z-30 flex flex-col overflow-hidden rounded-md border border-neutral-700 bg-neutral-950/95 shadow-2xl"
      style={{ left: rect.x, top: rect.y, width: rect.w, height: rect.h, resize: 'both', minWidth: 220, minHeight: 120 }}
      onPointerUp={() => box.current && (box.current.offsetWidth !== rect.w || box.current.offsetHeight !== rect.h) && api.setFloat(id, { ...rect, w: box.current.offsetWidth, h: box.current.offsetHeight })}
    >
      <div className="flex shrink-0 cursor-move items-center border-b border-neutral-800 px-2 py-1 select-none" onPointerDown={down} onPointerMove={moveTo} onPointerUp={up}>
        <span {...peek(id)} className="text-xs font-semibold text-amber-200">{PANEL_TITLE[id]}</span>
        <PanelMoves id={id} api={api} />
      </div>
      <div className="min-h-0 flex-1 overflow-auto p-2">{render(id)}</div>
    </div>
  )
}

/**
 * The second window: the popped-out panels as tabs, portalled into a window
 * of their own (same app, same state). The page's stylesheets are copied in.
 * If the browser blocks the window, the panels float over the map instead.
 */
export function PopoutWindow({ api, render, badges, title }: { api: TableLayoutApi; render: RenderPanel; badges?: Partial<Record<PanelId, number>>; title: string }) {
  const ids = panelsIn(api.layout, 'popout')
  const [host, setHost] = useState<HTMLElement | null>(null)
  const open = ids.length > 0
  const apiRef = useRef(api)
  apiRef.current = api
  useEffect(() => {
    if (!open) return
    const win = window.open('', 'seven-ages-second-screen', 'width=900,height=800')
    if (!win) {
      for (const id of panelsIn(apiRef.current.layout, 'popout')) apiRef.current.move(id, 'float')
      return
    }
    win.document.title = `${title} — second screen`
    win.document.body.innerHTML = ''
    win.document.body.className = 'bg-neutral-950 text-neutral-100'
    for (const node of document.querySelectorAll('style, link[rel="stylesheet"]')) win.document.head.appendChild(node.cloneNode(true))
    const root = win.document.createElement('div')
    root.style.height = '100vh'
    win.document.body.style.margin = '0'
    win.document.body.appendChild(root)
    setHost(root)
    // Closing the window brings its panels back to the right dock.
    const timer = window.setInterval(() => {
      if (!win.closed) return
      window.clearInterval(timer)
      setHost(null)
      for (const id of panelsIn(apiRef.current.layout, 'popout')) apiRef.current.move(id, 'right')
    }, 500)
    return () => {
      window.clearInterval(timer)
      setHost(null)
      if (!win.closed) win.close()
    }
  }, [open, title])
  if (!host || !open) return null
  return createPortal(
    <div className="flex h-full flex-col bg-neutral-950 p-2 text-neutral-100">
      <Tabs dock="popout" ids={ids} api={api} render={render} badges={badges} />
    </div>,
    host,
  )
}
