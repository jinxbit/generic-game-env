// The build panel's area buttons laid out as on the map (view/table/areaLayout.ts).

import { describe, expect, it } from 'vitest'
import { CE_MAP } from '../data/maps/ce.ts'
import { SAMPLE_MAP } from '../data/maps/sample.ts'
import { gridFor } from '../view/grid/gridLayout.ts'
import { areaLayout } from '../view/table/areaLayout.ts'

const ce = CE_MAP

function compactAndUnique(l: ReturnType<typeof areaLayout>) {
  const places = [...l.at.values()]
  expect(new Set(places.map((p) => `${p.col},${p.row}`)).size).toBe(places.length)
  for (let c = 0; c < l.cols; c++) expect(places.some((p) => p.col === c)).toBe(true)
  for (let r = 0; r < l.rows; r++) expect(places.some((p) => p.row === r)).toBe(true)
}

describe('areaLayout', () => {
  it('keeps each area on the same side of its neighbours as on the grid map, with no empty rows or columns', () => {
    const ids = ['egypt', 'palestine', 'syria', 'mesopotamia', 'nubia', 'libya'].filter((id) => CE_MAP.areas.some((a) => a.id === id))
    expect(ids.length).toBeGreaterThan(3)
    const l = areaLayout(ce, ids)
    expect(l.at.size).toBe(ids.length)
    compactAndUnique(l)
    const g = gridFor('ce-world')!
    for (const a of ids)
      for (const b of ids) {
        const [pa, pb] = [g.anchor.get(a)!, g.anchor.get(b)!]
        if (pa[1] < pb[1]) expect(l.at.get(a)!.row).toBeLessThan(l.at.get(b)!.row)
        if (pa[0] < pb[0]) expect(l.at.get(a)!.col).toBeLessThan(l.at.get(b)!.col)
      }
  })

  it('does not split an empire across the east-west wrap', () => {
    const l = areaLayout(ce, ['alaska', 'koryakskoye'])
    expect(l.cols).toBeLessThanOrEqual(2)
  })

  it('works on a map without a grid', () => {
    const ids = SAMPLE_MAP.areas.filter((a) => a.kind === 'land').map((a) => a.id)
    const l = areaLayout(SAMPLE_MAP, ids)
    expect(l.at.size).toBe(ids.length)
    compactAndUnique(l)
  })
})
