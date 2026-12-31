// The phone while actions are chosen (Lior, 20 Dec 2026): no Plan tab, the
// Empires right left of the Orders and the Progress next to them, every empire's marker row in the Orders
// (the highlighted empire's card above its row, Lior 21 Dec 2026), and the Harvest laid over the map instead of in a tab (../view/table/MapTable.tsx MobileTable, HarvestOnMap).

import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import type { PlatformSlots } from '@game-platform/sdk/ui'
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { simplestMove } from '../bots.ts'
import { productionOutlook } from '../engine/production.ts'
import { contextFor, type GameState } from '../rules.ts'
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

/** Markers being placed after a Harvest, the first player still placing — holding at least `empires` empires. */
const found = new Map<number, GameState>()
function afterHarvest(empires = 1): GameState {
  const known = found.get(empires)
  if (known) return known
  let s = scenarioGame('standard', { players: 2 })
  for (let i = 0; i < 4000 && s.status === 'active'; i++) {
    const g = s.game
    const me = s.players[0].id
    if (g.step.kind === 'markers' && g.step.waiting.includes(me) && g.chronicle.some((e) => e.kind === 'harvest') && Object.values(g.empires).filter((e) => e.owner === me).length >= empires) {
      found.set(empires, s)
      return s
    }
    s = play(s, simplestMove(s, 1), 1000 + i)
  }
  throw new Error(`no Harvest reached with ${empires} empires`)
}

const view = (s: GameState) => <GameView state={s} players={s.players.map((p) => ({ id: p.id, display_name: p.displayName, color: '#e11d48' }))} myPlayerId={s.players[0].id} submitting={false} onAction={() => {}} platform={platform} />

let wide = 0
beforeAll(() => void (afterHarvest(), afterHarvest(2)), 120_000)
beforeEach(() => {
  localStorage.clear()
  wide = window.innerWidth
  window.innerWidth = 390
})
afterEach(() => {
  cleanup()
  window.innerWidth = wide
})

describe('phone action selection', () => {
  it('places an action already on another empire with the Wild card, and W moves it to the other one', () => {
    render(view(afterHarvest(2)))
    fireEvent.click(screen.getByRole('button', { name: /Open the orders/ }))
    const [a, b] = screen.getAllByRole('region', { name: /^Marker for / })
    fireEvent.click(within(a).getByLabelText(/^Destiny \(/))
    fireEvent.click(within(b).getByLabelText('Wild as Destiny'))
    expect(within(b).getByText('Wild as Destiny')).toBeTruthy()
    fireEvent.click(within(b).getByLabelText(/^Wild \(/))
    expect(within(a).getByText('Wild as Destiny')).toBeTruthy()
    expect(within(b).queryByText('Wild as Destiny')).toBeNull()
    expect(within(b).getByLabelText(/^Destiny \(/).getAttribute('aria-pressed')).toBe('true')
  })

  it('has no Plan tab, and the Empires sit right left of the Orders', () => {
    render(view(afterHarvest()))
    fireEvent.click(screen.getByRole('button', { name: /Open the orders/ }))
    const tabs = within(screen.getByRole('tab', { name: 'Orders' }).parentElement!).getAllByRole('tab').map((x) => x.textContent?.replace(/\d+$/, ''))
    expect(tabs).not.toContain('Plan')
    expect(tabs).not.toContain('Harvest')
    expect(tabs.slice(0, tabs.indexOf('Orders')).slice(-2)).toEqual(['Progress', 'Empires'])
    // The markers' Lock in button is in the Orders themselves.
    expect(screen.getByRole('button', { name: 'Lock in markers' })).toBeTruthy()
  })

  it('keeps the Empires right left of the Orders once actions are played', () => {
    let s = afterHarvest()
    for (let i = 0; i < 400 && (s.game.step.kind === 'markers' || s.game.step.kind === 'draft'); i++) s = play(s, simplestMove(s, 1), 9000 + i)
    expect(['markers', 'draft']).not.toContain(s.game.step.kind)
    render(view(s))
    // A step of one's own can open the panel by itself.
    if (!screen.queryByRole('tab', { name: 'Orders' })) fireEvent.click(screen.getByRole('button', { name: /Open the orders/ }))
    const tabs = within(screen.getByRole('tab', { name: 'Orders' }).parentElement!).getAllByRole('tab').map((x) => x.textContent?.replace(/\d+$/, ''))
    expect(tabs).toContain('Plan')
    expect(tabs.slice(0, tabs.indexOf('Orders')).slice(-2)).toEqual(['Progress', 'Empires'])
  })

  it('lists every empire in the Orders, each with its marker row, the card only above the highlighted one', () => {
    const s = afterHarvest(2)
    const mine = Object.values(s.game.empires).filter((e) => e.owner === s.players[0].id)
    render(view(s))
    fireEvent.click(screen.getByRole('button', { name: /Open the orders/ }))
    for (const e of mine) {
      const section = screen.getByRole('region', { name: `Marker for ${e.name}` })
      expect(within(section).getAllByRole('button', { name: /^(Production|Civilise|Trade) \(/ }).length).toBeGreaterThan(0)
      expect(within(section).queryByLabelText(/^Last Harvest:/)).toBeNull()
    }
    // Only the highlighted (top) empire shows its card; picking another moves the card there.
    const cards = () => mine.filter((e) => within(screen.getByRole('region', { name: `Marker for ${e.name}` })).queryByRole('button', { name: /More|Less/ }))
    expect(cards().map((e) => e.id)).toEqual([mine[0].id])
    fireEvent.click(within(screen.getByRole('region', { name: `Marker for ${mine[1].name}` })).getByText(mine[1].name))
    expect(cards().map((e) => e.id)).toEqual([mine[1].id])
  })

  it('has no list of the players in the Orders; the top bar shows who is still placing', () => {
    const s = afterHarvest()
    render(view(s))
    fireEvent.click(screen.getByRole('button', { name: /Open the orders/ }))
    const other = s.players[1].displayName
    const bar = screen.getByRole('list', { name: 'Glory' })
    expect(within(bar).getByText(other)).toBeTruthy()
    const orders = screen.getByRole('heading', { name: 'Place your markers' }).parentElement!
    expect(within(orders).queryByRole('list')).toBeNull()
    expect(within(orders).queryByText(other)).toBeNull()
  })

  it('keeps the rest of the highlighted empire\'s card folded until "More" is tapped', () => {
    const s = afterHarvest(2)
    const mine = Object.values(s.game.empires).filter((e) => e.owner === s.players[0].id)
    render(view(s))
    fireEvent.click(screen.getByRole('button', { name: /Open the orders/ }))
    const section = (name: string) => within(screen.getByRole('region', { name: `Marker for ${name}` }))
    expect(section(mine[0].name).queryByRole('button', { name: /Income and spending/ })).toBeNull()
    fireEvent.click(section(mine[0].name).getByRole('button', { name: /More/ }))
    expect(section(mine[0].name).getByRole('button', { name: /Income and spending/ })).toBeTruthy()
    // The next empire's card starts folded too.
    fireEvent.click(section(mine[1].name).getByText(mine[1].name))
    expect(section(mine[1].name).getByRole('button', { name: /More/ }).getAttribute('aria-expanded')).toBe('false')
  })

  it('makes Start tiny on empires in play, and full size on the marker in front of you', () => {
    const s = afterHarvest()
    render(view(s))
    fireEvent.click(screen.getByRole('button', { name: /Open the orders/ }))
    const mine = Object.values(s.game.empires).find((e) => e.owner === s.players[0].id)!
    const onEmpire = within(screen.getByRole('region', { name: `Marker for ${mine.name}` })).getByRole('button', { name: /^Start \(/ })
    expect(onEmpire.className).toContain('h-5 w-5')
    const inFront = screen.getAllByRole('button', { name: /^Start \(/ }).at(-1)!
    expect(inFront).not.toBe(onEmpire)
    expect(inFront.className).toContain('h-8')
  })

  it('shows the income beside the treasury after production on the Production button', () => {
    const s = afterHarvest(2)
    render(view(s))
    fireEvent.click(screen.getByRole('button', { name: /Open the orders/ }))
    for (const e of Object.values(s.game.empires).filter((x) => x.owner === s.players[0].id)) {
      const o = productionOutlook(contextFor(s, null), e)
      const p = within(screen.getByRole('region', { name: `Marker for ${e.name}` })).getByRole('button', { name: /^Production \(/ })
      expect(p.textContent).toBe(`P${o.remaining < 0 ? `short $${-o.remaining}` : `$${o.remaining}`}(+${o.income.total})`)
    }
  })

  it('lays the Harvest over the map, folding away to a button', () => {
    render(view(afterHarvest()))
    const card = screen.getByRole('region', { name: 'Harvest on the map' })
    expect(within(card).getByLabelText(/^Harvest of turn/)).toBeTruthy()
    fireEvent.click(within(card).getByRole('button', { name: 'Fold the Harvest away' }))
    expect(screen.queryByRole('region', { name: 'Harvest on the map' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Show the Harvest' }))
    expect(screen.getByRole('region', { name: 'Harvest on the map' })).toBeTruthy()
  })

  it('folds the Harvest away on a press anywhere in the Orders, which still does what it does', () => {
    render(view(afterHarvest()))
    const shown = () => screen.queryByRole('region', { name: 'Harvest on the map' }) !== null
    fireEvent.click(screen.getByRole('button', { name: /Open the orders/ }))
    // Another tab leaves it up.
    fireEvent.click(screen.getByRole('tab', { name: 'Hand' }))
    fireEvent.click(screen.getByRole('tab', { name: 'Orders' }))
    expect(shown()).toBe(true)
    // A plain text in the Orders, no button.
    fireEvent.click(screen.getByText('Place your markers'))
    expect(shown()).toBe(false)
    fireEvent.click(screen.getByRole('button', { name: 'Show the Harvest' }))
    expect(shown()).toBe(true)
    const destiny = within(screen.getAllByRole('region', { name: /^Marker for / })[0]).getByLabelText(/^Destiny \(/)
    fireEvent.click(destiny)
    expect(shown()).toBe(false)
    expect(destiny.getAttribute('aria-pressed')).toBe('true')
  })

  it('runs the tabs down the side of the panel, under the buttons that raise and close it', () => {
    render(view(afterHarvest()))
    fireEvent.click(screen.getByRole('button', { name: /Open the orders/ }))
    const panel = screen.getByRole('region', { name: 'Panel' })
    const list = within(panel).getByRole('tablist')
    expect(list.getAttribute('aria-orientation')).toBe('vertical')
    fireEvent.click(within(list).getByRole('tab', { name: 'Log' }))
    expect(within(list).getByRole('tab', { selected: true }).textContent).toBe('Log')
    fireEvent.click(within(panel).getByRole('button', { name: 'Raise the panel' }))
    fireEvent.click(within(panel).getByRole('button', { name: 'Close the panel' }))
    expect(screen.queryByRole('region', { name: 'Panel' })).toBeNull()
  })

  it('moves the tabs to the other side of the panel, and remembers it', () => {
    const s = afterHarvest()
    const open = () => {
      render(view(s))
      fireEvent.click(screen.getByRole('button', { name: /Open the orders/ }))
      return screen.getByRole('region', { name: 'Panel' })
    }
    // On the left to begin with: the left thumb's side (Lior, 25 Dec 2026).
    const panel = open()
    expect(panel.className).not.toContain('flex-row-reverse')
    fireEvent.click(within(panel).getByRole('button', { name: 'Move the tabs to the right' }))
    expect(panel.className).toContain('flex-row-reverse')
    cleanup()
    const again = open()
    expect(again.className).toContain('flex-row-reverse')
    fireEvent.click(within(again).getByRole('button', { name: 'Move the tabs to the left' }))
    expect(again.className).not.toContain('flex-row-reverse')
  })

  it('slides the next tab in beside the one on show, and turns to it past a third of the way', async () => {
    render(view(afterHarvest()))
    fireEvent.click(screen.getByRole('button', { name: /Open the orders/ }))
    const selected = () => screen.getByRole('tab', { name: 'Orders' }).parentElement!.querySelector('[aria-selected="true"]')!.textContent
    const track = screen.getByRole('button', { name: 'Lock in markers' }).closest<HTMLElement>('[class*="overscroll-contain"]')!.parentElement!
    const shown = () => [...track.children].filter((x) => !(x as HTMLElement).hidden).length
    const drag = (...xs: number[]) => {
      fireEvent.touchStart(track.firstElementChild!, { touches: [{ clientX: xs[0], clientY: 300 }] })
      for (const x of xs.slice(1)) fireEvent.touchMove(track.firstElementChild!, { touches: [{ clientX: x, clientY: 302 }] })
    }
    const letGo = (x: number) => fireEvent.touchEnd(track.firstElementChild!, { touches: [], changedTouches: [{ clientX: x, clientY: 302 }] })
    expect(shown()).toBe(1)
    // Rightwards: the Empires come in from the left.
    drag(100, 120, 260)
    expect(shown()).toBe(2)
    expect(track.style.transform).toBe('translateX(141px)')
    expect(selected()).toBe('Orders')
    letGo(260)
    expect(selected()).toBe('Empires')
    // At rest again: one tab, and no transform left on the track.
    await waitFor(() => expect(shown()).toBe(1))
    expect(track.style.transform).toBe('')
    // A drag taken back stays where it was, and an up-and-down one is no swipe.
    drag(100, 120, 300, 130)
    letGo(130)
    expect(selected()).toBe('Empires')
    await waitFor(() => expect(shown()).toBe(1))
    fireEvent.touchStart(track.firstElementChild!, { touches: [{ clientX: 100, clientY: 300 }] })
    fireEvent.touchMove(track.firstElementChild!, { touches: [{ clientX: 120, clientY: 200 }] })
    fireEvent.touchMove(track.firstElementChild!, { touches: [{ clientX: 300, clientY: 200 }] })
    expect(track.style.transform).toBe('')
    letGo(300)
    expect(selected()).toBe('Empires')
  })
})
