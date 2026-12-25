// Where a planned move's line runs: from one counter to another, through the
// areas on its path. Between two areas it crosses their shared edge (or the
// connector joining them) where that makes the way shortest, so it runs
// straight where it can; where an area's shape bends out of the way of that (a
// sea round a cape or its islands), it bends round with it.

import type { AreaId } from '../../types.ts'
import { dx, nearestLine, segments, sharedEdges, type GridLayout, type Seg } from './gridLayout.ts'

export interface Point {
  x: number
  y: number
}

/** A counter as drawn: its top left corner and size. */
export interface Box extends Point {
  w: number
  h: number
}

export const middle = (b: Box): Point => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 })

const far = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)

/** The two points of `a` and `b` nearest each other, the short way round a world `width` wide. */
export function closest(a: Point[], b: Point[], width: number): [Point, Point] {
  let best: [Point, Point] = [a[0], b[0]]
  let least = Infinity
  for (const p of a)
    for (const q of b) {
      const d = Math.hypot(dx(p.x, q.x, width), p.y - q.y)
      if (d < least) [best, least] = [[p, q], d]
    }
  return best
}

/** Where the line to `to` from `from` meets a box centred on `to`, `gap` short of it; never more than most of the way back. */
export function boxEdge(to: Point, from: Point, box: { w: number; h: number }, gap: number): Point {
  const len = far(to, from)
  if (!len) return to
  const [ux, uy] = [(from.x - to.x) / len, (from.y - to.y) / len]
  const out = Math.min(box.w / 2 / Math.abs(ux || 1e-9), box.h / 2 / Math.abs(uy || 1e-9))
  const by = Math.min(out + gap, len * 0.8)
  return { x: to.x + ux * by, y: to.y + uy * by }
}

/** Points along where two areas meet, clear of its ends, on `a`'s side of the wrap: the places a line may cross. Two in a row when a connector joins them. */
function gates(g: GridLayout, a: AreaId, b: AreaId): Point[][] {
  const shared = sharedEdges(g, a, b)
  const long = ([x1, y1, x2, y2]: Seg) => Math.hypot(x2 - x1, y2 - y1)
  const most = Math.max(0, ...shared.map(long))
  if (most > 0) {
    // The short bevels at corners only when there is nothing longer.
    const steps = [0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8]
    return [shared.filter((e) => long(e) >= Math.min(most, 0.3)).flatMap(([x1, y1, x2, y2]) => steps.map((t) => ({ x: x1 + (x2 - x1) * t, y: y1 + (y2 - y1) * t })))]
  }
  const l = nearestLine(g, a, b)
  if (!l) return []
  return long(l) < 0.05 ? [[{ x: l[0], y: l[1] }]] : [[{ x: l[0], y: l[1] }], [{ x: l[2], y: l[3] }]]
}

/** Whether a point lies in an area's shape. */
function within(shape: Seg[], p: Point): boolean {
  let inside = false
  for (const [x1, y1, x2, y2] of shape) if (y1 > p.y !== y2 > p.y && p.x < x1 + ((p.y - y1) / (y2 - y1)) * (x2 - x1)) inside = !inside
  return inside
}

/** How far apart the points are that a bent way may turn at, in squares. */
const STEP = 0.25

interface Ground {
  has: (p: Point) => boolean
  /** The points to turn at, by column and row. */
  points: Map<string, Point>
}

const grounds = new WeakMap<GridLayout, Map<AreaId, Ground>>()

/** An area's own ground, less the islands on it, worked out once: the layout never changes. */
function groundOf(g: GridLayout, id: AreaId): Ground {
  let all = grounds.get(g)
  if (!all) grounds.set(g, (all = new Map()))
  const known = all.get(id)
  if (known) return known
  const shape = segments(g.shapes.get(id) ?? '')
  const [xs, ys] = [shape.flatMap((e) => [e[0], e[2]]), shape.flatMap((e) => [e[1], e[3]])]
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
  const holes = g.islands.has(id) ? [] : [...g.islands.keys()].map((i) => segments(g.shapes.get(i) ?? '')).filter((h) => h.some((e) => e[0] > x0 && e[0] < x1 && e[1] > y0 && e[1] < y1))
  const has = (p: Point) => within(shape, p) && !holes.some((h) => within(h, p))
  const points = new Map<string, Point>()
  for (let i = 0; x0 + (i + 0.5) * STEP < x1; i++)
    for (let j = 0; y0 + (j + 0.5) * STEP < y1; j++) {
      const p = { x: x0 + (i + 0.5) * STEP, y: y0 + (j + 0.5) * STEP }
      if (has(p)) points.set(`${i}|${j}`, p)
    }
  const ground = { has, points }
  all.set(id, ground)
  return ground
}

/** Whether the straight line between two points keeps to the ground, but for its ends (they lie on its edge, or on a coast). */
function clear(ground: Ground, p: Point, q: Point): boolean {
  const len = far(p, q)
  for (let d = 0.12; d < len - 0.12; d += 0.08) if (!ground.has({ x: p.x + ((q.x - p.x) * d) / len, y: p.y + ((q.y - p.y) * d) / len })) return false
  return true
}

/** The bends of the way from `p` to `q` within an area: none when it runs straight, or when there is no way. */
function bends(ground: Ground, p: Point, q: Point): Point[] {
  if (clear(ground, p, q)) return []
  const nearest = (to: Point) => [...ground.points].reduce<[string, number]>((best, [k, at]) => (far(at, to) < best[1] ? [k, far(at, to)] : best), ['', Infinity])[0]
  const [first, goal] = [nearest(p), nearest(q)]
  if (!first) return []
  const cost = new Map([[first, 0]])
  const before = new Map<string, string>()
  const open = new Set([first])
  while (open.size && !before.has(goal)) {
    const k = [...open].reduce((a, b) => (cost.get(b)! + far(ground.points.get(b)!, q) < cost.get(a)! + far(ground.points.get(a)!, q) ? b : a))
    open.delete(k)
    const [i, j] = k.split('|').map(Number)
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const n = `${i + di}|${j + dj}`
      const c = cost.get(k)! + Math.hypot(di, dj) * STEP
      if (!ground.points.has(n) || c >= (cost.get(n) ?? Infinity)) continue
      cost.set(n, c)
      before.set(n, k)
      open.add(n)
    }
  }
  if (first !== goal && !before.has(goal)) return []
  const way = [goal]
  while (way[0] !== first) way.unshift(before.get(way[0])!)
  const pts = [p, ...way.map((k) => ground.points.get(k)!), q]
  // Pulled tight: from each bend, straight on to the furthest point in sight.
  const out: Point[] = []
  let at = 0
  while (at < pts.length - 1) {
    let next = pts.length - 1
    while (next > at + 1 && !clear(ground, pts[at], pts[next])) next--
    if (next < pts.length - 1) out.push(pts[next])
    at = next
  }
  return out
}

/** The line of a move through `stops` from `start` (in the first) to `end` (in the last), in grid units, running on past the wrap where the move does. */
export function moveRoute(g: GridLayout, stops: AreaId[], start: Point, end: Point): Point[] {
  const mid = (id: AreaId): Point => {
    const r = g.rooms.get(id)!
    return { x: r.x + r.w / 2, y: r.y + r.h / 2 }
  }
  // How far each area is moved round the world to follow on from the one before.
  const shift = [0]
  for (let j = 1; j < stops.length; j++) {
    const [a, b] = [mid(stops[j - 1]), mid(stops[j])]
    shift.push(shift[j - 1] + dx(a.x, b.x, g.w) - (b.x - a.x))
  }
  const last = stops.length - 1
  // The crossings in order, each with the area the line then runs into.
  const cross = stops.slice(1).flatMap((id, j) => gates(g, stops[j], id).map((ps, n, all) => ({ into: n === all.length - 1 ? j + 1 : -1, ps: ps.map((p) => ({ x: p.x + shift[j], y: p.y })) })))
  const from = start
  const to = { x: end.x + shift[last], y: end.y }
  const at = cross.map((c) => c.ps[Math.floor(c.ps.length / 2)])
  // Pulled tight: each crossing moved to where it is nearest its two neighbours, until they settle.
  for (let round = 0; round < 6; round++)
    cross.forEach((c, j) => {
      const [p, q] = [at[j - 1] ?? from, at[j + 1] ?? to]
      at[j] = c.ps.reduce((best, x) => (far(p, x) + far(x, q) < far(p, best) + far(best, q) - 1e-9 ? x : best), at[j])
    })
  const out: Point[] = [from]
  const leg = (area: number, q: Point) => {
    const p = out[out.length - 1]
    if (area >= 0) {
      const off = shift[area]
      const inner = bends(groundOf(g, stops[area]), { x: p.x - off, y: p.y }, { x: q.x - off, y: q.y })
      out.push(...inner.map((x) => ({ x: x.x + off, y: x.y })))
    }
    out.push(q)
  }
  let area = 0
  cross.forEach((c, j) => {
    leg(area, at[j])
    area = c.into
  })
  leg(last, to)
  // Crossings in line with their neighbours are no bends.
  return out.filter((p, j) => !j || j === out.length - 1 || far(out[j - 1], p) + far(p, out[j + 1]) - far(out[j - 1], out[j + 1]) > 1e-4)
}
