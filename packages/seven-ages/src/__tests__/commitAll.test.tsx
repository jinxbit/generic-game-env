// The battle board's "Add all units" / "Clear all" (view/table/CombatBoard.tsx):
// they fill and empty the plan; only Commit sends it.

import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import type { PlatformSlots } from '@game-platform/sdk/ui'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { newGame, play, simplestMove } from '../testing.ts'
import type { GameState } from '../rules.ts'
import type { GameAction, Unit } from '../types.ts'
import { GameView } from '../view/GameView.tsx'

const platform: PlatformSlots = { title: 'Test game', menu: null, nextGame: null, history: null, reviewBanner: null, notices: null, chat: null, chatUnread: 0, log: <p>the log</p> }

if (!('ResizeObserver' in globalThis)) {
  ;(globalThis as Record<string, unknown>).ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
}

beforeEach(() => localStorage.clear())
afterEach(cleanup)

/** A commit with several units to choose from. */
function bigCommit(): { s: GameState; me: string; units: Unit[] } {
  let s = newGame({ players: 3 })
  for (let i = 0; i < 12000 && s.status === 'active'; i++) {
    const a = simplestMove(s, 1)
    const c = s.game.step.kind === 'conflicts' ? s.game.step.conflict : null
    if (a.type === 'COMMIT' && c) {
      const side = !c.active.ready && c.active.player === a.playerId ? c.active : c.defender
      const units = Object.values(s.game.units).filter((u) => u.area === c.area && u.empireId === side.empireId && !u.aboard && !side.setAside.includes(u.id))
      if (units.length >= 3) return { s, me: a.playerId, units }
    }
    s = play(s, a, i)
  }
  throw new Error('no commit with three units reached')
}

it('Add all units plans every unit, Clear all holds them back, and Commit sends them', () => {
  const { s, me, units } = bigCommit()
  const sent: GameAction[] = []
  render(<GameView state={s} players={s.players.map((p) => ({ id: p.id, display_name: p.displayName, color: '#e11d48' }))} myPlayerId={me} submitting={false} onAction={(a) => void sent.push(a as GameAction)} platform={platform} />)
  expect(screen.queryByRole('button', { name: /^Clear all/ })).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: /^Add all units/ }))
  expect(screen.queryByTitle('Commit one (to the front line)')).toBeNull()
  expect(screen.queryByRole('button', { name: /^Add all units/ })).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: /^Clear all/ }))
  expect(screen.getAllByTitle('Commit one (to the front line)').length).toBeGreaterThan(0)
  fireEvent.click(screen.getByRole('button', { name: /^Add all units/ }))
  expect(sent).toEqual([])
  fireEvent.click(screen.getByRole('button', { name: new RegExp(`^Commit ${units.length}`) }))
  expect(sent).toHaveLength(1)
  expect(sent[0]).toMatchObject({ type: 'COMMIT', playerId: me })
  expect([...(sent[0] as Extract<GameAction, { type: 'COMMIT' }>).unitIds].sort()).toEqual(units.map((u) => u.id).sort())
  // The front line is left to the rules, which take the best one.
  expect(sent[0]).not.toHaveProperty('front')
})
