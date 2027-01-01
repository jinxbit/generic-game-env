// The CE world map's grid (data/maps/ceGrid.ts): every area placed once,
// no square shared, islands laid on a sea they border, and the drawn shapes
// keep the map's borders — two neighbours share a stretch of edge, or the
// border is one of the listed dashed connectors — and nothing more.

import { describe, expect, it } from 'vitest'
import { CE_MAP } from '../data/maps/ce.ts'
import { LATE_BORDERS, withLateBorders } from '../engine/map.ts'
import { gameDefinition } from '../rules.ts'
import { nameLines } from '../view/grid/GridMap.tsx'
import { borderLinks, gridDistance, gridFor, insetShape, topBand, touching } from '../view/grid/gridLayout.ts'

/** The map a new game starts with. */
const NOW = withLateBorders(CE_MAP, gameDefinition.rulesVersion)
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

const edges = new Map<string, Seg[]>()
/** An area's edges, read once: every pair of areas is compared. */
function edgesOf(id: string): Seg[] {
  if (!edges.has(id)) edges.set(id, segments(g.shapes.get(id)!))
  return edges.get(id)!
}

/** Two areas' shapes share at least `min` of edge (the drawing repeats at ±width for the wrap). */
function sharedEdge(a: string, b: string, min = 0.1): number {
  const sa = edgesOf(a)
  const sb = edgesOf(b)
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

  /** Whether a point lies inside a shape (even-odd). */
  const inside = (edges: Seg[], x: number, y: number) => edges.filter(([x1, y1, x2, y2]) => y1 > y !== y2 > y && x < x1 + ((y - y1) * (x2 - x1)) / (y2 - y1)).length % 2 === 1

  it('draws every land area as a tile on its own squares, straight or at 45 degrees, with room for its contents', () => {
    for (const a of CE_MAP.areas) {
      const edges = segments(g.shapes.get(a.id)!)
      for (const [x1, y1, x2, y2] of edges) expect(x1 === x2 || y1 === y2 || Math.abs(Math.abs(x2 - x1) - Math.abs(y2 - y1)) < 1e-6, a.id).toBe(true)
      const r = g.rooms.get(a.id)!
      // The room is in the shape but for the cut corners (a sea's may lie across the seam, in its other copy).
      for (let x = r.x + 0.05; x < r.x + r.w; x += 0.1)
        for (let y = r.y + 0.05; y < r.y + r.h; y += 0.1) {
          const corner = Math.min(x - r.x, r.x + r.w - x) + Math.min(y - r.y, r.y + r.h - y) < 0.21
          if (!corner) expect(inside(edges, x, y) || inside(edges, x - g.w, y) || inside(edges, x + g.w, y), `${a.id} ${x},${y}`).toBe(true)
        }
      if (a.kind !== 'land') continue
      // On its own squares (one, or two for a long tile), at most one arm of a neighbour across it.
      const own = g.islands.has(a.id) ? [g.islands.get(a.id)!] : g.cells.get(a.id)!
      const [xs, ys] = [own.map((c) => c[0]), own.map((c) => c[1])]
      expect(r.x >= Math.min(...xs) && r.y >= Math.min(...ys) && r.x + r.w <= Math.max(...xs) + 1 + 1e-9 && r.y + r.h <= Math.max(...ys) + 1 + 1e-9, a.id).toBe(true)
      expect(r.w * r.h, a.id).toBeGreaterThanOrEqual(g.islands.has(a.id) ? 0.63 : 0.79)
      // The three copies of the world are drawn one over the next: land across the seam would be cut.
      for (const [x1] of edges) expect(x1 >= 0 && x1 <= g.w, a.id).toBe(true)
    }
  })

  it('draws a tile a little inside its shape, with its terrain band at the top', () => {
    const box = (d: string) => {
      const pts = segments(d)
      const [xs, ys] = [pts.map((p) => p[0]), pts.map((p) => p[1])]
      return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]
    }
    for (const a of CE_MAP.areas.filter((x) => x.kind === 'land')) {
      const [outer, inner] = [box(g.shapes.get(a.id)!), box(insetShape(g, a.id, 0.025))]
      inner.forEach((v, i) => expect(v, a.id).toBeCloseTo(outer[i] + (i < 2 ? 0.025 : -0.025), 1))
      const r = g.rooms.get(a.id)!
      const band = box(topBand(g, a.id, 0.05, 0.1))
      expect(band[1], a.id).toBeCloseTo(r.y + 0.05, 2)
      expect(band[3], a.id).toBeCloseTo(r.y + 0.15, 2)
      expect(band[2] - band[0], a.id).toBeGreaterThan(0.5)
    }
  })

  it('has every two bordering land areas touch, except across a crossing arrow', () => {
    const land = new Set(CE_MAP.areas.filter((a) => a.kind === 'land').map((a) => a.id))
    const apart = CE_MAP.borders.filter((b) => land.has(b.a) && land.has(b.b) && !b.arrow && sharedEdge(b.a, b.b, 0.14) === 0).map((b) => `${b.a}-${b.b}`)
    expect(apart).toEqual([])
  })

  it('draws Malaya right under Siam, and only the corner of Cambodia near it', () => {
    expect(sharedEdge('siam', 'malaya', 0.7)).toBeGreaterThan(0)
    expect(g.anchor.get('malaya')).toEqual([g.anchor.get('siam')![0], g.anchor.get('siam')![1] + 1])
  })

  it('draws a line along every arm to a neighbour, from tile to tile inside the two areas', () => {
    const land = new Set(NOW.areas.filter((a) => a.kind === 'land').map((a) => a.id))
    const links = borderLinks(g, NOW.borders.filter((b) => land.has(b.a) && land.has(b.b)))
    const pairs = links.map((l) => [l.a, l.b].sort().join('|'))
    // Round another area, and end-on to the neighbour.
    for (const p of ['keewatin|northwestTerritories', 'numidia|sahara', 'alberta|oregon']) expect(pairs).toContain(p)
    // Tile to tile, across a corner, and between areas of two squares.
    for (const p of ['malaya|siam', 'cambodia|siam', 'burma|siam', 'bengal|yunnan']) expect(pairs).not.toContain(p)
    for (const { a, b, way } of links) {
      const both = [...edgesOf(a), ...edgesOf(b)]
      way.slice(1).forEach(([x2, y2], i) => {
        const [x1, y1] = way[i]
        // A little aside, clear of the edge the two share: in one of them or the other.
        for (let t = 0.05; t < 1; t += 0.1) expect(inside(both, x1 + (x2 - x1) * t + 0.013, y1 + (y2 - y1) * t + 0.007), `${a}-${b}`).toBe(true)
      })
    }
  })

  it('draws Europe, north-east Africa and Palestine tile to tile, with no arms', () => {
    const land = new Set(NOW.areas.filter((a) => a.kind === 'land').map((a) => a.id))
    const borders = NOW.borders.filter((b) => land.has(b.a) && land.has(b.b))
    const europe = NOW.areas.filter((a) => a.kind === 'land' && a.regions.includes('europe')).map((a) => a.id)
    expect(europe.length).toBeGreaterThan(30)
    const straight = [...europe, 'tripolitania', 'cyrenaica', 'chad', 'sudan', 'egypt', 'palestine', 'ethiopia', 'somaliland']
    expect(borderLinks(g, borders).filter((l) => straight.includes(l.a) || straight.includes(l.b))).toEqual([])
    // Full sides between the long tiles and their neighbours.
    for (const [a, b] of [['tripolitania', 'cyrenaica'], ['cyrenaica', 'egypt'], ['cyrenaica', 'sudan'], ['ethiopia', 'somaliland']]) expect(sharedEdge(a, b, 0.75), `${a}-${b}`).toBeGreaterThan(0)
  })

  it('has room in every area for its name at a readable size', () => {
    for (const a of CE_MAP.areas) {
      const r = g.rooms.get(a.id)!
      // Drawing units: 24 a square, less a margin (GridMap.tsx ContentsList).
      expect(nameLines(a.name, r.w * 24 - 1.4, 4).size, a.id).toBeGreaterThanOrEqual(2.3)
      expect(r.w >= 0.8 - 1e-9 && r.h >= 0.8 - 1e-9, a.id).toBe(true)
    }
  })

  it('keeps every border as a shared edge or a listed connector', () => {
    const connectors = new Set(g.connectors.flatMap(([a, b]) => [`${a}|${b}`, `${b}|${a}`]))
    const missing: string[] = []
    let shared = 0
    // The Black Sea meets the Eastern Mediterranean at the crossing arrow between Asia Minor and Thracia.
    for (const b of NOW.borders.filter((x) => !(x.a === 'blackSea' && x.b === 'easternMediterranean'))) {
      if (sharedEdge(b.a, b.b) > 0) shared++
      else if (!connectors.has(`${b.a}|${b.b}`)) missing.push(`${b.a}-${b.b}`)
    }
    expect(missing).toEqual([])
    // 951 borders, 29 of them crossing arrows and canals, which are meant to have water (or a gap) between.
    expect(shared).toBeGreaterThanOrEqual(910)
  })

  it('draws the Pillars of Hercules touching the Western Mediterranean, through the strait', () => {
    expect(sharedEdge('pillarsOfHercules', 'westernMediterranean', 0.2)).toBeGreaterThan(0)
  })

  it('draws the late borders touching, and a barrier line only between areas that touch and never border', () => {
    const borders = new Set(NOW.borders.map((b) => [b.a, b.b].sort().join('|')))
    for (const b of LATE_BORDERS[CE_MAP.id].filter((l) => l.since >= 26)) expect(sharedEdge(b.a, b.b, 0.15), `${b.a}-${b.b}`).toBeGreaterThan(0)
    for (const [a, b] of g.barriers) {
      expect(sharedEdge(a, b, 0.05), `${a}-${b}`).toBeGreaterThan(0)
      expect(borders.has([a, b].sort().join('|')), `${a}-${b}`).toBe(false)
    }
  })

  it('gives no other two non-neighbouring areas a shared edge', () => {
    // Nor a barrier line, which says so.
    const nb = new Set([...NOW.borders, ...g.barriers.map(([a, b]) => ({ a, b }))].flatMap((b) => [`${b.a}|${b.b}`, `${b.b}|${b.a}`]))
    const all = [...g.shapes.keys()]
    const wrong: string[] = []
    for (let i = 0; i < all.length; i++)
      for (let j = i + 1; j < all.length; j++) {
        const a = all[i]
        const b = all[j]
        if (nb.has(`${a}|${b}`)) continue
        if (sharedEdge(a, b, 0.05)) wrong.push(`${a}-${b}`)
      }
    expect(wrong).toEqual([])
  })
})

describe('the old grid', () => {
  const old = gridFor('ce-world', true)!

  it('keeps the squares and draws every area in its earlier shape', () => {
    expect([...old.cells.keys()]).toEqual([...g.cells.keys()])
    expect(old.anchor.get('gaul')).toEqual(g.anchor.get('gaul'))
    expect(old.islands.get('tahiti')).toEqual([38, 3])
    expect([...old.shapes.keys()].sort()).toEqual([...g.shapes.keys()].sort())
    expect(old.shapes.get('gaul')).not.toBe(g.shapes.get('gaul'))
  })

  it("puts each area's name and pieces on its own square, an island's a smaller one", () => {
    const [x, y] = old.anchor.get('gaul')!
    expect(old.rooms.get('gaul')).toEqual({ x, y, w: 1, h: 1 })
    expect(old.rooms.get('crete')!.w).toBeCloseTo(2 / 3)
  })
})

describe('the lines between the seas', () => {
  it('run where two seas share an edge, round the edge of the map too', () => {
    const kind = new Map(NOW.areas.map((a) => [a.id, a.kind]))
    const seas = [...g.cells.keys()].filter((id) => kind.get(id) !== 'land')
    const pairs = touching(g, seas).map((p) => [...p].sort().join('|')).sort()
    const expected = seas.flatMap((a, i) => seas.slice(i + 1).filter((b) => sharedEdge(a, b, 0.05) > 0).map((b) => [a, b].sort().join('|'))).sort()
    expect(pairs).toEqual(expected)
    expect(pairs).toContain('clarion|polynesia')
  })
})
