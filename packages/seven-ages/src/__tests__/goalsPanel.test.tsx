// The Goals panel (../view/table/GoalsPanel.tsx): what each computer player
// makes of its goals, only in a room that has one.

import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import type { PlatformSlots } from '@game-platform/sdk/ui'
import { afterEach, describe, expect, it } from 'vitest'
import { rankedGoals } from '../ai/goals/index.ts'
import type { GameState } from '../rules.ts'
import { newGame, play, simplestMove } from '../testing.ts'
import { GameView } from '../view/GameView.tsx'

if (!('ResizeObserver' in globalThis)) {
  ;(globalThis as Record<string, unknown>).ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
}

afterEach(() => {
  cleanup()
  localStorage.clear()
})

let live: GameState = newGame({ players: 3 })
for (let i = 0; i < 1500 && live.status === 'active' && live.game.turn < 8; i++) live = play(live, simplestMove(live, i % 3), i)

const show = (computerPlayers: string[]) =>
  render(<GameView state={live} players={live.players.map((p) => ({ id: p.id, display_name: p.displayName, color: '#fff' }))} myPlayerId="p1" submitting={false} onAction={() => {}} platform={{ title: 'T', menu: null, nextGame: null, history: null, reviewBanner: null, notices: null, chat: null, chatUnread: 0, log: null, computerPlayers } as PlatformSlots} />)

describe('the Goals panel', () => {
  it('is not there without a computer player', () => {
    show([])
    expect(screen.queryByRole('tab', { name: 'Goals' })).toBeNull()
  })

  it('lists each computer player’s empires as it ranks them, with verdict and reasons', () => {
    show(['p2', 'p3'])
    fireEvent.click(screen.getByRole('tab', { name: 'Goals' }))
    const panel = screen.getByRole('region', { name: 'Goals' })
    for (const seat of ['p2', 'p3']) {
      fireEvent.click(within(panel).getByRole('button', { name: live.players.find((p) => p.id === seat)!.displayName }))
      const found = rankedGoals(live, seat)
      expect(found.length).toBeGreaterThan(0)
      const rows = [...within(panel).getByRole('list', { name: /^Goals/ }).children]
      expect(rows).toHaveLength(found.length)
      found.forEach((f, i) => {
        expect(rows[i].textContent).toContain(live.game.empires[f.empireId].name)
        expect(rows[i].textContent).toContain(f.answer.label)
        for (const r of f.reasons) expect(rows[i].textContent).toContain(r.text)
      })
    }
  })
})
