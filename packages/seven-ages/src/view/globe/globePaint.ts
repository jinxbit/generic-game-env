// What the globe shows, as colours for its areas and lines for its borders:
// the same reading of the map's props as the outlined map (../Board.tsx), so
// every map mode looks alike on both. Drawn by ./globeGl.ts.

import type { AreaId, GameData } from '../../types.ts'
import { frontierColour, HELD_SEA_LINE, KINGDOM_FILL, KINGDOM_HATCH, MOVE_COLOUR, MOVE_EDGE, MUTED_TERRAIN_FILL, RIVER_COLOUR, RIVER_EDGE, DESTINATION_COLOUR, DESTINATION_EDGE, unitColour, areaTypeColour, SHADE, TERRAIN_FILL, type MapProps } from '../Board.tsx'
import { terrainNow, turnedFrom } from '../landNow.ts'
import { homelandsOf } from '../MapPieces.tsx'
import type { Fill, LineStyle, Segment } from './globeGl.ts'
import { dot, greatCircle, ICE, narrowest, pointOf, unit, type Edge, type GlobeMesh, type Vec } from './globeMesh.ts'
import { FRONT_BED } from '../fronts.ts'
import { mixColour } from '../mixColour.ts'
import { stripesOf } from '../counterStripes.tsx'

const ICE_FILL = '#dbe7f1'
const LAKE_FILL = '#0e7490'
const FADED = '#0b1b2b'

/** Contents and the political modes colour land by who holds it. */
const byHolder = (p: MapProps) => Boolean(p.political || p.contents)

/** The empire whose realm an area is in, where the map colours realms. */
function realmOf(p: MapProps, game: GameData | undefined, id: AreaId): string | null {
  const h = byHolder(p) ? game?.areas[id]?.heldBy : null
  return h && (h === 'kingdom' || game?.empires[h]) ? h : null
}

/** Darkened while others are lit (`dimOthers`). */
const darkened = (p: MapProps, id: AreaId) => Boolean(p.dimOthers && p.selected !== id && !p.highlight?.includes(id) && !p.dimmed?.includes(id))

/** One fill per owner of the mesh. */
export function fillsOf(m: GlobeMesh, p: MapProps): Fill[] {
  const { game } = p
  const areas = new Map(p.map.areas.map((a) => [a.id, a]))
  const faded = new Set(p.fade)
  return m.owners.map((id): Fill => {
    const a = areas.get(id)
    if (!a) return { colour: id === ICE ? ICE_FILL : LAKE_FILL }
    const land = a.kind === 'land'
    const realm = realmOf(p, game, id)
    const from = turnedFrom(game, a)
    // Land that has turned (forest, fertile for an advanced empire): striped in what is printed.
    let fill: Fill = from ? { colour: TERRAIN_FILL[terrainNow(game, a)], stripes: TERRAIN_FILL[from] } : { colour: areaTypeColour(a) }
    if (land && realm === 'kingdom') fill = { colour: KINGDOM_FILL, stripes: KINGDOM_HATCH }
    else if (realm && realm !== 'kingdom') {
      const colour = unitColour(game!.empires[realm].counterSet)
      const s = stripesOf(colour)
      fill = land ? { colour: s?.under ?? colour, stripes: s?.faint, broad: Boolean(s) } : { colour: fill.colour, stripes: colour }
    } else if (land && (byHolder(p) || (p.muted && !p.tint?.[id]))) fill = { colour: MUTED_TERRAIN_FILL[terrainNow(game, a)] }
    const over = (colour: string, t: number) => (fill = { ...fill, colour: mixColour(fill.colour, colour, t), stripes: fill.stripes && mixColour(fill.stripes, colour, t) })
    if (p.tint?.[id]) over(p.tint[id], p.muted ? 0.8 : 0.55)
    const tone = p.shade?.[id]
    if (tone) over(SHADE[tone].fill, SHADE[tone].opacity)
    if (faded.has(id)) over(FADED, 0.7)
    if (darkened(p, id)) over(FADED, 0.6)
    return fill
  })
}

/** Where a planned move's line runs: over the ground, higher in the middle of each leg. */
export function movePath(m: GlobeMesh, stops: AreaId[]): Vec[] {
  const at = stops.map((id) => m.index.get(id)).filter((i) => i !== undefined).map((i) => m.spots[i].at)
  return at.slice(1).flatMap((to, i) => {
    const leg = greatCircle(at[i], to, 0.03)
    const height = Math.min(0.06, Math.acos(Math.min(1, dot(at[i], to))) * 0.12)
    return leg.slice(i ? 1 : 0).map((v, k): Vec => {
      const lift = 1 + height * Math.sin((Math.PI * (k + (i ? 1 : 0))) / (leg.length - 1))
      return [v[0] * lift, v[1] * lift, v[2] * lift]
    })
  })
}

/** Every line, in drawing order: borders, rivers and crossings, realms' frontiers, then the marks of the step being played. */
export function linesOf(m: GlobeMesh, p: MapProps): Segment[] {
  const { game, map } = p
  const out: Segment[] = []
  const kind = new Map(map.areas.map((a) => [a.id, a.kind]))
  const name = (e: Edge) => [m.owners[e.a], m.owners[e.b]] as const
  const joined = new Map(map.borders.flatMap((b) => [[`${b.a}|${b.b}`, b] as const, [`${b.b}|${b.a}`, b] as const]))
  const edge = (e: Edge, colour: string, width: number, alpha = 1, style: LineStyle = 'solid') => out.push({ a: pointOf(m, e.p), b: pointOf(m, e.q), colour, alpha, width, style, from: 0 })
  const path = (points: Vec[], colour: string, width: number, style: LineStyle = 'solid', alpha = 1) => {
    let from = 0
    for (let i = 1; i < points.length; i++) {
      const [a, b] = [points[i - 1], points[i]]
      out.push({ a, b, colour, alpha, width, style, from })
      from += Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2])
    }
  }
  const rivers: Edge[] = []
  // A line between two darkened areas is darkened with them, as on the flat maps.
  const lit = (a: AreaId, b: AreaId) => (darkened(p, a) && darkened(p, b) ? 0.3 : 1)
  for (const e of m.edges) {
    const [a, b] = name(e)
    const [ka, kb] = [kind.get(a), kind.get(b)]
    if (!ka || !kb) {
      // Round the ice and the lakes: only a coast shows.
      if (ka === 'land' || kb === 'land') edge(e, '#0b1220', 0.8, 0.5)
      continue
    }
    const border = joined.get(`${a}|${b}`)
    if (ka === 'land' && kb === 'land') edge(e, '#0b1220', 1, 0.8)
    else if (ka === 'land' || kb === 'land') edge(e, '#0b1220', 1.2, 0.9)
    // Two seas that touch here but are no neighbours in the game (the printed map's edges run through the oceans): a wall.
    else if (!border) edge(e, '#0b1220', 3.2, 0.85)
    else edge(e, '#bae6fd', 1, 0.45 * lit(a, b))
    if (border?.river) rivers.push(e)
  }
  for (const e of rivers) edge(e, RIVER_EDGE, 3.6, lit(...name(e)))
  for (const e of rivers) edge(e, RIVER_COLOUR, 2, lit(...name(e)))
  for (const b of map.borders) {
    if (!b.arrow && !b.canal) continue
    const gap = narrowest(m, b.a, b.b)
    if (gap) path(greatCircle(...gap), b.canal ? '#facc15' : '#e5e7eb', b.canal ? 3 : 2, b.canal ? 'solid' : 'dash', lit(b.a, b.b))
  }

  // Each empire's land outlined in its colour; where two meet, the line is dashed in both.
  if (game && p.outlined) {
    const holder = (id: AreaId) => {
      const h = kind.get(id) === 'land' ? game.areas[id]?.heldBy : null
      return h && h !== 'kingdom' && game.empires[h] ? unitColour(game.empires[h].counterSet) : null
    }
    const own = m.edges.flatMap((e) => {
      const [a, b] = name(e)
      const [ca, cb] = [holder(a), holder(b)]
      return (ca || cb) && !(ca && cb && game.areas[a]?.heldBy === game.areas[b]?.heldBy) ? [{ e, colours: [ca, cb].filter((c) => c !== null).map((c) => stripesOf(c)?.under ?? c) }] : []
    })
    for (const { e } of own) edge(e, FRONT_BED, 4.4)
    for (const { e, colours } of own) {
      edge(e, colours[0], 2.8)
      if (colours[1]) edge(e, colours[1], 2.8, 1, 'dash')
    }
  }
  for (const f of p.fronts ?? []) {
    const shared = m.edges.filter((e) => {
      const [a, b] = name(e)
      return (a === f.a && b === f.b) || (a === f.b && b === f.a)
    })
    const gap = shared.length ? null : narrowest(m, f.a, f.b)
    for (const [colour, width] of [[FRONT_BED, 6.5], [f.colour, 4]] as const) {
      for (const e of shared) edge(e, colour, width)
      if (gap) path(greatCircle(...gap), colour, width)
    }
    if (!f.into || (!shared.length && !gap)) continue
    const [from, to] = [f.into.area === f.a ? f.b : f.a, f.into.area].map((id) => m.spots[m.index.get(id)!].at)
    const ends: [Vec, Vec] = gap ?? [pointOf(m, shared[Math.floor(shared.length / 2)].p), pointOf(m, shared[Math.floor(shared.length / 2)].q)]
    const at = unit([ends[0][0] + ends[1][0], ends[0][1] + ends[1][1], ends[0][2] + ends[1][2]])
    const step = 0.012 / (Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]) || 1)
    const colour = stripesOf(f.into.colour)?.under ?? f.into.colour
    const tip = (k: number) => unit([at[0] + (to[0] - from[0]) * step * k, at[1] + (to[1] - from[1]) * step * k, at[2] + (to[2] - from[2]) * step * k])
    out.push({ a: at, b: tip(1.15), colour: FRONT_BED, alpha: 1, width: 20, style: 'head', from: 0 })
    out.push({ a: at, b: tip(1), colour, alpha: 1, width: 14, style: 'head', from: 0 })
  }

  if (game && byHolder(p)) {
    const sea = (id: AreaId) => kind.get(id) !== 'land'
    for (const e of m.edges) {
      const [a, b] = name(e)
      const [ra, rb] = [realmOf(p, game, a), realmOf(p, game, b)]
      if (ra === rb) continue
      for (const [id, r] of [[a, ra], [b, rb]] as const) {
        if (!r || r === 'kingdom') continue
        const colour = unitColour(game.empires[r].counterSet)
        edge(e, sea(id) ? colour : frontierColour(colour), sea(id) ? HELD_SEA_LINE : 2.6)
      }
    }
    if (p.layers?.homelands && p.political) for (const h of homelandsOf(game)) for (const e of outline(m, [h.area])) edge(e, h.colour, 2, 1, 'dash')
  }

  const together = new Set(p.mergeHighlight)
  const mark = (ids: AreaId[] | undefined, colour: string, width: number, style: LineStyle = 'solid', alpha = 1) => {
    for (const id of ids ?? []) for (const e of outline(m, [id])) edge(e, colour, width, alpha, style)
  }
  mark(p.rings?.filter((id) => id !== p.selected && !p.highlight?.includes(id)), '#f9a8d4', 1.8, 'solid', 0.75)
  mark(p.dimmed, '#9ca3af', 2)
  mark(p.highlight?.filter((id) => !together.has(id)), '#f472b6', 2.8)
  for (const e of outline(m, [...together])) edge(e, '#f472b6', 2.8)
  mark(p.picked, '#fbbf24', 3.2)
  if (p.selected) mark([p.selected], '#fbbf24', 3.2)
  if (p.destination) {
    mark([p.destination], DESTINATION_EDGE, 5.5)
    mark([p.destination], DESTINATION_COLOUR, 3)
  }

  for (const ar of p.arrows ?? []) {
    const line = movePath(m, [ar.from, ...ar.path])
    if (line.length < 2) continue
    const colour = ar.danger ? MOVE_COLOUR.danger : MOVE_COLOUR.plain
    path(line, MOVE_EDGE, 5, 'solid', 0.45)
    path(line, colour, 2.6)
    out.push({ a: line[line.length - 2], b: line[line.length - 1], colour, alpha: 1, width: 14, style: 'head', from: 0 })
  }
  return out
}

/** The outer edge of some areas taken together. */
export function outline(m: GlobeMesh, ids: AreaId[]): Edge[] {
  const set = new Set(ids.map((id) => m.index.get(id)))
  return set.size ? m.edges.filter((e) => set.has(e.a) !== set.has(e.b)) : []
}
