// The order the Manoeuvre planner offers destinations in (Lior, 13 Dec 2026):
// a conflict first (another empire stands there), then areas the moving
// empire doesn't hold, its own areas last; within each group as the areas lie
// on the map, left-most first, then top-most (Lior, 19 Dec 2026, as the build
// panel's area buttons: ./table/areaOrder.ts; it was the richest first).
// `destinationIncome` (the area's income to the moving empire, as Production
// would pay it) stays for whoever wants to show it.

import type { Ctx } from '../engine/context.ts'
import { ix } from '../engine/query.ts'
import { areaIncome, waterIncome } from '../engine/production.ts'
import type { AreaId, EmpireId, GameData } from '../types.ts'
import { byMapPosition } from './table/areaOrder.ts'

export type DestinationGroup = 'conflict' | 'elsewhere' | 'own'

/** The area's income to the empire if it held it; 0 where it can't tell. */
export function destinationIncome(ctx: Ctx, empireId: EmpireId, area: AreaId): number {
  const e = ctx.g.empires[empireId]
  const def = ix(ctx).area.get(area)
  if (!e || !def) return 0
  try {
    if (def.kind === 'land') return def.terrain ? areaIncome(ctx, e, area, { production: true }) : 0
    return ctx.g.lateSpecials ? waterIncome(ctx, e, area) : 0
  } catch {
    return 0
  }
}

/** Which group a destination falls in, on the planned game (`preview`): a conflict, elsewhere, or the empire's own. */
export function destinationGroup(preview: GameData, empireId: EmpireId, area: AreaId): DestinationGroup {
  if (Object.values(preview.units).some((u) => u.area === area && !u.aboard && u.empireId !== empireId)) return 'conflict'
  return preview.areas[area]?.heldBy === empireId ? 'own' : 'elsewhere'
}

const RANK: Record<DestinationGroup, number> = { conflict: 0, elsewhere: 1, own: 2 }

/**
 * Sorts destinations: conflict, elsewhere, own; in map order in each (left,
 * then top), then `tie` (negative = a first), then by name.
 */
export function orderDestinations(areas: AreaId[], opts: { ctx: Ctx; preview: GameData; empireId: EmpireId; name: (a: AreaId) => string; tie?: (a: AreaId, b: AreaId) => number }): AreaId[] {
  const { ctx, preview, empireId, name, tie } = opts
  const group = new Map(areas.map((a) => [a, RANK[destinationGroup(preview, empireId, a)]]))
  const place = new Map(byMapPosition(ctx.g.map, areas.map((id) => ({ id }))).map((a, i) => [a.id, i]))
  return [...areas].sort((a, b) => group.get(a)! - group.get(b)! || place.get(a)! - place.get(b)! || (tie ? tie(a, b) : 0) || name(a).localeCompare(name(b)))
}
