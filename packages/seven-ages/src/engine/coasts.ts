// Which coast of an isthmus a ship lies on (rules version 41, RULES.md
// AMBIG-51). Suez and Panama part two seas; without their Great Canal no ship
// gets from one to the other (06.012, 06.013). The land between borders both,
// so a ship put into Egypt from the Mediterranean could sail out into the Red
// Sea, in one move or in two. A ship in such an area therefore remembers the
// sea it came from (`Unit.coast`) and leaves only on that side while the canal
// is closed. The same goes for the land beside the canal (Yucatan, the
// rulebook's own example), which no canal ever opens: ships go by the canal.
//
// A ship built there, or one there before these rules, lies on neither coast
// yet and may leave on either.

import type { AreaId, Empire, Unit } from '../types.ts'
import type { Ctx } from './context.ts'
import { borderBetween, isLand, isOcean, isWater, type MapIndex } from './map.ts'
import { ageOfEmpire, ix } from './query.ts'

export const CANAL_NAMES: Record<string, string> = { kiel: 'Kiel', panama: 'Panama', suez: 'Suez' }

/** Whether ships of this empire may sail between two seas joined by a canal (06.013, 06.026). */
export function canalOpen(ctx: Ctx, e: Empire, canal: string): boolean {
  if (ageOfEmpire(e) < 5) return false
  if (!ctx.opts.artefactEffects) return true
  return ctx.g.canals.some((c) => c.canal === canal)
}

/** The canal that parts two seas which a land area borders; `beside` when the area lies on the canal itself. Null when no canal parts them: they are one, meet in open water, or lie nowhere near one. */
function partedBy(m: MapIndex, land: AreaId, a: AreaId, b: AreaId): { canal: string; beside: boolean } | null {
  if (a === b) return null
  const near = m.neighbours.get(land) ?? []
  const meets = (x: AreaId, y: AreaId) => {
    const border = borderBetween(m, x, y)
    return x === y || Boolean(border && (!border.canal || border.strait))
  }
  if (meets(a, b)) return null
  for (const c of m.border.values()) {
    if (!c.canal || c.strait) continue
    if ((meets(a, c.a) && meets(b, c.b)) || (meets(a, c.b) && meets(b, c.a))) return { canal: c.canal, beside: near.includes(c.a) && near.includes(c.b) }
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
