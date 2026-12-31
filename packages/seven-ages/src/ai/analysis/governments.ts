// What a government is worth to an empire by how it lives (Lior, 30 Dec 2026: "They provide benefits but also have draw backs - and in a way are a longer
// term solution to different situations, that also require adjustment to the play style"). Two parts:
//
// - What changes the way it plays is in the forecast itself (./potential.ts), which looks for the best turns ahead under the government it has: an Autocracy
//   builds without upkeep and gains less from new land and trades; a Democracy pays for each area it takes from an empire; a Capitalist is paid for trades it wins
//   and grows its cities two steps at a time. So each government is judged by the play that suits it, and once it is there the empire plays that way.
// - What comes to it whatever it does is here, by what it did in the last turns, as far as that tells, and by what empires do on average.
//
// All of it only with WEIGHTS.govern.

import { hasEffect, isBarbarian, ix, leadersOf, leaderNumber } from '../../engine/query.ts'
import { productionOutlook } from '../../engine/production.ts'
import type { Ctx } from '../../engine/context.ts'
import type { Empire, EmpireId } from '../../types.ts'

/** Glory a Harvest that went with money coming in, for each of the turns left (./potential.ts `footing`), and turns left at the start of the games it was measured in. */
export const INCOME = 0.006
export const MEASURED = 13
/** Glory over the turns left that one money a turn brings. */
const moneyPays = (turns: number): number => turns * Math.min(turns, MEASURED) * INCOME

/**
 * What a leader more goes with, in glory a Harvest: 471 games of five computer players, 55,000 empire turns, among empires with as many units and areas, as
 * advanced, as rich and as well paid at the last Harvest (30 Dec 2026: 0.06 ± 0.015 over three Harvests, 0.065 ± 0.017 over five).
 */
const A_LEADER = 0.06

/** What an empire does in a turn on average from age 2 on: two games played to the end, 1,244 empire turns (30 Dec 2026). */
const USUAL = { taken: 0.25, fallen: 0.25, units: 0.45, won: 0.08 }
/** Money a Democracy would have saved in a turn, for each area an empire lost: half of what it spent on units in that turn and the next. */
const SAVED = 1.3
/** Turns looked back on, and for how many the average counts beside them. */
const LOOKED_BACK = 6
const AVERAGE = 3

export type Habits = typeof USUAL
/** What an empire does in a turn, by its last ones: areas it takes from other players' empires, areas it loses to them, units it loses in battle, trades others start with it that it wins. */
export function habits(ctx: Ctx, id: EmpireId): Habits {
  const { g } = ctx
  const e = g.empires[id]
  const from = Math.max(e.startedTurn, g.turn - LOOKED_BACK)
  const n: Habits = { taken: 0, fallen: 0, units: 0, won: 0 }
  const others = (x: EmpireId | undefined) => x !== undefined && g.empires[x]?.owner !== e.owner
  for (let i = g.chronicle.length - 1; i >= 0 && g.chronicle[i].turn >= from; i--) {
    const { kind, empires = [], areas = [], data } = g.chronicle[i]
    if (!empires.includes(id)) continue
    if (kind === 'battle') {
      const { winner, losses } = data as { winner?: string; losses?: { active: number; defender: number } }
      const attacks = empires[0] === id
      n.units += (attacks ? losses?.active : losses?.defender) ?? 0
      if (winner !== 'active' || ix(ctx).area.get(areas[0])?.kind !== 'land') continue
      if (!attacks) n.fallen++
      else if (others(empires[1])) n.taken++
    } else if (kind === 'trade' && empires[0] !== id && data?.winner === id) n.won++
  }
  const turns = g.turn - from + 1
  for (const k of Object.keys(n) as (keyof Habits)[]) n[k] = (n[k] + AVERAGE * USUAL[k]) / (turns + AVERAGE)
  return n
}

/** What a Democracy pays, in glory, for an area it takes from this empire: nothing if it had to defend itself against it in this turn or the last (06.069). */
export const conquestPrice = (ctx: Ctx, e: Empire, from: EmpireId | 'kingdom' | null | undefined): number =>
  !from || from === 'kingdom' || from === e.id || !hasEffect(ctx, e.id, 'democracy') || e.defendedAgainst.some((x) => x.empireId === from && x.turn >= ctx.g.turn - 1) ? 0 : 1

/**
 * What an empire's government brings it or costs it over the turns left, beside what the forecast sees. `foreseen`: the turns the forecast plays, in which
 * a Democracy's conquests are counted one by one.
 */
export function governmentPays(ctx: Ctx, id: EmpireId, turns: number, foreseen: number): number {
  const e = ctx.g.empires[id]
  const has = (x: string) => hasEffect(ctx, id, x)
  if (has('autocracy')) return autocracyPays(ctx, id, turns)
  if (has('democracy')) {
    const does = habits(ctx, id)
    // One more leader only helps an empire that has used up the places it had.
    const leader = leadersOf(ctx, id).length >= leaderNumber(ctx, e) - 1 ? A_LEADER * turns : 0
    // A conqueror goes on conquering: what it has done so far counts for the turns no plan reaches.
    return leader + moneyPays(turns) * SAVED * does.fallen - Math.max(0, Math.min(turns, MEASURED) - foreseen) * does.taken
  }
  if (has('capitalism')) return habits(ctx, id).won * turns
  if (has('socialism')) return moneyPays(turns) * habits(ctx, id).units
  return 0
}

/**
 * What Autocracy brings an empire or costs it, by how it lives: it halves the income and saves the upkeep. An empire whose upkeep eats all it earns can grow
 * again by it, but barbarians pay none anyway: 14 of 19 empires that could have done without took it up all the same, for the 1 glory (30 Dec 2026), as an
 * empire's income counts for nothing by itself once it is settled. What it brings counts as far as more income was seen to matter (`footing`), what it costs in full.
 */
export function autocracyPays(ctx: Ctx, id: EmpireId, turns: number): number {
  const e = ctx.g.empires[id]
  if (!e.cardArtefacts.includes('autocracy')) return 0
  const net = (at: Ctx) => {
    const { income, upkeep } = productionOutlook(at, at.g.empires[id])
    return income.total - upkeep
  }
  const seen = (x: number) => Math.max(-3, Math.min(x, 12))
  const [now, without] = [net(ctx), net({ ...ctx, g: { ...ctx.g, empires: { ...ctx.g.empires, [id]: { ...e, cardArtefacts: e.cardArtefacts.filter((x) => x !== 'autocracy') } } } })]
  return moneyPays(turns) * (now >= without ? seen(now) - seen(without) : now - without)
}

/** Whether an empire pays for the units it builds, turn after turn. */
export const paysUpkeep = (ctx: Ctx, e: Empire, govern: boolean): boolean => !isBarbarian(ctx, e) && !(govern && hasEffect(ctx, e.id, 'autocracy'))
