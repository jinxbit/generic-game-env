// "Units cost half", on an empire's card (./EmpiresPanel.tsx) and in its
// tooltip (./EmpireTip.tsx), with why and until when (Lior, 26 Dec 2026: "Can
// this be indicated on the empire card?", after a Democracy's cheap units
// looked like a mistake). On a phone it stands on the folded card too: it
// matters while actions are chosen, and there is no hover there, so the reason
// is in the line itself. The engine decides what halves (`costHalvingReasons`).
//
// The game keeps the turn a Democracy lost an area, not which area: that is
// read from the battles told in the chronicle, and left out when they don't
// settle it.

import type { Ctx } from '../../engine/context.ts'
import { costHalvingReasons, type CostHalving } from '../../engine/production.ts'
import type { AreaId, Empire } from '../../types.ts'
import type { Table } from './context.ts'

/** The areas the empire lost to other players' empires in the turn its Democracy counts from: the battles there it lost as the defender. */
export function areasLost(ctx: Ctx, e: Empire): AreaId[] {
  const lost = ctx.g.chronicle.flatMap((x) => {
    if (x.turn !== e.lostAreaTurn || x.kind !== 'battle' || x.data?.winner !== 'active') return []
    const [winner, defender] = x.empires ?? []
    const by = ctx.g.empires[winner]
    return defender === e.id && by && by.owner !== e.owner ? (x.areas ?? []) : []
  })
  return [...new Set(lost)]
}

/** One reason in words, with how long it lasts. */
function reasonText(t: Table, ctx: Ctx, e: Empire, why: CostHalving): string {
  if (why === 'worldWar') return 'World war, while it lasts'
  if (why === 'patrieEnDanger') return 'Patrie en Danger, this Production only'
  const areas = areasLost(ctx, e).map((a) => t.areaName(a))
  const lost = areas.length ? areas.join(', ').replace(/, ([^,]*)$/, ' and $1') : 'an area'
  return `Democracy that lost ${lost} in turn ${e.lostAreaTurn}, until the end of turn ${e.lostAreaTurn + 1}`
}

/** "Units cost half: Democracy that lost Argentina in turn 35, until the end of turn 36". Nothing at full price. */
export function HalfPriceLine({ t, e, className = '' }: { t: Table; e: Empire; className?: string }) {
  const why = costHalvingReasons(t.viewCtx, e)
  if (!why.length) return null
  return (
    <div className={`text-neutral-400 ${className}`} aria-label="Unit prices">
      <strong className="text-emerald-300">Units cost {why.length > 1 ? 'a quarter' : 'half'}</strong>: {why.map((x) => reasonText(t, t.viewCtx, e, x)).join('; ')}
    </div>
  )
}
