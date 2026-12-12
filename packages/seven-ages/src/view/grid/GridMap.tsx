// The grid map: the CE world map redrawn as squares (data/maps/ceGrid.ts,
// ./gridLayout.ts). Every land area is one square, a sea a right-angled shape
// of squares, an island a smaller square laid on its sea, all kept where they
// lie relative to their neighbours. Squares are big enough to tap on a phone
// and to show the terrain (the square's colour) and what stands there (the
// same site and stack tokens as the map, ../MapPieces.tsx).
//
// It takes the map's props (../Board.tsx MapProps), so the table swaps one for
// the other: highlights, badges, tints, planned-move arrows, the radial unit
// menu and clicks all work the same. The phone opens on it; on a desktop the
// map-mode bar chooses Map or Grid.
//
// The world wraps east to west, as the printed map does: three copies of the
// grid sit side by side and the scroll position jumps by one copy whenever it
// leaves the middle one, so the map scrolls round without end. Neighbours that
// sit one square apart (or across a crossing arrow) are joined by a dashed
// connector: a connector means you can cross.

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { AreaId, MapArea } from '../../types.ts'
import { TERRAIN_FILL, unitColour, type MapProps } from '../Board.tsx'
import { DEFAULT_LAYERS, Site, StackFan, StackPeek, stacksIn, StackToken, TOKEN, type Detail, type StackInfo, LEADER_SIDE } from '../MapPieces.tsx'
import { cellsOf, dx, gridDistance, gridFor, type Cell, type GridLayout } from './gridLayout.ts'

/** A square, in drawing units. */
const S = 24
/** On-screen pixels per square, smallest to largest. */
const ZOOMS = [18, 26, 36, 48, 64, 84]
const ZOOM_KEY = 'seven-ages:gridZoom'
const SEA_SHADES = ['#0369a1', '#0e7490', '#1d4ed8', '#0284c7']
const OCEAN_SHADES = ['#0c4a6e', '#164e63', '#1e3a8a']

function savedZoom(): number {
  try {
    const z = Number(localStorage.getItem(ZOOM_KEY))
    if (ZOOMS.includes(z)) return z
  } catch {
    // private mode
  }
  return typeof window !== 'undefined' && window.innerWidth < 900 ? 48 : 36
}

/** Everything about the layout that doesn't change with the game: shades, sea outlines, connectors. */
function useStatic(g: GridLayout, map: MapProps['map']) {
  return useMemo(() => {
    const byId = new Map(map.areas.map((a) => [a.id, a]))
    const owner = new Map<string, string>()
    for (const [id, cs] of g.cells) for (const [x, y] of cs) owner.set(`${x},${y}`, id)
    const at = (x: number, y: number) => owner.get(`${((x % g.w) + g.w) % g.w},${y}`)
    // Seas next to each other get different shades, so where one ends shows.
    const shade = new Map<string, string>()
    const seas = [...g.cells.keys()].filter((id) => byId.get(id)?.kind !== 'land')
    for (const id of seas) {
      const near = new Set<string>()
      for (const [x, y] of g.cells.get(id)!)
        for (let i = -2; i <= 2; i++)
          for (let j = -2; j <= 2; j++) {
            const o = at(x + i, y + j)
            if (o && o !== id && shade.has(o)) near.add(shade.get(o)!)
          }
      const pal = byId.get(id)?.kind === 'ocean' ? OCEAN_SHADES : SEA_SHADES
      shade.set(id, pal.find((c) => !near.has(c)) ?? pal[0])
    }
    // Each area's outline (where its squares meet another area's or nothing), as one path.
    const outline = new Map<string, string>()
    for (const [id, cs] of g.cells) {
      let d = ''
      for (const [x, y] of cs) {
        const X = x * S
        const Y = y * S
        if (at(x, y - 1) !== id) d += `M${X} ${Y}h${S}`
        if (at(x + 1, y) !== id) d += `M${X + S} ${Y}v${S}`
        if (at(x, y + 1) !== id) d += `M${X} ${Y + S}h${S}`
        if (at(x - 1, y) !== id) d += `M${X} ${Y}v${S}`
      }
      outline.set(id, d)
    }
    // Where two seas meet: a quiet dashed line along the shared edges.
    let seams = ''
    for (const [id, cs] of g.cells) {
      if (byId.get(id)?.kind === 'land') continue
      for (const [x, y] of cs) {
        const r = at(x + 1, y)
        const b = at(x, y + 1)
        if (r && r !== id && byId.get(r)?.kind !== 'land') seams += `M${(x + 1) * S} ${y * S}v${S}`
        if (b && b !== id && byId.get(b)?.kind !== 'land') seams += `M${x * S} ${(y + 1) * S}h${S}`
      }
    }
    // Neighbours that don't touch: a connector between their nearest squares (the far end unwrapped).
    const connectors: { a: string; b: string; x1: number; y1: number; x2: number; y2: number; arrow: boolean }[] = []
    for (const b of map.borders) {
      if (gridDistance(g, b.a, b.b) <= 1) continue
      let best: { p: Cell; q: Cell; d: number } | null = null
      for (const p of cellsOf(g, b.a))
        for (const q of cellsOf(g, b.b)) {
          const d = Math.max(Math.abs(dx(p[0], q[0], g.w)), Math.abs(p[1] - q[1]))
          if (!best || d < best.d) best = { p, q, d }
        }
      if (!best) continue
      const qx = best.p[0] + dx(best.p[0], best.q[0], g.w)
      const ux = qx - best.p[0]
      const uy = best.q[1] - best.p[1]
      const m = Math.max(Math.abs(ux), Math.abs(uy)) || 1
      // From the edge of one square to the edge of the other.
      connectors.push({
        a: b.a,
        b: b.b,
        x1: (best.p[0] + 0.5 + (0.5 * ux) / m) * S,
        y1: (best.p[1] + 0.5 + (0.5 * uy) / m) * S,
        x2: (qx + 0.5 - (0.5 * ux) / m) * S,
        y2: (best.q[1] + 0.5 - (0.5 * uy) / m) * S,
        arrow: Boolean(b.arrow),
      })
    }
    return { byId, shade, outline, seams, connectors }
  }, [g, map])
}

export function GridMap(props: MapProps) {
  const g = gridFor(props.map.id)
  if (!g) return null
  return <GridScroller {...props} grid={g} />
}

function GridScroller(props: MapProps & { grid: GridLayout }) {
  const g = props.grid
  const box = useRef<HTMLDivElement>(null)
  const [zoom, setZoom] = useState(savedZoom)
  const tile = g.w * zoom
  // Keep the middle of the view where it was across a zoom.
  const keep = useRef<{ fx: number; fy: number } | null>(null)
  const drag = useRef<{ x: number; y: number; left: number; top: number; moved: boolean } | null>(null)
  const swallowClick = useRef(false)

  const changeZoom = (next: number) => {
    const el = box.current
    if (el) keep.current = { fx: (el.scrollLeft + el.clientWidth / 2) / (3 * tile), fy: (el.scrollTop + el.clientHeight / 2) / (g.h * zoom) }
    setZoom(next)
    try {
      localStorage.setItem(ZOOM_KEY, String(next))
    } catch {
      // private mode
    }
  }
  useLayoutEffect(() => {
    const el = box.current
    if (!el || !keep.current) return
    el.scrollLeft = keep.current.fx * 3 * tile - el.clientWidth / 2
    el.scrollTop = keep.current.fy * g.h * zoom - el.clientHeight / 2
    keep.current = null
  }, [zoom]) // eslint-disable-line react-hooks/exhaustive-deps

  /** Bring a square to the middle of the view (in the middle copy). */
  const centreOn = (c: Cell, smooth: boolean) => {
    const el = box.current
    if (!el) return
    el.scrollTo({ left: tile + (c[0] + 0.5) * zoom - el.clientWidth / 2, top: (c[1] + 0.5) * zoom - el.clientHeight / 2, behavior: smooth ? 'smooth' : 'auto' })
  }
  // First view: where the viewer can act, else their own pieces, else the middle of the world.
  const actHere = props.selected ?? props.rings?.[0] ?? props.highlight?.[0] ?? null
  useEffect(() => {
    const mine = props.game && props.me ? Object.values(props.game.units).find((u) => u.empireId !== 'kingdom' && props.game!.empires[u.empireId]?.owner === props.me && u.area) : undefined
    centreOn((actHere && g.anchor.get(actHere)) || (mine?.area && g.anchor.get(mine.area)) || [Math.floor(g.w / 2), Math.floor(g.h / 2)], false)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  // A new place to act that is out of view: glide there.
  useEffect(() => {
    const el = box.current
    const c = actHere ? g.anchor.get(actHere) : undefined
    if (!el || !c) return
    const x = (c[0] + 0.5) * zoom
    const y = (c[1] + 0.5) * zoom
    const inView = (left: number) => x + left >= el.scrollLeft && x + left <= el.scrollLeft + el.clientWidth
    if (!(inView(0) || inView(tile) || inView(2 * tile)) || y < el.scrollTop || y > el.scrollTop + el.clientHeight) centreOn(c, true)
  }, [actHere]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const first = props.focus?.map((a) => g.anchor.get(a)).find(Boolean)
    if (first && props.focusKey) centreOn(first, true)
  }, [props.focusKey]) // eslint-disable-line react-hooks/exhaustive-deps

  // Round the world: leaving the middle copy jumps back by one copy, which looks the same.
  const onScroll = () => {
    const el = box.current
    if (!el) return
    if (el.scrollLeft < tile * 0.5) el.scrollLeft += tile
    else if (el.scrollLeft > tile * 1.5) el.scrollLeft -= tile
  }

  const detail: Detail = zoom < 30 ? 'far' : zoom >= 64 ? 'close' : 'normal'
  const i = ZOOMS.indexOf(zoom)
  return (
    <div className="relative h-full w-full bg-sky-950">
      <div
        ref={box}
        className="h-full w-full overflow-auto overscroll-contain"
        style={{ scrollbarWidth: 'thin' }}
        onScroll={onScroll}
        onPointerDown={(e) => {
          if (e.pointerType !== 'mouse' || e.button !== 0 || !box.current) return
          drag.current = { x: e.clientX, y: e.clientY, left: box.current.scrollLeft, top: box.current.scrollTop, moved: false }
        }}
        onPointerMove={(e) => {
          const d = drag.current
          if (!d || !box.current) return
          if (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 5) return
          d.moved = true
          box.current.scrollLeft = d.left - (e.clientX - d.x)
          box.current.scrollTop = d.top - (e.clientY - d.y)
          onScroll()
          if (Math.abs(box.current.scrollLeft - (d.left - (e.clientX - d.x))) > 1) d.left = box.current.scrollLeft + (e.clientX - d.x)
        }}
        onPointerUp={() => {
          swallowClick.current = Boolean(drag.current?.moved)
          drag.current = null
        }}
        onClickCapture={(e) => {
          if (swallowClick.current) {
            e.stopPropagation()
            swallowClick.current = false
          }
        }}
      >
        <svg width={3 * tile} height={g.h * zoom} viewBox={`0 0 ${3 * g.w * S} ${g.h * S}`} className="block select-none" role="img" aria-label={`Grid map: ${props.map.name}`} onMouseLeave={() => props.onHover?.(null)}>
          {[0, 1, 2].map((n) => (
            <g key={n} transform={`translate(${n * g.w * S} 0)`}>
              <GridDrawing {...props} grid={g} detail={detail} />
            </g>
          ))}
        </svg>
      </div>
      <div className="absolute right-2 bottom-2 z-10 flex flex-col overflow-hidden rounded border border-neutral-700 bg-neutral-900/90 text-sm text-neutral-200">
        <button type="button" className="px-2.5 py-1 hover:bg-neutral-800 disabled:opacity-40" disabled={i >= ZOOMS.length - 1} onClick={() => changeZoom(ZOOMS[i + 1])} aria-label="Zoom in">
          +
        </button>
        <button type="button" className="border-t border-neutral-700 px-2.5 py-1 hover:bg-neutral-800 disabled:opacity-40" disabled={i <= 0} onClick={() => changeZoom(ZOOMS[i - 1])} aria-label="Zoom out">
          −
        </button>
      </div>
    </div>
  )
}

/** A name that fits its square: shorter text gets the full size. */
function fitName(name: string, width: number, max: number): number {
  return Math.min(max, (width * 1.75) / Math.max(4, name.length))
}

function GridDrawing({ grid: g, map, game, me, selected, onSelect, highlight, dimmed, rings, dimOthers, arrows, overlay, political, tint, fade, badges, onHover, onArrowClick, layers = DEFAULT_LAYERS, openStacks, detail }: MapProps & { grid: GridLayout; detail: Detail }) {
  const { byId, shade, outline, seams, connectors } = useStatic(g, map)
  const [hoverStack, setHoverStack] = useState<{ area: AreaId; empireId: string } | null>(null)
  const faded = (id: AreaId) => Boolean(fade?.includes(id)) || Boolean(dimOthers && (highlight?.length || dimmed?.length) && id !== selected && !highlight?.includes(id) && !dimmed?.includes(id))
  const holderColour = (id: AreaId) => {
    const st = game?.areas[id]
    const e = st?.heldBy && st.heldBy !== 'kingdom' ? game?.empires[st.heldBy] : null
    return e ? unitColour(e.counterSet) : st?.heldBy === 'kingdom' ? '#9ca3af' : null
  }
  const centre = (id: AreaId) => {
    const c = g.anchor.get(id)
    return c ? { x: (c[0] + 0.5) * S, y: (c[1] + 0.5) * S } : null
  }
  const fans: ReactNode[] = []
  const ring = (id: AreaId) => (selected === id ? '#fbbf24' : highlight?.includes(id) ? '#f472b6' : dimmed?.includes(id) ? '#9ca3af' : null)
  const handlers = (id: AreaId) => ({
    'data-area': id,
    onClick: () => onSelect?.(id),
    onMouseEnter: () => onHover?.(id),
    style: { cursor: onSelect ? 'pointer' : undefined },
  })

  /** Name, site and stacks of an area, round its anchor square. */
  const pieces = (a: MapArea, island: boolean) => {
    const c = g.anchor.get(a.id)
    if (!c) return null
    const st = game?.areas[a.id]
    const cx = (c[0] + 0.5) * S
    const top = c[1] * S + (island ? 4 : 0)
    const stacks = game && layers.units ? stacksIn(game, a.id, me) : []
    const hasSite = Boolean(game && layers.sites && st && (st.city || st.fort || st.disordered || (layers.artefacts && (st.artefacts.length || st.temple))))
    const slot = (sk: StackInfo) => TOKEN + 2 + (sk.units.length && sk.leaders.length ? LEADER_SIDE : 0)
    const xs: number[] = []
    stacks.reduce((at, sk) => (xs.push(at), at + slot(sk)), 0)
    const width = stacks.reduce((t, sk) => t + slot(sk), 0) + (hasSite ? 8 : 0)
    const left = cx - width / 2
    const midY = top + S * 0.6
    stacks.forEach((sk, i) => {
      const open = (sk.mine && (openStacks || selected === a.id)) || (hoverStack?.area === a.id && hoverStack.empireId === sk.empireId)
      if (!open || detail === 'far') return
      const x = left + (hasSite ? 8 : 0) + xs[i] + TOKEN / 2
      fans.push(sk.mine ? <StackFan key={`fan-${a.id}-${sk.empireId}`} s={sk} x={x} y={midY - TOKEN / 2} /> : <StackPeek key={`peek-${a.id}-${sk.empireId}`} s={sk} x={x} y={midY - TOKEN / 2} />)
    })
    const name = a.name
    const nameW = island ? S - 8 : S - 2
    return (
      <g key={`p-${a.id}`} pointerEvents={a.kind === 'land' ? undefined : 'none'} {...(a.kind === 'land' ? handlers(a.id) : {})}>
        {detail !== 'far' && (
          <text x={cx} y={top + (island ? 4.6 : 5)} textAnchor="middle" fontSize={fitName(name, nameW, a.kind === 'land' ? 4 : 3.8)} fill={a.kind === 'land' ? '#f8fafc' : '#bae6fd'} fontStyle={a.kind === 'land' ? undefined : 'italic'} pointerEvents="none" stroke="#0b1220" strokeWidth={0.5} paintOrder="stroke">
            {name}
          </text>
        )}
        {hasSite && game && <Site g={game} area={a} cx={left + 4} cy={midY} detail={detail} layers={layers} />}
        {stacks.map((sk, i) => (
          <StackToken key={sk.empireId} s={sk} x={left + (hasSite ? 8 : 0) + xs[i]} y={midY - TOKEN / 2} detail={detail} onEnter={() => setHoverStack({ area: a.id, empireId: sk.empireId })} onLeave={() => setHoverStack(null)} />
        ))}
      </g>
    )
  }

  const seaIds = [...g.cells.keys()].filter((id) => byId.get(id)?.kind !== 'land')
  const landIds = [...g.cells.keys()].filter((id) => byId.get(id)?.kind === 'land')
  return (
    <g>
      {/* Seas: their squares in a shade of their own, seams where two seas meet. */}
      {seaIds.map((id) => (
        <g key={id} {...handlers(id)} opacity={faded(id) ? 0.3 : 1}>
          {g.cells.get(id)!.map(([x, y]) => (
            <rect key={`${x},${y}`} x={x * S} y={y * S} width={S} height={S} fill={shade.get(id)} stroke={shade.get(id)} strokeWidth={0.8} />
          ))}
        </g>
      ))}
      <path d={seams} stroke="#e0f2fe" strokeOpacity={0.35} strokeWidth={0.6} strokeDasharray="2 2" fill="none" pointerEvents="none" />
      {/* Land: one square each, coloured by its terrain. */}
      {landIds.map((id) => {
        const [x, y] = g.cells.get(id)![0]
        const a = byId.get(id)!
        const hc = political ? holderColour(id) : null
        return (
          <g key={id} {...handlers(id)} opacity={faded(id) ? 0.3 : 1}>
            <rect x={x * S + 0.6} y={y * S + 0.6} width={S - 1.2} height={S - 1.2} rx={1.5} fill={TERRAIN_FILL[a.terrain ?? 'fertile']} stroke="#0f172a" strokeWidth={0.5} />
            {hc && <rect x={x * S + 0.6} y={y * S + 0.6} width={S - 1.2} height={S - 1.2} rx={1.5} fill={hc} fillOpacity={0.45} stroke={hc} strokeWidth={1.6} pointerEvents="none" />}
          </g>
        )
      })}
      {/* Islands: a smaller square on their sea, sea all round. */}
      {[...g.islands].map(([id, [x, y]]) => {
        const a = byId.get(id)
        if (!a) return null
        const hc = political ? holderColour(id) : null
        const m = S * 0.12
        return (
          <g key={id} {...handlers(id)} opacity={faded(id) ? 0.3 : 1}>
            <rect x={x * S + m} y={y * S + m} width={S - 2 * m} height={S - 2 * m} rx={2} fill={TERRAIN_FILL[a.terrain ?? 'fertile']} stroke="#e0f2fe" strokeOpacity={0.6} strokeWidth={0.5} />
            {hc && <rect x={x * S + m} y={y * S + m} width={S - 2 * m} height={S - 2 * m} rx={2} fill={hc} fillOpacity={0.45} stroke={hc} strokeWidth={1.4} pointerEvents="none" />}
          </g>
        )
      })}
      {tint && (
        <g pointerEvents="none">
          {Object.entries(tint).map(([id, colour]) => cellsOf(g, id).map(([x, y]) => <rect key={`${id}-${x},${y}`} x={x * S} y={y * S} width={S} height={S} fill={colour} opacity={0.45} />))}
        </g>
      )}
      {/* Neighbours one square apart, or across a crossing arrow. */}
      <g pointerEvents="none">
        {connectors.map((c, i) => (
          <line key={i} x1={c.x1} y1={c.y1} x2={c.x2} y2={c.y2} stroke={c.arrow ? '#e5e7eb' : '#fde68a'} strokeOpacity={0.8} strokeWidth={0.9} strokeDasharray="1.6 1.4" strokeLinecap="round" />
        ))}
      </g>
      {rings?.length ? (
        <g pointerEvents="none">
          {rings.filter((id) => id !== selected && !highlight?.includes(id)).map((id) => (g.islands.has(id) ? <rect key={id} x={g.islands.get(id)![0] * S + 2} y={g.islands.get(id)![1] * S + 2} width={S - 4} height={S - 4} fill="none" stroke="#f9a8d4" strokeOpacity={0.75} strokeWidth={0.9} strokeDasharray="2 1.2" /> : <path key={id} d={outline.get(id)} fill="none" stroke="#f9a8d4" strokeOpacity={0.75} strokeWidth={0.9} strokeDasharray="2 1.2" />))}
        </g>
      ) : null}
      {/* Selected, where you can act, what's done. */}
      <g pointerEvents="none">
        {[...g.cells.keys(), ...g.islands.keys()].map((id) => {
          const colour = ring(id)
          if (!colour) return null
          const dash = dimmed?.includes(id) && selected !== id ? '2 1.5' : undefined
          if (g.islands.has(id)) {
            const [x, y] = g.islands.get(id)!
            return <rect key={id} data-lit={id} x={x * S + 2} y={y * S + 2} width={S - 4} height={S - 4} rx={2} fill="none" stroke={colour} strokeWidth={1.6} strokeDasharray={dash} />
          }
          return <path key={id} data-lit={id} d={outline.get(id)} fill="none" stroke={colour} strokeWidth={selected === id ? 2 : 1.5} strokeDasharray={dash} strokeLinecap="square" />
        })}
      </g>
      {[...seaIds, ...landIds, ...g.islands.keys()].map((id) => {
        const a = byId.get(id)
        return a ? <g key={`pc-${id}`} opacity={faded(id) ? 0.35 : 1}>{pieces(a, g.islands.has(id))}</g> : null
      })}
      {fans}
      {badges && (
        <g pointerEvents="none">
          {Object.entries(badges).map(([id, b]) => {
            const p = centre(id)
            if (!p) return null
            const w = Math.max(12, b.text.length * 4 + 5)
            const h = 7.5
            const fill = b.tone === 'off' ? '#374151' : b.tone === 'danger' ? '#b91c1c' : b.tone === 'info' ? '#0c4a6e' : '#9d174d'
            return (
              <g key={id} transform={`translate(${p.x} ${p.y + S / 2 - h / 2 - 0.5})`}>
                <rect x={-w / 2} y={-h / 2} width={w} height={h} rx={h / 2} fill={fill} stroke="#fdf2f8" strokeOpacity={b.tone === 'off' ? 0.3 : 0.8} strokeWidth={0.5} />
                <text y={h * 0.3} textAnchor="middle" fontSize={5.4} fontWeight={800} fill={b.tone === 'off' ? '#9ca3af' : '#fff'}>
                  {b.text}
                </text>
              </g>
            )
          })}
        </g>
      )}
      {arrows && arrows.length > 0 && (
        <g>
          <defs>
            <marker id="grid-move-head" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="4" markerHeight="4" orient="auto-start-reverse">
              <path d="M0 0 L10 5 L0 10 z" fill="#38bdf8" stroke="#0c4a6e" strokeWidth={1} />
            </marker>
            <marker id="grid-move-head-danger" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="4" markerHeight="4" orient="auto-start-reverse">
              <path d="M0 0 L10 5 L0 10 z" fill="#f87171" stroke="#450a0a" strokeWidth={1} />
            </marker>
          </defs>
          {arrows.map((ar, i) => {
            // Along the anchors, each step the short way round the wrap.
            const cs = [ar.from, ...ar.path].map((id) => g.anchor.get(id)).filter((c) => c !== undefined)
            if (cs.length < 2) return null
            const pts: { x: number; y: number }[] = []
            let x = cs[0][0]
            cs.forEach((c, j) => {
              if (j) x += dx(cs[j - 1][0], c[0], g.w)
              pts.push({ x: (x + 0.5) * S, y: (c[1] + 0.5) * S })
            })
            const d = pts.map((p, j) => `${j ? 'L' : 'M'}${p.x} ${p.y}`).join(' ')
            const colour = ar.danger ? '#f87171' : '#38bdf8'
            const dark = ar.danger ? '#450a0a' : '#0c4a6e'
            const end = [ar.from, ...ar.path][[ar.from, ...ar.path].length - 1]
            return (
              <g key={i} onClick={() => (onArrowClick ? onArrowClick(i) : onSelect?.(end))} style={{ cursor: 'pointer' }}>
                <title>{`${ar.count} unit${ar.count === 1 ? '' : 's'}: ${[ar.from, ...ar.path].map((id) => byId.get(id)?.name ?? id).join(' → ')}${ar.danger ? ' — ends in a conflict' : ''} — tap to change`}</title>
                <path d={d} fill="none" stroke={dark} strokeWidth={3.6} strokeLinecap="round" strokeLinejoin="round" opacity={0.7} />
                <path d={d} fill="none" stroke={colour} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" markerEnd={`url(#${ar.danger ? 'grid-move-head-danger' : 'grid-move-head'})`} />
                <circle cx={pts[0].x} cy={pts[0].y} r={2} fill={colour} />
                <text x={(pts[0].x + pts[1].x) / 2} y={(pts[0].y + pts[1].y) / 2 - 2} textAnchor="middle" fontSize={6} fontWeight={800} fill="#e0f2fe" stroke={dark} strokeWidth={0.5}>
                  {ar.count}
                </text>
              </g>
            )
          })}
        </g>
      )}
      {overlay && centre(overlay.area) && <g transform={`translate(${centre(overlay.area)!.x} ${centre(overlay.area)!.y})`}>{overlay.render(0.75)}</g>}
    </g>
  )
}
