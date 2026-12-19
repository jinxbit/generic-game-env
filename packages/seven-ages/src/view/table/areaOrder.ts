// Areas in map order: left-most first, then top-most (Lior, 19 Dec 2026:
// the build panel's area buttons follow where the areas lie).
// On a map with a grid (the one a build shows, ../grid/gridLayout.ts) the
// anchor square's column and row decide, so areas in one grid column read top
// to bottom; elsewhere the drawing position does. Ties keep their order.

import type { AreaId, MapData } from '../../types.ts'
import { gridFor } from '../grid/gridLayout.ts'

export function byMapPosition<T extends { id: AreaId }>(map: MapData, areas: readonly T[]): T[] {
  const grid = gridFor(map.id)
  const drawn = new Map(map.areas.map((a) => [a.id, a]))
  const at = (id: AreaId): [number, number] => {
    const cell = grid?.anchor.get(id)
    if (cell) return [cell[0], cell[1]]
    const a = drawn.get(id)
    return a ? [a.x, a.y] : [Number.MAX_VALUE, Number.MAX_VALUE]
  }
  const pos = new Map(areas.map((a) => [a.id, at(a.id)]))
  return [...areas].sort((a, b) => {
    const [xa, ya] = pos.get(a.id)!
    const [xb, yb] = pos.get(b.id)!
    return xa - xb || ya - yb
  })
}
