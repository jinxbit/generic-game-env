// The grid map's geometry (view/grid/gridLayout.ts): an empire's outline as a whole (outerEdges), and where a sea's units go.

import { describe, expect, it } from 'vitest'
import { CE_MAP } from '../data/maps/ce.ts'
import { gridFor, outerEdges, sharedEdges } from '../view/grid/gridLayout.ts'

const g = gridFor('ce-world')!
const length = (segs: [number, number, number, number][]) => segs.reduce((t, [x1, y1, x2, y2]) => t + Math.hypot(x2 - x1, y2 - y1), 0)

describe('sea anchors', () => {
  it('never sit under an island', () => {
    const islands = new Set([...g.islands.values()].map(String))
    for (const [id, cs] of g.cells) {
      expect(cs.map(String), id).toContain(String(g.anchor.get(id)))
      expect(islands.has(String(g.anchor.get(id))), id).toBe(false)
    }
  })
})

describe('outerEdges', () => {
  it('keeps the whole outline of an area on its own', () => {
    for (const id of g.shapes.keys()) expect(length(outerEdges(g, id, [id])), id).toBeGreaterThan(0)
  })

  it('leaves out exactly the stretch shared with a neighbour of the same empire', () => {
    const land = new Set(CE_MAP.areas.filter((a) => a.kind === 'land').map((a) => a.id))
    let touching = 0
    for (const b of CE_MAP.borders) {
      if (!land.has(b.a) || !land.has(b.b)) continue
      const shared = length(sharedEdges(g, b.a, b.b))
      if (!shared) continue
      touching++
      const cut = length(outerEdges(g, b.a, [b.a])) - length(outerEdges(g, b.a, [b.a, b.b]))
      expect(cut, `${b.a}|${b.b}`).toBeCloseTo(shared, 1)
    }
    expect(touching).toBeGreaterThan(100)
  })
})
