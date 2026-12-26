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
import { sentMoves } from '../view/sentMoves.ts'
import { GameView } from '../view/GameView.tsx'
import type { Table } from '../view/table/context.ts'
import { HoverCard } from '../view/table/HoverCard.tsx'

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
      { front: 2, support: 3, line: 'a' },
      { front: 6, support: 4, line: 'a' },
      { front: 1, support: 4, line: 'b' },
      { front: 3, support: 2, line: 'c' },
      { front: 3, support: 5, line: 'd' },
    ]
    const left = (line: string) => ({ a: 2, b: 1, c: 3, d: 2 })[line] ?? 0
    const worth = (units: Candidate[]) => {
      const gains = units.map((u) => u.front - u.support).sort((x, y) => y - x)
      const total = units.reduce((sum, u) => sum + u.support, 0) + gains.slice(0, Math.ceil(units.length / 2)).reduce((sum, x) => sum + x, 0)
      return total
    }
    const mixes = (n: number, from = 0): Candidate[][] => (n === 0 ? [[]] : kinds.flatMap((k, i) => (i < from ? [] : mixes(n - 1, i).map((rest) => [k, ...rest]))))
    for (const known of [[kinds[0]], [kinds[3]], [kinds[1], kinds[2]]])
      for (const n of [1, 2, 3, 4]) {
        const all = mixes(n)
          .filter((mix) => ['a', 'b', 'c', 'd'].every((l) => mix.filter((u) => u.line === l).length <= left(l)))
          .map((mix) => worth([...known, ...mix]))
        expect(strengthRange(known, kinds, left, n)).toEqual({ low: Math.min(...all), high: Math.max(...all) })
      }
  })

  describe('rules that hang on what is committed', () => {
    /** The conflict with these units on each side, the defender a kingdom unless `hidden` puts that many more under its top counter. */
    const fight = (mine: string[], theirs: string[], opts: { hidden?: number; city?: number } = {}) => {
      const { s, me, area, mover, enemy } = attack(1)
      const x = arrange(s, (g) => {
        const like = Object.values(g.units).find((u) => u.empireId === mover)!
        const foe = Object.values(g.units).find((u) => u.area === area)!
        for (const u of Object.values(g.units)) if (u.area === area) delete g.units[u.id]
        mine.forEach((type, i) => (g.units[`m${i}`] = { ...like, id: `m${i}`, type, area }))
        const who = opts.hidden ? { empireId: enemy } : { empireId: 'kingdom' as const, set: 'kingdom' }
        const under = Array<string>(opts.hidden ?? 0).fill(theirs[0])
        ;[...theirs, ...under].forEach((type, i) => (g.units[`t${i}`] = { ...foe, ...who, id: `t${i}`, type, area }))
        g.stackTops = { ...g.stackTops, [stackKey(area, enemy)]: 't0' }
        g.areas[area] = { ...g.areas[area], heldBy: opts.hidden ? enemy : 'kingdom', city: opts.city ?? 0 }
      })
      return previewConflict(contextFor(x, null), area, me)!
    }
    const line = (side: { detail: { modifiers: { label: string; value: number }[] } }, label: RegExp) => side.detail.modifiers.find((m) => label.test(m.label))

    it('counts the halved front when it is certain, as a line with what it takes off', () => {
      const { active } = fight(['sword', 'cannon'], ['chariot'])
      expect(active.detail.unitTotal).toBe(8)
      expect(line(active, /^front halved/)?.value).toBe(-1)
      expect(active.reminders).toEqual([])
      const others = active.detail.modifiers.filter((m) => !/^front halved/.test(m.label)).reduce((sum, m) => sum + m.value, 0)
      expect(active.detail.total).toBe(7 + others)
    })

    it('only reminds of it when the enemy, or the side itself, has a choice', () => {
      const mixed = fight(['sword', 'cannon'], ['chariot', 'sword']).active
      expect(mixed.detail.unitTotal).toBe(8)
      expect(line(mixed, /^front halved/)).toBeUndefined()
      expect(mixed.reminders).toEqual(['Front halved (−1) if the enemy commits only cavalry or aircraft.'])
      const own = fight(['sword', 'chariot'], ['chariot']).active
      expect(line(own, /^front halved/)).toBeUndefined()
      expect(own.reminders).toEqual(['Front halved if this side commits only infantry and missile units.'])
      expect(fight(['sword'], ['spear']).active.reminders).toEqual([])
    })

    it('reminds of it when the enemy could have cavalry hidden, even with cavalry on top', () => {
      const { active, defender } = fight(['sword', 'cannon'], ['chariot'], { hidden: 2 })
      expect(defender.hidden).toBe(2)
      expect(active.detail.unitTotal).toBe(8)
      expect(line(active, /^front halved/)).toBeUndefined()
      expect(active.reminders).toContain('Front halved (−1) if the enemy commits only cavalry or aircraft.')
    })

    it('keeps the city unless every attacker is a siege unit', () => {
      const some = fight(['sword', 'cannon'], ['spear'], { city: 2 }).defender
      expect(line(some, /^city$/)?.value).toBe(2)
      expect(some.reminders).toEqual(['City +2 is lost if the attacker commits a siege unit.'])
      const all = fight(['cannon'], ['spear'], { city: 2 }).defender
      expect(line(all, /^city$/)).toBeUndefined()
      expect(line(all, /siege unit/)).toBeTruthy()
      expect(all.reminders).toEqual([])
    })

    it('takes the front from chariots only when the enemy has nothing but elephants', () => {
      const some = fight(['chariot'], ['elephant', 'spear']).active
      expect(some.detail.units[0].front).toBeGreaterThan(0)
      expect(some.reminders).toEqual(['Chariots, light horse and horse archers have no front if the enemy commits an elephant.'])
      const all = fight(['chariot'], ['elephant']).active
      expect(all.detail.units[0].front).toBe(0)
      expect(all.reminders).toEqual([])
    })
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

  // Lior, 26 Dec 2026: "In manouvre, when showing the area pop up, show the ensuing battle preview".
  it('shows in the area’s details, to the player moving there only', () => {
    const { s, me, area, enemy, plan } = attack(3)
    const name = s.game.map.areas.find((a) => a.id === area)!.name
    const details = (g: GameState['game'], viewer: string, at = area) => {
      cleanup()
      const ctx = contextFor(s, null)
      const t = {
        g: s.game,
        view: g,
        ctx,
        viewCtx: { ...ctx, g },
        me: viewer,
        empireName: (id: string) => g.empires[id]?.name ?? 'Kingdom',
        areaName: (id: string) => g.map.areas.find((a) => a.id === id)?.name ?? id,
      } as unknown as Table
      render(<HoverCard t={t} area={at} inline />)
      return screen.queryByRole('group', { name: /^Combat in / })
    }
    const { g } = applyPlan(s, me, plan)
    const box = details(g, me)!
    expect(box.getAttribute('aria-label')).toBe(`Combat in ${name}`)
    expect(within(box).getByRole('group', { name: `Defender: ${s.game.empires[enemy].name}` }).textContent).toMatch(/2 hidden units.*Before the card\d+ to \d+/)
    expect(box.textContent).not.toMatch(/elephant/i)
    // Not without the move, not in an area without a conflict, not to the other player.
    expect(details(s.game, me)).toBeNull()
    expect(details(g, me, g.map.areas.find((a) => !Object.values(g.units).some((u) => u.area === a.id))!.id)).toBeNull()
    expect(details(g, s.game.empires[enemy].owner)).toBeNull()
    // Movement over: only while the conflict is still to be fought.
    const step = g.step
    if (step.kind !== 'move') throw new Error('not moving')
    const choosing = (areas: AreaId[]) => ({ ...g, step: { kind: 'conflicts' as const, marker: step.marker, player: me, empireId: step.empireId, areas, conflict: null, after: 'move' as const } })
    expect(details(choosing([area]), me)).toBeTruthy()
    expect(details(choosing([]), me)).toBeNull()
  })

  // Lior, 25 Dec 2026: he undid the disorder removal after his moves, and the plan said nothing was planned over a combat to come.
  it('lists the moves already sent when an Undo took back only the step after them', () => {
    const { s: start, me, mover, area, plan } = attack(1)
    // Another area of the mover's in disorder, to remove after moving.
    const stays = Object.values(start.game.units).find((u) => u.empireId === mover && !plan[0].unitIds.includes(u.id) && start.game.areas[u.area].heldBy === mover)!
    const s = arrange(start, (g) => {
      g.areas[stays.area].disordered = true
      for (let n = 0; n < 5; n++) g.units[`guard${n}`] = { ...stays, id: `guard${n}` }
    })
    const moved = play(s, { type: 'MOVES', playerId: me, moves: plan.map(({ unitIds, leaderIds, path }) => ({ unitIds, leaderIds, path })) })
    const removed = play(moved, { type: 'REMOVE_DISORDER', playerId: me, area: stays.area })
    // What an Undo leaves: the game as it was, with both entries in the log.
    const entry = (type: string) => ({ ...removed.actionHistory[removed.actionHistory.length - 1], action: { type, playerId: me } }) as (typeof removed.actionHistory)[number]
    const undoneOnce = { ...moved, actionHistory: [...removed.actionHistory, entry('UNDO_ACTION')] }
    const undoneTwice = { ...s, actionHistory: [...removed.actionHistory, entry('UNDO_ACTION'), entry('UNDO_ACTION')] }
    const from = s.game.units[plan[0].unitIds[0]].area
    // The scenario's own moves of this pass come first, if it sent any.
    const before = sentMoves(s, me)
    const sent = { moves: [...before.moves, ...plan.map(({ unitIds, leaderIds, path }) => ({ unitIds, leaderIds, path, from }))], submissions: before.submissions + 1 }
    expect(sentMoves(undoneOnce, me)).toEqual({ ...sent, undoable: true })
    expect(sentMoves(removed, me)).toEqual({ ...sent, undoable: false })
    expect(sentMoves(undoneTwice, me)).toEqual(before)

    const name = s.game.map.areas.find((a) => a.id === area)!.name
    const fromName = s.game.map.areas.find((a) => a.id === from)!.name
    const { container } = render(<GameView state={undoneOnce} players={s.players.map((p) => ({ id: p.id, display_name: p.displayName, color: '#e11d48' }))} myPlayerId={me} submitting={false} onAction={() => {}} platform={platform} />)
    const list = screen.getByRole('region', { name: 'Moves already sent' })
    expect(list.textContent).toContain(`${fromName} → ${name}`)
    // And the map shows them, as it did while they were planned (Lior, 26 Dec 2026).
    const lines = [...container.querySelectorAll('[data-move] title')].map((x) => x.textContent)
    expect(lines).toHaveLength(sent.moves.length)
    expect(lines).toContain(`1 unit: ${fromName} → ${name} — ends in a conflict — already sent`)
    fireEvent.click(container.querySelector(`[data-move="${sent.moves.length - 1}"] path`)!)
    expect(screen.getByRole('group', { name: `Units that can reach ${name}` })).toBeTruthy()
    expect(list.textContent).toContain('conflict')
    expect(list.textContent).toMatch(/Undo takes (them back|back the last ones sent)/)
    expect(screen.queryByText('No moves planned yet.')).toBeNull()
    expect(screen.getByText('No further moves planned.')).toBeTruthy()
    expect(screen.getByRole('group', { name: `Combat in ${name}` })).toBeTruthy()
  })
})
