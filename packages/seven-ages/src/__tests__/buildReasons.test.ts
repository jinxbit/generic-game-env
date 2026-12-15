// What can't be built now, and why: buildOptions lists, per area, the builds
// the empire could make in principle but not right now, each with every
// reason the rules give (engine/production.ts buildCheck / fortCheck). nextBuild
// and nextFort are made of the same checks, so a build is offered exactly when
// the rules would take it, and otherwise its first reason is the rules' refusal.

import { describe, expect, it } from 'vitest'
import { simplestMove } from '../bots.ts'
import { contextFor, type GameState } from '../rules.ts'
import { nextBuild, nextFort } from '../engine/production.ts'
import { play, scenarioGame } from '../testing.ts'
import { buildOptions } from '../view/buildOptions.ts'

function reachProduction(): GameState {
  for (let seed = 1; seed <= 8; seed++) {
    let s = scenarioGame('conflict', { players: 2 })
    for (let i = 0; i < 800 && s.status === 'active'; i++) {
      const st = s.game.step
      if (st.kind === 'build') {
        const b = buildOptions(s, st.player)
        if (b && b.areas.some((a) => a.choices.some((c) => c.kind === 'unit'))) return s
      }
      s = play(s, simplestMove(s, seed), seed * 1000 + i)
    }
  }
  throw new Error('no Production build reached')
}

describe('builds that can’t be made now', () => {
  it('agree with the rules: offered exactly when nextBuild / nextFort accept, and otherwise with its refusal first', () => {
    const s = reachProduction()
    const st = s.game.step
    if (st.kind !== 'build') throw new Error('not building')
    const b = buildOptions(s, st.player)!
    const ctx = contextFor(s, null)
    for (const a of b.areas) {
      for (const c of a.choices) expect('cost' in (c.kind === 'fort' ? nextFort(ctx, a.id) : nextBuild(ctx, c.id, a.id))).toBe(true)
      for (const c of a.unavailable) {
        expect(c.reasons.length).toBeGreaterThan(0)
        const next = c.kind === 'fort' ? nextFort(ctx, a.id) : nextBuild(ctx, c.id, a.id)
        expect('problem' in next && next.problem).toBe(c.reasons[0])
      }
    }
  })

  it('shows every unit as unavailable, with its cost and what is left, when the treasury is empty', () => {
    const s = structuredClone(reachProduction())
    const st = s.game.step
    if (st.kind !== 'build') throw new Error('not building')
    const before = buildOptions(s, st.player)!
    s.game.empires[st.empireId].money = 0
    const after = buildOptions(s, st.player)!
    for (const a of before.areas) {
      const now = after.areas.find((x) => x.id === a.id)!
      for (const c of a.choices.filter((x) => x.kind === 'unit' && x.cost > 0)) {
        expect(now.choices.some((x) => x.id === c.id)).toBe(false)
        const why = now.unavailable.find((x) => x.id === c.id)
        expect(why?.reasons.some((r) => r.includes(`costs ${c.cost}`) && r.includes('have 0'))).toBe(true)
      }
    }
  })

  it('gives every reason at once: the area’s placement limit as well as the money', () => {
    const s = structuredClone(reachProduction())
    const st = s.game.step
    if (st.kind !== 'build') throw new Error('not building')
    const area = buildOptions(s, st.player)!.areas.find((a) => a.choices.some((c) => c.kind === 'unit' && c.cost > 0))!
    st.placed[area.id] = 99
    s.game.empires[st.empireId].money = 0
    const now = buildOptions(s, st.player)!.areas.find((a) => a.id === area.id)!
    const unit = now.unavailable.find((c) => c.kind === 'unit' && c.cost > 0)!
    expect(unit.reasons.some((r) => /Place at most/.test(r))).toBe(true)
    expect(unit.reasons.some((r) => /costs/.test(r))).toBe(true)
  })

  it('counts the counters left of each unit, down to none when the pool runs out', () => {
    const s = structuredClone(reachProduction())
    const st = s.game.step
    if (st.kind !== 'build') throw new Error('not building')
    const area = buildOptions(s, st.player)!.areas.find((a) => a.choices.some((c) => c.kind === 'unit'))!
    const unit = area.choices.find((c) => c.kind === 'unit')!
    const { left, total } = unit.pool!
    expect(left).toBeGreaterThan(0)
    expect(left).toBeLessThanOrEqual(total)
    const find = () => {
      const a = buildOptions(s, st.player)!.areas.find((x) => x.id === area.id)!
      return { can: a.choices.find((c) => c.id === unit.id), cannot: a.unavailable.find((c) => c.id === unit.id) }
    }
    const set = s.game.empires[st.empireId].counterSet
    const add = (n: number) => (s.game.units[`x${n}`] = { ...Object.values(s.game.units)[0], id: `x${n}`, type: unit.id, set })
    add(0)
    const one = find()
    expect((one.can ?? one.cannot)?.pool).toEqual({ left: left - 1, total })
    for (let i = 1; i < left; i++) add(i)
    expect(find().can).toBeUndefined()
    expect(find().cannot?.pool).toEqual({ left: 0, total })
    expect(find().cannot?.reasons.some((r) => /left in the/.test(r))).toBe(true)
  })

  it('never lists a type beyond the empire’s progress level', () => {
    const s = reachProduction()
    const st = s.game.step
    if (st.kind !== 'build') throw new Error('not building')
    const b = buildOptions(s, st.player)!
    for (const a of b.areas) for (const c of a.unavailable) for (const r of c.reasons) expect(r).not.toMatch(/needs progress level/)
  })
})
