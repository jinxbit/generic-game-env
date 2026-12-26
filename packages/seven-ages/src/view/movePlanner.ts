// Planning a Manoeuvre on the map: the player queues several moves and submits
// them as one MOVES action. Nothing here decides what's legal — every queued
// move, and every candidate destination, is tried with the engine's own
// move() on a scratch copy of the game, so the planner can only offer what the
// rules would accept.
//
// The scratch copy is light on purpose: only what move() can change is copied
// (units, leaders, areas, the step, the narration; and for a special it sets
// off, empires, players and the chronicle); the map keeps its identity, so the
// engine's map index (cached per map object) is reused. Trying whether a move
// is legal (destinations, canMove) copies nothing: checkMove only reads.

import type { GameState } from '../rules.ts'
import { clone, type Ctx } from '../engine/context.ts'
import { checkMove, move } from '../engine/manoeuvre.ts'
import { ix, statsOf, UNIT_TYPE } from '../engine/query.ts'
import type { AreaId, GameData, LeaderId, PlayerId, Unit, UnitId } from '../types.ts'

export interface PlannedMove {
  unitIds: UnitId[]
  leaderIds: LeaderId[]
  path: AreaId[]
  /** Where the stack starts (for showing the plan; not sent). */
  from?: AreaId
}

/** The engine's context over `g` itself, not a copy. */
function planning(state: GameState, g: GameData): Ctx {
  return {
    g,
    rng: {} as Ctx['rng'],
    opts: state.options,
    seats: state.turnOrder,
    names: Object.fromEntries(state.players.map((p) => [p.id, p.displayName])),
  }
}

/** A context for trying moves on `g` as it stands: they are only checked (checkMove), nothing is changed, so its units are indexed by area once. */
function reading(state: GameState, g: GameData): Ctx {
  const unitsByArea = new Map<AreaId, Unit[]>()
  for (const u of Object.values(g.units)) {
    const here = unitsByArea.get(u.area)
    if (here) here.push(u)
    else unitsByArea.set(u.area, [u])
  }
  return { ...planning(state, g), unitsByArea }
}

/** A light copy of the game to carry moves out on. */
function scratch(state: GameState, g: GameData): Ctx {
  return planning(state, { ...g, units: clone(g.units), leaders: clone(g.leaders), areas: clone(g.areas), step: clone(g.step), empires: shallow(g.empires), players: shallow(g.players), chronicle: g.chronicle.slice(), lastEvents: [] })
}

/** A record with each of its entries copied one level deep. */
function shallow<T extends object>(record: Record<string, T>): Record<string, T> {
  return Object.fromEntries(Object.entries(record).map(([k, v]) => [k, { ...v }]))
}

/** The game after the queued moves, or the first one the rules refuse (with why). */
export function applyPlan(state: GameState, me: PlayerId, plan: PlannedMove[]): { g: GameData; error: string | null; narration: string[] } {
  const ctx = scratch(state, state.game)
  for (let i = 0; i < plan.length; i++) {
    try {
      move(ctx, me, plan[i].unitIds, plan[i].leaderIds, plan[i].path)
    } catch (e) {
      return { g: ctx.g, error: `Move ${i + 1}: ${(e as Error).message}`, narration: ctx.g.lastEvents }
    }
  }
  return { g: ctx.g, error: null, narration: ctx.g.lastEvents }
}

/** Units of the manoeuvring empire in an area that may still move this action. */
export function movableUnits(g: GameData, area: AreaId): Unit[] {
  const s = g.step
  if (s.kind !== 'move') return []
  return Object.values(g.units).filter((u) => u.area === area && u.empireId === s.empireId && !u.landed)
}

/** Movement points a unit has left this action. */
export function movesLeft(u: Unit): number {
  return UNIT_TYPE[u.type].cls === 'starwars' ? Infinity : Math.max(0, statsOf(u).move - u.mp)
}

/** Whether a unit has moved in this movement: then it can't board a ship, nor go with a leader (rules version 58). */
const hasMoved = (g: GameData, id: UnitId) => (g.step.kind === 'move' && g.step.moved?.includes(id) ? 1 : 0)

/**
 * One ship of each kind of the empire in an area that may still sail. A land
 * unit is tried aboard each: they differ in reach (a Galley can't enter an
 * ocean, 06.014), so where one can't carry it, another may.
 */
function shipKinds(g: GameData, area: AreaId, empireId: string): Unit[] {
  const kinds = new Map<string, Unit>()
  for (const x of Object.values(g.units)) {
    if (x.area !== area || x.empireId !== empireId || UNIT_TYPE[x.type].cls !== 'ship' || x.landed || movesLeft(x) <= 0) continue
    const k = `${x.type}|${x.set}|${x.mp}|${x.coast?.sea ?? ''}|${hasMoved(g, x.id)}`
    if (!kinds.has(k)) kinds.set(k, x)
  }
  return [...kinds.values()]
}

/** What checkMove answers, or null where the rules refuse. */
function tryMove(ctx: Ctx, me: PlayerId, unitIds: UnitId[], leaderIds: LeaderId[], path: AreaId[], onward = false): ReturnType<typeof checkMove> | null {
  try {
    return checkMove(ctx, me, unitIds, leaderIds, path, onward)
  } catch {
    return null
  }
}

/**
 * Whether a unit may still make any move this action, as the rules see it: one
 * step anywhere the engine accepts, alone or with what it would need from its
 * area — a ship to carry it, the area's leaders (a Strategist, 06.074).
 */
export function canMove(state: GameState, g: GameData, me: PlayerId, id: UnitId): boolean {
  const u = g.units[id]
  if (!u || u.landed || movesLeft(u) <= 0) return false
  const m = ix({ g } as Ctx)
  const leaders = Object.values(g.leaders).filter((l) => l.area === u.area && l.empireId === u.empireId).map((l) => l.id)
  const stacks: [UnitId[], LeaderId[]][] = [[[id], []]]
  if (leaders.length) stacks.push([[id], leaders])
  if (UNIT_TYPE[u.type].cls !== 'ship') for (const ship of shipKinds(g, u.area, u.empireId)) stacks.push([[id, ship.id], []], [[id, ship.id], leaders])
  const steps = UNIT_TYPE[u.type].cls === 'starwars' ? g.map.areas.map((a) => a.id).filter((a) => a !== u.area) : (m.neighbours.get(u.area) ?? [])
  const ctx = reading(state, g)
  return stacks.some(([units, ls]) =>
    steps.some((to) => {
      if (tryMove(ctx, me, units, ls, [to])) return true
      // Only past it, not into it: whether they get anywhere from there.
      return Boolean(tryMove(ctx, me, units, ls, [to], true)) && destinations(state, g, me, units, ls).size > 0
    }),
  )
}

/**
 * Every area the stack can end its move in, with the cheapest path the rules
 * accept (by the most movement points any unit of it spends, then by length).
 * Paths are grown one area at a time, also through areas the stack may pass but
 * not stop in: a sea held by an empire whose fleet it, or an earlier move, went
 * past (06.018). Past whom a path went decides where it may end, so paths that
 * went past different empires are kept apart.
 */
export function destinations(state: GameState, g: GameData, me: PlayerId, unitIds: UnitId[], leaderIds: LeaderId[]): Map<AreaId, AreaId[]> {
  const out = new Map<AreaId, AreaId[]>()
  if (!unitIds.length) return out
  const from = g.units[unitIds[0]]?.area
  if (!from) return out
  const m = ix({ g } as Ctx)
  const ctx = reading(state, g)
  // Star Wars go anywhere in one move (06.005).
  if (unitIds.every((id) => UNIT_TYPE[g.units[id].type].cls === 'starwars')) {
    for (const a of g.map.areas) if (a.id !== from && tryMove(ctx, me, unitIds, leaderIds, [a.id])) out.set(a.id, [a.id])
    return out
  }
  const spent = (r: ReturnType<typeof checkMove>) => Math.max(0, ...r.used.values())
  /** The cheapest way to stop in each area, and to be in it having gone past the same empires. */
  const stop = new Map<AreaId, number>()
  const best = new Map<string, number>()
  let frontier: AreaId[][] = [[]]
  for (let depth = 0; depth < 10 && frontier.length; depth++) {
    const next: AreaId[][] = []
    for (const path of frontier) {
      const at = path.length ? path[path.length - 1] : from
      for (const n of m.neighbours.get(at) ?? []) {
        if (n === from || path.includes(n)) continue
        const to = [...path, n]
        const ends = tryMove(ctx, me, unitIds, leaderIds, to)
        const there = ends ?? tryMove(ctx, me, unitIds, leaderIds, to, true)
        if (!there) continue
        const cost = spent(there)
        if (ends && cost < (stop.get(n) ?? Infinity)) {
          stop.set(n, cost)
          out.set(n, to)
        }
        const key = `${n}|${[...new Set(there.slipped)].sort().join()}`
        if ((best.get(key) ?? Infinity) <= cost) continue
        best.set(key, cost)
        next.push(to)
      }
    }
    frontier = next
  }
  return out
}

/** The plan without these units and leaders (moves left empty are dropped). */
export function without(plan: PlannedMove[], units: UnitId[], leaders: LeaderId[]): PlannedMove[] {
  return plan
    .map((mv) => ({ ...mv, unitIds: mv.unitIds.filter((id) => !units.includes(id)), leaderIds: mv.leaderIds.filter((id) => !leaders.includes(id)) }))
    .filter((mv) => mv.unitIds.length > 0)
}

/** Alike units that can reach an area: from where they really stand (`start`), along the cheapest path. */
export interface Reacher {
  start: AreaId
  /** All the alike units there (same type, counter set, movement spent, aboard or not, planned or not, coast). */
  unitIds: UnitId[]
  path: AreaId[]
  /** Already part of the plan: sending them here replaces their move. */
  redirect: boolean
  /** Land units that get there only aboard a ship from their area (06.010: one per ship) — pick a ship too. This is one that can carry them there. */
  byShip?: UnitId
  /** Leaders of their area they get there only with — in the Strategist's movement, a Strategist (06.074); picking the units picks them too. */
  leaderIds?: LeaderId[]
}

/**
 * Destination first: every area the manoeuvring empire's units can reach, with who
 * can reach it. Each kind of unit in each area is tried alone with the
 * engine's move() (`destinations`), measured from where it really stands with
 * the rest of the plan in place — so a planned unit counts from its start
 * (picking it redirects it), as on the map.
 */
export function reachers(state: GameState, me: PlayerId, plan: PlannedMove[]): Map<AreaId, Reacher[]> {
  return finish(reachersInSteps(state, me, plan))
}

function finish<T>(steps: Generator<void, T>): T {
  for (;;) {
    const r = steps.next()
    if (r.done) return r.value
  }
}

/** `reachers`, one kind of unit in one area at a time, so it can be worked out in small pieces (ReachAhead). */
function* reachersInSteps(state: GameState, me: PlayerId, plan: PlannedMove[]): Generator<void, Map<AreaId, Reacher[]>> {
  const g = state.game
  const s = g.step
  const out = new Map<AreaId, Reacher[]>()
  if (s.kind !== 'move') return out
  const planned = new Set(plan.flatMap((mv) => mv.unitIds))
  const groups = new Map<string, Unit[]>()
  for (const u of Object.values(g.units)) {
    if (u.empireId !== s.empireId || u.landed || movesLeft(u) <= 0) continue
    const k = `${u.area}|${u.type}|${u.set}|${u.mp}|${u.aboard ? 1 : 0}|${planned.has(u.id) ? 1 : 0}|${u.coast?.sea ?? ''}|${hasMoved(g, u.id)}`
    groups.set(k, [...(groups.get(k) ?? []), u])
  }
  // The same for every unit not in the plan.
  let whole: GameData | null = null
  for (const units of groups.values()) {
    yield
    const rep = units[0]
    const rest = planned.has(rep.id) ? applyPlan(state, me, without(plan, [rep.id], [])).g : (whole ??= applyPlan(state, me, plan).g)
    // Alone first; else with one leader of their area at a time — in the Strategist's movement only units stacked with a Strategist move (06.074).
    const leaders = Object.values(rest.leaders).filter((l) => l.area === rep.area && l.empireId === s.empireId).map((l) => l.id)
    const reached = new Set<AreaId>()
    const add = (unitIds: UnitId[], byShip?: UnitId) => {
      for (const ls of [[], ...leaders.map((l) => [l])]) {
        for (const [to, path] of destinations(state, rest, me, unitIds, ls)) {
          if (reached.has(to)) continue
          reached.add(to)
          out.set(to, [...(out.get(to) ?? []), { start: rep.area, unitIds: units.map((u) => u.id), path, redirect: planned.has(rep.id), ...(byShip ? { byShip } : {}), ...(ls.length ? { leaderIds: ls } : {}) }])
        }
      }
    }
    add([rep.id])
    // Overseas: a land unit aboard a ship of its area reaches more, each kind of ship its own way.
    if (UNIT_TYPE[rep.type].cls === 'ship') continue
    for (const ship of shipKinds(rest, rep.area, rep.empireId)) add([rep.id, ship.id], ship.id)
  }
  return out
}

/** What the plan leaves when the moves to `target` are taken out: what `target`'s own reachers are measured with. */
export function planBesides(plan: PlannedMove[], target: AreaId): PlannedMove[] {
  return plan.filter((mv) => mv.path[mv.path.length - 1] !== target)
}

/**
 * The reachers of one position, worked out ahead while the player thinks
 * (Lior, 25 Dec 2026: pressing an area had a delay) and kept per plan. The
 * same plan answers for every area it sends nobody to, so with it done a press
 * on any of those only looks its answer up. What isn't ready when asked for is
 * finished on the spot.
 */
export class ReachAhead {
  private done = new Map<string, Map<AreaId, Reacher[]>>()
  private under = new Map<string, Generator<void, Map<AreaId, Reacher[]>>>()
  private state: GameState
  private me: PlayerId

  constructor(state: GameState, me: PlayerId) {
    this.state = state
    this.me = me
  }

  get(plan: PlannedMove[]): Map<AreaId, Reacher[]> {
    const key = JSON.stringify(plan)
    return this.done.get(key) ?? this.keep(key, finish(this.steps(key, plan)))
  }

  /** One more piece of the first of these plans not worked out yet; false when all are. */
  work(plans: PlannedMove[][]): boolean {
    for (const plan of plans) {
      const key = JSON.stringify(plan)
      if (this.done.has(key)) continue
      const r = this.steps(key, plan).next()
      if (r.done) this.keep(key, r.value)
      return true
    }
    return false
  }

  private steps(key: string, plan: PlannedMove[]): Generator<void, Map<AreaId, Reacher[]>> {
    const steps = this.under.get(key) ?? reachersInSteps(this.state, this.me, plan)
    this.under.set(key, steps)
    return steps
  }

  private keep(key: string, reach: Map<AreaId, Reacher[]>): Map<AreaId, Reacher[]> {
    this.under.delete(key)
    this.done.set(key, reach)
    return reach
  }
}

/** Units (and leaders) picked in one start area, to send to the target. */
export interface Pick {
  start: AreaId
  unitIds: UnitId[]
  leaderIds: LeaderId[]
}

/**
 * Sends the picks to `target` as one move per start area (each area's units
 * are one stack), replacing any planned moves of those units. Each move's path
 * is the cheapest the engine accepts, found with the earlier picks in place;
 * `problems` says which start area's stack can't go (then nothing is added
 * for it), and `error` is the rules' refusal of the whole new plan, if any —
 * what only fails in combination.
 */
export function movesTo(state: GameState, me: PlayerId, plan: PlannedMove[], target: AreaId, picks: Pick[]): { plan: PlannedMove[]; problems: Record<AreaId, string>; error: string | null } {
  const chosen = picks.filter((p) => p.unitIds.length)
  let next = without(
    plan,
    chosen.flatMap((p) => p.unitIds),
    chosen.flatMap((p) => p.leaderIds),
  )
  const problems: Record<AreaId, string> = {}
  for (const p of chosen) {
    // Together if they can, else split (land overland, ships by sea, a ship carrying one: `routes`).
    const legs = routes(state, me, next, p.unitIds, p.leaderIds).get(target)
    if (!legs) {
      const g = state.game
      const shipless = !p.unitIds.some((id) => UNIT_TYPE[g.units[id]?.type]?.cls === 'ship')
      problems[p.start] = shipless && reachers(state, me, plan).get(target)?.some((r) => r.byShip && r.start === p.start) ? 'These need a ship: pick one here too (one land unit per ship).' : (emptiedOnTheWay(state, me, next, p, target) ?? leaveOne(state, me, next, p, target) ?? 'These can’t get there, together or split.')
      continue
    }
    next = [...next, ...legs.map(({ unitIds, leaderIds, path, from }) => ({ unitIds, leaderIds, path, from }))]
  }
  return { plan: next, problems, error: applyPlan(state, me, next).error }
}

/** When the stack would empty its start area (06.021), the rules' own words for it — the move tried along the path its units take on their own. Null otherwise. */
function leaveOne(state: GameState, me: PlayerId, plan: PlannedMove[], p: Pick, target: AreaId): string | null {
  const walked = reachers(state, me, plan).get(target)?.find((r) => r.start === p.start && !r.byShip)?.path
  for (const path of [[target], ...(walked ? [walked] : [])]) {
    const error = applyPlan(state, me, [...plan, { unitIds: p.unitIds, leaderIds: p.leaderIds, path }]).error
    if (error && /06\.021/.test(error)) return error.replace(/^Move \d+: /, '')
  }
  return null
}

/**
 * When a stack could reach `target` only by passing through a land area it
 * would leave empty (rules version 6, 06.021), says which — so the planner can
 * tell the player to stop there first and leave a unit. Null otherwise.
 */
function emptiedOnTheWay(state: GameState, me: PlayerId, plan: PlannedMove[], p: Pick, target: AreaId): string | null {
  if (!state.game.leaveBehind) return null
  const relaxed = { ...state, game: { ...state.game, leaveBehind: false } }
  const legs = routes(relaxed, me, plan, p.unitIds, p.leaderIds).get(target)
  if (!legs) return null
  const g = applyPlan(state, me, plan).g
  const m = ix({ g } as Ctx)
  for (const leg of legs) {
    for (const a of leg.path.slice(0, -1)) {
      if (m.area.get(a)?.kind !== 'land') continue
      if (!Object.values(g.units).some((u) => u.area === a && !leg.unitIds.includes(u.id))) return `On the way they'd leave ${m.area.get(a)!.name} empty (06.021): send them there first, leave a unit, then go on.`
    }
  }
  return null
}

/** One stack of a split move, and how it travels (for the button: "by land", "ship carries Spear"). */
export interface Leg extends PlannedMove {
  how: string | null
}

/**
 * Where a selection from one area can go, as one or more stacks. Tried in
 * order, the first that works for a destination wins:
 * 1. all together (a ship carrying the land units, if it can);
 * 2. split: the land units (with the leaders) overland, the ships by sea;
 * 3. carried: each ship with one land unit (06.010: a ship carries one), the
 *    rest overland and the empty ships by sea.
 * Each way is checked by the rules as a whole, after `plan` (the plan
 * without these units): moves from one area one after another, so leaving
 * the last unit (06.021) and the rest count as they would when sent.
 */
export function routes(state: GameState, me: PlayerId, plan: PlannedMove[], unitIds: UnitId[], leaderIds: LeaderId[]): Map<AreaId, Leg[]> {
  const out = new Map<AreaId, Leg[]>()
  if (!unitIds.length) return out
  const g = state.game
  const from = g.units[unitIds[0]]?.area
  const rest = applyPlan(state, me, plan).g
  const isShip = (id: UnitId) => UNIT_TYPE[rest.units[id]?.type]?.cls === 'ship'
  const name = (id: UnitId) => UNIT_TYPE[rest.units[id]?.type]?.name ?? 'unit'
  const ships = unitIds.filter(isShip)
  const land = unitIds.filter((id) => !isShip(id))
  type Piece = { unitIds: UnitId[]; leaderIds: LeaderId[]; how: string | null }
  const ways: Piece[][] = [[{ unitIds, leaderIds, how: null }]]
  if (ships.length && land.length) {
    ways.push([
      { unitIds: land, leaderIds, how: 'by land' },
      { unitIds: ships, leaderIds: [], how: 'by sea' },
    ])
    const k = Math.min(ships.length, land.length)
    const pairs: Piece[] = ships.slice(0, k).map((s, i) => ({ unitIds: [s, land[i]], leaderIds: i === 0 && land.length <= k ? leaderIds : [], how: `${name(s)} carries ${name(land[i])}` }))
    const left: Piece[] = []
    if (land.length > k) left.push({ unitIds: land.slice(k), leaderIds, how: 'by land' })
    if (ships.length > k) left.push({ unitIds: ships.slice(k), leaderIds: [], how: 'by sea' })
    ways.push([...pairs, ...left])
  }
  for (const pieces of ways) {
    const reach = pieces.map((p) => destinations(state, rest, me, p.unitIds, p.leaderIds))
    for (const [to] of reach[0]) {
      if (out.has(to) || !reach.every((d) => d.has(to))) continue
      const legs: Leg[] = pieces.map((p, i) => ({ ...p, path: reach[i].get(to)!, from }))
      if (applyPlan(state, me, [...plan, ...legs]).error) continue
      out.set(to, legs)
    }
  }
  return out
}

// ------------------------------------------------- destination first (./table/MoveTo.tsx)

/** What the plan sends to one area from each start area (where the units really stand). */
export function sentTo(state: GameState, plan: PlannedMove[], target: AreaId): Map<AreaId, Pick> {
  const out = new Map<AreaId, Pick>()
  for (const mv of plan) {
    if (mv.path[mv.path.length - 1] !== target) continue
    const start = state.game.units[mv.unitIds[0]]?.area
    if (!start) continue
    const at = out.get(start) ?? { start, unitIds: [], leaderIds: [] }
    out.set(start, { start, unitIds: [...at.unitIds, ...mv.unitIds], leaderIds: [...at.leaderIds, ...mv.leaderIds] })
  }
  return out
}

/**
 * The plan with exactly these units going from `pick.start` to `target` (none:
 * no move from there), or why the rules refuse it, the plan then unchanged.
 * The changed move keeps its place in the list where the rules allow it.
 */
export function setSent(state: GameState, me: PlayerId, plan: PlannedMove[], target: AreaId, pick: Pick): { plan: PlannedMove[]; error: string | null } {
  const mine = (mv: PlannedMove) => mv.path[mv.path.length - 1] === target && state.game.units[mv.unitIds[0]]?.area === pick.start
  const at = plan.findIndex(mine)
  const base = plan.filter((mv) => !mine(mv))
  if (!pick.unitIds.length) {
    const error = applyPlan(state, me, base).error
    return { plan: error ? plan : base, error }
  }
  const r = movesTo(state, me, base, target, [pick])
  const error = r.problems[pick.start] ?? r.error
  if (error) return { plan, error }
  const rest = without(base, pick.unitIds, pick.leaderIds)
  if (at < 0 || at >= rest.length) return { plan: r.plan, error: null }
  const kept = [...rest.slice(0, at), ...r.plan.slice(rest.length), ...rest.slice(at)]
  return { plan: applyPlan(state, me, kept).error ? r.plan : kept, error: null }
}

const isShipType = (state: GameState, id: UnitId) => UNIT_TYPE[state.game.units[id]?.type]?.cls === 'ship'

/**
 * A click on a kind of unit (Lior, 23 Dec 2026): one more of it goes to
 * `target`; past the last that can go, none do. Units that get there only
 * aboard a ship bring a free ship of their area, those that need a leader the
 * leader. `note` is the rules' reason when no more, or none, can go.
 */
export function sendOneMore(state: GameState, me: PlayerId, plan: PlannedMove[], target: AreaId, row: Reacher, rows: Reacher[]): { plan: PlannedMove[]; note: string | null } {
  const { start } = row
  const sent = sentTo(state, plan, target).get(start) ?? { start, unitIds: [], leaderIds: [] }
  const going = row.unitIds.filter((id) => sent.unitIds.includes(id))
  const free = row.unitIds.find((id) => !sent.unitIds.includes(id))
  let error: string | null = null
  if (free) {
    const leaderIds = [...new Set([...sent.leaderIds, ...(row.leaderIds ?? [])])]
    const planned = new Set(plan.flatMap((mv) => mv.unitIds))
    const mover = state.game.units[free].empireId
    const ships = row.byShip ? Object.values(state.game.units).filter((u) => u.area === start && u.empireId === mover && isShipType(state, u.id) && !u.landed && movesLeft(u) > 0 && !planned.has(u.id)).map((u) => u.id) : []
    for (const extra of [[], ...ships.map((id) => [id])]) {
      const r = setSent(state, me, plan, target, { start, unitIds: [...sent.unitIds, ...extra, free], leaderIds })
      if (!r.error) return { plan: r.plan, note: null }
      // The last reason: what stops them even with a ship.
      error = r.error
    }
    if (!going.length) return { plan, note: error }
  }
  // Back to none of this kind; ships that only carried them, and whoever can't go without them, stay too.
  const aboard = new Set(rows.filter((r) => r.byShip).flatMap((r) => r.unitIds))
  let left = sent.unitIds.filter((id) => !going.includes(id))
  if (row.byShip && !left.some((id) => aboard.has(id))) left = left.filter((id) => !isShipType(state, id))
  const note = error ? `Only ${going.length} of these can go: ${error}` : null
  for (const unitIds of [left, left.filter((id) => !aboard.has(id)), []]) {
    const r = setSent(state, me, plan, target, { start, unitIds, leaderIds: unitIds.length ? sent.leaderIds : [] })
    if (!r.error) return { plan: r.plan, note }
  }
  return { plan, note: error }
}

/**
 * Every unit of these start areas that can get to `target`, as many as the
 * rules let go together (land units before those that need a ship). Units
 * planned elsewhere stay there unless nothing else can come.
 */
export function sendAll(state: GameState, me: PlayerId, plan: PlannedMove[], target: AreaId, rows: Reacher[]): { plan: PlannedMove[]; note: string | null } {
  const fresh = rows.filter((r) => !r.redirect)
  const use = [...(fresh.length ? fresh : rows)].sort((a, b) => Number(Boolean(a.byShip)) - Number(Boolean(b.byShip)))
  let next = plan
  let note: string | null = null
  for (const start of new Set(use.map((r) => r.start))) {
    const here = use.filter((r) => r.start === start)
    const sent = sentTo(state, next, target).get(start)
    const units = [...new Set([...(sent?.unitIds ?? []), ...here.flatMap((r) => r.unitIds)])]
    const leaderIds = [...new Set([...(sent?.leaderIds ?? []), ...here.flatMap((r) => r.leaderIds ?? [])])]
    for (; units.length > (sent?.unitIds.length ?? 0); units.pop()) {
      const r = setSent(state, me, next, target, { start, unitIds: units, leaderIds })
      if (!r.error) {
        next = r.plan
        break
      }
      note ??= r.error
    }
  }
  return { plan: next, note: note && `Not all can go: ${note}` }
}
