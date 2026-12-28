// Whether an empire earns enough glory, what would raise it, and when another
// should take its place (Lior, 28 Dec 2026): ai/goals/standing.ts, category by
// category in ai/goals/sources.ts.

import { beforeAll, describe, expect, it } from 'vitest'
import { Evaluator } from '../ai/evaluate.ts'
import { judge, rankedGoals } from '../ai/goals/index.ts'
import { gloryNow, placed } from '../ai/goals/sources.ts'
import { standingsOf, type Standing } from '../ai/goals/standing.ts'
import { simplestMove } from '../bots.ts'
import { ix } from '../engine/query.ts'
import { contextFor, NEW_ROOM_OPTIONS, type GameState } from '../rules.ts'
import { arrange, newGame, play } from '../testing.ts'
import type { AreaId, EmpireId, GameData, UnitId } from '../types.ts'

let placing: GameState
beforeAll(() => {
  let s = newGame({ players: 3, seed: 5, playMode: 'hotseat', options: { ...NEW_ROOM_OPTIONS, endAfterTurn: 14 } })
  for (let i = 0; !(s.game.turn >= 6 && s.game.step.kind === 'markers' && !s.game.window) && i < 4000; i++) s = play(s, simplestMove(s, 5), i)
  placing = s
}, 60_000)

const standing = (s: GameState, id: EmpireId): Standing => {
  const ctx = contextFor(s, null)
  const me = s.game.empires[id].owner
  return standingsOf(ctx, me, new Evaluator(ctx, me)).get(id)!
}

/** An empire with two Spears in one area and next to nothing else, its old lands empty. */
function poor(edit: (g: GameData, id: EmpireId, home: AreaId) => void = () => {}) {
  const [{ id }] = Object.values(placing.game.empires)
  const m = ix(contextFor(placing, null))
  const home = Object.keys(placing.game.areas).find((a) => m.area.get(a)!.kind === 'land' && (m.neighbours.get(a) ?? []).length > 0 && !Object.values(placing.game.units).some((u) => u.area === a))!
  const state = arrange(placing, (g) => {
    for (const u of Object.values(g.units)) if (u.empireId === id) delete g.units[u.id]
    for (const l of Object.values(g.leaders)) if (l.empireId === id) delete g.leaders[l.id]
    for (const a of Object.values(g.areas)) if (a.heldBy === id) Object.assign(a, { heldBy: null, city: 0, temple: null, capitalOf: null })
    for (let i = 0; i < 2; i++) {
      const unit = `poor-${i}` as UnitId
      g.units[unit] = { id: unit, empireId: id, type: 'spear', set: g.empires[id].counterSet, area: home, mp: 0 }
    }
    Object.assign(g.areas[home], { heldBy: id, disordered: true, city: 0 })
    Object.assign(g.empires[id], { startedTurn: 1, level: 0, money: 0, homeland: null, capital: null, cardArtefacts: [], plusGo: 0 })
    edit(g, id, home)
  })
  return { state, id, home }
}

describe('the places of a category', () => {
  it('pays by how many are ahead, a tie for half, and nothing for having none', () => {
    expect(placed(5, [7, 3], 3)).toBe(2)
    expect(placed(5, [5], 2)).toBe(1.5)
    expect(placed(1, [2, 3, 4], 2)).toBe(0)
    expect(placed(0, [], 3)).toBe(0)
  })
})

describe('an empire’s glory, category by category', () => {
  it('adds up to what a Harvest would pay', () => {
    const ctx = contextFor(placing, null)
    for (const e of Object.values(placing.game.empires)) {
      const { sources, rate } = standing(placing, e.id)
      expect(rate).toBe(gloryNow(ctx, e))
      if (!e.cardArtefacts.includes('hinduism')) expect(sources.reduce((n, s) => n + s.glory, 0)).toBe(rate)
    }
  })

  it('names only steps that would add something', () => {
    for (const { id } of Object.values(placing.game.empires)) {
      for (const { step } of standing(placing, id).plan) {
        expect(step.gain).toBeGreaterThan(0)
        expect(step.chance).toBeGreaterThan(0)
        expect(step.text).not.toBe('')
      }
    }
  })
})

describe('a plan as a whole', () => {
  it('does one thing after the other, for an empire acts once a turn, and counts only the Harvests left', () => {
    let steps = 0
    for (const { id } of Object.values(placing.game.empires)) {
      const { plan, hopes, over } = standing(placing, id)
      let turn = 0
      for (const p of plan) {
        steps++
        expect(p.done).toBeGreaterThanOrEqual(p.from)
        expect(p.done).toBeLessThanOrEqual(over)
        // A step starts after those before it, or is done by the same march as one of them.
        if (p.from > turn) expect(p.from).toBe(turn + 1)
        else expect(plan.some((q) => q !== p && q.from === p.from && q.done === p.done)).toBe(true)
        turn = Math.max(turn, p.done)
      }
      expect(hopes).toBeCloseTo(plan.reduce((n, p) => n + (p.step.chance * p.step.gain * (over - p.done + 1)) / over, 0))
    }
    expect(steps).toBeGreaterThan(0)
  })

  it('says how far behind an empire is in a category', () => {
    const behind = Object.values(placing.game.empires).flatMap(({ id }) => standing(placing, id).sources).flatMap((s) => (s.behind ? [s.behind] : []))
    expect(behind.length).toBeGreaterThan(0)
    for (const { more, turns } of behind) {
      expect(more).toMatch(/\d+ more/)
      if (turns !== null) expect(turns).toBeGreaterThan(0)
    }
  })
})

describe('the verdict', () => {
  it('is to replace an empire that earns little and could not raise it', () => {
    const { state, id } = poor()
    expect(standing(state, id)).toMatchObject({ verdict: 'replace', plan: [] })
    const told = rankedGoals(state, state.game.empires[id].owner).find((f) => f.goal.id === 'standing' && f.empireId === id)!
    expect(told.answer.label).toBe('Replace')
    expect(told.stake).toBeGreaterThan(0)
  })

  it('waits for a new empire, and lets one be when no turns are left for another', () => {
    const young = poor((g, id) => (g.empires[id].startedTurn = g.turn - 1))
    expect(standing(young.state, young.id).verdict).toBe('young')
    const late = poor((g) => (g.turn = 13))
    expect(standing(late.state, late.id).verdict).toBe('late')
  })

  it('finds a homeland nobody holds next door, and puts it first', () => {
    const m = ix(contextFor(placing, null))
    const { state, id } = poor((g, id, home) => {
      const next = m.neighbours.get(home)!.find((a) => m.area.get(a)!.kind === 'land' && !g.areas[a].heldBy && !Object.values(g.units).some((u) => u.area === a))
      Object.assign(g.empires[id], { homeland: next, heimat: true })
    })
    const { plan, sources } = standing(state, id)
    expect(sources.find((s) => s.id === 'homeland')!.glory).toBe(-1)
    expect(plan[0]).toMatchObject({ source: { id: 'homeland' }, step: { action: 'manoeuvre', actions: 1, gain: 2 } })
  })

  it('changes no move so far', () => {
    const me = Object.values(placing.game.empires)[0].owner
    expect(judge(contextFor(placing, null), me).goals.map((g) => g.id)).not.toContain('standing')
  })
})
