// How likely an empire's areas are to be taken, by who stands next door and how
// strongly each is held. In Lior's own game (29 Dec 2026, room 73RJL) the Aryans
// split into two Spears here and two there beside five of the Xia's: any empire
// with two areas passed for safe, though either half fell to them in 7 to 9
// battles of 10, against 2 of 10 for the five together. So it isn't how many
// areas there are that counts, but what could be sent against each of them.

import type { Ctx } from '../../engine/context.ts'
import { areasOf, ix } from '../../engine/query.ts'
import type { AreaId, EmpireId, Step, Unit } from '../../types.ts'
import { sorted, winChance } from '../evaluate.ts'
import { bound, wayIn } from '../goals/strike.ts'

/** The odds of the strongest neighbour, and for each the share of areas taken within three turns: of empires with one area, two or three, or more. */
const ODDS = [0, 0.05, 0.2, 0.5, 0.75, 0.92, 1]
/** Counted in 82 games of the computer player with itself (29 Dec 2026, 42,000 areas). Of all that could be taken easily most were left alone, as everybody has other things to do. */
const TAKEN = {
  one: [0.1, 0.17, 0.25, 0.39, 0.48, 0.68, 0.8],
  few: [0.06, 0.11, 0.14, 0.16, 0.22, 0.26, 0.45],
  many: [0.03, 0.05, 0.08, 0.1, 0.13, 0.19, 0.32],
}
/** How many areas are few, and how many many. */
const FEW = 2.5
const MANY = 6
/** The turns those shares are for. */
const WITHIN = 3

/** The attack a rival next door could make on an area with the best odds, from all sides together, with all it has there but one that stays behind in each area. */
export interface Attack { odds: number; rival?: EmpireId; units: Unit[] }
export function attackOn(ctx: Ctx, area: AreaId, id: EmpireId): Attack {
  const m = ix(ctx)
  const { empires, units } = ctx.g
  const { owner } = empires[id]
  let most: Attack = { odds: 0, units: [] }
  const stacks = new Map<EmpireId, Map<AreaId, Unit[]>>()
  for (const near of m.neighbours.get(area) ?? []) {
    if (m.area.get(near)!.kind !== 'land') continue
    for (const u of ctx.unitsByArea?.get(near) ?? Object.values(units).filter((u) => u.area === near)) {
      if (u.empireId === 'kingdom' || !empires[u.empireId] || empires[u.empireId].owner === owner) continue
      const from = stacks.get(u.empireId) ?? new Map<AreaId, Unit[]>()
      stacks.set(u.empireId, from.set(near, [...(from.get(near) ?? []), u]))
    }
  }
  const here = ctx.unitsByArea?.get(area) ?? Object.values(units).filter((u) => u.area === area)
  for (const [rival, from] of stacks) {
    const spare = [...from].flatMap(([near, stack]) => (stack.length > 1 ? [{ near, sent: stack.slice(1).map((u) => ({ ...u, area })) }] : []))
    if (!spare.length || bound(ctx, rival, id)) continue
    // The Mitanni came to Mesopotamia from three areas with a Chariot each (Lior's game, 29 Dec 2026): each stack by itself looked harmless.
    for (const way of spare.length > 1 ? [spare, ...spare.map((x) => [x])] : [spare]) {
      const sent = way.flatMap((x) => x.sent)
      // As it will be on the rival's own Manoeuvre, a river or a crossing between them counted.
      const step = { kind: 'move', invaded: [], crossed: way.some((x) => ['river', 'arrow'].includes(wayIn(ctx, x.near, area))) ? [area] : [] } as unknown as Step
      const then: Ctx = { ...ctx, g: { ...ctx.g, step }, unitsByArea: new Map([...(ctx.unitsByArea ?? sorted(ctx).unitsByArea!), [area, [...here, ...sent]]]) }
      const odds = winChance(then, area, rival, id, empires[rival].owner)
      if (odds > most.odds) most = { odds, rival, units: sent }
    }
  }
  return most
}

/** The chance that an area is taken within the next turns, by those odds and by how many areas the empire has. */
export function falls(odds: number, areas: number, turns: number): number {
  const i = Math.max(1, ODDS.findIndex((x) => x >= odds))
  const at = (row: number[]) => row[i - 1] + ((row[i] - row[i - 1]) * (odds - ODDS[i - 1])) / (ODDS[i] - ODDS[i - 1])
  // Bit by bit from one to few to many: else one area more anywhere made the capital look half as much in danger.
  const between = (from: number, to: number) => Math.max(0, Math.min(1, (areas - from) / (to - from)))
  const share = areas < FEW ? at(TAKEN.one) + between(1, FEW) * (at(TAKEN.few) - at(TAKEN.one)) : at(TAKEN.few) + between(FEW, MANY) * (at(TAKEN.many) - at(TAKEN.few))
  return share * Math.min(1, turns / WITHIN)
}

/** Rivals come for their own homeland about twice as often (300 cases in the same games). */
const THEIRS = 2
/** An empire's own capital and homeland fall more often than its other areas (124 games, 29 Dec 2026: at odds of 92% and more 39% against 27% within three turns, of empires with many areas). */
const HEART = 1.4

/** The land areas most likely to fall, the likeliest first, each with the attack to fear most. */
export function weakest(ctx: Ctx, id: EmpireId, turns: number, most: number): { area: AreaId; chance: number; by: Attack }[] {
  const m = ix(ctx)
  const land = areasOf(ctx, id).filter((a) => m.area.get(a)!.kind === 'land')
  return land
    .map((area) => ({ area, by: attackOn(ctx, area, id) }))
    // Nobody stands beside these: what still happens to them happens to all alike.
    .filter((x) => x.by.odds > 0 || land.length === 1)
    .map(({ area, by }) => ({ area, by, chance: Math.min(0.9, falls(by.odds, land.length, turns) * (by.rival && ctx.g.empires[by.rival].homeland === area ? THEIRS : land.length > 1 && [ctx.g.empires[id].capital, ctx.g.empires[id].homeland].includes(area) ? HEART : 1)) }))
    .sort((a, b) => b.chance - a.chance)
    .slice(0, most)
}
