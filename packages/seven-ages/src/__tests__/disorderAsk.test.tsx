// Moves sent, disorder still removable: the Orders ask about it before the
// movement can end (view/table/useDisorderAsk.ts; Lior, 25 Dec 2026).

import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import type { PlatformSlots } from '@game-platform/sdk/ui'
import { afterEach, describe, expect, it } from 'vitest'
import type { GameState } from '../rules.ts'
import { arrange, newGame, play, simplestMove } from '../testing.ts'
import type { AreaId, GameAction } from '../types.ts'
import { applyPlan, reachers } from '../view/movePlanner.ts'
import { GameView } from '../view/GameView.tsx'

const wide = window.innerWidth
afterEach(() => {
  cleanup()
  window.innerWidth = wide
})

if (!('ResizeObserver' in globalThis)) {
  ;(globalThis as Record<string, unknown>).ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
}

const platform: PlatformSlots = { title: 'Test game', menu: null, nextGame: null, history: null, reviewBanner: null, notices: null, chat: null, chatUnread: 0, log: <p>the log</p> }

/** A Manoeuvre with a crowded area in disorder (`calm`: enough units to remove it), and a one-unit move to an area nobody holds. */
function setUp(calm: boolean): { before: GameState; moved: GameState; me: string; area: AreaId } {
  let s = newGame({ players: 2 })
  for (let i = 0; i < 3000 && s.status === 'active'; i++) {
    const st = s.game.step
    if (st.kind === 'move' && s.game.turn >= 2 && !s.game.disorderRemovedThisPass && st.startControl.length) {
      const unit = Object.values(s.game.units).find((u) => u.empireId === st.empireId && u.area === st.startControl[0])
      if (unit) {
        const before = arrange(s, (g) => {
          g.areas[unit.area].disordered = true
          g.areas[unit.area].fort = false
          if (!calm) for (const u of Object.values(g.units)) if (u.area === unit.area && u.id !== unit.id) delete g.units[u.id]
          for (let k = 0; k < (calm ? 9 : 0); k++) g.units[`calm-${k}`] = { ...unit, id: `calm-${k}`, aboard: undefined }
        })
        for (const [to, rows] of reachers(before, st.player, [])) {
          if (before.game.areas[to].heldBy || Object.values(before.game.units).some((u) => u.area === to)) continue
          for (const id of rows.flatMap((r) => r.unitIds)) {
            const move = { unitIds: [id], leaderIds: [], path: [to] }
            if (!applyPlan(before, st.player, [move]).error) return { before, moved: play(before, { type: 'MOVES', playerId: st.player, moves: [move] }), me: st.player, area: unit.area }
          }
        }
      }
    }
    s = play(s, simplestMove(s, 1), i)
  }
  throw new Error('no Manoeuvre reached')
}

function show(s: GameState, me: string) {
  const sent: GameAction[] = []
  render(<GameView state={s} players={s.players.map((p) => ({ id: p.id, display_name: p.displayName, color: '#e11d48' }))} myPlayerId={me} submitting={false} onAction={(a) => sent.push(a)} platform={platform} />)
  return sent
}
const question = () => screen.queryByRole('heading', { name: 'Remove disorder before you end?' })
/** An empire's last move waits for its stances first (view/table/Stances.tsx): sent on without any. */
const skipStances = () => {
  const skip = screen.queryByRole('button', { name: /^Send/ })
  if (skip) fireEvent.click(skip)
}
const areaName = (s: GameState, id: AreaId) => s.game.map.areas.find((a) => a.id === id)!.name

describe('removing disorder, asked about before a Manoeuvre ends', () => {
  it('asks once the moves are sent, and removes it from there', () => {
    const { moved, me, area } = setUp(true)
    const sent = show(moved, me)
    expect(question()).toBeTruthy()
    // The only way to end is the question's own answer.
    expect(screen.queryByRole('button', { name: /^End / })).toBeNull()
    const box = screen.getByRole('group', { name: 'Remove disorder' })
    // The unit it costs is drawn, not named (Lior, 26 Dec 2026); its name is the picture's label.
    expect(box.textContent).toMatch(/costs 1/)
    expect(within(box).getByRole('img', { name: /\w+/ }).querySelector('svg')).toBeTruthy()
    fireEvent.click(within(box).getByRole('button', { name: `Remove disorder in ${areaName(moved, area)}` }))
    expect(sent).toEqual([expect.objectContaining({ type: 'REMOVE_DISORDER', area })])
  })

  it('lets the player pick which kind of unit it costs', () => {
    const { moved, me, area } = setUp(true)
    const mixed = arrange(moved, (g) => {
      for (const [id, type] of [['calm-0', 'sword'], ['calm-1', 'archer']]) g.units[id] = { ...g.units[id], type }
    })
    const sent = show(mixed, me)
    const pick = screen.getByRole('group', { name: `The unit it costs in ${areaName(mixed, area)}` })
    const archer = within(pick).getByRole('button', { name: 'Archer' })
    expect(archer.querySelector('svg')).toBeTruthy()
    expect(archer.textContent).not.toContain('Archer')
    fireEvent.click(archer)
    fireEvent.click(within(screen.getByRole('group', { name: 'Remove disorder' })).getByRole('button', { name: `Remove disorder in ${areaName(mixed, area)}` }))
    expect(sent).toEqual([expect.objectContaining({ type: 'REMOVE_DISORDER', area, unitId: 'calm-1' })])
  })

  it('can be left, or put off to move more units; ending then asks again', () => {
    const { moved, me } = setUp(true)
    const sent = show(moved, me)
    fireEvent.click(screen.getByRole('button', { name: 'Move more units' }))
    expect(question()).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: /^End / }))
    expect(sent).toEqual([])
    expect(question()).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /^Leave it\. End / }))
    skipStances()
    expect(sent).toEqual([expect.objectContaining({ type: 'END_MOVEMENT' })])
  })

  it('does not ask before anything is sent, only when the movement is ended', () => {
    const { before, me } = setUp(true)
    const sent = show(before, me)
    expect(question()).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: /^End / }))
    expect(question()).toBeTruthy()
    expect(sent).toEqual([])
  })

  it('asks nothing when no disorder can be removed', () => {
    const { moved, me } = setUp(false)
    const sent = show(moved, me)
    expect(question()).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: /^End / }))
    skipStances()
    expect(sent).toEqual([expect.objectContaining({ type: 'END_MOVEMENT' })])
  })

  it('brings the Orders up on a phone', () => {
    window.innerWidth = 390
    const { moved, me } = setUp(true)
    show(moved, me)
    expect(screen.getByRole('tab', { name: 'Orders' }).getAttribute('aria-selected')).toBe('true')
    expect(question()).toBeTruthy()
  })
})
