// The glory graph of the History map (Lior, 23 Dec 2026: "a graph showing
// cumulative glory gained by empire"): a line per empire over the timeline's
// moments, and under it the empires ranked by their glory at the moment shown.
//
// The lines wear the empires' counter colours, as everywhere on the table.
// Several of those are close to each other or nearly black, so colour never
// stands alone: each line has a light edge, the list names every empire with
// its figure, and pointing at a line or a name lifts that one out of the rest.
// The names are buttons with a band of the line's colour on the side (Lior, 25 Dec 2026).
// An empire's line ends with a dot where it fell; its glory stays in the list.
// Glory bought at a Harvest counts for the empire that paid (./worldHistory.ts).

import { useMemo, useRef, useState, type ReactNode } from 'react'
import type { EmpireId } from '../../types.ts'
import { unitColour } from '../Board.tsx'
import { empireBand } from '../empireButton.ts'
import { stripesOf, swatch } from '../counterStripes.tsx'
import { glorySecret, type WorldMoment } from './worldHistory.ts'

export interface GloryLine {
  id: EmpireId
  name: string
  colour: string
  /** Its first and last moment on the map. */
  from: number
  to: number
}

/** Every empire that ever stood, in the order they rose. */
export function gloryLines(moments: WorldMoment[]): GloryLine[] {
  const out = new Map<EmpireId, GloryLine>()
  moments.forEach((m, i) => {
    for (const e of Object.values(m.game.empires)) {
      const line = out.get(e.id)
      if (line) Object.assign(line, { to: i, name: e.name, colour: unitColour(e.counterSet) })
      else out.set(e.id, { id: e.id, name: e.name, colour: unitColour(e.counterSet), from: i, to: i })
    }
  })
  return [...out.values()]
}

/** A round step giving two to four lines up to `most`. */
export function gridStep(most: number): number {
  for (let unit = 1; ; unit *= 10) for (const n of [1, 2, 5]) if (most / (n * unit) <= 4) return n * unit
}

/** `children`: the timeline's slider, laid over the plot so dragging on the graph travels too. `axis`: the turns under it. */
export function GloryGraph({ moments, at, compact = false, axis, children }: { moments: WorldMoment[]; at: number; compact?: boolean; axis: ReactNode; children: ReactNode }) {
  const plot = useRef<HTMLDivElement>(null)
  const [pointed, setPointed] = useState<EmpireId | null>(null)
  const [pinned, setPinned] = useState<EmpireId | null>(null)
  const lines = useMemo(() => gloryLines(moments), [moments])
  const end = Math.max(1, moments.length - 1)
  const { low, high, step } = useMemo(() => {
    const all = moments.flatMap((m) => Object.values(m.glory))
    const high = Math.max(1, ...all)
    return { low: Math.min(0, ...all), high: high * 1.18, step: gridStep(high) }
  }, [moments])
  // Glory kept secret until the end (option 11) stays so here, by the game as it stands: once over, its whole past is open.
  if (glorySecret(moments)) {
    return (
      <div className="relative mt-1 flex h-10 items-center justify-center rounded bg-neutral-900 text-neutral-400 focus-within:ring-2 focus-within:ring-amber-400">
        Glory is secret in this game.
        {children}
      </div>
    )
  }
  const y = (v: number) => ((high - v) / (high - low)) * 100
  const value = (id: EmpireId, i: number) => moments[i].glory[id] ?? 0
  const path = (l: GloryLine) => {
    let d = `M${l.from},${y(value(l.id, l.from)).toFixed(2)}`
    for (let i = l.from + 1; i <= l.to; i++) d += `L${i},${y(value(l.id, i)).toFixed(2)}`
    return d
  }
  const lit = pointed ?? pinned
  const ranked = lines.filter((l) => l.from <= at).sort((a, b) => value(b.id, at) - value(a.id, at))
  const point = (e: React.MouseEvent) => {
    const box = plot.current?.getBoundingClientRect()
    if (!box?.width) return
    const i = Math.round(((e.clientX - box.left) / box.width) * end)
    const v = ((e.clientY - box.top) / box.height) * 100
    // The nearest line within reach of the pointer, in pixels.
    let best: { id: EmpireId; off: number } | null = null
    for (const l of lines) {
      if (i < l.from || i > l.to) continue
      const off = (Math.abs(y(value(l.id, i)) - v) / 100) * box.height
      if (off < 14 && (!best || off < best.off)) best = { id: l.id, off }
    }
    setPointed(best?.id ?? null)
  }
  const grid: number[] = []
  for (let v = step; v < high; v += step) grid.push(v)
  // The lit line is drawn last, over the others.
  const drawn = [...lines].sort((a, b) => Number(a.id === lit) - Number(b.id === lit))
  return (
    <div>
      <div ref={plot} onMouseMove={point} onMouseLeave={() => setPointed(null)} className={`relative mt-1 rounded bg-neutral-900 focus-within:ring-2 focus-within:ring-amber-400 ${compact ? 'h-28' : 'h-40'}`}>
        <svg viewBox={`0 0 ${end} 100`} preserveAspectRatio="none" className="absolute inset-0 h-full w-full overflow-visible" role="img" aria-label="Glory gained by each empire through time">
          {grid.map((v) => (
            <line key={v} x1={0} x2={end} y1={y(v)} y2={y(v)} stroke="#404040" strokeWidth={1} vectorEffect="non-scaling-stroke" />
          ))}
          {low < 0 && <line x1={0} x2={end} y1={y(0)} y2={y(0)} stroke="#737373" strokeWidth={1} vectorEffect="non-scaling-stroke" />}
          {drawn.map((l) => (
            <g key={l.id} data-glory-line={l.id} opacity={lit && lit !== l.id ? 0.25 : 1} fill="none" strokeLinejoin="round" strokeLinecap="round">
              <path d={path(l)} stroke="#e5e5e5" strokeOpacity={0.55} strokeWidth={lit === l.id ? 5 : 3} vectorEffect="non-scaling-stroke" />
              <path d={path(l)} stroke={stripesOf(l.colour)?.dark ?? l.colour} strokeWidth={lit === l.id ? 3 : 2} vectorEffect="non-scaling-stroke" />
              {/* A striped set's line: dashes of its light colour along the dark. */}
              {stripesOf(l.colour) && <path d={path(l)} stroke={stripesOf(l.colour)!.light} strokeWidth={lit === l.id ? 3 : 2} strokeDasharray="5 5" strokeLinecap="butt" vectorEffect="non-scaling-stroke" />}
            </g>
          ))}
        </svg>
        {grid.map((v) => (
          <span key={v} className="pointer-events-none absolute left-1 -translate-y-full text-[10px] text-neutral-400" style={{ top: `${y(v)}%` }}>
            {v}
          </span>
        ))}
        {lines
          .filter((l) => l.to < moments.length - 1)
          .map((l) => (
            <span
              key={l.id}
              className="pointer-events-none absolute h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full border border-neutral-200"
              style={{ left: `${(l.to / end) * 100}%`, top: `${y(value(l.id, l.to))}%`, background: swatch(l.colour), opacity: lit && lit !== l.id ? 0.25 : 1 }}
            />
          ))}
        {children}
      </div>
      {axis}
      <ol aria-label="Glory gained by then" className={`mt-1 flex gap-1 ${compact ? 'overflow-x-auto [scrollbar-width:none]' : 'max-h-13 flex-wrap overflow-y-auto'}`}>
        {ranked.map((l) => (
          <li key={l.id} className="shrink-0">
            <button
              type="button"
              aria-pressed={pinned === l.id}
              title={`${l.name}: ${value(l.id, at)} glory gained by then${l.to < at ? ' (fallen)' : ''}. Click to keep its line lit.`}
              onClick={() => setPinned(pinned === l.id ? null : l.id)}
              onMouseEnter={() => setPointed(l.id)}
              onMouseLeave={() => setPointed(null)}
              className={`flex items-center gap-1 rounded border px-1.5 py-0.5 whitespace-nowrap ${lit === l.id ? 'border-amber-400 bg-amber-900/60 text-amber-100' : 'border-neutral-700 text-neutral-200'}`}
              style={empireBand(l.colour)}
            >
              <span className={l.to < at ? 'italic' : 'font-semibold'}>
                {l.name}
                {l.to < at ? ' (fallen)' : ''}
              </span>
              <strong className="tabular-nums">{value(l.id, at)}</strong>
            </button>
          </li>
        ))}
      </ol>
    </div>
  )
}
