// How a disordered area can be put back in order by its own empire's actions
// (Lior, 20 Dec 2026: "the exact unit count or money that is required"), for
// the area card (./HoverCard.tsx). Artefacts that calm disorder (Great
// Pyramid, Summer Palace) and religions are left out on purpose; the Populist
// is always named, also when the empire has none (Lior, 26 Dec 2026).
//
// Both figures come from the engine itself, so the card can't drift from
// what the action will check:
// - Manoeuvre (06.029-06.031): engine/manoeuvre.ts unitsToCalm and
//   removeDisorder. Units there, plus 1 for a fort, must reach 2 + the
//   terrain's defence + the city's value (not added with a siege unit there),
//   +1 if units came across a river this Manoeuvre, +2 if they invaded from
//   the sea. Without a fort, one unit is lost to the policing: the weakest unless its player picks another.
// - Civilise (08.039): engine/civilise.ts disorderCost, the area's income
//   ignoring leaders, at least 5.
// Leader effects (Lior, 20 Dec 2026): a Populist in the area at the moment of
// removing (06.030) needs no units and loses none, so one elsewhere can be
// moved in during the Manoeuvre first; leaders never count as units; and the
// Civilise price ignores leaders, so a Populist's doubled income isn't charged.

import { disorderCost } from '../../engine/civilise.ts'
import { countsAsFort, crossingDefence, unitsToCalm } from '../../engine/manoeuvre.ts'
import { ageOfEmpire, hasLeaderIn, ix, leadersOf, unitsIn, UNIT_TYPE } from '../../engine/query.ts'
import type { Ctx } from '../../engine/context.ts'
import { terrainRow } from '../../data/terrain.ts'
import type { AreaId, EmpireId } from '../../types.ts'

export type DisorderHelp = {
  empireId: EmpireId
  /** Manoeuvre: units needed and units there (a fort counts 1). */
  need: number
  have: number
  /** What `need` is made of, e.g. ['base 2', 'hills +1', 'city +2']. */
  parts: string[]
  fort: boolean
  /** A Populist of the empire is in the area: no units needed, no policing. */
  populist: boolean
  /** The empire's Populists elsewhere, which could be moved in during a Manoeuvre. */
  populistsElsewhere: { name: string; area: AreaId }[]
  /** A Populist is in the area, so its income (doubled) is above what Civilise charges. */
  populistIncomeIgnored: boolean
  /** The empire is manoeuvring now and took the area during it: order can't be restored there this Manoeuvre (06.029). */
  takenThisManoeuvre: boolean
  /** Civilise: the price, and the empire's money now. */
  cost: number
  money: number
}

export function disorderHelp(ctx: Ctx, area: AreaId): DisorderHelp | null {
  const g = ctx.g
  const st = g.areas[area]
  const owner = st?.heldBy
  if (!st?.disordered || !owner || owner === 'kingdom') return null
  const e = g.empires[owner]
  if (!e) return null
  const def = ix(ctx).area.get(area)
  if (!def) return null
  const step = g.step
  const moving = step.kind === 'move' && step.empireId === e.id ? step : null
  const invaded = moving?.invaded ?? []
  const crossed = moving?.crossed ?? []
  const crossing = crossingDefence(area, { crossed, crossedBy: moving?.crossedBy })
  const defence = def.terrain ? terrainRow(def.terrain, ageOfEmpire(e), g.climateCollapsed).defence : 0
  const siege = unitsIn(ctx, area, e.id).some((u) => UNIT_TYPE[u.type]?.siege)
  const parts = ['base 2']
  if (defence) parts.push(`${def.terrain} +${defence}`)
  if (st.city > 0) parts.push(siege ? 'city not counted (siege unit there)' : `city +${st.city}`)
  if (crossing) parts.push(crossing > 1 ? 'river and arrow crossed +2' : 'river crossed +1')
  if (invaded.includes(area)) parts.push('invaded +2')
  return {
    empireId: e.id,
    need: unitsToCalm(ctx, e, area, invaded, crossed, moving?.crossedBy),
    have: unitsIn(ctx, area, e.id).length + (countsAsFort(ctx, e, area) ? 1 : 0),
    parts,
    fort: countsAsFort(ctx, e, area),
    populist: hasLeaderIn(ctx, e.id, 'populist', area),
    populistsElsewhere: leadersOf(ctx, e.id).filter((l) => l.types.includes('populist') && l.area !== area).map((l) => ({ name: l.named ? l.name : 'a Populist', area: l.area })),
    populistIncomeIgnored: hasLeaderIn(ctx, e.id, 'populist', area),
    takenThisManoeuvre: Boolean(moving && !moving.startControl.includes(area)),
    cost: disorderCost(ctx, e, [area]),
    money: e.money,
  }
}
