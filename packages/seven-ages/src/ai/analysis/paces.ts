// How far an empire can march, area by area.

import type { Ctx } from '../../engine/context.ts'
import { landCost } from '../../engine/manoeuvre.ts'
import { ix, statsOf, unitType } from '../../engine/query.ts'
import type { AreaId, Empire } from '../../types.ts'

/**
 * How many steps off each area is, two to a Manoeuvre, by the movement points of the empire's best land unit and ship and what the rules ask to enter each
 * area (engine/manoeuvre.ts `landCost`): the first area of a march is an odd step, any after it even. In 32 games only 36% of the free areas two away
 * could be marched to in one go, so land counted on was often a march further (29 Dec 2026).
 `points`: for units with so many movement points instead of its best.
 */
export function paces(ctx: Ctx, e: Empire, from: AreaId[], through: (a: AreaId) => boolean, may: (a: AreaId) => boolean, points?: number): Map<AreaId, { steps: number; via: AreaId }> {
  const m = ix(ctx)
  const land = (a: AreaId) => m.area.get(a)!.kind === 'land'
  const best = (ships: boolean) => Math.max(...Object.values(ctx.g.units).filter((u) => u.empireId === e.id && (unitType(u.type).cls === 'ship') === ships).map((u) => statsOf(u).move), 1)
  const [foot, sail] = [points ?? best(false), best(true)]
  /** The share of a march it takes to enter an area; its units are carried ashore. */
  const cost = (to: AreaId, prev: AreaId) => (!land(to) || !land(prev) ? 1 / sail : landCost(ctx, e, to, false) / foot)
  interface Stop { area: AreaId; marches: number; used: number; steps: number; via: AreaId }
  const out = new Map<AreaId, Stop>()
  const open: Stop[] = from.map((area) => ({ area, marches: 0, used: 1, steps: 0, via: area }))
  while (open.length) {
    let i = 0
    for (let k = 1; k < open.length; k++) if (open[k].marches < open[i].marches || (open[k].marches === open[i].marches && open[k].used < open[i].used)) i = k
    const [at] = open.splice(i, 1)
    if (out.has(at.area)) continue
    out.set(at.area, at)
    if (at.steps && !through(at.area)) continue
    for (const area of m.neighbours.get(at.area) ?? []) {
      if (out.has(area) || !may(area)) continue
      const c = cost(area, at.area)
      if (c > 1) continue
      const on = at.used + c <= 1 + 1e-9
      const marches = on ? at.marches : at.marches + 1
      if (marches <= 4) open.push({ area, marches, used: on ? at.used + c : c, steps: 2 * marches - (on ? 0 : 1), via: at.area })
    }
  }
  return out
}
