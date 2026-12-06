// Planning a Manoeuvre on the map: destinations come from the engine's own
// move(), and the queued moves go in as one MOVES action — one log entry.

import { act, renderHook } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { simplestMove } from '../bots.ts'
import type { GameState } from '../rules.ts'
import { play, rejection, scenarioGame } from '../testing.ts'
import { applyPlan, canMove, destinations, movableUnits, type PlannedMove } from '../view/movePlanner.ts'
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
