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
import { areaIncome, waterIncome } from '../../engine/production.ts'
import { ix } from '../../engine/query.ts'
import type { AreaId, EmpireId, PlayerId } from '../../types.ts'
import { Evaluator } from '../evaluate.ts'
import { bestStrike, bound, capacityOf, defenceAgainst, strikeOf, type Stacks } from './strike.ts'

/** A pull of this much glory makes a desire of about two thirds; more brings it closer to 1. */
const TEMPTING = 2.5
/** What each dollar an area yields adds to its pull, in glory. */
const INCOME = 0.25
/** A defence of this strength neither invites nor puts off; a thinner one does the first, a thicker one the second. */
const ORDINARY = 4

export interface Desire {
  /** From none (0) to full (1). */
  value: number
  /** Glory the rival's player would gain by the area. */
  gain: number
  /** What it would yield the rival, in dollars. */
  income: number
  /** The target the rival would rather go for, if there is one. */
  rather: AreaId | null
}

interface Target {
  gain: number
  income: number
  defence: number
  /** The chance to take it. */
  odds: number
}

/** How much a target is wanted for itself, in glory. */
const pullOf = (t: Target) => t.gain + INCOME * t.income
const promiseOf = (t: Target) => pullOf(t) * t.odds

function desireFor(t: Target, best: number): number {
  const wanted = 1 - Math.exp(-pullOf(t) / TEMPTING)
  // 1.5 for an area with no defence at all, 1 for an ordinary one, down towards a half.
  const inviting = 0.5 + ORDINARY / (ORDINARY + t.defence)
  // Down towards 0.4 where something else promises far more: it might still come here next.
  const chosen = best > promiseOf(t) ? 0.4 + (0.6 * promiseOf(t)) / best : 1
  return Math.min(1, wanted * inviting * chosen)
}

/** What each rival makes of the areas asked about, beside everything else it could reach. `me`: who is looking, and sees others' stacks only from above. */
export function desiresOf(ctx: Ctx, me: PlayerId, asked: Map<EmpireId, Set<AreaId>>, stacks: Map<EmpireId, Stacks>): (rival: EmpireId, area: AreaId) => Desire {
  const g = ctx.g
  const m = ix(ctx)
  // Under the top counter could be anything: taken to be like it.
  const units = { ...g.units }
  for (const own of stacks.values()) for (const stack of own.values()) for (const u of stack) units[u.id] = { ...u, type: stack[0].type }
  const areas = { ...g.areas }
  const seen: Ctx = { ...ctx, unitsByArea: undefined, g: { ...g, units, areas } }
  const judges = new Map<PlayerId, { ev: Evaluator; now: number }>()
  const known = new Map<string, Desire>()
  for (const [id, wanted] of asked) {
    const rival = g.empires[id]
    const own = stacks.get(id)!
    let judge = judges.get(rival.owner)
    if (!judge) {
      const ev = new Evaluator(seen, rival.owner)
      judges.set(rival.owner, (judge = { ev, now: ev.value(seen) }))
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
      const gone = Object.values(units).filter((u) => u.area === area)
      const raider = Object.values(units).find((u) => u.area === parties[0].from && u.empireId === id)!
      for (const u of gone) delete units[u.id]
      units[raider.id] = { ...raider, area }
      areas[area] = { ...g.areas[area], heldBy: id }
      const gain = Math.max(0, judge.ev.value(seen) - judge.now)
      const income = m.area.get(area)!.kind === 'land' ? areaIncome(seen, rival, area) : waterIncome(seen, rival, area)
      areas[area] = g.areas[area]
      units[raider.id] = raider
      for (const u of gone) units[u.id] = u
      targets.set(area, { gain, income, defence, odds })
    }
    const ranked = [...targets].sort(([, a], [, b]) => promiseOf(b) - promiseOf(a))
    for (const area of wanted) {
      const t = targets.get(area)
      if (!t) continue
      const other = ranked.find(([a]) => a !== area)
      const best = other ? promiseOf(other[1]) : 0
      known.set(`${id}|${area}`, { value: desireFor(t, best), gain: t.gain, income: t.income, rather: best > promiseOf(t) ? other![0] : null })
    }
  }
  return (rival, area) => known.get(`${rival}|${area}`) ?? { value: 0, gain: 0, income: 0, rather: null }
}
