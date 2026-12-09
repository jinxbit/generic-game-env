// The graph of an empire's annals and sources (chronicleSources.ts
// sourcesGraph; Lior, 9 Dec 2026): the entries along a time line in the
// middle, the critique points above the entries they are about, the sources
// below the entry they are shown under, and the links between them: a source
// read with entries (grey), a source answering a critique point (amber,
// dashed), an entry following from an earlier one (arcs above the line), two
// sources sharing a device (red). Rival versions are coloured by the people
// they come from; a source in this people's voice written for another
// empire's annals shows "from <that empire>". Click a node for its text.

import { useMemo, useState } from 'react'
import { sourcesGraph, type SourcesGraphNode } from '../../chronicleSources.ts'
import type { GameState } from '../../rules.ts'
import { useZoomPan, ZOOM_HINT } from './useZoomPan.ts'

const COL = 190
const ENTRY_W = 170
const ENTRY_H = 44
const SRC_W = 170
const SRC_H = 34
const PT_W = 150
const PT_H = 26
const GAP = 10

const KIND_COLOUR: Record<string, string> = { oral: '#a78bfa', inscription: '#34d399', historian: '#60a5fa', rival: '#f87171' }
const CONF_DASH: Record<string, string> = { attested: '', probable: '4 2', disputed: '1 3' }
const KIND_LABEL: Record<string, string> = { oral: 'Oral', inscription: 'Inscription', historian: 'Historian', rival: 'Rival' }

function clip(text: string, n: number): string {
  return text.length > n ? `${text.slice(0, n - 1)}…` : text
}

export function SourcesGraph({ state, empire, nameOf, describe }: { state: GameState; empire: string; nameOf: (id: string) => string; describe: (id: string) => string }) {
  const graph = useMemo(() => sourcesGraph(state, empire), [state, empire])
  const [picked, setPicked] = useState<string | null>(null)

  const layout = useMemo(() => {
    const pos = new Map<string, { x: number; y: number; w: number; h: number }>()
    const entries = graph.nodes.filter((n) => n.type === 'annal')
    const points = graph.nodes.filter((n) => n.type === 'point')
    const sources = graph.nodes.filter((n) => n.type === 'source')
    const col = new Map(entries.map((n, i) => [n.id, i]))
    const colOf = (id: string): number | undefined => col.get(id) ?? graph.edges.filter((e) => e.from === id && e.type === 'reads').map((e) => col.get(e.to)).find((c) => c !== undefined)
    const reads = (id: string) => graph.edges.filter((e) => e.from === id && (e.type === 'reads' || e.type === 'about')).map((e) => colOf(e.to)).filter((c): c is number => c !== undefined)
    // Points: in rows above the line, at the mean column of their entries, pushed apart.
    const ptRows: number[][] = []
    const pointAt = points.map((p) => {
      const c = reads(p.id)
      return { p, x: c.length ? (c.reduce((t, x) => t + x, 0) / c.length) * COL + (ENTRY_W - PT_W) / 2 : 0 }
    }).sort((a, b) => a.x - b.x)
    for (const { p, x } of pointAt) {
      let row = 0
      while ((ptRows[row] ?? []).some((other) => Math.abs(other - x) < PT_W + GAP)) row++
      ;(ptRows[row] ??= []).push(x)
      pos.set(p.id, { x, y: row, w: PT_W, h: PT_H })
    }
    const ptBand = Math.max(1, ptRows.length) * (PT_H + GAP)
    const arcBand = 60
    const lineY = 30 + ptBand + arcBand
    for (const p of points) {
      const at = pos.get(p.id)!
      at.y = 20 + at.y * (PT_H + GAP)
    }
    entries.forEach((n, i) => pos.set(n.id, { x: i * COL, y: lineY, w: ENTRY_W, h: ENTRY_H }))
    // Sources: stacked under the first entry they read with.
    const stack = new Map<number, number>()
    for (const s of [...sources].sort((a, b) => (a.type === 'source' && b.type === 'source' ? a.layer - b.layer : 0))) {
      const c = reads(s.id)[0] ?? 0
      const k = stack.get(c) ?? 0
      stack.set(c, k + 1)
      const layer = s.type === 'source' ? s.layer : 1
      pos.set(s.id, { x: c * COL + (layer - 1) * 12, y: lineY + ENTRY_H + 30 + k * (SRC_H + GAP), w: SRC_W - (layer - 1) * 12, h: SRC_H })
    }
    const width = Math.max(1, entries.length) * COL + 20
    const height = lineY + ENTRY_H + 40 + Math.max(0, ...stack.values()) * (SRC_H + GAP)
    return { pos, width, height, lineY }
  }, [graph])
  const zoom = useZoomPan(layout.width, layout.height)

  const node = (id: string) => graph.nodes.find((n) => n.id === id)
  const centre = (id: string, side: 'top' | 'bottom' | 'mid' = 'mid') => {
    const p = layout.pos.get(id)!
    return { x: p.x + p.w / 2, y: side === 'top' ? p.y : side === 'bottom' ? p.y + p.h : p.y + p.h / 2 }
  }
  const lit = (id: string) => picked === null || picked === id || graph.edges.some((e) => (e.from === picked && e.to === id) || (e.to === picked && e.from === id))

  const peoples = [...new Set(graph.nodes.flatMap((n) => (n.type === 'source' && n.voiceEmpire ? [n.voiceEmpire] : [])))]

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-3 text-xs text-neutral-400">
        {Object.entries(KIND_LABEL).map(([k, l]) => (
          <span key={k} className="flex items-center gap-1">
            <span className="inline-block h-2 w-3 rounded-sm" style={{ background: KIND_COLOUR[k] }} /> {l}
          </span>
        ))}
        <span>border: solid attested · dashed probable · dotted disputed</span>
        <span className="text-amber-400">- - answers a critique point</span>
        <span className="text-red-400">— shares a device</span>
        <span className="text-sky-400">— rests on (deeper layer)</span>
        <span className="text-rose-400">··· disputes</span>
        <span>arcs: follows from</span>
        <span>{ZOOM_HINT}</span>
      </div>
      <div className="overflow-auto rounded border border-neutral-800 bg-neutral-950">
        <svg ref={zoom.ref} width={layout.width} height={layout.height} viewBox={zoom.viewBox} style={zoom.style} {...zoom.handlers} className="block select-none" onClick={() => setPicked(null)}>
          {/* follows-from arcs above the line */}
          {graph.edges
            .filter((e) => e.type === 'follows' && layout.pos.has(e.from) && layout.pos.has(e.to))
            .map((e, i) => {
              const a = centre(e.from, 'top')
              const b = centre(e.to, 'top')
              const lift = Math.min(55, 15 + Math.abs(a.x - b.x) / 8)
              return <path key={`f${i}`} d={`M${a.x},${a.y} C${a.x},${a.y - lift} ${b.x},${b.y - lift} ${b.x},${b.y}`} fill="none" stroke="#525252" strokeWidth={1.2} opacity={lit(e.from) && lit(e.to) ? 1 : 0.15} />
            })}
          {graph.edges
            .filter((e) => e.type !== 'follows' && layout.pos.has(e.from) && layout.pos.has(e.to))
            .map((e, i) => {
              const from = node(e.from)!
              const to = node(e.to)!
              const a = centre(e.from, from.type === 'point' ? 'bottom' : from.type === 'source' ? 'top' : 'mid')
              const b = centre(e.to, to.type === 'point' ? 'bottom' : to.type === 'annal' ? (from.type === 'point' ? 'top' : 'bottom') : 'mid')
              const stroke = e.type === 'answers' ? '#f59e0b' : e.type === 'device' ? '#ef4444' : e.type === 'rests' ? '#38bdf8' : e.type === 'disputes' ? '#f43f5e' : e.type === 'about' ? '#737373' : '#a3a3a3'
              const on = picked === null || e.from === picked || e.to === picked
              return <line key={`e${i}`} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={stroke} strokeWidth={e.type === 'answers' || e.type === 'rests' || e.type === 'disputes' ? 1.6 : 1} strokeDasharray={e.type === 'answers' ? '5 3' : e.type === 'disputes' ? '2 2' : undefined} opacity={on ? (e.type === 'answers' ? 0.8 : 0.55) : 0.06} />
            })}
          {graph.nodes.map((n) => {
            const p = layout.pos.get(n.id)
            if (!p) return null
            const on = lit(n.id)
            return (
              <g key={n.id} transform={`translate(${p.x},${p.y})`} opacity={on ? 1 : 0.25} className="cursor-pointer" onClick={(ev) => (ev.stopPropagation(), setPicked(n.id === picked ? null : n.id))}>
                <title>{describe(n.id)}</title>
                <NodeBox n={n} w={p.w} h={p.h} nameOf={nameOf} picked={picked === n.id} peoples={peoples} />
              </g>
            )
          })}
        </svg>
      </div>
      {picked && <p className="whitespace-pre-wrap rounded border border-neutral-800 p-2 text-xs text-neutral-300">{describe(picked)}</p>}
    </div>
  )
}

const PEOPLE_COLOURS = ['#fb7185', '#f97316', '#e879f9', '#fbbf24']

function NodeBox({ n, w, h, nameOf, picked, peoples }: { n: SourcesGraphNode; w: number; h: number; nameOf: (id: string) => string; picked: boolean; peoples: string[] }) {
  const ring = picked ? '#fbbf24' : undefined
  if (n.type === 'annal') {
    const fill = n.window === 'window' ? '#3f2d12' : n.window === 'after' ? '#1e293b' : '#262626'
    return (
      <>
        <rect width={w} height={h} rx={4} fill={fill} stroke={ring ?? (n.about ? '#d97706' : '#525252')} strokeWidth={picked ? 2 : 1} />
        <text x={8} y={17} fontSize={11} fill="#fcd34d">
          {clip(n.label, 26)}
        </text>
        <text x={8} y={33} fontSize={10} fill="#a3a3a3">
          {n.id} · {n.window === 'after' ? 'known future' : n.window === 'window' ? 'window' : 'earlier'}
          {n.about ? '' : ' · known to'}
        </text>
      </>
    )
  }
  if (n.type === 'point') {
    return (
      <>
        <rect width={w} height={h} rx={h / 2} fill="#1c1917" stroke={ring ?? '#78716c'} strokeWidth={picked ? 2 : 1} />
        <text x={10} y={17} fontSize={10} fill="#e7e5e4">
          <tspan fill="#fbbf24">{'●'.repeat(n.severity)}</tspan> {n.kind}: {clip(n.label, 16)}
        </text>
      </>
    )
  }
  const colour = n.voiceEmpire ? PEOPLE_COLOURS[peoples.indexOf(n.voiceEmpire) % PEOPLE_COLOURS.length] : KIND_COLOUR[n.kind]
  return (
    <>
      <rect width={w} height={h} rx={3} fill="#171717" stroke={ring ?? colour} strokeWidth={picked ? 2 : 1.5} strokeDasharray={picked ? undefined : CONF_DASH[n.confidence]} />
      <rect width={5} height={h} fill={colour} />
      <text x={11} y={14} fontSize={10} fill={colour}>
        {KIND_LABEL[n.kind]}
        {n.voiceEmpire ? ` · ${n.shared ? 'from ' : ''}${clip(nameOf(n.voiceEmpire), 14)}` : ''} · {n.confidence}
        {n.layer > 1 ? ` · L${n.layer}` : ''}
      </text>
      <text x={11} y={27} fontSize={9.5} fill="#a3a3a3">
        {clip(n.device || n.label, 32)}
      </text>
    </>
  )
}
