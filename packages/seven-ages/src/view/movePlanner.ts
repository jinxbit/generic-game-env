// Planning a Manoeuvre on the map: the player queues several moves and submits
// them as one MOVES action. Nothing here decides what's legal — every queued
// move, and every candidate destination, is tried with the engine's own
// move() on a scratch copy of the game, so the planner can only offer what the
// rules would accept.
//
// The scratch copy is light on purpose: move() changes units, leaders, areas,
// the step and the narration, so only those are copied; the map keeps its
// identity, so the engine's map index (cached per map object) is reused.

import type { GameState } from '../rules.ts'
import { clone, type Ctx } from '../engine/context.ts'
import { move } from '../engine/manoeuvre.ts'
import { ix, statsOf, UNIT_TYPE } from '../engine/query.ts'
import type { AreaId, GameData, LeaderId, PlayerId, Unit, UnitId } from '../types.ts'

export interface PlannedMove {
  unitIds: UnitId[]
  leaderIds: LeaderId[]
  path: AreaId[]
  /** Where the stack starts (for showing the plan; not sent). */
  from?: AreaId
}

function scratch(state: GameState, g: GameData): Ctx {
  return {
    g: { ...g, units: clone(g.units), leaders: clone(g.leaders), areas: clone(g.areas), step: clone(g.step), lastEvents: [] },
    rng: {} as Ctx['rng'],
    opts: state.options,
    seats: state.turnOrder,
    names: Object.fromEntries(state.players.map((p) => [p.id, p.displayName])),
  }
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

/**
 * Whether a unit may still make any move this action, as the rules see it: one
 * step anywhere the engine accepts, alone or with what it would need from its
 * area — a ship to carry it, the area's leaders (a Strategist, 06.074).
 */
export function canMove(state: GameState, g: GameData, me: PlayerId, id: UnitId): boolean {
  const u = g.units[id]
  if (!u || u.landed || movesLeft(u) <= 0) return false
  const m = ix({ g } as Ctx)
  const here = Object.values(g.units).filter((x) => x.area === u.area && x.empireId === u.empireId && x.id !== id && !x.landed)
  const ship = here.find((x) => UNIT_TYPE[x.type].cls === 'ship' && movesLeft(x) > 0)
  const leaders = Object.values(g.leaders).filter((l) => l.area === u.area && l.empireId === u.empireId).map((l) => l.id)
  const stacks: [UnitId[], LeaderId[]][] = [[[id], []]]
  if (leaders.length) stacks.push([[id], leaders])
  if (ship && UNIT_TYPE[u.type].cls !== 'ship') stacks.push([[id, ship.id], []], [[id, ship.id], leaders])
  const steps = UNIT_TYPE[u.type].cls === 'starwars' ? g.map.areas.map((a) => a.id).filter((a) => a !== u.area) : (m.neighbours.get(u.area) ?? [])
  return stacks.some(([units, ls]) =>
    steps.some((to) => {
      try {
        move(scratch(state, g), me, units, ls, [to])
        return true
      } catch {
        return false
      }
    }),
  )
}

/**
 * Every area the stack can end its move in, with the cheapest path the rules
 * accept (by the most movement points any unit of it spends, then by length).
 * Paths are grown one area at a time from areas the stack could stop in.
 */
export function destinations(state: GameState, g: GameData, me: PlayerId, unitIds: UnitId[], leaderIds: LeaderId[]): Map<AreaId, AreaId[]> {
  const out = new Map<AreaId, AreaId[]>()
  if (!unitIds.length) return out
  const from = g.units[unitIds[0]]?.area
  if (!from) return out
  const m = ix({ g } as Ctx)
  const tryPath = (path: AreaId[]): number | null => {
    const ctx = scratch(state, g)
    try {
      move(ctx, me, unitIds, leaderIds, path)
    } catch {
      return null
    }
    return Math.max(0, ...unitIds.map((id) => ctx.g.units[id]?.mp ?? 0))
  }
  // Star Wars go anywhere in one move (06.005).
  if (unitIds.every((id) => UNIT_TYPE[g.units[id].type].cls === 'starwars')) {
    for (const a of g.map.areas) if (a.id !== from && tryPath([a.id]) !== null) out.set(a.id, [a.id])
    return out
  }
  const best = new Map<AreaId, number>([[from, -1]])
  let frontier: { path: AreaId[]; cost: number }[] = [{ path: [], cost: -1 }]
  for (let depth = 0; depth < 10 && frontier.length; depth++) {
    const next: { path: AreaId[]; cost: number }[] = []
    for (const { path } of frontier) {
      const at = path.length ? path[path.length - 1] : from
      for (const n of m.neighbours.get(at) ?? []) {
        if (n === from || path.includes(n)) continue
        const cost = tryPath([...path, n])
        if (cost === null) continue
        const known = best.get(n)
        if (known !== undefined && known <= cost) continue
        best.set(n, cost)
        out.set(n, [...path, n])
        next.push({ path: [...path, n], cost })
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
  /** All the alike units there (same type, counter set, movement spent, aboard or not, planned or not). */
  unitIds: UnitId[]
  path: AreaId[]
  /** Already part of the plan: sending them here replaces their move. */
  redirect: boolean
  /** Land units that get there only aboard a ship from their area (06.010: one per ship) — pick a ship too. */
  byShip?: boolean
  /** Leaders of their area they get there only with — in the Strategist's movement, a Strategist (06.074); picking the units picks them too. */
  leaderIds?: LeaderId[]
}

/**
 * "To an area": every area the manoeuvring empire's units can reach, with who
 * can reach it. Each kind of unit in each area is tried alone with the
 * engine's move() (`destinations`), measured from where it really stands with
 * the rest of the plan in place — so a planned unit counts from its start
 * (picking it redirects it), as on the map.
 */
export function reachers(state: GameState, me: PlayerId, plan: PlannedMove[]): Map<AreaId, Reacher[]> {
  const g = state.game
  const s = g.step
  const out = new Map<AreaId, Reacher[]>()
  if (s.kind !== 'move') return out
  const planned = new Set(plan.flatMap((mv) => mv.unitIds))
  const groups = new Map<string, Unit[]>()
  for (const u of Object.values(g.units)) {
    if (u.empireId !== s.empireId || u.landed || movesLeft(u) <= 0) continue
    const k = `${u.area}|${u.type}|${u.set}|${u.mp}|${u.aboard ? 1 : 0}|${planned.has(u.id) ? 1 : 0}`
    groups.set(k, [...(groups.get(k) ?? []), u])
  }
  for (const units of groups.values()) {
    const rep = units[0]
    const rest = applyPlan(state, me, without(plan, [rep.id], [])).g
    // Alone first; else with one leader of their area at a time — in the Strategist's movement only units stacked with a Strategist move (06.074).
    const leaders = Object.values(rest.leaders).filter((l) => l.area === rep.area && l.empireId === s.empireId).map((l) => l.id)
    const reached = new Set<AreaId>()
    const add = (unitIds: UnitId[], byShip: boolean) => {
      for (const ls of [[], ...leaders.map((l) => [l])]) {
        for (const [to, path] of destinations(state, rest, me, unitIds, ls)) {
          if (reached.has(to)) continue
          reached.add(to)
          out.set(to, [...(out.get(to) ?? []), { start: rep.area, unitIds: units.map((u) => u.id), path, redirect: planned.has(rep.id), ...(byShip ? { byShip } : {}), ...(ls.length ? { leaderIds: ls } : {}) }])
        }
      }
    }
    add([rep.id], false)
    // Overseas: a land unit aboard a ship of its area reaches more.
    if (UNIT_TYPE[rep.type].cls === 'ship') continue
    const ship = Object.values(rest.units).find((x) => x.area === rep.area && x.empireId === s.empireId && UNIT_TYPE[x.type].cls === 'ship' && !x.landed && movesLeft(x) > 0)
    if (ship) add([rep.id, ship.id], true)
  }
  return out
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
