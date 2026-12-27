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
import { crossingDefence } from '../engine/manoeuvre.ts'
import { inRegion } from '../engine/map.ts'
import { effectiveTerrain, ROUGH_TERRAIN, terrainRow } from '../data/terrain.ts'
import { areaIncome, waterIncome } from '../engine/production.ts'
import { ageOfEmpire, allied, areaEntries, fortifiedFor, ix, stackOf, statsOf, unitType } from '../engine/query.ts'
import { gloryPrice, maxEmpires } from '../engine/turn.ts'
import type { Assessment, GoalId } from './goals/goal.ts'
import { Reach } from './reach.ts'
import { WEIGHTS } from './weights.ts'
import type { AreaId, Empire, EmpireId, GloryCategory, PlayerId, Religion, Unit } from '../types.ts'

export { WEIGHTS }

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
  const stack = stackOf(ctx.g, area, who, ctx.unitsByArea && (ctx.unitsByArea.get(area) ?? []))
  if (!stack.length) return 0
  const open = who === 'kingdom' || ctx.g.empires[who]?.owner === viewer
  return strengthOf(open ? stack : stack.map(() => stack[0]), hindered(ctx, area, who))
}

/** Whether ships, cavalry and aircraft fight at −1 in an area: rough land, as the empire's age has it. */
export function hindered(ctx: Ctx, area: AreaId, who: EmpireId | 'kingdom'): boolean {
  const { terrain } = ix(ctx).area.get(area)!
  return terrain !== null && terrain !== undefined && ROUGH_TERRAIN.includes(effectiveTerrain(terrain, who === 'kingdom' ? 1 : ageOfEmpire(ctx.g.empires[who]), ctx.g.climateCollapsed))
}

/** The position with its units sorted by area, for a reader that asks about many areas and changes nothing. */
export function sorted(ctx: Ctx): Ctx {
  if (ctx.unitsByArea) return ctx
  const unitsByArea = new Map<AreaId, Unit[]>()
  for (const u of Object.values(ctx.g.units)) {
    const here = unitsByArea.get(u.area)
    if (here) here.push(u)
    else unitsByArea.set(u.area, [u])
  }
  return { ...ctx, unitsByArea }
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
export const winOdds = (lead: number): number => sigmoid((lead - WEIGHTS.battleTie) / WEIGHTS.battleDoubt)

/** What the defender of an area has beyond its units: its city, a fort, the terrain. */
export function defences(ctx: Ctx, area: AreaId, defender: EmpireId | 'kingdom', age: number): number {
  const { terrain } = ix(ctx).area.get(area)!
  return (ctx.g.areas[area]?.city ?? 0) + (fortifiedFor(ctx, area, defender) ? 2 : 0) + (terrain ? terrainRow(terrain, age, ctx.g.climateCollapsed).defence : 0)
}

/** How much an attacker's empire gives its side beyond the units: elites, a later age, against the other's. */
export function edge(attacker: Empire, defender: Empire | undefined): number {
  return attacker.elites - (defender?.elites ?? 0) + (defender ? ageOfEmpire(attacker) - ageOfEmpire(defender) : 0)
}

/** What the way the units of this Manoeuvre came into an area gives its defender: 2 for a landing, 1 for a river, 1 for a crossing arrow. */
function entryDefence(ctx: Ctx, area: AreaId): number {
  const { step, moveMemory } = ctx.g
  const moved = step.kind === 'move' ? step : step.kind === 'conflicts' ? moveMemory : null
  return moved ? (moved.invaded.includes(area) ? 2 : 0) + crossingDefence(area, moved) : 0
}

/** The chance that `attacker` takes `area` from `defender`, both cards still to be picked. */
export function winChance(ctx: Ctx, area: AreaId, attacker: EmpireId, defender: EmpireId | 'kingdom', viewer: PlayerId): number {
  const { empires, leaders } = ctx.g
  const [a, d] = [empires[attacker], defender === 'kingdom' ? undefined : empires[defender]]
  let lead = stackStrength(ctx, area, attacker, viewer) - stackStrength(ctx, area, defender, viewer) - defences(ctx, area, defender, ageOfEmpire(d ?? a)) + edge(a, d)
  // What the attackers give away by landing or by crossing a river, and what siege units make up for.
  lead -= entryDefence(ctx, area)
  if (stackOf(ctx.g, area, attacker, ctx.unitsByArea && (ctx.unitsByArea.get(area) ?? [])).some((u) => unitType(u.type).siege)) lead += ctx.g.areas[area]?.city ?? 0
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

/** Categories by what they count, whatever they pay: the same objects are asked about over and over, so each key is made once. */
const KEYS = new WeakMap<GloryCategory, string>()
const keyOf = (c: GloryCategory): string => {
  let key = KEYS.get(c)
  if (key === undefined) KEYS.set(c, (key = `${c.kind}|${c.areaKind ?? ''}|${c.region ?? ''}|${c.religion ?? ''}|${c.resource ?? ''}`))
  return key
}

/** An area an empire holds that a Harvest could count, looked up once for all the categories. */
interface Counted {
  a: AreaId
  sure: number
  /** What its city counts for. */
  city: number
  land: boolean
  /** Whether it counts as an area at all (deserts and tundra mostly don't). */
  counts: boolean
  regions: ReadonlySet<string> | undefined
}

/** What `harvest` can tell of each empire beside its glory. */
interface Sides {
  /** How far it has come towards the places on its card (`nearPlaces`). */
  near?: Map<EmpireId, number>
  /** For the player's own: what they would add if their spare units stepped into the free areas beside them that their cards score (./reach.ts). */
  reach?: Map<EmpireId, number>
  /** The part of its glory that comes from its religions: temples stay when places on the card have changed hands. */
  lasting?: Map<EmpireId, number>
}

/** What a position's worth is made of; a goal's say goes by its id. */
export type Part = 'glory' | 'harvests' | 'approach' | 'reach' | 'rivals' | 'land' | 'cities' | 'income' | 'units' | 'progress' | 'leaders' | 'elites' | 'artefacts' | 'disorder' | 'capital' | 'money' | 'room' | 'cards' | GoalId

export class Evaluator {
  private readonly categories = new Map<EmpireId, GloryCategory[]>()
  private readonly slow = new Map<string, number | null>()
  private readonly extras = new Map<EmpireId, number>()
  /** Whether a land area counts for an empire of an age: by the two, then by area. */
  private readonly counts = new Map<string, Map<AreaId, boolean>>()
  private readonly incomes = new Map<string, number>()
  private readonly steps = new Reach()
  readonly turns: number
  /** The cards worth starting an empire with, kept for the decision (./plans.ts `promising`). */
  promising?: ReadonlySet<number>
  /** What the player's goals add to a position's worth (./goals/index.ts `judge`). */
  private assessed: readonly Assessment[] | (() => readonly Assessment[]) = []
  private readonly me: PlayerId
  /** What a glory of a rival's counts against one of the player's own: more for a player who is ahead, for whom keeping the gap is enough (Lior, 27 Dec 2026). */
  readonly rivalry: number

  /** They are assessed when a position is first judged: many decisions (a window with no card for it) judge none. */
  get goals(): readonly Assessment[] {
    if (typeof this.assessed === 'function') {
      const assess = this.assessed
      // Each is assessed before any of them counts.
      this.assessed = []
      this.assessed = assess()
    }
    return this.assessed
  }

  set goals(goals: readonly Assessment[] | (() => readonly Assessment[])) {
    this.assessed = goals
  }

  /** `base` is the position the decision starts from; the ones compared with it differ by a move or a few. */
  constructor(base: Ctx, me: PlayerId) {
    this.me = me
    this.turns = turnsLeft(base)
    const others = base.seats.filter((p) => p !== me).map((p) => base.g.players[p]?.glory ?? 0)
    const [mine, best] = [base.g.players[me]?.glory ?? 0, Math.max(0, ...others)]
    // A lead of a third over the best of the others is most of a sure one.
    const ahead = Math.tanh((mine - best) / (5 + 0.3 * Math.max(mine, best)))
    this.rivalry = (WEIGHTS.rivals * (1 + WEIGHTS.leading * ahead)) / Math.max(1, others.length)
    for (const e of Object.values(base.g.empires)) {
      this.categories.set(e.id, gloryCategoriesOf(base, e))
      this.extras.set(e.id, extrasOf(base, e))
    }
    this.slowValues(sorted(base))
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
    let total = 0
    for (const n of this.parts(ctx, fresh, unborn).values()) total += n
    return total
  }

  /** The same, by what it is made of. */
  parts(position: Ctx, fresh: ReadonlySet<EmpireId> = new Set(), unborn: EmpireId | null = null): Map<Part, number> {
    const ctx = sorted(position)
    const g = ctx.g
    const census = this.census(ctx)
    const near = WEIGHTS.approach ? new Map<EmpireId, number>() : undefined
    const reach = WEIGHTS.reach ? new Map<EmpireId, number>() : undefined
    const lasting = new Map<EmpireId, number>()
    const income = this.harvest(ctx, census, fresh, { near, reach, lasting })
    const horizon = Math.min(this.turns, WEIGHTS.horizon)
    const longer = Math.min(this.turns, WEIGHTS.temples) - horizon
    const early = this.early()
    const parts = new Map<Part, number>([['glory', this.glory(ctx)]])
    const add = (part: Part, n: number) => parts.set(part, (parts.get(part) ?? 0) + n)
    let mine = 0
    for (const e of Object.values(g.empires)) {
      const alive = e.id === unborn ? 1 : (census.alive.get(e.id) ?? 0)
      const n = ((income.get(e.id) ?? 0) * horizon + (lasting.get(e.id) ?? 0) * longer) * alive
      const nearer = (near?.get(e.id) ?? 0) * WEIGHTS.approach * early * alive
      if (e.owner === this.me) {
        mine += alive
        add('harvests', n)
        add('approach', nearer)
        if (reach?.has(e.id)) add('reach', reach.get(e.id)! * WEIGHTS.reach * early * alive)
        this.means(ctx, e, census, (part, x) => add(part, x * alive))
      } else add('rivals', -(n + nearer) * this.rivalry)
    }
    add('room', WEIGHTS.freeSlot * early * Math.min(2, Math.max(0, maxEmpires(ctx) - mine)))
    add('cards', WEIGHTS.card * early * Math.min(8, g.players[this.me]?.hand.length ?? 0))
    for (const goal of this.goals) add(goal.id, goal.worth(ctx))
    return parts
  }

  /** Glory in hand, less a share of the other players'. */
  glory(ctx: Ctx): number {
    const others = ctx.seats.filter((p) => p !== this.me)
    return others.reduce((n, p) => n - (ctx.g.players[p]?.glory ?? 0) * this.rivalry, ctx.g.players[this.me]?.glory ?? 0)
  }

  /** How much building for later still matters: 1 with many turns to go, 0 on the last. */
  early(): number {
    return Math.min(1, (this.turns - 1) / 6)
  }

  /**
   * Smoothed glory each empire would take at a Harvest now. Every empire is ranked in a category, whether it scores there or not (it can keep others
   * from scoring). `sides` are filled with what else can be told of each.
   */
  harvest(position: Ctx, census: Census = this.census(position), fresh: ReadonlySet<EmpireId> = new Set(), sides: Sides = {}): Map<EmpireId, number> {
    const ctx = sorted(position)
    const { near, reach, lasting } = sides
    const empires = Object.values(ctx.g.empires)
    const columns = new Map<string, Map<EmpireId, number>>()
    const counted = new Map<EmpireId, Counted[]>()
    const column = (c: GloryCategory): Map<EmpireId, number> => {
      const key = keyOf(c)
      let col = columns.get(key)
      if (!col) {
        col = new Map()
        for (const e of empires) {
          const v = this.categoryOf(ctx, census, e, c, fresh, counted)
          if (v !== null) col.set(e.id, v)
        }
        columns.set(key, col)
      }
      return col
    }
    const out = new Map<EmpireId, number>()
    for (const e of empires) {
      let n = 0
      let nearer = 0
      for (const c of this.categoriesOf(ctx, e, fresh)) {
        if (c.kind === 'homeland') n += 2 * (e.homeland ? census.held.get(e.id)?.get(e.homeland) ?? 0 : 0) - 1
        else if (c.kind === 'resource') {
          for (const [a, sure] of census.held.get(e.id) ?? []) if (!ctx.g.areas[a]?.disordered && resourceCounts(ctx, e, c.resource!, a)) n += sure
        } else {
          const col = column(c)
          const v = col.get(e.id)
          if (v === undefined) continue
          const rivals = [...col].filter(([id]) => id !== e.id).map(([, x]) => x)
          n += expectedPlaces(v, rivals, c.n ?? 1)
          if (near) nearer += nearPlaces(v, rivals, c.n ?? 1)
        }
      }
      near?.set(e.id, nearer)
      if (reach && e.owner === this.me) reach.set(e.id, this.reachOf(ctx, census, e, fresh, column))
      const extras = fresh.has(e.id) || !this.extras.has(e.id) ? extrasOf(ctx, e) : this.extras.get(e.id)!
      lasting?.set(e.id, extras)
      out.set(e.id, n + extras)
    }
    return out
  }

  /** Glory at a Harvest that the free areas within an empire's reach would add, and a temple of the religion its card scores; steps towards a place included. */
  private reachOf(ctx: Ctx, census: Census, e: Empire, fresh: ReadonlySet<EmpireId>, column: (c: GloryCategory) => Map<EmpireId, number>): number {
    const all = this.categoriesOf(ctx, e, fresh)
    let n = 0
    const add = (c: GloryCategory, more: number, v: number | undefined, share = 1) => {
      if (v === undefined || more <= 0) return
      const rivals = [...column(c)].filter(([id]) => id !== e.id).map(([, x]) => x)
      const worth = (x: number) => expectedPlaces(x, rivals, c.n ?? 1) + WEIGHTS.approach * nearPlaces(x, rivals, c.n ?? 1)
      n += share * (worth(v + more) - worth(v))
    }
    for (const c of all) if (c.kind === 'religion' && c.religion && ctx.opts.deusVult) add(c, this.templeOf(ctx, census, e), column(c).get(e.id) ?? 0, this.faith(ctx, census, e, c.religion))
    const cats = all.filter((c) => c.kind === 'areas' || c.kind === 'nonEuropean' || c.kind === 'resource' || c.kind === 'homeland')
    if (!cats.length) return n
    const m = ix(ctx)
    const scores = (c: GloryCategory, a: AreaId): boolean => {
      if (c.kind === 'homeland') return a === e.homeland
      if (c.kind === 'resource') return resourceCounts(ctx, e, c.resource!, a)
      const land = m.area.get(a)!.kind === 'land'
      return scoresAs(c, { land, counts: this.countsFor(ctx, e, a), regions: m.regionsOf.get(a) }, ctx.g.map.europe)
    }
    const taken = this.steps.within(ctx, e, census.held.get(e.id)?.keys() ?? [], (a) => cats.reduce((n, c) => n + (scores(c, a) ? c.n ?? 1 : 0), 0))
    for (const c of cats) {
      const more = taken.filter((a) => scores(c, a)).length
      if (!more) continue
      if (c.kind === 'homeland') n += 2
      else if (c.kind === 'resource') n += more
      else add(c, more, column(c).get(e.id))
    }
    return n
  }

  /** What one more temple would add to the value of its religion (11.016: the income of its area, which a temple halves). */
  private templeOf(ctx: Ctx, census: Census, e: Empire): number {
    let most = 0
    for (const [a, sure] of census.held.get(e.id) ?? []) if (sure === 1 && ix(ctx).area.get(a)!.kind === 'land' && !ctx.g.areas[a].temple) most = Math.max(most, this.incomeFrom(ctx, e, a) / 2)
    return most
  }

  /** How near it is to following a religion (./reach.ts). */
  private faith(ctx: Ctx, census: Census, e: Empire, religion: Religion): number {
    return this.steps.faith(ctx, e, religion, [...(census.held.get(e.id)?.keys() ?? [])].some((a) => ctx.g.areas[a]?.disordered))
  }

  private countsFor(ctx: Ctx, e: Empire, a: AreaId): boolean {
    const key = `${e.id}|${ageOfEmpire(e)}`
    let known = this.counts.get(key)
    if (!known) this.counts.set(key, (known = new Map()))
    let counts = known.get(a)
    if (counts === undefined) known.set(a, (counts = countsAsArea(ctx, e, a)))
    return counts
  }

  private categoriesOf(ctx: Ctx, e: Empire, fresh: ReadonlySet<EmpireId>): GloryCategory[] {
    return (fresh.has(e.id) ? undefined : this.categories.get(e.id)) ?? gloryCategoriesOf(ctx, e)
  }

  private categoryOf(ctx: Ctx, census: Census, e: Empire, c: GloryCategory, fresh: ReadonlySet<EmpireId>, counted: Map<EmpireId, Counted[]>): number | null {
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
        if (!e.capital || !ctx.g.map.europe || !inRegion(ix(ctx), e.capital, ctx.g.map.europe)) return null
    }
    let areas = counted.get(e.id)
    if (!areas) counted.set(e.id, (areas = this.countedAreas(ctx, census, e)))
    const { europe } = ctx.g.map
    let v = 0
    for (const x of areas) {
      if (c.kind === 'cities') v += x.sure * x.city
      else {
        if (scoresAs(c, x, europe)) v += x.sure
      }
    }
    return v
  }

  /** The areas of an empire that its Harvest could count: none in disorder but its homeland. */
  private countedAreas(ctx: Ctx, census: Census, e: Empire): Counted[] {
    const m = ix(ctx)
    const out: Counted[] = []
    for (const [a, sure] of census.held.get(e.id) ?? []) {
      const st = ctx.g.areas[a]
      if (st?.disordered && a !== e.homeland) continue
      const counts = this.countsFor(ctx, e, a)
      // A city taken in battle loses a point.
      const city = sure < 1 && st.heldBy !== e.id ? Math.max(0, st.city - 1) : st.city
      out.push({ a, sure, city, land: m.area.get(a)!.kind === 'land', counts, regions: m.regionsOf.get(a) })
    }
    return out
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
  private means(ctx: Ctx, e: Empire, census: Census, add: (part: Part, glory: number) => void): void {
    const early = this.early()
    const held = census.held.get(e.id) ?? new Map<AreaId, number>()
    const { all: units, might } = census.units.get(e.id) ?? { all: 0, might: 0 }
    let lands = 0
    let income = 0
    let disorder = 0
    let cities = 0
    for (const [a, sure] of held) {
      if (ix(ctx).area.get(a)!.kind === 'land') lands += sure
      income += sure * this.incomeFrom(ctx, e, a)
      cities += sure * (ctx.g.areas[a]?.city ?? 0)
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
    add('land', early * WEIGHTS.land * lands)
    add('cities', early * WEIGHTS.city * cities)
    add('income', early * WEIGHTS.income * (income - Math.max(0, units - income)))
    add('units', early * WEIGHTS.unit * (units ? (useful * might) / units : 0))
    add('progress', early * WEIGHTS.level * e.level)
    add('leaders', early * WEIGHTS.leader * leaders)
    add('elites', early * WEIGHTS.elite * e.elites)
    add('artefacts', early * WEIGHTS.artefact * (markers + e.cardArtefacts.length))
    add('disorder', -early * WEIGHTS.disorder * disorder)
    add('capital', e.capital ? early * WEIGHTS.capital * (held.get(e.capital) ?? 0) : 0)
    add('money', purse)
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
      // The side that loses is wiped out, and the winner loses next to nothing: in 113 battles of its own games attackers kept
      // 99% of the units they won with and none of the others, defenders 92% and none.
      odds.set(`${mover}|${a}`, 0.99 * p)
      odds.set(`${enemy}|${a}`, 0.92 * (1 - p))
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

/** Whether an area counts in a category of areas, or of areas outside Europe. */
const scoresAs = (c: GloryCategory, x: Pick<Counted, 'land' | 'counts' | 'regions'>, europe: string | undefined): boolean =>
  x.counts && !(c.areaKind === 'land' && !x.land) && !(c.areaKind === 'sea' && x.land) && !(c.kind === 'nonEuropean' ? europe && inside(x, europe) : c.region && !inside(x, c.region))

const inside = (x: Pick<Counted, 'regions'>, region: string): boolean => region === 'world' || (x.regions?.has(region) ?? false)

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

/** The same seen from afar, where every step towards a rival's number counts for something: more the smaller the gap is for what both have. */
export function nearPlaces(v: number, rivals: number[], places: number): number {
  if (v <= 0 || places <= 0) return 0
  let ahead = 0
  for (const r of rivals) if (r > 0) ahead += sigmoid((r - v) / (0.5 + 0.3 * Math.max(r, v)))
  const x = places - ahead
  return x > 20 ? x : Math.log1p(Math.exp(x))
}
