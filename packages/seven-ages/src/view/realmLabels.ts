// Where the Political map writes each empire's name: once on every separate
// piece of its realm, not once at the average of everything it holds (which
// for a scattered empire lands in some other empire's land, or at sea).
//
// A piece is a connected group of the empire's land areas: two areas join
// when they share a land border or a crossing arrow (a strait). Areas joined
// only by sea are separate pieces, and so are areas that meet only round the
// edge of the map (a `wrap` border, drawn apart). Seas an empire holds are
// tinted but never named. Kingdom land (held by no empire) is treated as one
// more realm, named "Neutral" (Lior, 17 Dec 2026).
//
// With the areas' outlines (the CE map's shapes), a label is fitted inside its
// own piece: candidate positions (the piece's centre and its areas' centres)
// and angles (the piece's long axis, level, and ±25°/±40°) are tried; along
// each, the label is centred on the piece's interior chord, and its font is
// the largest (up to a cap by the piece's size, down to a minimum) whose
// whole text box stays inside the piece. A name too long even at the minimum
// is shortened to its first word ("Celts, Gauls" → "Celts", at any slant;
// never clipped mid-word); if even that won't fit, the piece goes unnamed (its
// hover card still says whose it is).
// Labels are then placed biggest piece first, each taking its best candidate
// that overlaps no label already placed (rotated boxes), shrinking before
// giving up; one that fits nowhere is dropped.
//
// Without outlines (a map drawn from area centres only) each label sits at
// its piece's centre, snapped to the nearest of its own areas when the centre
// falls outside the piece (a ring- or C-shaped realm), laid along the piece's
// longest axis (±40° of level), sized by the piece's size, and nudged (then
// shrunk) off labels already placed, biggest first.
//
// The same placing names other groupings too: the Religion map writes each
// faith's name across each connected group of land it colours (`Grouping`;
// Lior, 20 Dec 2026: "show the religion text on the map, like the empire
// name"). There the label's `empireId` is the group's key, the faith.

import { borderBetween, indexMap, isLand } from '../engine/map.ts'
import type { AreaId, EmpireId, GameData, MapData } from '../types.ts'

type Area = MapData['areas'][number]

/** What the Political map calls kingdom land. */
export const NEUTRAL_NAME = 'Neutral'

/** A realm's name: its empire's, or Neutral for the kingdoms. */
function realmName(game: GameData, holder: EmpireId): string {
  return holder === 'kingdom' ? NEUTRAL_NAME : game.empires[holder].name
}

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

/** Another way to group land than by holder: each land area's key (null: unnamed), and the name written for a key. */
export interface Grouping {
  keyOf: (id: AreaId) => string | null
  nameOf: (key: string) => string
}

/** Each empire's land areas, and the kingdoms' (under 'kingdom'), in connected groups (see the header) — or the land grouped by `by`. Largest group first. */
export function realmGroups(map: MapData, game: GameData, drawn?: (id: AreaId) => boolean, by?: Grouping): Map<EmpireId, AreaId[][]> {
  const m = indexMap(map)
  const holder = (id: AreaId) => {
    const h = by ? by.keyOf(id) : game.areas[id]?.heldBy
    return h && (by || h === 'kingdom' || game.empires[h]) && isLand(m, id) && (!drawn || drawn(id)) ? h : null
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

/** One label per piece of each realm, placed as the header says. `shapes`: the areas' outlines (SVG path data), when the map has them. */
export function realmLabels(map: MapData, game: GameData, drawn?: (id: AreaId) => boolean, shapes?: Record<AreaId, string>, by?: Grouping): RealmLabel[] {
  const byId = new Map(map.areas.map((a) => [a.id, a]))
  if (shapes) return fittedLabels(map, game, drawn, shapes, by)
  const labels: RealmLabel[] = []
  for (const [empireId, groups] of realmGroups(map, game, drawn, by)) {
    for (const ids of groups) labels.push(place(empireId, by ? by.nameOf(empireId) : realmName(game, empireId), ids.map((id) => byId.get(id)!)))
  }
  labels.sort((a, b) => b.fontSize - a.fontSize)
  const placed: RealmLabel[] = []
  for (const l of labels) placed.push(avoid(l, placed))
  return placed
}

// ------------------------------------------------------------ fitted (outlined maps)

/** Smallest font a realm name is drawn at, in map units. */
export const MIN_FONT = 3
/** Uppercase bold serif: width of one character per unit of font size. */
const CHAR = 0.72

interface Poly {
  pts: number[]
  x0: number
  y0: number
  x1: number
  y1: number
}

const SHAPE_CACHE = new WeakMap<Record<AreaId, string>, Map<AreaId, Poly[]>>()
const FIT_CACHE = new WeakMap<Record<AreaId, string>, Map<string, Candidate[]>>()

/** An SVG path of straight segments ("M x y x y … Z", one subpath per M) as polygons. */
export function parseShape(d: string): Poly[] {
  const out: Poly[] = []
  for (const part of d.split(/M/i)) {
    const nums = part.match(/-?\d*\.?\d+(?:e-?\d+)?/gi)?.map(Number) ?? []
    if (nums.length < 6) continue
    const pts = nums.slice(0, nums.length - (nums.length % 2))
    let x0 = Infinity
    let y0 = Infinity
    let x1 = -Infinity
    let y1 = -Infinity
    for (let i = 0; i < pts.length; i += 2) {
      x0 = Math.min(x0, pts[i])
      x1 = Math.max(x1, pts[i])
      y0 = Math.min(y0, pts[i + 1])
      y1 = Math.max(y1, pts[i + 1])
    }
    out.push({ pts, x0, y0, x1, y1 })
  }
  return out
}

function polysOf(shapes: Record<AreaId, string>, id: AreaId): Poly[] {
  let cache = SHAPE_CACHE.get(shapes)
  if (!cache) SHAPE_CACHE.set(shapes, (cache = new Map()))
  let p = cache.get(id)
  if (!p) cache.set(id, (p = shapes[id] ? parseShape(shapes[id]) : []))
  return p
}

function insidePoly(p: Poly, x: number, y: number): boolean {
  if (x < p.x0 || x > p.x1 || y < p.y0 || y > p.y1) return false
  const v = p.pts
  let inside = false
  for (let i = 0, j = v.length - 2; i < v.length; j = i, i += 2) {
    const xi = v[i]
    const yi = v[i + 1]
    const xj = v[j]
    const yj = v[j + 1]
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside
  }
  return inside
}

/** Whether a point is inside the piece (any of its areas' outlines). */
type Inside = (x: number, y: number) => boolean

function insideOf(polys: Poly[]): Inside {
  return (x, y) => polys.some((p) => insidePoly(p, x, y))
}

/** The largest font in [MIN_FONT, cap] at which `chars` characters, centred at (x, y) along `angle`, stay inside; null if none. */
function fitFont(inside: Inside, x: number, y: number, angle: number, chars: number, cap: number): number | null {
  const rad = (angle * Math.PI) / 180
  const ux = Math.cos(rad)
  const uy = Math.sin(rad)
  const fits = (f: number) => {
    const half = (chars * f * CHAR) / 2
    const hh = f * 0.42
    for (let i = 0; i <= 8; i++) {
      const t = -half + (i / 8) * 2 * half
      for (const o of [-hh, 0, hh]) if (!inside(x + t * ux - o * uy, y + t * uy + o * ux)) return false
    }
    return true
  }
  if (!fits(MIN_FONT)) return null
  if (fits(cap)) return cap
  let lo = MIN_FONT
  let hi = cap
  for (let k = 0; k < 7; k++) {
    const mid = (lo + hi) / 2
    if (fits(mid)) lo = mid
    else hi = mid
  }
  return lo
}

/** The midpoint of the piece's interior chord through (x, y) along `angle` (null if (x, y) is outside). */
function chordMid(inside: Inside, x: number, y: number, angle: number): [number, number] | null {
  if (!inside(x, y)) return null
  const rad = (angle * Math.PI) / 180
  const ux = Math.cos(rad)
  const uy = Math.sin(rad)
  const reach = (dir: number) => {
    let t = 0
    while (t < 400 && inside(x + (t + 1) * dir * ux, y + (t + 1) * dir * uy)) t += 1
    return t
  }
  const fwd = reach(1)
  const back = reach(-1)
  const m = (fwd - back) / 2
  return [x + m * ux, y + m * uy]
}

/**
 * Shorter forms of a name, longest first: only its first word ("Celts, Gauls"
 * → "Celts", "Beaker People" → "Beaker"). Never a clipped word: "BEA", "ETR",
 * "SYRA" on small pieces looked broken (Lior, 17 Dec 2026), so a piece too
 * small for a whole word goes unnamed.
 */
export function shortNames(name: string): string[] {
  const first = name.split(/[,\s]+/).filter(Boolean)[0] ?? name
  return first.length < name.length && first.length >= 3 ? [first] : []
}

/** A label's text box as four corners. */
function corners(l: RealmLabel): [number, number][] {
  const rad = (l.angle * Math.PI) / 180
  const ux = Math.cos(rad)
  const uy = Math.sin(rad)
  const hw = l.length / 2 + l.fontSize * 0.2
  const hh = l.fontSize * 0.55
  return [
    [l.x - hw * ux + hh * uy, l.y - hw * uy - hh * ux],
    [l.x + hw * ux + hh * uy, l.y + hw * uy - hh * ux],
    [l.x + hw * ux - hh * uy, l.y + hw * uy + hh * ux],
    [l.x - hw * ux - hh * uy, l.y - hw * uy + hh * ux],
  ]
}

/** Whether two labels' (rotated) boxes overlap: separating-axis test. */
export function labelsOverlap(a: RealmLabel, b: RealmLabel): boolean {
  const ca = corners(a)
  const cb = corners(b)
  for (const poly of [ca, cb]) {
    for (let i = 0; i < 2; i++) {
      const [x0, y0] = poly[i]
      const [x1, y1] = poly[i + 1]
      const nx = y0 - y1
      const ny = x1 - x0
      const pa = ca.map(([x, y]) => x * nx + y * ny)
      const pb = cb.map(([x, y]) => x * nx + y * ny)
      if (Math.max(...pa) <= Math.min(...pb) || Math.max(...pb) <= Math.min(...pa)) return false
    }
  }
  return true
}

interface Candidate {
  label: RealmLabel
  inside: Inside
  chars: number
}

/** Every placement a piece's label could take inside the piece, best (biggest) first. */
export function candidates(empireId: EmpireId, fullName: string, areas: Area[], polys: Poly[]): Candidate[] {
  const inside = insideOf(polys)
  const n = areas.length
  const cx = areas.reduce((t, a) => t + a.x, 0) / n
  const cy = areas.reduce((t, a) => t + a.y, 0) / n
  let sxx = 0
  let syy = 0
  let sxy = 0
  for (const a of areas) {
    sxx += (a.x - cx) ** 2
    syy += (a.y - cy) ** 2
    sxy += (a.x - cx) * (a.y - cy)
  }
  const axis = n > 1 ? Math.max(-40, Math.min(40, (0.5 * Math.atan2(2 * sxy, sxx - syy) * 180) / Math.PI)) : 0
  const base = [...new Set([Math.round(axis), 0, -25, 25, -40, 40, -60, 60])]
  // A small piece the usual angles miss (a thin island) may take any slant.
  const wide = [...base, -15, 15, -50, 50, -75, 75]
  const near = [...areas].sort((a, b) => Math.hypot(a.x - cx, a.y - cy) - Math.hypot(b.x - cx, b.y - cy)).slice(0, 6)
  // Also the middle of each of the piece's biggest outlines: an area's marked centre can sit on its edge (or off a thin island).
  const big = [...polys].sort((a, b) => (b.x1 - b.x0) * (b.y1 - b.y0) - (a.x1 - a.x0) * (a.y1 - a.y0)).slice(0, 4)
  const centres: [number, number][] = [[cx, cy], ...near.map((a): [number, number] => [a.x, a.y]), ...big.map((p): [number, number] => [(p.x0 + p.x1) / 2, (p.y0 + p.y1) / 2])]
  const cap = n === 1 ? 7 : Math.max(7, Math.min(22, 4 + Math.sqrt(n) * 3.2))
  const ids = areas.map((a) => a.id)
  const names = [fullName, ...shortNames(fullName)]
  for (const [name, angles] of [...names.map((x) => [x, base] as const), [names[names.length - 1], wide] as const] as const) {
    const out: Candidate[] = []
    for (const angle of angles) {
      for (const [x0, y0] of centres) {
        const mid = chordMid(inside, x0, y0, angle)
        if (!mid) continue
        const f = fitFont(inside, mid[0], mid[1], angle, name.length, cap)
        if (f === null) continue
        out.push({ inside, chars: name.length, label: { empireId, name, areas: ids, x: mid[0], y: mid[1], angle, fontSize: f, length: name.length * f * CHAR } })
      }
    }
    if (out.length) {
      // Bigger first; at equal size, the long axis, then level.
      const rank = (c: Candidate) => c.label.fontSize + (c.label.angle === Math.round(axis) ? 0.3 : 0) + (c.label.angle === 0 ? 0.2 : 0)
      return out.sort((a, b) => rank(b) - rank(a))
    }
  }
  return []
}

function fittedLabels(map: MapData, game: GameData, drawn: ((id: AreaId) => boolean) | undefined, shapes: Record<AreaId, string>, by?: Grouping): RealmLabel[] {
  const byId = new Map(map.areas.map((a) => [a.id, a]))
  const pieces: { size: number; options: Candidate[] }[] = []
  for (const [empireId, groups] of realmGroups(map, game, drawn, by)) {
    for (const ids of groups) {
      const polys = () => ids.flatMap((id) => polysOf(shapes, id))
      // A piece's candidates depend only on its areas and name: cached, so a redraw after an action that moves no border is cheap.
      const name = by ? by.nameOf(empireId) : realmName(game, empireId)
      const key = `${name}|${[...ids].sort().join(',')}`
      let cache = FIT_CACHE.get(shapes)
      if (!cache) FIT_CACHE.set(shapes, (cache = new Map()))
      let options = cache.get(key)
      if (!options) {
        if (cache.size > 2000) cache.clear()
        cache.set(key, (options = candidates(empireId, name, ids.map((id) => byId.get(id)!), polys())))
      }
      pieces.push({ size: ids.length, options: options.map((c) => ({ ...c, label: { ...c.label, empireId } })) })
    }
  }
  pieces.sort((a, b) => b.size - a.size || (b.options[0]?.label.fontSize ?? 0) - (a.options[0]?.label.fontSize ?? 0))
  const placed: RealmLabel[] = []
  for (const p of pieces) {
    const clear = (l: RealmLabel) => !placed.some((q) => labelsOverlap(l, q))
    let chosen: RealmLabel | null = null
    for (const c of p.options) {
      for (let f = c.label.fontSize; f >= MIN_FONT - 1e-9; f = f > MIN_FONT ? Math.max(MIN_FONT, f * 0.85) : MIN_FONT - 1) {
        const l = { ...c.label, fontSize: f, length: c.chars * f * CHAR }
        if (clear(l)) {
          chosen = l
          break
        }
      }
      if (chosen) break
    }
    if (chosen) placed.push(chosen)
  }
  return placed
}

// ------------------------------------------------------------ from area centres (maps without outlines)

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
