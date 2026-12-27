// What a position is worth to a player, in glory: the one judgement every
// choice of the computer player (./player.ts) comes down to.
//
// 7 Ages is won by glory, not by empires (00.011), so an empire counts here
// for the glory it brings its player, never for its size. The value of a position is
//
//   the player's glory now
//   + what their empires would take at the Harvests to come
//   + a little for the means of future glory (income, units, levels, cards)
//   − a share of what the other players stand to take
//   + what the player's goals make of it (./goals/goal.ts): less what
//     threatens to be lost, and a share of what there is to win.
//
// A Harvest pays places, so its raw score is a staircase: nine cities against
// a rival's ten is worth the same as one. The places here are blurred
// (`expectedPlaces`): coming close to the next place is worth part of it, and
// a narrow lead less than a safe one, which is what lets a player that looks
// one step ahead work towards a place it can't reach this turn.
//
// It is called thousands of times a turn, so it doesn't use scoreEmpire
// (engine/harvest.ts), which is exact but many times slower: it counts the
// map once and works out the categories from that. What rarely changes (an
// empire's artefacts, its religion) is worked out once per decision, unless
// the empire is named in `fresh`. ai.test.ts checks it against the rules.

import type { Ctx } from '../engine/context.ts'
import { ambitionExtras, categoryValue, countsAsArea, gloryCategoriesOf, resourceCounts } from '../engine/harvest.ts'
import { inRegion } from '../engine/map.ts'
import { effectiveTerrain, ROUGH_TERRAIN, terrainRow } from '../data/terrain.ts'
import { areaIncome, waterIncome } from '../engine/production.ts'
import { ageOfEmpire, allied, areaEntries, fortifiedFor, ix, stackOf, statsOf, unitType } from '../engine/query.ts'
import { gloryPrice, maxEmpires } from '../engine/turn.ts'
import type { Assessment } from './goals/goal.ts'
import type { AreaId, Empire, EmpireId, GloryCategory, PlayerId, Unit } from '../types.ts'

/** The judgements the player makes, in glory. The first place to look when it plays badly. */
export const WEIGHTS = {
  /** How many Harvests ahead an empire's present standing is trusted. */
  horizon: 3,
  /** What all the other players' glory together counts against one's own. */
  rivals: 0.5,
  /** Means of future glory, at the start of the game; they fade to nothing towards its end. */
  land: 0.05,
  income: 0.035,
  unit: 0.18,
  level: 0.14,
  leader: 0.45,
  artefact: 0.35,
  card: 0.12,
  disorder: 0.15,
  capital: 0.6,
  /** Money an empire can put to use next Production, each; the rest counts for the glory it buys. */
  money: 0.03,
  /** Each elite marker: +1 in every battle to come. */
  elite: 0.3,
  /** What the glory a threat could cost counts for, its capacity and desire already weighed in (./goals/security.ts). */
  threat: 1,
  /** What the glory an open opportunity promises counts for until it is taken (./goals/opportunities.ts). */
  opportunity: 0.3,
  /** Finding an empire that could be started next turn, where the hand has none. */
  newEmpire: 2,
  /** Room for one more empire. */
  freeSlot: 1.2,
}

/** How many turns the game is likely to last, this one included. */
export function turnsLeft(ctx: Ctx): number {
  const g = ctx.g
  const levels = Object.values(g.empires).map((e) => e.level)
  const top = Math.max(1, ...levels)
  // The leading empire's own pace, kept within what empires usually make in a turn.
  const pace = Math.min(3, Math.max(1.5, top / Math.max(1, g.turn)))
  const byLevel = Math.ceil((50 - top) / pace)
  const byTurn = ctx.opts.endAfterTurn > 0 ? ctx.opts.endAfterTurn - g.turn + 1 : Infinity
  return Math.max(1, Math.min(byLevel, byTurn))
}

const sigmoid = (x: number) => 1 / (1 + Math.exp(-x))

/** What a player may know of a stack's fighting strength: its own units and a kingdom's one by one, another player's by its top counter and height. */
export function stackStrength(ctx: Ctx, area: AreaId, who: EmpireId | 'kingdom', viewer: PlayerId): number {
  const stack = stackOf(ctx.g, area, who)
  if (!stack.length) return 0
  const open = who === 'kingdom' || ctx.g.empires[who]?.owner === viewer
  return strengthOf(open ? stack : stack.map(() => stack[0]), hindered(ctx, area, who))
}

/** Whether ships, cavalry and aircraft fight at −1 in an area: rough land, as the empire's age has it. */
export function hindered(ctx: Ctx, area: AreaId, who: EmpireId | 'kingdom'): boolean {
  const { terrain } = ix(ctx).area.get(area)!
  return terrain !== null && terrain !== undefined && ROUGH_TERRAIN.includes(effectiveTerrain(terrain, who === 'kingdom' ? 1 : ageOfEmpire(ctx.g.empires[who]), ctx.g.climateCollapsed))
}

const HINDERED = ['ship', 'cavalry', 'elephant', 'aircraft']

/** The strength of units fighting side by side: the better half in front, the rest in support. `rough`: in rough land. */
export function strengthOf(units: Unit[], rough = false): number {
  const less = (u: Unit) => (rough && HINDERED.includes(unitType(u.type).cls) ? 1 : 0)
  const stats = units.map((u) => ({ front: Math.max(0, statsOf(u).front - less(u)), support: Math.max(0, statsOf(u).support - less(u)) })).sort((a, b) => b.front - b.support - (a.front - a.support))
  const fronts = Math.ceil(stats.length / 2)
  return stats.reduce((n, s, i) => n + (i < fronts ? s.front : s.support), 0)
}

/** The chance of winning a battle by how much stronger one is, both cards still to be picked: two cards of 0-7 are apart by about 3, and a tie leaves the defender in place. */
export const winOdds = (lead: number): number => sigmoid((lead - 0.5) / 1.8)

/** What the defender of an area has beyond its units: its city, a fort, the terrain. */
export function defences(ctx: Ctx, area: AreaId, defender: EmpireId | 'kingdom', age: number): number {
  const { terrain } = ix(ctx).area.get(area)!
  return (ctx.g.areas[area]?.city ?? 0) + (fortifiedFor(ctx, area, defender) ? 2 : 0) + (terrain ? terrainRow(terrain, age, ctx.g.climateCollapsed).defence : 0)
}

/** How much an attacker's empire gives its side beyond the units: elites, a later age, against the other's. */
export function edge(attacker: Empire, defender: Empire | undefined): number {
  return attacker.elites - (defender?.elites ?? 0) + (defender ? ageOfEmpire(attacker) - ageOfEmpire(defender) : 0)
}

/** The chance that `attacker` takes `area` from `defender`, both cards still to be picked. */
export function winChance(ctx: Ctx, area: AreaId, attacker: EmpireId, defender: EmpireId | 'kingdom', viewer: PlayerId): number {
  const { empires, leaders } = ctx.g
  const [a, d] = [empires[attacker], defender === 'kingdom' ? undefined : empires[defender]]
  let lead = stackStrength(ctx, area, attacker, viewer) - stackStrength(ctx, area, defender, viewer) - defences(ctx, area, defender, ageOfEmpire(d ?? a)) + edge(a, d)
  // A Tactician picks the card again when it is a poor one (06.034): about one better.
  for (const l of Object.values(leaders)) if (l.area === area && l.types.includes('tactician')) lead += l.empireId === attacker ? 1 : l.empireId === defender ? -1 : 0
  return winOdds(lead)
}

/** The map counted once: what each empire holds, how surely, and its units. */
interface Census {
  /** Areas by empire, with the chance (0-1) that it holds each once the battles to come are fought. */
  held: Map<EmpireId, Map<AreaId, number>>
  /** `might`: the units weighed by how well they fight and march, 1 being an ordinary ancient unit. */
  units: Map<EmpireId, { ships: number; cavalry: number; land: number; all: number; might: number }>
  /** The chance that an empire is still on the map after those battles: none without a unit. */
  alive: Map<EmpireId, number>
}

const keyOf = (c: GloryCategory) => `${c.kind}|${c.areaKind ?? ''}|${c.region ?? ''}|${c.religion ?? ''}|${c.resource ?? ''}`

export class Evaluator {
  private readonly categories = new Map<EmpireId, GloryCategory[]>()
  private readonly slow = new Map<string, number | null>()
  private readonly extras = new Map<EmpireId, number>()
  private readonly regions = new Map<string, boolean>()
  private readonly counts = new Map<string, boolean>()
  private readonly incomes = new Map<string, number>()
  readonly turns: number
  /** The cards worth starting an empire with, kept for the decision (./plans.ts `promising`). */
  promising?: ReadonlySet<number>
  /** What the player's goals add to a position's worth (./goals/index.ts `judge`). */
  goals: readonly Assessment[] = []
  private readonly me: PlayerId

  /** `base` is the position the decision starts from; the ones compared with it differ by a move or a few. */
  constructor(base: Ctx, me: PlayerId) {
    this.me = me
    this.turns = turnsLeft(base)
    for (const e of Object.values(base.g.empires)) {
      this.categories.set(e.id, gloryCategoriesOf(base, e))
      this.extras.set(e.id, extrasOf(base, e))
    }
    this.slowValues(base)
  }

  private slowValues(base: Ctx): void {
    const cats = [...this.categories.values()].flat().filter((c) => c.kind === 'artefacts' || c.kind === 'religion')
    for (const c of new Map(cats.map((c) => [keyOf(c), c])).values()) {
      for (const e of Object.values(base.g.empires)) this.slow.set(`${e.id}|${keyOf(c)}`, categoryValue(base, e, c))
    }
  }

  /**
   * The position's worth to the player. `fresh`: empires whose artefacts, religions, leaders or card may differ from the base position's.
   * `unborn`: one that has yet to build its first units, counted as if it had some.
   */
  value(ctx: Ctx, fresh: ReadonlySet<EmpireId> = new Set(), unborn: EmpireId | null = null): number {
    const g = ctx.g
    const census = this.census(ctx)
    const income = this.harvest(ctx, census, fresh)
    const horizon = Math.min(this.turns, WEIGHTS.horizon)
    const others = ctx.seats.filter((p) => p !== this.me)
    let total = this.glory(ctx)
    let mine = 0
    for (const e of Object.values(g.empires)) {
      const alive = e.id === unborn ? 1 : (census.alive.get(e.id) ?? 0)
      const n = (income.get(e.id) ?? 0) * horizon * alive
      if (e.owner === this.me) {
        mine += alive
        total += n + this.means(ctx, e, census) * alive
      } else total -= (n * WEIGHTS.rivals) / Math.max(1, others.length)
    }
    const early = this.early()
    total += WEIGHTS.freeSlot * early * Math.min(2, Math.max(0, maxEmpires(ctx) - mine))
    total += WEIGHTS.card * early * Math.min(8, g.players[this.me]?.hand.length ?? 0)
    return this.goals.reduce((n, goal) => n + goal.worth(ctx), total)
  }

  /** Glory in hand, less a share of the other players'. */
  glory(ctx: Ctx): number {
    const others = ctx.seats.filter((p) => p !== this.me)
    return others.reduce((n, p) => n - ((ctx.g.players[p]?.glory ?? 0) * WEIGHTS.rivals) / others.length, ctx.g.players[this.me]?.glory ?? 0)
  }

  /** How much building for later still matters: 1 with many turns to go, 0 on the last. */
  early(): number {
    return Math.min(1, (this.turns - 1) / 6)
  }

  /** Smoothed glory each empire would take at a Harvest now. */
  harvest(ctx: Ctx, census: Census = this.census(ctx), fresh: ReadonlySet<EmpireId> = new Set()): Map<EmpireId, number> {
    const empires = Object.values(ctx.g.empires)
    const columns = new Map<string, Map<EmpireId, number>>()
    const column = (c: GloryCategory): Map<EmpireId, number> => {
      const key = keyOf(c)
      let col = columns.get(key)
      if (!col) {
        col = new Map()
        for (const e of empires) {
          const v = this.categoryOf(ctx, census, e, c, fresh)
          if (v !== null) col.set(e.id, v)
        }
        columns.set(key, col)
      }
      return col
    }
    const out = new Map<EmpireId, number>()
    for (const e of empires) {
      let n = 0
      for (const c of this.categoriesOf(ctx, e, fresh)) {
        if (c.kind === 'homeland') n += 2 * (e.homeland ? census.held.get(e.id)?.get(e.homeland) ?? 0 : 0) - 1
        else if (c.kind === 'resource') {
          for (const [a, sure] of census.held.get(e.id) ?? []) if (!ctx.g.areas[a]?.disordered && resourceCounts(ctx, e, c.resource!, a)) n += sure
        } else {
          const col = column(c)
          const v = col.get(e.id)
          if (v !== undefined) n += expectedPlaces(v, [...col].filter(([id]) => id !== e.id).map(([, x]) => x), c.n ?? 1)
        }
      }
      out.set(e.id, n + (fresh.has(e.id) || !this.extras.has(e.id) ? extrasOf(ctx, e) : this.extras.get(e.id)!))
    }
    return out
  }

  private categoriesOf(ctx: Ctx, e: Empire, fresh: ReadonlySet<EmpireId>): GloryCategory[] {
    return (fresh.has(e.id) ? undefined : this.categories.get(e.id)) ?? gloryCategoriesOf(ctx, e)
  }

  private categoryOf(ctx: Ctx, census: Census, e: Empire, c: GloryCategory, fresh: ReadonlySet<EmpireId>): number | null {
    const units = census.units.get(e.id)
    switch (c.kind) {
      case 'ships':
        return units?.ships ?? 0
      case 'cavalry':
        return units?.cavalry ?? 0
      case 'landUnits':
        return units?.land ?? 0
      case 'progress':
        return e.level
      case 'money':
        return e.money
      case 'artefacts':
      case 'religion': {
        const known = fresh.has(e.id) ? undefined : this.slow.get(`${e.id}|${keyOf(c)}`)
        return known === undefined ? categoryValue(ctx, e, c) : known
      }
      case 'nonEuropean':
        if (!e.capital || !this.inRegion(ctx, e.capital, ctx.g.map.europe)) return null
    }
    let v = 0
    for (const [a, sure] of census.held.get(e.id) ?? []) {
      const st = ctx.g.areas[a]
      if (st?.disordered && a !== e.homeland) continue
      if (c.kind === 'cities') v += sure * (sure < 1 && st.heldBy !== e.id ? Math.max(0, st.city - 1) : st.city)
      else {
        const land = ix(ctx).area.get(a)!.kind === 'land'
        if ((c.areaKind === 'land' && !land) || (c.areaKind === 'sea' && land)) continue
        if (land && !this.countsAsArea(ctx, e, a)) continue
        if (c.kind === 'nonEuropean' ? this.inRegion(ctx, a, ctx.g.map.europe) : c.region && !this.inRegion(ctx, a, c.region)) continue
        v += sure
      }
    }
    return v
  }

  private inRegion(ctx: Ctx, a: AreaId, region: string | undefined): boolean {
    if (!region) return false
    const key = `${region}|${a}`
    let known = this.regions.get(key)
    if (known === undefined) this.regions.set(key, (known = inRegion(ix(ctx), a, region)))
    return known
  }

  private countsAsArea(ctx: Ctx, e: Empire, a: AreaId): boolean {
    const key = `${e.id}|${ageOfEmpire(e)}|${a}`
    let known = this.counts.get(key)
    if (known === undefined) this.counts.set(key, (known = countsAsArea(ctx, e, a)))
    return known
  }

  private incomeFrom(ctx: Ctx, e: Empire, a: AreaId): number {
    const st = ctx.g.areas[a]
    if (st?.disordered) return 0
    const key = `${e.id}|${e.level}|${a}|${st?.city ?? 0}|${st?.temple ? 1 : 0}`
    let known = this.incomes.get(key)
    if (known === undefined) this.incomes.set(key, (known = ix(ctx).area.get(a)!.kind === 'land' ? areaIncome(ctx, e, a) : waterIncome(ctx, e, a)))
    return known
  }

  /** What one of the player's empires has to win more glory with later. */
  private means(ctx: Ctx, e: Empire, census: Census): number {
    const early = this.early()
    const held = census.held.get(e.id) ?? new Map<AreaId, number>()
    const { all: units, might } = census.units.get(e.id) ?? { all: 0, might: 0 }
    let lands = 0
    let income = 0
    let disorder = 0
    for (const [a, sure] of held) {
      if (ix(ctx).area.get(a)!.kind === 'land') lands += sure
      income += sure * this.incomeFrom(ctx, e, a)
      if (ctx.g.areas[a]?.disordered) disorder += sure
    }
    // One in a battle lives or falls with its side.
    const leaders = Object.values(ctx.g.leaders).reduce((n, l) => n + (l.empireId === e.id ? held.get(l.area) ?? 0 : 0), 0)
    const markers = areaEntries(ctx.g).reduce((n, [a, st]) => n + (st.artefacts.length && held.has(a) ? st.artefacts.filter((m) => m.empireId === e.id).length : 0), 0)
    // Units past what the empire can use or feed are only a cost.
    const useful = Math.min(units, 1.7 * lands + 3)
    // Half the income is the next Production's to spend; what is over buys glory at the end.
    const spend = Math.min(e.money, 30)
    const price = gloryPrice(ctx, e)
    const purse = this.turns <= 2 ? (e.money / price) * 0.9 : spend * Math.max(WEIGHTS.money * early, 0.9 / price) + (e.money - spend) * (0.9 / price)
    return (
      early *
        (WEIGHTS.land * lands +
          WEIGHTS.income * (income - Math.max(0, units - income)) +
          WEIGHTS.unit * (units ? (useful * might) / units : 0) +
          WEIGHTS.level * e.level +
          WEIGHTS.leader * leaders +
          WEIGHTS.elite * e.elites +
          WEIGHTS.artefact * (markers + e.cardArtefacts.length) -
          WEIGHTS.disorder * disorder +
          (e.capital ? WEIGHTS.capital * (held.get(e.capital) ?? 0) : 0)) +
      purse
    )
  }

  private census(ctx: Ctx): Census {
    const g = ctx.g
    const held: Census['held'] = new Map()
    const units: Census['units'] = new Map()
    const there = new Map<AreaId, Set<EmpireId | 'kingdom'>>()
    for (const u of Object.values(g.units)) {
      let who = there.get(u.area)
      if (!who) there.set(u.area, (who = new Set()))
      who.add(u.empireId)
    }
    const hold = (id: EmpireId | 'kingdom', a: AreaId, sure: number) => {
      if (id === 'kingdom' || sure <= 0) return
      let areas = held.get(id)
      if (!areas) held.set(id, (areas = new Map()))
      areas.set(a, sure)
    }
    // Where the acting empire's movement or set-up would end in a battle, both sides hold the area by their chances.
    const mover = 'empireId' in g.step && ['move', 'conflicts', 'setup'].includes(g.step.kind) ? g.step.empireId : null
    const odds = new Map<string, number>()
    for (const [a, who] of there) {
      const holder = g.areas[a]?.heldBy ?? null
      if (who.size === 1) {
        hold([...who][0], a, 1)
        continue
      }
      const enemy = mover && who.has(mover) && holder !== mover ? (holder && who.has(holder) ? holder : [...who].find((x) => x !== mover)!) : null
      if (!mover || !enemy || allied(ctx, mover, enemy)) {
        if (holder && who.has(holder)) hold(holder, a, 1)
        continue
      }
      const p = winChance(ctx, a, mover, enemy, this.me)
      hold(mover, a, p)
      hold(enemy, a, 1 - p)
      odds.set(`${mover}|${a}`, 0.3 + 0.6 * p)
      odds.set(`${enemy}|${a}`, 0.9 - 0.6 * p)
    }
    const alive = new Map<EmpireId, number>()
    for (const [a, who] of there) for (const id of who) if (id !== 'kingdom') alive.set(id, 1 - (1 - (alive.get(id) ?? 0)) * (odds.has(`${id}|${a}`) ? 1 - (held.get(id)?.get(a) ?? 0) : 0))
    for (const u of Object.values(g.units)) {
      if (u.empireId === 'kingdom') continue
      let n = units.get(u.empireId)
      if (!n) units.set(u.empireId, (n = { ships: 0, cavalry: 0, land: 0, all: 0, might: 0 }))
      const sure = odds.get(`${u.empireId}|${u.area}`) ?? 1
      const cls = unitType(u.type).cls
      n.all += sure
      const s = statsOf(u)
      n.might += sure * (0.5 + (s.front + s.support) / 12 + s.move / 20)
      if (cls === 'ship') n.ships += sure
      if (cls === 'cavalry' || cls === 'elephant') n.cavalry += sure
      if (cls === 'infantry' || cls === 'missile' || cls === 'cavalry' || cls === 'elephant') n.land += sure
    }
    return { held, units, alive }
  }
}

/** Glory beyond the card's categories: temples, holy sites, Hinduism (engine/harvest.ts). */
function extrasOf(ctx: Ctx, e: Empire): number {
  return ambitionExtras(ctx, e).reduce((n, x) => n + x.glory, 0)
}

/**
 * Glory for having `v` in a category that pays `places`, places − 1, … 1 to
 * the most, the next, …: the place each rival leaves it, by how far apart they
 * are. Nothing for a value of 0 (11.005).
 */
export function expectedPlaces(v: number, rivals: number[], places: number): number {
  if (v <= 0 || places <= 0) return 0
  const blur = Math.max(0.35, 0.1 * v)
  let ahead = 0
  for (const r of rivals) if (r > 0) ahead += sigmoid((r - v) / blur)
  const x = places - ahead
  // max(0, x), rounded off at the corner.
  const soft = 0.3
  return x > 6 ? x : soft * Math.log1p(Math.exp(x / soft))
}
