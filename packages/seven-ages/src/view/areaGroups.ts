// A long list of area buttons, grouped (Lior, 19 Dec 2026: an event with many
// area choices): when there are more than a handful, the land areas go under
// their continent and the seas and oceans under one heading of their own,
// each group A to Z by name. Continents follow the map's own order. A short
// list stays as it is (null). Pure, so the order is pinned by a test.

import { indexMap, regionsOfArea } from '../engine/map.ts'
import type { AreaId, MapData } from '../types.ts'

/** More areas than this and the list is grouped. */
export const GROUP_AREAS_OVER = 12

export interface AreaGroup {
  name: string
  areas: AreaId[]
}

export function groupAreasByContinent(map: MapData, ids: AreaId[], nameOf: (a: AreaId) => string, over = GROUP_AREAS_OVER): AreaGroup[] | null {
  if (ids.length <= over) return null
  const ix = indexMap(map)
  const kindOf = new Map(map.areas.map((a) => [a.id, a.kind]))
  const continents = map.regions.filter((r) => r.isContinent)
  const groups = new Map<string, AreaId[]>()
  const add = (key: string, a: AreaId) => groups.set(key, [...(groups.get(key) ?? []), a])
  for (const a of ids) {
    if (kindOf.get(a) !== 'land') add('seas', a)
    else add(regionsOfArea(ix, a).find((r) => r.isContinent)?.id ?? 'other', a)
  }
  const byName = (x: AreaId, y: AreaId) => nameOf(x).localeCompare(nameOf(y))
  const out: AreaGroup[] = []
  for (const c of continents) if (groups.has(c.id)) out.push({ name: c.name, areas: groups.get(c.id)!.sort(byName) })
  if (groups.has('other')) out.push({ name: 'Elsewhere', areas: groups.get('other')!.sort(byName) })
  if (groups.has('seas')) out.push({ name: 'Seas and oceans', areas: groups.get('seas')!.sort(byName) })
  return out
}

/**
 * Land areas under the smallest region each is in (Italy, India…), or its continent where it is in none; every continent followed
 * by its regions, in the map's order (Lior, 26 Dec 2026: "they should be arranged by region"). A sea goes with the region it is
 * printed in. Inside a group, areas with the same `holder` stay together, A to Z; with neither, they keep the order given.
 */
export function groupAreasByRegion(map: MapData, ids: AreaId[], nameOf?: (a: AreaId) => string, holder?: (a: AreaId) => string): AreaGroup[] {
  const ix = indexMap(map)
  const order = map.regions.filter((r) => r.isContinent).flatMap((c) => [c, ...map.regions.filter((r) => !r.isContinent && r.continent === c.id)])
  const groups = new Map<string, AreaId[]>()
  for (const a of ids) {
    const key = regionsOfArea(ix, a)[0]?.id ?? 'other'
    groups.set(key, [...(groups.get(key) ?? []), a])
  }
  const sorted = (areas: AreaId[]) => (nameOf && holder ? [...areas].sort((x, y) => holder(x).localeCompare(holder(y)) || nameOf(x).localeCompare(nameOf(y))) : areas)
  const out = order.filter((r) => groups.has(r.id)).map((r): AreaGroup => ({ name: r.name, areas: sorted(groups.get(r.id)!) }))
  if (groups.has('other')) out.push({ name: 'Oceans and islands', areas: sorted(groups.get('other')!) })
  return out
}
