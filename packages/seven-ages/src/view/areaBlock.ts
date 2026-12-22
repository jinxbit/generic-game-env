// Where an area's own block (its name, then its markers row, then its units)
// sits on the outlined map: as high in the area as it fits, so the name reads
// on the area's top part with what stands there under it (Lior, 21 Dec 2026).
// The map's label point is often mid-area or low, which put names in the wrong
// place. An area too small or thin for its whole block gets the spot where most
// of the block, its name above all, lies on the area, so it isn't read as a
// neighbour's. Searched once per area and block size, from the outline (mapShapes).

import type { AreaId } from '../types.ts'
import { parseShape, rasterOf } from './realmLabels.ts'

/** An area's outline: its bounds, and whether a point is inside. */
interface Outline {
  x0: number
  y0: number
  x1: number
  y1: number
  inside: (x: number, y: number) => boolean
}

const OUTLINES = new WeakMap<Record<AreaId, string>, Map<AreaId, Outline | null>>()
const SPOTS = new WeakMap<Record<AreaId, string>, Map<string, { x: number; top: number } | null>>()

function outlineOf(shapes: Record<AreaId, string>, id: AreaId): Outline | null {
  let cache = OUTLINES.get(shapes)
  if (!cache) OUTLINES.set(shapes, (cache = new Map()))
  let o = cache.get(id)
  if (o === undefined) {
    const polys = shapes[id] ? parseShape(shapes[id]) : []
    const bitmap = rasterOf(polys)
    o = bitmap && {
      x0: Math.min(...polys.map((p) => p.x0)),
      y0: Math.min(...polys.map((p) => p.y0)),
      x1: Math.max(...polys.map((p) => p.x1)),
      y1: Math.max(...polys.map((p) => p.y1)),
      inside: bitmap.inside,
    }
    cache.set(id, o)
  }
  return o
}

/** Whether a w×h box with its top centre at (x, top) lies inside the area, with a small margin. */
function fits(inside: Outline['inside'], x: number, top: number, w: number, h: number, margin: number): boolean {
  const xs = [x - w / 2 - margin, x - w / 4, x, x + w / 4, x + w / 2 + margin]
  const ys = [top - margin, top + h / 2, top + h + margin]
  for (const py of ys) for (const px of xs) if (!inside(px, py)) return false
  return true
}

/** How much of a w×h box with its top centre at (x, top) lies on the area, 0 to 1; its top row, the name, counts double. */
function share(inside: Outline['inside'], x: number, top: number, w: number, h: number): number {
  let sum = 0
  let all = 0
  for (let r = 0; r < 5; r++) {
    const weight = r === 0 ? 2 : 1
    for (let c = 0; c < 5; c++) {
      const px = x + ((c + 0.5) / 5 - 0.5) * w
      const py = top + ((r + 0.5) / 5) * h
      all += weight
      if (inside(px, py)) sum += weight
    }
  }
  return sum / all
}

/** What a step sideways from the label point costs, in steps down: the block goes high, but not into a far corner. */
const SIDEWAYS = 0.6

/**
 * The top centre for an area's block of size w×h: the highest spot where all of
 * it lies inside the area, not far to the side of the label point; else the
 * spot where most of it does. Null when the area has no outline.
 */
export function blockSpot(shapes: Record<AreaId, string>, id: AreaId, labelX: number, labelY: number, w: number, h: number): { x: number; top: number } | null {
  let spots = SPOTS.get(shapes)
  if (!spots) SPOTS.set(shapes, (spots = new Map()))
  const key = `${id}|${Math.round(w)}|${Math.round(h)}`
  if (spots.has(key)) return spots.get(key)!
  const outline = outlineOf(shapes, id)
  if (!outline) return null
  const { x0, y0, x1, y1, inside } = outline
  // Columns to either side of the label point, nearest first.
  const offsets = [0]
  for (let o = 2; o <= Math.max(labelX - x0, x1 - labelX); o += 2) offsets.push(-o, o)
  let best: { x: number; top: number } | null = null
  let cost = Infinity
  for (let top = y0 + 1; top + h < y1 && top - y0 < cost; top += 1) {
    for (const o of offsets) {
      const c = top - y0 + Math.abs(o) * SIDEWAYS
      if (c >= cost) break
      if (fits(inside, labelX + o, top, w, h, 1.2)) {
        best = { x: labelX + o, top }
        cost = c
        break
      }
    }
  }
  if (!best) {
    let most = -Infinity
    for (let top = y0 - h / 2; top <= y1 - h / 4; top += 1) {
      for (const o of offsets) {
        const v = share(inside, labelX + o, top, w, h) - 0.005 * Math.abs(o) - 0.012 * Math.abs(top + h / 2 - labelY)
        if (v > most) {
          most = v
          best = { x: labelX + o, top }
        }
      }
    }
  }
  spots.set(key, best)
  return best
}
