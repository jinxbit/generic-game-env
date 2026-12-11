// The battle board stays up after a battle ends, with its result, until the
// player closes it (Lior, 11 Dec 2026: in hotseat the board vanished as soon
// as the last side committed, so the result could not be looked at).

import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import type { PlatformSlots } from '@game-platform/sdk/ui'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { simplestMove } from '../bots.ts'
import type { GameState } from '../rules.ts'
import { play, scenarioGame } from '../testing.ts'
import { GameView } from '../view/GameView.tsx'

const platform: PlatformSlots = { title: 'Test game', menu: null, nextGame: null, history: null, reviewBanner: null, notices: null, chat: null, chatUnread: 0, log: <p>the log</p> }

if (!('ResizeObserver' in globalThis)) {
  ;(globalThis as Record<string, unknown>).ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
}

const battles = (s: GameState) => s.game.chronicle.filter((e) => e.kind === 'battle').length

/** A state in a conflict, and the next state after that battle has ended. */
function aroundBattle(): [GameState, GameState] {
  for (let seed = 1; seed <= 6; seed++) {
    let s = scenarioGame('conflict', { players: 2 })
    let inConflict: GameState | null = null
    for (let i = 0; i < 400 && s.status === 'active'; i++) {
      if (s.game.step.kind === 'conflicts' && s.game.step.conflict) inConflict ??= s
      const next = play(s, simplestMove(s, seed), seed * 1000 + i)
      if (inConflict && battles(next) > battles(inConflict)) return [s, next]
      s = next
    }
  }
  throw new Error('no battle ended')
}

beforeEach(() => localStorage.clear())
afterEach(cleanup)

describe('battle result', () => {
  it('keeps the battle board up with the result until Close', () => {
    const [before, after] = aroundBattle()
    const props = (s: GameState) => ({ state: s, players: s.players.map((p) => ({ id: p.id, display_name: p.displayName, color: '#e11d48' })), myPlayerId: s.players[0].id, submitting: false, onAction: () => {}, platform })
    const r = render(<GameView {...props(before)} />)
    expect(screen.queryByText(/— over/)).toBeNull()
    act(() => r.rerender(<GameView {...props(after)} />))
    expect(screen.getByText(/Battle of .* — over/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Close' }))
    expect(screen.queryByText(/— over/)).toBeNull()
  })

  it('shows nothing for a battle fought before the game was opened', () => {
    const [, after] = aroundBattle()
    render(<GameView state={after} players={after.players.map((p) => ({ id: p.id, display_name: p.displayName, color: '#e11d48' }))} myPlayerId={after.players[0].id} submitting={false} onAction={() => {}} platform={platform} />)
    expect(screen.queryByText(/— over/)).toBeNull()
  })
})
