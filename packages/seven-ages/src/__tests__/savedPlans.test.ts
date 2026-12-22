// @vitest-environment jsdom
// A plan not yet sent is kept in this browser (../view/planStore.ts): a
// reload opens it again, and once the game moves on it is dropped as stale.

import { act, renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { simplestMove } from '../bots.ts'
import type { GameState } from '../rules.ts'
import { play, scenarioGame } from '../testing.ts'
import { movableUnits } from '../view/movePlanner.ts'
import { loadPlan, planKey, planStamp, savePlan } from '../view/planStore.ts'
import { useMovePlan } from '../view/useMovePlan.ts'

beforeEach(() => localStorage.clear())

function untilMove(): GameState {
  for (let seed = 1; seed <= 6; seed++) {
    let s = scenarioGame('conflict', { players: 2 })
    for (let i = 0; i < 600 && s.status === 'active'; i++) {
      const st = s.game.step
      if (st.kind === 'move' && Object.values(s.game.units).filter((u) => u.empireId === st.empireId).length >= 2) return s
      s = play(s, simplestMove(s, seed), seed * 1000 + i)
    }
  }
  throw new Error('no Manoeuvre came up')
}

/** Plan one move in a fresh planner; returns the plan. */
function planOne(s: GameState, me: string) {
  const { result, unmount } = renderHook(() => useMovePlan(s, me))
  const start = result.current!.highlight.find((a) => movableUnits(s.game, a).length >= 2)!
  act(() => result.current!.clickArea(start))
  act(() => result.current!.setUnits([movableUnits(s.game, start)[0].id]))
  act(() => result.current!.clickArea([...result.current!.targets.keys()][0]))
  const plan = result.current!.plan
  unmount()
  return plan
}

describe('saved plans', () => {
  it('keep a Manoeuvre through a reload', () => {
    const s = untilMove()
    const me = (s.game.step as { player: string }).player
    const plan = planOne(s, me)
    expect(plan).toHaveLength(1)
    // A new planner on the same game (a reload) opens with the plan, not as an undone one.
    const { result } = renderHook(() => useMovePlan(s, me))
    expect(result.current!.plan).toEqual(plan)
    expect(result.current!.restored).toBe(false)
    // Cleared, it stays cleared after a reload.
    act(() => result.current!.clear())
    const { result: again } = renderHook(() => useMovePlan(s, me))
    expect(again.current!.plan).toEqual([])
  })

  it('drop a plan once the game has moved on', () => {
    const s = untilMove()
    const st = s.game.step
    if (st.kind !== 'move') throw new Error('not moving')
    const key = planKey(s, st.player, st.empireId, `move:${st.pass}`)
    savePlan(key, planStamp(s), [{ unitIds: ['x'], leaderIds: [], path: ['y'] }])
    expect(loadPlan(key, [planStamp(s)])).not.toBeNull()
    const later = structuredClone(s)
    later.actionHistory.push({ ...later.actionHistory[later.actionHistory.length - 1], timestamp: 'later' })
    expect(loadPlan(key, [planStamp(later)])).toBeNull()
    expect(localStorage.getItem(key), 'the stale plan is removed').toBeNull()
  })

  it('ignore a saved plan the rules no longer take', () => {
    const s = untilMove()
    const st = s.game.step
    if (st.kind !== 'move') throw new Error('not moving')
    savePlan(planKey(s, st.player, st.empireId, `move:${st.pass}`), planStamp(s), [{ unitIds: ['nope'], leaderIds: [], path: ['nowhere'] }])
    const { result } = renderHook(() => useMovePlan(s, st.player))
    expect(result.current!.plan).toEqual([])
  })
})
