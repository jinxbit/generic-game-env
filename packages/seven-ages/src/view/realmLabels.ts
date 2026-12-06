// Where the Political map writes each empire's name: once on every separate
// piece of its realm, not once at the average of everything it holds (which
// for a scattered empire lands in some other empire's land, or at sea).
//
// A piece is a connected group of the empire's land areas: two areas join
// when they share a land border or a crossing arrow (a strait). Areas joined
// only by sea are separate pieces, and so are areas that meet only round the
// edge of the map (a `wrap` border, drawn apart). Seas an empire holds are
// tinted but never named.
//
// Each label sits at its piece's centre, snapped to the nearest of its own
// areas when the centre falls outside the piece (a ring- or C-shaped realm),
// laid along the piece's longest axis (±40° of level), sized by the piece's
// size, and nudged (then shrunk) off labels already placed, biggest first.

import { borderBetween, indexMap, isLand } from '../engine/map.ts'
import type { AreaId, EmpireId, GameData, MapData } from '../types.ts'

type Area = MapData['areas'][number]

export interface RealmLabel {
  empireId: EmpireId
  name: string
  /** The piece's areas. */
  areas: AreaId[]
  x: number
  y: number
  /** Degrees, ±40. */
  angle: number
  fontSize: number
  /** The text's length along its axis (SVG textLength). */
  length: number
}

/** Each empire's land areas, in connected groups (see the header). Largest group first. */
export function realmGroups(map: MapData, game: GameData, drawn?: (id: AreaId) => boolean): Map<EmpireId, AreaId[][]> {
  const m = indexMap(map)
  const holder = (id: AreaId) => {
    const h = game.areas[id]?.heldBy
    return h && h !== 'kingdom' && game.empires[h] && isLand(m, id) && (!drawn || drawn(id)) ? h : null
  }
  const out = new Map<EmpireId, AreaId[][]>()
  const seen = new Set<AreaId>()
  for (const a of map.areas) {
    const h = holder(a.id)
    if (!h || seen.has(a.id)) continue
    const group: AreaId[] = []
    const queue = [a.id]
    seen.add(a.id)
    while (queue.length) {
      const id = queue.shift()!
      group.push(id)
      for (const n of m.neighbours.get(id) ?? []) {
        if (seen.has(n) || holder(n) !== h) continue
        if (borderBetween(m, id, n)?.wrap) continue
        seen.add(n)
        queue.push(n)
      }
    }
    out.set(h, [...(out.get(h) ?? []), group])
  }
  for (const groups of out.values()) groups.sort((x, y) => y.length - x.length)
  return out
}

/** One label per piece of each realm, placed as the header says. */
export function realmLabels(map: MapData, game: GameData, drawn?: (id: AreaId) => boolean): RealmLabel[] {
  const byId = new Map(map.areas.map((a) => [a.id, a]))
  const labels: RealmLabel[] = []
  for (const [empireId, groups] of realmGroups(map, game, drawn)) {
    for (const ids of groups) labels.push(place(empireId, game.empires[empireId].name, ids.map((id) => byId.get(id)!)))
  }
  labels.sort((a, b) => b.fontSize - a.fontSize)
  const placed: RealmLabel[] = []
  for (const l of labels) placed.push(avoid(l, placed))
  return placed
}

function place(empireId: EmpireId, name: string, areas: Area[]): RealmLabel {
  const n = areas.length
  let cx = areas.reduce((t, a) => t + a.x, 0) / n
  let cy = areas.reduce((t, a) => t + a.y, 0) / n
  if (n > 2) {
    // A centre far from every area of the piece is outside it: use its nearest area instead.
    const dist = (a: Area, x: number, y: number) => Math.hypot(a.x - x, a.y - y)
    const nearest = areas.reduce((best, a) => (dist(a, cx, cy) < dist(best, cx, cy) ? a : best))
    const spacing = areas.reduce((t, a) => t + Math.min(...areas.filter((b) => b !== a).map((b) => dist(b, a.x, a.y))), 0) / n
    if (dist(nearest, cx, cy) > spacing * 0.75) {
      cx = nearest.x
      cy = nearest.y
    }
  }
  let sxx = 0
  let syy = 0
  let sxy = 0
  for (const a of areas) {
    sxx += (a.x - cx) ** 2
    syy += (a.y - cy) ** 2
    sxy += (a.x - cx) * (a.y - cy)
  }
  let angle = n > 1 ? (0.5 * Math.atan2(2 * sxy, sxx - syy) * 180) / Math.PI : 0
  angle = Math.max(-40, Math.min(40, angle))
  const rad = (angle * Math.PI) / 180
  const along = areas.map((a) => (a.x - cx) * Math.cos(rad) + (a.y - cy) * Math.sin(rad))
  const span = Math.max(...along) - Math.min(...along)
  // A one-area piece gets a smaller label than the realm's heartland.
  const fontSize = n === 1 ? 5.5 : Math.max(6, Math.min(22, 4 + Math.sqrt(n) * 3.2))
  const length = Math.max(span * 0.9, name.length * fontSize * 0.62)
  return { empireId, name, areas: areas.map((a) => a.id), x: cx, y: cy, angle, fontSize, length }
}

/** The label's box, unrotated round its centre then bounded (enough to tell overlaps apart). */
function box(l: RealmLabel): [number, number, number, number] {
  const rad = (l.angle * Math.PI) / 180
  const hw = l.length / 2
  const hh = l.fontSize * 0.6
  const w = Math.abs(hw * Math.cos(rad)) + Math.abs(hh * Math.sin(rad))
  const h = Math.abs(hw * Math.sin(rad)) + Math.abs(hh * Math.cos(rad))
  return [l.x - w, l.y - h, l.x + w, l.y + h]
}

function overlaps(a: RealmLabel, b: RealmLabel): boolean {
  const [ax0, ay0, ax1, ay1] = box(a)
  const [bx0, by0, bx1, by1] = box(b)
  return ax0 < bx1 && bx0 < ax1 && ay0 < by1 && by0 < ay1
}

function avoid(l: RealmLabel, placed: RealmLabel[]): RealmLabel {
  const clear = (c: RealmLabel) => !placed.some((p) => overlaps(c, p))
  if (clear(l)) return l
  const rad = ((l.angle + 90) * Math.PI) / 180
  for (const k of [1, -1, 2, -2]) {
    const d = k * l.fontSize * 1.2
    const c = { ...l, x: l.x + d * Math.cos(rad), y: l.y + d * Math.sin(rad) }
    if (clear(c)) return c
  }
  const small = { ...l, fontSize: l.fontSize * 0.7, length: l.length * 0.7 }
  return clear(small) ? small : l
}
