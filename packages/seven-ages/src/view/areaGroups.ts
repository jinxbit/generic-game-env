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
