// The glory each empire earned in each turn (Lior, 23 Dec 2026: "a mode … of
// earned glory by turn by empire"), beside the running totals of
// ./GloryGraph.tsx: a column per turn over the timeline, as wide as the turn
// is there, stacked by empire in the order of what each earned that turn, the
// most on top (Lior, 23 Dec 2026: "order each stack bar by rank"); losses hang
// below the line, the worst lowest. Under it, who earned what in the turn
// shown, in the same order.
//
// As in the other graph the empires wear their counter colours, some of them
// alike, so the list names them all on buttons of their colour, and pointing
// at a piece or a name lights that empire in every turn. Pointing at a column
// lists its turn. Bought glory counts for the empire that paid, there too.

import { useMemo, useRef, useState, type ReactNode } from 'react'
import type { EmpireId } from '../../types.ts'
import { empireBand } from '../empireButton.ts'
import { Painted } from '../counterStripes.tsx'
import { gloryLines, gridStep, type GloryLine } from './GloryGraph.tsx'
import { glorySecret, type EarnedGlory, type WorldMoment } from './worldHistory.ts'

/** The turn whose earnings a moment shows: a Harvest's own turn, else the one being played; while that has none yet, the last that had. */
export function earnedTurn(m: WorldMoment, earned: EarnedGlory): number {
  const turn = m.events.findLast((e) => e.kind === 'harvest')?.turn ?? m.turn
  if (earned[turn]) return turn
  const before = Object.keys(earned).map(Number).filter((x) => x < turn)
  // Only a turn still to be scored falls back; one in the past that brought nothing says so.
  return before.length && Object.keys(earned).every((x) => Number(x) < turn) ? Math.max(...before) : turn
}

/** The empires that earned or lost glory in a turn (`row`), the most first; equals in the order they rose. */
function byRank(lines: GloryLine[], row: Record<EmpireId, number>): GloryLine[] {
  return lines.filter((l) => row[l.id]).sort((a, b) => row[b.id] - row[a.id])
}

interface Piece {
  id: EmpireId
  colour: string
  /** Its two ends on the glory axis. */
  from: number
  to: number
}

/** `children`: the timeline's slider, laid over the plot so dragging on the graph travels too. `axis`: the turns under it. */
export function GloryByTurn({ moments, at, compact = false, axis, children }: { moments: WorldMoment[]; at: number; compact?: boolean; axis: ReactNode; children: ReactNode }) {
  const plot = useRef<HTMLDivElement>(null)
  const [pointed, setPointed] = useState<{ turn?: number; id?: EmpireId } | null>(null)
  const [pinned, setPinned] = useState<EmpireId | null>(null)
  const end = Math.max(1, moments.length - 1)
  const earned = moments[moments.length - 1].earned
  const { lines, columns, low, high, step } = useMemo(() => {
    const lines = gloryLines(moments)
    const last = moments.length - 1
    const columns = Object.keys(earned).map(Number).map((turn) => {
      const next = moments.findIndex((m) => m.turn > turn)
      const right = next < 0 ? Math.max(1, last) : next
      const first = moments.findIndex((m) => m.turn >= turn)
      // A turn that has only just begun still gets a sliver.
      const left = Math.min(first < 0 ? last : first, right - 0.5)
      let up = 0
      let down = 0
      const pieces: Piece[] = []
      const ranked = byRank(lines, earned[turn])
      const piece = (l: GloryLine, from: number): Piece => ({ id: l.id, colour: l.colour, from, to: from + earned[turn][l.id] })
      // Both pile up away from the line: gains from the least, losses from the smallest.
      for (const l of ranked.filter((l) => earned[turn][l.id] > 0).reverse()) up = pieces[pieces.push(piece(l, up)) - 1].to
      for (const l of ranked.filter((l) => earned[turn][l.id] < 0)) down = pieces[pieces.push(piece(l, down)) - 1].to
      return { turn, left, right, pieces, up, down }
    })
    const high = Math.max(1, ...columns.map((c) => c.up))
    return { lines, columns, low: Math.min(0, ...columns.map((c) => c.down)), high: high * 1.18, step: gridStep(high) }
  }, [moments, earned])
  // Secret glory (option 11), as in the other graph.
  if (glorySecret(moments)) {
    return (
      <div className="relative mt-1 flex h-10 items-center justify-center rounded bg-neutral-900 text-neutral-400 focus-within:ring-2 focus-within:ring-amber-400">
        Glory is secret in this game.
        {children}
      </div>
    )
  }
  const y = (v: number) => ((high - v) / (high - low)) * 100
  const turn = pointed?.turn ?? earnedTurn(moments[at], earned)
  const lit = pointed?.id ?? pinned
  const row = earned[turn] ?? {}
  const ranked = byRank(lines, row)
  const point = (e: React.MouseEvent) => {
    const box = plot.current?.getBoundingClientRect()
    if (!box?.width) return
    const x = ((e.clientX - box.left) / box.width) * end
    const v = high - ((e.clientY - box.top) / box.height) * (high - low)
    const c = columns.find((c) => x >= c.left && x < c.right)
    setPointed(c ? { turn: c.turn, id: c.pieces.find((p) => v >= Math.min(p.from, p.to) && v < Math.max(p.from, p.to))?.id } : null)
  }
  const grid: number[] = []
  for (let v = step; v < high; v += step) grid.push(v)
  const signed = (n: number) => (n > 0 ? `+${n}` : `−${-n}`)
  return (
    <div onMouseLeave={() => setPointed(null)}>
      <div ref={plot} onMouseMove={point} className={`relative mt-1 rounded bg-neutral-900 focus-within:ring-2 focus-within:ring-amber-400 ${compact ? 'h-28' : 'h-40'}`}>
        <svg viewBox={`0 0 ${end} 100`} preserveAspectRatio="none" className="absolute inset-0 h-full w-full" role="img" aria-label="Glory earned by each empire in each turn">
          {grid.map((v) => (
            <line key={v} x1={0} x2={end} y1={y(v)} y2={y(v)} stroke="#404040" strokeWidth={1} vectorEffect="non-scaling-stroke" />
          ))}
          {columns.map((c) => (
            <g key={c.turn} data-turn={c.turn}>
              {c.turn === turn && <rect x={c.left} width={c.right - c.left} y={0} height={100} fill="#ffffff" fillOpacity={0.08} />}
              {c.pieces.map((p) => (
                // The edge, in the plot's own colour, keeps neighbours apart.
                <Painted key={p.id} colour={p.colour} step={end / 80} strong upright>
                  {(paint) => <rect data-earned={p.id} x={c.left} width={c.right - c.left} y={y(Math.max(p.from, p.to))} height={y(Math.min(p.from, p.to)) - y(Math.max(p.from, p.to))} fill={paint} stroke="#171717" strokeWidth={2} vectorEffect="non-scaling-stroke" opacity={lit && lit !== p.id ? 0.25 : 1} />}
                </Painted>
              ))}
            </g>
          ))}
          {low < 0 && <line x1={0} x2={end} y1={y(0)} y2={y(0)} stroke="#a3a3a3" strokeWidth={1} vectorEffect="non-scaling-stroke" />}
        </svg>
        {grid.map((v) => (
          <span key={v} className="pointer-events-none absolute left-1 -translate-y-full text-[10px] text-neutral-400" style={{ top: `${y(v)}%` }}>
            {v}
          </span>
        ))}
        {children}
      </div>
      {axis}
      <div className={`mt-1 flex items-start gap-1 ${compact ? '' : 'h-13'}`}>
        <span className="shrink-0 py-0.5 pr-1 text-neutral-400">
          Turn <strong className="text-neutral-100">{turn}</strong>
        </span>
        <ol aria-label={`Glory earned in turn ${turn}`} className={`flex min-w-0 flex-1 gap-1 ${compact ? 'overflow-x-auto [scrollbar-width:none]' : 'max-h-13 flex-wrap overflow-y-auto'}`}>
          {ranked.map((l) => (
            <li key={l.id} className="shrink-0">
              <button
                type="button"
                aria-pressed={pinned === l.id}
                title={`${l.name}: ${signed(row[l.id])} glory in turn ${turn}. Click to keep it lit in every turn.`}
                onClick={() => setPinned(pinned === l.id ? null : l.id)}
                onMouseEnter={() => setPointed({ turn, id: l.id })}
                className={`flex items-center gap-1 rounded border px-1.5 py-0.5 whitespace-nowrap ${lit === l.id ? 'border-amber-400 bg-amber-900/60 text-amber-100' : 'border-neutral-700 text-neutral-200'}`}
                style={empireBand(l.colour)}
              >
                <span className="font-semibold">{l.name}</span>
                <strong className="tabular-nums">{signed(row[l.id])}</strong>
              </button>
            </li>
          ))}
          {!ranked.length && <li className="py-0.5 text-neutral-500">No empire earned glory.</li>}
        </ol>
      </div>
    </div>
  )
}
