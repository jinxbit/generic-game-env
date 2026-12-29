// The political map's frontier round a realm (./Board.tsx Realms): the parts
// of its areas' outlines that don't run alongside another area of the same
// realm, as path data per area.
//
// It used to be an SVG filter (dilate, erode, composite) over the realm's
// shapes. A filter is painted into an offscreen image the size of the realm
// on screen, again for every tile the browser paints, so zoomed in on a phone
// the political map scrolled in jerks (Lior, 17 Dec 2026). Plain strokes
// clipped to their area cost next to nothing.
//
// The traced outlines (./mapShapes.ts) mostly share vertices with their
// neighbours but not always (hairline seams), so "alongside" means: the
// segment's middle lies within NEAR map units of the other area's outline.

type Seg = [number, number, number, number]

/** How close (map units) another outline must run to a segment to count as the same border. */
const NEAR = 1
const CELL = 4

type Outlines = { segs: Map<string, Seg[]>; near: Map<string, Set<string>[]> }
const cache = new WeakMap<Record<string, string>, Outlines>()

/** Each area's outline as segments, and for each segment the other areas whose outline runs alongside it (computed once per map). */
function outlinesOf(shapes: Record<string, string>): Outlines {
  const hit = cache.get(shapes)
  if (hit) return hit
  const segs = new Map<string, Seg[]>()
  for (const [id, d] of Object.entries(shapes)) {
    const list: Seg[] = []
    for (const sub of d.split('M').slice(1)) {
      const n = sub.replace(/Z/gi, ' ').trim().split(/[\s,L]+/).map(Number)
      const pts: [number, number][] = []
      for (let i = 0; i + 1 < n.length; i += 2) pts.push([n[i], n[i + 1]])
      for (let i = 0; i < pts.length; i++) {
        const [a, b] = [pts[i], pts[(i + 1) % pts.length]]
        if (a[0] !== b[0] || a[1] !== b[1]) list.push([a[0], a[1], b[0], b[1]])
      }
    }
    segs.set(id, list)
  }
  // A coarse grid of which segments pass through each cell, to find the ones near a point.
  const grid = new Map<string, [string, Seg][]>()
  for (const [id, list] of segs) {
    for (const s of list) {
      const [x0, x1] = [Math.floor((Math.min(s[0], s[2]) - NEAR) / CELL), Math.floor((Math.max(s[0], s[2]) + NEAR) / CELL)]
      const [y0, y1] = [Math.floor((Math.min(s[1], s[3]) - NEAR) / CELL), Math.floor((Math.max(s[1], s[3]) + NEAR) / CELL)]
      for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) {
        const k = `${x},${y}`
        const cell = grid.get(k)
        if (cell) cell.push([id, s])
        else grid.set(k, [[id, s]])
      }
    }
  }
  const near = new Map<string, Set<string>[]>()
  for (const [id, list] of segs) {
    near.set(
      id,
      list.map((s) => {
        const mx = (s[0] + s[2]) / 2
        const my = (s[1] + s[3]) / 2
        const found = new Set<string>()
        for (const [other, t] of grid.get(`${Math.floor(mx / CELL)},${Math.floor(my / CELL)}`) ?? []) {
          if (other !== id && !found.has(other) && distance(mx, my, t) <= NEAR) found.add(other)
        }
        return found
      }),
    )
  }
  const out = { segs, near }
  cache.set(shapes, out)
  return out
}

/** Distance from a point to a segment. */
function distance(px: number, py: number, [x1, y1, x2, y2]: Seg): number {
  const dx = x2 - x1
  const dy = y2 - y1
  const len = dx * dx + dy * dy
  const t = len ? Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / len)) : 0
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy))
}

/** The stretches of `area`'s outline that run alongside `other`'s, each as its points in order. */
export function alongside(shapes: Record<string, string>, area: string, other: string): [number, number][][] {
  const { segs, near } = outlinesOf(shapes)
  const runs: [number, number][][] = []
  segs.get(area)?.forEach(([x1, y1, x2, y2], i) => {
    if (!near.get(area)![i].has(other)) return
    const end = runs.at(-1)?.at(-1)
    if (end && end[0] === x1 && end[1] === y1) runs.at(-1)!.push([x2, y2])
    else runs.push([[x1, y1], [x2, y2]])
  })
  return runs
}

/** Path data of the part of `area`'s outline on the realm's frontier: not alongside any area in `realm`. Empty when there is none. */
export function frontierPath(shapes: Record<string, string>, area: string, realm: ReadonlySet<string>): string {
  const { segs, near } = outlinesOf(shapes)
  const list = segs.get(area) ?? []
  const by = near.get(area) ?? []
  let d = ''
  let end: [number, number] | null = null
  list.forEach((s, i) => {
    if ([...by[i]].some((id) => realm.has(id))) {
      end = null
      return
    }
    if (!end || end[0] !== s[0] || end[1] !== s[1]) d += `M${s[0]} ${s[1]}`
    d += `L${s[2]} ${s[3]}`
    end = [s[2], s[3]]
  })
  return d
}
