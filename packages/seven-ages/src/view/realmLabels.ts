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
// own piece: points all over the piece and angles (its long axis, level, and
// slants up to ±60°) are tried, and the best is where the name has the most
// room to grow round its centre, less for a slant and for lying far from the
// middle of the piece's land. So a name sits in the broad part of its realm
// and clear of its borders, not pushed against one (Lior, 21 Dec 2026: "the
// empire names are still often in the wrong place"). It is drawn at most at a
// cap by the piece's size, with a margin. A name too long even at the minimum
// is shortened to its first word ("Celts, Gauls" → "Celts", at any slant;
// never clipped mid-word); if even that won't fit, the piece goes unnamed (its
// hover card still says whose it is).
// Labels are then placed biggest piece first, each taking its best candidate
// that overlaps no label already placed (rotated boxes), shrinking before
// giving up; one that fits nowhere is dropped.
//
// The grid map (grid/GridMap.tsx) names its realms and faiths the same way, with
// the markers on its tiles kept free of the names (`Fit.taken`), and both
// smaller (`Fit.minFont`) and larger ones (`Fit.grow`) allowed.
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
// name"), and the Zones map each continent's or region's (table/zones.tsx).
// There the label's `empireId` is the group's key, the faith or the zone.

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

/** How names are fitted into outlines, where it differs from the printed map. */
export interface Fit {
  /** A box in an area that a name keeps out of: x0, y0, x1, y1. */
  taken?: Record<AreaId, Box>
  /** The smallest font, in place of MIN_FONT. */
  minFont?: number
  /** How much larger than on the printed map a name may grow with its piece's size. */
  grow?: number
}
export type Box = [number, number, number, number]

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
export function realmLabels(map: MapData, game: GameData, drawn?: (id: AreaId) => boolean, shapes?: Record<AreaId, string>, by?: Grouping, fit?: Fit): RealmLabel[] {
  const byId = new Map(map.areas.map((a) => [a.id, a]))
  if (shapes) return fittedLabels(map, game, drawn, shapes, by, fit)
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

/** Whether a point is inside the piece. */
type Inside = (x: number, y: number) => boolean

/** A piece as a bitmap: quick to ask "is this inside?", with its land's middle and long axis. */
interface Raster {
  inside: Inside
  /** Points spread over the piece. */
  points: [number, number][]
  cx: number
  cy: number
  /** The long axis, in degrees, within ±40. */
  axis: number
  /** The piece's spread round its middle (standard deviation, both ways). */
  spread: number
}

/** About how many points of a piece are tried as a label's centre. */
const POINTS = 220

/** `taken`: boxes left out of the piece. */
export function rasterOf(polys: Poly[], taken: Box[] = []): Raster | null {
  if (!polys.length) return null
  const x0 = Math.min(...polys.map((p) => p.x0))
  const y0 = Math.min(...polys.map((p) => p.y0))
  const spanX = Math.max(...polys.map((p) => p.x1)) - x0
  const spanY = Math.max(...polys.map((p) => p.y1)) - y0
  const cell = Math.max(spanX, spanY) < 100 ? 0.5 : 1
  const w = Math.ceil(spanX / cell) + 1
  const h = Math.ceil(spanY / cell) + 1
  const raw = new Uint8Array(w * h)
  for (const { pts: v } of polys) {
    for (let r = 0; r < h; r++) {
      const y = y0 + (r + 0.5) * cell
      const cross: number[] = []
      for (let i = 0, j = v.length - 2; i < v.length; j = i, i += 2) if (v[i + 1] > y !== v[j + 1] > y) cross.push(v[i] + ((v[j] - v[i]) * (y - v[i + 1])) / (v[j + 1] - v[i + 1]))
      cross.sort((a, b) => a - b)
      for (let k = 0; k + 1 < cross.length; k += 2) for (let c = Math.max(0, Math.ceil((cross[k] - x0) / cell - 0.5)); c < w && x0 + (c + 0.5) * cell < cross[k + 1]; c++) raw[r * w + c] = 1
    }
  }
  // Two areas' traced outlines can leave a hairline between them: land on both sides closes it.
  const bits = raw.slice()
  for (let r = 1; r < h - 1; r++) for (let c = 1; c < w - 1; c++) if ((raw[r * w + c - 1] && raw[r * w + c + 1]) || (raw[(r - 1) * w + c] && raw[(r + 1) * w + c])) bits[r * w + c] = 1
  for (const [bx0, by0, bx1, by1] of taken)
    for (let r = Math.max(0, Math.floor((by0 - y0) / cell)); r < h && y0 + r * cell < by1; r++) for (let c = Math.max(0, Math.floor((bx0 - x0) / cell)); c < w && x0 + c * cell < bx1; c++) bits[r * w + c] = 0
  let n = 0
  let sx = 0
  let sy = 0
  let sxx = 0
  let syy = 0
  let sxy = 0
  for (let r = 0; r < h; r++)
    for (let c = 0; c < w; c++) {
      if (!bits[r * w + c]) continue
      n++
      sx += c
      sy += r
      sxx += c * c
      syy += r * r
      sxy += c * r
    }
  if (!n) return null
  const mx = sx / n
  const my = sy / n
  const vx = sxx / n - mx * mx
  const vy = syy / n - my * my
  const step = Math.max(1, Math.round(Math.sqrt(n / POINTS)))
  const points: [number, number][] = []
  for (let r = step >> 1; r < h; r += step) for (let c = step >> 1; c < w; c += step) if (bits[r * w + c]) points.push([x0 + (c + 0.5) * cell, y0 + (r + 0.5) * cell])
  return {
    inside: (x, y) => {
      const c = Math.floor((x - x0) / cell)
      const r = Math.floor((y - y0) / cell)
      return c >= 0 && r >= 0 && c < w && r < h && bits[r * w + c] === 1
    },
    points,
    cx: x0 + (mx + 0.5) * cell,
    cy: y0 + (my + 0.5) * cell,
    axis: Math.max(-40, Math.min(40, (0.5 * Math.atan2(2 * (sxy / n - mx * my), vx - vy) * 180) / Math.PI)),
    spread: Math.max(1, Math.sqrt(vx + vy) * cell),
  }
}

/** The largest font in [min, cap] at which `chars` characters, centred at (x, y) along `angle`, stay inside; null if none. */
function fitFont(inside: Inside, x: number, y: number, angle: number, chars: number, cap: number, min: number): number | null {
  const rad = (angle * Math.PI) / 180
  const ux = Math.cos(rad)
  const uy = Math.sin(rad)
  const fits = (f: number) => {
    const half = (chars * f * CHAR) / 2
    const hh = f * 0.42
    // Close enough together that no inlet or lake slips between two samples.
    const steps = Math.max(8, Math.ceil(half))
    for (let i = 0; i <= steps; i++) {
      const t = -half + (i / steps) * 2 * half
      for (const o of [-hh, 0, hh]) if (!inside(x + t * ux - o * uy, y + t * uy + o * ux)) return false
    }
    return true
  }
  if (!fits(min)) return null
  if (fits(cap)) return cap
  let lo = min
  let hi = cap
  for (let k = 0; k < 6; k++) {
    const mid = (lo + hi) / 2
    if (fits(mid)) lo = mid
    else hi = mid
  }
  return lo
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
  chars: number
}

/** The share of the room round a label it fills: the rest is margin to the borders. */
const FILL = 0.88
/** How many of a piece's best placements are kept, for when a bigger piece's label is in the way. */
const KEEP = 40

/** The placements a piece's label could take inside the piece, best first (see the header). */
export function candidates(empireId: EmpireId, fullName: string, areas: Area[], polys: Poly[], taken: Box[] = [], minFont = MIN_FONT, grow = 1): Candidate[] {
  const piece = rasterOf(polys, taken)
  if (!piece) return []
  const n = areas.length
  const base = [...new Set([Math.round(piece.axis), 0, -15, 15, -25, 25, -40, 40, -60, 60])]
  // A small piece the usual angles miss (a thin island) may take any slant.
  const wide = [...base, -50, 50, -75, 75]
  const cap = grow * (n === 1 ? 7 : Math.max(7, Math.min(22, 4 + Math.sqrt(n) * 3.2)))
  const ids = areas.map((a) => a.id)
  const names = [fullName, ...shortNames(fullName)]
  for (const [name, angles] of [...names.map((x) => [x, base] as const), [names[names.length - 1], wide] as const]) {
    const out: { score: number; c: Candidate }[] = []
    for (const angle of angles) {
      // Level reads best: a slant has to earn its place with more room.
      const slant = 1 - Math.abs(angle) / 200
      for (const [x, y] of piece.points) {
        const room = fitFont(piece.inside, x, y, angle, name.length, cap * 1.6, minFont)
        if (room === null) continue
        const off = Math.hypot(x - piece.cx, y - piece.cy) / piece.spread
        const fontSize = Math.max(minFont, Math.min(cap, room * FILL))
        out.push({ score: room * slant * (1 - 0.15 * Math.min(2, off)), c: { chars: name.length, label: { empireId, name, areas: ids, x, y, angle, fontSize, length: name.length * fontSize * CHAR } } })
      }
    }
    if (out.length) return out.sort((a, b) => b.score - a.score).slice(0, KEEP).map((o) => o.c)
  }
  return []
}

function fittedLabels(map: MapData, game: GameData, drawn: ((id: AreaId) => boolean) | undefined, shapes: Record<AreaId, string>, by?: Grouping, { taken = {}, minFont = MIN_FONT, grow = 1 }: Fit = {}): RealmLabel[] {
  const byId = new Map(map.areas.map((a) => [a.id, a]))
  const pieces: { size: number; options: Candidate[] }[] = []
  for (const [empireId, groups] of realmGroups(map, game, drawn, by)) {
    for (const ids of groups) {
      const polys = () => ids.flatMap((id) => polysOf(shapes, id))
      // A piece's candidates depend only on its areas, their taken boxes and its name: cached, so a redraw after an action that moves no border is cheap.
      const name = by ? by.nameOf(empireId) : realmName(game, empireId)
      const key = `${minFont}|${grow}|${name}|${[...ids].sort().map((id) => (taken[id] ? `${id}@${taken[id].join(' ')}` : id)).join(',')}`
      let cache = FIT_CACHE.get(shapes)
      if (!cache) FIT_CACHE.set(shapes, (cache = new Map()))
      let options = cache.get(key)
      if (!options) {
        if (cache.size > 2000) cache.clear()
        cache.set(key, (options = candidates(empireId, name, ids.map((id) => byId.get(id)!), polys(), ids.flatMap((id) => (taken[id] ? [taken[id]] : [])), minFont, grow)))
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
      for (let f = c.label.fontSize; f >= minFont - 1e-9; f = f > minFont ? Math.max(minFont, f * 0.85) : minFont - 1) {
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
