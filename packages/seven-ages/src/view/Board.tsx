// The world map, drawn from the map data's area positions (MapArea.x/y on the
// map's canvas, 1000×600 unless the map says otherwise). A map with traced
// outlines (view/mapShapes.ts, e.g. the CE world map) is drawn as its areas,
// filled by terrain, with each area's marker at its label point; rivers run
// along the two areas' shared edge (MAP_EDGES), and crossing arrows and
// canals span the narrowest gap between the two areas (MAP_LINKS).
// Any other map is drawn
// as nodes joined by its borders (rivers blue, crossing arrows dashed, canals
// gold). Seas are blue. Units are coloured
// pips by counter set; cities, capitals, forts, temples, leaders, artefacts
// and disorder are marked on the node. Clicking an area selects it.
//
// An outlined map is big and dense, so it sits in a scrollable viewport:
// zoom with the buttons (or Ctrl/⌘ + wheel, around the pointer), scroll
// with the wheel or scrollbars, or drag to pan (a drag never counts as a
// click on an area). The zoom is remembered per browser.

import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type WheelEvent as ReactWheelEvent } from 'react'
import { parseCounterSet, COLOUR_HEX } from '../data/units.ts'
import type { AreaId, GameData, MapData } from '../types.ts'
import { MAP_EDGES, MAP_LINKS, MAP_SHAPES } from './mapShapes.ts'

const TERRAIN_FILL: Record<string, string> = {
  fertile: '#4d7c0f',
  forest: '#166534',
  jungle: '#065f46',
  mountain: '#78716c',
  steppe: '#a3a35a',
  tundra: '#cbd5e1',
  desert: '#d6a85c',
}

export function unitColour(set: string): string {
  if (set === 'kingdom') return COLOUR_HEX.kingdom.striped
  const { colour, shade } = parseCounterSet(set)
  return COLOUR_HEX[colour]?.[shade] ?? '#999'
}

type MapProps = { map: MapData; game?: GameData; selected?: AreaId | null; onSelect?: (id: AreaId) => void; highlight?: AreaId[] }

const ZOOMS = [1, 1.5, 2, 3, 4, 6]
const ZOOM_KEY = 'seven-ages:mapZoom'

function savedZoom(): number {
  try {
    const z = Number(localStorage.getItem(ZOOM_KEY))
    return ZOOMS.includes(z) ? z : 2
  } catch {
    return 2
  }
}

/** The map: an outlined map in a scrollable, zoomable viewport; a schematic map as is. */
export function MapSvg(props: MapProps) {
  if (!MAP_SHAPES[props.map.id]) return <MapDrawing {...props} />
  return <ScrollableMap {...props} />
}

function ScrollableMap(props: MapProps) {
  const box = useRef<HTMLDivElement>(null)
  const [zoom, setZoom] = useState(savedZoom)
  // Where to keep still while zooming: a point of the map (0-1) and where it sits in the viewport (px).
  const anchor = useRef<{ fx: number; fy: number; vx: number; vy: number } | null>(null)
  const drag = useRef<{ x: number; y: number; left: number; top: number; moved: boolean } | null>(null)
  const swallowClick = useRef(false)

  useEffect(() => {
    try {
      localStorage.setItem(ZOOM_KEY, String(zoom))
    } catch {
      // private mode: the zoom just isn't remembered
    }
  }, [zoom])

  useLayoutEffect(() => {
    const el = box.current
    const a = anchor.current
    if (!el || !a) return
    el.scrollLeft = a.fx * el.scrollWidth - a.vx
    el.scrollTop = a.fy * el.scrollHeight - a.vy
    anchor.current = null
  }, [zoom])

  const zoomTo = (next: number, vx?: number, vy?: number) => {
    const el = box.current
    if (!el || next === zoom) return
    const x = vx ?? el.clientWidth / 2
    const y = vy ?? el.clientHeight / 2
    anchor.current = { fx: (el.scrollLeft + x) / el.scrollWidth, fy: (el.scrollTop + y) / el.scrollHeight, vx: x, vy: y }
    setZoom(next)
  }
  const step = (dir: 1 | -1, vx?: number, vy?: number) => {
    const i = ZOOMS.indexOf(zoom)
    zoomTo(ZOOMS[Math.max(0, Math.min(ZOOMS.length - 1, i + dir))], vx, vy)
  }

  const onWheel = (e: ReactWheelEvent<HTMLDivElement>) => {
    if (!e.ctrlKey && !e.metaKey) return
    e.preventDefault()
    const r = e.currentTarget.getBoundingClientRect()
    step(e.deltaY < 0 ? 1 : -1, e.clientX - r.left, e.clientY - r.top)
  }
  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'mouse' || e.button !== 0) return // touch scrolls natively
    const el = e.currentTarget
    drag.current = { x: e.clientX, y: e.clientY, left: el.scrollLeft, top: el.scrollTop, moved: false }
  }
  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = drag.current
    if (!d) return
    const dx = e.clientX - d.x
    const dy = e.clientY - d.y
    if (!d.moved && Math.abs(dx) + Math.abs(dy) < 5) return
    if (!d.moved) e.currentTarget.setPointerCapture(e.pointerId)
    d.moved = true
    e.currentTarget.scrollLeft = d.left - dx
    e.currentTarget.scrollTop = d.top - dy
  }
  const onPointerUp = () => {
    swallowClick.current = drag.current?.moved ?? false
    drag.current = null
  }
  const button = 'h-8 min-w-8 rounded bg-neutral-800 px-2 text-sm text-neutral-100 hover:bg-neutral-700 disabled:opacity-40'
  return (
    <div className="relative">
      <div
        ref={box}
        className="max-h-[75vh] cursor-grab overflow-auto overscroll-contain rounded-lg bg-sky-950 active:cursor-grabbing"
        onWheel={onWheel}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onClickCapture={(e) => {
          if (swallowClick.current) {
            e.stopPropagation()
            swallowClick.current = false
          }
        }}
      >
        <div style={{ width: `${zoom * 100}%` }}>
          <MapDrawing {...props} />
        </div>
      </div>
      <div className="absolute top-2 right-4 flex items-center gap-1 rounded bg-neutral-900/80 p-1">
        <button type="button" className={button} onClick={() => step(-1)} disabled={zoom === ZOOMS[0]} aria-label="Zoom out">
          −
        </button>
        <span className="w-10 text-center text-xs text-neutral-300">{zoom}×</span>
        <button type="button" className={button} onClick={() => step(1)} disabled={zoom === ZOOMS[ZOOMS.length - 1]} aria-label="Zoom in">
          +
        </button>
        <button type="button" className={button} onClick={() => zoomTo(1)} disabled={zoom === 1}>
          Fit
        </button>
      </div>
    </div>
  )
}

function MapDrawing({ map, game, selected, onSelect, highlight }: MapProps) {
  const pos = new Map(map.areas.map((a) => [a.id, a]))
  const shapes = MAP_SHAPES[map.id]
  const edges = MAP_EDGES[map.id]
  const links = MAP_LINKS[map.id]
  // Outlined maps are dense: smaller markers and labels.
  const k = shapes ? 0.45 : 1
  return (
    <svg viewBox={`0 0 ${map.width ?? 1000} ${map.height ?? 600}`} className="block h-auto w-full rounded-lg bg-sky-950" role="img" aria-label={`Map: ${map.name}`}>
      {shapes &&
        // Seas first: a sea's outline is traced with its islands filled in,
        // so drawn after an island it would paint over it.
        [...map.areas].sort((a, b) => Number(a.kind === 'land') - Number(b.kind === 'land')).map((a) =>
          shapes[a.id] ? (
            <path
              key={`shape-${a.id}`}
              d={shapes[a.id]}
              fill={a.kind === 'land' ? TERRAIN_FILL[a.terrain ?? 'fertile'] : a.kind === 'ocean' ? '#0c4a6e' : '#0369a1'}
              stroke={selected === a.id ? '#fbbf24' : highlight?.includes(a.id) ? '#f472b6' : '#0f172a'}
              strokeWidth={selected === a.id || highlight?.includes(a.id) ? 1.5 : 0.4}
              opacity={a.kind === 'land' ? 0.85 : 0.7}
              onClick={() => onSelect?.(a.id)}
              style={{ cursor: onSelect ? 'pointer' : undefined }}
            />
          ) : null,
        )}
      {map.borders.map((b, i) => {
        const a = pos.get(b.a)
        const c = pos.get(b.b)
        if (!a || !c || b.wrap) return null
        if (shapes && !b.river && !b.arrow && !b.canal) return null
        const stroke = b.canal ? '#facc15' : b.river ? '#38bdf8' : b.arrow ? '#e5e7eb' : '#475569'
        // A river on an outlined map runs along the two areas' shared edge.
        const edge = b.river ? (edges?.[`${b.a}|${b.b}`] ?? edges?.[`${b.b}|${b.a}`]) : undefined
        if (edge) return <path key={i} d={edge} stroke={stroke} strokeWidth={1.6} fill="none" strokeLinecap="round" strokeLinejoin="round" pointerEvents="none" />
        // A crossing or canal spans the narrowest gap between the two areas.
        const link = !b.river ? (links?.[`${b.a}|${b.b}`] ?? links?.[`${b.b}|${b.a}`]) : undefined
        if (link) return <path key={i} d={link} stroke={stroke} strokeWidth={b.canal ? 2.5 : 1.8} fill="none" strokeLinecap="round" strokeDasharray={b.arrow ? '3 2' : undefined} pointerEvents="none" />
        return <line key={i} x1={a.x} y1={a.y} x2={c.x} y2={c.y} stroke={stroke} strokeWidth={b.river || b.canal ? 3 : 1.5} strokeDasharray={b.arrow ? '6 4' : undefined} opacity={0.8} />
      })}
      {map.areas.map((a) => {
        const st = game?.areas[a.id]
        const units = game ? Object.values(game.units).filter((u) => u.area === a.id) : []
        const leaders = game ? Object.values(game.leaders).filter((l) => l.area === a.id) : []
        const isSel = selected === a.id
        const r = (a.kind === 'land' ? 16 : 20) * k
        if (shapes && !st?.city && !units.length && !leaders.length && !st?.heldBy && !isSel && !highlight?.includes(a.id)) {
          return (
            <text key={a.id} x={a.x} y={a.y} textAnchor="middle" fontSize={5} fill="#e2e8f0" pointerEvents="none">
              {a.name}
            </text>
          )
        }
        const fill = a.kind === 'land' ? TERRAIN_FILL[a.terrain ?? 'fertile'] : a.kind === 'ocean' ? '#0c4a6e' : '#0369a1'
        const holder = st?.heldBy && st.heldBy !== 'kingdom' ? game?.empires[st.heldBy] : null
        return (
          <g key={a.id} onClick={() => onSelect?.(a.id)} style={{ cursor: onSelect ? 'pointer' : undefined }}>
            <title>{`${a.name} (${a.grid}) — ${a.kind === 'land' ? a.terrain : a.kind}${a.resources?.length ? `, ${a.resources.join(', ')}` : ''}${a.religiousSite ? `, holy site of ${a.religiousSite}` : ''}${holder ? `\nheld by the ${holder.name}` : ''}${units.length ? `\n${units.length} unit(s)` : ''}`}</title>
            <circle cx={a.x} cy={a.y} r={r} fill={fill} stroke={isSel ? '#fbbf24' : highlight?.includes(a.id) ? '#f472b6' : holder ? unitColour(holder.counterSet) : '#1e293b'} strokeWidth={(isSel ? 4 : holder ? 3 : 1.5) * k} opacity={a.kind === 'land' ? 1 : 0.6} />
            {st?.disordered && <circle cx={a.x} cy={a.y} r={r + 4 * k} fill="none" stroke="#ef4444" strokeWidth={2 * k} strokeDasharray="3 3" />}
            {st && st.city > 0 && (
              <text x={a.x} y={a.y + 4 * k} textAnchor="middle" fontSize={11 * k} fontWeight={700} fill={st.capitalOf ? '#fde047' : '#fff'}>
                {st.capitalOf ? `★${st.city}` : st.city}
              </text>
            )}
            {st?.fort && <rect x={a.x - r - 2 * k} y={a.y - r - 2 * k} width={7 * k} height={7 * k} fill="#e5e7eb" />}
            {st?.temple && <text x={a.x + r - 2 * k} y={a.y - r + 4 * k} fontSize={10 * k} fill="#fef3c7">⛪</text>}
            {!!st?.artefacts.length && <text x={a.x - r - 4 * k} y={a.y + r + 2 * k} fontSize={10 * k} fill="#a7f3d0">◆{st.artefacts.length}</text>}
            {a.religiousSite && <text x={a.x + r - 4 * k} y={a.y + r + 2 * k} fontSize={9 * k} fill="#fde68a">✦</text>}
            {leaders.length > 0 && <text x={a.x - 4 * k} y={a.y - r - 3 * k} fontSize={10 * k} fill="#fbbf24">{'♛'.repeat(Math.min(3, leaders.length))}</text>}
            {units.slice(0, 8).map((u, i) => (
              <rect key={u.id} x={a.x + (-16 + (i % 4) * 8) * k} y={a.y + r + (4 + Math.floor(i / 4) * 8) * k} width={7 * k} height={7 * k} fill={unitColour(u.set)} stroke="#000" strokeWidth={0.5} />
            ))}
            {units.length > 8 && <text x={a.x + 18 * k} y={a.y + r + 12 * k} fontSize={9 * k} fill="#fff">+{units.length - 8}</text>}
            <text x={a.x} y={a.y - r - (leaders.length ? 13 : 3) * k} textAnchor="middle" fontSize={9 * k} fill="#e2e8f0">{a.name}</text>
          </g>
        )
      })}
    </svg>
  )
}
