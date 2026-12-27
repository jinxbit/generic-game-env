// Where the player's empires could be struck, by whom, with what capacity and
// what desire: what the security goal (./security.ts) judges, and what counts
// against an empire's life (./life.ts).

import type { Ctx } from '../../engine/context.ts'
import { stackOf } from '../../engine/query.ts'
import type { AreaId, EmpireId, PlayerId } from '../../types.ts'
import { winOdds, type Evaluator } from '../evaluate.ts'
import { desiresOf, type Desire } from './desire.ts'
import { WEIGHTS } from '../weights.ts'
import type { Change } from './life.ts'
import { Trial } from './prize.ts'
import { bestStrike, bound, capacityOf, defenceAgainst, stacksOf, strikeOf, type Strike } from './strike.ts'

/** A force weaker than this is not worth a look: one just short of the defence is, since moving units away could let it in. */
const REMOTE = -5

/** One rival empire's strike at one area. */
export interface Danger {
  area: AreaId
  empireId: EmpireId
  rival: EmpireId
  strike: Strike
  /** With what comes on top of its units. */
  attack: number
  defence: number
  /** From 0 to 1, as is `desire.value`. */
  capacity: number
  desire: Desire
  /** What the empire would lose with the area, and the glory it would miss over its life for it (`Life.worth`). */
  change: Change
  loss: number
}

/** What a danger weighs, one a little short of the defence included. */
export const nearness = (d: Danger) => winOdds(d.attack - d.defence) * d.desire.value * d.loss

/** Every strike a rival could make at the player's empires, the cost still to be told. */
export function dangersOf(ctx: Ctx, me: PlayerId, ev: Evaluator, rates: ReadonlyMap<EmpireId, number>): Danger[] {
  const { empires } = ctx.g
  const stacks = stacksOf(ctx)
  const found: Omit<Danger, 'desire' | 'loss' | 'change'>[] = []
  for (const own of Object.values(empires).filter((e) => e.owner === me)) {
    for (const area of stacks.get(own.id)?.keys() ?? []) {
      if (ctx.g.areas[area]?.heldBy !== own.id) continue
      for (const rival of Object.values(empires)) {
        if (rival.owner === me || !stacks.has(rival.id) || bound(ctx, own.id, rival.id)) continue
        const parties = strikeOf(ctx, area, stacks.get(rival.id)!)
        if (!parties.length) continue
        const strike = bestStrike(ctx, parties, rival, own)
        const attack = strike.attack + strike.edge
        const defence = defenceAgainst(ctx, area, own.id, strike, rival, me)
        if (attack - defence >= REMOTE) found.push({ area, empireId: own.id, rival: rival.id, strike, attack, defence, capacity: capacityOf(attack - defence) })
      }
    }
  }
  const asked = new Map<EmpireId, Set<AreaId>>()
  for (const d of found) asked.set(d.rival, (asked.get(d.rival) ?? new Set()).add(d.area))
  const desire = desiresOf(ctx, me, asked, stacks)
  const trial = new Trial(ctx)
  const losses = new Map([...new Set(found.map((d) => d.area))].map((area) => [area, lossOf(ctx, trial, area, ev, rates)]))
  return found.map((d) => ({ ...d, desire: desire(d.rival, d.area), change: losses.get(d.area)!, loss: 0 }))
}

/** What an empire would be without an area of its own and all who stand in it. */
function lossOf(ctx: Ctx, trial: Trial, area: AreaId, ev: Evaluator, rates: ReadonlyMap<EmpireId, number>): Change {
  const e = ctx.g.empires[ctx.g.areas[area].heldBy as EmpireId]
  const left = trial.without(area, () => ev.harvest(trial.ctx).get(e.id) ?? 0)
  const units = stackOf(ctx.g, area, e.id).length
  const leaders = Object.values(ctx.g.leaders).filter((l) => l.area === area && l.empireId === e.id).length
  return { glory: left - (rates.get(e.id) ?? 0), income: -trial.income(e, area), means: -(units * WEIGHTS.unit + leaders * WEIGHTS.leader + (e.capital === area ? WEIGHTS.capital : 0)) * ev.early() }
}
