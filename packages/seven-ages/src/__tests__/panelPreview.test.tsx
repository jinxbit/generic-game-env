// Holding or hovering a panel's header shows the panel over the whole screen
// (Lior, 26 Dec 2026; ../view/table/PanelPreview.tsx).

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
  vi.useFakeTimers()
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  window.innerWidth = wide
})

const show = (width: number, me = s.players[0].id) => {
  window.innerWidth = width
  render(<GameView state={s} players={s.players.map((p) => ({ id: p.id, display_name: p.displayName, color: '#e11d48' }))} myPlayerId={me} submitting={false} onAction={() => {}} platform={platform} />)
}
const wait = (ms: number) => act(() => void vi.advanceTimersByTime(ms))
const tap = (el: Element) => (fireEvent.pointerDown(el), fireEvent.click(el))
const preview = (name: string) => screen.queryByRole('dialog', { name: `${name} preview` })

describe('panel preview on a phone', () => {
  const hold = (name: RegExp, tab = screen.getByRole('tab', { name })) => {
    fireEvent.touchStart(tab, { touches: [{ clientX: 30, clientY: 600 }] })
    wait(500)
    return tab
  }
  const openPanel = () => {
    if (!screen.queryByRole('tab', { name: 'Orders' })) fireEvent.click(screen.getByRole('button', { name: /Open the orders/ }))
  }

  it('shows the held tab\'s panel, stays once the finger lifts, and closes on a tap', () => {
    show(390)
    openPanel()
    const tab = hold(/^Hand/)
    const hand = s.game.players[s.players[0].id].hand
    expect(within(preview('Hand')!).getAllByRole('button', { hidden: true }).length).toBe(hand.length)
    fireEvent.touchEnd(tab)
    fireEvent.click(tab) // The click a browser may still send for the lifted finger.
    expect(preview('Hand')).toBeTruthy()
    expect(tab.getAttribute('aria-selected')).toBe('false')
    // A drag in it scrolls: the touch alone doesn't close it.
    fireEvent.touchStart(preview('Hand')!, { touches: [{ clientX: 100, clientY: 300 }] })
    expect(preview('Hand')).toBeTruthy()
    // Nor does the click sent for the finger that opened it, wherever it lands.
    fireEvent.click(preview('Hand')!)
    expect(preview('Hand')).toBeTruthy()
    tap(preview('Hand')!)
    expect(preview('Hand')).toBeNull()
  })

  it('keeps the Reference open while its buttons, folds and search are used', () => {
    show(390)
    openPanel()
    const tab = hold(/^Reference/)
    fireEvent.touchEnd(tab)
    const inside = () => within(preview('Reference')!)
    // The click for the finger that opened it presses nothing.
    const religions = inside().getByRole('button', { name: 'Religions' })
    fireEvent.click(religions, { detail: 1 })
    expect(religions).toHaveAttribute('aria-pressed', 'false')
    fireEvent.pointerDown(religions)
    fireEvent.click(religions, { detail: 1 })
    expect(religions).toHaveAttribute('aria-pressed', 'true')
    expect(inside().getByRole('list', { name: 'Religions list' })).toBeTruthy()
    tap(inside().getByText('Rules they share'))
    const search = inside().getByRole('searchbox')
    tap(search)
    fireEvent.change(search, { target: { value: 'autocracy' } })
    expect(inside().getByRole('listitem', { name: 'Autocracy' })).toBeTruthy()
    tap(inside().getByRole('listitem', { name: 'Autocracy' }))
    expect(preview('Reference')).toBeNull()
  })

  it('opens every player\'s empires', () => {
    show(390)
    openPanel()
    hold(/^Empires/)
    const text = preview('Empires')!.textContent
    for (const e of Object.values(s.game.empires)) expect(text).toContain(e.name)
  })

  it('unfolds an empire\'s details in it, and closes on a tap beside them', () => {
    show(390)
    openPanel()
    const tab = hold(/^Empires/)
    fireEvent.touchEnd(tab)
    const e = Object.values(s.game.empires)[0]
    const row = within(preview('Empires')!).getByRole('button', { name: `Details of ${e.name}` })
    const card = () => preview('Empires')!.querySelector(`[data-empire-card-details="${e.cardId}"]`)
    // The click for the finger that opened it presses nothing.
    fireEvent.click(row, { detail: 1 })
    expect(card()).toBeNull()
    tap(row)
    expect(row).toHaveAttribute('aria-expanded', 'true')
    // All of it at once, with nothing left to unfold.
    expect(card()).toHaveAttribute('open')
    expect(within(preview('Empires')!).getByRole('group', { name: `Income and spending of ${e.name}` })).toBeTruthy()
    tap(row)
    expect(card()).toBeNull()
    expect(preview('Empires')).toBeTruthy()
    // Its name would move the map behind the preview: it closes it, like the rest.
    tap(within(preview('Empires')!).getAllByText(e.name)[0])
    expect(preview('Empires')).toBeNull()
  })

  it('puts the player whose turn it is first, whoever is looking', () => {
    let g = s
    for (let i = 0; i < 500 && (g.pendingPlayerIds.length !== 1 || g.pendingPlayerIds[0] === g.turnOrder[0]); i++) g = play(g, simplestMove(g, 1), 9000 + i)
    const active = g.pendingPlayerIds[0]
    expect(g.pendingPlayerIds.length).toBe(1)
    expect(active).not.toBe(g.turnOrder[0])
    const other = g.players.find((p) => p.id !== active)!
    const was = s
    s = g
    try {
      show(390, other.id)
      openPanel()
      hold(/^Empires/, screen.getAllByRole('tab', { name: /^Empires/ }).at(-1))
      const text = preview('Empires')!.textContent!
      const at = (id: string) => text.indexOf(g.players.find((p) => p.id === id)!.displayName)
      expect(at(active)).toBeGreaterThanOrEqual(0)
      expect(at(active)).toBeLessThan(at(other.id))
    } finally {
      s = was
    }
  })

  it('shows an area held on the map, and leaves what is selected and the tab on show alone', () => {
    show(390)
    openPanel()
    const [a, b] = s.game.map.areas.filter((x) => x.kind === 'land')
    const on = (id: string) => document.querySelector(`[data-area="${id}"]`)!
    fireEvent.click(on(b.id))
    // A tap's made-up mouse events are no hold.
    fireEvent.mouseOver(on(a.id))
    expect(preview('Area')).toBeNull()
    fireEvent.touchStart(on(a.id), { touches: [{ clientX: 100, clientY: 200 }] })
    wait(500)
    expect(preview('Area')).toHaveTextContent(a.name)
    fireEvent.touchEnd(on(a.id))
    fireEvent.click(on(a.id))
    expect(preview('Area')).toHaveTextContent(a.name)
    tap(preview('Area')!)
    expect(preview('Area')).toBeNull()
    expect(screen.getByRole('tab', { name: 'Orders' })).toHaveAttribute('aria-selected', 'true')
    fireEvent.click(screen.getByRole('tab', { name: 'Area' }))
    expect(screen.getByRole('region', { name: 'Area details' })).toHaveTextContent(b.name)
  })

  it('does not take a finger moving over the map for a hold', () => {
    show(390)
    const el = document.querySelector('[data-area]')!
    fireEvent.touchStart(el, { touches: [{ clientX: 100, clientY: 200 }] })
    fireEvent.touchMove(el, { touches: [{ clientX: 100, clientY: 240 }] })
    wait(500)
    expect(preview('Area')).toBeNull()
  })

  it('has none for the Orders, where a move is being made', () => {
    show(390)
    openPanel()
    hold(/^Orders/)
    expect(screen.queryByRole('dialog', { name: /preview$/ })).toBeNull()
  })
})

describe('panel preview on a desktop', () => {
  it('opens once the mouse has rested on a tab, and stays until clicked', () => {
    show(1400)
    const tab = screen.getByRole('tab', { name: 'Progress' })
    fireEvent.mouseEnter(tab)
    wait(300)
    expect(preview('Progress')).toBeNull()
    wait(400)
    expect(within(preview('Progress')!).getByLabelText('Progress track')).toBeTruthy()
    fireEvent.mouseLeave(tab)
    wait(1000)
    expect(preview('Progress')).toBeTruthy()
    tap(preview('Progress')!)
    expect(preview('Progress')).toBeNull()
  })

  it('unfolds an empire\'s details in the Empires', () => {
    show(1400)
    fireEvent.mouseEnter(screen.getAllByText('Empires')[0])
    wait(700)
    const e = Object.values(s.game.empires)[0]
    tap(within(preview('Empires')!).getByRole('button', { name: `Details of ${e.name}` }))
    expect(preview('Empires')!.querySelector(`[data-empire-card-details="${e.cardId}"]`)).toHaveAttribute('open')
  })

  it('stays shut when the mouse only passes over the tab', () => {
    show(1400)
    const tab = screen.getByRole('tab', { name: 'Progress' })
    fireEvent.mouseEnter(tab)
    wait(300)
    fireEvent.mouseLeave(tab)
    wait(1000)
    expect(preview('Progress')).toBeNull()
  })

  it('a click turns to the tab instead', () => {
    show(1400)
    const tab = screen.getByRole('tab', { name: 'Progress' })
    fireEvent.mouseEnter(tab)
    fireEvent.mouseDown(tab)
    fireEvent.click(tab)
    wait(1000)
    expect(preview('Progress')).toBeNull()
    expect(tab.getAttribute('aria-selected')).toBe('true')
  })
})
