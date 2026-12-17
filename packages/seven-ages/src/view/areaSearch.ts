// Finding an area by typing its name (the ~ window, ./table/AreaSearch.tsx).
// Pure, so the order is pinned by a test.
//
// Matching ignores case and accents ("cote" finds Côte, "^a" from a German
// dead key still finds A…), and the grid reference printed on the map ("M6")
// matches too. Order: names starting with the text, then names with a word
// starting with it, then names holding it anywhere; inside each, the areas the
// step lets you choose come first, then by name. With nothing typed, only the
// areas you can choose are listed (by name) — or every area when there are
// none, so the window still finds a place to look at.

import type { AreaId, MapArea } from '../types.ts'

/** Lower case, no accents, no leading dead-key marks (^ ` ~ ´ left in the box by the key that opened it). */
export function foldName(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/^[\s^`~´]+/, '')
    .trim()
}

export interface AreaHit {
  area: MapArea
  /** The step lets you choose it (it is outlined on the map). */
  choosable: boolean
}

export function searchAreas(areas: MapArea[], query: string, choosable: ReadonlySet<AreaId>): AreaHit[] {
  const q = foldName(query)
  const byName = (a: AreaHit, b: AreaHit) => Number(b.choosable) - Number(a.choosable) || a.area.name.localeCompare(b.area.name)
  const hit = (area: MapArea): AreaHit => ({ area, choosable: choosable.has(area.id) })
  if (!q) {
    const can = areas.filter((a) => choosable.has(a.id))
    return (can.length ? can : areas).map(hit).sort(byName)
  }
  const rank = (a: MapArea): number => {
    const name = foldName(a.name)
    if (name.startsWith(q) || a.grid.toLowerCase() === q) return 0
    if (name.split(/[\s\-'’(),/]+/).some((w) => w.startsWith(q))) return 1
    if (name.includes(q)) return 2
    return -1
  }
  return areas
    .map((a) => ({ h: hit(a), r: rank(a) }))
    .filter((x) => x.r >= 0)
    .sort((a, b) => a.r - b.r || byName(a.h, b.h))
    .map((x) => x.h)
}
