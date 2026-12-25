// Which coast of an isthmus a ship lies on (rules version 41, RULES.md
// AMBIG-51). Suez and Panama part two seas; without their Great Canal no ship
// gets from one to the other (06.012, 06.013). The land between borders both,
// so a ship put into Egypt from the Mediterranean could sail out into the Red
// Sea, in one move or in two. A ship in such an area therefore remembers the
// sea it came from (`Unit.coast`) and leaves only on that side while the canal
// is closed. The same goes for the land beside the canal (Yucatan, the
// rulebook's own example), which no canal ever opens: ships go by the canal.
//
// A ship built there lies on neither coast yet and may leave on either. One
// there when a running game took on these rules lies on the coast its last
// move there brought it to, from version 42 on (settleCoasts).

import type { AreaId, Empire, Unit } from '../types.ts'
import type { Ctx } from './context.ts'
import { borderBetween, isLand, isOcean, isWater, type MapIndex } from './map.ts'
import { ageOfEmpire, ix, UNIT_TYPE } from './query.ts'

export const CANAL_NAMES: Record<string, string> = { kiel: 'Kiel', panama: 'Panama', suez: 'Suez' }

/** Whether ships of this empire may sail between two seas joined by a canal (06.013, 06.026). */
export function canalOpen(ctx: Ctx, e: Empire, canal: string): boolean {
  if (ageOfEmpire(e) < 5) return false
  if (!ctx.opts.artefactEffects) return true
  return ctx.g.canals.some((c) => c.canal === canal)
}

/** Whether two seas are one or meet in open water, not only by a canal. */
function meets(m: MapIndex, x: AreaId, y: AreaId): boolean {
  const border = borderBetween(m, x, y)
  return x === y || Boolean(border && (!border.canal || border.strait))
}

/** The canal that parts two seas which a land area borders; `beside` when the area lies on the canal itself. Null when no canal parts them: they are one, meet in open water, or lie nowhere near one. */
function partedBy(m: MapIndex, land: AreaId, a: AreaId, b: AreaId): { canal: string; beside: boolean } | null {
  if (a === b) return null
  const near = m.neighbours.get(land) ?? []
  if (meets(m, a, b)) return null
  for (const c of m.border.values()) {
    if (!c.canal || c.strait) continue
    if ((meets(m, a, c.a) && meets(m, b, c.b)) || (meets(m, a, c.b) && meets(m, b, c.a))) return { canal: c.canal, beside: near.includes(c.a) && near.includes(c.b) }
  }
  return null
}

/** The sea whose coast a ship in `area` lies on, if that is known. */
export function coastOf(u: Unit, area: AreaId): AreaId | undefined {
  return u.coast?.area === area ? u.coast.sea : undefined
}

/**
 * One step of a ship lying on `coast` of `from` (if that is known): the coast
 * it lies on in `to`, or the canal that closes the way. A step from land to
 * land hugs the coast of a sea both areas face (AMBIG-27), so that sea must be
 * on the ship's side.
 */
export function coastStep(ctx: Ctx, e: Empire, from: AreaId, to: AreaId, coast: AreaId | undefined, galleys: boolean): { sea?: AreaId } | { closed: string; beside: boolean } {
  if (!ctx.g.shipsKeepCoast) return {}
  const m = ix(ctx)
  const closed = (land: AreaId, a: AreaId, b: AreaId) => {
    const parted = partedBy(m, land, a, b)
    return parted && !(parted.beside && canalOpen(ctx, e, parted.canal)) ? { closed: parted.canal, beside: parted.beside } : null
  }
  if (!isLand(m, from)) return isLand(m, to) ? { sea: from } : {}
  if (!isLand(m, to)) return (coast && closed(from, coast, to)) || {}
  const shared = (m.neighbours.get(from) ?? []).filter((w) => isWater(m, w) && !(galleys && isOcean(m, w)) && (m.neighbours.get(to) ?? []).includes(w))
  const ways = coast ? shared.filter((w) => !closed(from, coast, w)) : shared
  if (coast && shared.length && !ways.length) return closed(from, coast, shared[0])!
  // Both sides are open to it (from an area where its coast isn't known): it still isn't.
  return ways.length && !ways.some((w) => partedBy(m, to, ways[0], w)) ? { sea: ways[0] } : {}
}

/** Puts a ship that has arrived in its area on the coast of `sea`. Kept only where it matters: in an area whose seas a canal parts. */
export function setCoast(ctx: Ctx, u: Unit, sea: AreaId | undefined): void {
  const m = ix(ctx)
  if (sea && isLand(m, u.area) && (m.neighbours.get(u.area) ?? []).some((w) => isWater(m, w) && partedBy(m, u.area, sea, w))) u.coast = { area: u.area, sea }
  else delete u.coast
}

/**
 * A running game takes on version 42: each ship already in an area whose seas
 * a canal parts, with no coast yet, is put on the one it came to. The chronicle's movement
 * events say where each move started and ended, not the seas between, so the
 * coast is the one nearer to its start over open water. A ship with no such
 * move (built there) keeps its choice.
 */
export function settleCoasts(ctx: Ctx): void {
  for (const u of Object.values(ctx.g.units)) if (UNIT_TYPE[u.type]?.cls === 'ship' && !coastOf(u, u.area)) setCoast(ctx, u, arrivedFrom(ctx, u, u.area, ctx.g.chronicle.length))
}

/** The sea by which a ship came into `area`, from its last movement there before the chronicle's event `before`; undefined when that can't be told. */
function arrivedFrom(ctx: Ctx, u: Unit, area: AreaId, before: number): AreaId | undefined {
  const m = ix(ctx)
  const seasOf = (a: AreaId) => (m.neighbours.get(a) ?? []).filter((w) => isWater(m, w))
  if (!isLand(m, area)) return undefined
  for (let i = before - 1; i >= 0; i--) {
    const event = ctx.g.chronicle[i]
    if (event.kind !== 'movement') continue
    const moves = (event.data?.moves ?? []) as { from: AreaId; to: AreaId; unitIds?: string[] }[]
    const last = moves.filter((x) => x.unitIds?.includes(u.id)).pop()
    if (!last) continue
    if (last.to !== area) return undefined
    // Out from the start over open water, until a sea of `area` is reached.
    const seas = seasOf(area)
    const seen = new Set(isLand(m, last.from) ? seasOf(last.from) : [last.from])
    let edge = [...seen]
    while (edge.length) {
      const reached = edge.filter((w) => seas.includes(w))
      if (reached.length) {
        if (!reached.some((w) => partedBy(m, area, reached[0], w))) return reached[0]
        // It started between the same two seas: the coast it lay on there.
        const sea = arrivedFrom(ctx, u, last.from, i)
        return sea && reached.includes(sea) ? sea : undefined
      }
      edge = edge.flatMap((w) => (m.neighbours.get(w) ?? []).filter((n) => isWater(m, n) && meets(m, w, n) && !seen.has(n)))
      for (const w of edge) seen.add(w)
    }
    return undefined
  }
  return undefined
}
