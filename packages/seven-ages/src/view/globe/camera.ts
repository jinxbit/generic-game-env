// Where the globe is looked at from: the longitude and latitude in the middle
// of the view (radians; north is always up) and the globe's radius in pixels.
// Seen from far away (an orthographic view), so a point under a finger is
// found, and kept there, with a little trigonometry.

import type { Vec } from './globeMesh.ts'

export interface Camera {
  lon: number
  lat: number
  /** The globe's radius on screen, in CSS pixels. */
  r: number
}

/** How far towards a pole the middle of the view may go. */
const MAX_LAT = (85 * Math.PI) / 180
export const clampLat = (lat: number) => Math.max(-MAX_LAT, Math.min(MAX_LAT, lat))

/** The turn that brings the world into view: rows are the screen's right, up and towards-the-viewer axes. */
export function rotation(c: { lon: number; lat: number }): number[] {
  const [sl, cl, sp, cp] = [Math.sin(c.lon), Math.cos(c.lon), Math.sin(c.lat), Math.cos(c.lat)]
  return [-sl, cl, 0, -sp * cl, -sp * sl, cp, cp * cl, cp * sl, sp]
}

/** A point turned into view: right, up, and towards the viewer (below 0: on the far side). */
export function turn(m: number[], v: ArrayLike<number>): Vec {
  return [m[0] * v[0] + m[1] * v[1] + m[2] * v[2], m[3] * v[0] + m[4] * v[1] + m[5] * v[2], m[6] * v[0] + m[7] * v[1] + m[8] * v[2]]
}

/** The ground under a screen point (pixels right of and above the globe's middle), or null off the globe. */
export function groundAt(c: Camera, x: number, y: number): Vec | null {
  const [a, b] = [x / c.r, y / c.r]
  const z2 = 1 - a * a - b * b
  if (z2 <= 0) return null
  const m = rotation(c)
  const z = Math.sqrt(z2)
  return [m[0] * a + m[3] * b + m[6] * z, m[1] * a + m[4] * b + m[7] * z, m[2] * a + m[5] * b + m[8] * z]
}

const wrapPi = (a: number) => a - 2 * Math.PI * Math.round(a / (2 * Math.PI))

/** The camera turned so that ground point `v` is at (x, y); null when no turn (north up) puts it there. */
export function holdAt(c: Camera, v: Vec, x: number, y: number): Camera | null {
  const [a, b] = [x / c.r, y / c.r]
  const flat = Math.hypot(v[0], v[1])
  if (Math.abs(a) >= flat * 0.98) return null
  const dl = Math.asin(a / flat)
  // b = v.z cos(lat) - flat cos(dl) sin(lat)
  const [A, B] = [v[2], flat * Math.cos(dl)]
  const len = Math.hypot(A, B)
  if (Math.abs(b) >= len) return null
  const [half, off] = [Math.acos(b / len), Math.atan2(B, A)]
  const lat = [half - off, -half - off].map(wrapPi).sort((p, q) => Math.abs(p - c.lat) - Math.abs(q - c.lat))[0]
  return { r: c.r, lon: Math.atan2(v[1], v[0]) - dl, lat: clampLat(lat) }
}

/** The camera with a new radius, the ground under (x, y) staying there. */
export function zoomAt(c: Camera, r: number, x: number, y: number): Camera {
  const next = { ...c, r }
  const v = Math.hypot(x, y) < c.r * 0.85 ? groundAt(c, x, y) : null
  return (v && holdAt(next, v, x, y)) ?? next
}

/** Part of the way (0 to 1) from one camera to another, the short way round. */
export function between(a: Camera, b: Camera, t: number): Camera {
  return { lon: a.lon + wrapPi(b.lon - a.lon) * t, lat: a.lat + (b.lat - a.lat) * t, r: a.r * (b.r / a.r) ** t }
}

/** The camera that shows ground points in the middle, zoomed out (never in) until they fit a view this wide and high. */
export function framing(c: Camera, spots: { at: Vec; room: number }[], w: number, h: number, minR: number): Camera {
  const sum = spots.reduce<Vec>((s, p) => [s[0] + p.at[0], s[1] + p.at[1], s[2] + p.at[2]], [0, 0, 0])
  const n = Math.hypot(...sum)
  // Areas all round the world have no middle: look at the first.
  const mid: Vec = n > 0.05 ? [sum[0] / n, sum[1] / n, sum[2] / n] : spots[0].at
  const to = { lon: Math.atan2(mid[1], mid[0]), lat: clampLat(Math.asin(Math.max(-1, Math.min(1, mid[2])))) }
  const m = rotation(to)
  let r = c.r
  for (const p of spots) {
    const [x, y, z] = turn(m, p.at)
    if (z <= 0.2) {
      r = minR
      continue
    }
    r = Math.min(r, (w * 0.44) / (Math.abs(x) + p.room), (h * 0.4) / (Math.abs(y) + p.room))
  }
  return { ...to, r: Math.max(minR, r) }
}
