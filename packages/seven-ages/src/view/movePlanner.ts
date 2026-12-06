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
    for (const [to, path] of destinations(state, rest, me, [rep.id], [])) {
      out.set(to, [...(out.get(to) ?? []), { start: rep.area, unitIds: units.map((u) => u.id), path, redirect: planned.has(rep.id) }])
    }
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
    const path = destinations(state, applyPlan(state, me, next).g, me, p.unitIds, p.leaderIds).get(target)
    if (!path) {
      problems[p.start] = 'These can’t get there together.'
      continue
    }
    next = [...next, { unitIds: p.unitIds, leaderIds: p.leaderIds, path, from: p.start }]
  }
  return { plan: next, problems, error: applyPlan(state, me, next).error }
}
