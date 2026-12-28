// A small column chart with one column per turn, for the Empire history panel
// (./EmpireHistory.tsx): gains stand on the line, losses hang below it. It has
// to work in a dock a few hundred pixels wide and on a phone, so it carries no
// numbers but its scale: pointing at a turn reads it out in the title row, and
// clicking one picks it (`onPick`), which is how a phone reads a turn too.
//
// Gains are blue and losses orange in every graph, told apart by side as well
// as colour.

import { useState, type ReactNode } from 'react'
import { gridStep } from './GloryGraph.tsx'

export const GAIN = '#338ced'
export const LOSS = '#e76624'
export const EVEN = '#8a8a8a'
/** The dashed average line, and its key. */
export const AVERAGE = '#d4d4d4'

export interface Piece {
  /** Above the line when positive, below when negative. */
  n: number
  colour: string
}

export function TurnChart({ title, turns, pieces, read, picked, onPick, height = 'h-24', axis = true, average = null, label = title, scale }: {
  title: string
  /** The title as shown, where it is more than text. */
  label?: ReactNode
  /** How far up and down it reaches at least, so several graphs share a scale. */
  scale?: { high: number; low: number }
  turns: number[]
  /** A turn's column, from the line outwards. */
  pieces: (turn: number) => Piece[]
  /** The turn in words; with null, all of them. */
  read: (turn: number | null) => string
  picked: number | null
  onPick: (turn: number | null) => void
  height?: string
  /** Number the turns underneath. */
  axis?: boolean
  /** A dashed line at this height, over the columns; the ChartKey names it. */
  average?: number | null
}) {
  const [pointed, setPointed] = useState<number | null>(null)
  const columns = turns.map((turn) => {
    const all = pieces(turn).filter((p) => p.n)
    const sum = (sign: 1 | -1) => all.reduce((n, p) => n + Math.max(0, p.n * sign), 0)
    return { turn, up: all.filter((p) => p.n > 0), down: all.filter((p) => p.n < 0), high: sum(1), low: sum(-1) }
  })
  const high = Math.max(scale?.high ?? 0, ...columns.map((c) => c.high), columns.some((c) => c.low) ? 0 : 1)
  const low = Math.max(scale?.low ?? 0, ...columns.map((c) => c.low))
  const span = (high + low) * 1.08 || 1
  const pct = (n: number) => `${(n / span) * 100}%`
  const line = (high / (high + low || 1)) * 100
  const step = gridStep(Math.max(high, low, 1))
  const grid: number[] = []
  for (let v = step; v <= high; v += step) grid.push(v)
  for (let v = step; v <= low; v += step) grid.push(-v)
  // Room for about one number per 24 px of a narrow dock.
  const every = Math.ceil(turns.length / 9)
  const shown = pointed ?? picked
  return (
    <figure className="m-0" aria-label={title}>
      <figcaption className="flex items-baseline gap-2">
        <span className="shrink-0 font-semibold text-neutral-300">{label}</span>
        <span className="ml-auto min-w-0 truncate text-neutral-400 tabular-nums" title={read(shown)}>
          {read(shown)}
        </span>
      </figcaption>
      <div className="mt-0.5 flex gap-1">
        <div className={`relative w-5 shrink-0 text-right text-[10px] text-neutral-500 tabular-nums ${height}`} aria-hidden>
          {[0, ...grid].map((v) => (
            <span key={v} className="absolute right-0 -translate-y-1/2" style={{ top: `calc(${line}% - ${pct(v)})` }}>
              {Math.abs(v)}
            </span>
          ))}
        </div>
        <div className={`relative flex min-w-0 flex-1 ${height}`} onMouseLeave={() => setPointed(null)}>
          {grid.map((v) => (
            <div key={v} className="pointer-events-none absolute inset-x-0 h-px bg-neutral-800" style={{ top: `calc(${line}% - ${pct(v)})` }} />
          ))}
          <div className="pointer-events-none absolute inset-x-0 h-px bg-neutral-600" style={{ top: `${line}%` }} />
          {average !== null && <div data-average className="pointer-events-none absolute inset-x-0 z-10 border-t-[1.5px] border-dashed" style={{ top: `calc(${line}% - ${pct(average)})`, borderColor: AVERAGE }} />}
          {columns.map((c) => (
            <button
              key={c.turn}
              type="button"
              data-key-role="info"
              aria-pressed={picked === c.turn}
              aria-label={read(c.turn)}
              onMouseEnter={() => setPointed(c.turn)}
              onFocus={() => setPointed(c.turn)}
              onBlur={() => setPointed(null)}
              onClick={() => onPick(picked === c.turn ? null : c.turn)}
              className={`relative h-full min-w-0 flex-1 rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${picked === c.turn ? 'bg-amber-400/20' : pointed === c.turn ? 'bg-white/10' : ''}`}
            >
              <span className="absolute inset-x-0 mx-auto flex w-[calc(100%-2px)] max-w-6 flex-col-reverse gap-px" style={{ bottom: `${100 - line}%`, height: pct(c.high) }}>
                {c.up.map((p, i) => (
                  <span key={i} className="block min-h-0 last:rounded-t-sm" style={{ flex: `${p.n} 1 0`, background: p.colour }} />
                ))}
              </span>
              <span className="absolute inset-x-0 mx-auto flex w-[calc(100%-2px)] max-w-6 flex-col gap-px" style={{ top: `${line}%`, height: pct(c.low) }}>
                {c.down.map((p, i) => (
                  <span key={i} className="block min-h-0 last:rounded-b-sm" style={{ flex: `${-p.n} 1 0`, background: p.colour }} />
                ))}
              </span>
            </button>
          ))}
        </div>
      </div>
      {axis && (
        <div className="flex pl-6 text-[10px] text-neutral-500 tabular-nums" aria-hidden>
          {turns.map((turn, i) => (
            <span key={turn} className="flex min-w-0 flex-1 justify-center overflow-visible whitespace-nowrap">
              {i % every === 0 ? turn : ''}
            </span>
          ))}
        </div>
      )}
    </figure>
  )
}

/** What the colours of a graph stand for. */
export function ChartKey({ items }: { items: { colour: string; label: string; dashed?: boolean }[] }) {
  return (
    <ul className="flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-neutral-400">
      {items.map((x) => (
        <li key={x.label} className="flex items-center gap-1">
          {x.dashed ? <span className="w-4 border-t-[1.5px] border-dashed" style={{ borderColor: x.colour }} /> : <span className="h-2 w-2 rounded-sm" style={{ background: x.colour }} />}
          {x.label}
        </li>
      ))}
    </ul>
  )
}
