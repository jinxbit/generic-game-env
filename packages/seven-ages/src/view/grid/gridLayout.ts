// The grid map's geometry (data/maps/ceGrid.ts read once): each area's
// squares, its anchor square (where its name, pieces and arrows go), and how
// far apart two areas are on the grid, east-west wrap included.

import { CE_GRID_CELLS, CE_GRID_CONNECTORS, CE_GRID_H, CE_GRID_ISLANDS, CE_GRID_SHAPES, CE_GRID_W } from '../../data/maps/ceGrid.ts'

export type Cell = readonly [number, number]

export interface GridLayout {
  /** Columns and rows; column w - 1 sits next to column 0. */
  w: number
  h: number
  /** The squares of each area that is part of the layout (land: one; seas: several). */
  cells: Map<string, Cell[]>
  /** Islands, each laid on one square of a sea. */
  islands: Map<string, Cell>
  /** Where an area's name, pieces and arrow ends go. */
  anchor: Map<string, Cell>
  /** Each area's drawn shape: an SVG path in grid units (1 = a square). */
  shapes: Map<string, string>
  /** Borders whose areas share no edge on the grid, drawn as a dashed connector. */
  connectors: [string, string][]
}

const parse = (s: string): Cell[] => s.trim().split(/\s+/).map((p) => p.split(',').map(Number) as unknown as Cell)

/** Whether a map has a grid to show. */
export function hasGrid(mapId: string): boolean {
  return gridFor(mapId) !== null
}

/** A grid by map id; only the CE world map ('ce-world') has one. */
export function gridFor(mapId: string): GridLayout | null {
  if (mapId !== 'ce-world') return null
  return (CE ??= build(CE_GRID_W, CE_GRID_H, CE_GRID_CELLS, CE_GRID_ISLANDS, CE_GRID_SHAPES, CE_GRID_CONNECTORS))
}
let CE: GridLayout | null = null

function build(w: number, h: number, raw: Record<string, string>, rawIslands: Record<string, string>, rawShapes: Record<string, string>, rawConnectors: string): GridLayout {
  const cells = new Map(Object.entries(raw).map(([id, s]) => [id, parse(s)]))
  const islands = new Map(Object.entries(rawIslands).map(([id, s]) => [id, parse(s)[0]]))
  const anchor = new Map<string, Cell>()
  for (const [id, cs] of cells) anchor.set(id, cs.length === 1 ? cs[0] : middleCell(cs, w))
  for (const [id, c] of islands) anchor.set(id, c)
  const shapes = new Map(Object.entries(rawShapes))
  const connectors = rawConnectors.split(' ').filter(Boolean).map((p) => p.split('|') as [string, string])
  return { w, h, cells, islands, anchor, shapes, connectors }
}

/** The square of a sea nearest its middle (columns unwrapped round its first square), and in it. */
function middleCell(cs: Cell[], w: number): Cell {
  const x0 = cs[0][0]
  const xs = cs.map(([x]) => x0 + dx(x0, x, w))
  const mx = xs.reduce((a, b) => a + b, 0) / cs.length
  const my = cs.reduce((a, [, y]) => a + y, 0) / cs.length
  let best = cs[0]
  let bestD = Infinity
  cs.forEach((c, i) => {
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

type Seg = [number, number, number, number]

/** The edges of a shape path ("Mx,y x,y …Z"), each ring closed. */
function segments(d: string): Seg[] {
  const out: Seg[] = []
  for (const ring of d.split('M').filter(Boolean)) {
    const pts = ring.replace('Z', '').trim().split(/\s+/).map((p) => p.split(',').map(Number))
    pts.forEach((p, i) => {
      const q = pts[(i + 1) % pts.length]
      out.push([p[0], p[1], q[0], q[1]])
    })
  }
  return out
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

/**
 * An area's outline as a path (grid units) of open strokes, less every stretch
 * it shares with one of `same` (the other areas of its realm, for the
 * political map: a realm gets one frontier, no lines inside it). Null when
 * the area has no shape.
 */
export function frontierPath(g: GridLayout, id: string, same: readonly string[]): string | null {
  const d = g.shapes.get(id)
  if (!d) return null
  const own = segments(d)
  const others = same.flatMap((o) => (g.shapes.has(o) ? segments(g.shapes.get(o)!) : []))
  const out: string[] = []
  const f = (n: number) => +n.toFixed(2)
  for (const p of own) {
    const [ax, ay, bx, by] = p
    const len = Math.hypot(bx - ax, by - ay)
    if (len < 1e-9) continue
    // The stretches of p shared with the same realm, as [from, to] along p.
    const cut: [number, number][] = []
    for (const shift of [0, g.w, -g.w])
      for (const q of others) {
        const o = overlapSeg(p, [q[0] + shift, q[1], q[2] + shift, q[3]])
        if (!o) continue
        const t = (x: number, y: number) => Math.hypot(x - ax, y - ay)
        const [s, e] = [t(o[0], o[1]), t(o[2], o[3])].sort((x, y) => x - y)
        cut.push([s, e])
      }
    cut.sort((x, y) => x[0] - y[0])
    let at = 0
    const keep: [number, number][] = []
    for (const [s, e] of cut) {
      if (s > at + 0.05) keep.push([at, s])
      at = Math.max(at, e)
    }
    if (len > at + 0.05) keep.push([at, len])
    for (const [s, e] of keep) out.push(`M${f(ax + ((bx - ax) * s) / len)},${f(ay + ((by - ay) * s) / len)} ${f(ax + ((bx - ax) * e) / len)},${f(ay + ((by - ay) * e) / len)}`)
  }
  return out.join('')
}
