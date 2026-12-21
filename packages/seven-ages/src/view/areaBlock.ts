// Where an area's own block (its name, then its markers row, then its units)
// sits on the outlined map: as high in the area as it fits, so the name reads
// on the area's top part with what stands there under it (Lior, 21 Dec 2026).
// The map's label point is often mid-area or low, which put names in the wrong
// place. Searched once per area and block size, from the outline (mapShapes).

import type { AreaId } from '../types.ts'
import { parseShape } from './realmLabels.ts'

type Poly = ReturnType<typeof parseShape>[number]

const POLYS = new WeakMap<Record<AreaId, string>, Map<AreaId, Poly[]>>()
const SPOTS = new WeakMap<Record<AreaId, string>, Map<string, { x: number; top: number } | null>>()

function inPoly(p: Poly, x: number, y: number): boolean {
  if (x < p.x0 || x > p.x1 || y < p.y0 || y > p.y1) return false
  const v = p.pts
  let inside = false
  for (let i = 0, j = v.length - 2; i < v.length; j = i, i += 2) {
    const yi = v[i + 1]
    const yj = v[j + 1]
    if (yi > y !== yj > y && x < ((v[j] - v[i]) * (y - yi)) / (yj - yi) + v[i]) inside = !inside
  }
  return inside
}

/** Whether a w×h box with its top centre at (x, top) lies inside the area, with a small margin. */
function fits(polys: Poly[], x: number, top: number, w: number, h: number, margin: number): boolean {
  const inside = (px: number, py: number) => polys.some((p) => inPoly(p, px, py))
  const xs = [x - w / 2 - margin, x - w / 4, x, x + w / 4, x + w / 2 + margin]
  const ys = [top - margin, top + h / 2, top + h + margin]
  for (const py of ys) for (const px of xs) if (!inside(px, py)) return false
  return true
}

/**
 * The top centre for an area's block of size w×h: the highest spot inside the
 * area (near the label point's column), or null when it fits nowhere and the
 * block should stay centred on the label point.
 */
export function blockSpot(shapes: Record<AreaId, string>, id: AreaId, labelX: number, labelY: number, w: number, h: number): { x: number; top: number } | null {
  if (!shapes[id]) return null
  let spots = SPOTS.get(shapes)
  if (!spots) SPOTS.set(shapes, (spots = new Map()))
  const key = `${id}|${Math.round(w)}|${Math.round(h)}`
  if (spots.has(key)) return spots.get(key)!
  let cache = POLYS.get(shapes)
  if (!cache) POLYS.set(shapes, (cache = new Map()))
  let polys = cache.get(id)
  if (!polys) cache.set(id, (polys = parseShape(shapes[id])))
  const y0 = Math.min(...polys.map((p) => p.y0))
  let best: { x: number; top: number } | null = null
  // Columns nearest the label point first; tops from the area's top down to where the block would centre on the label.
  const offsets = [0, -3, 3, -6, 6, -10, 10, -15, 15]
  for (let top = y0 + 1; top <= labelY - h / 2 && !best; top += 1) {
    for (const o of offsets) {
      if (fits(polys, labelX + o, top, w, h, 1.2)) {
        best = { x: labelX + o, top }
        break
      }
    }
  }
  spots.set(key, best)
  return best
}
