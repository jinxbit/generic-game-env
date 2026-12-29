// The borders between rivals, as the Balance map mode colours them
// (./table/valueModes.tsx): the line both areas share on the outlined map, and
// the arrowhead on it that points from the stronger side into the weaker. The
// grid and the globe have their borders at hand (./grid/gridLayout.ts,
// ./globe/globeMesh.ts); the outlined map's come from ./realmFrontier.ts.

import type { AreaId } from '../types.ts'
import { alongside } from './realmFrontier.ts'

export interface MapFront {
  a: AreaId
  b: AreaId
  /** How uneven the two sides are. */
  colour: string
  /** The weaker side, and the stronger one's colour; absent when they are even. */
  into?: { area: AreaId; colour: string }
}

type Point = [number, number]

/** Under a front's line, so it shows on any land. */
export const FRONT_BED = '#0b0f17'

const ringsOf = (d: string): Point[][] =>
  d
    .split('M')
    .filter((ring) => ring.trim())
    .map((ring) => {
      const n = (ring.match(/-?[\d.]+/g) ?? []).map(Number)
      return Array.from({ length: Math.floor(n.length / 2) }, (_, i): Point => [n[i * 2], n[i * 2 + 1]])
    })

function inside(rings: Point[][], [x, y]: Point): boolean {
  let odd = false
  for (const r of rings)
    for (let i = 0, j = r.length - 1; i < r.length; j = i++) if (r[i][1] > y !== r[j][1] > y && x < ((r[j][0] - r[i][0]) * (y - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) odd = !odd
  return odd
}

export interface FrontLine {
  d: string
  /** Its middle, and the direction into the second shape there. */
  at: Point
  to: Point
}

/** Where two traced areas run along each other; null where they don't meet. */
export function sharedLine(shapes: Record<string, string>, from: AreaId, into: AreaId): FrontLine | null {
  const runs = alongside(shapes, from, into)
  if (!runs.length) return null
  // The segment at the middle of its length, and which side of it is the second area.
  const legs = runs.flatMap((r) => r.slice(1).map((q, i) => ({ p: r[i], q, len: Math.hypot(q[0] - r[i][0], q[1] - r[i][1]) })))
  let left = legs.reduce((sum, l) => sum + l.len, 0) / 2
  const { p, q, len } = legs.find((l) => (left -= l.len) <= 0) ?? legs[0]
  const at: Point = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]
  const normal: Point = [-(q[1] - p[1]) / len, (q[0] - p[0]) / len]
  const theirs = ringsOf(shapes[into])
  const side = [2, 3.5, 5].map((s) => Number(inside(theirs, [at[0] + normal[0] * s, at[1] + normal[1] * s])) - Number(inside(theirs, [at[0] - normal[0] * s, at[1] - normal[1] * s]))).find((x) => x) ?? 1
  return {
    d: runs.map((r) => `M${r.map(([x, y]) => `${x} ${y}`).join(' ')}`).join(''),
    at,
    to: [normal[0] * side, normal[1] * side],
  }
}

/** An arrowhead `size` long, standing on `at` and pointing along `to` (a unit vector). */
export function headPath([x, y]: Point, [dx, dy]: Point, size: number): string {
  const [bx, by] = [x - dx * size * 0.35, y - dy * size * 0.35]
  const w = size * 0.62
  const f = (n: number) => +n.toFixed(2)
  return `M${f(bx - dy * w)} ${f(by + dx * w)}L${f(bx + dx * size)} ${f(by + dy * size)}L${f(bx + dy * w)} ${f(by - dx * w)}Z`
}
