// How likely an empire's areas are to be taken, by who stands next door and how
// strongly each is held. In Lior's own game (29 Dec 2026, room 73RJL) the Aryans
// split into two Spears here and two there beside five of the Xia's: any empire
// with two areas passed for safe, though either half fell to them in 7 to 9
// battles of 10, against 2 of 10 for the five together. So it isn't how many
// areas there are that counts, but what could be sent against each of them.

import type { Ctx } from '../../engine/context.ts'
import { landCost } from '../../engine/manoeuvre.ts'
import { productionOutlook, unitCost } from '../../engine/production.ts'
import { isOcean } from '../../engine/map.ts'
import { areasOf, hasEffect, ix, specialsOf, statsOf, unitType } from '../../engine/query.ts'
import type { ActionKind, AreaId, Empire, EmpireId, PlayerId, Step, Unit } from '../../types.ts'
import { sorted, winChance } from '../evaluate.ts'
import { faithGlory } from '../goals/sources.ts'
import { bound, wayIn } from '../goals/strike.ts'
import { WEIGHTS } from '../weights.ts'
import { newcomers } from './newcomers.ts'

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
 * holds, and over the sea with the ships there are, which fight on a coast as well. Only the first were seen at first: of 30 areas lost in three games of the review (29 Dec 2026) the odds
 * had said less than half for 14, and in 7 of those nobody of the attacker's stood next door.
 */
function comersTo(ctx: Ctx, area: AreaId, id: EmpireId, farther = false): Map<EmpireId, Comers[]> {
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
  /** Without the one that stays: the weakest. */
  const free = (stack: Unit[]) => [...stack].sort((a, b) => statsOf(b).front - statsOf(a).front || statsOf(b).support - statsOf(a).support).slice(0, -1)
  /** Those three areas away, through `b` and `a`: 27 of 299 homelands that fell in 118 games went to somebody not seen at all, many of them from there (31 Dec 2026). */
  const riders = (a: AreaId, b: AreaId, there: EmpireId | 'kingdom' | null | undefined) => {
    const between = ctx.g.areas[b]?.heldBy ?? here(b)[0]?.empireId
    for (const c of m.neighbours.get(b) ?? []) {
      if (c === area || c === a || !land(c) || near.includes(c)) continue
      for (const [rival, stack] of from(c)) {
        if ((there && there !== rival) || (between && between !== rival) || out.get(rival)?.has(c)) continue
        const cost = landCost(ctx, empires[rival], b, false) + landCost(ctx, empires[rival], a, false) + landCost(ctx, empires[rival], area, false)
        join(rival, { from: c, over: wayIn(ctx, a, area), far: true, units: free(stack).filter((u) => statsOf(u).move >= cost) })
      }
    }
  }
  const near = m.neighbours.get(area) ?? []
  for (const a of near) {
    if (!land(a)) continue
    for (const [rival, stack] of from(a)) join(rival, { from: a, over: wayIn(ctx, a, area), far: false, units: free(stack) })
  }
  if (WEIGHTS.afar) for (const a of near) {
    if (land(a)) {
      const there = ctx.g.areas[a]?.heldBy ?? here(a)[0]?.empireId
      for (const b of m.neighbours.get(a) ?? []) {
        if (b === area || !land(b)) continue
        for (const [rival, stack] of from(b)) {
          if (there && there !== rival) continue
          const cost = landCost(ctx, empires[rival], a, false) + landCost(ctx, empires[rival], area, false)
          join(rival, { from: b, over: wayIn(ctx, a, area), far: true, units: free(stack).filter((u) => statsOf(u).move >= cost) })
        }
        if (farther) riders(a, b, there)
      }
      continue
    }
    // Ships in that sea, and those in a port beside it that can still come ashore: they fight there themselves, and carry a unit each.
    const ships = new Map<EmpireId, number>()
    const ports = m.neighbours.get(a) ?? []
    for (const b of [a, ...ports]) {
      const fleets = new Map<EmpireId, Unit[]>()
      for (const u of here(b)) if (u.empireId !== 'kingdom' && empires[u.empireId]?.owner !== owner && unitType(u.type).cls === 'ship' && (b === a || (b !== area && statsOf(u).move >= 2))) fleets.set(u.empireId, [...(fleets.get(u.empireId) ?? []), u])
      for (const [rival, fleet] of fleets) {
        // One stays where the port would be left empty.
        const able = b !== a && !here(b).some((u) => u.empireId === rival && unitType(u.type).cls !== 'ship') ? fleet.slice(1) : fleet
        ships.set(rival, (ships.get(rival) ?? 0) + able.length)
        join(rival, { from: `${b}~` as AreaId, over: 'sea', far: true, units: able })
      }
    }
    for (const b of ships.size ? ports : []) {
      if (b === area || !land(b)) continue
      for (const [rival, stack] of from(b)) {
        const places = ships.get(rival) ?? 0
        if (!places || out.get(rival)?.has(b)) continue
        const units = free(stack).slice(0, places)
        ships.set(rival, places - units.length)
        join(rival, { from: b, over: 'sea', far: true, units })
      }
    }
  }
  if (WEIGHTS.afar && farther) for (const { sea, steps } of seaWays(ctx, area)) {
    for (const b of [sea, ...(m.neighbours.get(sea) ?? []).filter((x) => x !== area && land(x))]) {
      const port = b !== sea
      const fleets = new Map<EmpireId, Unit[]>()
      for (const u of here(b)) {
        if (u.empireId === 'kingdom' || !empires[u.empireId] || empires[u.empireId].owner === owner || unitType(u.type).cls !== 'ship') continue
        const way = steps[oceanGoing(ctx, empires[u.empireId], u) ? 'open' : 'coastal'] + (port ? 1 : 0)
        // Those that sail through one sea at most were seen above.
        if (way > (port ? 2 : 1) && statsOf(u).move >= way) fleets.set(u.empireId, [...(fleets.get(u.empireId) ?? []), u])
      }
      for (const [rival, fleet] of fleets) {
        if (out.get(rival)?.has(`${b}~` as AreaId)) continue
        const ashore = port ? here(b).filter((u) => u.empireId === rival && unitType(u.type).cls !== 'ship') : []
        const able = port && !ashore.length ? fleet.slice(1) : fleet
        join(rival, { from: `${b}~` as AreaId, over: 'sea', far: true, units: able })
        // They take along who stands in the port with them.
        if (ashore.length > 1 && !out.get(rival)?.has(b)) join(rival, { from: b, over: 'sea', far: true, units: free(ashore).slice(0, able.length) })
      }
    }
  }
  return new Map([...out].map(([rival, x]) => [rival, [...x.values()]]))
}

/** Movement points it takes a ship to come ashore from a sea: by any seas, and without the oceans, closed to Galleys and to whoever has no Rutters. */
interface SeaWay { sea: AreaId; steps: { open: number; coastal: number } }
/** No ship moves further than this. */
const SAILS = 5
const SEA_WAYS = new WeakMap<object, Map<AreaId, SeaWay[]>>()
/**
 * The seas an area can be reached from in one Manoeuvre. Only ships in the sea next to it counted at first: Rome sent off four of its five Spears, 0% in
 * danger as the forecast had it, and three Galleys from Egypt took it the same turn (31 Dec 2026).
 */
function seaWays(ctx: Ctx, area: AreaId): SeaWay[] {
  const m = ix(ctx)
  let known = SEA_WAYS.get(m)
  if (!known) SEA_WAYS.set(m, (known = new Map()))
  let ways = known.get(area)
  if (!ways) {
    const far = (closed: (a: AreaId) => boolean) => {
      const at = new Map<AreaId, number>()
      let rim = [area]
      for (let n = 1; n <= SAILS && rim.length; n++) {
        rim = [...new Set(rim.flatMap((a) => m.neighbours.get(a) ?? []))].filter((b) => m.area.get(b)!.kind !== 'land' && !at.has(b) && !closed(b))
        for (const b of rim) at.set(b, n)
      }
      return at
    }
    const [open, coastal] = [far(() => false), far((a) => isOcean(m, a))]
    known.set(area, (ways = [...open].map(([sea, n]) => ({ sea, steps: { open: n, coastal: coastal.get(sea) ?? Infinity } }))))
  }
  return ways
}
/** Whether a ship may enter oceans (06.014), as ../../engine/manoeuvre.ts has it. */
export const oceanGoing = (ctx: Ctx, e: Empire, ship: Unit): boolean => (!ctx.opts.artefactEffects || hasEffect(ctx, e.id, 'rutters')) && (!unitType(ship.type).galley || Boolean(specialsOf(ctx, e).galleysInOcean))

/** What each empire has to spend at its next Production, roughly, while its own lot stays as it is. */
const SPARE = new WeakMap<object, number>()
/** Units a rival could still buy next door with its money before it marches: copies of the strongest it has there. */
function hired(ctx: Ctx, rival: EmpireId, from: AreaId): Unit[] {
  const best = (ctx.unitsByArea!.get(from) ?? []).filter((u) => u.empireId === rival && unitType(u.type).cls !== 'ship').sort((a, b) => statsOf(b).front - statsOf(a).front)[0]
  if (!best) return []
  const spare = SPARE.get(ctx.g.empires[rival]) ?? productionOutlook(ctx, ctx.g.empires[rival]).remaining
  SPARE.set(ctx.g.empires[rival], spare)
  const n = Math.min(HIRED, Math.floor(spare / Math.max(1, unitCost(ctx, ctx.g.empires[rival], unitType(best.type), from))))
  return n > 0 ? Array.from({ length: n }, (_, i) => ({ ...best, id: `${best.id}+${i}` })) : []
}
/** How many of them at most. */
const HIRED = 3
/**
 * How much of the odds with those bought units counts. In the 124 games areas that looked safe (under 5%), but not once the neighbour had spent its money
 * (50% or more), fell in 12 cases of 100 within three turns, against 5 of those safe either way; capitals and homelands in 18 against 6. That is
 * less than where the units stand there already. The Sumerians lost Mesopotamia that way to two units bought the turn before (review, 29 Dec 2026).
 */
const ARMING = 0.4

/**
 * How much of the odds counts that only units from further off give: riders from three areas away and ships from more than one sea (`WEIGHTS.farther`). Of
 * capitals and homelands that nobody nearer could take (under 25%) 7 of 100 fell within three turns, 10 where those from further off had 50 to 90%, 17 where
 * they had more, against 36 where units nearby had. Other areas fell no more often for it, 4 of 100 against 3 (45,000 areas in 18 games, 31 Dec 2026).
 */
const FARTHER = 0.3

/** The attack to fear most on an area; with `arming`, once the rivals have spent their money next door. */
export function attackOn(position: Ctx, area: AreaId, id: EmpireId, arming = false): Attack {
  const ctx = position.unitsByArea ? position : sorted(position)
  const near = attackBy(ctx, area, id, arming, false)
  const e = ctx.g.empires[id]
  if (!WEIGHTS.farther || !WEIGHTS.afar || (e.capital !== area && e.homeland !== area)) return near
  const far = attackBy(ctx, area, id, arming, true)
  return far.odds > near.odds ? { ...(near.odds >= FARTHER * far.odds ? near : far), odds: near.odds + FARTHER * (far.odds - near.odds) } : near
}

function attackBy(ctx: Ctx, area: AreaId, id: EmpireId, arming: boolean, farther: boolean): Attack {
  const { empires } = ctx.g
  let most: Attack = { odds: 0, units: [] }
  const here = ctx.unitsByArea!.get(area) ?? []
  for (const [rival, comers] of comersTo(ctx, area, id, farther)) {
    if (bound(ctx, rival, id)) continue
    const next = arming ? comers.find((x) => !x.far) : undefined
    if (next) next.units = [...next.units, ...hired(ctx, rival, next.from)]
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
  if (WEIGHTS.onward) for (const x of marchOn(ctx, area, id)) if (x.odds > most.odds) most = x
  return most
}

/**
 * Attacks of units with a Strategist, who march, fight and march again (06.074): into an area next door that somebody holds and from there into this one. A
 * capital behind an area with a lone unit can fall to one Manoeuvre, and the danger had been told by the first march alone (30 Dec 2026). One stays in the area between, and of those who fought there one is lost for every two it was held by.
 */
function marchOn(ctx: Ctx, area: AreaId, id: EmpireId): Attack[] {
  const m = ix(ctx)
  const { empires } = ctx.g
  const here = ctx.unitsByArea!.get(area) ?? []
  const out: Attack[] = []
  const tried = new Set<string>()
  for (const l of Object.values(ctx.g.leaders)) {
    const rival = empires[l.empireId]
    const from = l.area
    if (!rival || rival.owner === empires[id].owner || !from || from === area || !l.types.includes('strategist') || tried.has(`${rival.id}|${from}`) || bound(ctx, rival.id, id)) continue
    tried.add(`${rival.id}|${from}`)
    const stack = (ctx.unitsByArea!.get(from) ?? []).filter((u) => u.empireId === rival.id && unitType(u.type).cls !== 'ship').sort((a, b) => statsOf(b).front - statsOf(a).front || statsOf(b).support - statsOf(a).support).slice(0, -1)
    for (const over of stack.length > 1 ? (m.neighbours.get(from) ?? []) : []) {
      if (over === area || m.area.get(over)!.kind !== 'land' || !(m.neighbours.get(area) ?? []).includes(over)) continue
      const between = ctx.unitsByArea!.get(over) ?? []
      const theirs = between.filter((u) => u.empireId !== rival.id)
      const holder = theirs[0]?.empireId
      if (holder && holder !== 'kingdom' && (empires[holder]?.owner === rival.owner || bound(ctx, rival.id, holder))) continue
      const [first, second] = [landCost(ctx, rival, over, false), landCost(ctx, rival, area, false)]
      const gone = stack.filter((u) => statsOf(u).move >= Math.max(first, second))
      const battle = (at: AreaId, sent: Unit[], against: EmpireId | 'kingdom', way: AreaId): number => {
        const crossing = wayIn(ctx, way, at)
        const crossed = crossing === 'river' || crossing === 'arrow' ? [crossing] : []
        const step = { kind: 'move', invaded: [], crossed: crossed.length ? [at] : [], crossedBy: { [at]: crossed } } as unknown as Step
        const units = sent.map((u) => ({ ...u, area: at }))
        return winChance({ ...ctx, g: { ...ctx.g, step }, unitsByArea: new Map([...ctx.unitsByArea!, [at, [...(ctx.unitsByArea!.get(at) ?? []), ...units]]]) }, at, rival.id, against, rival.owner)
      }
      const through = holder ? battle(over, gone, holder, from) : 1
      const left = gone.slice(0, Math.max(0, gone.length - (between.length > theirs.length ? 0 : 1) - Math.floor(theirs.length / 2)))
      if (!left.length) continue
      const odds = here.length ? through * battle(area, left, id, over) : through
      out.push({ odds, rival: rival.id, units: left.map((u) => ({ ...u, area })) })
    }
  }
  return out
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
 * An empire's own capital and homeland fall more often than its other areas, a fifth more at even odds and up to nearly twice as often from 92% on where
 * they hold a city of size 3 or more or belong to a large empire. And more land elsewhere doesn't guard them: from 92% on capitals fell in 40 to 48 cases
 * of 100 whether the empire had two areas or ten (124 games, 29 Dec 2026), other areas in 39 and 19.
 */
const heart = (odds: number, prize: boolean): number => 1.2 + (prize ? 0.7 : 0.2) * odds ** 3
/**
 * The same counted again with everything that has come into the odds since (units from further off, those a rival could still buy, empires yet to start): of
 * capitals with other land beside them 11, 11, 21 and 41 of 100 fell where 20, 27, 41 and 61 were said (2,900 capitals in 44 games, 29 Dec 2026), while other
 * areas and empires on a single one were said right. The capital so looked in twice the danger it was, and guards were called home for it from everywhere.
 */
const held = (odds: number): number => 0.6 + 0.5 * odds ** 6

/** Who stands there once an empire has started on an area: four units of nobody in particular, so that it isn't taken for free land. */
const landed = (ctx: Ctx, area: AreaId, id: EmpireId): Unit[] => {
  const one = Object.values(ctx.g.units).find((u) => u.empireId === id && u.area === area && unitType(u.type).cls !== 'ship')
  return one ? [0, 1, 2, 3].map((i) => ({ ...one, id: `${one.id}*${i}`, empireId: 'kingdom' as EmpireId })) : []
}

/**
 * How often a rival can march before a player marches again: the First player passes on one seat each turn, so whoever goes last in one turn and first in
 * the next has two moves in a row (Lior, 30 Dec 2026). Twice for everybody while the player is First, not at all for the First player, once for the others;
 * and once less for whoever comes after the player as soon as this turn's Manoeuvres are over.
 */
export function movesBetween({ g, seats }: Pick<Ctx, 'g' | 'seats'>, me: PlayerId, rival: PlayerId): 0 | 1 | 2 {
  const place = (p: PlayerId) => (seats.indexOf(p) - seats.indexOf(g.firstPlayer) + seats.length) % seats.length
  const { step } = g
  const over = step.kind === 'civilise' || (step.kind === 'flip' && LATER.includes(step.action))
  const thisTurn = !over && place(rival) > place(me) ? 1 : 0
  // Next turn everybody comes one place earlier, and the First player last.
  const next = (p: PlayerId) => (place(p) || seats.length)
  return (thisTurn + (next(rival) < next(me) ? 1 : 0)) as 0 | 1 | 2
}
const LATER: ActionKind[] = ['destiny', 'civilise', 'discard']
/**
 * The danger by that. Of 29,000 areas in 240 games of the computer player with itself (30 Dec 2026) as many fell within three turns whoever was to move first,
 * 27, 28 and 30 of 100 with the odds at 92% or more. But before their owner's next chance to march it was 2, 12 and 21, so about 9, 43 and 71 of 100
 * losses came too soon to do anything about, and the others could still be averted. These count half, against what counts with one move between.
 */
const soon = [0.09, 0.43, 0.71].map((x) => (1 + x) / 1.43)
export const urgency = (ctx: Ctx, id: EmpireId, rival: EmpireId | undefined): number =>
  WEIGHTS.order && rival && ctx.g.empires[rival] ? 1 + WEIGHTS.order * (soon[movesBetween(ctx, ctx.g.empires[id].owner, ctx.g.empires[rival].owner)] - 1) : 1

/** The land areas most likely to fall, the likeliest first, each with the attack to fear most. */
export function weakest(ctx: Ctx, id: EmpireId, turns: number, most: number): { area: AreaId; chance: number; by: Attack }[] {
  const m = ix(ctx)
  const land = areasOf(ctx, id).filter((a) => m.area.get(a)!.kind === 'land')
  const starting = WEIGHTS.guard ? newcomers(ctx, id) : () => 0
  return land
    .map((area) => ({ area, by: attackOn(ctx, area, id) }))
    // Nobody stands beside these: what still happens to them happens to all alike.
    .filter((x) => x.by.odds > 0 || land.length === 1 || starting(x.area, turns) > 0)
    .map(({ area, by }) => ({ area, by: { ...by, odds: Math.max(by.odds, by.odds + WEIGHTS.hiring * ARMING * (attackOn(ctx, area, id, true).odds - by.odds)) } }))
    .map(({ area, by }) => {
      const { capital, homeland } = ctx.g.empires[id]
      const theirs = by.rival && ctx.g.empires[by.rival].homeland === area
      const own = !theirs && land.length > 1 && (area === capital || area === homeland)
      const more = theirs ? THEIRS : own ? (WEIGHTS.whole ? held(by.odds) : heart(by.odds, (ctx.g.areas[area]?.city ?? 0) >= 3 || land.length > MANY)) : 1
      const chance = by.odds > 0 || land.length === 1 ? Math.min(0.9, urgency(ctx, id, by.rival) * more * falls(by.odds, own && WEIGHTS.capitals ? Math.min(FEW, land.length) : land.length, turns)) : 0
      const fresh = starting(area, turns)
      return { area, by: fresh > chance ? { ...by, rival: undefined, units: landed(ctx, area, id) } : by, chance: 1 - (1 - chance) * (1 - fresh) }
    })
    .sort((a, b) => b.chance - a.chance)
    .slice(0, most)
}

/** The odds the best attack on a guarded area may have: Lior left it at that on 29 Dec 2026 (15% would be careful, 50% bold). */
const RISK = 0.3

/** What an empire guards before anything else: its capital, its homeland, and the areas of its temples while they pay. */
export function dearTo(ctx: Ctx, id: EmpireId): AreaId[] {
  const e = ctx.g.empires[id]
  const pays = faithGlory(ctx, e) > 0
  return areasOf(ctx, id).filter((a) => ix(ctx).area.get(a)!.kind === 'land' && (a === e.capital || a === e.homeland || (pays && ctx.g.areas[a].temple)))
}

/**
 * Whether the best attack on an area has too good a chance for its guard to do, by all who could come as they stand. What they could still buy stays a price
 * (`weakest`): it takes them a turn, in which more guards can come too, and with it no guard at all was enough for most areas beside a rival with money.
 */
export const tooOpen = (odds: number): boolean => Math.round(100 * odds) > 100 * RISK
