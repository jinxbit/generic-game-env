// What an empire could attack with its next Manoeuvre, and with how much, as
// another player at the table would estimate it: the capacity half of a threat
// (./security.ts), and what its desire chooses among (./desire.ts).
//
// It counts units next to the area, faster ones two areas away over open land,
// and those a ship beside the area could carry, one staying behind in each area
// they'd leave; not events or new builds. Stacks are seen as a player sees
// them: the top counter and the height.

import type { Ctx } from '../../engine/context.ts'
import { allied, ix, stackOf, statsOf, unitType } from '../../engine/query.ts'
import type { AreaId, EmpireId, Unit } from '../../types.ts'
import { strengthOf } from '../evaluate.ts'

/** Units standing in one area that could join a strike. */
export interface Party {
  from: AreaId
  /** How many could go, one staying behind. */
  units: number
  strength: number
}

/** An empire's stacks by area, the top counter first. */
export type Stacks = Map<AreaId, Unit[]>

const isShip = (u: Unit) => unitType(u.type).cls === 'ship'

/** The stacks of each empire, counted once. */
export function stacksOf(ctx: Ctx): Map<EmpireId, Stacks> {
  const out = new Map<EmpireId, Stacks>()
  for (const u of Object.values(ctx.g.units)) {
    if (u.empireId === 'kingdom') continue
    let areas = out.get(u.empireId)
    if (!areas) out.set(u.empireId, (areas = new Map()))
    if (!areas.has(u.area)) areas.set(u.area, stackOf(ctx.g, u.area, u.empireId))
  }
  return out
}

/** The units an empire could send into an area with one Manoeuvre. */
export function strikeOf(ctx: Ctx, area: AreaId, stacks: Stacks): Party[] {
  const m = ix(ctx)
  const near = m.neighbours.get(area) ?? []
  const land = (a: AreaId) => m.area.get(a)!.kind === 'land'
  const parties = new Map<AreaId, Party>()
  // What stands under the top counter is taken to be like it, as another player would have to.
  const join = (from: AreaId, limit = Infinity) => {
    const stack = stacks.get(from)
    if (!stack || stack.length < 2 || from === area || parties.has(from)) return 0
    const units = Math.min(stack.length - 1, limit)
    if (units > 0) parties.set(from, { from, units, strength: strengthOf(Array<Unit>(units).fill(stack[0])) })
    return units
  }
  if (!land(area)) {
    for (const a of near) if (!land(a) && stacks.has(a)) join(a)
    return [...parties.values()]
  }
  const marches = (a: AreaId) => land(a) && Boolean(stacks.get(a)) && !isShip(stacks.get(a)![0])
  for (const a of near) if (marches(a)) join(a)
  // Two areas in a movement, over land nobody else holds.
  for (const a of near) {
    const holder = ctx.g.areas[a]?.heldBy
    if (!land(a) || (holder && !stacks.has(a))) continue
    for (const b of m.neighbours.get(a) ?? []) if (marches(b) && statsOf(stacks.get(b)![0]).move >= 2) join(b)
  }
  // Across the water, as many as there are ships to carry them.
  for (const sea of near) {
    if (land(sea)) continue
    let ships = stacks.get(sea)?.length ?? 0
    for (const b of m.neighbours.get(sea) ?? []) if (ships > 0 && marches(b)) ships -= join(b, ships)
  }
  return [...parties.values()]
}

/** Whether a peace treaty or an alliance keeps two empires from attacking each other. */
export function bound(ctx: Ctx, a: EmpireId, b: EmpireId): boolean {
  return allied(ctx, a, b) || ctx.g.peaceTreaties.some((t) => (t.a === a && t.b === b) || (t.a === b && t.b === a))
}
