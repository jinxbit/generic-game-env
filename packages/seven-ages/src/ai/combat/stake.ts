// What a battle is about, in ordinary units: how much more an area is worth to
// the computer player than what is lost for it. Asked of the same judge as
// every other choice (../evaluate.ts): the map with the area won, with it
// lost, and with fewer units.

import { unitsIn, statsOf } from '../../engine/query.ts'
import type { Ctx } from '../../engine/context.ts'
import type { Conflict, EmpireId, PlayerId, UnitId } from '../../types.ts'
import { Evaluator } from '../evaluate.ts'
import { WEIGHTS } from '../weights.ts'
import { worthOfUnit } from './read.ts'

/** Where the judge can't tell, such as for a kingdom's side. */
export const USUAL = 3
const [LEAST, MOST] = [0.5, 12]
/** Glory a unit counts for at the least, also on the last turns. */
const FLOOR = 0.15

export function stakeOf(ctx: Ctx, c: Conflict, me: PlayerId): number {
  const side = c.active.player === me && c.active.empireId !== 'kingdom' ? c.active : c.defender
  const other = side === c.active ? c.defender : c.active
  if (side.empireId === 'kingdom' || ctx.g.empires[side.empireId]?.owner !== me) return USUAL
  const [own, theirs] = [unitsIn(ctx, c.area, side.empireId), unitsIn(ctx, c.area, other.empireId)]
  // Without the goals: they change little here, and asking them takes thirty times as long.
  const ev = new Evaluator(ctx, me)
  const value = (gone: UnitId[], holder: EmpireId | 'kingdom') => {
    const units = { ...ctx.g.units }
    for (const id of gone) delete units[id]
    return ev.value({ ...ctx, unitsByArea: undefined, g: { ...ctx.g, units, areas: { ...ctx.g.areas, [c.area]: { ...ctx.g.areas[c.area], heldBy: holder } } } })
  }
  const ids = (units: typeof own) => units.map((u) => u.id)
  const worth = (units: typeof own) => units.reduce((n, u) => n + worthOfUnit(statsOf(u)), 0)
  // With a single unit of the winner's there it is the area that counts; the units are weighed by themselves (./model.ts).
  const [first, ...rest] = own
  const alone = value([...ids(theirs), ...ids(rest)], side.empireId)
  const lost = value([...ids(own), ...ids(theirs.slice(1))], other.empireId)
  // What the rest add shows what a unit is worth to it, all together: one more or less can tip a place in a glory category, or nothing at all.
  const unit = Math.max(FLOOR, rest.length ? (value(ids(theirs), side.empireId) - alone) / worth(rest) : WEIGHTS.unit * ev.early())
  return Math.min(MOST, Math.max(LEAST, (alone - lost) / unit - worth([first])))
}
