// The order the Manoeuvre planner offers destinations in (Lior, 13 Dec 2026):
// a conflict first (another empire stands there), then areas the moving
// empire doesn't hold, its own areas last; within each group the richest
// first — the area's income to the moving empire, as Production would pay it
// (land: ../engine/production.ts areaIncome; sea and ocean only where they
// pay at all, rules version 10) — then the caller's tie-break, then the name.

import type { Ctx } from '../engine/context.ts'
import { ix } from '../engine/query.ts'
import { areaIncome, waterIncome } from '../engine/production.ts'
import type { AreaId, EmpireId, GameData } from '../types.ts'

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
 * Sorts destinations: conflict, elsewhere, own; richest first in each; then
 * `tie` (negative = a first), then by name.
 */
export function orderDestinations(areas: AreaId[], opts: { ctx: Ctx; preview: GameData; empireId: EmpireId; name: (a: AreaId) => string; tie?: (a: AreaId, b: AreaId) => number }): AreaId[] {
  const { ctx, preview, empireId, name, tie } = opts
  const group = new Map(areas.map((a) => [a, RANK[destinationGroup(preview, empireId, a)]]))
  const income = new Map(areas.map((a) => [a, destinationIncome(ctx, empireId, a)]))
  return [...areas].sort((a, b) => group.get(a)! - group.get(b)! || income.get(b)! - income.get(a)! || (tie ? tie(a, b) : 0) || name(a).localeCompare(name(b)))
}
