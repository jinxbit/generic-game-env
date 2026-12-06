// BUILD_PLAN: a build — a new empire's set-up or a Production — planned on
// the table and sent as one action. Its parts run in order through the same
// rules as BUILD / BUILD_FORT / SETUP_LEADER / BUILD_ELITE (same result as
// sending them one by one), `end` finishes the build as END_ACTION does,
// other actions are refused, and a plan with units is as secret as BUILD.
// A Production that can't pay upkeep for every unit starts with the units
// not maintained (DISBAND), which must be no more than the treasury needs.

import { describe, expect, it } from 'vitest'
import { simplestMove } from '../bots.ts'
import { actionIsSecret, contextFor, type GameState } from '../rules.ts'
import { maintenanceCost } from '../engine/production.ts'
import { arrange, play, rejection, scenarioGame } from '../testing.ts'
import type { GameAction, BuildPlanPart } from '../types.ts'
import { buildOptions } from '../view/buildOptions.ts'

/** Plays simple moves until a player is at a build of this kind (set-up or Production) with money to spend. */
function reach(kind: 'setup' | 'build'): GameState {
  for (let seed = 1; seed <= 8; seed++) {
    let s = scenarioGame('conflict', { players: 2 })
    for (let i = 0; i < 600 && s.status === 'active'; i++) {
      const st = s.game.step
      if (st.kind === kind && (st.kind !== 'setup' || st.stage === 'build')) {
        const b = buildOptions(s, st.player)
        if (b && b.areas.some((a) => a.choices.some((c) => c.kind === 'unit' && c.cost <= b.money))) return s
      }
      s = play(s, simplestMove(s, seed), seed * 1000 + i)
    }
  }
  throw new Error(`no ${kind} build reached`)
}

/** Up to `n` affordable unit placements, each chosen on the game the earlier ones leave. */
function placements(s: GameState, me: string, n: number): BuildPlanPart[] {
  const parts: BuildPlanPart[] = []
  let cur = s
  for (let i = 0; i < n; i++) {
    const b = buildOptions(cur, me)
    const area = b?.areas.find((a) => a.choices.some((c) => c.kind === 'unit' && c.cost <= b.money))
    const c = area?.choices.find((x) => x.kind === 'unit' && x.cost <= b!.money)
    if (!area || !c) break
    const part: BuildPlanPart = { type: 'BUILD', unitType: c.id, area: area.id, count: 1 }
    parts.push(part)
    cur = play(cur, { ...part, playerId: me } as GameAction)
  }
  return parts
}

describe.each(['setup', 'build'] as const)('BUILD_PLAN in %s', (kind) => {
  const s = reach(kind)
  const st = s.game.step
  if (st.kind !== 'setup' && st.kind !== 'build') throw new Error('not building')
  const me = st.player
  const other = s.turnOrder.find((p) => p !== me)!
  const parts = placements(s, me, 3)
  // A Production may add an elite marker, when the rules allow one after the units.
  if (kind === 'build') {
    let after = s
    for (const p of parts) after = play(after, { ...p, playerId: me } as GameAction)
    if (!rejection(after, { type: 'BUILD_ELITE', playerId: me })) parts.push({ type: 'BUILD_ELITE' })
  }

  it('gives the same game as the placements sent one by one, in one log entry', () => {
    expect(parts.length).toBeGreaterThan(0)
    let one = s
    for (const p of parts) one = play(one, { ...p, playerId: me } as GameAction)
    const plan = play(s, { type: 'BUILD_PLAN', playerId: me, parts })
    expect(plan.actionHistory.length).toBe(s.actionHistory.length + 1)
    expect(plan.game.units).toEqual(one.game.units)
    expect(plan.game.empires[st.empireId].money).toBe(one.game.empires[st.empireId].money)
    expect(plan.game.step).toEqual(one.game.step)
  })

  it('ends the build like END_ACTION when asked', () => {
    let one = s
    for (const p of parts) one = play(one, { ...p, playerId: me } as GameAction)
    one = play(one, { type: 'END_ACTION', playerId: me })
    const plan = play(s, { type: 'BUILD_PLAN', playerId: me, parts, end: true })
    expect(plan.game.step).toEqual(one.game.step)
    expect(plan.game.units).toEqual(one.game.units)
  })

  it('refuses illegal plans', () => {
    expect(rejection(s, { type: 'BUILD_PLAN', playerId: me, parts: [] })).toMatch(/Plan something/)
    expect(rejection(s, { type: 'BUILD_PLAN', playerId: me, parts: [{ type: 'END_ACTION' } as never] })).toMatch(/can’t be part of a build/)
    expect(rejection(s, { type: 'BUILD_PLAN', playerId: other, parts, end: true })).toMatch(/not building/)
    // More than the treasury can pay for.
    const broke: BuildPlanPart[] = Array.from({ length: 40 }, () => parts[0])
    expect(rejection(s, { type: 'BUILD_PLAN', playerId: me, parts: broke })).not.toBeNull()
  })

  it('is secret from the others when it places units', () => {
    const hidden = { ...s, hiddenInformationEnabled: true }
    const entry = { action: { type: 'BUILD_PLAN', playerId: me, parts }, seq: 0 } as never
    expect(actionIsSecret(entry, hidden, other)).toBe(true)
    expect(actionIsSecret(entry, hidden, me)).toBe(false)
  })
})

describe('BUILD_PLAN with units not maintained', () => {
  // A Production whose treasury is one short of the upkeep: one unit must go unpaid.
  const base = reach('build')
  const st0 = base.game.step
  if (st0.kind !== 'build') throw new Error('not producing')
  const me = st0.player
  const units = Object.values(base.game.units).filter((u) => u.empireId === st0.empireId)
  const s = arrange(base, (g) => {
    g.step = { kind: 'maintain', marker: st0.marker, player: me, empireId: st0.empireId }
    g.empires[st0.empireId].money = maintenanceCost(contextFor(base, null), base.game.empires[st0.empireId]) - 1
  })

  it('pays upkeep, builds and ends in one log entry, as DISBAND then the rest would', () => {
    const drop = [units[0].id]
    let one = play(s, { type: 'DISBAND', playerId: me, unitIds: drop })
    one = play(one, { type: 'END_ACTION', playerId: me })
    const plan = play(s, { type: 'BUILD_PLAN', playerId: me, parts: [{ type: 'DISBAND', unitIds: drop }], end: true })
    expect(plan.actionHistory.length).toBe(s.actionHistory.length + 1)
    expect(plan.game.units).toEqual(one.game.units)
    expect(plan.game.areas).toEqual(one.game.areas)
    expect(plan.game.step).toEqual(one.game.step)
  })

  it('must maintain every unit it can pay for, and settle upkeep before building', () => {
    if (units.length >= 2) expect(rejection(s, { type: 'BUILD_PLAN', playerId: me, parts: [{ type: 'DISBAND', unitIds: [units[0].id, units[1].id] }], end: true })).toMatch(/must/)
    expect(rejection(s, { type: 'BUILD_PLAN', playerId: me, parts: [], end: true })).not.toBeNull()
    expect(rejection(s, { type: 'BUILD_PLAN', playerId: me, parts: [{ type: 'BUILD_ELITE' }] })).not.toBeNull()
  })
})
