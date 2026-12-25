// @vitest-environment jsdom
// Planning a Manoeuvre on the map: destinations come from the engine's own
// move(), and the queued moves go in as one MOVES action — one log entry.

import { act, renderHook } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { simplestMove } from '../bots.ts'
import type { GameState } from '../rules.ts'
import { play, rejection, scenarioGame } from '../testing.ts'
import { applyPlan, canMove, destinations, movableUnits, movesLeft, movesTo, planBesides, ReachAhead, reachers, routes, type PlannedMove } from '../view/movePlanner.ts'
import { useMovePlan } from '../view/useMovePlan.ts'

function untilMove(): GameState | null {
  for (const scenario of ['conflict', 'standard']) {
    for (let seed = 1; seed <= 6; seed++) {
      let s = scenarioGame(scenario, { players: 2 })
      for (let i = 0; i < 600 && s.status === 'active'; i++) {
        const st = s.game.step
        if (st.kind === 'move' && Object.values(s.game.units).filter((u) => u.empireId === st.empireId).length >= 2) return s
        s = play(s, simplestMove(s, seed), seed * 1000 + i)
      }
    }
  }
  return null
}

describe('move planner', () => {
  it('offers destinations the rules accept and submits several moves as one action', () => {
    const s = untilMove()
    expect(s, 'a game reaches a Manoeuvre').not.toBeNull()
    const st = s!.game.step
    if (st.kind !== 'move') throw new Error('not moving')
    const me = st.player
    // Two moves: each a single unit from an area with more than one (so one stays behind, 06.021).
    const plan: PlannedMove[] = []
    let g = s!.game
    const areas = [...new Set(Object.values(g.units).filter((u) => u.empireId === st.empireId).map((u) => u.area))]
    for (const area of areas) {
      if (plan.length === 2) break
      const units = movableUnits(g, area)
      if (units.length < 2) continue
      const to = destinations(s!, g, me, [units[0].id], [])
      if (!to.size) continue
      const [path] = to.values()
      plan.push({ unitIds: [units[0].id], leaderIds: [], path })
      const applied = applyPlan(s!, me, plan)
      expect(applied.error).toBeNull()
      g = applied.g
    }
    expect(plan.length).toBeGreaterThan(0)
    const before = s!.actionHistory.length
    const after = play(s!, { type: 'MOVES', playerId: me, moves: plan })
    expect(after.actionHistory.length).toBe(before + 1)
    for (const mv of plan) for (const id of mv.unitIds) expect(after.game.units[id].area).toBe(mv.path[mv.path.length - 1])
    expect(rejection(s!, { type: 'MOVES', playerId: me, moves: [] })).toMatch(/at least one move/)
  })

  it('redirects planned units from where they started instead of chaining moves', () => {
    const s = untilMove()!
    const st = s.game.step
    if (st.kind !== 'move') throw new Error('not moving')
    const me = st.player
    const { result } = renderHook(() => useMovePlan(s, me))
    const start = result.current!.highlight.find((a) => movableUnits(s.game, a).length >= 2)!
    const unit = movableUnits(s.game, start)[0].id
    act(() => result.current!.clickArea(start))
    act(() => result.current!.setUnits([unit]))
    const [first, second] = [...result.current!.targets.keys()]
    expect(first).toBeTruthy()
    act(() => result.current!.clickArea(first))
    expect(result.current!.plan).toHaveLength(1)
    expect(result.current!.preview.units[unit].area).toBe(first)
    expect(result.current!.origin, 'the radial menu stays open on the start area').toBe(start)
    // Pick it again where the plan put it, and send it elsewhere: still one move, from the start.
    act(() => result.current!.clickArea(first))
    act(() => result.current!.setUnits([unit]))
    expect(result.current!.pickedPlanned).toBe(true)
    if (second) {
      act(() => result.current!.clickArea(second))
      expect(result.current!.plan).toHaveLength(1)
      expect(result.current!.plan[0].from).toBe(start)
      expect(result.current!.preview.units[unit].area).toBe(second)
    }
    // And back to where it started: no move at all.
    act(() => result.current!.clickArea(result.current!.preview.units[unit].area))
    act(() => result.current!.setUnits([unit]))
    act(() => result.current!.clickArea(start))
    expect(result.current!.plan).toHaveLength(0)
  })

  it('lists every area movement can still start from, with how many units there may move', () => {
    const s = untilMove()!
    const st = s.game.step
    if (st.kind !== 'move') throw new Error('not moving')
    const me = st.player
    const { result } = renderHook(() => useMovePlan(s, me))
    const starts = result.current!.starts
    expect(starts.length).toBeGreaterThan(0)
    // The same areas the map outlines, and each count is the units the rules would let move.
    expect(new Set(result.current!.highlight)).toEqual(new Set(starts.map((x) => x.area)))
    for (const { area, count } of starts) {
      const mine = Object.values(s.game.units).filter((u) => u.area === area && u.empireId === st.empireId)
      expect(count).toBe(mine.filter((u) => canMove(s, s.game, me, u.id)).length)
      expect(mine.some((u) => destinations(s, s.game, me, [u.id], []).size > 0 || canMove(s, s.game, me, u.id))).toBe(true)
    }
    // An area whose units can't move isn't offered.
    for (const u of Object.values(s.game.units)) if (u.empireId === st.empireId && u.landed) expect(canMove(s, s.game, me, u.id)).toBe(false)
    // A button opens the area's units, as clicking it on the map does; again closes it.
    const area = starts[0].area
    act(() => result.current!.open(area))
    expect(result.current!.origin).toBe(area)
    act(() => result.current!.open(area))
    expect(result.current!.origin).toBeNull()
    // A planned unit still counts, where the plan puts it (picking it there redirects it).
    const unit = Object.values(s.game.units).find((u) => u.area === area && u.empireId === st.empireId && canMove(s, s.game, me, u.id))!
    const [path] = destinations(s, s.game, me, [unit.id], []).values()
    if (path) {
      act(() => result.current!.open(area))
      act(() => result.current!.setUnits([unit.id]))
      act(() => result.current!.clickArea(path[path.length - 1]))
      const end = path[path.length - 1]
      expect(result.current!.starts.find((x) => x.area === end)?.count ?? 0).toBeGreaterThan(0)
    }
  })
})

/** A Manoeuvre where some area can be reached from two or more start areas. */
function untilMultiReach(): GameState {
  for (let seed = 1; seed <= 6; seed++) {
    let s = scenarioGame('conflict', { players: 2 })
    for (let i = 0; i < 600 && s.status === 'active'; i++) {
      const st = s.game.step
      if (st.kind === 'move' && [...reachers(s, st.player, []).values()].some((rs) => new Set(rs.map((r) => r.start)).size >= 2)) return s
      s = play(s, simplestMove(s, seed), seed * 1000 + i)
    }
  }
  throw new Error('no Manoeuvre with an area reachable from two areas')
}

describe('move planner: to an area', () => {
  it('offers as targets exactly the areas the engine lets each unit reach, with the units that can', () => {
    const s = untilMultiReach()
    const st = s.game.step
    if (st.kind !== 'move') throw new Error('not moving')
    const reach = reachers(s, st.player, [])
    const movable = Object.values(s.game.units).filter((u) => u.empireId === st.empireId && !u.landed && movesLeft(u) > 0)
    expect(movable.length).toBeGreaterThan(0)
    for (const u of movable) {
      const legal = destinations(s, s.game, st.player, [u.id], [])
      const offered = [...reach].filter(([, rs]) => rs.some((r) => r.unitIds.includes(u.id))).map(([a]) => a)
      expect(offered.sort(), u.id).toEqual([...legal.keys()].sort())
      for (const [to, rs] of reach) for (const r of rs.filter((x) => x.unitIds.includes(u.id))) {
        expect(r.start).toBe(u.area)
        expect(r.path).toEqual(legal.get(to))
        expect(r.redirect).toBe(false)
      }
    }
    // Nothing else is offered: every reacher is a movable unit of the empire.
    for (const rs of reach.values()) for (const r of rs) for (const id of r.unitIds) expect(movable.map((u) => u.id)).toContain(id)
  })

  it('sends units from several areas as one move per area, which the rules accept', () => {
    const s = untilMultiReach()
    const st = s.game.step
    if (st.kind !== 'move') throw new Error('not moving')
    const [target, rs] = [...reachers(s, st.player, [])].find(([, x]) => new Set(x.map((r) => r.start)).size >= 2)!
    const starts = [...new Set(rs.map((r) => r.start))]
    const picks = starts.map((start) => ({ start, unitIds: [rs.find((r) => r.start === start)!.unitIds[0]], leaderIds: [] }))
    const out = movesTo(s, st.player, [], target, picks)
    expect(out.problems).toEqual({})
    expect(out.error).toBeNull()
    expect(out.plan).toHaveLength(starts.length)
    for (const mv of out.plan) expect(mv.path[mv.path.length - 1]).toBe(target)
    const before = s.actionHistory.length
    const after = play(s, { type: 'MOVES', playerId: st.player, moves: out.plan.map(({ unitIds, leaderIds, path }) => ({ unitIds, leaderIds, path })) })
    expect(after.actionHistory.length).toBe(before + 1)
    for (const p of picks) expect(after.game.units[p.unitIds[0]].area).toBe(target)
    // Sending again replaces those units' moves instead of adding more.
    const again = movesTo(s, st.player, out.plan, target, picks)
    expect(again.plan).toHaveLength(starts.length)
  })

  it('marks what can’t go, and leaves it out of the plan', () => {
    const s = untilMultiReach()
    const st = s.game.step
    if (st.kind !== 'move') throw new Error('not moving')
    const reach = reachers(s, st.player, [])
    // A unit that can't reach a target, picked for it anyway: its area is marked, nothing is planned.
    const [target] = [...reach].find(([, rs]) => rs.length)!
    const stranger = Object.values(s.game.units).find((u) => u.empireId === st.empireId && !reach.get(target)!.some((r) => r.unitIds.includes(u.id)))
    if (stranger) {
      const out = movesTo(s, st.player, [], target, [{ start: stranger.area, unitIds: [stranger.id], leaderIds: [] }])
      expect(out.problems[stranger.area]).toBeTruthy()
      expect(out.plan).toEqual([])
    }
    // Every unit of every reaching area at once is refused in the same way when the rules refuse it alone.
    for (const [to, rs] of reach) {
      const byStart = new Map<string, string[]>()
      for (const r of rs) byStart.set(r.start, [...(byStart.get(r.start) ?? []), ...r.unitIds])
      const picks = [...byStart].map(([start, unitIds]) => ({ start, unitIds, leaderIds: [] }))
      const out = movesTo(s, st.player, [], to, picks)
      for (const p of picks) {
        const alone = routes(s, st.player, [], p.unitIds, []).has(to)
        if (!alone) expect(out.problems[p.start], `${p.start} → ${to}`).toBeTruthy()
      }
      // Whatever was planned, the rules accept it or the error says why.
      expect(out.error).toBe(applyPlan(s, st.player, out.plan).error)
    }
  })
})

describe('trying moves', () => {
  const freeze = <T,>(x: T): T => {
    if (x && typeof x === 'object' && !Object.isFrozen(x)) {
      Object.freeze(x)
      Object.values(x).forEach(freeze)
    }
    return x
  }
  const twoMoves = (s: GameState, me: string): PlannedMove[] => {
    const plan: PlannedMove[] = []
    for (const [to, rows] of reachers(s, me, [])) {
      const next = [...plan, { unitIds: [rows[0].unitIds[0]], leaderIds: rows[0].leaderIds ?? [], path: rows[0].path }]
      if (plan.some((mv) => mv.unitIds[0] === next[next.length - 1].unitIds[0] || mv.path[mv.path.length - 1] === to) || applyPlan(s, me, next).error) continue
      plan.push(next[next.length - 1])
      if (plan.length === 2) break
    }
    return plan
  }

  it('never changes the game, and offers exactly the steps the engine carries out', () => {
    const s = freeze(untilMove()!)
    const st = s.game.step
    if (st.kind !== 'move') throw new Error('not moving')
    const all = reachers(s, st.player, [])
    expect(all.size).toBeGreaterThan(0)
    for (const rows of all.values()) for (const r of rows) if (!r.byShip) expect(applyPlan(s, st.player, [{ unitIds: [r.unitIds[0]], leaderIds: r.leaderIds ?? [], path: r.path }]).error).toBeNull()
    for (const u of Object.values(s.game.units).filter((x) => x.empireId === st.empireId)) {
      const to = destinations(s, s.game, st.player, [u.id], [])
      for (const a of s.game.map.areas) if (!applyPlan(s, st.player, [{ unitIds: [u.id], leaderIds: [], path: [a.id] }]).error) expect(to.has(a.id)).toBe(true)
    }
  })

  it('worked out ahead in pieces, or finished when asked for halfway, gives the same reachers', () => {
    const s = untilMove()!
    const st = s.game.step
    if (st.kind !== 'move') throw new Error('not moving')
    const me = st.player
    const plan = twoMoves(s, me)
    expect(plan.length).toBeGreaterThan(0)
    const to = plan[0].path[plan[0].path.length - 1]
    const plans = [plan, planBesides(plan, to)]
    const ahead = new ReachAhead(s, me)
    expect(ahead.work(plans)).toBe(true)
    expect([...ahead.get(plan)]).toEqual([...reachers(s, me, plan)])
    while (ahead.work(plans));
    const kept = ahead.get(planBesides(plan, to))
    expect([...kept]).toEqual([...reachers(s, me, planBesides(plan, to))])
    expect(ahead.get(planBesides(plan, to))).toBe(kept)
  })
})
