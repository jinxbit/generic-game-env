// An event's long area list, grouped by continent and A to Z inside each (../view/areaGroups.ts; Lior, 19 Dec 2026).

import { describe, expect, it } from 'vitest'
import { CE_MAP } from '../data/maps/ce.ts'
import { groupAreasByContinent } from '../view/areaGroups.ts'

const name = (a: string) => CE_MAP.areas.find((x) => x.id === a)!.name

describe('groupAreasByContinent', () => {
  it('leaves a short list alone', () => {
    expect(groupAreasByContinent(CE_MAP, ['fukien', 'palestine'], name)).toBeNull()
  })

  it('groups land by continent in map order, seas last, each A to Z', () => {
    const land = CE_MAP.areas.filter((a) => a.kind === 'land').slice(0, 40).map((a) => a.id)
    const ids = [...land, 'southChinaSea']
    const groups = groupAreasByContinent(CE_MAP, ids, name)!
    expect(groups.flatMap((g) => g.areas).sort()).toEqual([...ids].sort())
    expect(groups.at(-1)).toEqual({ name: 'Seas and oceans', areas: ['southChinaSea'] })
    const continents = CE_MAP.regions.filter((r) => r.isContinent).map((r) => r.name)
    const order = groups.slice(0, -1).map((g) => continents.indexOf(g.name))
    expect(order).toEqual([...order].sort((a, b) => a - b))
    for (const g of groups) expect(g.areas).toEqual([...g.areas].sort((a, b) => name(a).localeCompare(name(b))))
  })
})
