// The build panel's area buttons in map order: top-most, then left-most (view/table/areaOrder.ts).
import { describe, expect, it } from 'vitest'
import { CE_MAP } from '../data/maps/ce.ts'
import { gridFor } from '../view/grid/gridLayout.ts'
import { byMapPosition } from '../view/table/areaOrder.ts'
import type { MapData } from '../types.ts'

describe('byMapPosition', () => {
  it('orders grid map areas by anchor row, then column', () => {
    const grid = gridFor(CE_MAP.id)!
    const sorted = byMapPosition(CE_MAP, [...CE_MAP.areas].reverse())
    const cells = sorted.map((a) => grid.anchor.get(a.id)!)
    for (let i = 1; i < cells.length; i++) {
      const [x0, y0] = cells[i - 1]
      const [x1, y1] = cells[i]
      expect(y0 < y1 || (y0 === y1 && x0 <= x1)).toBe(true)
    }
  })

  it('orders other maps by drawing position, top first, then left', () => {
    const map = { id: 'other', areas: [{ id: 'c', x: 5, y: 50 }, { id: 'b', x: 90, y: 10 }, { id: 'a', x: 20, y: 10 }] } as unknown as MapData
    expect(byMapPosition(map, [{ id: 'c' }, { id: 'b' }, { id: 'a' }]).map((a) => a.id)).toEqual(['a', 'b', 'c'])
  })
})
