// What an army is worth on its way to a rival's best land (Lior, 1 Jan 2027, on
// a game whose strongest rival empire nobody went for: "I do think the computer
// needs to prioritize it").
//
// A rival's loss only counted once its area had fallen, and a battle more than
// one action away was never thought of: a Production beside two weakly held
// areas that paid a third of the rival's glory was worth no more than one
// anywhere else. Counting the rival's glory five times over changed no move.
// Here the army that could come there counts as it is built and as it marches,
// by the odds of its battle and how many marches it still needs.

import { sorted, type Ctx } from '../../engine/context.ts'
import { ix } from '../../engine/query.ts'
import type { AreaId, EmpireId, PlayerId } from '../../types.ts'
import { winOdds } from '../evaluate.ts'
import { lasting } from '../goals/life.ts'
import { Trial } from '../goals/prize.ts'
import { bound } from '../goals/strike.ts'
import { hostsOf, strengthBy } from './campaign.ts'

/** An area of a rival, and the glory a Harvest its owners would lose with it, each by how much it counts. */
export interface Mark { area: AreaId; holder: EmpireId; worth: number }

/** As many areas are kept in mind, and none that pays less: a place at the edge isn't worth an army. */
const MARKS = 8
const PAYS = 0.6
/** What a march that is still to come leaves of a plan, as the rival acts as well in the meantime. */
const DELAY = 0.75
/** What land of a rival counts for that only leads on to land like that, of what lies behind it. */
const LEADS_ON = 0.5
/** So many areas deep. */
const DEEP = 2

/** The land of rivals that pays them most. `hurt`: what they lose at a Harvest against the position the decision starts from. */
export function marksOf(ctx: Ctx, me: PlayerId, id: EmpireId, hurt: (then: Ctx) => number): Mark[] {
  const m = ix(ctx)
  const held = Object.entries(ctx.g.areas).flatMap(([area, { heldBy }]) =>
    heldBy && ctx.g.empires[heldBy] && ctx.g.empires[heldBy].owner !== me && m.area.get(area)?.kind === 'land' && !bound(ctx, id, heldBy) ? [{ area, holder: heldBy }] : [])
  const worth = new Map(held.map(({ area, holder }) => {
    const { ctx: trial } = new Trial(ctx)
    for (const u of ctx.unitsByArea!.get(area) ?? []) if (u.empireId === holder) delete trial.g.units[u.id]
    trial.g.areas[area].heldBy = id
    return [area, hurt(sorted(trial))]
  }))
  // The way to it leads through its own land as well: who takes one guarded area stands beside the next.
  for (let i = 0; i < DEEP; i++) {
    const behind = new Map(held.map(({ area }) => [area, LEADS_ON * Math.max(0, ...(m.neighbours.get(area) ?? []).map((b) => worth.get(b) ?? 0))]))
    for (const [area, n] of behind) if (n > worth.get(area)!) worth.set(area, n)
  }
  return held.map((x) => ({ ...x, worth: worth.get(x.area)! })).filter((x) => x.worth >= PAYS).sort((a, b) => b.worth - a.worth).slice(0, MARKS)
}

/** What the best of these areas promises an empire from where its army stands: what its owners would lose over the turns left once it is taken, by the odds. */
export function prepared(then: Ctx, id: EmpireId, marks: Mark[], turns: number): number {
  const e = then.g.empires[id]
  if (!e || !marks.length) return 0
  const ctx = sorted(then)
  const hosts = hostsOf(ctx, e)
  let most = 0
  for (const { area, holder, worth } of hosts.length ? marks : []) {
    if (ctx.g.areas[area].heldBy !== holder) continue
    strengthBy(ctx, e, hosts, area, holder).forEach(({ lead, units }, i) => {
      if (units && turns > i + 1) most = Math.max(most, worth * winOdds(lead) * DELAY ** (i + 1) * lasting(turns - i - 1))
    })
  }
  return most
}
