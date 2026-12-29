// The grid map's geometry (data/maps/ceGrid.ts read once): each area's
// square and drawn shape, the room in it for its name and pieces, and how far
// apart two areas are on the grid, east-west wrap included.

import { CE_GRID_BARRIERS, CE_GRID_CELLS, CE_GRID_CONNECTORS, CE_GRID_H, CE_GRID_ISLANDS, CE_GRID_ROOMS, CE_GRID_SHAPES, CE_GRID_W } from '../../data/maps/ceGrid.ts'
import { CE_GRID_OLD_CELLS, CE_GRID_OLD_CONNECTORS, CE_GRID_OLD_ISLANDS, CE_GRID_OLD_SHAPES, CE_GRID_OLD_SQUARES } from '../../data/maps/ceGridOld.ts'

export type Cell = readonly [number, number]

/** A rectangle in grid units (1 = a square). */
export interface Room {
  x: number
  y: number
  w: number
  h: number
}

export interface GridLayout {
  /** Columns and rows; column w - 1 sits next to column 0. */
  w: number
  h: number
  /** The squares of each area that is part of the layout (land: one; seas: several). */
  cells: Map<string, Cell[]>
  /** Islands, each laid on one square of a sea. */
  islands: Map<string, Cell>
  /** The square an area lies at (a sea: its middle one), for its place in the map's order. */
  anchor: Map<string, Cell>
  /** The room inside an area's shape for its name and pieces (arrows end in its middle): a clear rectangle in it (a rectangular area's whole shape). */
  rooms: Map<string, Room>
  /** Each area's drawn shape: an SVG path in grid units (1 = a square). */
  shapes: Map<string, string>
  /** Borders whose areas share no edge on the grid, drawn as a dashed connector. */
  connectors: [string, string][]
  /** Areas that share an edge but don't border: a barrier line runs along it. */
  barriers: [string, string][]
  /** The earlier shapes (data/maps/ceGridOld.ts), drawn round the squares themselves: rooms and links go by the squares, and the tiles have no gap between them. */
  old: boolean
}

const parse = (s: string): Cell[] => s.trim().split(/\s+/).map((p) => p.split(',').map(Number) as unknown as Cell)

/** Whether a map has a grid to show. */
export function hasGrid(mapId: string): boolean {
  return gridFor(mapId) !== null
}

/** A grid by map id, in its present shapes or the earlier ones (`old`); only the CE world map ('ce-world') has one. */
export function gridFor(mapId: string, old = false): GridLayout | null {
  if (mapId !== 'ce-world') return null
  if (old) return (CE_OLD ??= oldGrid())
  return (CE ??= build(CE_GRID_W, CE_GRID_H, CE_GRID_CELLS, CE_GRID_ISLANDS, CE_GRID_SHAPES, CE_GRID_ROOMS, CE_GRID_CONNECTORS, CE_GRID_BARRIERS))
}
let CE: GridLayout | null = null
let CE_OLD: GridLayout | null = null

/** How far an island's square is inset from its cell in the old shapes, in grid units. */
const OLD_ISLAND_INSET = 1 / 6

/** The earlier shapes on the squares they were drawn round: every area's room is its own square (an island's a smaller one). */
function oldGrid(): GridLayout {
  const g = build(CE_GRID_W, CE_GRID_H, { ...CE_GRID_CELLS, ...CE_GRID_OLD_CELLS }, { ...CE_GRID_ISLANDS, ...CE_GRID_OLD_ISLANDS }, CE_GRID_OLD_SHAPES, {}, CE_GRID_OLD_CONNECTORS, '')
  const anchor = new Map([...g.anchor, ...Object.entries(CE_GRID_OLD_SQUARES)])
  const rooms = new Map([...anchor].map(([id, [x, y]]) => {
    const by = g.islands.has(id) ? OLD_ISLAND_INSET : 0
    return [id, { x: x + by, y: y + by, w: 1 - 2 * by, h: 1 - 2 * by }]
  }))
  return { ...g, anchor, rooms, old: true }
}

const parsePairs = (raw: string) => raw.split(' ').filter(Boolean).map((p) => p.split('|') as [string, string])

function build(w: number, h: number, raw: Record<string, string>, rawIslands: Record<string, string>, rawShapes: Record<string, string>, rawRooms: Record<string, string>, rawConnectors: string, rawBarriers: string): GridLayout {
  const cells = new Map(Object.entries(raw).map(([id, s]) => [id, parse(s)]))
  const islands = new Map(Object.entries(rawIslands).map(([id, s]) => [id, parse(s)[0]]))
  const anchor = new Map<string, Cell>()
  const covered = new Set([...islands.values()].map(String))
  for (const [id, cs] of cells) anchor.set(id, cs.length === 1 ? cs[0] : middleCell(cs, w, covered))
  for (const [id, c] of islands) anchor.set(id, c)
  const shapes = new Map(Object.entries(rawShapes))
  const rooms = new Map([...shapes].map(([id, d]) => [id, id in rawRooms ? roomOf(rawRooms[id]) : boundsOf(d)]))
  return { w, h, cells, islands, anchor, rooms, shapes, connectors: parsePairs(rawConnectors), barriers: parsePairs(rawBarriers), old: false }
}

/**
 * An area's shape drawn `by` inside itself (grid units), as an SVG path in
 * grid units: each tile's own outline, with a gap to the next tile's. The
 * rings run clockwise (holes the other way), so inside is always on the right
 * of an edge.
 */
export function insetShape(g: GridLayout, id: string, by: number): string {
  return insetRings(g, id, by).map(ringPath).join('')
}

/** The part of an area's inset shape in the top `h` of its room: where its terrain shows as a band, following the cut corners. */
export function topBand(g: GridLayout, id: string, by: number, h: number): string {
  const r = g.rooms.get(id)
  if (!r) return ''
  // Cut off what lies left, right, above and below, one side at a time.
  const sides: ((p: Point) => number)[] = [(p) => p[0] - r.x - by, (p) => r.x + r.w - by - p[0], (p) => p[1] - r.y - by, (p) => r.y + by + h - p[1]]
  return insetRings(g, id, by)
    .map((ring) => sides.reduce((pts, side) => pts.flatMap((p, i) => {
      const q = pts[(i + 1) % pts.length]
      const [a, b] = [side(p), side(q)]
      const across: Point[] = a >= 0 !== b >= 0 ? [[p[0] + ((q[0] - p[0]) * a) / (a - b), p[1] + ((q[1] - p[1]) * a) / (a - b)]] : []
      return a >= 0 ? [p, ...across] : across
    }), ring))
    .filter((ring) => ring.length > 2)
    .map(ringPath)
    .join('')
}

type Point = [number, number]

const ringPath = (pts: Point[]) => `M${pts.map(([x, y]) => `${+x.toFixed(3)},${+y.toFixed(3)}`).join(' ')}Z`

/** Each ring of a shape with every edge moved `by` inwards and the edges joined again where they now cross. */
function insetRings(g: GridLayout, id: string, by: number): Point[][] {
  return ringsOf(g.shapes.get(id) ?? '').map((ring) => {
    const n = ring.length
    // Each edge as a point on its moved line and its direction.
    const edges = ring.map(([x, y], i) => {
      const [qx, qy] = ring[(i + 1) % n]
      const len = Math.hypot(qx - x, qy - y) || 1
      const [ux, uy] = [(qx - x) / len, (qy - y) / len]
      return { x: x - uy * by, y: y + ux * by, ux, uy }
    })
    return edges.map((e, i): Point => {
      const p = edges[(i + n - 1) % n]
      const cross = p.ux * e.uy - p.uy * e.ux
      if (Math.abs(cross) < 1e-6) return [e.x, e.y]
      const t = ((e.x - p.x) * e.uy - (e.y - p.y) * e.ux) / cross
      return [p.x + p.ux * t, p.y + p.uy * t]
    })
  })
}

function roomOf(raw: string): Room {
  const [x, y, w, h] = raw.split(',').map(Number)
  return { x, y, w, h }
}

/** The box round a shape path; a rectangle's is the rectangle itself. */
function boundsOf(d: string): Room {
  const segs = segments(d)
  const xs = segs.map((p) => p[0])
  const ys = segs.map((p) => p[1])
  const [x, y] = [Math.min(...xs), Math.min(...ys)]
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y }
}

/**
 * The square of a sea nearest its middle (columns unwrapped round its first
 * square), and in it; one without an island on it, which would cover the
 * sea's name and units (Lior, 15 Dec 2026), unless they all have one.
 */
function middleCell(cs: Cell[], w: number, covered: Set<string>): Cell {
  const allCovered = cs.every((c) => covered.has(String(c)))
  const x0 = cs[0][0]
  const xs = cs.map(([x]) => x0 + dx(x0, x, w))
  const mx = xs.reduce((a, b) => a + b, 0) / cs.length
  const my = cs.reduce((a, [, y]) => a + y, 0) / cs.length
  let best = cs[0]
  let bestD = Infinity
  cs.forEach((c, i) => {
    if (!allCovered && covered.has(String(c))) return
    const d = (xs[i] - mx) ** 2 + (c[1] - my) ** 2
    if (d < bestD) {
      best = c
      bestD = d
    }
  })
  return best
}

/** From column a to column b the short way round: -w/2 … w/2. */
export function dx(a: number, b: number, w: number): number {
  let d = (b - a) % w
  if (d > w / 2) d -= w
  if (d < -w / 2) d += w
  return d
}

/** Every square an area covers (an island: its one square). */
export function cellsOf(g: GridLayout, id: string): Cell[] {
  return g.cells.get(id) ?? (g.islands.has(id) ? [g.islands.get(id)!] : [])
}

/**
 * How far apart two areas are, in squares (king's moves, round the wrap):
 * 0 = an island on its sea, 1 = touching by an edge or a corner, 2 = one
 * square between them.
 */
export function gridDistance(g: GridLayout, a: string, b: string): number {
  if (g.islands.get(a) && cellsOf(g, b).some((c) => same(c, g.islands.get(a)!))) return 0
  if (g.islands.get(b) && cellsOf(g, a).some((c) => same(c, g.islands.get(b)!))) return 0
  let best = Infinity
  for (const p of cellsOf(g, a)) for (const q of cellsOf(g, b)) best = Math.min(best, Math.max(Math.abs(dx(p[0], q[0], g.w)), Math.abs(p[1] - q[1])))
  return best
}

const same = (p: Cell, q: Cell) => p[0] === q[0] && p[1] === q[1]

/** A shape path ("Mx,y x,y …Z", grid units) in drawing units: after M the pairs are implicit line-tos. */
export function scalePath(d: string, scale: number): string {
  return d.replace(/(-?\d*\.?\d+),(-?\d*\.?\d+)/g, (_, x: string, y: string) => `${+(Number(x) * scale).toFixed(2)} ${+(Number(y) * scale).toFixed(2)}`)
}

export type Seg = [number, number, number, number]

/** The corners of each ring of a shape path ("Mx,y x,y …Z"). */
function ringsOf(d: string): Point[][] {
  return d
    .split('M')
    .filter(Boolean)
    .map((ring) => ring.replace('Z', '').trim().split(/\s+/).map((p) => p.split(',').map(Number) as Point))
}

/** The edges of a shape path, each ring closed. */
export function segments(d: string): Seg[] {
  return ringsOf(d).flatMap((pts) =>
    pts.map((p, i): Seg => {
      const q = pts[(i + 1) % pts.length]
      return [p[0], p[1], q[0], q[1]]
    }),
  )
}

/** The stretch of `a` that lies along `b` (null if they aren't collinear or don't overlap). */
function overlapSeg(a: Seg, b: Seg): Seg | null {
  const [ax, ay, bx, by] = a
  const vx = bx - ax
  const vy = by - ay
  const len = Math.hypot(vx, vy)
  if (len < 1e-9) return null
  const cross = (px: number, py: number) => Math.abs(vx * (py - ay) - vy * (px - ax)) / len
  if (cross(b[0], b[1]) > 1e-3 || cross(b[2], b[3]) > 1e-3) return null
  const t = (px: number, py: number) => ((px - ax) * vx + (py - ay) * vy) / len
  const [t1, t2] = [t(b[0], b[1]), t(b[2], b[3])].sort((x, y) => x - y)
  const s = Math.max(0, t1)
  const e = Math.min(len, t2)
  if (e - s < 0.05) return null
  return [ax + (vx * s) / len, ay + (vy * s) / len, ax + (vx * e) / len, ay + (vy * e) / len]
}

/** Where two areas' shapes meet, in grid units on `a`'s side of the wrap (e.g. to draw a river along it). */
export function sharedEdges(g: GridLayout, a: string, b: string): Seg[] {
  const da = g.shapes.get(a)
  const db = g.shapes.get(b)
  if (!da || !db) return []
  const sa = segments(da)
  const sb = segments(db)
  const out: Seg[] = []
  for (const shift of [0, g.w, -g.w])
    for (const p of sa)
      for (const q of sb) {
        const o = overlapSeg(p, [q[0] + shift, q[1], q[2] + shift, q[3]])
        if (o) out.push(o)
      }
  return out
}

/** The pairs of `ids` whose shapes share an edge, round the wrap too. */
export function touching(g: GridLayout, ids: string[]): [string, string][] {
  // Only shapes whose boxes meet are compared edge by edge, which is slow.
  const boxes = new Map(ids.map((id) => [id, boundsOf(g.shapes.get(id) ?? '')]))
  const meet = (a: Room, b: Room) => a.y <= b.y + b.h + 0.01 && b.y <= a.y + a.h + 0.01 && [0, g.w, -g.w].some((s) => a.x <= b.x + s + b.w + 0.01 && b.x + s <= a.x + a.w + 0.01)
  return ids.flatMap((a, i) => ids.slice(i + 1).filter((b) => meet(boxes.get(a)!, boxes.get(b)!) && sharedEdges(g, a, b).length > 0).map((b): [string, string] => [a, b]))
}

const sharedCache = new WeakMap<GridLayout, Map<string, Seg[]>>()

/** sharedEdges, worked out once per pair: the layout never changes. */
function sharedOnce(g: GridLayout, a: string, b: string): Seg[] {
  let pairs = sharedCache.get(g)
  if (!pairs) sharedCache.set(g, (pairs = new Map()))
  const key = `${a}|${b}`
  let segs = pairs.get(key)
  if (!segs) pairs.set(key, (segs = sharedEdges(g, a, b)))
  return segs
}

/**
 * The part of an area's outline that doesn't run along any area in `same`,
 * in grid units: with the empire's other areas there, its outer border.
 */
export function outerEdges(g: GridLayout, area: string, same: string[]): Seg[] {
  const d = g.shapes.get(area)
  if (!d) return []
  const inner = same.filter((b) => b !== area).flatMap((b) => sharedOnce(g, area, b))
  return segments(d).flatMap((p): Seg[] => {
    const [x1, y1, x2, y2] = p
    const len = Math.hypot(x2 - x1, y2 - y1)
    if (len < 1e-9) return []
    const along = (x: number, y: number) => ((x - x1) * (x2 - x1) + (y - y1) * (y2 - y1)) / len
    const gaps = inner
      .map((q) => overlapSeg(p, q))
      .filter((o) => o !== null)
      .map((o) => [along(o[0], o[1]), along(o[2], o[3])])
      .sort((a, b) => a[0] - b[0])
    const at = (t: number): [number, number] => [x1 + ((x2 - x1) * t) / len, y1 + ((y2 - y1) * t) / len]
    const out: Seg[] = []
    let from = 0
    for (const [s, e] of [...gaps, [len, len]]) {
      if (s - from > 0.01) out.push([...at(from), ...at(s)])
      from = Math.max(from, e)
    }
    return out
  })
}

/** From the edge of area `a`'s nearest square to the edge of `b`'s, towards each other's middles. */
function squareLine(g: GridLayout, a: string, b: string): Seg | null {
  let best: { p: Cell; q: Cell; d: number } | null = null
  for (const p of cellsOf(g, a))
    for (const q of cellsOf(g, b)) {
      const d = Math.max(Math.abs(dx(p[0], q[0], g.w)), Math.abs(p[1] - q[1]))
      if (!best || d < best.d) best = { p, q, d }
    }
  if (!best) return null
  const { p, q } = best
  const ux = dx(p[0], q[0], g.w)
  const uy = q[1] - p[1]
  const m = 2 * (Math.max(Math.abs(ux), Math.abs(uy)) || 1)
  const [px, py] = [p[0] + 0.5, p[1] + 0.5]
  return [px + ux / m, py + uy / m, px + ux - ux / m, py + uy - uy / m]
}

/** The shortest line from area `a`'s shape to `b`'s, the short way round the wrap: where a connector goes (in the old shapes, from square to square). */
export function nearestLine(g: GridLayout, a: string, b: string): Seg | null {
  if (g.old) return squareLine(g, a, b)
  const [da, db] = [g.shapes.get(a), g.shapes.get(b)]
  if (!da || !db) return null
  const [ra, rb] = [g.rooms.get(a)!, g.rooms.get(b)!]
  const middle = (r: Room) => [r.x + r.w / 2, r.y + r.h / 2]
  let best: Seg | null = null
  let bestD = Infinity
  const sb = segments(db)
  for (const p of segments(da))
    for (const q of sb)
      for (const shift of [0, g.w, -g.w]) {
        const [x1, y1, x2, y2] = nearestPoints(p, [q[0] + shift, q[1], q[2] + shift, q[3]])
        // Of equally short ones, the one nearest both areas' middles.
        const off = [middle(ra), middle(rb)].reduce((t, [mx, my]) => t + Math.abs(dx(mx, (x1 + x2) / 2, g.w)) + Math.abs(my - (y1 + y2) / 2), 0)
        const d = Math.hypot(x2 - x1, y2 - y1) + off * 1e-3
        if (d < bestD) {
          bestD = d
          best = [x1, y1, x2, y2]
        }
      }
  return best
}

/**
 * The nearest points of two edges that don't cross. One of them is always an
 * end; two that run side by side meet halfway along the stretch they share.
 */
function nearestPoints(a: Seg, b: Seg): Seg {
  const along = ([x1, y1, x2, y2]: Seg, x: number, y: number): Point => {
    const len2 = (x2 - x1) ** 2 + (y2 - y1) ** 2
    const t = len2 ? Math.max(0, Math.min(1, ((x - x1) * (x2 - x1) + (y - y1) * (y2 - y1)) / len2)) : 0
    return [x1 + (x2 - x1) * t, y1 + (y2 - y1) * t]
  }
  const lines: Seg[] = [
    [a[0], a[1], ...along(b, a[0], a[1])],
    [a[2], a[3], ...along(b, a[2], a[3])],
    [...along(a, b[0], b[1]), b[0], b[1]],
    [...along(a, b[2], b[3]), b[2], b[3]],
  ]
  const len = (l: Seg) => Math.hypot(l[2] - l[0], l[3] - l[1])
  const least = Math.min(...lines.map(len))
  const ties = lines.filter((l) => len(l) < least + 1e-6)
  const mean = (k: number) => ties.reduce((t, l) => t + l[k], 0) / ties.length
  return [mean(0), mean(1), mean(2), mean(3)]
}

/** Lattice points a square for the routes of borderLinks: an arm is two wide, so its middle is one of them. */
const FINE = 10
/** Room this far round a point (grid units) makes it part of a tile: an arm, 0.2 wide, has less. */
const BROAD = 0.25
/** How far in from an edge to look for the tile: enough for the room round it to clear the edge, at a 45-degree neck too. */
const DEEP = 0.43

/** Whether a point lies in a shape. A plain loop: borderLinks asks it many thousand times as the map opens. */
export function within(shape: Seg[], x: number, y: number): boolean {
  let odd = false
  for (const [x1, y1, x2, y2] of shape) if (y1 > y !== y2 > y && x < x1 + ((y - y1) * (x2 - x1)) / (y2 - y1)) odd = !odd
  return odd
}

/** Directions to look round a point, a little askew so none runs along a shape's edges. */
const ROUND = Array.from({ length: 8 }, (_, i): Point => [Math.cos((i * Math.PI) / 4 + 0.1) * BROAD, Math.sin((i * Math.PI) / 4 + 0.1) * BROAD])

/**
 * The land borders that are hard to see on the tiles: the two areas meet only
 * where a thin arm of one reaches round or between other areas, so what lies
 * beside the arm looks like the neighbour instead (Siam once reached Malaya
 * under Cambodia: Lior, 28 Dec 2026). Each comes with the way from tile to tile
 * through the arm, as corner points in grid units, to draw a line along.
 */
export function borderLinks(g: GridLayout, borders: { a: string; b: string; arrow?: unknown }[]): { a: string; b: string; way: Point[] }[] {
  const shapes = new Map<string, Seg[]>()
  const shapeOf = (id: string) => shapes.get(id) ?? shapes.set(id, segments(g.shapes.get(id) ?? '')).get(id)!
  /** Whether an area is a tile round a point, not an arm. */
  const broad = (id: string) => {
    const shape = shapeOf(id)
    return ([x, y]: Point) => ROUND.every(([rx, ry]) => within(shape, x + rx, y + ry))
  }
  return borders.flatMap(({ a, b, arrow }) => {
    if (arrow) return []
    // Clear when they meet tile to tile, over more than a neck's width.
    const clear = sharedOnce(g, a, b).reduce((t, [x1, y1, x2, y2]) => {
      const len = Math.hypot(x2 - x1, y2 - y1)
      const n = Math.max(1, Math.round(len * 15))
      const [ux, uy] = [((y2 - y1) / len) * DEEP, (-(x2 - x1) / len) * DEEP]
      const deep = Array.from({ length: n }, (_, i): Point => [x1 + ((x2 - x1) * (i + 0.5)) / n, y1 + ((y2 - y1) * (i + 0.5)) / n]).filter(([x, y]) => [a, b].every((id) => broad(id)([x + ux, y + uy]) || broad(id)([x - ux, y - uy])))
      return t + (len * deep.length) / n
    }, 0)
    if (clear > 0.13) return []
    const way = route([shapeOf(a), shapeOf(b)], broad(a), broad(b))
    // A short one only turns the corner between two tiles that lie corner to corner, which shows by itself.
    return way && lengthOf(way) >= 1 ? [{ a, b, way: trimmed(trimmed(way).reverse()).reverse() }] : []
  })
}

const lengthOf = (way: Point[]) => way.reduce((t, p, i) => (i ? t + Math.hypot(p[0] - way[i - 1][0], p[1] - way[i - 1][1]) : 0), 0)

/** A way without its first quarter of a square, so its end lies just inside the tile, clear of the name and the pieces. */
function trimmed(way: Point[]): Point[] {
  let left = 0.25
  for (let i = 1; i < way.length; i++) {
    const [[x1, y1], [x2, y2]] = [way[i - 1], way[i]]
    const len = Math.hypot(x2 - x1, y2 - y1)
    if (len > left) return [[+(x1 + ((x2 - x1) * left) / len).toFixed(3), +(y1 + ((y2 - y1) * left) / len).toFixed(3)], ...way.slice(i)]
    left -= len
  }
  return way
}

/** The shortest way along the middle of some shapes from one place to another, as its corner points; null if there is none. */
function route(shapes: Seg[][], from: (p: Point) => boolean, to: (p: Point) => boolean): Point[] | null {
  const inside = (x: number, y: number) => shapes.some((s) => within(s, x, y))
  const at = ([i, j]: Point): Point => [i / FINE, j / FINE]
  const rooms = new Map<string, boolean>()
  /** Whether a lattice point is well inside the shapes; checked a little askew, clear of the edges the shapes share. */
  const free = ([i, j]: Point) => {
    const key = `${i},${j}`
    let ok = rooms.get(key)
    if (ok === undefined) rooms.set(key, (ok = [[0.04, 0.03], [-0.03, 0.04], [-0.04, -0.03], [0.03, -0.04]].every(([dx, dy]) => inside(i / FINE + dx, j / FINE + dy))))
    return ok
  }
  const xs = shapes.flat().map((s) => s[0])
  const ys = shapes.flat().map((s) => s[1])
  const open = new Map<string, { p: Point; d: number; prev: Point[] }>()
  for (let i = Math.floor(Math.min(...xs) * FINE); i <= Math.max(...xs) * FINE; i++)
    for (let j = Math.floor(Math.min(...ys) * FINE); j <= Math.max(...ys) * FINE; j++) if (from(at([i, j])) && free([i, j])) open.set(`${i},${j}`, { p: [i, j], d: 0, prev: [] })
  const done = new Set<string>()
  while (open.size) {
    let key = ''
    let best = { p: [0, 0] as Point, d: Infinity, prev: [] as Point[] }
    for (const [k, o] of open) if (o.d < best.d) [key, best] = [k, o]
    open.delete(key)
    done.add(key)
    const way = [...best.prev, best.p]
    if (to(at(best.p))) {
      // Only where it turns.
      const turn = way.filter((p, i) => !way[i - 1] || !way[i + 1] || p[0] - way[i - 1][0] !== way[i + 1][0] - p[0] || p[1] - way[i - 1][1] !== way[i + 1][1] - p[1])
      return turn.map(at)
    }
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const p: Point = [best.p[0] + dx, best.p[1] + dy]
      const k = `${p}`
      if (done.has(k) || !free(p)) continue
      const d = best.d + Math.hypot(dx, dy)
      const known = open.get(k)
      if (!known || d < known.d - 1e-9) open.set(k, { p, d, prev: way })
    }
  }
  return null
}
