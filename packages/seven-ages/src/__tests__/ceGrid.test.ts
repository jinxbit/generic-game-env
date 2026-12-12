// The CE world map's grid (data/maps/ceGrid.ts): every area placed once,
// no square shared, islands laid on a sea they border, and the grid keeps
// the map's borders: neighbours touch or sit one square apart.

import { describe, expect, it } from 'vitest'
import { CE_MAP } from '../data/maps/ce.ts'
import { cellsOf, gridDistance, gridFor } from '../view/grid/gridLayout.ts'

const g = gridFor('ce-world')!

describe('CE grid map', () => {
  it('places every area once and shares no square', () => {
    const ids = CE_MAP.areas.map((a) => a.id).sort()
    expect([...g.cells.keys(), ...g.islands.keys()].sort()).toEqual(ids)
    const taken = new Set<string>()
    for (const cs of g.cells.values())
      for (const [x, y] of cs) {
        expect(x >= 0 && x < g.w && y >= 0 && y < g.h).toBe(true)
        expect(taken.has(`${x},${y}`)).toBe(false)
        taken.add(`${x},${y}`)
      }
    for (const a of CE_MAP.areas) if (g.cells.has(a.id) && a.kind === 'land') expect(g.cells.get(a.id)!.length).toBe(1)
  })

  it('lays each island on a sea it borders', () => {
    const kind = new Map(CE_MAP.areas.map((a) => [a.id, a.kind]))
    for (const [id] of g.islands) {
      expect(kind.get(id)).toBe('land')
      const seas = CE_MAP.borders.filter((b) => b.a === id || b.b === id).map((b) => (b.a === id ? b.b : b.a)).filter((o) => kind.get(o) !== 'land')
      expect(seas.some((s) => gridDistance(g, id, s) === 0), id).toBe(true)
    }
  })

  it('keeps the borders: nine in ten touch, almost all the rest one square apart', () => {
    const d = CE_MAP.borders.map((b) => gridDistance(g, b.a, b.b))
    const touch = d.filter((x) => x <= 1).length
    const far = CE_MAP.borders.filter((_, i) => d[i] > 2).map((b) => `${b.a}-${b.b}`)
    expect(touch / d.length).toBeGreaterThan(0.85)
    expect(far.length).toBeLessThanOrEqual(5)
    for (const a of CE_MAP.areas) expect(cellsOf(g, a.id).length).toBeGreaterThan(0)
  })
})
