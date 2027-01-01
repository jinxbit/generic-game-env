// The grid map: the CE world map redrawn on a grid (data/maps/ceGrid.ts,
// ./gridLayout.ts). Every land area is a tile of one size on its own square,
// kept where it lies relative to its neighbours, with cut corners and its own
// outline, a thin gap from the next (Lior, 23 Dec 2026: equal tiles are easier
// to scan than areas after their real outlines). Two areas that share a stretch
// of edge are neighbours, and land areas that border always do.
// Areas are big enough to tap on a phone and to show the
// terrain (their colour) and what stands there (the same site and stack tokens
// as the map, ../MapPieces.tsx).
//
// It takes the map's props (../Board.tsx MapProps), so the table swaps one for
// the other: highlights, badges, tints, planned-move arrows, the radial unit
// menu and clicks all work the same. The table opens on it, in Contents mode;
// in the other modes a phone shows it and on a desktop the map-mode bar
// chooses Map or Grid.
//
// The world wraps east to west, as the printed map does: three copies of the
// grid sit side by side and the scroll position jumps by one copy whenever it
// leaves the middle one, so the map scrolls round without end. Neighbours that
// share no edge (or lie across a crossing arrow) are joined by a dashed
// connector: a connector means you can cross. A crossing arrow between two
// land areas near each other (an island and its mainland) is drawn instead as
// a strip of land between them, so land movement across it reads at a glance.
// Where only a thin arm of one land area reaches the other, a light line runs along
// it from tile to tile.
// A thick dark line between two seas is the end of the printed map: no way across.
//
// It zooms like the map: see GridScroller.

import { memo, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState, type ReactNode, type SVGProps } from 'react'
import type { AreaId, GameData, MapArea, Unit } from '../../types.ts'
import { HIDDEN_UNIT, UNIT_TYPE } from '../../engine/query.ts'
import { coastOf } from '../../engine/coasts.ts'
import { LATE_BORDERS } from '../../engine/map.ts'
import { DESTINATION_COLOUR, DESTINATION_EDGE, frontierColour, HELD_SEA_LINE, HeldSeaStripes, KINGDOM_FILL, MOVE_COLOUR, MoveHead, MoveLine, MoveRing, MoveTip, NeutralHatch, REALM_STRIPE, MUTED_TERRAIN_FILL, REALM_FONT, realmInk, RealmName, RIVER_COLOUR, RIVER_EDGE, SHADE, TERRAIN_FILL, terrainPaint, TurnedTerrain, unitColour, type MapProps } from '../Board.tsx'
import { terrainNow } from '../landNow.ts'
import { FertileSign } from '../landMarks.tsx'
import { Figure } from '../mapFigure.tsx'
import { FRONT_BED, headPath, type FrontLine, type MapFront } from '../fronts.ts'
import { DEFAULT_LAYERS, hasSiteRow, ink, LEADER_FILL, SiteRow, stackContents, StackFan, StackPeek, stacksIn, StackToken, TOKEN, type Detail, type StackInfo, LEADER_SIDE } from '../MapPieces.tsx'
import { keyBlocked } from '../keyHints.tsx'
import { leaderAbbr, leaderTypesText } from '../LeaderTags.tsx'
import { borderLinks, dx, gridDistance, gridFor, insetShape, nearestLine, outerEdges, scalePath, segments, sharedEdges, topBand, touching, within, type Cell, type GridLayout, type Room, type Seg } from './gridLayout.ts'
import { realmGroups, realmLabels, type Box } from '../realmLabels.ts'
import { pinchZoom } from '../pinch.ts'
import { boxEdge, closest, middle, moveRoute, type Box as Spot, type Point } from './moveLine.ts'
import { offMiddle, whenStill } from './whenStill.ts'
import { UNIT_ICONS, UnitIcon } from '../unitIcons.tsx'
import { Painted, paintOf, StripePaint, stripesOf } from '../counterStripes.tsx'

/** A square, in drawing units. */
const S = 24
const MAX_ZOOM = 16
/** The zoom (1 = one copy of the world as wide as the view), remembered per browser. */
const ZOOM_KEY = 'seven-ages:gridZoomX'
/** Wheel pixels to zoom factor, as on the map: one mouse-wheel notch (~100 px) is about ×1.2. */
const WHEEL_RATE = 0.0018
/** The +/− buttons' factor. */
const STEP = 1.5
/** The map's own sea and ocean colours (../Board.tsx): one each, as a shade per sea was too distracting (Lior, 25 Dec 2026). */
const SEA = '#0369a1'
const OCEAN = '#0c4a6e'
/** The line where two seas meet: solid, light, under the land (a dashed one was too faint: Lior, 25 Dec 2026). */
const SEAM_COLOUR = '#bae6fd'
/** The line where the printed map ends, thicker than any border (drawing units). */
const BARRIER_WIDTH = 2.2

/** The saved zoom, if any (the first view then sizes squares for the screen, see GridScroller). */
function savedZoom(): number | null {
  try {
    const z = Number(localStorage.getItem(ZOOM_KEY))
    if (z > 0 && z <= MAX_ZOOM) return z
  } catch {
    // private mode
  }
  return null
}

/** Grid segments as path data, in drawing units. */
const segPath = (segs: [number, number, number, number][]) => segs.map(([x1, y1, x2, y2]) => `M${+(x1 * S).toFixed(2)} ${+(y1 * S).toFixed(2)}L${+(x2 * S).toFixed(2)} ${+(y2 * S).toFixed(2)}`).join('')

/** The middle of an area's room, in grid units: where a planned move's line turns. */
const middleOf = (g: GridLayout, id: AreaId): [number, number] => {
  const r = g.rooms.get(id)!
  return [r.x + r.w / 2, r.y + r.h / 2]
}

/** A line between two areas drawn a little into both, so it is seen to join them; where they only touch at a point, it runs from middle towards middle. */
function lengthened([x1, y1, x2, y2]: [number, number, number, number], from: [number, number], to: [number, number], w: number, by: number): [number, number, number, number] {
  let [ux, uy] = [x2 - x1, y2 - y1]
  if (Math.hypot(ux, uy) < 0.05) [ux, uy] = [dx(from[0], to[0], w), to[1] - from[1]]
  const len = Math.hypot(ux, uy) || 1
  ;[ux, uy] = [(ux / len) * by, (uy / len) * by]
  return [x1 - ux, y1 - uy, x2 + ux, y2 + uy]
}

/** Everything about the layout that doesn't change with the game: outlines, connectors, rivers. */
function useStatic(g: GridLayout, map: MapProps['map']) {
  return useMemo(() => {
    const byId = new Map(map.areas.map((a) => [a.id, a]))
    // Each area's drawn shape (ceGrid.ts), in drawing units.
    const outline = new Map<string, string>()
    for (const [id, d] of g.shapes) outline.set(id, scalePath(d, S))
    // Neighbours that don't touch: a connector along the shortest line between them (the far end unwrapped).
    const connectors: { a: string; b: string; x1: number; y1: number; x2: number; y2: number; arrow: boolean }[] = []
    const arrows = new Set(map.borders.filter((b) => b.arrow).map((b) => `${b.a}|${b.b}`))
    // Land crossings (a crossing arrow between two land areas, one of them an
    // island or the two not sharing an edge) are a strip of land from one to the
    // other, drawn under both, so it shows in the gap: an island in its sea
    // otherwise looked cut off from the land it joins (Lior: the Japanese
    // islands, 16 Dec 2026). Further apart than one square between, it
    // stays a dashed connector.
    const crossings: { a: string; b: string; d: string }[] = []
    const crossed = new Set<string>()
    for (const b of map.borders) {
      if (!b.arrow || byId.get(b.a)?.kind !== 'land' || byId.get(b.b)?.kind !== 'land') continue
      if (!g.islands.has(b.a) && !g.islands.has(b.b) && sharedEdges(g, b.a, b.b).length) continue
      const l = nearestLine(g, b.a, b.b)
      if (!l || gridDistance(g, b.a, b.b) > 2) continue
      crossings.push({ a: b.a, b: b.b, d: segPath([lengthened(l, middleOf(g, b.a), middleOf(g, b.b), g.w, 0.2)]) })
      crossed.add(`${b.a}|${b.b}`).add(`${b.b}|${b.a}`)
    }
    // A late border this game's map has (engine/map.ts LATE_BORDERS) that the grid doesn't draw as touching gets a connector too.
    const has = new Set(map.borders.map((b) => `${b.a}|${b.b}`))
    const late = (LATE_BORDERS[map.id] ?? [])
      .filter((b) => (has.has(`${b.a}|${b.b}`) || has.has(`${b.b}|${b.a}`)) && !sharedEdges(g, b.a, b.b).length)
      .map((b): [string, string] => [b.a, b.b])
    for (const [ba, bb] of [...g.connectors, ...late]) {
      if (crossed.has(`${ba}|${bb}`)) continue
      const b = { a: ba, b: bb, arrow: arrows.has(`${ba}|${bb}`) || arrows.has(`${bb}|${ba}`) }
      const l = nearestLine(g, ba, bb)
      if (!l) continue
      const [x1, y1, x2, y2] = lengthened(l, middleOf(g, ba), middleOf(g, bb), g.w, 0.12)
      connectors.push({ ...b, x1: x1 * S, y1: y1 * S, x2: x2 * S, y2: y2 * S })
    }
    // Where the printed map ends with no way round to its other side: a line along the edge the areas share there.
    // On both areas' sides of the seam: each copy of the world is drawn over part of the one before.
    const barrier = segPath(g.barriers.flatMap(([a, b]) => [...sharedEdges(g, a, b), ...sharedEdges(g, b, a)]))
    // Rivers run along the two areas' shared edge, as on the map; a river between areas that don't touch colours its connector.
    const rivers: { a: string; b: string; d: string }[] = []
    // Each area's river banks: where the outlines beside it step back from the water (bankPath).
    const banks = new Map<string, { other: string; segs: Seg[] }[]>()
    const riverPairs = new Set<string>()
    for (const b of map.borders) {
      if (!b.river) continue
      riverPairs.add(`${b.a}|${b.b}`)
      riverPairs.add(`${b.b}|${b.a}`)
      const segs = sharedEdges(g, b.a, b.b)
      if (!segs.length) continue
      rivers.push({ a: b.a, b: b.b, d: wavyPath(segs) })
      // The far bank's own segments: across the wrap they are drawn on its side.
      for (const [id, other, own] of [[b.a, b.b, segs], [b.b, b.a, sharedEdges(g, b.b, b.a)]] as const) banks.set(id, [...(banks.get(id) ?? []), { other, segs: own }])
    }
    // The tiles' own outlines, just inside their shapes, and their terrain bands (a little lower under a river, whose outline is further in).
    const tiles = new Map<string, { face: string; band: string }>()
    const riverOnTop = (id: string) => banks.get(id)?.some((b) => b.segs.some(([x1, y1, x2, y2]) => y1 === y2 && x1 !== x2 && y1 < middleOf(g, id)[1]))
    if (!g.old)
      for (const a of map.areas)
        if (a.kind === 'land' && g.shapes.has(a.id)) {
          const [top, height] = riverOnTop(a.id) ? [RIVER_BED / 2 + 1, BAND_HEIGHT - 0.4] : [BAND_TOP, BAND_HEIGHT]
          tiles.set(a.id, { face: scalePath(insetShape(g, a.id, TILE_GAP / S), S), band: scalePath(topBand(g, a.id, top / S, height / S), S) })
        }
    // Where two seas meet. Both sides of the wrap, like the barrier.
    const seas = [...g.cells.keys()].filter((id) => byId.get(id)?.kind !== 'land')
    const seams = touching(g, seas).map(([a, b]) => ({ a, b, d: segPath([...sharedEdges(g, a, b), ...sharedEdges(g, b, a)]) }))
    // Borders reached only by an arm: a line along it from tile to tile.
    const land = (id: string) => byId.get(id)?.kind === 'land'
    const links = g.old ? [] : borderLinks(g, map.borders.filter((b) => land(b.a) && land(b.b)))
    return { byId, outline, tiles, seams, connectors, barrier, crossings, rivers, riverPairs, banks, links }
  }, [g, map])
}

/** The grid of a map; `old` draws it in the shapes it had before 22 Dec 2026 (data/maps/ceGridOld.ts). */
export function GridMap({ old = false, ...props }: MapProps & { old?: boolean }) {
  const g = gridFor(props.map.id, old)
  if (!g) return null
  return <GridScroller {...props} grid={g} />
}

/**
 * The zoom works as on the map (../Board.tsx ScrollableMap): continuous, the
 * wheel or a trackpad pinch zooms around the pointer (a mouse-wheel notch
 * glides there, a trackpad follows 1:1), a sideways swipe pans, − / + / Fit
 * buttons with the zoom shown between them, the arrow keys pan and + / −
 * zoom, and the zoom is remembered per browser. On a touch screen two fingers
 * pinch round their midpoint (one finger scrolls natively). 1× is one copy
 * of the world as wide as the view; the smallest zoom shows the whole height.
 * While a gesture runs only the drawing's width and the scroll position
 * change, straight on the DOM; React catches up (and the level of detail
 * follows) once it stops.
 */
function GridScroller(props: MapProps & { grid: GridLayout }) {
  const g = props.grid
  const box = useRef<HTMLDivElement>(null)
  const inner = useRef<HTMLDivElement>(null)
  const readout = useRef<HTMLSpanElement>(null)
  const saved = useRef(savedZoom())
  const [zoom, setZoom] = useState(saved.current ?? 1)
  // The zoom on screen, ahead of `zoom` while a gesture runs.
  const live = useRef(zoom)
  const settle = useRef<number | null>(null)
  const anim = useRef<number | null>(null)
  const glide = useRef<{ to: number; vx: number; vy: number; last: number } | null>(null)
  const drag = useRef<{ x: number; y: number; left: number; top: number; moved: boolean } | null>(null)
  const swallowClick = useRef(false)
  const [px, setPx] = useState(0)

  /** One copy of the world, in screen pixels. */
  const tileW = () => (inner.current?.getBoundingClientRect().width ?? 0) / 3
  /** The zoom at which the whole height is in view. */
  const fitZoom = () => {
    const el = box.current
    if (!el || !el.clientWidth || !el.clientHeight) return 1
    return Math.min(1, (el.clientHeight * g.w) / (g.h * el.clientWidth))
  }
  const clamp = (z: number) => Math.max(fitZoom(), Math.min(MAX_ZOOM, z))
  // Round the world: leaving the middle copy jumps back by one copy, which looks the same.
  // Not while the map glides somewhere, which the jump would cut short: once it has arrived (centreOn).
  const gliding = useRef<(() => void) | null>(null)
  const wrap = () => {
    const el = box.current
    const t = tileW()
    if (!el || !t || gliding.current) return
    if (el.scrollLeft < t * 0.5) el.scrollLeft += t
    else if (el.scrollLeft > t * 1.5) el.scrollLeft -= t
  }
  /** Show zoom `next` now, keeping the point at viewport point (vx, vy) where it is. */
  const apply = (next: number, vx?: number, vy?: number) => {
    const el = box.current
    const inn = inner.current
    if (!el || !inn) return
    const z = clamp(next)
    const b = el.getBoundingClientRect()
    const r = inn.getBoundingClientRect()
    const cx = b.left + (vx ?? el.clientWidth / 2)
    const cy = b.top + (vy ?? el.clientHeight / 2)
    const fx = r.width ? (cx - r.left) / r.width : 0.5
    const fy = r.height ? (cy - r.top) / r.height : 0.5
    live.current = z
    inn.style.width = `${z * 300}%`
    const r2 = inn.getBoundingClientRect()
    el.scrollLeft += r2.left - (cx - fx * r2.width)
    el.scrollTop += r2.top - (cy - fy * r2.height)
    wrap()
    if (readout.current) readout.current.textContent = `${z.toFixed(1)}×`
  }
  /** React catches up with the zoom on screen. */
  const commit = () => {
    settle.current = null
    setZoom(live.current)
    setPx(tileW() / g.w)
    // Only a zoom the player chose is remembered.
    try {
      localStorage.setItem(ZOOM_KEY, String(live.current))
    } catch {
      // private mode: the zoom just isn't remembered
    }
  }
  /** No saved zoom: once the view has a size, squares about 48 px on a phone, 36 px on a desktop. */
  const sizeFirst = () => {
    const el = box.current
    if (saved.current !== null || !el?.clientWidth) return false
    saved.current = ((window.innerWidth < 900 ? 48 : 36) * g.w) / el.clientWidth
    apply(saved.current)
    setZoom(live.current)
    return true
  }
  const later = () => {
    if (settle.current !== null) window.clearTimeout(settle.current)
    settle.current = window.setTimeout(commit, 140)
  }
  /** Glide to a zoom (the buttons, Fit, the keys). */
  const animateTo = (target: number, vx?: number, vy?: number) => {
    glide.current = null
    if (anim.current !== null) cancelAnimationFrame(anim.current)
    const from = live.current
    const to = clamp(target)
    const t0 = performance.now()
    const frame = (now: number) => {
      const p = Math.min(1, (now - t0) / 180)
      const ease = 1 - (1 - p) ** 3
      apply(from * (to / from) ** ease, vx, vy)
      if (p < 1) anim.current = requestAnimationFrame(frame)
      else {
        anim.current = null
        commit()
      }
    }
    anim.current = requestAnimationFrame(frame)
  }

  // The wheel needs a non-passive listener to keep the page from scrolling.
  const latestWheel = useRef<(e: WheelEvent) => void>(() => {})
  latestWheel.current = (e: WheelEvent) => {
    const el = box.current
    if (!el) return
    // A sideways trackpad swipe (no Ctrl) pans.
    if (!e.ctrlKey && !e.metaKey && Math.abs(e.deltaX) > Math.abs(e.deltaY)) return
    e.preventDefault()
    const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? el.clientHeight : 1
    // A pinch sends small deltas: give it more weight.
    const rate = e.ctrlKey ? WHEEL_RATE * 5 : WHEEL_RATE
    const b = el.getBoundingClientRect()
    if (anim.current !== null) {
      cancelAnimationFrame(anim.current)
      anim.current = null
    }
    const vx = e.clientX - b.left
    const vy = e.clientY - b.top
    const factor = Math.exp(-e.deltaY * unit * rate)
    // A mouse-wheel notch (a big step, or lines/pages) glides there; a trackpad (small pixel steps, a pinch) follows 1:1.
    const notch = e.deltaMode !== 0 || (!e.ctrlKey && Math.abs(e.deltaY) >= 40)
    if (!notch) {
      glide.current = null
      apply(live.current * factor, vx, vy)
      later()
      return
    }
    const to = clamp((glide.current?.to ?? live.current) * factor)
    const running = glide.current !== null
    glide.current = { to, vx, vy, last: glide.current?.last ?? performance.now() }
    if (!running) requestAnimationFrame(glideFrame)
  }
  // The wheel's glide: the zoom eases toward its target (each notch moves the target), ~120 ms to settle.
  const glideFrame = (now: number) => {
    const gl = glide.current
    if (!gl) return
    const dt = Math.max(0, now - gl.last)
    gl.last = now
    const gap = Math.log(gl.to / live.current)
    if (Math.abs(gap) < 0.003) {
      apply(gl.to, gl.vx, gl.vy)
      glide.current = null
      later()
      return
    }
    apply(live.current * Math.exp(gap * (1 - Math.exp(-dt / 45))), gl.vx, gl.vy)
    requestAnimationFrame(glideFrame)
  }
  // Two fingers pinch (and pan) round their midpoint, drawn as a transform until they lift (../pinch.ts); passive touch events; the browser's own page zoom stays out by touch-action. One finger scrolls natively.
  const pinchFns = useRef({ clamp, apply, later })
  pinchFns.current = { clamp, apply, later }
  const pinchRef = useRef<((e: TouchEvent) => void) | null>(null)
  pinchRef.current ??= pinchZoom({
    box: () => box.current,
    inner: () => inner.current,
    zoom: () => live.current,
    clamp: (z) => pinchFns.current.clamp(z),
    apply: (z, x, y) => pinchFns.current.apply(z, x, y),
    done: () => pinchFns.current.later(),
  })
  const latestTouch = useRef<(e: TouchEvent) => void>(() => {})
  latestTouch.current = (e: TouchEvent) => pinchRef.current?.(e)
  useEffect(() => {
    const el = box.current
    if (!el) return
    const onWheel = (e: WheelEvent) => latestWheel.current(e)
    const onTouch = (e: TouchEvent) => latestTouch.current(e)
    el.addEventListener('wheel', onWheel, { passive: false })
    // Passive, so a one-finger scroll never waits for the page (../pinch.ts).
    el.addEventListener('touchstart', onTouch, { passive: true })
    el.addEventListener('touchmove', onTouch, { passive: true })
    el.addEventListener('touchend', onTouch, { passive: true })
    el.addEventListener('touchcancel', onTouch, { passive: true })
    return () => {
      el.removeEventListener('wheel', onWheel)
      el.removeEventListener('touchstart', onTouch)
      el.removeEventListener('touchmove', onTouch)
      el.removeEventListener('touchend', onTouch)
      el.removeEventListener('touchcancel', onTouch)
    }
  }, [])
  useEffect(() => {
    const el = box.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(() => {
      // A bigger viewport may need a bigger smallest zoom.
      if (!sizeFirst() && live.current < fitZoom()) apply(fitZoom())
      setPx(tileW() / g.w)
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(
    () => () => {
      if (settle.current !== null) window.clearTimeout(settle.current)
      if (anim.current !== null) cancelAnimationFrame(anim.current)
    },
    [],
  )
  // The keyboard: arrows held pan (a glide per frame, about a screen width a
  // second), + / − zoom. Only a map on screen listens.
  useEffect(() => {
    const el = box.current
    if (!el) return
    const held = new Set<string>()
    let frame: number | null = null
    let last = 0
    const shown = () => {
      const check = (el as HTMLElement & { checkVisibility?: () => boolean }).checkVisibility
      return el.clientWidth > 0 && (typeof check !== 'function' || check.call(el))
    }
    const step = (now: number) => {
      const dt = Math.min(50, now - last)
      last = now
      const ddx = (held.has('ArrowRight') ? 1 : 0) - (held.has('ArrowLeft') ? 1 : 0)
      const ddy = (held.has('ArrowDown') ? 1 : 0) - (held.has('ArrowUp') ? 1 : 0)
      if (!ddx && !ddy) {
        frame = null
        return
      }
      const speed = Math.max(500, el.clientWidth) / 1000
      el.scrollLeft += ddx * speed * dt
      el.scrollTop += ddy * speed * dt
      wrap()
      frame = requestAnimationFrame(step)
    }
    const down = (e: KeyboardEvent) => {
      if (keyBlocked(e) || !shown()) return
      if (e.key.startsWith('Arrow')) {
        e.preventDefault()
        held.add(e.key)
        if (frame === null) {
          last = performance.now() - 16
          frame = requestAnimationFrame(step)
        }
      } else if ((e.key === '+' || e.key === '=') && !e.repeat) {
        e.preventDefault()
        animateTo(live.current * STEP)
      } else if ((e.key === '-' || e.key === '_') && !e.repeat) {
        e.preventDefault()
        animateTo(live.current / STEP)
      }
    }
    const up = (e: KeyboardEvent) => {
      held.delete(e.key)
    }
    const stop = () => held.clear()
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    window.addEventListener('blur', stop)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
      window.removeEventListener('blur', stop)
      if (frame !== null) cancelAnimationFrame(frame)
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  /** The scroll position that puts a point (in grid units) in the middle of the view: in the middle copy, or (`near`) in the copy closest to what is shown. */
  const middleAt = (c: readonly [number, number], near: boolean) => {
    const el = box.current
    const inn = inner.current
    if (!el || !inn) return null
    const t = tileW()
    const s = t / g.w
    const left = inn.offsetLeft + t + c[0] * s - el.clientWidth / 2
    const copies = near ? [left, left - t, left + t].filter((x) => x === left || (x >= 0 && x <= el.scrollWidth - el.clientWidth)) : [left]
    return { left: copies.reduce((a, b) => (Math.abs(b - el.scrollLeft) < Math.abs(a - el.scrollLeft) ? b : a)), top: inn.offsetTop + c[1] * s - el.clientHeight / 2 }
  }
  /** Bring a point (in grid units) to the middle of the view; smoothly, by the shorter way round the world. */
  const centreOn = (c: readonly [number, number], smooth: boolean) => {
    const el = box.current
    const to = middleAt(c, smooth)
    if (!el || !to) return
    gliding.current?.()
    gliding.current = smooth
      ? whenStill(el, () => {
          gliding.current = null
          wrap()
        })
      : null
    el.scrollTo?.({ ...to, behavior: smooth ? 'smooth' : 'auto' })
  }
  useEffect(() => () => gliding.current?.(), [])
  // First view: where the viewer can act, else their own pieces, else the middle of the world.
  const actHere = props.selected ?? props.rings?.[0] ?? props.highlight?.[0] ?? null
  useLayoutEffect(() => {
    if (!sizeFirst() && live.current < fitZoom()) apply(fitZoom())
    if (live.current !== zoom) setZoom(live.current)
    setPx(tileW() / g.w)
    const mine = props.game && props.me ? Object.values(props.game.units).find((u) => u.empireId !== 'kingdom' && props.game!.empires[u.empireId]?.owner === props.me && u.area) : undefined
    const start = [actHere, mine?.area].find((a) => a && g.rooms.has(a))
    centreOn(start ? middleOf(g, start) : [g.w / 2, g.h / 2], false)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  /** Glide to an area that is out of view, or (`middle`) far from the middle of it; false when there is nothing to do. */
  const glideTo = (area: AreaId | null, middle = false): boolean => {
    const el = box.current
    const inn = inner.current
    const c = area && g.rooms.has(area) ? middleOf(g, area) : undefined
    if (!el || !inn || !c) return false
    const t = tileW()
    const s = t / g.w
    const x = inn.offsetLeft + c[0] * s
    const y = inn.offsetTop + c[1] * s
    const inView = (left: number) => x + left >= el.scrollLeft && x + left <= el.scrollLeft + el.clientWidth
    if (middle) {
      const to = middleAt(c, true)
      if (!to || !offMiddle(el, to)) return false
    } else if ((inView(0) || inView(t) || inView(2 * t)) && y >= el.scrollTop && y <= el.scrollTop + el.clientHeight) return false
    centreOn(c, true)
    return true
  }
  // A new place to act that is out of view: glide there.
  useEffect(() => void glideTo(actHere), [actHere]) // eslint-disable-line react-hooks/exhaustive-deps
  useImperativeHandle(props.reach, () => (area, then) => (glideTo(area, true) && box.current ? whenStill(box.current, then) : null))
  // The focus areas (a hand card's start areas, the empire whose turn it is): centred, zooming out to fit them all, never in.
  useEffect(() => {
    const cells = (props.focus ?? []).map((a) => g.anchor.get(a)).filter((c): c is Cell => Boolean(c))
    const el = box.current
    if (!cells.length || !props.focusKey || !el) return
    // Round the world: the columns' tightest span starts after the widest empty gap between them.
    const cols = [...new Set(cells.map((c) => c[0]))].sort((a, b) => a - b)
    let start = cols[0]
    let gap = cols[0] + g.w - cols[cols.length - 1]
    for (let i = 1; i < cols.length; i++) {
      if (cols[i] - cols[i - 1] > gap) {
        gap = cols[i] - cols[i - 1]
        start = cols[i]
      }
    }
    const xs = cells.map((c) => (c[0] < start ? c[0] + g.w : c[0]))
    const ys = cells.map((c) => c[1])
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
    const s = tileW() / g.w
    if (s && el.clientWidth && el.clientHeight) {
      const need = Math.min(el.clientWidth / (x1 - x0 + 5), el.clientHeight / (y1 - y0 + 5))
      if (need < s) {
        apply(live.current * (need / s))
        later()
      }
    }
    centreOn([((x0 + x1 + 1) / 2) % g.w, (y0 + y1 + 1) / 2], true)
  }, [props.focusKey]) // eslint-disable-line react-hooks/exhaustive-deps

  // Stable callbacks for the memoised copies, calling the latest ones.
  const latest = useRef(props)
  latest.current = props
  const [onSelect] = useState(() => (id: AreaId) => latest.current.onSelect?.(id))
  const [onHover] = useState(() => (id: AreaId | null) => latest.current.onHover?.(id))
  const [onArrowClick] = useState(() => (i: number) => latest.current.onArrowClick?.(i))
  const overlayAt = props.overlay && g.rooms.has(props.overlay.area) ? middleOf(g, props.overlay.area) : undefined

  // Detail follows the size of a square on screen (names need room, stacks open up close).
  const detail: Detail = !px || px < 30 ? 'far' : px >= 64 ? 'close' : 'normal'
  const button = 'h-8 min-w-8 rounded bg-neutral-800 px-2 text-sm text-neutral-100 hover:bg-neutral-700 disabled:opacity-40'
  return (
    <div className="relative h-full w-full bg-sky-950">
      <div
        ref={box}
        className="flex h-full w-full cursor-grab overflow-auto overscroll-contain active:cursor-grabbing"
        style={{ scrollbarWidth: 'thin', touchAction: 'pan-x pan-y' }}
        onScroll={wrap}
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
          wrap()
          if (Math.abs(box.current.scrollLeft - (d.left - (e.clientX - d.x))) > 1) d.left = box.current.scrollLeft + (e.clientX - d.x)
        }}
        onPointerUp={() => {
          swallowClick.current = Boolean(drag.current?.moved)
          drag.current = null
        }}
        onPointerCancel={() => {
          drag.current = null
        }}
        onClickCapture={(e) => {
          if (swallowClick.current) {
            e.stopPropagation()
            swallowClick.current = false
          }
        }}
      >
        {/* Auto margins centre a grid lower than the view, and give way when it is bigger. */}
        <div ref={inner} className="my-auto shrink-0" style={{ width: `${zoom * 300}%` }}>
          <svg viewBox={`0 0 ${3 * g.w * S} ${g.h * S}`} className="block h-auto w-full select-none" role="img" aria-label={`Grid map: ${props.map.name}`} onMouseLeave={() => props.onHover?.(null)}>
            <MemoTiles {...props} focus={undefined} focusKey={undefined} overlay={undefined} onSelect={props.onSelect && onSelect} onHover={props.onHover && onHover} onArrowClick={props.onArrowClick && onArrowClick} onArrowDrop={undefined} grid={g} detail={detail} />
            {overlayAt &&
              [0, 1, 2].map((n) => (
                <g key={n} transform={`translate(${(n * g.w + overlayAt[0]) * S} ${overlayAt[1] * S})`}>
                  {props.overlay!.render(0.75)}
                </g>
              ))}
          </svg>
        </div>
      </div>
      <div hidden={props.noZoomButtons} className="absolute top-2 right-2 z-10 flex items-center gap-1 rounded bg-neutral-900/80 p-1">
        <button type="button" className={button} onClick={() => animateTo(live.current / STEP)} aria-label="Zoom out">
          −
        </button>
        <span ref={readout} className="w-10 text-center text-xs text-neutral-300 tabular-nums">
          {zoom.toFixed(1)}×
        </span>
        <button type="button" className={button} onClick={() => animateTo(live.current * STEP)} aria-label="Zoom in">
          +
        </button>
        <button type="button" className={button} onClick={() => animateTo(fitZoom())}>
          Fit
        </button>
      </div>
    </div>
  )
}

/** Props compared by content: the table rebuilds these lists and maps on every render (a hover, say). */
const BY_CONTENT = new Set(['highlight', 'picked', 'mergeHighlight', 'rings', 'dimmed', 'fade', 'badges', 'tint', 'tintNames', 'figures', 'fronts', 'shade', 'arrows', 'layers'])

/**
 * The three copies are hundreds of shapes each, so they re-render only when
 * what they show changes: lists and maps are compared by content, the
 * callbacks are stable (they call the latest ones, see GridScroller), the
 * overlay (the radial menu) is drawn outside them, and where to scroll
 * (`focus`) is the scroller's business: gliding there draws nothing again.
 */
function sameTiles(a: Record<string, unknown>, b: Record<string, unknown>): boolean {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)])
  for (const k of keys) {
    if (a[k] === b[k]) continue
    if (!BY_CONTENT.has(k) || a[k] === undefined || b[k] === undefined) return false
    if (JSON.stringify(a[k]) !== JSON.stringify(b[k])) return false
  }
  return true
}

const MemoTiles = memo(function MemoTiles(props: MapProps & { grid: GridLayout; detail: Detail }) {
  const g = props.grid
  return (
    <>
      {[0, 1, 2].map((n) => (
        <g key={n} transform={`translate(${n * g.w * S} 0)`}>
          <GridDrawing {...props} />
        </g>
      ))}
    </>
  )
}, sameTiles as (a: object, b: object) => boolean)

/** A bold letter's width as a share of the font size: a safe average, so an estimated line never runs over. */
const LETTER = 0.58

/**
 * An area's name to fit `width`: on one line at the largest size when it
 * fits, else on two lines broken at the space that evens them out, smaller
 * only when a line still runs over (Lior, 22 Dec 2026: the long names, the
 * seas' most of all, were shrunk onto one line and couldn't be read).
 */
export function nameLines(name: string, width: number, max: number): { lines: string[]; size: number } {
  const sizeFor = (lines: string[]) => Math.min(max, width / (LETTER * Math.max(...lines.map((l) => l.length))))
  const words = name.split(' ')
  let best = { lines: [name], size: sizeFor([name]) }
  for (let i = 1; i < words.length && best.size < max; i++) {
    const lines = [words.slice(0, i).join(' '), words.slice(i).join(' ')]
    const size = sizeFor(lines)
    if (size > best.size) best = { lines, size }
  }
  return best
}

/** The lines of a name, centred on `x`, the first one's top at `y`. */
function NameText({ lines, size, x, y, ...rest }: { lines: string[]; size: number; x: number; y: number } & SVGProps<SVGTextElement>) {
  return (
    <text textAnchor="middle" fontSize={size} {...rest}>
      {lines.map((l, i) => (
        <tspan key={i} x={x} y={y + size * (0.8 + i * NAME_LINE)}>
          {l}
        </tspan>
      ))}
    </text>
  )
}

/** From one line of a name to the next, as a share of the font size. */
const NAME_LINE = 1.02

function GridDrawing({ grid: g, map, game, me, selected, picked, destination, onSelect, highlight, mergeHighlight, dimmed, rings, dimOthers, arrows, political, tint, muted, tintNames, figures, fronts, outlined, shade, fade, badges, contents, onHover, onArrowClick, layers = DEFAULT_LAYERS, openStacks, detail }: MapProps & { grid: GridLayout; detail: Detail }) {
  const { byId, outline, tiles, seams, connectors, barrier, crossings, rivers, riverPairs, banks, links } = useStatic(g, map)
  const [hoverStack, setHoverStack] = useState<{ area: AreaId; empireId: string } | null>(null)
  const faded = (id: AreaId) => Boolean(fade?.includes(id)) || Boolean(dimOthers && (highlight?.length || dimmed?.length) && id !== selected && !highlight?.includes(id) && !dimmed?.includes(id))
  /** What runs between two areas (a river, a sea border, a crossing) is darkened with them, but not along an area that stays lit (Lior, 1 Jan 2027: the rivers outshone a highlighted list). */
  const quiet = (l: { a: AreaId; b: AreaId }) => faded(l.a) && faded(l.b)
  const holderColour = (id: AreaId) => {
    const st = game?.areas[id]
    const e = st?.heldBy && st.heldBy !== 'kingdom' ? game?.empires[st.heldBy] : null
    return e ? unitColour(e.counterSet) : st?.heldBy === 'kingdom' ? (political ? KINGDOM_FILL : '#9ca3af') : null
  }
  /** What to paint its land and outlines with: on the political map its colour, or the broad stripes of a striped set; in Contents the outline's narrower ones (the defs below). */
  const holderPaint = (id: AreaId, colour: string) => paintOf(colour, `grid-stripes-${game?.areas[id]?.heldBy}`)
  /** The empire holding an area; its areas show as one realm on the political and Contents maps, with no lines between them (Lior, 15 Dec 2026). Kingdoms stay apart. */
  const realm = (id: AreaId) => {
    const h = game?.areas[id]?.heldBy
    return h && h !== 'kingdom' && game?.empires[h] ? h : null
  }
  const centre = (id: AreaId) => {
    if (!g.rooms.has(id)) return null
    const [x, y] = middleOf(g, id)
    return { x: x * S, y: y * S }
  }
  /** Land an empire's name (Political, History) or a faith's (Religion) is written across, in place of the areas' own names, as on the printed map (Lior, 23 Dec 2026). */
  const nameless = (a: MapArea) => a.kind === 'land' && !contents && Boolean((political && realm(a.id)) || tintNames?.[a.id])
  const hasSite = (id: AreaId) => hasSiteRow(game, byId.get(id)!, layers)
  /** How high an area's markers and its units, or the figure in their place, stand together, in drawing units. */
  const standing = (site: boolean, units: boolean, figure = false) => (site ? SITE_H + 0.4 : 0) + (units ? TOKEN + 1.4 : figure ? FIGURE_H + 1.4 : 0)
  // The realms' and faiths' names: across each piece of two tiles or more, keeping clear of the markers and figures (at the foot of
  // those tiles) and of the other areas' names, but not of the units: these maps are read with the units off (Lior, 23 Dec
  // 2026), and units switched on stand over the names. A one-tile piece's name fills its tile (`own`), as does one that fits
  // nowhere across its piece.
  const shown = Boolean(game && !contents && (political || tintNames))
  const { labels, own } = useMemo(() => {
    const own = new Map<AreaId, string>()
    if (!shown || !game) return { labels: [], own }
    const by = political ? undefined : { keyOf: (id: AreaId) => tintNames?.[id] ?? null, nameOf: (k: string) => k }
    const text = (key: string) => (by ? key : game.empires[key].name)
    const pieces = [...realmGroups(map, game, (id) => g.rooms.has(id), by)].flatMap(([key, groups]) => (key === 'kingdom' && !by ? [] : groups.map((areas) => ({ key, areas }))))
    for (const p of pieces) if (p.areas.length === 1) own.set(p.areas[0], text(p.key))
    const taken: Record<AreaId, Box> = {}
    for (const a of map.areas) {
      const r = g.rooms.get(a.id)
      if (a.kind !== 'land' || !r || !game.areas[a.id]?.heldBy) continue
      const [x, y, w, h] = [r.x * S, r.y * S, r.w * S, r.h * S]
      const high = standing(hasSite(a.id), false, Boolean(figures?.[a.id]))
      if (!nameless(a)) taken[a.id] = [x, y, x + w, y + 7 + high]
      else if (high) taken[a.id] = [x, y + h - FOOT - high, x + w, y + h]
    }
    const labels = realmLabels(map, game, (id) => g.rooms.has(id) && !own.has(id), gridShapes(g), by, { taken, minFont: SMALLEST_REALM_NAME, grow: REALM_NAME_GROW })
    const named = new Set(labels.flatMap((l) => l.areas))
    for (const p of pieces) if (!p.areas.some((id) => named.has(id))) own.set(p.areas[0], text(p.key))
    return { labels, own }
  }, [shown, game, map, g, layers, political, tintNames, figures]) // eslint-disable-line react-hooks/exhaustive-deps
  const fans: ReactNode[] = []
  const chosen = (id: AreaId) => selected === id || destination === id || Boolean(picked?.includes(id))
  const ring = (id: AreaId) => (id === destination ? DESTINATION_COLOUR : chosen(id) ? '#fbbf24' : highlight?.includes(id) ? '#f472b6' : dimmed?.includes(id) ? '#9ca3af' : null)
  const handlers = (id: AreaId) => ({
    'data-area': id,
    onClick: () => onSelect?.(id),
    onMouseEnter: () => onHover?.(id),
    style: { cursor: onSelect ? 'pointer' : undefined },
  })

  /**
   * Name, site and stacks of an area, stacked down its room: the name on top,
   * right under it the city, fort, temple and disorder markers in a row (the
   * Contents list's SiteRow), then the units (Lior, 21 Dec 2026).
   */
  const place = (a: MapArea, room: Room) => {
    const cx = (room.x + room.w / 2) * S
    const top = room.y * S
    const stacks = game && layers.units ? stacksIn(game, a.id, me) : []
    const site = hasSite(a.id)
    const figure = contents ? undefined : figures?.[a.id]
    const realmName = own.get(a.id)
    const unnamed = nameless(a) && !realmName
    const slot = (sk: StackInfo) => TOKEN + 2 + (sk.units.length && sk.leaders.length ? LEADER_SIDE : 0)
    const xs: number[] = []
    stacks.reduce((at, sk) => (xs.push(at), at + slot(sk)), 0)
    const width = stacks.reduce((t, sk) => t + slot(sk), 0) - (stacks.length ? 2 : 0)
    const left = cx - width / 2
    // A realm's name fills its tile in the lettering of the names across larger realms, over the markers' row; with units there it keeps to the top.
    const siteFoot = top + room.h * S - FOOT - SITE_H
    const filling = Boolean(realmName) && !stacks.length && !figure
    const big = realmName ? nameLines(realmName.toUpperCase(), (room.w * S - 3) * CAPITALS, filling ? 8 : 4) : null
    const bigTop = filling ? (top + (site ? siteFoot : top + room.h * S)) / 2 - (big!.size * (1 + (big!.lines.length - 1) * NAME_LINE)) / 2 : top + 1.4
    const name = big ?? nameLines(a.name, room.w * S - (g.old ? 2 : 1.4), a.kind === 'land' ? 4 : g.old ? 4.4 : SEA_NAME)
    // The markers' row just under the name, the units' row just under it (or where the markers would be); at the foot of the tile where a realm's name takes the top.
    const nameEnd = unnamed ? top + room.h * S - FOOT - standing(site, stacks.length > 0, Boolean(figure)) - 0.4 : top + 1.4 + name.size * (1 + (name.lines.length - 1) * NAME_LINE)
    const siteY = filling ? siteFoot + SITE_H / 2 : nameEnd + 0.4 + SITE_H / 2
    const unitsTop = nameEnd + (site ? SITE_H + 0.8 : 1)
    return { cx, top, figure, stacks, site, unnamed, xs, left, big, bigTop, name, siteY, unitsTop }
  }
  const pieces = (a: MapArea) => {
    const room = g.rooms.get(a.id)
    if (!room) return null
    const { cx, top, figure, stacks, site, unnamed, xs, left, big, bigTop, name, siteY, unitsTop } = place(a, room)
    stacks.forEach((sk, i) => {
      const open = (sk.mine && (openStacks || selected === a.id)) || (hoverStack?.area === a.id && hoverStack.empireId === sk.empireId)
      if (!open || detail === 'far') return
      const x = left + xs[i] + TOKEN / 2
      fans.push(sk.mine ? <StackFan key={`fan-${a.id}-${sk.empireId}`} s={sk} x={x} y={unitsTop} /> : <StackPeek key={`peek-${a.id}-${sk.empireId}`} s={sk} x={x} y={unitsTop} />)
    })
    return (
      <g key={`p-${a.id}`} pointerEvents={a.kind === 'land' ? undefined : 'none'} {...(a.kind === 'land' ? handlers(a.id) : {})}>
        {big && <NameText {...big} x={cx} y={bigTop} {...realmInk((political ? holderColour(a.id) : tint?.[a.id]) ?? '#94a3b8')} fontFamily={REALM_FONT} fontWeight={700} strokeWidth={big.size * 0.035} strokeOpacity={0.7} paintOrder="stroke" pointerEvents="none" />}
        {detail !== 'far' && !big && !unnamed && (
          <NameText {...name} x={cx} y={top + 1.4} fill={a.kind === 'land' ? '#f8fafc' : '#bae6fd'} fontStyle={a.kind === 'land' ? undefined : 'italic'} pointerEvents="none" stroke="#0b1220" strokeWidth={0.5} paintOrder="stroke" />
        )}
        {site && game && (
          <g pointerEvents="none">
            <SiteRow g={game} area={a} cx={cx} cy={siteY} h={SITE_H} max={room.w * S - 2} layers={layers} />
          </g>
        )}
        {figure && (
          <g pointerEvents="none">
            <Figure f={figure} cx={cx} y={unitsTop} h={FIGURE_H} max={room.w * S - 2} />
          </g>
        )}
        {stacks.map((sk, i) => (
          <StackToken key={sk.empireId} s={sk} x={left + xs[i]} y={unitsTop} detail={detail} onEnter={() => setHoverStack({ area: a.id, empireId: sk.empireId })} onLeave={() => setHoverStack(null)} />
        ))}
      </g>
    )
  }

  /**
   * Where a planned move's units are drawn in an area: their counters there
   * (none when they all left), and where they stood otherwise. "Coast" is the
   * sea whose coast ships lie on there (dockedShips).
   */
  const spotsOf = (id: AreaId, empireId: string, units: { type: string; coast?: AreaId }[]): { boxes: Spot[]; stood: Point } => {
    const a = byId.get(id)!
    const room = g.rooms.get(id)!
    if (!contents || !game) {
      const { cx, stacks, left, xs, unitsTop } = place(a, room)
      const i = stacks.findIndex((sk) => sk.empireId === empireId)
      const row = unitsTop + TOKEN / 2
      return i < 0 ? { boxes: [], stood: { x: stacks.length ? left - 2 : cx, y: row } } : { boxes: [{ x: left + xs[i], y: unitsTop, w: TOKEN, h: TOKEN }], stood: { x: left + xs[i], y: row } }
    }
    const { docked, fit } = contentsLayout(g, game, a, room, !g.old, me, layers)
    const of = (type: string, coast?: AreaId) => units.some((u) => u.type === type && (coast === undefined || u.coast === coast))
    const boxes = [
      ...dockSpots(docked).flatMap((d) => d.chips.filter((c) => c.empireId === empireId && of(c.type, d.sea)).map((c) => ({ x: c.x, y: c.y, w: DOCK, h: DOCK }))),
      ...fit.placed.flatMap((p) => (p.c?.icon && p.empireId === empireId && of(p.c.icon) ? [{ x: p.x, y: p.y, w: fit.h, h: fit.h }] : [])),
    ]
    const sea = units.find((u) => u.coast)?.coast
    const edge = sea && coastEdge(g, id, sea)
    if (edge) return { boxes, stood: { x: edge.x, y: edge.y } }
    // Right after the empire's other counters there, or at the start of an empty list.
    const last = fit.placed.filter((p) => p.c && p.empireId === empireId).pop()
    return { boxes, stood: last ? { x: Math.min(last.x + fit.h * 1.6, (room.x + room.w) * S - 2), y: last.y + fit.h / 2 } : { x: room.x * S + LIST_X, y: Math.min(fit.head.top + 3, (room.y + room.h) * S - 3) } }
  }
  // Planned moves: from the counters that move (or where they stood) to those same counters where the plan puts them, each
  // area crossed where it borders the next (Lior, 25 Dec 2026: lines from edge to edge of the tiles touched no unit).
  const moves = (arrows ?? []).flatMap((ar, i) => {
    const ids = [ar.from, ...ar.path]
    const stops = ids.filter((id) => g.rooms.has(id) && byId.has(id))
    if (stops.length < 2) return []
    const units = ar.units ?? []
    const from = spotsOf(stops[0], ar.empireId ?? '', units.map((u) => ({ type: u.type, coast: u.from })))
    const to = spotsOf(stops[stops.length - 1], ar.empireId ?? '', units.map((u) => ({ type: u.type, coast: u.to })))
    const [a, b] = [from.boxes.length ? from.boxes.map(middle) : [from.stood], to.boxes.length ? to.boxes.map(middle) : [to.stood]]
    // The two counters nearest each other, the far one on this side of the wrap.
    const [start, end] = closest(a, b, g.w * S)
    const pts = moveRoute(g, stops, { x: start.x / S, y: start.y / S }, { x: end.x / S, y: end.y / S }).map((p) => ({ x: p.x * S, y: p.y * S }))
    const box = to.boxes[b.indexOf(end)]
    const last = pts.length - 1
    pts[last] = boxEdge(pts[last], pts[last - 1], box ?? { w: 0, h: 0 }, 0.9)
    return [{ ar, i, ids, pts, rings: to.boxes, bare: !from.boxes.length }]
  })

  /** An area's terrain colour, muted where no empire holds it on the political map. */
  const terrain = (a: MapArea) => ((political && !realm(a.id)) || (muted && !tint?.[a.id]) ? MUTED_TERRAIN_FILL[terrainNow(game, a)] : terrainPaint(game, a))
  const seaIds = [...g.cells.keys()].filter((id) => byId.get(id)?.kind !== 'land')
  const landIds = [...g.cells.keys()].filter((id) => byId.get(id)?.kind === 'land')
  return (
    <g>
      <defs>
        <TurnedTerrain map={map} game={game} step={3} />
        {(political || contents || outlined) && Object.values(game?.empires ?? {}).map((e) => <StripePaint key={e.id} id={`grid-stripes-${e.id}`} colour={unitColour(e.counterSet)} step={political ? REALM_STRIPE : 5} strong={!political} faint={political} />)}
      </defs>
      {/* Seas and oceans in the map's colours (an empire's thinly striped in its colour on the political map, with a thick edge), a solid line where two meet. */}
      {political && game && (
        <defs>
          {[...new Set(seaIds.filter((id) => realm(id)).map((id) => `${byId.get(id)?.kind}|${realm(id)}`))].map((k) => {
            const [kind, h] = k.split('|')
            return <HeldSeaStripes key={k} kind={kind} holder={h} colour={unitColour(game.empires[h].counterSet)} step={3.1} />
          })}
        </defs>
      )}
      {seaIds.map((id) => (
        <path key={id} {...handlers(id)} d={outline.get(id)} fill={political && realm(id) ? `url(#sea-${byId.get(id)?.kind}-${realm(id)})` : byId.get(id)?.kind === 'ocean' ? OCEAN : SEA} opacity={faded(id) ? 0.3 : 1} />
      ))}
      {[false, true].map((dark) => {
        const d = seams.filter((s) => quiet(s) === dark).map((s) => s.d).join('')
        return d && <path key={`seams-${dark}`} data-seams d={d} pointerEvents="none" fill="none" stroke={SEAM_COLOUR} strokeOpacity={0.8} strokeWidth={0.6} strokeLinecap="round" opacity={dark ? 0.3 : undefined} />
      })}
      {/* An empire's sea: a thick line in its colour just inside its edge, over the stripes and under the land (Lior, 20 Dec 2026). */}
      {political && game && (
        <g pointerEvents="none">
          {seaIds.map((id) => {
            const r = realm(id)
            if (!r) return null
            return (
              <g key={id} opacity={faded(id) ? 0.3 : 1}>
                <clipPath id={`held-sea-clip-${id}`}>
                  <path d={outline.get(id)} />
                </clipPath>
                <Painted colour={unitColour(game.empires[r].counterSet)} step={4} strong>
                  {(paint) => <path d={segPath(outerEdges(g, id, [...g.cells.keys()].filter((b) => realm(b) === r)))} fill="none" stroke={paint} strokeWidth={HELD_SEA_LINE} strokeLinecap="round" strokeLinejoin="round" clipPath={`url(#held-sea-clip-${id})`} />}
                </Painted>
              </g>
            )
          })}
        </g>
      )}
      {/* Land crossings: a strip of land, outlined, showing between the two squares it joins. */}
      <g pointerEvents="none">
        {crossings.map((c) => (
          <g key={`${c.a}|${c.b}`} opacity={quiet(c) ? 0.3 : 1}>
            <path d={c.d} stroke="#0b1220" strokeWidth={CROSSING_WIDTH + 1.2} strokeLinecap="round" />
            <path d={c.d} stroke={CROSSING_FILL} strokeWidth={CROSSING_WIDTH} strokeLinecap="round" />
          </g>
        ))}
      </g>
      {/* Land, coloured by its terrain; islands sit on their sea with sea all round. */}
      {[...landIds, ...g.islands.keys()].map((id) => {
        const a = byId.get(id)
        if (!a) return null
        const island = g.islands.has(id)
        return (
          <g key={id} {...handlers(id)} opacity={faded(id) ? 0.3 : 1}>
            {g.old ? (
              <>
                <path d={outline.get(id)} fill={contents ? CONTENTS_LAND : terrain(a)} stroke={island ? '#e0f2fe' : contents ? (realm(id) ? CONTENTS_LAND : '#94a3b8') : political && realm(id) ? TERRAIN_FILL[terrainNow(game, a)] : GAP} strokeOpacity={island ? 0.6 : 1} strokeWidth={0.6} strokeLinejoin="round" />
                {contents && <TerrainFlag room={g.rooms.get(id)!} fill={terrainPaint(game, a)} />}
              </>
            ) : (
              <>
                <path d={outline.get(id)} fill={GAP} stroke={GAP} strokeWidth={0.5} strokeLinejoin="round" />
                <path d={tiles.get(id)?.face} fill={contents ? CONTENTS_TILE : terrain(a)} stroke={contents && !realm(id) ? '#94a3b8' : 'none'} strokeWidth={0.5} strokeLinejoin="round" />
              </>
            )}
          </g>
        )
      })}
      {/* The holders' colours (opaque for an empire on the political map, with a darker outline, kingdoms one opaque neutral grey, land no one holds in muted terrain: Lior, 17 Dec 2026; faint in Contents, where the text must read: Lior found its borders unclear, 15 Dec 2026), then their outlines (thin on the political map, bolder in Contents), above every square so no neighbour covers them; round an empire as a whole, with no lines inside it (Lior, 15 Dec 2026). */}
      {(political || contents) && (
        <g pointerEvents="none">
          {political && (
            <defs>
              <NeutralHatch step={4} />
            </defs>
          )}
          {[...landIds, ...g.islands.keys()].map((id) => {
            const hc = holderColour(id)
            return hc && <path key={`wash-${id}`} d={outline.get(id)} fill={political && game?.areas[id]?.heldBy === 'kingdom' ? 'url(#neutral-hatch)' : political ? holderPaint(id, hc) : hc} fillOpacity={political ? 1 : 0.14} opacity={faded(id) ? 0.3 : 1} />
          })}
          {/* Each outline is a band just inside its area (a stroke twice as wide, clipped to the area), so a river along the border runs beside it, neither hiding it nor hidden (Lior, 15 Dec 2026). */}
          {[...landIds, ...g.islands.keys()].map((id) => {
            const hc = holderColour(id)
            if (!hc) return null
            const r = realm(id)
            const d = r ? segPath(outerEdges(g, id, landIds.filter((b) => realm(b) === r))) : outline.get(id)
            return (
              <g key={id} opacity={faded(id) ? 0.3 : 1}>
                <clipPath id={`realm-clip-${id}`}>
                  <path d={outline.get(id)} />
                </clipPath>
                <path d={d} fill="none" stroke={political ? frontierColour(hc) : holderPaint(id, hc)} strokeWidth={political ? RIVER_HALF * 2 + 1 : RIVER_HALF * 2 + 2} strokeLinecap="round" strokeLinejoin="round" clipPath={`url(#realm-clip-${id})`} />
              </g>
            )
          })}
        </g>
      )}
      {/* Each tile's terrain in Contents: a band along its top, right over the name, inside the outline of the empire that holds it. */}
      {contents && (
        <g pointerEvents="none">
          {[...tiles].map(([id, t]) => (
            <path key={id} d={t.band} fill={terrainPaint(game, byId.get(id)!)} opacity={faded(id) ? 0.3 : 1} />
          ))}
        </g>
      )}
      {/* The same outlines along a river, a step further in so the river doesn't cover them; over the terrain bands, which start nearer the edge. */}
      {(political || contents) && (
        <g pointerEvents="none">
          {[...banks.keys()].map((id) => {
            const hc = holderColour(id)
            const r = realm(id)
            const d = hc && bankPath(banks.get(id), (b) => Boolean(r) && realm(b) === r)
            return d ? <path key={id} data-bank={id} d={d} fill="none" stroke={political ? frontierColour(hc) : holderPaint(id, hc)} strokeWidth={RIVER_BED + (political ? 1 : 2)} strokeLinecap="round" clipPath={`url(#realm-clip-${id})`} opacity={faded(id) ? 0.3 : 1} /> : null
          })}
        </g>
      )}
      {tint && (
        <g pointerEvents="none">
          {Object.entries(tint).map(([id, colour]) => (outline.has(id) ? <path key={id} d={outline.get(id)} fill={colour} opacity={muted ? 0.8 : 0.45} /> : null))}
        </g>
      )}
      {shade && (
        <g pointerEvents="none">
          {Object.entries(shade).map(([id, tone]) => (outline.has(id) ? <path key={id} d={outline.get(id)} {...SHADE[tone]} /> : null))}
        </g>
      )}
      {/* Each empire's land outlined in its colour over a mode's tints, on a dark line: a band inside its areas and inside the rivers, like the outlines of Contents. */}
      {outlined && (
        <g pointerEvents="none" fill="none" strokeLinecap="round" strokeLinejoin="round">
          {[...landIds, ...g.islands.keys()].map((id) => {
            const r = realm(id)
            const hc = r && holderColour(id)
            if (!hc) return null
            const d = segPath(outerEdges(g, id, landIds.filter((b) => realm(b) === r)))
            const bank = bankPath(banks.get(id), (b) => realm(b) === r)
            return (
              <g key={id} data-realm-outline={id} opacity={faded(id) ? 0.3 : 1} clipPath={`url(#outline-clip-${id})`}>
                <clipPath id={`outline-clip-${id}`}>
                  <path d={outline.get(id)} />
                </clipPath>
                <path d={d} stroke={FRONT_BED} strokeWidth={RIVER_HALF * 2 + 3} />
                {bank && <path d={bank} stroke={FRONT_BED} strokeWidth={RIVER_BED + 3} />}
                <path d={d} stroke={holderPaint(id, hc)} strokeWidth={RIVER_HALF * 2 + 2} />
                {bank && <path d={bank} stroke={holderPaint(id, hc)} strokeWidth={RIVER_BED + 2} />}
              </g>
            )
          })}
        </g>
      )}
      {/* Selected, picked and the destination of a move (last, so on top), where you can act, what's done. Where you can build is one outline, not one per area. Bands inside their area and under the rivers, like the empires' outlines, so they run beside a river (Lior, 15 Dec 2026). */}
      <g pointerEvents="none">
        {[...g.shapes.keys()].sort((a, b) => Number(chosen(a)) - Number(chosen(b))).map((id) => {
          const colour = ring(id)
          if (!colour) return null
          const dash = dimmed?.includes(id) && !chosen(id) ? '2 1.5' : undefined
          const merged = !chosen(id) && mergeHighlight?.includes(id) ? mergeHighlight : undefined
          const d = merged ? segPath(outerEdges(g, id, merged)) : outline.get(id)
          const bank = bankPath(banks.get(id), (b) => Boolean(merged?.includes(b)))
          return (
            <g key={id}>
              <clipPath id={`lit-clip-${id}`}>
                <path d={outline.get(id)} />
              </clipPath>
              {id === destination && <path d={d} fill="none" stroke={DESTINATION_EDGE} strokeWidth={RIVER_HALF * 2 + 4.4} strokeLinejoin="round" clipPath={`url(#lit-clip-${id})`} />}
              <path data-lit={id} d={d} fill="none" stroke={colour} strokeWidth={RIVER_HALF * 2 + (chosen(id) ? 2.6 : 2)} strokeDasharray={dash} strokeLinecap={dash ? undefined : 'round'} strokeLinejoin="round" clipPath={`url(#lit-clip-${id})`} />
              {bank && id === destination && <path d={bank} fill="none" stroke={DESTINATION_EDGE} strokeWidth={RIVER_BED + 4.4} clipPath={`url(#lit-clip-${id})`} />}
              {bank && <path d={bank} fill="none" stroke={colour} strokeWidth={RIVER_BED + (chosen(id) ? 2.6 : 2)} strokeDasharray={dash} strokeLinecap={dash ? undefined : 'round'} clipPath={`url(#lit-clip-${id})`} />}
            </g>
          )
        })}
      </g>
      {/* Along each arm to a neighbour that isn't beside the tile: a line with a dot on both tiles, so the arm reads as the way between them and not as part of the tile it passes (Lior, 28 Dec 2026: Siam and Malaya). All the dark edges first, so lines sharing an arm join. */}
      <g pointerEvents="none" strokeLinecap="round" strokeLinejoin="round" fill="none">
        {[LINK_EDGE, LINK_COLOUR].map((stroke, top) => (
          <g key={stroke} stroke={stroke}>
            {links.map(({ a, b, way }) => (
              <g key={`${a}-${b}`} data-link={top ? `${a}-${b}` : undefined}>
                <path d={scalePath(`M${way.join(' ')}`, S)} strokeWidth={top ? 0.7 : 1.7} />
                {[way[0], way[way.length - 1]].map(([x, y], end) => (
                  <circle key={end} cx={x * S} cy={y * S} r={top ? 0.8 : 1.3} fill={stroke} stroke="none" />
                ))}
              </g>
            ))}
          </g>
        ))}
      </g>
      {/* Rivers along the shared edge, as on the map: a wavy light line on a dark bed, so it is told from the straight outlines on both sides by its shape too, whatever their colours (Lior, 24 Dec 2026: the Rhine was lost beside a blue empire). All the beds first, so none cuts into a river it joins. */}
      <g pointerEvents="none">
        {rivers.map((r, i) => (
          <path key={`bed-${i}`} d={r.d} opacity={quiet(r) ? 0.3 : undefined} stroke={RIVER_EDGE} strokeWidth={RIVER_WIDTH + 1} strokeLinecap="round" strokeLinejoin="round" fill="none" />
        ))}
        {rivers.map((r, i) => (
          <path key={i} data-river={i} d={r.d} opacity={quiet(r) ? 0.3 : undefined} stroke={RIVER_COLOUR} strokeWidth={RIVER_WIDTH} strokeLinecap="round" strokeLinejoin="round" fill="none" />
        ))}
      </g>
      {/* The end of the printed map: seas that meet here, with no way across. */}
      {barrier && (
        <g opacity={g.barriers.every(([a, b]) => quiet({ a, b })) ? 0.3 : undefined} pointerEvents="none" fill="none" strokeLinecap="round" strokeLinejoin="round">
          <path data-barrier d={barrier} stroke="#e0f2fe" strokeOpacity={0.55} strokeWidth={BARRIER_WIDTH + 1} />
          <path d={barrier} stroke="#020617" strokeWidth={BARRIER_WIDTH} />
        </g>
      )}
      {/* Neighbours one square apart, or across a crossing arrow. */}
      <g pointerEvents="none">
        {connectors.map((c, i) => (
          <line key={i} opacity={quiet(c) ? 0.3 : undefined} x1={c.x1} y1={c.y1} x2={c.x2} y2={c.y2} stroke={riverPairs.has(`${c.a}|${c.b}`) ? RIVER_COLOUR : c.arrow ? '#e5e7eb' : '#fde68a'} strokeOpacity={0.8} strokeWidth={0.9} strokeDasharray="1.6 1.4" strokeLinecap="round" />
        ))}
      </g>
      {fronts && fronts.length > 0 && (
        <g pointerEvents="none" fill="none" strokeLinecap="round" strokeLinejoin="round">
          {fronts.map((f) => {
            const line = frontLine(g, f)
            return line ? (
              <g key={`${f.a}|${f.b}`} data-front={`${f.a}|${f.b}`} data-into={f.into?.area}>
                <path d={line.d} stroke={FRONT_BED} strokeWidth={3.4} />
                <path d={line.d} stroke={f.colour} strokeWidth={2} />
                {f.into && <path d={headPath(line.at, line.to, 5)} fill={stripesOf(f.into.colour)?.under ?? f.into.colour} stroke={FRONT_BED} strokeWidth={0.7} />}
              </g>
            ) : null
          })}
        </g>
      )}
      {rings?.length ? (
        <g pointerEvents="none">
          {rings.filter((id) => id !== selected && !highlight?.includes(id)).map((id) => <path key={id} d={outline.get(id)} fill="none" stroke="#f9a8d4" strokeOpacity={0.75} strokeWidth={0.9} strokeDasharray="2 1.2" strokeLinejoin="round" />)}
        </g>
      ) : null}
      {/* Planned moves: under the names and units (Lior, 24 Dec 2026), so a line comes out from under the counters it moves. */}
      {moves.length > 0 && (
        <g>
          <defs>
            <MoveHead id="grid-move-head" colour={MOVE_COLOUR.plain} />
            <MoveHead id="grid-move-head-danger" colour={MOVE_COLOUR.danger} />
          </defs>
          {moves.map(({ ar, i, ids, pts, bare }) => (
            <g key={i} data-move={i} onClick={() => (onArrowClick ? onArrowClick(i) : onSelect?.(ids[ids.length - 1]))} style={{ cursor: 'pointer' }}>
              <title>{`${ar.count} unit${ar.count === 1 ? '' : 's'}: ${ids.map((id) => byId.get(id)?.name ?? id).join(' → ')}${ar.danger ? ' — ends in a conflict' : ''} — ${ar.sent ? 'already sent' : 'tap to change'}`}</title>
              <MoveLine pts={pts} count={ar.count} danger={ar.danger} head="grid-move-head" width={1.1} dot={bare} />
            </g>
          ))}
        </g>
      )}
      {/* The realms' or the faiths' names, under the markers and units. */}
      <g pointerEvents="none">
        {labels.map((l) => (
          <RealmName key={`${l.empireId}:${l.areas[0]}`} label={l} colour={(political ? holderColour(l.areas[0]) : tint?.[l.areas[0]]) ?? '#94a3b8'} />
        ))}
      </g>
      {/* The counters the plan has moved, ringed in their line's colour; under the counters, so their numbers stay whole. */}
      <g pointerEvents="none">
        {moves.flatMap(({ ar, i, rings: boxes }) => boxes.map((b, k) => <MoveRing key={`${i}-${k}`} {...b} danger={ar.danger} width={0.7} />))}
      </g>
      {[...seaIds, ...landIds, ...g.islands.keys()].map((id) => {
        const a = byId.get(id)
        if (!a) return null
        return <g key={`pc-${id}`} opacity={faded(id) ? 0.35 : 1}>{contents && game ? <ContentsList grid={g} game={game} area={a} room={g.rooms.get(id)} tile={!g.old} me={me} layers={layers} /> : pieces(a)}</g>
      })}
      {moves.map(({ ar, i, pts }) => ar.done && <MoveTip key={`tip-${i}`} pts={pts} danger={ar.danger} head="grid-move-head" width={1.1} />)}
      {!contents && fans}
      {badges && (
        <g pointerEvents="none">
          {Object.entries(badges).map(([id, b]) => {
            const p = centre(id)
            if (!p) return null
            const fill = b.tone === 'off' ? '#374151' : b.tone === 'danger' ? '#b91c1c' : b.tone === 'info' ? '#0c4a6e' : '#9d174d'
            const { w: rw, h: rh } = g.rooms.get(id)!
            // "n left" (and "+n planned", and 0 for none now or full) is just the number, in a dot on the square's top right corner, so the pieces and the fort line stay in sight (Lior, 15 Dec 2026).
            const left = /^(\d+|∞) left$/.exec(b.text) ?? /^(\+\d+) planned(?: · .*)?$/.exec(b.text) ?? (b.text === 'none now' || b.text === 'full' ? [b.text, '0'] : null)
            if (left) {
              const r = 2.3
              return (
                <g key={id} transform={`translate(${p.x + (rw * S) / 2 - 1.2} ${p.y - (rh * S) / 2 + 1.2})`}>
                  <title>{b.text}</title>
                  <circle r={r} fill={fill} stroke="#fdf2f8" strokeOpacity={b.tone === 'off' ? 0.3 : 0.8} strokeWidth={0.4} />
                  <text y={1.05} textAnchor="middle" fontSize={3} fontWeight={800} fill={b.tone === 'off' ? '#9ca3af' : '#fff'}>
                    {left[1]}
                  </text>
                </g>
              )
            }
            // An event's number, in the same corner and bigger: it is read from a phone zoomed out.
            if (b.number) {
              const h = 6
              const w = Math.max(h, b.text.length * 2.5 + 2.6)
              const amber = b.tone === 'ok'
              return (
                <g key={id} transform={`translate(${p.x + (rw * S) / 2 - w / 2 + 0.8} ${p.y - (rh * S) / 2 + h / 2 - 0.8})`}>
                  <rect x={-w / 2} y={-h / 2} width={w} height={h} rx={h / 2} fill={amber ? '#fcd34d' : b.tone === 'off' ? '#57534e' : fill} stroke={amber ? '#0a0a0a' : '#fdf2f8'} strokeOpacity={b.tone === 'off' ? 0.3 : 0.8} strokeWidth={0.4} />
                  <text y={1.6} textAnchor="middle" fontSize={4.6} fontWeight={800} fill={amber ? '#0a0a0a' : b.tone === 'off' ? '#fde68a' : '#fff'}>
                    {b.text}
                  </text>
                </g>
              )
            }
            // Small, low on the square, so the pieces above it stay in sight (Lior, 15 Dec 2026).
            const w = Math.max(7, b.text.length * 2.1 + 3)
            const h = 4.2
            return (
              <g key={id} transform={`translate(${p.x} ${p.y + (rh * S) / 2 - h / 2 - 0.4})`}>
                <rect x={-w / 2} y={-h / 2} width={w} height={h} rx={h / 2} fill={fill} stroke="#fdf2f8" strokeOpacity={b.tone === 'off' ? 0.3 : 0.8} strokeWidth={0.5} />
                {b.fertile && <FertileSign cx={-w / 2 + 2.6} cy={0} size={3.6} />}
                <text x={b.fertile ? 1.8 : 0} y={h * 0.3} textAnchor="middle" fontSize={3} fontWeight={800} fill={b.tone === 'off' ? '#9ca3af' : '#fff'}>
                  {b.text}
                </text>
              </g>
            )
          })}
        </g>
      )}
    </g>
  )
}

/** The height of the row of markers outside Contents, and how far above a nameless tile's edge the pieces stand, in drawing units. */
const SITE_H = 3.6
/** A figure's height (../mapFigure.tsx), in the units' place. */
const FIGURE_H = 7.2
const FOOT = 1.8
/** The realms' capitals are wider than the letters LETTER allows for. */
const CAPITALS = 0.8
/** The realms' names may grow larger than on the printed map: the tiles have the room. */
const REALM_NAME_GROW = 1.5
/** The smallest a realm's name gets: a long one on a single tile, read by zooming in. */
const SMALLEST_REALM_NAME = 2.2

/** Each layout's shapes in drawing units, one object per layout: the names' placing is cached by it, and shared by the three copies of the world. */
const SHAPES = new WeakMap<GridLayout, Record<AreaId, string>>()
function gridShapes(g: GridLayout): Record<AreaId, string> {
  let s = SHAPES.get(g)
  if (!s) SHAPES.set(g, (s = Object.fromEntries([...g.shapes].map(([id, d]) => [id, scalePath(d, S)]))))
  return s
}

/** Land in Contents mode: dark, so the lists read; the terrain stays as a corner flag. */
const CONTENTS_LAND = '#111827'
/** A tile's face there: a little lighter, so it stands off the gap round it. */
const CONTENTS_TILE = '#1a2435'
/** The gap between two tiles: its colour, and how far each tile's outline lies inside its edge, in drawing units. */
const GAP = '#0b1220'
const TILE_GAP = 0.6
/** The terrain band in Contents: how far inside the tile's edge (clear of an empire's outline) and how high. */
const BAND_TOP = 1.6
const BAND_HEIGHT = 2.1
/** The largest a sea's name gets on the tiles: the seas have the room. */
const SEA_NAME = 5.8
/** A border between rivals: along the edge the two tiles share, else (a crossing, an island) from one to the other. The arrowhead sits in the middle of the longest stretch. */
function frontLine(g: GridLayout, { a, b, into }: MapFront): FrontLine | null {
  const island = g.islands.has(a) || g.islands.has(b)
  const segs = island ? [] : sharedEdges(g, a, b)
  if (segs.length) {
    const [x1, y1, x2, y2] = segs.reduce((p, q) => (Math.hypot(q[2] - q[0], q[3] - q[1]) > Math.hypot(p[2] - p[0], p[3] - p[1]) ? q : p))
    const len = Math.hypot(x2 - x1, y2 - y1)
    const at: [number, number] = [(x1 + x2) / 2, (y1 + y2) / 2]
    const n: [number, number] = [-(y2 - y1) / len, (x2 - x1) / len]
    // The edge is on a's side of the wrap, so a's own shape tells the sides apart.
    const towardsA = within(segments(g.shapes.get(a)!), at[0] + n[0] * 0.05, at[1] + n[1] * 0.05)
    const turn = towardsA === (into?.area === a) ? 1 : -1
    return { d: segPath(segs), at: [at[0] * S, at[1] * S], to: [n[0] * turn, n[1] * turn] }
  }
  const l = nearestLine(g, a, b)
  if (!l) return null
  const [x1, y1, x2, y2] = lengthened(l, middleOf(g, a), middleOf(g, b), g.w, 0.12)
  const len = (Math.hypot(x2 - x1, y2 - y1) || 1) * (into?.area === a ? -1 : 1)
  return { d: segPath([[x1, y1, x2, y2]]), at: [((x1 + x2) / 2) * S, ((y1 + y2) / 2) * S], to: [(x2 - x1) / len, (y2 - y1) / len] }
}

/** Half the gap the outlines keep from an area's edge where no river runs. */
const RIVER_HALF = 0.6
/** A river's line, how far its waves swing to either side, and about how long each is. */
const RIVER_WIDTH = 1.2
const RIVER_SWING = 0.45
const RIVER_WAVE = 3
/** The width a river takes up, waves and dark edges included: the outlines along it start beyond this. */
const RIVER_BED = RIVER_WIDTH + 1 + RIVER_SWING * 2

/** A river along these edges (grid units), as a gentle wave in drawing units; each edge starts and ends on its own ends, so they join up. */
function wavyPath(segs: Seg[]): string {
  return segs
    .map((seg) => {
      const [x1, y1, x2, y2] = seg.map((v) => v * S)
      const len = Math.hypot(x2 - x1, y2 - y1)
      if (!len) return ''
      const n = Math.max(2, 2 * Math.round(len / RIVER_WAVE / 2))
      const at = (t: number, off: number) => `${+(x1 + (x2 - x1) * t - ((y2 - y1) / len) * off).toFixed(2)} ${+(y1 + (y2 - y1) * t + ((x2 - x1) / len) * off).toFixed(2)}`
      // A quadratic curve swings half as far as its control point.
      return `M${at(0, 0)}` + Array.from({ length: n }, (_, i) => `Q${at((i + 0.5) / n, (i % 2 ? -2 : 2) * RIVER_SWING)} ${at((i + 1) / n, 0)}`).join('')
    })
    .join('')
}

/** An area's river banks as a path, but for rivers shared with areas the outline leaves out (`inside`: the same realm). */
function bankPath(banks: { other: string; segs: Seg[] }[] | undefined, inside: (other: string) => boolean): string {
  return segPath((banks ?? []).filter((b) => !inside(b.other)).flatMap((b) => b.segs))
}
/** The line along an arm to a neighbour, and its dark edge. */
const LINK_COLOUR = '#f1f5f9'
const LINK_EDGE = '#0b1220'
/** A land crossing's strip: its width in drawing units, and its colour (sand, any terrain's neighbour). */
const CROSSING_WIDTH = 4
const CROSSING_FILL = '#d6c49a'

/** The terrain on the old grid: the top left corner of the area's square. */
function TerrainFlag({ room, fill }: { room: Room; fill: string }) {
  const d = room.w < 1 ? 4.5 : 6.5
  const by = room.w < 1 ? 0 : 0.6
  return <path d={`M${room.x * S + by} ${room.y * S + by} h${d} l-${d} ${d} z`} fill={fill} stroke="#f9fafb" strokeOpacity={0.7} strokeWidth={0.3} strokeLinejoin="round" pointerEvents="none" />
}

interface Chip {
  text: string
  /** The unit type drawn as an icon (../unitIcons.tsx) in place of the text. */
  icon?: string
  fill: string
  ink: string
  /** How many of this unit type, drawn as a badge on the icon itself (UnitIcon). */
  count?: number
  /** How many more counters lie under this one, another's top counter: drawn as a pile with a "+3" badge (UnitIcon). */
  more?: number
  /** Plain text after the chip (cargo; how many, where there is no icon to carry it). */
  after?: string
  title: string
}

/**
 * One empire's stack as chips: own stacks by type with counts (and what its
 * ships carry), another's top counter and how many more (all the rules let
 * you see), then its leaders.
 */
export function stackChips(game: GameData, area: AreaId, sk: StackInfo): Chip[] {
  const fg = ink(sk.colour)
  const chip = (type: string, count?: number, more?: number): Chip => {
    const t = UNIT_TYPE[type]
    const icon = UNIT_ICONS[type] ? type : undefined
    const name = type === HIDDEN_UNIT || !t ? 'hidden unit' : t.name
    // An icon carries its count as a badge; a text chip (no icon) still says it after itself.
    return { text: type === HIDDEN_UNIT || !t ? '?' : t.name.slice(0, 3), icon, fill: sk.colour, ink: fg, count: icon ? count : undefined, more: icon ? more : undefined, after: icon ? undefined : more ? `+${more}` : count ? String(count) : undefined, title: count ? `${count} × ${name}` : more ? `${name}, ${more} more under it` : name }
  }
  const out: Chip[] = []
  if (sk.units.length) {
    if (sk.mine) {
      for (const g of stackContents(sk.units)) out.push(chip(g.type, g.count > 1 ? g.count : undefined))
      const aboard = Object.values(game.units).filter((u) => u.area === area && u.aboard && u.empireId === sk.empireId).length
      if (aboard) out.push({ text: 'Crg', fill: '#e5e7eb', ink: '#111827', after: String(aboard), title: `${aboard} unit(s) aboard` })
    } else out.push(chip(sk.units[0].type, undefined, sk.units.length > 1 ? sk.units.length - 1 : undefined))
  }
  // A leader shows its types' letters, like its counter (Ta·St), so the list says what each one is (Lior, 17 Dec 2026).
  for (const l of sk.leaders) out.push({ text: l.types.length ? l.types.map(leaderAbbr).join('·') : '—', fill: l.named ? LEADER_FILL.named : LEADER_FILL.unnamed, ink: l.named ? '#fff' : '#111827', title: `${l.named ? l.name : 'Leader'}: ${leaderTypesText(l.types)}` })
  return out
}

/** Where a Contents list's chips start, in from the left edge: clear of the empire and build outlines and the stack's dot. */
const LIST_X = 4.2

/** Ships of one empire lying off one coast of an area: which, and the stretch of the area's edge along that sea (drawing units; `out` points to the sea). */
interface Docked {
  sea: AreaId
  empireId: string
  colour: string
  ships: Unit[]
  edge: { x: number; y: number; along: 'x' | 'y'; out: 1 | -1 }
}

/** The middle of the longest straight stretch of an area's edge along a sea, in drawing units. */
function coastEdge(g: GridLayout, area: AreaId, sea: AreaId): Docked['edge'] | null {
  const room = g.rooms.get(area)
  if (!room) return null
  const straight = sharedEdges(g, area, sea).filter(([x1, y1, x2, y2]) => Math.abs(x1 - x2) < 1e-6 || Math.abs(y1 - y2) < 1e-6)
  const long = ([x1, y1, x2, y2]: Seg) => Math.abs(x1 - x2) + Math.abs(y1 - y2)
  const best = straight.sort((a, b) => long(b) - long(a))[0]
  if (!best) return null
  const [x1, y1, x2, y2] = best
  const along = Math.abs(y1 - y2) < 1e-6 ? 'x' : 'y'
  const x = (x1 + x2) / 2
  const y = (y1 + y2) / 2
  const toSea = along === 'x' ? y - (room.y + room.h / 2) : x - (room.x + room.w / 2)
  return { x: x * S, y: y * S, along, out: toSea < 0 ? -1 : 1 }
}

/**
 * The ships in an area between a canal's two seas that came from one of them
 * and leave only on that side (engine/coasts.ts): drawn off that coast, so
 * the map says which it is (Lior, 25 Dec 2026). Only the viewer's own: it would
 * tell the others what they can't see, so theirs stand in the area like any unit.
 */
function dockedShips(g: GridLayout, area: AreaId, stacks: StackInfo[]): Docked[] {
  const out: Docked[] = []
  for (const sk of stacks) {
    if (!sk.mine) continue
    for (const u of sk.units) {
      const sea = coastOf(u, area)
      if (!sea) continue
      const hit = out.find((d) => d.sea === sea && d.colour === sk.colour)
      if (hit) {
        hit.ships.push(u)
        continue
      }
      const edge = coastEdge(g, area, sea)
      if (edge) out.push({ sea, empireId: sk.empireId, colour: sk.colour, ships: [u], edge })
    }
  }
  return out
}

/** Height of a ship's chip off a coast, and how much of it lies over the sea. */
const DOCK = 6
const OVER_SEA = 0.7

/** The ships off an area's coasts, in a row along each: each chip's top left corner. */
function dockSpots(docked: Docked[]) {
  return [...new Set(docked.map((d) => d.sea))].map((sea) => {
    const ds = docked.filter((d) => d.sea === sea)
    const { edge } = ds[0]
    const chips = ds.flatMap((d) => stackContents(d.ships).map((c) => ({ ...c, colour: d.colour, empireId: d.empireId })))
    const step = edge.along === 'x' ? DOCK * 1.35 : DOCK * 1.15
    const inward = edge.out < 0 ? DOCK * OVER_SEA : DOCK * (1 - OVER_SEA)
    return {
      sea,
      chips: chips.map((c, i) => {
        const off = (i - chips.length / 2) * step
        return { ...c, x: edge.along === 'x' ? edge.x + off : edge.x - inward, y: edge.along === 'x' ? edge.y - inward : edge.y + off }
      }),
    }
  })
}

function CoastShips({ docked, seaName }: { docked: Docked[]; seaName: (sea: AreaId) => string }) {
  return (
    <>
      {dockSpots(docked).map(({ sea, chips }) => (
        <g key={sea} data-coast={sea}>
          {chips.map((c) => (
            <g key={`${c.colour}${c.type}`}>
              <title>{`${c.count > 1 ? `${c.count} × ` : ''}${UNIT_TYPE[c.type]?.name ?? c.type}, on the ${seaName(sea)} coast`}</title>
              <UnitIcon type={c.type} x={c.x} y={c.y} size={DOCK} fill={c.colour} ink={ink(c.colour)} count={c.count > 1 ? c.count : undefined} />
            </g>
          ))}
        </g>
      ))}
    </>
  )
}

/** Where everything in an area's Contents list goes: ContentsList draws it, and the planned moves' lines start and end on its chips. */
function contentsLayout(grid: GridLayout, game: GameData, area: MapArea, room: Room, tile: boolean, me: string | null | undefined, layers: typeof DEFAULT_LAYERS) {
  const x0 = room.x * S
  const y0 = room.y * S
  const w = room.w * S
  const stacks = layers.units ? stacksIn(game, area.id, me) : []
  const hasSite = hasSiteRow(game, area, layers)
  const font = 3
  // The name as big as it reads well: a sea has the room for a little more.
  const land = area.kind === 'land'
  const name = nameLines(area.name, w - (tile ? 1.4 : 2.4), land ? (tile ? 4 : 3.7) : tile ? SEA_NAME : 4.4)
  const nameY = y0 + (tile && land ? BAND_TOP + BAND_HEIGHT + 0.3 : 2)
  // The site row sits right under the name, clear of the square's edges, where
  // the empire and build outlines run and hid it (Lior, 15 Dec 2026); it draws
  // the map's own city, fort, temple and artefact icons (SiteRow, 17 Dec).
  // Name and site row at `scale` of their full size, and where the units start under them.
  const headAt = (scale: number) => {
    const size = name.size * scale
    const siteH = 3.8 * scale
    const nameEnd = nameY + size * (1 + (name.lines.length - 1) * NAME_LINE)
    return { size, siteH, siteY: nameEnd + 0.2 + siteH / 2, top: nameEnd + 0.4 + (hasSite ? siteH + 0.4 : 0) }
  }
  const bottom = y0 + room.h * S - 1.6
  // Ships held to one coast lie off it instead (CoastShips).
  const docked = land ? dockedShips(grid, area.id, stacks) : []
  const atSea = new Set(docked.flatMap((d) => d.ships.map((u) => u.id)))
  const ashore = stacks.map((sk) => ({ ...sk, units: sk.units.filter((u) => !atSea.has(u.id)) }))
  const rows = ashore.map((sk) => ({ empireId: sk.empireId, dot: sk.colour, chips: stackChips(game, area.id, sk) })).filter((r) => r.chips.length)
  // A count badge reaches about a third of the chip past its right edge, a pile's "+3" more than half (UnitIcon).
  const chipW = (c: Chip, h: number) => (c.icon ? h * (c.more ? (c.more > 9 ? 1.7 : 1.6) : c.count ? 1.3 : 1) : c.text.length * font * 0.62 + 1.2)
  /** The chips in rows of height `h` under a name and site row at `scale`, wrapping inside the square; `cut` when some don't fit. */
  const layOut = (h: number, scale = 1) => {
    const head = headAt(scale)
    const placed: { x: number; y: number; c?: Chip; dot?: string; empireId: string }[] = []
    let y = head.top
    for (const row of rows) {
      // A pile rises above its chip: clear of the name, where there is room (a full square needs all of it for its chips).
      if (h > 5 && row.chips.some((c) => c.more)) y += h * 0.2
      if (y + h > bottom) return { h, head, placed, cut: true }
      let x = x0 + LIST_X
      placed.push({ x: x0 + 2.7, y, dot: row.dot, empireId: row.empireId })
      for (const c of row.chips) {
        const cw = chipW(c, h) + (c.after ? c.after.length * font * 0.6 + 0.5 : 0)
        if (x + cw > x0 + w - 1.4 && x > x0 + LIST_X) {
          y += h + 0.4
          x = x0 + LIST_X
          if (y + h > bottom) return { h, head, placed, cut: true }
        }
        placed.push({ x, y, c, empireId: row.empireId })
        x += cw + 0.7
      }
      y += h + 0.4
    }
    return { h, head, placed, cut: false }
  }
  // As large as fits. When the smallest chips still don't, the name and site
  // row give way: a two-line name over a site row filled a small island's tile
  // and left its units out (Shikoku & Kyushu; Lior, 25 Dec 2026). Only what is
  // too much even then ends in "…".
  let fit = layOut(7.4)
  for (const h of [6.4, 5.6, 4.8, 4.1, 3.4]) if (fit.cut) fit = layOut(h)
  for (const scale of [0.85, 0.7]) for (const h of [4.8, 4.1, 3.4]) if (fit.cut) fit = layOut(h, scale)
  return { name, nameY, bottom, hasSite, docked, chipW, font, fit }
}

/**
 * An area in Contents mode: its name, then one row per stack (a dot in the
 * empire's colour, then chips in the counter colour: the unit type's icon
 * with its count as a badge on it, each leader as its types' letters (Ta·St); a row that runs out of room wraps, and a full
 * square gets smaller chips, then a smaller name, before anything is left out). What
 * stands there (city ring, ★ a capital, round fort, temple disc, artefacts, disorder:
 * SiteRow, the map's own icons) on a row under the name, away from the outlines along the edges. On a
 * tile the terrain band runs along the top and the holder's colour round it; on
 * the old grid a thin bar along the top in the holder's colour says whose it is.
 */
function ContentsList({ grid, game, area, room, tile, me, layers }: { grid: GridLayout; game: GameData; area: MapArea; room: Room | undefined; tile: boolean; me: string | null | undefined; layers: typeof DEFAULT_LAYERS }) {
  if (!room) return null
  const x0 = room.x * S
  const y0 = room.y * S
  const w = room.w * S
  const land = area.kind === 'land'
  const st = game.areas[area.id]
  const holder = st?.heldBy && st.heldBy !== 'kingdom' ? game.empires[st.heldBy] : null
  const holderColour = holder ? unitColour(holder.counterSet) : st?.heldBy === 'kingdom' ? '#9ca3af' : null
  const { name, nameY, bottom, hasSite, docked, chipW, font, fit } = contentsLayout(grid, game, area, room, tile, me, layers)
  const { h: chipH, head, placed, cut } = fit
  return (
    <g pointerEvents="none" data-contents={area.id}>
      {holderColour && !(tile && land) && <rect x={x0 + 0.6} y={y0 + 0.6} width={w - 1.2} height={0.9} fill={holderColour} />}
      <NameText lines={name.lines} size={head.size} x={x0 + w / 2} y={nameY} fontWeight={700} fill={area.kind === 'land' ? '#f3f4f6' : '#e0f2fe'} fontStyle={area.kind === 'land' ? undefined : 'italic'} stroke="#0b1220" strokeWidth={area.kind === 'land' ? 0 : 0.4} paintOrder="stroke" />
      {placed.map(({ x, y: cy, c, dot }, i) => {
        if (dot) return <circle key={i} cx={x} cy={cy + chipH / 2} r={0.8} fill={dot} stroke="#0b0f17" strokeWidth={0.2} />
        if (!c) return null
        const tw = chipW(c, chipH)
        const base = cy + chipH / 2 + font * 0.35
        return (
          <g key={i}>
            <title>{c.title}</title>
            {c.icon ? (
              <UnitIcon type={c.icon} x={x} y={cy} size={chipH} fill={c.fill} ink={c.ink} count={c.count} more={c.more} />
            ) : (
              <>
                <rect x={x} y={cy} width={tw} height={chipH} rx={0.6} fill={c.fill} stroke="#0b0f17" strokeWidth={0.2} />
                <text x={x + tw / 2} y={base} textAnchor="middle" fontSize={font} fontWeight={800} fill={c.ink}>
                  {c.text}
                </text>
              </>
            )}
            {c.after && (
              <text x={x + tw + 0.4} y={base} fontSize={font} fontWeight={700} fill="#f9fafb">
                {c.after}
              </text>
            )}
          </g>
        )
      })}
      {cut && (
        <text x={x0 + w - 1} y={bottom + 0.2} textAnchor="end" fontSize={font} fontWeight={800} fill="#f9fafb">
          …
        </text>
      )}
      {docked.length > 0 && <CoastShips docked={docked} seaName={(id) => game.map.areas.find((a) => a.id === id)?.name ?? id} />}
      {st && hasSite && <SiteRow g={game} area={area} cx={x0 + w / 2} cy={head.siteY} h={head.siteH} max={w - 3} layers={layers} />}
    </g>
  )
}
