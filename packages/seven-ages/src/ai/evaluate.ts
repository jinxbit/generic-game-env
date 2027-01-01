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

import { sorted, type Ctx } from '../engine/context.ts'
import { categoryValue, countsAsArea, extrasGlory, gloryCategoriesOf, religiousValue, resourceCounts } from '../engine/harvest.ts'
import { crossingDefence } from '../engine/manoeuvre.ts'
import { inRegion } from '../engine/map.ts'
import { effectiveTerrain, ROUGH_TERRAIN, terrainRow } from '../data/terrain.ts'
import { areaIncome, waterIncome } from '../engine/production.ts'
import { ageOfEmpire, allied, fortifiedFor, ix, religionsOf, stackOf, statsOf, unitType } from '../engine/query.ts'
import { gloryPrice, maxEmpires } from '../engine/turn.ts'
import type { Assessment, GoalId } from './goals/goal.ts'
import { Reach } from './reach.ts'
import { potentialOf, type Potential } from './analysis/potential.ts'
import { Room } from './room.ts'
import { counts, holders, jobsOf, worthOf, type Job } from './units.ts'
import { warStops } from './trades.ts'
import { tally } from './tally.ts'
import { WEIGHTS } from './weights.ts'
import type { AreaId, AreaState, Empire, EmpireId, GloryCategory, PlayerId, Religion, Unit } from '../types.ts'

export { sorted, WEIGHTS }

/** How many turns more a World war makes of it: of seven in ten full games each was ended by the United Nations within seven turns, one in an eleventh was never. */
const A_WAR = 3
/** How many turns the game is likely to last, this one included. */
export function turnsLeft(ctx: Ctx): number {
  const g = ctx.g
  const levels = Object.values(g.empires).map((e) => e.level)
  const top = Math.max(1, ...levels)
  // The leading empire's own pace, kept within what empires usually make in a turn.
  // Once a game has its pace it keeps it: one of 55 turns took 0.9 levels a turn, and with 1.5 at the least it looked half as long on turn 30.
  const least = WEIGHTS.whole && g.turn >= 8 ? 0.8 : 1.5
  const pace = Math.min(3, Math.max(least, top / Math.max(1, g.turn)))
  // The highest level stands still for turns, at the end of an age and at 49: ten full games (31 Dec 2026) went on for 14 turns from level 43, where 7.6 were expected, and
  // for 4 from 49, up to 14, where it was one. With fewer than four turns to go nobody is replaced any more.
  const byLevel = WEIGHTS.lasts && g.turn >= 8 ? Math.ceil(3 + (50 - top) / 0.85) + (warStops(ctx) ? A_WAR : 0) : Math.ceil((50 - top) / pace)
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

/**
 * What an empire holds, and what follows from that alone. Positions compared in
 * a decision differ by a move or a few, so most empires hold just what they did
 * in one looked at before: it is found again by comparing all it was made from,
 * as positions are changed in place.
 */
interface Holding {
  /** What it was made from: the empire's level, capital and homeland, whether elephants still count, and of each area how surely it is held and its state (`stateOf`). */
  level: number
  capital: AreaId | null
  homeland: AreaId | null
  modern: boolean
  climate: boolean
  areas: AreaId[]
  sure: number[]
  states: number[]
  /** Worked out when first asked for. */
  counted?: Counted[]
  values: Map<string, number>
  resources: Map<string, number[]>
  sums?: { lands: number; income: number; disorder: number; cities: number }
}

/** An area's state as far as `Holding` depends on it, in one number. */
const stateOf = (st: AreaState | undefined, id: EmpireId): number => (st ? 8 * st.city + (st.disordered ? 4 : 0) + (st.temple ? 2 : 0) + (st.heldBy === id ? 1 : 0) : -1)

/** Every empire's value in a category (undefined: it can't compete), by its place in the list of empires, and the places worked out from them. */
interface Column {
  values: (number | undefined)[]
  expected: Map<number, number>
  near: Map<number, number>
}

/** How many different holdings of an empire, and columns of a category, a decision keeps: the first, which it starts from, and the latest. */
const KEPT = 6

/** Adds to a list that keeps its first and its latest. */
function keep<T>(list: T[], item: T): T {
  if (list.length >= KEPT) list.splice(1, 1)
  list.push(item)
  return item
}

/** The values but one. */
function without(values: (number | undefined)[], i: number): number[] {
  const out: number[] = []
  for (let k = 0; k < values.length; k++) if (k !== i && values[k] !== undefined) out.push(values[k]!)
  return out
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

/** What an empire can still win (`Evaluator.futures`): glory at a Harvest now, for places it is near to, and for free areas in its reach. */
export interface Future {
  rate: number
  near: number
  reach: number
  income: number
  units: number
  doneFor: boolean
}

/** Turns before an empire can be done for. */
const SETTLED = 3
/** Income beyond one for each unit with which an empire can still build itself up. */
const SURPLUS = 2

export class Evaluator {
  private readonly categories = new Map<EmpireId, GloryCategory[]>()
  private readonly slow = new Map<string, number | null>()
  private readonly extras = new Map<EmpireId, number>()
  /** What each empire brings to the religions it follows, at the start. */
  private readonly devotion = new Map<EmpireId, string>()
  /** Whether a land area counts for an empire of an age: by the two, then by area. */
  private readonly counts = new Map<string, Map<AreaId, boolean>>()
  private readonly incomes = new Map<string, number>()
  private readonly holdings = new Map<EmpireId, Holding[]>()
  private readonly columns = new Map<string, Column[]>()
  private readonly steps = new Reach()
  readonly turns: number
  /** The cards worth starting an empire with, kept for the decision (./plans.ts `promising`). */
  promising?: ReadonlySet<number>
  /** What the player's goals add to a position's worth (./goals/index.ts `judge`). */
  private assessed: readonly Assessment[] | (() => readonly Assessment[]) = []
  private readonly me: PlayerId
  /** What a glory of a rival's counts against one of the player's own: more for a player who is ahead, for whom keeping the gap is enough (Lior, 27 Dec 2026). */
  readonly rivalry: number

  /** The same by player, where the one in front counts for more than the one behind (WEIGHTS.front): what helps everybody else helps the leader most. */
  private readonly shares = new Map<PlayerId, number>()

  private readonly base: Ctx
  private seen?: ReadonlyMap<EmpireId, Future>

  /**
   * What each of the player's empires can still win in the position the decision starts from, and whether it is done for (./goals/future.ts). In nine of its
   * own games (28 Dec 2026) those done for went on to earn 0.8 at a Harvest and the others 3.3, though what they held had been valued almost alike.
   */
  get futures(): ReadonlyMap<EmpireId, Future> {
    if (this.seen) return this.seen
    const seen = new Map<EmpireId, Future>()
    this.seen = seen
    const mine = Object.values(this.base.g.empires).filter((e) => e.owner === this.me)
    if (!mine.length || !WEIGHTS.doneFor) return seen
    const ctx = this.base
    const census = this.census(ctx)
    const [near, reach] = [new Map<EmpireId, number>(), new Map<EmpireId, number>()]
    const rates = this.harvest(ctx, census, new Set(), { near, reach })
    for (const { id, startedTurn } of mine) {
      const f = { rate: rates.get(id) ?? 0, near: near.get(id) ?? 0, reach: reach.get(id) ?? 0, income: this.sumsOf(ctx, ctx.g.empires[id], census.held.get(id) ?? new Map()).income, units: census.units.get(id)?.all ?? 0 }
      seen.set(id, { ...f, doneFor: ctx.g.turn - startedTurn >= SETTLED && f.rate + f.near + 0.7 * f.reach < WEIGHTS.doneFor && f.income - f.units <= SURPLUS && ((!WEIGHTS.foresee && !WEIGHTS.greedy) || this.potentialOf(id).near < WEIGHTS.doneFor) })
    }
    return seen
  }

  /** Whether one of the player's empires is done for. */
  doneFor(id: EmpireId): boolean {
    return this.futures.get(id)?.doneFor ?? false
  }

  /** The position the decision starts from. */
  get start(): Ctx {
    return this.base
  }

  private readonly open: boolean
  private readonly potentials = new Map<EmpireId, Potential>()

  /** What an empire could still earn from the position the decision starts from, and by which actions (./analysis/potential.ts). */
  potentialOf(id: EmpireId): Potential {
    let known = this.potentials.get(id)
    if (!known) this.potentials.set(id, (known = potentialOf(this.base, id, this.turns, !this.open)))
    return known
  }

  private readonly work = new Map<EmpireId, { jobs: Job[]; hold: number }>()
  private room?: Room

  /** What the units of one of the player's empires could do in the position the decision starts from (./units.ts). Null for an empire that is only being set up. */
  workOf(id: EmpireId): { jobs: readonly Job[]; hold: number } | null {
    const e = this.base.g.empires[id]
    if (!e || e.owner !== this.me || (this.base.g.step.kind === 'setup' && this.base.g.step.empireId === id)) return null
    let known = this.work.get(id)
    if (!known) {
      const ctx = this.base
      const census = this.census(ctx)
      const early = this.early()
      const horizon = Math.min(this.turns, WEIGHTS.horizon)
      const others = Object.values(ctx.g.empires).filter((x) => x.id !== id)
      const none = new Set<EmpireId>()
      const modern = Object.values(ctx.g.empires).some((x) => ageOfEmpire(x) >= 7)
      const contests = this.categoriesOf(ctx, e, none)
        .filter((c) => ['areas', 'nonEuropean', 'resource', 'homeland', 'ships', 'cavalry', 'landUnits'].includes(c.kind))
        .filter((c) => c.kind !== 'homeland' || (e.homeland && ctx.g.areas[e.homeland]?.heldBy !== id))
        .map((category) => {
          const alone = category.kind === 'homeland' || category.kind === 'resource'
          const of = (x: Empire) => (alone ? 0 : this.categoryOf(ctx, census, x, category, keyOf(category), none, this.holdingOf(ctx, census, x, modern)))
          return { category, value: of(e) ?? 0, rivals: alone ? [] : others.flatMap((x) => { const value = of(x); return value === null ? [] : [{ empire: x, value }] }) }
        })
      const worth = (v: number, rivals: number[], places: number) => horizon * expectedPlaces(v, rivals, places) + WEIGHTS.approach * early * nearPlaces(v, rivals, places)
      const wanted = contests.map((c) => c.category)
      const next = new Set(this.steps.within(ctx, e, census.held.get(id)?.keys() ?? [], (a) => (wanted.some((c) => counts(ctx, e, c, a)) ? 1 : 0)))
      const land = 0.5 * early * (WEIGHTS.land + 2 * WEIGHTS.income + (landAreas(ctx, id) < 4 ? WEIGHTS.foothold : 0))
      const defence = (a: AreaId, who: EmpireId) => stackStrength(ctx, a, who, this.me) + defences(ctx, a, who, ageOfEmpire(ctx.g.empires[who])) + edge(ctx.g.empires[who], e)
      known = { hold: holders(ctx, id), jobs: jobsOf(ctx, e, this.me, contests, worth, horizon, (this.room ??= new Room(ctx)), next, defence, land) }
      this.work.set(id, known)
    }
    return known
  }

  /** What `gone` of an empire's units and what they could have done are worth, one of them holding an area if `area` goes with them. */
  unitsLost(id: EmpireId, gone: number, area = false): number {
    const work = WEIGHTS.useful ? this.workOf(id) : null
    if (!work) return gone * WEIGHTS.unit * this.early()
    const spare = (this.base.g.empires[id] ? Object.values(this.base.g.units).filter((u) => u.empireId === id).length : 0) - work.hold
    return Math.max(0, worthOf(work.jobs, spare) - worthOf(work.jobs, spare - gone + (area ? 1 : 0)))
  }

  /** The chance that a Destiny finds an empire to start, once that is worked out (./player.ts `destinyWorth`). */
  found = 0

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

  /** How much more another empire of its own is wanted, for its goals' sake. */
  get urgency(): number {
    return Math.max(0, ...this.goals.map((goal) => goal.urgency ?? 0))
  }

  /** Whether an area is on the way to something its goals want. */
  onTheWay(area: AreaId): boolean {
    return this.goals.some((goal) => goal.towards?.has(area))
  }

  /** `base` is the position the decision starts from; the ones compared with it differ by a move or a few. */
  /** `open`: judged as anyone at the table could, without the cards in the player's hand: for what others are taken to want, and for what is shown. */
  constructor(position: Ctx, me: PlayerId, open = false) {
    this.open = open
    const base = sorted(position)
    this.base = base
    this.me = me
    this.turns = turnsLeft(base)
    const others = base.seats.filter((p) => p !== me).map((p) => base.g.players[p]?.glory ?? 0)
    const [mine, best] = [base.g.players[me]?.glory ?? 0, Math.max(0, ...others)]
    // A lead of a third over the best of the others is most of a sure one.
    const ahead = Math.tanh((mine - best) / (5 + 0.3 * Math.max(mine, best)))
    this.rivalry = (WEIGHTS.rivals * (1 + WEIGHTS.leading * ahead)) / Math.max(1, others.length)
    const usual = others.reduce((a, b) => a + b, 0) / Math.max(1, others.length)
    const front = base.seats.filter((p) => p !== me).map((p): [PlayerId, number] => [p, Math.exp(WEIGHTS.front * Math.tanh(((base.g.players[p]?.glory ?? 0) - usual) / (5 + 0.3 * usual)))])
    const all = front.reduce((n, [, x]) => n + x, 0)
    for (const [p, x] of front) this.shares.set(p, (this.rivalry * front.length * x) / all)
    for (const e of Object.values(base.g.empires)) {
      this.categories.set(e.id, gloryCategoriesOf(base, e))
      this.extras.set(e.id, extrasOf(base, e))
      if (WEIGHTS.fed) this.devotion.set(e.id, devotionOf(base, e))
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
    let total = 0
    for (const n of this.parts(ctx, fresh, unborn).values()) total += n
    return total
  }

  /** The same without what its goals say. */
  plain(ctx: Ctx): number {
    const kept = this.assessed
    this.assessed = []
    const worth = this.value(ctx)
    this.assessed = kept
    return worth
  }

  /** The same, by what it is made of. */
  parts(position: Ctx, fresh: ReadonlySet<EmpireId> = new Set(), unborn: EmpireId | null = null): Map<Part, number> {
    tally.positions++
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
    const rates = new Map<EmpireId, number>()
    for (const e of Object.values(g.empires)) {
      const alive = e.id === unborn ? 1 : (census.alive.get(e.id) ?? 0)
      rates.set(e.id, (income.get(e.id) ?? 0) * alive)
      const n = ((income.get(e.id) ?? 0) * horizon + (lasting.get(e.id) ?? 0) * longer) * alive
      const nearer = (near?.get(e.id) ?? 0) * WEIGHTS.approach * early * alive
      if (e.owner === this.me) {
        mine += alive
        add('harvests', n)
        add('approach', nearer)
        if (reach?.has(e.id)) add('reach', reach.get(e.id)! * WEIGHTS.reach * early * alive)
        // Money buys glory whatever becomes of the empire; the rest is only there to win it later.
        const doneFor = this.doneFor(e.id)
        this.means(ctx, e, census, (part, x) => doneFor && part !== 'money' ? undefined : add(part, x * alive))
      } else add('rivals', -(n + nearer) * (this.shares.get(e.owner) ?? this.rivalry))
    }
    add('room', WEIGHTS.freeSlot * early * Math.min(2, Math.max(0, maxEmpires(ctx) - mine)))
    add('cards', WEIGHTS.card * early * Math.min(8, g.players[this.me]?.hand.length ?? 0))
    for (const goal of this.goals) add(goal.id, goal.worth(ctx, rates))
    return parts
  }

  /** Glory in hand, less a share of the other players'. */
  glory(ctx: Ctx): number {
    const others = ctx.seats.filter((p) => p !== this.me)
    return others.reduce((n, p) => n - (ctx.g.players[p]?.glory ?? 0) * (this.shares.get(p) ?? this.rivalry), ctx.g.players[this.me]?.glory ?? 0)
  }

  /** What all the other empires would take at a Harvest now: the player's own in full, less the rivals' share. */
  elsewhere(ctx: Ctx, than: EmpireId | null): number {
    let n = 0
    for (const [id, glory] of this.harvest(ctx)) {
      const owner = ctx.g.empires[id].owner
      if (id !== than) n += owner === this.me ? glory : -glory * (this.shares.get(owner) ?? this.rivalry)
    }
    return n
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
    const holdings = this.holdingsOf(ctx, census, empires)
    const columns = new Map<string, Column>()
    const column = (c: GloryCategory): Column => {
      const key = keyOf(c)
      let col = columns.get(key)
      if (!col) columns.set(key, (col = this.columnOf(key, empires.map((e, i) => this.categoryOf(ctx, census, e, c, key, fresh, holdings[i]) ?? undefined))))
      return col
    }
    const out = new Map<EmpireId, number>()
    const moved = WEIGHTS.fed ? this.religionsMoved(ctx, fresh) : null
    empires.forEach((e, i) => {
      let n = 0
      let nearer = 0
      for (const c of this.categoriesOf(ctx, e, fresh)) {
        // It gets its homeland with its capital, at the end of its set-up.
        if (c.kind === 'homeland' && !e.homeland && WEIGHTS.settle) n += 1
        else if (c.kind === 'homeland') n += 2 * (e.homeland ? census.held.get(e.id)?.get(e.homeland) ?? 0 : 0) - 1
        else if (c.kind === 'resource') for (const sure of this.resourcesOf(ctx, e, c, holdings[i])) n += sure
        else {
          const col = column(c)
          if (col.values[i] === undefined) continue
          n += placesIn(col, i, c.n ?? 1)
          if (near) nearer += nearIn(col, i, c.n ?? 1)
        }
      }
      near?.set(e.id, nearer)
      if (reach && e.owner === this.me) reach.set(e.id, this.reachOf(ctx, census, e, i, fresh, column))
      const extras = fresh.has(e.id) || !this.extras.has(e.id) || (moved?.size && religionsOf(e).some((r) => moved.has(r))) ? extrasOf(ctx, e) : this.extras.get(e.id)!
      lasting?.set(e.id, extras)
      out.set(e.id, n + extras)
    })
    return out
  }

  /**
   * The religions whose glory is shared out anew, because an empire took one up, gave it up, left the map or changed what its temples count for. The
   * table pays the leaders more the more follow a religion, so one that follows without leading only feeds the others (Lior, 28 Dec 2026).
   */
  private religionsMoved(ctx: Ctx, fresh: ReadonlySet<EmpireId>): Set<string> {
    const moved = new Set<string>()
    for (const [id, was] of this.devotion) {
      const e = ctx.g.empires[id]
      if (e && !fresh.has(id)) continue
      const is = e ? devotionOf(ctx, e) : ''
      if (is !== was) for (const r of [...religionsOf(this.base.g.empires[id]), ...(e ? religionsOf(e) : [])]) moved.add(r)
    }
    return moved
  }

  /** What each empire holds in this position, from an earlier one where that is the same. */
  private holdingsOf(ctx: Ctx, census: Census, empires: Empire[]): Holding[] {
    const modern = empires.some((x) => ageOfEmpire(x) >= 7)
    return empires.map((e) => this.holdingOf(ctx, census, e, modern))
  }

  private holdingOf(ctx: Ctx, census: Census, e: Empire, modern: boolean): Holding {
    const held = census.held.get(e.id)
    const { areas, climateCollapsed: climate } = ctx.g
    let list = this.holdings.get(e.id)
    if (!list) this.holdings.set(e.id, (list = []))
    search: for (let k = list.length - 1; k >= 0; k--) {
      const h = list[k]
      if (h.areas.length !== (held?.size ?? 0) || h.level !== e.level || h.capital !== e.capital || h.homeland !== e.homeland || h.modern !== modern || h.climate !== climate) continue
      let i = 0
      if (held) for (const [a, sure] of held) {
        if (h.areas[i] !== a || h.sure[i] !== sure || h.states[i] !== stateOf(areas[a], e.id)) continue search
        i++
      }
      return h
    }
    const ids = [...(held?.keys() ?? [])]
    return keep(list, { level: e.level, capital: e.capital, homeland: e.homeland, modern, climate, areas: ids, sure: [...(held?.values() ?? [])], states: ids.map((a) => stateOf(areas[a], e.id)), values: new Map(), resources: new Map() })
  }

  private columnOf(key: string, values: (number | undefined)[]): Column {
    let list = this.columns.get(key)
    if (!list) this.columns.set(key, (list = []))
    search: for (let k = list.length - 1; k >= 0; k--) {
      const known = list[k].values
      if (known.length !== values.length) continue
      for (let i = 0; i < values.length; i++) if (known[i] !== values[i]) continue search
      return list[k]
    }
    return keep(list, { values, expected: new Map(), near: new Map() })
  }

  /** How surely it holds each area that scores for a resource. */
  private resourcesOf(ctx: Ctx, e: Empire, c: GloryCategory, h: Holding): number[] {
    let known = h.resources.get(c.resource!)
    if (!known) h.resources.set(c.resource!, (known = h.sure.filter((_, i) => !ctx.g.areas[h.areas[i]]?.disordered && resourceCounts(ctx, e, c.resource!, h.areas[i]))))
    return known
  }

  /** Glory at a Harvest that the free areas within an empire's reach would add, and a temple of the religion its card scores; steps towards a place included. */
  private reachOf(ctx: Ctx, census: Census, e: Empire, i: number, fresh: ReadonlySet<EmpireId>, column: (c: GloryCategory) => Column): number {
    const all = this.categoriesOf(ctx, e, fresh)
    let n = 0
    const add = (c: GloryCategory, more: number, v: number | undefined, share = 1) => {
      if (v === undefined || more <= 0) return
      const rivals = without(column(c).values, i)
      const worth = (x: number) => expectedPlaces(x, rivals, c.n ?? 1) + WEIGHTS.approach * nearPlaces(x, rivals, c.n ?? 1)
      n += share * (worth(v + more) - worth(v))
    }
    for (const c of all) if (c.kind === 'religion' && c.religion && ctx.opts.deusVult) add(c, this.templeOf(ctx, census, e), column(c).values[i] ?? 0, this.faith(ctx, census, e, c.religion))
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
      else add(c, more, column(c).values[i])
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

  private categoryOf(ctx: Ctx, census: Census, e: Empire, c: GloryCategory, key: string, fresh: ReadonlySet<EmpireId>, h: Holding): number | null {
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
        const known = fresh.has(e.id) ? undefined : this.slow.get(`${e.id}|${key}`)
        return known === undefined ? categoryValue(ctx, e, c) : known
      }
      case 'nonEuropean':
        if (!e.capital || !ctx.g.map.europe || !inRegion(ix(ctx), e.capital, ctx.g.map.europe)) return null
    }
    let v = h.values.get(key)
    if (v !== undefined) return v
    const { europe } = ctx.g.map
    v = 0
    for (const x of (h.counted ??= this.countedAreas(ctx, census, e))) {
      if (c.kind === 'cities') v += x.sure * x.city
      else if (scoresAs(c, x, europe)) v += x.sure
    }
    h.values.set(key, v)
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
  private means(ctx: Ctx, e: Empire, census: Census, add: (part: Part, glory: number) => void, h: Holding = this.holdingOf(ctx, census, e, Object.values(ctx.g.empires).some((x) => ageOfEmpire(x) >= 7))): void {
    const early = this.early()
    const held = census.held.get(e.id) ?? new Map<AreaId, number>()
    const { all: units, might, ships } = census.units.get(e.id) ?? { all: 0, might: 0, ships: 0 }
    const { lands, income, disorder, cities } = (h.sums ??= this.sumsOf(ctx, e, held))
    // One in a battle lives or falls with its side.
    const leaders = Object.values(ctx.g.leaders).reduce((n, l) => n + (l.empireId === e.id ? held.get(l.area) ?? 0 : 0), 0)
    const markers = h.areas.reduce((n, a) => n + (ctx.g.areas[a]?.artefacts.length ? ctx.g.areas[a].artefacts.filter((m) => m.empireId === e.id).length : 0), 0)
    // Units past what the empire can use or feed are only a cost.
    const useful = Math.min(units, 1.7 * lands + 3)
    // Half the income is the next Production's to spend; what is over buys glory at the end.
    const spend = Math.min(e.money, 30)
    const price = gloryPrice(ctx, e)
    const purse = this.turns <= 2 ? (e.money / price) * 0.9 : spend * Math.max(WEIGHTS.money * early, 0.9 / price) + (e.money - spend) * (0.9 / price)
    add('land', early * (WEIGHTS.land * lands + WEIGHTS.foothold * Math.min(4, lands)))
    add('cities', early * WEIGHTS.city * cities)
    // Units are worth what they could still do from here, less their upkeep; one that has nothing to do is only that (./units.ts).
    const work = WEIGHTS.useful ? this.workOf(e.id) : null
    add('income', early * WEIGHTS.income * (income - Math.max(0, units - income) - (work ? units : 0)))
    add('units', work ? (units ? (worthOf(work.jobs, units - work.hold) * might) / units : 0) : early * WEIGHTS.unit * (units ? (useful * might) / units : 0))
    // On an island nothing goes anywhere without a ship, and one alone is soon lost to a storm or a rival's fleet.
    if (WEIGHTS.spareShip && ships && this.cutOff(ctx, held)) add('units', early * WEIGHTS.spareShip * Math.min(2, ships))
    add('progress', early * WEIGHTS.level * e.level)
    add('leaders', early * WEIGHTS.leader * leaders)
    add('elites', early * WEIGHTS.elite * e.elites)
    add('artefacts', early * WEIGHTS.artefact * (markers + e.cardArtefacts.length))
    add('disorder', -early * WEIGHTS.disorder * disorder)
    add('capital', e.capital ? early * WEIGHTS.capital * (held.get(e.capital) ?? 0) : 0)
    add('money', purse)
  }

  /** Whether no other land borders what an empire holds. */
  private cutOff(ctx: Ctx, held: ReadonlyMap<AreaId, number>): boolean {
    const m = ix(ctx)
    const land = (a: AreaId) => m.area.get(a)!.kind === 'land'
    let any = false
    for (const a of held.keys()) {
      if (!land(a)) continue
      any = true
      for (const b of m.neighbours.get(a) ?? []) if (land(b) && !held.has(b)) return false
    }
    return any
  }

  /** Its lands, income, disorder and cities, each area by how surely it is held. */
  private sumsOf(ctx: Ctx, e: Empire, held: ReadonlyMap<AreaId, number>): NonNullable<Holding['sums']> {
    const sums = { lands: 0, income: 0, disorder: 0, cities: 0 }
    for (const [a, sure] of held) {
      if (ix(ctx).area.get(a)!.kind === 'land') sums.lands += sure
      sums.income += sure * this.incomeFrom(ctx, e, a)
      sums.cities += sure * (ctx.g.areas[a]?.city ?? 0)
      if (ctx.g.areas[a]?.disordered) sums.disorder += sure
    }
    return sums
  }

  /** The chance that an empire's galleys in a sea area stay afloat, where it isn't sure: with no coast of their own beside them they sink when the action ends (06.014), long before a Harvest. An area held by them alone goes with them. */
  private adrift(ctx: Ctx, held: Census['held']): Map<string, number> {
    const m = ix(ctx)
    const out = new Map<string, number>()
    for (const [a, here] of ctx.unitsByArea!) {
      if (m.area.get(a)!.kind === 'land') continue
      for (const id of new Set(here.map((u) => u.empireId))) {
        if (id === 'kingdom') continue
        const own = here.filter((u) => u.empireId === id)
        if (!own.some((u) => unitType(u.type).galley) || Object.values(ctx.g.leaders).some((l) => l.area === a && l.empireId === id && l.types.includes('explorer'))) continue
        const areas = held.get(id)
        const coast = Math.max(0, ...(m.neighbours.get(a) ?? []).map((n) => (m.area.get(n)!.kind === 'land' ? areas?.get(n) ?? 0 : 0)))
        if (coast === 1) continue
        out.set(`${id}|${a}`, coast)
        if (own.every((u) => unitType(u.type).galley) && areas?.has(a)) {
          if (coast) areas.set(a, areas.get(a)! * coast)
          else areas.delete(a)
        }
      }
    }
    return out
  }

  private census(position: Ctx): Census {
    const ctx = sorted(position)
    const g = ctx.g
    const held: Census['held'] = new Map()
    const units: Census['units'] = new Map()
    const hold = (id: EmpireId | 'kingdom', a: AreaId, sure: number) => {
      if (id === 'kingdom' || sure <= 0) return
      let areas = held.get(id)
      if (!areas) held.set(id, (areas = new Map()))
      areas.set(a, sure)
    }
    // Where the acting empire's movement or set-up would end in a battle, both sides hold the area by their chances.
    const mover = 'empireId' in g.step && ['move', 'conflicts', 'setup'].includes(g.step.kind) ? g.step.empireId : null
    const odds = new Map<string, number>()
    const alive = new Map<EmpireId, number>()
    /** Where more than one stands. */
    const shared: [AreaId, Set<EmpireId | 'kingdom'>][] = []
    for (const [a, here] of ctx.unitsByArea!) {
      const first = here[0].empireId
      if (here.every((u) => u.empireId === first)) {
        hold(first, a, 1)
        if (first !== 'kingdom') alive.set(first, 1)
        continue
      }
      const holder = g.areas[a]?.heldBy ?? null
      const who = new Set(here.map((u) => u.empireId))
      shared.push([a, who])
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
    for (const [a, who] of shared) for (const id of who) if (id !== 'kingdom') alive.set(id, 1 - (1 - (alive.get(id) ?? 0)) * (odds.has(`${id}|${a}`) ? 1 - (held.get(id)?.get(a) ?? 0) : 0))
    const adrift = WEIGHTS.sinking ? this.adrift(ctx, held) : new Map<string, number>()
    for (const u of Object.values(g.units)) {
      if (u.empireId === 'kingdom') continue
      let n = units.get(u.empireId)
      if (!n) units.set(u.empireId, (n = { ships: 0, cavalry: 0, land: 0, all: 0, might: 0 }))
      const stays = adrift.size && unitType(u.type).galley ? (adrift.get(`${u.empireId}|${u.area}`) ?? 1) : 1
      const sure = stays * (odds.size ? (odds.get(`${u.empireId}|${u.area}`) ?? 1) : 1)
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

const landAreas = (ctx: Ctx, id: EmpireId): number => Object.keys(ctx.g.areas).filter((a) => ctx.g.areas[a].heldBy === id && ix(ctx).area.get(a)!.kind === 'land').length

/** Whether an area counts in a category of areas, or of areas outside Europe. */
const scoresAs = (c: GloryCategory, x: Pick<Counted, 'land' | 'counts' | 'regions'>, europe: string | undefined): boolean =>
  x.counts && !(c.areaKind === 'land' && !x.land) && !(c.areaKind === 'sea' && x.land) && !(c.kind === 'nonEuropean' ? europe && inside(x, europe) : c.region && !inside(x, c.region))

const inside = (x: Pick<Counted, 'regions'>, region: string): boolean => region === 'world' || (x.regions?.has(region) ?? false)

/** The religions an empire follows, and what its temples of each count for. */
const devotionOf = (ctx: Ctx, e: Empire): string => religionsOf(e).map((r) => (e.renouncedReligions.includes(r) ? r : `${r} ${religiousValue(ctx, e, r)}`)).join()

/** Glory beyond the card's categories: temples, holy sites, Hinduism (engine/harvest.ts). */
function extrasOf(ctx: Ctx, e: Empire): number {
  const { religion, hinduism } = extrasGlory(ctx, e)
  return religion + hinduism
}

/**
 * Glory for having `v` in a category that pays `places`, places − 1, … 1 to
 * the most, the next, …: the place each rival leaves it, by how far apart they
 * are. Nothing for a value of 0 (11.005).
 */
export function expectedPlaces(v: number, rivals: number[], places: number, more: [number, number][] = []): number {
  if (v <= 0 || places <= 0) return 0
  const blur = Math.max(0.35, 0.1 * v)
  let ahead = 0
  for (const r of rivals) if (r > 0) ahead += sigmoid((r - v) / blur)
  for (const [r, n] of more) ahead += n * sigmoid((r - v) / blur)
  const x = places - ahead
  // max(0, x), rounded off at the corner.
  const soft = 0.3
  return x > 6 ? x : soft * Math.log1p(Math.exp(x / soft))
}

/** `expectedPlaces` for the empire at `i` of a column, worked out once. */
function placesIn(col: Column, i: number, places: number): number {
  const key = 100 * i + places
  let known = col.expected.get(key)
  if (known === undefined) col.expected.set(key, (known = expectedPlaces(col.values[i]!, without(col.values, i), places)))
  return known
}

/** `nearPlaces` for the empire at `i` of a column, worked out once. */
function nearIn(col: Column, i: number, places: number): number {
  const key = 100 * i + places
  let known = col.near.get(key)
  if (known === undefined) col.near.set(key, (known = nearPlaces(col.values[i]!, without(col.values, i), places)))
  return known
}

/** The same seen from afar, where every step towards a rival's number counts for something: more the smaller the gap is for what both have. */
export function nearPlaces(v: number, rivals: number[], places: number): number {
  if (v <= 0 || places <= 0) return 0
  let ahead = 0
  for (const r of rivals) if (r > 0) ahead += sigmoid((r - v) / (0.5 + 0.3 * Math.max(r, v)))
  const x = places - ahead
  const near = x > 20 ? x : Math.log1p(Math.exp(x))
  // A place it already has is paid at the Harvests: only the way to the next one is left to count.
  return WEIGHTS.won ? Math.max(0, near - WEIGHTS.won * expectedPlaces(v, rivals, places)) : near
}
