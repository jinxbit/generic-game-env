// The globe's geometry: the baked mesh (./globeCe.ts) unpacked, its borders,
// and which area lies under a point of the sphere. Pure numbers, no drawing.

import type { AreaId } from '../../types.ts'
import { GLOBE_CE } from './globeCe.ts'

export type Vec = [number, number, number]

/** A stretch of border between two owners (indices into `owners`), as vertex indices. */
export interface Edge {
  p: number
  q: number
  a: number
  b: number
}

export interface GlobeMesh {
  /** The areas, then ICE and LAKE, which are no areas. */
  owners: string[]
  index: Map<AreaId, number>
  /** Unit vectors, three numbers per vertex. */
  points: Float32Array
  /** Three vertices per triangle, and the triangle's owner. */
  tris: Uint16Array
  owner: Uint16Array
  edges: Edge[]
  /** Per area: where its name and pieces go, and the room round it in radians. */
  spots: { at: Vec; room: number }[]
}

/** The poles, which belong to no area. */
export const ICE = '#ice'
/** Inland water that is no area. */
export const LAKE = '#lake'

const RAD = Math.PI / 180

/** The unit vector of a longitude and latitude in degrees. */
export function vecOf(lon: number, lat: number): Vec {
  const c = Math.cos(lat * RAD)
  return [c * Math.cos(lon * RAD), c * Math.sin(lon * RAD), Math.sin(lat * RAD)]
}

export const dot = (a: ArrayLike<number>, b: ArrayLike<number>) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]

export function unit(v: Vec): Vec {
  const n = Math.hypot(v[0], v[1], v[2]) || 1
  return [v[0] / n, v[1] / n, v[2] / n]
}

function bytes(base64: string): ArrayBuffer {
  const s = atob(base64)
  const out = new Uint8Array(s.length)
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i)
  return out.buffer
}

let CE: GlobeMesh | null = null

/** The CE world map's globe, unpacked once. */
export function globeMesh(): GlobeMesh {
  return (CE ??= unpack())
}

function unpack(): GlobeMesh {
  const lonLat = new Int16Array(bytes(GLOBE_CE.pos))
  const points = new Float32Array((lonLat.length / 2) * 3)
  for (let i = 0; i < lonLat.length / 2; i++) points.set(vecOf((lonLat[2 * i] * 180) / 32767, (lonLat[2 * i + 1] * 90) / 32767), 3 * i)
  const tris = new Uint16Array(bytes(GLOBE_CE.tri))
  const owner = new Uint16Array(tris.length / 3)
  let t = 0
  GLOBE_CE.count.forEach((n, o) => {
    owner.fill(o, t, t + n)
    t += n
  })
  // Each side of a triangle is shared with one other; where the two have different owners, it is a border.
  const open = new Map<number, number>()
  const edges: Edge[] = []
  for (let k = 0; k < owner.length; k++) {
    for (let j = 0; j < 3; j++) {
      const p = tris[3 * k + j]
      const q = tris[3 * k + ((j + 1) % 3)]
      const key = Math.min(p, q) * 65536 + Math.max(p, q)
      const other = open.get(key)
      if (other === undefined) open.set(key, k)
      else if (owner[other] !== owner[k]) edges.push({ p, q, a: owner[other], b: owner[k] })
    }
  }
  return {
    owners: [...GLOBE_CE.ids, ICE, LAKE],
    index: new Map(GLOBE_CE.ids.map((id, i) => [id, i])),
    points,
    tris,
    owner,
    edges,
    spots: GLOBE_CE.spot.map(([lon, lat, room]) => ({ at: vecOf(lon, lat), room: room * RAD })),
  }
}

export function pointOf(m: GlobeMesh, i: number): Vec {
  return [m.points[3 * i], m.points[3 * i + 1], m.points[3 * i + 2]]
}

/** The owner of the ground at a unit vector: an index into `owners`. */
export function ownerAt(m: GlobeMesh, v: Vec): number {
  const { points: P, tris: T } = m
  let best = -1
  let bestIn = -Infinity
  for (let k = 0; k < m.owner.length; k++) {
    const a = 3 * T[3 * k]
    // Triangles are at most a few degrees across: skip the ones elsewhere.
    if (P[a] * v[0] + P[a + 1] * v[1] + P[a + 2] * v[2] < 0.97) continue
    const b = 3 * T[3 * k + 1]
    const c = 3 * T[3 * k + 2]
    const inside = Math.min(side(P, a, b, v), side(P, b, c, v), side(P, c, a, v))
    if (inside > bestIn) {
      bestIn = inside
      best = k
      if (inside >= 0) break
    }
  }
  return best < 0 ? m.owners.indexOf(ICE) : m.owner[best]
}

/** Above 0 when `v` is on the inner side of the great circle from vertex a to b. */
function side(P: Float32Array, a: number, b: number, v: Vec): number {
  return (P[a + 1] * P[b + 2] - P[a + 2] * P[b + 1]) * v[0] + (P[a + 2] * P[b] - P[a] * P[b + 2]) * v[1] + (P[a] * P[b + 1] - P[a + 1] * P[b]) * v[2]
}

/** The two closest border points of two areas, for a crossing arrow or a canal; null when they touch. */
export function narrowest(m: GlobeMesh, a: AreaId, b: AreaId): [Vec, Vec] | null {
  const [i, j] = [m.index.get(a), m.index.get(b)]
  if (i === undefined || j === undefined) return null
  const rim = (o: number) => [...new Set(m.edges.flatMap((e) => (e.a === o || e.b === o ? [e.p, e.q] : [])))]
  const [A, B] = [rim(i), rim(j)]
  let best = -2
  let pair: [number, number] | null = null
  for (const p of A)
    for (const q of B) {
      if (p === q) return null
      const d = dot(m.points.subarray(3 * p, 3 * p + 3), m.points.subarray(3 * q, 3 * q + 3))
      if (d > best) {
        best = d
        pair = [p, q]
      }
    }
  return pair && [pointOf(m, pair[0]), pointOf(m, pair[1])]
}

/** Points along the great circle from a to b, both included, at most `step` radians apart. */
export function greatCircle(a: Vec, b: Vec, step = 0.05): Vec[] {
  const angle = Math.acos(Math.max(-1, Math.min(1, dot(a, b))))
  const n = Math.max(1, Math.ceil(angle / step))
  if (angle < 1e-6) return [a, b]
  return Array.from({ length: n + 1 }, (_, i) => {
    const [s, t] = [Math.sin(angle * (1 - i / n)) / Math.sin(angle), Math.sin((angle * i) / n) / Math.sin(angle)]
    return [a[0] * s + b[0] * t, a[1] * s + b[1] * t, a[2] * s + b[2] * t] as Vec
  })
}
