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
