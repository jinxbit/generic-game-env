// Where a handful of areas sit relative to each other on the map, as a small
// grid of rows and columns — so a panel can lay out one button per area the
// way the areas lie on the board (the build panel's area buttons), instead of
// in a list.
//
// On a map with a grid (the CE world, view/grid/gridLayout.ts) each area's
// anchor square is its place; elsewhere its drawing position is rounded to a
// coarse grid, an area that lands on a taken square moving to the nearest
// free one. Then every empty column and row between them is dropped, so the
// result is as small as it can be while each area keeps its neighbours on the
// same side (west stays west, north stays north). The world wraps east-west:
// the columns start after the widest empty stretch, so an empire astride the
// date line is not split across the whole panel.

import type { MapData } from '../../types.ts'
import { gridFor } from '../grid/gridLayout.ts'

export interface AreaLayout {
  cols: number
  rows: number
  /** Each area's place, counted from 0. */
  at: Map<string, { col: number; row: number }>
}

/** Map drawing units per square when a map has no grid. */
const CELL = 55

export function areaLayout(map: MapData, ids: readonly string[]): AreaLayout {
  const grid = gridFor(map.id)
  const raw = new Map<string, [number, number]>()
  if (grid) {
    for (const id of ids) {
      const c = grid.anchor.get(id)
      if (c) raw.set(id, [c[0], c[1]])
    }
  }
  const width = grid ? grid.w : null
  // Anything the grid doesn't place (or a map without one): its drawing position, rounded.
  const taken = new Set([...raw.values()].map(key))
  for (const id of ids) {
    if (raw.has(id)) continue
    const a = map.areas.find((x) => x.id === id)
    if (!a) continue
    const want: [number, number] = grid ? [Math.round((a.x / (map.width ?? 1000)) * grid.w), Math.round((a.y / (map.height ?? 600)) * grid.h)] : [Math.round(a.x / CELL), Math.round(a.y / CELL)]
    const place = nearestFree(want, taken)
    taken.add(key(place))
    raw.set(id, place)
  }
  const xs = unwrap([...new Set([...raw.values()].map(([x]) => x))], width)
  const cols = [...new Set(xs.values())].sort((a, b) => a - b)
  const rows = [...new Set([...raw.values()].map(([, y]) => y))].sort((a, b) => a - b)
  const at = new Map<string, { col: number; row: number }>()
  for (const [id, [x, y]] of raw) at.set(id, { col: cols.indexOf(xs.get(x)!), row: rows.indexOf(y) })
  return { cols: cols.length, rows: rows.length, at }
}

const key = ([x, y]: [number, number]) => `${x},${y}`

/** The free square nearest `want` (ring by ring, the nearest by distance within a ring). */
function nearestFree(want: [number, number], taken: Set<string>): [number, number] {
  if (!taken.has(key(want))) return want
  for (let r = 1; ; r++) {
    const ring: [number, number][] = []
    for (let dx = -r; dx <= r; dx++) for (let dy = -r; dy <= r; dy++) if (Math.max(Math.abs(dx), Math.abs(dy)) === r) ring.push([want[0] + dx, want[1] + dy])
    ring.sort((p, q) => (p[0] - want[0]) ** 2 + (p[1] - want[1]) ** 2 - ((q[0] - want[0]) ** 2 + (q[1] - want[1]) ** 2))
    const free = ring.find((p) => !taken.has(key(p)))
    if (free) return free
  }
}

/**
 * Each column as a position along an unwrapped line. On a wrapping map
 * (`width` set) the line starts just after the widest gap round the world.
 */
function unwrap(columns: number[], width: number | null): Map<number, number> {
  const sorted = [...columns].sort((a, b) => a - b)
  if (width === null || sorted.length < 2) return new Map(sorted.map((x) => [x, x]))
  let start = 0
  let widest = -1
  sorted.forEach((x, i) => {
    const prev = sorted[(i + sorted.length - 1) % sorted.length]
    const gap = (x - prev + width) % width
    if (gap > widest) {
      widest = gap
      start = i
    }
  })
  const first = sorted[start]
  return new Map(sorted.map((x) => [x, (x - first + width) % width]))
}
