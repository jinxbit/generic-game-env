// The map as a globe to turn: the same props as the outlined map (../Board.tsx
// MapProps) and the same map modes, on the round world (Lior, 24 Dec 2026:
// "a map mode, where there is a 3d globe"). Real coastlines, with the printed
// map's areas laid over them (./globeCe.ts).
//
// Drag turns it (the ground stays under the finger, and a flick keeps it
// turning), the wheel or two fingers zoom, the arrow keys turn and + / − zoom;
// a click selects. North is always up.
//
// The ground and its lines are drawn by the graphics card (./globeGl.ts);
// names, units and sites are small elements laid over it, moved with a
// transform on every frame without React: React only draws them again when
// the game changes. Zoomed out they shrink and the names go; zoomed in they
// come back, so Europe is readable from close by. The empires' names stay,
// written over their realms in every mode (Religion has the faiths').
//
// Not here, unlike the flat maps: a planned move's head can't be dragged to
// another area (a click on the move still picks it up again).

import { memo, useEffect, useImperativeHandle, useMemo, useRef, useState, type ReactNode } from 'react'
import type { AreaId, GameData, MapData } from '../../types.ts'
import { KINGDOM_FILL, MOVE_EDGE, realmInk, REALM_FONT, unitColour, type MapProps } from '../Board.tsx'
import { stackChips } from '../grid/GridMap.tsx'
import { REST } from '../grid/whenStill.ts'
import { keyBlocked } from '../keyHints.tsx'
import { FertileIcon } from '../landMarks.tsx'
import { Figure, figureWidth } from '../mapFigure.tsx'
import { DEFAULT_LAYERS, hasSiteRow, SiteRow, siteRowWidth, stacksIn, StackToken, TOKEN, type Layers } from '../MapPieces.tsx'
import { NEUTRAL_NAME, realmGroups } from '../realmLabels.ts'
import { touchPlacementNow } from '../tooltip.tsx'
import { UnitIcon } from '../unitIcons.tsx'
import { between, clampLat, framing, groundAt, holdAt, rotation, turn, zoomAt, type Camera } from './camera.ts'
import { globeRenderer, type GlobeRenderer } from './globeGl.ts'
import { globeMesh, ownerAt, type GlobeMesh, type Vec } from './globeMesh.ts'
import { fillsOf, linesOf, movePath } from './globePaint.ts'

const SAVED = 'seven-ages:globe'
/** Zoom 1 shows the whole globe. */
const MAX_ZOOM = 16
/** The first look: the Old World, and on an upright phone close enough to fill the screen. */
const first = () => ({ lon: 0.6, lat: 0.6, zoom: Math.max(1, Math.min(1.8, (window.innerHeight / window.innerWidth) * 0.85)) })

interface Saved {
  lon: number
  lat: number
  zoom: number
}

function savedView(): Saved {
  try {
    const v = JSON.parse(localStorage.getItem(SAVED) ?? 'null') as Saved | null
    return v && [v.lon, v.lat, v.zoom].every(Number.isFinite) ? { lon: v.lon, lat: clampLat(v.lat), zoom: Math.max(1, Math.min(MAX_ZOOM, v.zoom)) } : first()
  } catch {
    return first()
  }
}

/** The globe's radius at zoom 1 in a view this big. */
const fitRadius = (w: number, h: number) => (Math.min(w, h) / 2) * 0.93

/** One thing laid over the globe: where it goes and how it scales. */
interface Pin {
  key: string
  at: Vec
  /** Its scale at a globe radius, or 0 to hide it. */
  scale: (r: number) => number
  /** Where else it goes at a globe radius, `lift` pixels above that place (a realm's name, clear of the areas' pieces). */
  put?: (r: number) => { at: Vec; lift: number }
  /** Its width and height on screen at a globe radius, for a realm's name to keep clear of. */
  box?: (r: number) => { w: number; h: number }
  /** Shown only from this globe radius on (an area's name). */
  nameFrom?: number
  node: ReactNode
}

/** Pixels per map unit the pieces are drawn at: their largest size, so scaling only ever shrinks them. */
const UNIT = 3.4

/** A figure's height (../mapFigure.tsx), in map units. */
const FIGURE_H = 7.5

/** The size of an area's name on screen. */
const NAME = 12

/** An area's name, sites and stacks, stacked down the middle like on the outlined map. */
function areaPin(p: MapProps, m: GlobeMesh, area: MapData['areas'][number], nameless: boolean, layers: Layers): Pin | null {
  const spot = m.spots[m.index.get(area.id) ?? -1]
  if (!spot) return null
  const { game, me } = p
  const st = game?.areas[area.id]
  const stacks = game && layers.units ? stacksIn(game, area.id, me) : []
  const hasSite = hasSiteRow(game, area, layers)
  const badge = p.badges?.[area.id]
  const figure = p.figures?.[area.id]
  if (nameless && !stacks.length && !hasSite && !badge && !figure) return null
  // The Contents list's chips: each kind of unit with its count; else one counter per stack.
  const chips = p.contents && game ? stacks.flatMap((s) => stackChips(game, area.id, s)) : []
  const cell = p.contents ? 8 : TOKEN + 3
  const count = p.contents ? chips.length : stacks.length
  const perRow = Math.max(2, Math.ceil(Math.sqrt(count * 1.6)))
  const rows = Math.ceil(count / perRow)
  const w = Math.max(24, figure ? figureWidth(figure, FIGURE_H) + 2 : 0, hasSite && game ? siteRowWidth(game, area, 5, layers) + 2 : 0, Math.min(count, perRow) * cell + 8)
  const siteH = hasSite ? 6 : 0
  const h = siteH + (figure ? FIGURE_H : rows * cell) + 2
  const land = area.kind === 'land'
  const pieces = hasSite || count > 0 || Boolean(figure)
  const at = (i: number) => {
    const inRow = Math.min(perRow, count - Math.floor(i / perRow) * perRow)
    return { x: w / 2 - (inRow * cell) / 2 + (i % perRow) * cell + 0.5, y: siteH + 1 + Math.floor(i / perRow) * cell }
  }
  // The name fits once the area is about as wide as it, and later in a realm, whose own name comes first; what stands there shows from further off, smaller.
  const nameFrom = Math.min(area.name.length, 11) * 2.5 / Math.sin(spot.room) * (st?.heldBy && st.heldBy !== 'kingdom' && land ? 1.8 : 1)
  const size = Math.max(w * 0.6, h)
  const scale = (r: number) => Math.max(badge ? 0.45 : pieces ? 0.3 : 0.45, Math.min(0.85, (r * Math.sin(spot.room) * 2.1) / (size * UNIT)))
  return {
    key: area.id,
    at: spot.at,
    nameFrom: nameless ? Infinity : nameFrom,
    scale,
    box: (r) => {
      const named = !nameless && r >= nameFrom
      const k = scale(r)
      return { w: Math.max(named ? area.name.length * NAME * 0.55 : 0, pieces ? w * UNIT * k : 0), h: (named ? NAME : 0) + (pieces ? h * UNIT * k : 0) + (badge ? 24 * k : 0) }
    },
    node: (
      <div data-area={area.id} className="flex flex-col items-center" style={{ opacity: p.fade?.includes(area.id) ? 0.35 : undefined }}>
        {badge && (
          <span className={`mb-0.5 rounded-full border px-2 text-[17px] font-extrabold whitespace-nowrap ${badge.number && badge.tone === 'ok' ? 'border-black/60 bg-amber-300 text-neutral-950' : badge.tone === 'off' ? 'border-white/30 bg-gray-700 text-gray-400' : badge.tone === 'danger' ? 'border-white/80 bg-red-700 text-white' : badge.tone === 'info' ? 'border-white/80 bg-sky-900 text-white' : 'border-white/80 bg-pink-800 text-white'}`}>
            {badge.fertile && <FertileIcon />}
            {badge.text}
          </span>
        )}
        {!nameless && (
          <span data-name className={`leading-none whitespace-nowrap ${land ? 'font-semibold text-slate-50' : 'text-sky-100 italic'}`} style={{ fontSize: 'var(--name)', textShadow: '0 0 3px #0b1220, 0 0 2px #0b1220, 0 1px 1px #0b1220' }}>
            {area.name}
          </span>
        )}
        {pieces && game && (
          <svg width={w * UNIT} height={h * UNIT} viewBox={`0 0 ${w} ${h}`} className="block overflow-visible">
            {hasSite && <SiteRow g={game} area={area} cx={w / 2} cy={siteH / 2} h={5} layers={layers} />}
            {figure && <Figure f={figure} cx={w / 2} y={siteH + 1} h={FIGURE_H} />}
            {p.contents
              ? chips.map((c, i) => {
                  const { x, y } = at(i)
                  if (c.icon) return <UnitIcon key={i} type={c.icon} x={x} y={y} size={cell - 1} fill={c.fill} ink={c.ink} count={c.count} more={c.more} />
                  return (
                    <g key={i}>
                      <rect x={x} y={y + 0.5} width={cell - 1} height={cell - 2} rx={1} fill={c.fill} stroke="#0b0f17" strokeWidth={0.3} />
                      <text x={x + (cell - 1) / 2} y={y + cell / 2 + 0.7} textAnchor="middle" fontSize={c.text.length > 3 ? 2.6 : 3.4} fontWeight={800} fill={c.ink}>
                        {c.text}
                      </text>
                    </g>
                  )
                })
              : stacks.map((s, i) => <StackToken key={s.empireId} s={s} {...at(i)} detail="normal" />)}
          </svg>
        )}
      </div>
    ),
  }
}

type BoxOf = (id: AreaId, r: number) => { w: number; h: number }

/** The largest a realm's name is written: across the land where it is bare, smaller among counters, and an empire's never below `least`. */
const REALM_SIZE = { bare: 34, busy: 19, quiet: 14, least: 11 }

/**
 * A realm's or a faith's name on each connected piece of its land, over
 * everything else. It goes where it covers least at the zoom shown: across the
 * middle of one of the piece's areas, or just above or below what stands
 * there, off the other names and as far as it can on its own land.
 */
function groupPins(p: MapProps, m: GlobeMesh, boxOf: BoxOf, busy: boolean, groups: { name: string; colour: string; ids: AreaId[]; quiet?: boolean }[]): Pin[] {
  // On land in the realm's own colour, lettered like the printed map; elsewhere light on a dark edge, readable on any ground.
  const onRealm = Boolean(p.political || p.contents || p.tintNames)
  const all = p.map.areas.flatMap((a) => (m.index.has(a.id) ? [{ id: a.id, s: m.spots[m.index.get(a.id)!] }] : []))
  const pieces = groups.flatMap(({ name, colour, ids, quiet }) => {
    const own = new Set(ids)
    const spots = all.filter((a) => own.has(a.id)).map((a) => a.s)
    if (!spots.length) return []
    // Seen from above its middle, one unit being the globe's radius.
    const turned = rotation(framing({ lon: 0, lat: 0, r: 1 }, spots, 1e9, 1e9, 1))
    const around = all.map((a) => ({ ...a, q: turn(turned, a.s.at) })).filter((a) => a.q[2] > 0.3)
    const mine = around.filter((a) => own.has(a.id))
    if (!mine.length) return []
    // The piece's area nearest its middle, weighing in the room there: how far the land runs both ways from it is the room for the name.
    const home = mine.reduce((a, b) => (Math.hypot(b.q[0], b.q[1]) - b.s.room < Math.hypot(a.q[0], a.q[1]) - a.s.room ? b : a))
    const reach = Math.min(...[1, -1].map((side) => Math.max(...mine.map(({ s, q }) => side * (q[0] - home.q[0]) + s.room))))
    const text = name.toUpperCase()
    const most = quiet ? REALM_SIZE.quiet : busy ? REALM_SIZE.busy : REALM_SIZE.bare
    const size = (r: number) => {
      const px = Math.min(most, (r * reach * 2) / (text.length * 0.72))
      // An empire too small for its name still gets it, running past its land.
      if (!quiet && r * reach > 7) return Math.max(REALM_SIZE.least, px)
      return px < 7 ? 0 : px
    }
    return [{ key: `${name}:${ids[0]}`, text, colour, quiet, own, turned, around, mine, home, reach, size }]
  })
  // The widest realms choose first.
  const order = [...pieces].sort((a, b) => b.reach - a.reach)
  type Place = { at: Vec; lift: number }
  /** Every name's place, worked out once per step of the zoom, so they stay put while the globe turns. */
  const steps = new Map<number, Map<string, Place>>()
  const placesAt = (radius: number): Map<string, Place> => {
    const step = Math.round(Math.log(radius) * 6)
    const known = steps.get(step)
    if (known) return known
    const r = Math.exp(step / 6)
    const out = new Map<string, Place>()
    const taken: (Place & { w: number; h: number })[] = []
    const bare = new Map(all.map((a) => [a.id, boxOf(a.id, r)]))
    for (const { key, text, own, turned, around, mine, home, reach, size } of order) {
      const h = size(r)
      if (!h) continue
      const w = text.length * h * 0.72
      const boxes = around.map((a) => ({ x: a.q[0] * r, y: a.q[1] * r, ...bare.get(a.id)! })).filter((b) => b.h > 0)
      for (const t of taken) {
        const q = turn(turned, t.at)
        // Another realm's name is worse to cover than a counter.
        if (q[2] > 0.3) for (let twice = 0; twice < 2; twice++) boxes.push({ x: q[0] * r, y: q[1] * r + t.lift, w: t.w, h: t.h })
      }
      const abroad = (x: number, y: number) => {
        let near = { d: Infinity, id: '' }
        for (const a of around) {
          const d = Math.hypot(a.q[0] * r - x, a.q[1] * r - y) - a.s.room * r
          if (d < near.d) near = { d, id: a.id }
        }
        return !own.has(near.id)
      }
      let best = { at: home.s.at, lift: 0, cost: Infinity }
      for (const a of mine) {
        const under = bare.get(a.id)!.h
        for (const lift of under ? [(under + h) / 2 + 2, -(under + h) / 2 - 2] : [0]) {
          const [x, y] = [a.q[0] * r, a.q[1] * r + lift]
          const covered = boxes.reduce((t, b) => t + Math.max(0, Math.min(x + w / 2, b.x + b.w / 2) - Math.max(x - w / 2, b.x - b.w / 2)) * Math.max(0, Math.min(y + h / 2, b.y + b.h / 2) - Math.max(y - h / 2, b.y - b.h / 2)), 0)
          const off = [-0.5, -0.25, 0, 0.25, 0.5].filter((t) => abroad(x + t * w, y)).length / 5
          const cost = covered / (w * h) + off * 0.6 + Math.hypot(x - home.q[0] * r, y - home.q[1] * r) / (reach * r * 4)
          if (cost < best.cost) best = { at: a.s.at, lift, cost }
        }
      }
      out.set(key, best)
      taken.push({ at: best.at, lift: best.lift, w, h })
    }
    steps.set(step, out)
    return out
  }
  return pieces.map(({ key, text, colour, quiet, home, size }) => {
    const ink = onRealm ? realmInk(colour) : { fill: '#fef3c7', stroke: '#0b1220' }
    return {
      key,
      at: home.s.at,
      put: (r) => placesAt(r).get(key) ?? { at: home.s.at, lift: 0 },
      scale: (r) => size(r) / REALM_SIZE.bare,
      node: (
        <span data-realm={text} className="block font-bold whitespace-nowrap" style={{ fontFamily: REALM_FONT, fontSize: REALM_SIZE.bare, lineHeight: 1, letterSpacing: '0.06em', color: ink.fill, WebkitTextStroke: `${quiet ? 3 : busy ? 7 : 5}px ${ink.stroke}`, paintOrder: 'stroke', opacity: quiet ? 0.65 : 1 }}>
          {text}
        </span>
      ),
    }
  })
}

/** Each empire's name over its realm, in every mode (Lior, 25 Dec 2026), or each faith's where the map shows those; the kingdoms' land is named on the political map alone. */
function realmPins(p: MapProps, m: GlobeMesh, game: GameData, boxOf: BoxOf, busy: boolean): Pin[] {
  if (p.tint && p.tintNames) {
    const { tint, tintNames } = p
    return groupPins(p, m, boxOf, busy, [...realmGroups(p.map, game, undefined, { keyOf: (id) => tintNames[id] ?? null, nameOf: (k) => k })].flatMap(([name, groups]) => groups.map((ids) => ({ name, colour: tint[ids[0]] ?? '#94a3b8', ids }))))
  }
  return groupPins(
    p,
    m,
    boxOf,
    busy,
    [...realmGroups(p.map, game)].filter(([id]) => p.political || id !== 'kingdom').flatMap(([id, groups]) => groups.map((ids) => (id === 'kingdom' ? { name: NEUTRAL_NAME, colour: KINGDOM_FILL, ids, quiet: true } : { name: game.empires[id].name, colour: unitColour(game.empires[id].counterSet), ids }))),
  )
}

/** How near (pixels) a tap has to come to a small island, or to a planned move, to mean it. */
const NEAR = 15

function GlobeDrawing(props: MapProps) {
  const { map, game, onSelect, onHover, layers = DEFAULT_LAYERS } = props
  const mesh = globeMesh()
  const box = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const pinBox = useRef<HTMLDivElement>(null)
  const [broken, setBroken] = useState(false)
  const [opening] = useState(savedView)
  const size = useRef({ w: 0, h: 0 })
  const camera = useRef<Camera>({ lon: opening.lon, lat: opening.lat, r: 0 })
  const zoom = useRef(opening.zoom)
  const gl = useRef<GlobeRenderer | null>(null)
  const queued = useRef(false)

  const fills = useMemo(() => fillsOf(mesh, props), [mesh, map, game, props.political, props.contents, props.tint, props.muted, props.shade, props.fade, props.dimOthers, props.selected, props.highlight, props.dimmed]) // eslint-disable-line react-hooks/exhaustive-deps
  const lines = useMemo(() => linesOf(mesh, props), [mesh, map, game, props.political, props.contents, layers, props.rings, props.selected, props.highlight, props.mergeHighlight, props.dimmed, props.dimOthers, props.picked, props.destination, props.arrows, props.fronts, props.outlined]) // eslint-disable-line react-hooks/exhaustive-deps
  const moves = useMemo(() => (props.arrows ?? []).map((ar) => movePath(mesh, [ar.from, ...ar.path])), [mesh, props.arrows])
  const pins = useMemo(() => {
    const named = (id: AreaId) => Boolean(props.political && game?.areas[id]?.heldBy && game.areas[id].heldBy !== 'kingdom' && map.areas.find((a) => a.id === id)?.kind === 'land') || Boolean(props.tintNames?.[id])
    const counts = (props.arrows ?? []).flatMap((ar, i): Pin[] => {
      const line = moves[i]
      if (ar.count < 2 || line.length < 2) return []
      return [{ key: `move-${i}`, at: line[Math.floor(line.length / 2)], scale: () => 1, node: <span className="rounded px-1 text-xs font-bold text-sky-100" style={{ background: `${MOVE_EDGE}b0` }}>{ar.count}</span> }]
    })
    const areas = map.areas.map((a) => areaPin(props, mesh, a, named(a.id), layers)).filter((x) => x !== null)
    const byArea = new Map(areas.map((x) => [x.key, x]))
    const realms = game ? realmPins(props, mesh, game, (id, r) => byArea.get(id)?.box?.(r) ?? { w: 0, h: 0 }, layers.units) : []
    return [...areas, ...realms, ...counts]
  }, [mesh, map, game, props.me, layers, props.political, props.contents, props.tint, props.tintNames, props.figures, props.badges, props.fade, props.arrows, moves]) // eslint-disable-line react-hooks/exhaustive-deps

  /** Draw the globe as the camera has it, and move the pins with it. */
  const draw = useRef(() => {})
  draw.current = () => {
    const { w, h } = size.current
    const c = camera.current
    if (!w || !h) return
    gl.current?.draw(c, w, h, Math.min(2.5, window.devicePixelRatio || 1))
    const m = rotation(c)
    const els = pinBox.current?.children
    pins.forEach((pin, i) => {
      const el = els?.[i] as HTMLElement | undefined
      if (!el) return
      const { at, lift } = pin.put?.(c.r) ?? { at: pin.at, lift: 0 }
      const [x, y, z] = turn(m, at)
      const [px, py] = [w / 2 + x * c.r, h / 2 - y * c.r]
      const k = z > 0.25 && px > -80 && py > -80 && px < w + 80 && py < h + 80 ? pin.scale(c.r) : 0
      const named = c.r >= (pin.nameFrom ?? 0)
      const shown = k > 0 && (named || pin.nameFrom === undefined || el.dataset.pieces === 'yes')
      if (!shown) {
        if (el.style.visibility !== 'hidden') el.style.visibility = 'hidden'
        return
      }
      if (el.style.visibility !== 'visible') el.style.visibility = 'visible'
      const name = named ? 'yes' : 'no'
      if (el.dataset.named !== name) el.dataset.named = name
      el.style.transform = `translate3d(${px.toFixed(1)}px, ${(py - lift).toFixed(1)}px, 0) scale(${k.toFixed(3)}) translate(-50%, -50%)`
      el.style.opacity = z > 0.45 ? '1' : ((z - 0.25) / 0.2).toFixed(2)
      // A name keeps its size on screen while its area's pieces shrink.
      if (pin.nameFrom !== undefined) el.style.setProperty('--name', `${(NAME / k).toFixed(1)}px`)
    })
  }
  const redraw = useRef(() => {
    if (queued.current) return
    queued.current = true
    requestAnimationFrame(() => {
      queued.current = false
      draw.current()
    })
  }).current

  // Movement of its own: a glide to a place, the zoom easing after the wheel, the turn left over from a flick, or held arrow keys. Any touch stops it.
  const motion = useRef<{ step: (dt: number) => boolean } | null>(null)
  const saving = useRef<ReturnType<typeof setTimeout> | null>(null)
  const show = useRef((c: Camera) => {
    const fit = fitRadius(size.current.w, size.current.h)
    camera.current = { lon: c.lon, lat: clampLat(c.lat), r: Math.max(fit, Math.min(fit * MAX_ZOOM, c.r)) }
    if (fit) zoom.current = camera.current.r / fit
    redraw()
    if (saving.current) clearTimeout(saving.current)
    saving.current = setTimeout(() => {
      try {
        localStorage.setItem(SAVED, JSON.stringify({ lon: camera.current.lon, lat: camera.current.lat, zoom: zoom.current }))
      } catch {
        // private mode: the view just isn't remembered
      }
    }, 400)
  }).current
  const run = useRef((step: (dt: number) => boolean) => {
    const mine = { step }
    motion.current = mine
    let last = performance.now()
    const frame = (now: number) => {
      if (motion.current !== mine) return
      const more = mine.step(Math.min(50, now - last))
      last = now
      if (more) requestAnimationFrame(frame)
      else motion.current = null
    }
    requestAnimationFrame(frame)
  }).current
  /** Glide to a camera in `ms`, then call `then`. */
  const fly = useRef((to: Camera, then?: () => void, ms = 550) => {
    const from = camera.current
    let t = 0
    run((dt) => {
      t = Math.min(1, t + dt / ms)
      show(between(from, to, t * t * (3 - 2 * t)))
      if (t === 1) then?.()
      return t < 1
    })
  }).current

  useEffect(() => {
    const el = canvas.current
    if (!el) return
    const start = () => {
      gl.current = globeRenderer(el, mesh)
      setBroken(!gl.current)
    }
    start()
    const lost = (e: Event) => {
      e.preventDefault()
      gl.current = null
    }
    // A phone may take the graphics card back while the app is away.
    el.addEventListener('webglcontextlost', lost)
    const back = () => {
      start()
      setRestored((n) => n + 1)
    }
    el.addEventListener('webglcontextrestored', back)
    return () => {
      el.removeEventListener('webglcontextlost', lost)
      el.removeEventListener('webglcontextrestored', back)
      motion.current = null
      gl.current?.dispose()
      gl.current = null
    }
  }, [mesh])
  const [restored, setRestored] = useState(0)
  useEffect(() => {
    gl.current?.fills(fills)
    redraw()
  }, [fills, restored, redraw])
  useEffect(() => {
    gl.current?.lines(lines)
    redraw()
  }, [lines, restored, redraw])
  useEffect(() => redraw(), [pins, redraw])

  useEffect(() => {
    const el = box.current
    if (!el) return
    const measure = () => {
      size.current = { w: el.clientWidth, h: el.clientHeight }
      const r = fitRadius(el.clientWidth, el.clientHeight) * zoom.current
      camera.current = { ...camera.current, r }
      // At once, not a frame later: a canvas stretched for a frame flickers as the phone's panel opens.
      draw.current()
    }
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  /** The camera that shows some areas. */
  const viewOf = (ids: AreaId[]) => {
    const spots = ids.map((id) => mesh.index.get(id)).filter((i) => i !== undefined).map((i) => mesh.spots[i])
    const { w, h } = size.current
    return spots.length && w && h ? framing(camera.current, spots, w, h, fitRadius(w, h)) : null
  }
  const latest = useRef({ props, viewOf })
  latest.current = { props, viewOf }
  useEffect(() => {
    const to = latest.current.viewOf(latest.current.props.focus ?? [])
    if (to) fly(to)
  }, [props.focusKey, fly])
  useImperativeHandle(props.reach, () => (area, then) => {
    const spot = mesh.spots[mesh.index.get(area) ?? -1]
    const to = viewOf([area])
    if (!spot || !to) return null
    const [x, y, z] = turn(rotation(camera.current), spot.at)
    const { w, h } = size.current
    const { r } = camera.current
    if (z > 0.3 && Math.abs(x * r) < w / 4 && Math.abs(y * r) < h / 4) return null
    let timer: ReturnType<typeof setTimeout> | undefined
    let off = false
    fly({ ...to, r }, () => {
      if (!off) timer = setTimeout(then, REST)
    })
    // Taken hold of on the way there, it still shows what happened, from where it was left.
    const late = setTimeout(() => {
      if (!off && timer === undefined) timer = setTimeout(then, 0)
    }, 1200)
    return () => {
      off = true
      clearTimeout(timer)
      clearTimeout(late)
    }
  })

  /** Pixels right of and above the globe's middle. */
  const place = (e: { clientX: number; clientY: number }) => {
    const b = box.current!.getBoundingClientRect()
    return { x: e.clientX - b.left - b.width / 2, y: b.height / 2 - (e.clientY - b.top) }
  }
  /** The area meant at a point: the ground there, or a small island close by. */
  const areaAt = (x: number, y: number): AreaId | null => {
    const v = groundAt(camera.current, x, y)
    if (!v) return null
    const o = ownerAt(mesh, v)
    const hit = map.areas.find((a) => a.id === mesh.owners[o])
    if (hit?.kind === 'land') return hit.id
    const m = rotation(camera.current)
    const { r } = camera.current
    let near: { id: AreaId; d: number } | null = null
    for (const a of map.areas) {
      const s = a.kind === 'land' ? mesh.spots[mesh.index.get(a.id) ?? -1] : undefined
      if (!s || s.room * r > NEAR) continue
      const [sx, sy, sz] = turn(m, s.at)
      const d = Math.hypot(sx * r - x, sy * r - y)
      if (sz > 0 && d < NEAR && (!near || d < near.d)) near = { id: a.id, d }
    }
    return near?.id ?? hit?.id ?? null
  }
  /** The planned move whose line runs by a point. */
  const moveAt = (x: number, y: number): number => {
    const m = rotation(camera.current)
    const { r } = camera.current
    return moves.findIndex((line) => {
      const q = line.map((v) => turn(m, v))
      return q.some((b, i) => {
        if (!i || b[2] < 0) return false
        const [ax, ay, dx, dy] = [q[i - 1][0] * r, q[i - 1][1] * r, (b[0] - q[i - 1][0]) * r, (b[1] - q[i - 1][1]) * r]
        const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)))
        // Its ends lie on the areas' middles, which a click there means.
        const end = Math.min(Math.hypot(x - q[0][0] * r, y - q[0][1] * r), Math.hypot(x - q[q.length - 1][0] * r, y - q[q.length - 1][1] * r))
        return end > NEAR && Math.hypot(x - ax - t * dx, y - ay - t * dy) < NEAR / 2
      })
    })
  }

  // ------------------------------------------------------------ pointers
  const fingers = useRef(new Map<number, { x: number; y: number }>())
  const grab = useRef<{ ground: Vec | null; apart: number; r: number; moved: boolean; x: number; y: number; turnBy: { lon: number; lat: number; t: number } } | null>(null)
  const middle = () => {
    const all = [...fingers.current.values()]
    return { x: all.reduce((s, f) => s + f.x, 0) / all.length, y: all.reduce((s, f) => s + f.y, 0) / all.length, apart: all.length > 1 ? Math.hypot(all[0].x - all[1].x, all[0].y - all[1].y) : 0 }
  }
  /** Take hold again with the fingers now down. */
  const hold = (moved: boolean) => {
    const { x, y, apart } = middle()
    grab.current = { ground: Math.hypot(x, y) < camera.current.r * 0.9 ? groundAt(camera.current, x, y) : null, apart, r: camera.current.r, moved, x, y, turnBy: { lon: 0, lat: 0, t: performance.now() } }
  }
  const onDown = (e: React.PointerEvent) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return
    motion.current = null
    fingers.current.set(e.pointerId, place(e))
    hold((grab.current?.moved ?? false) || fingers.current.size > 1)
  }
  const onMove = (e: React.PointerEvent) => {
    const at = place(e)
    const g = grab.current
    if (!fingers.current.has(e.pointerId) || !g) {
      if (e.pointerType === 'mouse') onHover?.(areaAt(at.x, at.y))
      return
    }
    fingers.current.set(e.pointerId, at)
    const { x, y, apart } = middle()
    if (!g.moved) {
      if (Math.hypot(x - g.x, y - g.y) < 6) return
      g.moved = true
      onHover?.(null)
    }
    // Captured only now, so a plain click stays a click.
    if (!box.current?.hasPointerCapture?.(e.pointerId)) box.current?.setPointerCapture?.(e.pointerId)
    const before = camera.current
    const fit = fitRadius(size.current.w, size.current.h)
    const r = g.apart && apart ? Math.max(fit, Math.min(fit * MAX_ZOOM, (g.r * apart) / g.apart)) : before.r
    const next = (g.ground && holdAt({ ...before, r }, g.ground, x, y)) ?? { r, lon: before.lon - (x - g.x) / r, lat: before.lat - (y - g.y) / r }
    if (!g.ground) [g.x, g.y] = [x, y]
    show(next)
    const now = performance.now()
    const dt = Math.max(1, now - g.turnBy.t)
    const blend = Math.min(1, dt / 40)
    const speed = (a: number, b: number) => Math.max(-0.006, Math.min(0.006, Math.atan2(Math.sin(a - b), Math.cos(a - b)) / dt))
    g.turnBy = { lon: g.turnBy.lon * (1 - blend) + speed(camera.current.lon, before.lon) * blend, lat: g.turnBy.lat * (1 - blend) + speed(camera.current.lat, before.lat) * blend, t: now }
  }
  const onUp = (e: React.PointerEvent) => {
    if (!fingers.current.delete(e.pointerId)) return
    const g = grab.current
    if (fingers.current.size) return hold(true)
    grab.current = null
    if (!g || e.type === 'pointercancel') return
    if (!g.moved) {
      const { x, y } = place(e)
      const move = props.onArrowClick ? moveAt(x, y) : -1
      if (move >= 0) return props.onArrowClick!(move)
      const area = areaAt(x, y)
      if (area) onSelect?.(area)
      return
    }
    // A flick turns on and slows down; held still before letting go, it stays.
    let { lon, lat } = g.turnBy
    if (performance.now() - g.turnBy.t > 60 || Math.hypot(lon, lat) * camera.current.r < 0.08) return
    run((dt) => {
      const c = camera.current
      show({ ...c, lon: c.lon + lon * dt, lat: c.lat + lat * dt })
      const slow = Math.exp(-dt / 320)
      lon *= slow
      lat *= slow
      return Math.hypot(lon, lat) * c.r > 0.015
    })
  }

  // A long press sends a mousemove where the finger rests (../longPress.tsx): the area there is held, and lifting the finger neither picks it nor turns the globe.
  const onLongPress = (e: React.MouseEvent) => {
    if (!touchPlacementNow()) return
    grab.current = null
    const at = place(e)
    onHover?.(areaAt(at.x, at.y))
  }

  // The wheel needs a non-passive listener to keep the page still; a notch eases there, a trackpad's small steps follow at once.
  const zoomTo = useRef<number | null>(null)
  useEffect(() => {
    const el = box.current
    if (!el) return
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? el.clientHeight : 1
      const factor = Math.exp(-e.deltaY * unit * (e.ctrlKey ? 0.009 : 0.0018))
      const b = el.getBoundingClientRect()
      const [x, y] = [e.clientX - b.left - b.width / 2, b.height / 2 - (e.clientY - b.top)]
      const fit = fitRadius(size.current.w, size.current.h)
      const goal = Math.max(fit, Math.min(fit * MAX_ZOOM, (motion.current && zoomTo.current ? zoomTo.current : camera.current.r) * factor))
      if (e.deltaMode === 0 && Math.abs(e.deltaY) < 40) {
        motion.current = null
        show(zoomAt(camera.current, goal, x, y))
        return
      }
      zoomTo.current = goal
      run((dt) => {
        const gap = Math.log(goal / camera.current.r)
        const done = Math.abs(gap) < 0.003
        show(zoomAt(camera.current, done ? goal : camera.current.r * Math.exp(gap * (1 - Math.exp(-dt / 45))), x, y))
        if (done) zoomTo.current = null
        return !done
      })
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    const held = new Set<string>()
    const arrows = () => [(held.has('ArrowRight') ? 1 : 0) - (held.has('ArrowLeft') ? 1 : 0), (held.has('ArrowUp') ? 1 : 0) - (held.has('ArrowDown') ? 1 : 0)]
    const down = (e: KeyboardEvent) => {
      if (keyBlocked(e) || !el.clientWidth) return
      if (e.key.startsWith('Arrow')) {
        e.preventDefault()
        if (held.has(e.key)) return
        const still = held.size === 0
        held.add(e.key)
        if (!still) return
        run((dt) => {
          const [dx, dy] = arrows()
          const c = camera.current
          show({ ...c, lon: c.lon + (dx * dt * 0.7) / c.r / Math.max(0.3, Math.cos(c.lat)), lat: c.lat + (dy * dt * 0.7) / c.r })
          return held.size > 0
        })
      } else if ((e.key === '+' || e.key === '=' || e.key === '-' || e.key === '_') && !e.repeat) {
        e.preventDefault()
        const c = camera.current
        fly({ ...c, r: Math.max(fitRadius(size.current.w, size.current.h), c.r * (e.key === '+' || e.key === '=' ? 1.5 : 1 / 1.5)) }, undefined, 180)
      }
    }
    const up = (e: KeyboardEvent) => void held.delete(e.key)
    const stop = () => held.clear()
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    window.addEventListener('blur', stop)
    return () => {
      el.removeEventListener('wheel', onWheel)
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
      window.removeEventListener('blur', stop)
    }
  }, [show, run, fly])

  return (
    <div
      ref={box}
      role="img"
      aria-label={`Globe: ${map.name}`}
      className="relative h-full min-h-80 w-full cursor-grab touch-none overflow-hidden select-none active:cursor-grabbing"
      style={{ background: 'radial-gradient(circle at 50% 45%, #10203a 0%, #070d1a 60%, #03060d 100%)' }}
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onUp}
      onPointerLeave={() => onHover?.(null)}
      onMouseMove={onLongPress}
    >
      <canvas ref={canvas} className="absolute inset-0 h-full w-full" />
      <div ref={pinBox} className="pointer-events-none absolute inset-0">
        {pins.map((pin) => (
          <PinBox key={pin.key} pin={pin} />
        ))}
      </div>
      {broken && <p className="absolute inset-x-0 top-1/2 text-center text-sm text-neutral-300">This browser can't draw the globe. Pick Map or Grid instead.</p>}
    </div>
  )
}

/** A pin's element: placed by the draw loop, never by React, so its style is left alone here. */
const PinBox = memo(function PinBox({ pin }: { pin: Pin }) {
  const el = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (el.current) el.current.dataset.pieces = el.current.querySelector('svg, [data-area] > span:not([data-name])') ? 'yes' : 'no'
  }, [pin])
  return (
    <div ref={el} className="absolute top-0 left-0 origin-top-left [&[data-named=no]_[data-name]]:hidden">
      {pin.node}
    </div>
  )
})

/** Drawn again only when a prop changes: the table around it renders far more often. */
export const GlobeMap = memo(GlobeDrawing)
export default GlobeMap
