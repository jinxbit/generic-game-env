// One graph of every subject of the annals (chronicleSources.ts worldGraph;
// Lior, 9 Dec 2026: "There is one graph connecting all the entities."):
// empires on a ring, each person and place near the empire it shares the
// most with. A grey line joins two subjects the annals put in the same
// entry; an amber line, a source written for one that tells of the other
// (a person's story read by an empire, say). A white ring marks a subject
// whose own sources were written (reinforced, or drilled into). Hover for
// a name, click to open that subject's annals.

import { useMemo, useState } from 'react'
import { worldGraph, type WorldNode } from '../../chronicleSources.ts'
import type { GameState } from '../../rules.ts'
import { useZoomPan, ZOOM_HINT } from './useZoomPan.ts'

const SIZE = 920
const MID = SIZE / 2
const RING = 330
const COLOUR: Record<WorldNode['kind'], string> = { empire: '#f59e0b', person: '#38bdf8', place: '#34d399', record: '#c084fc' }

/** A record or its keeper (chronicleRecords.ts): hidden with the Records toggle. */
const isRecordNode = (id: string) => id.startsWith('record:') || id.startsWith('keeper:')

export function WorldGraph({ state, current, nameOf, onPick }: { state: GameState; current: string; nameOf: (id: string) => string; onPick: (id: string) => void }) {
  const [records, setRecords] = useState(true)
  const graph = useMemo(() => {
    const g = worldGraph(state)
    return records ? g : { nodes: g.nodes.filter((n) => !isRecordNode(n.id)), edges: g.edges.filter((e) => !isRecordNode(e.a) && !isRecordNode(e.b)) }
  }, [state, records])
  const [hover, setHover] = useState<string | null>(null)
  const zoom = useZoomPan(SIZE, SIZE)
  const focus = hover ?? current

  const pos = useMemo(() => {
    const at = new Map<string, { x: number; y: number }>()
    const empires = graph.nodes.filter((n) => n.kind === 'empire')
    empires.forEach((n, i) => {
      const a = (i / Math.max(1, empires.length)) * 2 * Math.PI - Math.PI / 2
      at.set(n.id, { x: MID + RING * Math.cos(a), y: MID + RING * Math.sin(a) })
    })
    // Each person or place goes near the empire it shares the most with (entries and sources), else in the middle.
    const weight = new Map<string, Map<string, number>>()
    for (const e of graph.edges) {
      for (const [a, b] of [[e.a, e.b], [e.b, e.a]]) {
        if (!b.startsWith('empire:')) continue
        const m = weight.get(a) ?? new Map<string, number>()
        m.set(b, (m.get(b) ?? 0) + e.entries + 2 * e.sources + 3 * e.path)
        weight.set(a, m)
      }
    }
    const around = new Map<string, number>()
    for (const n of graph.nodes.filter((x) => x.kind !== 'empire')) {
      const home = [...(weight.get(n.id) ?? new Map()).entries()].sort((a, b) => b[1] - a[1])[0]?.[0]
      const centre = (home && at.get(home)) || { x: MID, y: MID }
      const key = home ?? 'middle'
      const k = around.get(key) ?? 0
      around.set(key, k + 1)
      // Spread on a spiral around the home, leaning inward (towards the middle of the ring).
      const inward = Math.atan2(MID - centre.y, MID - centre.x)
      const a = inward + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.42
      const r = 48 + 9 * Math.floor(k / 3)
      at.set(n.id, { x: centre.x + r * Math.cos(a), y: centre.y + r * Math.sin(a) })
    }
    return at
  }, [graph])

  const near = new Set(graph.edges.filter((e) => e.a === focus || e.b === focus).flatMap((e) => [e.a, e.b]))
  const radius = (n: WorldNode) => (n.kind === 'empire' ? 9 + Math.sqrt(n.entries) * 2 : 3 + Math.sqrt(n.entries) * 1.6)
  const name = (n: WorldNode) => (n.kind === 'empire' ? nameOf(n.id) : n.name)

  return (
    <div className="flex flex-col gap-1">
      <div className="flex flex-wrap gap-3 text-xs text-neutral-400">
        <span><span style={{ color: COLOUR.empire }}>●</span> empire</span>
        <span><span style={{ color: COLOUR.person }}>●</span> person</span>
        <span><span style={{ color: COLOUR.place }}>●</span> place</span>
        <span><span style={{ color: COLOUR.record }}>◆</span> record</span>
        <span>— grey: in the same entry · <span className="text-amber-400">amber</span>: a source of one tells of the other · <span className="text-purple-400">purple</span>: a record's keeper, people and path · white ring: has its own sources</span>
        <span>{ZOOM_HINT}</span>
        <label className="flex items-center gap-1">
          <input type="checkbox" checked={records} onChange={(e) => setRecords(e.target.checked)} /> Records
        </label>
      </div>
      <div className="overflow-auto rounded border border-neutral-800 bg-neutral-950">
        <svg ref={zoom.ref} className="h-auto w-full max-w-[920px] select-none" viewBox={zoom.viewBox} style={zoom.style} {...zoom.handlers} role="img" aria-label="Every empire, person and place of the annals">
          {graph.edges.map((e) => {
            const a = pos.get(e.a)
            const b = pos.get(e.b)
            if (!a || !b) return null
            const lit = e.a === focus || e.b === focus
            return (
              <g key={`${e.a} ${e.b}`}>
                {e.entries > 0 && <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#737373" strokeWidth={Math.min(4, 0.6 + e.entries * 0.5)} opacity={lit ? 0.9 : 0.07} />}
                {e.path > 0 && <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#c084fc" strokeWidth={Math.min(3, 0.8 + e.path * 0.5)} strokeDasharray="2 3" opacity={lit ? 0.95 : 0.12} />}
                {e.sources > 0 && <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#f59e0b" strokeWidth={Math.min(4, 0.8 + e.sources * 0.6)} strokeDasharray="5 3" opacity={lit ? 0.95 : 0.16} />}
              </g>
            )
          })}
          {graph.nodes.map((n) => {
            const p = pos.get(n.id)
            if (!p) return null
            const lit = n.id === focus || near.has(n.id)
            const label = n.kind === 'empire' || n.id === current || (hover !== null && lit) || (n.entries >= 3 && n.kind !== 'record' && !isRecordNode(n.id))
            return (
              <g key={n.id} className="cursor-pointer" onClick={() => onPick(n.id)} onMouseEnter={() => setHover(n.id)} onMouseLeave={() => setHover(null)} opacity={focus && !lit && hover !== null ? 0.35 : 1}>
                <title>{`${name(n)} (${n.kind}) · ${n.entries} ${n.entries === 1 ? 'entry' : 'entries'}, ${n.sources} sources`}</title>
                {n.kind === 'record' ? (
                  <rect x={p.x - 5} y={p.y - 5} width={10} height={10} transform={`rotate(45 ${p.x} ${p.y})`} fill={COLOUR.record} stroke={n.id === current ? '#fde68a' : n.reinforced ? '#fafafa' : '#0a0a0a'} strokeWidth={n.id === current ? 3 : n.reinforced ? 2 : 1} />
                ) : (
                  <circle cx={p.x} cy={p.y} r={radius(n)} fill={COLOUR[n.kind]} stroke={n.id === current ? '#fde68a' : n.reinforced ? '#fafafa' : '#0a0a0a'} strokeWidth={n.id === current ? 3 : n.reinforced ? 2 : 1} />
                )}
                {label && (
                  <text x={p.x} y={p.y - radius(n) - 3} textAnchor="middle" fontSize={n.kind === 'empire' ? 12 : 10} fill={n.kind === 'empire' ? '#fde68a' : '#d4d4d4'} stroke="#0a0a0a" strokeWidth={3} paintOrder="stroke">
                    {name(n)}
                  </text>
                )}
              </g>
            )
          })}
        </svg>
      </div>
    </div>
  )
}
