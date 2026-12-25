// The top bar scrolls to the active player's chip when the turn passes on
// (Lior, 25 Dec 2026; ../view/table/TopBar.tsx).

import { cleanup, render, screen, within } from '@testing-library/react'
import type { PlatformSlots } from '@game-platform/sdk/ui'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { GameState } from '../rules.ts'
import { newGame, play, simplestMove } from '../testing.ts'
import { GameView } from '../view/GameView.tsx'

const platform: PlatformSlots = { title: 'Test game', menu: null, nextGame: null, history: null, reviewBanner: null, notices: null, chat: null, chatUnread: 0, log: null }

if (!('ResizeObserver' in globalThis)) {
  ;(globalThis as Record<string, unknown>).ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
}
Element.prototype.scrollIntoView ??= () => {}

const hadScrollTo = Element.prototype.scrollTo
const scrollTo = vi.fn()
beforeEach(() => {
  localStorage.clear()
  scrollTo.mockClear()
  Element.prototype.scrollTo = scrollTo as typeof Element.prototype.scrollTo
})
afterEach(() => {
  cleanup()
  Element.prototype.scrollTo = hadScrollTo
})

const view = (s: GameState, me: string) => <GameView state={s} players={s.players.map((p) => ({ id: p.id, display_name: `Seat ${p.id}`, color: '#e11d48' }))} myPlayerId={me} submitting={false} onAction={() => {}} platform={platform} />
const marked = () => within(screen.getByRole('list', { name: 'Glory' })).getAllByRole('listitem').filter((x) => x.hasAttribute('data-active-player')).map((x) => x.textContent)
const barScrolls = () => scrollTo.mock.calls.filter(([x]) => typeof x === 'object' && 'left' in x && !('top' in x)).map(([x]) => x.behavior)

it('marks one active player, and scrolls only when another becomes active', () => {
  let s = newGame({ players: 3, playMode: 'hotseat' })
  for (let i = 0; !(s.game.step.kind === 'markers' && !s.game.window && s.pendingPlayerIds.length === 3); i++) {
    if (i > 1000) throw new Error('no marker placement by three players')
    s = play(s, simplestMove(s, 1), i)
  }
  const [a, b, c] = s.pendingPlayerIds
  const { rerender } = render(view(s, b))
  // Several may act: yourself.
  expect(marked()).toEqual([expect.stringContaining(`Seat ${b}`)])
  expect(barScrolls()).toEqual(['instant'])
  rerender(view({ ...s, pendingPlayerIds: [b, a] }, b))
  expect(barScrolls()).toEqual(['instant'])
  // Only another one left: them.
  rerender(view({ ...s, pendingPlayerIds: [c] }, b))
  expect(marked()).toEqual([expect.stringContaining(`Seat ${c}`)])
  expect(barScrolls()).toEqual(['instant', 'smooth'])
})
