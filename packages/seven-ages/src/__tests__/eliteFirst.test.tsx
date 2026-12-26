// An elite marker costs 1 for each unit on the map (04.030), units just built
// included: the build plan can put it before the new units, where it is
// cheaper (Lior, 26 Dec 2026).

import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import type { PlatformSlots } from '@game-platform/sdk/ui'
import { afterEach, describe, expect, it } from 'vitest'
import { eliteCost } from '../engine/production.ts'
import { unitsOf } from '../engine/query.ts'
import { contextFor, type GameState } from '../rules.ts'
import { arrange, newGame, play, simplestMove } from '../testing.ts'
import type { GameAction, BuildPlanPart } from '../types.ts'
import { GameView } from '../view/GameView.tsx'
import { withEliteFirst } from '../view/table/useBuildPlan.ts'

const platform: PlatformSlots = { title: 'Test game', menu: null, nextGame: null, history: null, reviewBanner: null, notices: null, chat: null, chatUnread: 0, log: <p>the log</p> }

if (!('ResizeObserver' in globalThis)) {
  ;(globalThis as Record<string, unknown>).ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
}

afterEach(() => {
  cleanup()
  localStorage.clear() // the plan kept in this browser (planStore.ts)
})

const UNIT = 'spear'

/** A Production of an empire with 4 Spears, no leaders, all in one area whose city takes 3 more, and this much money. */
function production(money: number): { s: GameState; me: string; empireId: string; area: string } {
  let s = newGame({ players: 2 })
  for (let i = 0; i < 3000 && s.game.step.kind !== 'build'; i++) s = play(s, simplestMove(s, 1), i)
  const st = s.game.step
  if (st.kind !== 'build') throw new Error('no Production reached')
  const area = s.game.map.areas.find((a) => a.kind === 'land' && s.game.areas[a.id].heldBy === st.empireId)!.id
  s = arrange(s, (g) => {
    const e = g.empires[st.empireId]
    Object.assign(e, { money, elites: 0 })
    for (const u of unitsOf(contextFor(s, null), e.id)) delete g.units[u.id]
    for (let i = 0; i < 4; i++) g.units[`own-${i}`] = { id: `own-${i}`, empireId: e.id, type: UNIT, set: e.counterSet, area, mp: 0 }
    g.areas[area] = { ...g.areas[area], city: 3 }
  })
  return { s, me: st.player, empireId: st.empireId, area }
}

function open({ s, me, area }: ReturnType<typeof production>, spears: number) {
  const sent: GameAction[] = []
  render(<GameView state={s} players={s.players.map((p) => ({ id: p.id, display_name: p.displayName, color: '#e11d48' }))} myPlayerId={me} submitting={false} onAction={(a) => sent.push(a)} platform={platform} />)
  const name = s.game.map.areas.find((a) => a.id === area)!.name
  const chip = screen.getAllByRole('button').find((x) => x.getAttribute('aria-pressed') !== null && x.textContent?.startsWith(name))!
  if (chip.getAttribute('aria-pressed') !== 'true') fireEvent.click(chip)
  for (let i = 0; i < spears; i++) fireEvent.click(screen.getByRole('button', { name: /^Build Spear for / }))
  return sent
}

const button = (name: RegExp) => screen.queryByRole('button', { name })
const kinds = (a: GameAction) => (a as unknown as { parts: BuildPlanPart[] }).parts.map((p) => p.type)

describe('an elite marker built first', () => {
  it('keeps the upkeep and the events ahead of it, and the other builds in their order', () => {
    const unit = (area: string): BuildPlanPart => ({ type: 'BUILD', unitType: UNIT, area, count: 1 })
    const upkeep: BuildPlanPart = { type: 'DISBAND', unitIds: ['u'] }
    expect(withEliteFirst([upkeep, unit('a'), { type: 'BUILD_ELITE' }, unit('b')])).toEqual([upkeep, { type: 'BUILD_ELITE' }, unit('a'), unit('b')])
    expect(withEliteFirst([unit('a')])).toEqual([{ type: 'BUILD_ELITE' }, unit('a')])
  })

  it('moves a planned one before the units, at the lower price, and sends it so', () => {
    const p = production(60)
    expect(eliteCost(contextFor(p.s, null), p.s.game.empires[p.empireId])).toBe(4)
    const sent = open(p, 2)
    fireEvent.click(button(/^Add an elite \$6$/)!)
    // Offered where the builds are chosen, and on its line of the plan.
    expect(button(/^Build the elite first \$4 instead of \$6$/)).toBeTruthy()
    fireEvent.click(button(/^Build first \$4$/)!)
    expect(button(/first/)).toBeNull()
    fireEvent.click(button(/^Finish building \(3\)$/)!)
    if (screen.queryByRole('dialog')) fireEvent.keyDown(window, { key: 'Enter' })
    expect(kinds(sent[0])).toEqual(['BUILD_ELITE', 'BUILD', 'BUILD'])
    const after = play(p.s, sent[0])
    expect(after.game.empires[p.empireId].elites).toBe(1)
  })

  it('offers no "first" while no unit is planned: it costs the same', () => {
    open(production(60), 0)
    expect(button(/^Add an elite \$4$/)).toBeTruthy()
    expect(button(/first/)).toBeNull()
  })

  it('adds one first when only that leaves the money for it', () => {
    // 2 Spears leave less than the 6 it would cost after them, but the 4 it costs before them.
    const probe = production(60)
    const one = play(probe.s, { type: 'BUILD', playerId: probe.me, unitType: UNIT, area: probe.area, count: 1 } as GameAction)
    const spear = 60 - one.game.empires[probe.empireId].money
    const p = production(2 * spear + 4)
    const sent = open(p, 2)
    expect(button(/^Add an elite \$/)).toBeNull()
    fireEvent.click(button(/^Add an elite, built first \$4$/)!)
    fireEvent.click(button(/^Finish building \(3\)$/)!)
    if (screen.queryByRole('dialog')) fireEvent.keyDown(window, { key: 'Enter' })
    expect(kinds(sent[0])).toEqual(['BUILD_ELITE', 'BUILD', 'BUILD'])
    expect(play(p.s, sent[0]).game.empires[p.empireId].money).toBeGreaterThanOrEqual(0)
  })
})
