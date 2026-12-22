// The area search window (Lior, 17 Dec 2026): ~ — the key left of 1, ^ on a
// German keyboard — opens a box over the map; type part of an area's name (or
// its grid reference), Up/Down walk the list, Enter picks the area exactly as
// a click on the map would (a manoeuvre's From or To, a build area, a capital,
// a leader's place, or just selecting it), Esc or ~ again closes it.
//
// The list starts with the areas the step lets you choose (outlined on the
// map, with the map's badge beside them); typing searches every area, choosable
// ones first (../areaSearch.ts). The area under the cursor glides into view
// and flashes on the map once it has rested there a second, and its hover
// card shows beside the list at once.
//
// While open it is a modal window (aria-modal), so the key badges stand down
// (../keyHints.tsx), and the box takes every key, so the map's arrows don't
// pan it.

import { useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react'
import type { AreaId } from '../../types.ts'
import { searchAreas } from '../areaSearch.ts'
import type { Table } from './context.ts'
import { HoverCard } from './HoverCard.tsx'

type Badge = { text: string; tone?: 'ok' | 'off' | 'info' | 'danger' }

function typing(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null
  if (!el || !el.tagName) return false
  return el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName)
}

/** The key that opens (and closes) the window: the physical key left of 1, or a typed ~ (AltGr + on a German keyboard). */
function isAreaSearchKey(e: KeyboardEvent): boolean {
  if (e.key === '~') return true
  return e.code === 'Backquote' && !e.ctrlKey && !e.altKey && !e.metaKey
}

/** How long the cursor rests on an area before the map glides to it. */
const MAP_DELAY_MS = 1000

const TONE: Record<NonNullable<Badge['tone']>, string> = {
  ok: 'text-emerald-300',
  off: 'text-neutral-500',
  info: 'text-sky-300',
  danger: 'text-red-300',
}

export function AreaSearch({ t, choosable, badges, onPick }: { t: Table; choosable: AreaId[]; badges: Record<AreaId, Badge>; onPick: (area: AreaId) => void }) {
  const [open, setOpen] = useState<{ choosable: Set<AreaId> } | null>(null)
  const latest = useRef(choosable)
  latest.current = choosable
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (open || e.defaultPrevented || e.repeat || typing(e.target) || !isAreaSearchKey(e)) return
      if (document.querySelector('[aria-modal="true"], [data-keys-pause]')) return
      e.preventDefault()
      // What could be chosen when it opened: the map's flash on the area under the cursor must not add to it.
      setOpen({ choosable: new Set(latest.current) })
    }
    window.addEventListener('keydown', down)
    return () => window.removeEventListener('keydown', down)
  }, [open])
  if (!open) return null
  return (
    <SearchBox
      t={t}
      choosable={open.choosable}
      badges={badges}
      onClose={() => setOpen(null)}
      onPick={(a) => {
        setOpen(null)
        // Picked before the map got there: it goes there now.
        t.showAreas([a])
        onPick(a)
      }}
    />
  )
}

function SearchBox({ t, choosable, badges, onClose, onPick }: { t: Table; choosable: Set<AreaId>; badges: Record<AreaId, Badge>; onClose: () => void; onPick: (area: AreaId) => void }) {
  const [query, setQuery] = useState('')
  const [index, setIndex] = useState(0)
  const input = useRef<HTMLInputElement>(null)
  const list = useRef<HTMLUListElement>(null)
  // Where the mouse was last seen: walking the list with the arrows scrolls it under a resting mouse, which the browser reports as the mouse entering a row; only a mouse that moved picks one.
  const mouse = useRef<{ x: number; y: number } | null>(null)
  const hits = useMemo(() => searchAreas(t.g.map.areas, query, choosable), [t.g.map.areas, query, choosable])
  const at = Math.min(index, Math.max(0, hits.length - 1))
  const current = hits[at]?.area.id ?? null
  // Focus after the key that opened it is done, so it doesn't type itself into the box.
  useEffect(() => {
    const id = requestAnimationFrame(() => input.current?.focus())
    return () => cancelAnimationFrame(id)
  }, [])
  // The area under the cursor: in view in the list at once; on the map once the cursor has rested on it a second (Lior, 17 Dec 2026), so typing and walking the list don't keep the map gliding.
  const showAreas = t.showAreas
  useEffect(() => {
    list.current?.querySelector('[aria-selected="true"]')?.scrollIntoView?.({ block: 'nearest' }) // jsdom has none
    if (!current) return
    const id = setTimeout(() => showAreas([current]), MAP_DELAY_MS)
    return () => clearTimeout(id)
  }, [current]) // eslint-disable-line react-hooks/exhaustive-deps
  const onKeyDown = (e: ReactKeyboardEvent<HTMLInputElement>) => {
    const step = (d: number) => {
      e.preventDefault()
      if (hits.length) setIndex((at + d + hits.length) % hits.length)
    }
    if (e.key === 'ArrowDown') return step(1)
    if (e.key === 'ArrowUp') return step(-1)
    if (e.key === 'PageDown') return step(Math.min(8, hits.length - 1 - at) || 0)
    if (e.key === 'PageUp') return step(-Math.min(8, at) || 0)
    if (e.key === 'Home' && e.ctrlKey) return step(-at)
    if (e.key === 'End' && e.ctrlKey) return step(hits.length - 1 - at)
    if (e.key === 'Enter') {
      e.preventDefault()
      if (current) onPick(current)
      return
    }
    if (e.key === 'Escape' || isAreaSearchKey(e.nativeEvent)) {
      e.preventDefault()
      onClose()
    }
  }
  return (
    <div className="absolute inset-0 z-40 flex items-start justify-center bg-black/20 pt-16" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" aria-label="Find an area" className="flex max-w-[94%] items-start gap-2">
        <div className="w-80 max-w-full rounded-lg border border-neutral-700 bg-neutral-950/95 p-2 text-sm text-neutral-200 shadow-2xl">
          <input
            ref={input}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value)
              setIndex(0)
            }}
            onKeyDown={onKeyDown}
            onBlur={() => requestAnimationFrame(() => input.current?.focus())}
            placeholder="Area name or grid square…"
            aria-label="Area name"
            aria-controls="area-search-list"
            aria-activedescendant={current ? `area-search-${current}` : undefined}
            className="w-full rounded border border-neutral-600 bg-neutral-900 px-2 py-1 text-neutral-50 outline-none placeholder:text-neutral-500 focus:border-amber-400"
          />
          <div className="mt-1 px-1 text-[11px] text-neutral-500">
            {query.trim() ? `${hits.length} found` : choosable.size ? 'Areas you can choose now — type to search all' : 'Type to search every area'} · ↑↓ choose · Enter pick · Esc close
          </div>
          <ul ref={list} id="area-search-list" role="listbox" className="mt-1 max-h-80 overflow-y-auto">
            {hits.map((h, i) => {
              const b = badges[h.area.id]
              return (
                <li
                  key={h.area.id}
                  id={`area-search-${h.area.id}`}
                  role="option"
                  aria-selected={i === at}
                  onMouseMove={(e) => {
                    const was = mouse.current
                    mouse.current = { x: e.clientX, y: e.clientY }
                    if (was && (was.x !== e.clientX || was.y !== e.clientY)) setIndex(i)
                  }}
                  onMouseDown={(e) => {
                    e.preventDefault()
                    onPick(h.area.id)
                  }}
                  className={`flex cursor-pointer items-baseline gap-2 rounded px-1.5 py-0.5 ${i === at ? 'bg-amber-500/25 text-neutral-50' : ''}`}
                >
                  <span className={`h-2 w-2 shrink-0 self-center rounded-full ${h.choosable ? 'bg-pink-400' : 'bg-transparent'}`} title={h.choosable ? 'You can choose it now' : undefined} />
                  <span className={h.choosable ? '' : 'text-neutral-400'}>{h.area.name}</span>
                  <span className="text-[11px] text-neutral-500">
                    {h.area.grid}
                    {h.area.kind !== 'land' ? ` · ${h.area.kind}` : ''}
                  </span>
                  {b && <span className={`ml-auto text-[11px] ${TONE[b.tone ?? 'info']}`}>{b.text}</span>}
                </li>
              )
            })}
            {!hits.length && <li className="px-1.5 py-1 text-neutral-500">No area by that name</li>}
          </ul>
        </div>
        {current && (
          <div className="hidden sm:block">
            <HoverCard t={t} area={current} />
          </div>
        )}
      </div>
    </div>
  )
}
