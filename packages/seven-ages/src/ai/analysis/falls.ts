// How likely an empire's areas are to be taken, by who stands next door and how
// strongly each is held. In Lior's own game (29 Dec 2026, room 73RJL) the Aryans
// split into two Spears here and two there beside five of the Xia's: any empire
// with two areas passed for safe, though either half fell to them in 7 to 9
// battles of 10, against 2 of 10 for the five together. So it isn't how many
// areas there are that counts, but what could be sent against each of them.

import type { Ctx } from '../../engine/context.ts'
import { landCost } from '../../engine/manoeuvre.ts'
import { areasOf, ix, statsOf, unitType } from '../../engine/query.ts'
import type { AreaId, EmpireId, Step, Unit } from '../../types.ts'
import { sorted, winChance } from '../evaluate.ts'
import { bound, wayIn } from '../goals/strike.ts'

/** The odds of the strongest neighbour, and for each the share of areas taken within three turns: of empires with one area, two or three, or more. */
const ODDS = [0, 0.05, 0.2, 0.5, 0.75, 0.92, 1]
/** Counted in 124 games of the computer player with itself (29 Dec 2026, 70,000 areas), with everybody who could come. Of all that could be taken easily most were left alone, as everybody has other things to do. */
const TAKEN = {
  one: [0.09, 0.18, 0.22, 0.31, 0.39, 0.55, 0.65],
  few: [0.08, 0.1, 0.13, 0.18, 0.23, 0.31, 0.42],
  many: [0.04, 0.06, 0.07, 0.09, 0.11, 0.15, 0.28],
}
/** How many areas are few, and how many many. */
const FEW = 2.5
const MANY = 6
/** The turns those shares are for. */
const WITHIN = 3

/** The attack a rival could make on an area with the best odds in one Manoeuvre, from all sides together, with all it has within reach but one that stays behind in each area. */
export interface Attack { odds: number; rival?: EmpireId; units: Unit[] }

/** Units that could come into an area from one other. */
interface Comers { from: AreaId; over: 'land' | 'river' | 'arrow' | 'sea'; far: boolean; units: Unit[] }

/**
 * Who could come into an area with one Manoeuvre, by rival: from next door, from two areas away as far as their movement points go over land nobody else
 * holds, and over the sea with the ships there are. Only the first were seen at first: of 30 areas lost in three games of the review (29 Dec 2026) the odds
 * had said less than half for 14, and in 7 of those nobody of the attacker's stood next door.
 */
function comersTo(ctx: Ctx, area: AreaId, id: EmpireId): Map<EmpireId, Comers[]> {
  const m = ix(ctx)
  const { empires } = ctx.g
  const { owner } = empires[id]
  const land = (a: AreaId) => m.area.get(a)!.kind === 'land'
  const here = (a: AreaId) => ctx.unitsByArea?.get(a) ?? []
  const out = new Map<EmpireId, Map<AreaId, Comers>>()
  const from = (a: AreaId): Map<EmpireId, Unit[]> => {
    const by = new Map<EmpireId, Unit[]>()
    for (const u of here(a)) if (u.empireId !== 'kingdom' && empires[u.empireId] && empires[u.empireId].owner !== owner && unitType(u.type).cls !== 'ship') by.set(u.empireId, [...(by.get(u.empireId) ?? []), u])
    return by
  }
  const join = (rival: EmpireId, x: Comers) => {
    let mine = out.get(rival)
    if (!mine) out.set(rival, (mine = new Map()))
    if (x.units.length && !mine.has(x.from)) mine.set(x.from, x)
  }
  const near = m.neighbours.get(area) ?? []
  for (const a of near) {
    if (!land(a)) continue
    for (const [rival, stack] of from(a)) join(rival, { from: a, over: wayIn(ctx, a, area), far: false, units: stack.slice(1) })
  }
  for (const a of near) {
    if (land(a)) {
      const there = ctx.g.areas[a]?.heldBy ?? here(a)[0]?.empireId
      for (const b of m.neighbours.get(a) ?? []) {
        if (b === area || !land(b)) continue
        for (const [rival, stack] of from(b)) {
          if (there && there !== rival) continue
          const cost = landCost(ctx, empires[rival], a, false) + landCost(ctx, empires[rival], area, false)
          join(rival, { from: b, over: wayIn(ctx, a, area), far: true, units: stack.slice(1).filter((u) => statsOf(u).move >= cost) })
        }
      }
      continue
    }
    // Ships in that sea, and those in a port beside it that can still come ashore.
    const ships = new Map<EmpireId, number>()
    const ports = m.neighbours.get(a) ?? []
    for (const b of [a, ...ports]) for (const u of here(b)) if (u.empireId !== 'kingdom' && empires[u.empireId]?.owner !== owner && unitType(u.type).cls === 'ship' && (b === a || statsOf(u).move >= 2)) ships.set(u.empireId, (ships.get(u.empireId) ?? 0) + 1)
    for (const b of ships.size ? ports : []) {
      if (b === area || !land(b)) continue
      for (const [rival, stack] of from(b)) {
        const places = ships.get(rival) ?? 0
        if (!places || out.get(rival)?.has(b)) continue
        const units = stack.slice(1, 1 + places)
        ships.set(rival, places - units.length)
        join(rival, { from: b, over: 'sea', far: true, units })
      }
    }
  }
  return new Map([...out].map(([rival, x]) => [rival, [...x.values()]]))
}

export function attackOn(position: Ctx, area: AreaId, id: EmpireId): Attack {
  const ctx = position.unitsByArea ? position : sorted(position)
  const { empires } = ctx.g
  let most: Attack = { odds: 0, units: [] }
  const here = ctx.unitsByArea!.get(area) ?? []
  for (const [rival, comers] of comersTo(ctx, area, id)) {
    if (!comers.length || bound(ctx, rival, id)) continue
    // The Mitanni came to Mesopotamia from three areas with a Chariot each (Lior's game, 29 Dec 2026): each stack by itself looked harmless. But a landing or a river helps the defence against all of them.
    const ways = [comers, comers.filter((x) => x.over !== 'sea'), comers.filter((x) => x.over === 'land'), comers.filter((x) => !x.far)]
    const tried = new Set<string>()
    for (const way of ways) {
      const key = way.map((x) => x.from).join()
      if (!way.length || tried.has(key)) continue
      tried.add(key)
      const sent = way.flatMap((x) => x.units.map((u) => ({ ...u, area })))
      // As it will be on the rival's own Manoeuvre, a river, a crossing or a landing between them counted.
      const crossings = (['river', 'arrow'] as const).filter((over) => way.some((x) => x.over === over))
      const step = { kind: 'move', invaded: way.some((x) => x.over === 'sea') ? [area] : [], crossed: crossings.length ? [area] : [], crossedBy: { [area]: crossings } } as unknown as Step
      const then: Ctx = { ...ctx, g: { ...ctx.g, step }, unitsByArea: new Map([...ctx.unitsByArea!, [area, [...here, ...sent]]]) }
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
/**
 * An empire's own capital and homeland fall more often than its other areas (124 games, 29 Dec 2026): a fifth more at even odds, and from 92% on nearly
 * twice as often where they hold a city of size 3 or more, or belong to a large empire.
 */
const heart = (odds: number, prize: boolean): number => 1.2 + (prize ? 0.7 : 0.2) * odds ** 3

/** The land areas most likely to fall, the likeliest first, each with the attack to fear most. */
export function weakest(ctx: Ctx, id: EmpireId, turns: number, most: number): { area: AreaId; chance: number; by: Attack }[] {
  const m = ix(ctx)
  const land = areasOf(ctx, id).filter((a) => m.area.get(a)!.kind === 'land')
  return land
    .map((area) => ({ area, by: attackOn(ctx, area, id) }))
    // Nobody stands beside these: what still happens to them happens to all alike.
    .filter((x) => x.by.odds > 0 || land.length === 1)
    .map(({ area, by }) => ({ area, by, chance: Math.min(0.9, falls(by.odds, land.length, turns) * (by.rival && ctx.g.empires[by.rival].homeland === area ? THEIRS : land.length > 1 && [ctx.g.empires[id].capital, ctx.g.empires[id].homeland].includes(area) ? heart(by.odds, (ctx.g.areas[area]?.city ?? 0) >= 3 || land.length > MANY) : 1)) }))
    .sort((a, b) => b.chance - a.chance)
    .slice(0, most)
}
