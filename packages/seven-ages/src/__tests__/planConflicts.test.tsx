// The combat summary in the move plan (view/table/PlanConflicts.tsx, Lior, 24
// Dec 2026): both sides of each conflict the plan leads to, with the modifiers
// known now — what the engine then counts — and of another player's stack only
// the top counter, however much the client holds.

import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import type { PlatformSlots } from '@game-platform/sdk/ui'
import { afterEach, describe, expect, it } from 'vitest'
import { previewConflict } from '../engine/conflict.ts'
import { strengthRange, type Candidate } from '../engine/strengthRange.ts'
import { stackKey, stackOf, statsOf, UNIT_TYPE } from '../engine/query.ts'
import { contextFor, type GameState } from '../rules.ts'
import { arrange, play, scenarioGame, simplestMove } from '../testing.ts'
import type { AreaId, ConflictRound, GameAction } from '../types.ts'
import { applyPlan, reachers, type PlannedMove } from '../view/movePlanner.ts'
import { GameView } from '../view/GameView.tsx'

afterEach(cleanup)

if (!('ResizeObserver' in globalThis)) {
  ;(globalThis as Record<string, unknown>).ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
}

const platform: PlatformSlots = { title: 'Test game', menu: null, nextGame: null, history: null, reviewBanner: null, notices: null, chat: null, chatUnread: 0, log: <p>the log</p> }

/** A Manoeuvre with a one-unit move into another player's empire, which has `stack` units there. */
function attack(stack: number): { s: GameState; me: string; mover: string; area: AreaId; enemy: string; plan: PlannedMove[] } {
  for (let seed = 1; seed <= 6; seed++) {
    let s = scenarioGame('conflict', { players: 2 })
    for (let i = 0; i < 400 && s.status === 'active'; i++) {
      const st = s.game.step
      if (st.kind === 'move' && !s.game.disorderRemovedThisPass) {
        for (const [area, rows] of reachers(s, st.player, [])) {
          const enemy = s.game.areas[area].heldBy
          const row = rows.find((r) => !r.byShip)
          if (!row || !enemy || enemy === 'kingdom' || s.game.empires[enemy].owner === st.player) continue
          if (Object.values(s.game.units).some((u) => u.area === area && u.empireId === st.empireId)) continue
          const first = Object.values(s.game.units).find((u) => u.area === area && u.empireId === enemy)
          if (!first) continue
          const at = arrange(s, (g) => {
            for (const u of Object.values(g.units)) if (u.area === area && u.id !== first.id) delete g.units[u.id]
            g.stackTops = { ...g.stackTops, [stackKey(area, enemy)]: first.id }
            for (let n = 1; n < stack; n++) g.units[`extra${n}`] = { ...g.units[first.id], id: `extra${n}`, type: 'elephant' }
          })
          for (const id of row.unitIds) {
            for (const path of paths(at, st.player, id, area)) return { s: at, me: st.player, mover: st.empireId, area, enemy, plan: [{ unitIds: [id], leaderIds: [], path }] }
          }
        }
      }
      s = play(s, simplestMove(s, seed), seed * 1000 + i)
    }
  }
  throw new Error('no attack found')
}

/** One-step ways a unit can enter an area. */
function paths(s: GameState, me: string, id: string, area: AreaId): AreaId[][] {
  return applyPlan(s, me, [{ unitIds: [id], leaderIds: [], path: [area] }]).error ? [] : [[area]]
}

describe('combat to come, in the move plan', () => {
  it('counts what the first round then counts, card aside', () => {
    const { s, me, area, plan } = attack(1)
    const { g } = applyPlan(s, me, plan)
    const seen = previewConflict({ ...contextFor(s, null), g }, area, me)!
    expect(seen.defender.hidden).toBe(0)
    let x = play(s, { type: 'MOVES', playerId: me, moves: plan.map(({ unitIds, leaderIds, path }) => ({ unitIds, leaderIds, path })) })
    x = play(x, { type: 'END_MOVEMENT', playerId: me })
    let round: ConflictRound | undefined
    for (let i = 0; i < 40 && !round; i++) {
      x = play(x, simplestMove(x, 1), i)
      round = (x.game.chronicle.find((e) => e.kind === 'battle' && e.areas?.includes(area) && e.turn === s.game.turn)?.data as { rounds?: ConflictRound[] } | undefined)?.rounds?.[0]
    }
    expect(round, 'the conflict is fought').toBeTruthy()
    for (const key of ['active', 'defender'] as const) {
      const real = round![key].detail!
      expect(seen[key].detail.modifiers).toEqual(real.modifiers)
      expect(seen[key].detail.unitTotal).toBe(real.unitTotal)
      expect(seen[key].detail.total).toBe(real.total - real.cardValue)
    }
  })

  it('tells of another player’s stack its top counter and a number, never what is under it', () => {
    const { s, me, area, enemy, plan } = attack(3)
    const { g } = applyPlan(s, me, plan)
    const ctx = { ...contextFor(s, null), g }
    const seen = previewConflict(ctx, area, me)!
    const top = stackOf(g, area, enemy)[0]
    expect(UNIT_TYPE[top.type].cls).not.toBe('elephant')
    expect(seen.defender.detail.units.map((u) => u.type)).toEqual([top.type])
    expect(seen.defender.hidden).toBe(2)
    expect(JSON.stringify(seen)).not.toContain('elephant')
    // Whatever is under the top counter, the summary is the same.
    const other = { ...ctx, g: { ...g, units: Object.fromEntries(Object.entries(g.units).map(([id, u]) => [id, id.startsWith('extra') ? { ...u, type: 'spear' } : u])) } }
    expect(previewConflict(other, area, me)).toEqual(seen)
    // Its owner sees all of it.
    expect(previewConflict(ctx, area, s.game.empires[enemy].owner)!.defender.hidden).toBe(0)
  })

  it('gives the range the hidden units could add, and the real stack is within it', () => {
    const { s, me, area, plan, enemy } = attack(3)
    const { g } = applyPlan(s, me, plan)
    // The hidden two are of the kind on top, which the empire can build.
    const top = stackOf(g, area, enemy)[0]
    const units = Object.fromEntries(Object.entries(g.units).map(([id, u]) => [id, id.startsWith('extra') ? { ...u, type: top.type } : u]))
    const ctx = { ...contextFor(s, null), g: { ...g, units } }
    const { range } = previewConflict(ctx, area, me)!.defender
    const real = previewConflict(ctx, area, s.game.empires[enemy].owner)!.defender
    expect(real.range).toBeNull()
    expect(range!.low).toBeLessThanOrEqual(real.detail.total)
    expect(range!.high).toBeGreaterThanOrEqual(real.detail.total)
    expect(range!.low).toBeLessThan(range!.high)
  })

  it('finds the weakest and the strongest stack, as trying every mix does', () => {
    const kinds: Candidate[] = [
      { front: 2, support: 3, line: 'a', foot: true },
      { front: 6, support: 4, line: 'a', foot: true },
      { front: 1, support: 4, line: 'b', foot: true },
      { front: 3, support: 2, line: 'c', foot: false },
      { front: 3, support: 5, line: 'd', foot: false },
    ]
    const left = (line: string) => ({ a: 2, b: 1, c: 3, d: 2 })[line] ?? 0
    const worth = (units: Candidate[], halved: boolean) => {
      const half = halved && units.every((u) => u.foot) ? 0.5 : 1
      const gains = units.map((u) => u.front * half - u.support).sort((x, y) => y - x)
      const total = units.reduce((sum, u) => sum + u.support, 0) + gains.slice(0, Math.ceil(units.length / 2)).reduce((sum, x) => sum + x, 0)
      return Math.floor(total + 0.5)
    }
    const mixes = (n: number, from = 0): Candidate[][] => (n === 0 ? [[]] : kinds.flatMap((k, i) => (i < from ? [] : mixes(n - 1, i).map((rest) => [k, ...rest]))))
    for (const halved of [false, true])
      for (const known of [[kinds[0]], [kinds[3]], [kinds[1], kinds[2]]])
        for (const n of [1, 2, 3, 4]) {
          const all = mixes(n)
            .filter((mix) => ['a', 'b', 'c', 'd'].every((l) => mix.filter((u) => u.line === l).length <= left(l)))
            .map((mix) => worth([...known, ...mix], halved))
          expect(strengthRange(known, kinds, left, n, halved)).toEqual({ low: Math.min(...all), high: Math.max(...all) })
        }
  })

  it('says the same when choosing which conflict to fight first', () => {
    const { s, me, area, plan } = attack(3)
    const { g } = applyPlan(s, me, plan)
    const planned = previewConflict({ ...contextFor(s, null), g }, area, me)
    const moved = play(s, { type: 'MOVES', playerId: me, moves: plan.map(({ unitIds, leaderIds, path }) => ({ unitIds, leaderIds, path })) })
    const step = moved.game.step
    if (step.kind !== 'move') throw new Error('not moving')
    const x = arrange(moved, (game) => {
      const { pass, strategistOnly, specialLeft, invaded, crossed, startControl } = step
      game.moveMemory = { pass, strategistOnly, specialLeft, invaded, crossed, startControl }
      // A second contested area, so there is a choice to make.
      game.step = { kind: 'conflicts', marker: step.marker, player: me, empireId: step.empireId, areas: [area, plan[0].from ?? s.game.units[plan[0].unitIds[0]].area], conflict: null, after: 'move' }
    })
    expect(previewConflict(contextFor(x, null), area, me)).toEqual(planned)
    const sent: GameAction[] = []
    render(<GameView state={x} players={x.players.map((p) => ({ id: p.id, display_name: p.displayName, color: '#e11d48' }))} myPlayerId={me} submitting={false} onAction={(a) => sent.push(a)} platform={platform} />)
    const name = x.game.map.areas.find((a) => a.id === area)!.name
    const box = screen.getByRole('group', { name: `Combat in ${name}` })
    expect(box.textContent).toMatch(/Before the card\d+ to \d+/)
    expect(box.textContent).not.toMatch(/elephant/i)
    fireEvent.click(within(box).getByRole('button', { name: new RegExp(name) }))
    expect(sent[0]).toMatchObject({ type: 'RESOLVE_CONFLICT', area })
  })

  it('shows both sides under the planned moves', () => {
    const { s, me, area, enemy, mover, plan } = attack(3)
    const name = s.game.map.areas.find((a) => a.id === area)!.name
    const from = s.game.map.areas.find((a) => a.id === s.game.units[plan[0].unitIds[0]].area)!.name
    const sent: GameAction[] = []
    render(<GameView state={s} players={s.players.map((p) => ({ id: p.id, display_name: p.displayName, color: '#e11d48' }))} myPlayerId={me} submitting={false} onAction={(a) => sent.push(a)} platform={platform} />)
    expect(screen.queryByRole('group', { name: `Combat in ${name}` })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: new RegExp(`^Move to ${name}: `) }))
    const box = screen.getByRole('group', { name: `Units that can reach ${name}` })
    fireEvent.click(within(box).getByRole('button', { name: new RegExp(`^From ${from}: `) }))
    fireEvent.click(within(box).getAllByRole('button', { name: / from .*: \d+ of \d+ going/ })[0])
    const fight = screen.getByRole('group', { name: `Combat in ${name}` })
    const attacker = within(fight).getByRole('group', { name: `Attacker: ${s.game.empires[mover].name}` })
    const defender = within(fight).getByRole('group', { name: `Defender: ${s.game.empires[enemy].name}` })
    expect(attacker.textContent).toContain('Before the card')
    const top = stackOf(s.game, area, enemy)[0]
    expect(defender.textContent).toContain(UNIT_TYPE[top.type].name)
    expect(defender.textContent).toContain(String(statsOf(top).front))
    expect(defender.textContent).toContain('2 hidden units')
    expect(defender.textContent).toMatch(/Before the card\d+ to \d+/)
    expect(defender.textContent).not.toMatch(/elephant/i)
    // Dropping the move takes it away.
    fireEvent.click(screen.getByRole('button', { name: 'Drop move 1' }))
    expect(screen.queryByRole('group', { name: `Combat in ${name}` })).toBeNull()
  })
})
