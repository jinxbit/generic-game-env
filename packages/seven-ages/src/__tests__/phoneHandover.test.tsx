// The phone's panel opens on the Orders when the turn passes to the next
// player (Lior, 24 Dec 2026; ../view/table/MapTable.tsx useHandover),
// and when the next of the same player's empires comes up to act (Lior, 31 Dec 2026).

import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import type { PlatformSlots } from '@game-platform/sdk/ui'
import { afterEach, beforeEach, expect, it } from 'vitest'
import type { GameState } from '../rules.ts'
import { newGame, play, simplestMove } from '../testing.ts'
import { GameView } from '../view/GameView.tsx'

const platform: PlatformSlots = { title: 'Test game', menu: null, nextGame: null, history: null, reviewBanner: null, notices: null, chat: null, chatUnread: 0, log: <p>the log</p> }

if (!('ResizeObserver' in globalThis)) {
  ;(globalThis as Record<string, unknown>).ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
}
Element.prototype.scrollIntoView ??= () => {}

/** Two players still to place their markers, as a game of its own (the table remembers who acted last by game). */
function placing(gameId: string): { s: GameState; a: string; b: string } {
  let s = newGame({ players: 2, playMode: 'hotseat' })
  for (let i = 0; i < 1000; i++) {
    if (s.game.step.kind === 'markers' && !s.game.window && s.pendingPlayerIds.length === 2) return { s: { ...s, gameId }, a: s.pendingPlayerIds[0], b: s.pendingPlayerIds[1] }
    s = play(s, simplestMove(s, 1), i)
  }
  throw new Error('no marker placement by two players')
}

const view = (s: GameState, me: string | null) => <GameView state={s} players={s.players.map((p) => ({ id: p.id, display_name: p.displayName, color: '#e11d48' }))} myPlayerId={me} submitting={false} onAction={() => {}} platform={platform} />
const shown = () => screen.queryAllByRole('tab', { selected: true }).map((x) => x.textContent)

let wide = 0
beforeEach(() => {
  localStorage.clear()
  wide = window.innerWidth
  window.innerWidth = 390
})
afterEach(() => {
  cleanup()
  window.innerWidth = wide
})

it('stays shut on opening the game, and opens on the Orders when the device passes on', () => {
  const { s, a, b } = placing('handover-1')
  const { rerender } = render(view(s, a))
  expect(screen.queryByRole('tab', { name: 'Orders' })).toBeNull()
  rerender(view(s, b))
  expect(shown()).toContain('Orders')
})

it('turns from another tab to the Orders, but not for the same player', () => {
  const { s, a, b } = placing('handover-2')
  const { rerender } = render(view(s, a))
  fireEvent.click(screen.getByRole('button', { name: /Open the orders/ }))
  fireEvent.click(screen.getByRole('tab', { name: /^Hand/ }))
  rerender(view({ ...s }, a))
  expect(shown()).not.toContain('Orders')
  rerender(view(s, b))
  expect(shown()).toContain('Orders')
})

it('opens after the "pass the device" screen, which takes the table away in between', () => {
  const { s, a, b } = placing('handover-3')
  render(view(s, a))
  cleanup()
  render(view(s, b))
  expect(shown()).toContain('Orders')
})

it('opens online when your turn comes, not when it ends or after a look at the history', () => {
  const { s, a, b } = placing('handover-4')
  const waiting = { ...s, pendingPlayerIds: [b] }
  const { rerender } = render(view(s, a))
  rerender(view(s, null))
  rerender(view(s, a))
  rerender(view(waiting, a))
  expect(screen.queryByRole('tab', { name: 'Orders' })).toBeNull()
  rerender(view(s, a))
  expect(shown()).toContain('Orders')
})

it('turns to the Orders for each empire of the same player that comes up, and stays put within its action', () => {
  let s = { ...newGame({ players: 2, playMode: 'hotseat' }), gameId: 'handover-5' }
  const actionOf = ({ game: { step, turn }, pendingPlayerIds }: GameState) => {
    if (!('player' in step) || pendingPlayerIds[0] !== step.player) return null
    return step.kind === 'flip' ? `${turn}:flip ${step.action}` : 'marker' in step && step.marker ? `${turn}:${step.marker}` : null
  }
  let turns = 0
  let stays = 0
  for (let i = 0; i < 1500 && (!turns || !stays); i++) {
    const next = play(s, simplestMove(s, 1), i)
    const [was, now] = [actionOf(s), actionOf(next)]
    const me = s.pendingPlayerIds[0]
    if (was && now && me === next.pendingPlayerIds[0] && !(was === now ? stays : turns)) {
      const gameId = `handover-5-${i}`
      const { rerender } = render(view({ ...s, gameId }, me))
      fireEvent.click(screen.getByRole('button', { name: /Open the orders/ }))
      fireEvent.click(screen.getByRole('tab', { name: /^Empires/ }))
      rerender(view({ ...next, gameId }, me))
      if (was === now) {
        stays++
        expect(shown()).not.toContain('Orders')
      } else {
        turns++
        expect(shown()).toContain('Orders')
      }
      cleanup()
    }
    s = next
  }
  expect([turns, stays]).toEqual([1, 1])
})
