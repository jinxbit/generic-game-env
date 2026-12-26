// Holding something in an open popup opens its popup over it (Lior, 26 Dec
// 2026: "When a pop up is open, allow long holding a section of it for a nested
// pop up"; ../view/longPress.tsx, ../view/table/PeekTips.tsx).

import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import type { PlatformSlots } from '@game-platform/sdk/ui'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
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
Element.prototype.scrollIntoView ??= () => {}

let s: GameState
beforeAll(() => {
  s = scenarioGame('standard', { players: 2 })
  for (let i = 0; i < 2000 && new Set(Object.values(s.game.empires).map((e) => e.owner)).size < 2; i++) s = play(s, simplestMove(s, 1), 1000 + i)
}, 120_000)

let wide = 0
beforeEach(() => {
  localStorage.clear()
  wide = window.innerWidth
  window.innerWidth = 390
  vi.useFakeTimers()
  render(<GameView state={s} players={s.players.map((p) => ({ id: p.id, display_name: p.displayName, color: '#e11d48' }))} myPlayerId={s.players[0].id} submitting={false} onAction={() => {}} platform={platform} />)
  if (!screen.queryByRole('tab', { name: 'Orders' })) fireEvent.click(screen.getByRole('button', { name: /Open the orders/ }))
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  window.innerWidth = wide
})

const at = { touches: [{ clientX: 100, clientY: 300 }] }
const press = (el: Element, ms: number) => {
  fireEvent.pointerDown(el, { pointerType: 'touch' })
  fireEvent.touchStart(el, at)
  act(() => void vi.advanceTimersByTime(ms))
  act(() => void vi.advanceTimersByTime(ms > 450 ? 100 : 0))
  // The browser sends a click unless the end of the touch is refused.
  if (fireEvent.touchEnd(el, { touches: [] })) fireEvent.click(el, { detail: 1 })
  act(() => void vi.advanceTimersByTime(100))
}
const hold = (el: Element) => press(el, 460)
const tap = (el: Element) => press(el, 50)
const popups = () => [...document.querySelectorAll('[data-press-level]')]
const preview = () => screen.queryByRole('dialog', { name: 'Empires preview' })

describe('popups held open on a phone', () => {
  const openEmpire = () => {
    hold(screen.getByRole('tab', { name: /^Empires/ }))
    const e = Object.values(s.game.empires)[0]
    hold(within(preview()!).getAllByText(e.name)[0])
    return e
  }

  it('opens the popup of what is held in a full-screen preview, and a tap closes it before the preview', () => {
    const e = openEmpire()
    expect(popups()).toHaveLength(1)
    expect(screen.getByRole('tooltip', { name: `${e.name} empire` })).toBeInTheDocument()
    tap(preview()!)
    expect(popups()).toHaveLength(0)
    expect(preview()).toBeTruthy()
    tap(preview()!)
    expect(preview()).toBeNull()
  })

  it('opens popup over popup, the same kind too, and a tap closes only the top one', () => {
    const e = openEmpire()
    const card = () => screen.getAllByRole('tooltip', { name: `${e.name} empire` })
    hold(within(card()[0]).getByText('Hold its homeland'))
    expect(popups()).toHaveLength(2)
    const standings = screen.getByRole('tooltip', { name: 'Hold its homeland standings' })
    expect(card()).toHaveLength(1)
    // The one under it: a tap there closes what is over it and stays.
    tap(card()[0])
    expect(standings).not.toBeInTheDocument()
    expect(popups()).toHaveLength(1)
    // The owner's list at its foot names the empire again: its card over itself.
    hold(within(card()[0]).getByText(new RegExp(`^${e.name} · Age`)))
    expect(card()).toHaveLength(2)
    tap(popups()[1])
    expect(card()).toHaveLength(1)
    tap(popups()[0])
    expect(popups()).toHaveLength(0)
    expect(preview()).toBeTruthy()
  })

  it('keeps the popup when what is held in it has none, or when it is dragged', () => {
    openEmpire()
    hold(within(popups()[0] as HTMLElement).getByText('Trade value'))
    expect(popups()).toHaveLength(1)
    fireEvent.touchStart(popups()[0], at)
    fireEvent.touchMove(popups()[0], { touches: [{ clientX: 100, clientY: 200 }] })
    fireEvent.touchEnd(popups()[0], { touches: [] })
    expect(popups()).toHaveLength(1)
  })

  it('closes them all on a touch on the table', () => {
    fireEvent.click(screen.getByRole('tab', { name: /^Empires/ }))
    // A player's name in the top bar: their empires are listed in its popup.
    for (const name of screen.getAllByText(new RegExp(s.players[0].displayName))) if (!popups()[0]?.querySelector('li')) hold(name)
    hold(popups()[0].querySelector('li')!)
    expect(popups()).toHaveLength(2)
    tap(screen.getByRole('tab', { name: /^Orders/ }))
    expect(popups()).toHaveLength(0)
    expect(screen.getByRole('tab', { name: /^Orders/ })).toHaveAttribute('aria-selected', 'true')
  })
})
