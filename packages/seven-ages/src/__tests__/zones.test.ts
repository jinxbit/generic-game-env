import { describe, expect, it } from 'vitest'
import { MAPS } from '../data/maps/index.ts'
import { unzonedLand, zonesOf, zoneTint } from '../view/table/zones.tsx'

describe('the Zones map', () => {
  it.each(Object.values(MAPS).map((x) => x.map))('puts every land area of $id in its smallest region, else its continent, and leaves out seas and land in no region', (map) => {
    const { tint, names } = zoneTint(map)
    const none = unzonedLand(map)
    for (const a of map.areas) {
      const own = map.regions.filter((r) => a.regions.includes(r.id))
      const zone = own.find((r) => !r.isContinent) ?? own[0]
      expect(names[a.id]).toBe(a.kind === 'land' ? zone?.name : undefined)
      expect(Boolean(tint[a.id])).toBe(a.kind === 'land' && Boolean(zone))
      expect(none.includes(a.id)).toBe(a.kind === 'land' && !zone)
    }
  })

  it('gives every zone a colour of its own, and counts a continent’s regions in it', () => {
    const zones = zonesOf(MAPS.ce.map)
    const all = zones.flatMap((c) => [c, ...c.regions])
    expect(new Set(all.map((z) => z.colour)).size).toBe(all.length)
    const asia = zones.find((c) => c.region.id === 'asia')!
    expect(asia.lands).toHaveLength(asia.rest.length + asia.regions.reduce((n, r) => n + r.lands.length, 0))
  })
})
