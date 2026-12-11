// Choosing colours (00.011): the Orders panel offers every colour in play
// that is still free. It once listed its own colours (with yellow and white,
// which no counter set has, and without orange), so a 5-colour Classic game
// offered only four and the fifth player had nothing to pick.

import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import type { PlatformSlots } from '@game-platform/sdk/ui'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { newGame, play, simplestMove } from '../testing.ts'
import { availableColours } from '../engine/setup.ts'
import { contextFor, type GameState } from '../rules.ts'
import type { GameAction } from '../types.ts'
import { GameView } from '../view/GameView.tsx'

const platform: PlatformSlots = { title: 'Test game', menu: null, nextGame: null, history: null, reviewBanner: null, notices: null, chat: null, chatUnread: 0, log: <p>the log</p> }

if (!('ResizeObserver' in globalThis)) {
  ;(globalThis as Record<string, unknown>).ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
}

function toColourStep(players: number, colours: number): GameState {
  let s = newGame({ players, options: { colours } })
  for (let i = 0; i < 500 && s.game.step.kind !== 'colour'; i++) s = play(s, simplestMove(s, 1), i)
  expect(s.game.step.kind).toBe('colour')
  return s
}

/** The colour chips the player choosing now is offered. */
function offered(s: GameState): string[] {
  const step = s.game.step
  if (step.kind !== 'colour') throw new Error('not choosing colours')
  const sent: GameAction[] = []
  const r = render(<GameView state={s} players={s.players.map((p) => ({ id: p.id, display_name: p.displayName, color: '#e11d48' }))} myPlayerId={step.player} submitting={false} onAction={(a) => void sent.push(a)} platform={platform} />)
  const box = screen.getByText('Choose your colour').parentElement!.parentElement!
  const out = within(box).getAllByRole('button').map((b) => b.textContent!.trim())
  r.unmount()
  return out
}

beforeEach(() => localStorage.clear())
afterEach(cleanup)

describe('colour choice', () => {
  it('offers all five Classic colours to five players, down to one for the last', () => {
    let s = toColourStep(5, 5)
    for (let n = 5; n >= 1; n--) {
      const step = s.game.step
      if (step.kind !== 'colour') throw new Error('colour step ended early')
      const chips = offered(s)
      expect(chips).toEqual(availableColours(contextFor(s, null)))
      expect(chips).toHaveLength(n)
      s = play(s, { type: 'CHOOSE_COLOUR', playerId: step.player, colour: chips[0] })
    }
    expect(s.game.step.kind).not.toBe('colour')
    expect(new Set(Object.values(s.game.players).map((p) => p.colour)).size).toBe(5)
  })

  it('offers all seven Deluxe colours', () => {
    expect(offered(toColourStep(3, 7))).toEqual(['red', 'orange', 'brown', 'blue', 'green', 'grey', 'purple'])
  })

  it('sends the colour clicked', () => {
    const s = toColourStep(5, 5)
    const sent: GameAction[] = []
    const step = s.game.step
    if (step.kind !== 'colour') throw new Error('not choosing colours')
    render(<GameView state={s} players={s.players.map((p) => ({ id: p.id, display_name: p.displayName, color: '#e11d48' }))} myPlayerId={step.player} submitting={false} onAction={(a) => void sent.push(a)} platform={platform} />)
    fireEvent.click(within(screen.getByText('Choose your colour').parentElement!.parentElement!).getByRole('button', { name: /orange/ }))
    expect(sent).toContainEqual(expect.objectContaining({ type: 'CHOOSE_COLOUR', colour: 'orange' }))
  })
})
