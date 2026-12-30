// How much a rival empire would like to attack an area: the desire half of a
// threat (./security.ts). Four things make it (Lior, 27 Dec 2026):
//
//   - the glory its player would gain there, judged as the computer player
//     judges its own positions (../evaluate.ts), from the rival's side;
//   - how useful the area is: its income;
//   - how thinly it is defended;
//   - whether there are easier targets elsewhere: other players' land, neutral
//     kingdoms, open land, each by its pull and the chance to take it. One it
//     isn't strong enough for is no target.
//
// It is what would pay, not what a person feels like doing.

import type { Ctx } from '../../engine/context.ts'
import { ix } from '../../engine/query.ts'
import type { AreaId, EmpireId, PlayerId } from '../../types.ts'
import { Evaluator } from '../evaluate.ts'
import { Trial } from './prize.ts'
import { bestStrike, bound, capacityOf, defenceAgainst, strikeOf, type Stacks } from './strike.ts'
import { WEIGHTS } from '../weights.ts'


export interface Desire {
  /** From none (0) to full (1). */
  value: number
  /** Glory the rival's player would gain by the area. */
  gain: number
  /** What it would yield the rival, in dollars. */
  income: number
  /** The target the rival would rather go for, if there is one. */
  rather: AreaId | null
  /** What `value` would be were the area defended this strongly instead, all else as it is. */
  against: (defence: number) => number
}

interface Target {
  gain: number
  income: number
  defence: number
  /** The chance to take it. */
  odds: number
  /** What the rival could send. */
  attack: number
}

/** How much a target is wanted for itself, in glory. */
const pullOf = (t: Target) => t.gain + WEIGHTS.desireIncome * t.income
const promiseOf = (t: Target) => pullOf(t) * t.odds

function desireFor(t: Target, best: number): number {
  const wanted = 1 - Math.exp(-pullOf(t) / WEIGHTS.tempting)
  // 1.5 for an area with no defence at all, 1 for an ordinary one, down towards a half.
  const inviting = 0.5 + WEIGHTS.ordinary / (WEIGHTS.ordinary + t.defence)
  // Down towards 0.4 where something else promises far more: it might still come here next.
  const chosen = best > promiseOf(t) ? 0.4 + (0.6 * promiseOf(t)) / best : 1
  return Math.min(1, wanted * inviting * chosen)
}

/** What each rival makes of the areas asked about, beside everything else it could reach. `alone`: by `rival|area`, a defence to judge the area by instead of the one it has. `me`: who is looking, and sees others' stacks only from above. */
export function desiresOf(ctx: Ctx, me: PlayerId, asked: Map<EmpireId, Set<AreaId>>, stacks: Map<EmpireId, Stacks>, alone: ReadonlyMap<string, number> = new Map()): (rival: EmpireId, area: AreaId) => Desire {
  const g = ctx.g
  const m = ix(ctx)
  // Under the top counter could be anything: taken to be like it.
  const units = { ...g.units }
  for (const own of stacks.values()) for (const stack of own.values()) for (const u of stack) units[u.id] = { ...u, type: stack[0].type }
  const trial = new Trial(ctx, units)
  const judges = new Map<PlayerId, { ev: Evaluator; now: number }>()
  const known = new Map<string, Desire>()
  for (const [id, wanted] of asked) {
    const rival = g.empires[id]
    const own = stacks.get(id)!
    let judge = judges.get(rival.owner)
    if (!judge) {
      const ev = new Evaluator(trial.ctx, rival.owner, true)
      judges.set(rival.owner, (judge = { ev, now: ev.value(trial.ctx) }))
    }
    const targets = new Map<AreaId, Target>()
    const near = new Set([...wanted, ...[...own.keys()].flatMap((a) => m.neighbours.get(a) ?? [])])
    for (const area of near) {
      const holder = g.areas[area]?.heldBy ?? null
      const defender = holder && holder !== 'kingdom' ? g.empires[holder] : undefined
      if (own.has(area) || (defender && (defender.owner === rival.owner || bound(ctx, id, defender.id)))) continue
      const parties = strikeOf(ctx, area, own)
      if (!parties.length) continue
      const strike = bestStrike(ctx, parties, rival, defender)
      const defence = holder ? defenceAgainst(ctx, area, holder, strike, rival, me) : 0
      const odds = holder ? capacityOf(strike.attack + strike.edge - defence) : 1
      // The position with one of its units there and the defenders gone.
      const { ev, now } = judge
      const [gain, income] = trial.taking(id, area, parties[0].from, () => [Math.max(0, ev.value(trial.ctx) - now), trial.income(rival, area)])
      targets.set(area, { gain, income, defence, odds, attack: strike.attack + strike.edge })
    }
    const ranked = [...targets].sort(([, a], [, b]) => promiseOf(b) - promiseOf(a))
    for (const area of wanted) {
      const now = targets.get(area)
      if (!now) continue
      const lone = alone.get(`${id}|${area}`)
      const held = (defence: number): Target => ({ ...now, defence, odds: capacityOf(now.attack - defence) })
      const t = lone === undefined ? now : held(lone)
      const other = ranked.find(([a]) => a !== area)
      const best = other ? promiseOf(other[1]) : 0
      known.set(`${id}|${area}`, { value: desireFor(t, best), gain: t.gain, income: t.income, rather: best > promiseOf(t) ? other![0] : null, against: (defence) => desireFor(held(defence), best) })
    }
  }
  return (rival, area) => known.get(`${rival}|${area}`) ?? { value: 0, gain: 0, income: 0, rather: null, against: () => 0 }
}
