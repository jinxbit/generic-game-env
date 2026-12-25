// The Area panel (../view/table/AreaPanel.tsx): the details of the area
// selected last, kept when the selection is cleared, on a desktop and a phone.

import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import type { PlatformSlots } from '@game-platform/sdk/ui'
import { afterEach, describe, expect, it } from 'vitest'
import { newGame, play, simplestMove } from '../testing.ts'
import { GameView } from '../view/GameView.tsx'

const platform: PlatformSlots = { title: 'Test game', menu: null, nextGame: null, history: null, reviewBanner: null, notices: null, chat: null, chatUnread: 0, log: <p>the log</p> }

// jsdom has no ResizeObserver; the resizable docks need one.
if (!('ResizeObserver' in globalThis)) {
  ;(globalThis as Record<string, unknown>).ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
}

// Nor scrollIntoView, which keeps the phone's tab on show in its row.
Element.prototype.scrollIntoView ??= () => {}

const wide = window.innerWidth
afterEach(() => {
  cleanup()
  localStorage.clear()
  window.innerWidth = wide
})

function open() {
  let s = newGame({ players: 2 })
  for (let i = 0; i < 300 && s.game.step.kind !== 'markers'; i++) s = play(s, simplestMove(s, 1), i)
  const { container } = render(<GameView state={s} players={s.players.map((p) => ({ id: p.id, display_name: p.displayName, color: '#e11d48' }))} myPlayerId={s.pendingPlayerIds[0]} submitting={false} onAction={() => {}} platform={platform} />)
  const [a, b] = s.game.map.areas.filter((x) => x.kind === 'land')
  return { a, b, tap: (id: string) => fireEvent.click(container.querySelector(`[data-area="${id}"]`)!) }
}

describe('Area panel', () => {
  it('shows the area selected last, and keeps it when a second click clears the selection', () => {
    const { a, b, tap } = open()
    fireEvent.click(screen.getByRole('tab', { name: 'Area' }))
    const panel = () => screen.getByRole('region', { name: 'Area details' })
    expect(screen.getByText(/Select an area on the map/)).toBeTruthy()
    tap(a.id)
    expect(panel()).toHaveTextContent(a.name)
    tap(a.id)
    expect(panel()).toHaveTextContent(a.name)
    tap(b.id)
    expect(within(panel()).getByText(b.name)).toBeTruthy()
    expect(within(panel()).queryByText(a.name)).toBeNull()
  })

  it('has a tab on a phone, which follows taps on the map and stays on show', () => {
    window.innerWidth = 390
    const { a, b, tap } = open()
    fireEvent.click(screen.getByRole('button', { name: /Open the orders/ }))
    // The Orders stay up while an area is tapped; its details are in the Area tab.
    tap(a.id)
    expect(screen.getByRole('tab', { name: 'Orders' })).toHaveAttribute('aria-selected', 'true')
    fireEvent.click(screen.getByRole('tab', { name: 'Area' }))
    const panel = () => screen.getByRole('region', { name: 'Area details' })
    expect(panel()).toBeVisible()
    expect(panel()).toHaveTextContent(a.name)
    tap(b.id)
    expect(screen.getByRole('tab', { name: 'Area' })).toHaveAttribute('aria-selected', 'true')
    expect(panel()).toHaveTextContent(b.name)
  })
})
