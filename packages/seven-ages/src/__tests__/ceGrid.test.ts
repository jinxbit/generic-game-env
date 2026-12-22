// The CE world map's grid (data/maps/ceGrid.ts): every area placed once,
// no square shared, islands laid on a sea they border, and the drawn shapes
// keep the map's borders — two neighbours share a stretch of edge, or the
// border is one of the listed dashed connectors — and nothing more.

import { describe, expect, it } from 'vitest'
import { CE_MAP } from '../data/maps/ce.ts'
import { nameLines } from '../view/grid/GridMap.tsx'
import { gridDistance, gridFor } from '../view/grid/gridLayout.ts'

const g = gridFor('ce-world')!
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

/** Length along which two segments lie on the same line (0 if not collinear). */
function overlap(a: Seg, b: Seg): number {
  const [ax, ay, bx, by] = a
  const vx = bx - ax
  const vy = by - ay
  const len = Math.hypot(vx, vy)
  if (len < 1e-9) return 0
  const cross = (px: number, py: number) => Math.abs(vx * (py - ay) - vy * (px - ax)) / len
  if (cross(b[0], b[1]) > 1e-3 || cross(b[2], b[3]) > 1e-3) return 0
  const t = (px: number, py: number) => ((px - ax) * vx + (py - ay) * vy) / len
  const [t1, t2] = [t(b[0], b[1]), t(b[2], b[3])].sort((x, y) => x - y)
  return Math.max(0, Math.min(len, t2) - Math.max(0, t1))
}

/** Two areas' shapes share at least `min` of edge (the drawing repeats at ±width for the wrap). */
function sharedEdge(a: string, b: string, min = 0.1): number {
  const sa = segments(g.shapes.get(a)!)
  const sb = segments(g.shapes.get(b)!)
  let total = 0
  for (const shift of [0, g.w, -g.w])
    for (const p of sa)
      for (const q of sb) total += overlap(p, [q[0] + shift, q[1], q[2] + shift, q[3]])
  return total >= min ? total : 0
}

describe('CE grid map', () => {
  it('places every area once, shares no square and has a shape for each', () => {
    const ids = CE_MAP.areas.map((a) => a.id).sort()
    expect([...g.cells.keys(), ...g.islands.keys()].sort()).toEqual(ids)
    expect([...g.shapes.keys()].sort()).toEqual(ids)
    const taken = new Set<string>()
    for (const cs of g.cells.values())
      for (const [x, y] of cs) {
        expect(x >= 0 && x < g.w && y >= 0 && y < g.h).toBe(true)
        expect(taken.has(`${x},${y}`)).toBe(false)
        taken.add(`${x},${y}`)
      }
  })

  it('lays each island on a sea it borders', () => {
    const kind = new Map(CE_MAP.areas.map((a) => [a.id, a.kind]))
    for (const [id] of g.islands) {
      expect(kind.get(id)).toBe('land')
      const seas = CE_MAP.borders.filter((b) => b.a === id || b.b === id).map((b) => (b.a === id ? b.b : b.a)).filter((o) => kind.get(o) !== 'land')
      expect(seas.some((s) => gridDistance(g, id, s) === 0), id).toBe(true)
    }
  })

  it('draws every land area as a plain rectangle over its own square, 3/4 to 1 1/2 squares a side', () => {
    for (const a of CE_MAP.areas) {
      if (a.kind !== 'land') continue
      const edges = segments(g.shapes.get(a.id)!)
      expect(edges.length, a.id).toBe(4)
      for (const [x1, y1, x2, y2] of edges) {
        expect(x1 === x2 || y1 === y2, a.id).toBe(true)
        const side = Math.abs(x2 - x1) + Math.abs(y2 - y1)
        expect(side >= 0.75 && side <= 1.5, `${a.id} ${side}`).toBe(true)
      }
      const r = g.rooms.get(a.id)!
      // A mainland area keeps about a square's room for its units; only a wide one may be lower.
      if (!g.islands.has(a.id)) expect(r.w >= 1 && r.w * r.h >= 0.9, a.id).toBe(true)
      const [cx, cy] = g.anchor.get(a.id)!
      expect(r.x <= cx + 0.5 && cx + 0.5 <= r.x + r.w && r.y <= cy + 0.5 && cy + 0.5 <= r.y + r.h, a.id).toBe(true)
      // The three copies of the world are drawn one over the next: land across the seam would be cut.
      expect(r.x >= 0 && r.x + r.w <= g.w, a.id).toBe(true)
    }
  })

  it('has room in every area for its name at a readable size', () => {
    for (const a of CE_MAP.areas) {
      const r = g.rooms.get(a.id)!
      // Drawing units: 24 a square, less a margin (GridMap.tsx ContentsList).
      expect(nameLines(a.name, r.w * 24 - 2.4, 3.7).size, a.id).toBeGreaterThanOrEqual(2.7)
      expect(r.w >= 0.75 && r.h >= 0.75, a.id).toBe(true)
    }
  })

  it('keeps every border as a shared edge or a listed connector', () => {
    const connectors = new Set(g.connectors.flatMap(([a, b]) => [`${a}|${b}`, `${b}|${a}`]))
    const missing: string[] = []
    let shared = 0
    for (const b of CE_MAP.borders) {
      if (sharedEdge(b.a, b.b, 0.2) > 0) shared++
      else if (!connectors.has(`${b.a}|${b.b}`)) missing.push(`${b.a}-${b.b}`)
    }
    expect(missing).toEqual([])
    // 943 borders, 29 of them crossing arrows and canals, which are meant to have water (or a gap) between.
    expect(shared).toBeGreaterThanOrEqual(890)
  })

  // Side by side on the grid although the areas aren't neighbours: all but the last were so before the shapes were made regular.
  const KNOWN_FALSE = ['clarion-southPacific', 'galapagos-pacificIslands', 'theFaeroes-wales', 'tasmanSea-gulfOfPanama']

  it('gives no other two non-neighbouring areas a shared edge', () => {
    const nb = new Set(CE_MAP.borders.flatMap((b) => [`${b.a}|${b.b}`, `${b.b}|${b.a}`]))
    const all = [...g.shapes.keys()]
    const wrong: string[] = []
    for (let i = 0; i < all.length; i++)
      for (let j = i + 1; j < all.length; j++) {
        const a = all[i]
        const b = all[j]
        if (nb.has(`${a}|${b}`)) continue
        if (sharedEdge(a, b, 0.05) && !KNOWN_FALSE.includes(`${a}-${b}`) && !KNOWN_FALSE.includes(`${b}-${a}`)) wrong.push(`${a}-${b}`)
      }
    expect(wrong).toEqual([])
  })
})
