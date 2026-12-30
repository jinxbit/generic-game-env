// The phone's Hand tab (Lior, 25 Dec 2026): one full-width row per card with
// the event's one-line summary, a card opening right under its own row
// (../view/table/HandTray.tsx HandRows).

import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import type { PlatformSlots } from '@game-platform/sdk/ui'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cardById } from '../data/cards/index.ts'
import { newGame, play, simplestMove } from '../testing.ts'
import type { GameAction } from '../types.ts'
import { GameView } from '../view/GameView.tsx'
import { eventSummary } from '../view/eventSummaries.ts'

const platform: PlatformSlots = { title: 'Test game', menu: null, nextGame: null, history: null, reviewBanner: null, notices: null, chat: null, chatUnread: 0, log: <p>the log</p> }

if (!('ResizeObserver' in globalThis)) {
  ;(globalThis as Record<string, unknown>).ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
}
Element.prototype.scrollIntoView ??= () => {}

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

describe('phone hand', () => {
  it('lists every card with its event’s summary, and opens one under its own row', () => {
    const s = newGame({ players: 2, options: { map: 'ce', cardSets: ['ce'] } })
    // A step that asks nothing of the hand, so a tap opens a card.
    s.game.step = { kind: 'markers', waiting: [s.players[0].id] } as typeof s.game.step
    render(<GameView state={s} players={s.players.map((p) => ({ id: p.id, display_name: p.displayName, color: '#e11d48' }))} myPlayerId={s.players[0].id} submitting={false} onAction={() => {}} platform={platform} />)
    if (!screen.queryByRole('tab', { name: 'Hand' })) fireEvent.click(screen.getByRole('button', { name: /Open the orders/ }))
    fireEvent.click(screen.getByRole('tab', { name: 'Hand' }))
    const hand = screen.getByLabelText('Your hand')
    const cards = s.game.players[s.players[0].id].hand.map((id) => cardById(id!))
    expect(cards.length).toBeGreaterThan(0)
    const row = (c: (typeof cards)[number]) => within(hand).getByRole('button', { name: new RegExp(`^${c.empire.name.replace(/[^\w ,]/g, '.')} ·`) })
    for (const c of cards) {
      expect(eventSummary(c)).toBeTruthy()
      expect(row(c).textContent).toContain(eventSummary(c)!)
    }
    const c = cards[0]
    fireEvent.click(row(c))
    expect(row(c).getAttribute('aria-expanded')).toBe('true')
    expect(row(c).parentElement!.textContent).toContain(c.event.text)
    // Its start conditions too (Lior, 29 Dec 2026).
    expect(within(row(c).parentElement!).getByRole('region', { name: `Start conditions of ${c.empire.name}` }).textContent).toContain(`$${c.empire.money}`)
    fireEvent.click(row(c))
    expect(row(c).getAttribute('aria-expanded')).toBe('false')
  }, 30000)

  it('a card that can react offers Always, Only on my turn and Never (Lior, 29 Dec 2026)', () => {
    const s = newGame({ players: 2, playMode: 'hotseat', options: { map: 'ce', cardSets: ['ce'] } })
    const me = s.players[0].id
    // Bad Augury (c15) cancels any event.
    s.game.players[me].hand = [1015]
    s.game.step = { kind: 'markers', waiting: [me] } as typeof s.game.step
    const sent: unknown[] = []
    const view = () => <GameView state={{ ...s, game: { ...s.game } }} players={s.players.map((p) => ({ id: p.id, display_name: p.displayName, color: '#e11d48' }))} myPlayerId={me} submitting={false} onAction={(a) => sent.push(a)} platform={platform} />
    const { rerender } = render(view())
    if (!screen.queryByRole('tab', { name: 'Hand' })) fireEvent.click(screen.getByRole('button', { name: /Open the orders/ }))
    fireEvent.click(screen.getByRole('tab', { name: 'Hand' }))
    fireEvent.click(within(screen.getByLabelText('Your hand')).getByRole('button', { name: /Bad Augury/ }))
    const choice = (name: string) => within(screen.getByRole('group', { name: 'Ask me to cancel with Bad Augury' })).getByRole('button', { name })
    expect(choice('Always').getAttribute('aria-pressed')).toBe('true')
    fireEvent.click(choice('Only on my turn'))
    expect(sent).toMatchObject([{ type: 'ASK_REACTION', cardId: 1015, part: 'cancel', ask: 'myTurn' }])
    s.game.players = { ...s.game.players, [me]: { ...s.game.players[me], myTurnAsk: ['1015:cancel'] } }
    rerender(view())
    expect(choice('Only on my turn').getAttribute('aria-pressed')).toBe('true')
    expect(screen.getByLabelText('Your hand').textContent).toContain('↯ reaction · my turn')
  }, 30000)

  it('the pop-up of a held card offers the same choice, and stays open for it (Lior, 30 Dec 2026)', () => {
    vi.useFakeTimers()
    try {
      let s = newGame({ players: 2, playMode: 'hotseat', options: { map: 'ce', cardSets: ['ce'] } })
      const me = s.players[0].id
      s.game.players[me].hand = [1015]
      s.game.step = { kind: 'markers', waiting: [me] } as typeof s.game.step
      const view = () => <GameView state={s} players={s.players.map((p) => ({ id: p.id, display_name: p.displayName, color: '#e11d48' }))} myPlayerId={me} submitting={false} onAction={(a) => void (s = play(s, a, 1))} platform={platform} />
      const { rerender } = render(view())
      if (!screen.queryByRole('tab', { name: 'Hand' })) fireEvent.click(screen.getByRole('button', { name: /Open the orders/ }))
      fireEvent.click(screen.getByRole('tab', { name: 'Hand' }))
      const press = (el: Element, ms: number) => {
        fireEvent.pointerDown(el, { pointerType: 'touch' })
        fireEvent.touchStart(el, { touches: [{ clientX: 100, clientY: 300 }] })
        act(() => void vi.advanceTimersByTime(ms))
        // The browser sends a click unless the end of the touch is refused.
        if (fireEvent.touchEnd(el, { touches: [] })) fireEvent.click(el, { detail: 1 })
      }
      const card = () => within(screen.getByLabelText('Your hand')).getByRole('button', { name: /Bad Augury/ })
      const popup = () => screen.queryByRole('tooltip', { name: /card$/ })
      press(card(), 500)
      const choice = (name: string) => within(popup()!).getByRole('button', { name })
      expect(choice('Always').getAttribute('aria-pressed')).toBe('true')
      press(choice('Never'), 50)
      expect(s.game.players[me].noAsk).toEqual(['1015:cancel'])
      rerender(view())
      expect(choice('Never').getAttribute('aria-pressed')).toBe('true')
      press(choice('Only on my turn'), 50)
      rerender(view())
      expect(s.game.players[me]).toMatchObject({ myTurnAsk: ['1015:cancel'] })
      // A tap beside the buttons still closes it.
      press(within(popup()!).getByText(/^Event: /), 50)
      expect(popup()).toBeNull()

      // A mouse can't reach its pop-up: that one only says what is chosen.
      fireEvent.pointerMove(card(), { pointerType: 'mouse' })
      fireEvent.mouseMove(card(), { clientX: 100, clientY: 300 })
      expect(within(popup()!).queryByRole('button')).toBeNull()
      expect(popup()!.textContent).toContain('Ask me: Only on my turn')
    } finally {
      vi.useRealTimers()
    }
  }, 30000)

  it('Start empire: the colours and the Start button open under the picked card (Lior, 25 Dec 2026)', () => {
    let s = newGame({ players: 2 })
    for (let i = 0; i < 3000 && s.status === 'active' && s.game.step.kind !== 'startEmpire'; i++) s = play(s, simplestMove(s, 1), i)
    const me = s.pendingPlayerIds[0]
    const sent: GameAction[] = []
    render(<GameView state={s} players={s.players.map((p) => ({ id: p.id, display_name: p.displayName, color: '#e11d48' }))} myPlayerId={me} submitting={false} onAction={(a) => void sent.push(a)} platform={platform} />)
    if (!screen.queryByRole('tab', { name: 'Hand' })) fireEvent.click(screen.getByRole('button', { name: /Open the orders/ }))
    fireEvent.click(screen.getByRole('tab', { name: 'Hand' }))
    const hand = screen.getByLabelText('Your hand')
    const row = within(hand).getAllByRole('button', { name: /can start now$/ })[0]
    fireEvent.click(row)
    const panel = within(row.parentElement!).getByRole('group', { name: /^Start / })
    const colour = within(panel).getAllByRole('button').filter((b) => !/^Start/.test(b.textContent!)).at(-1)!
    fireEvent.click(colour)
    fireEvent.click(within(panel).getByRole('button', { name: /^Start/ }))
    expect(sent.at(-1)).toMatchObject({ type: 'START_EMPIRE', counterSet: colour.textContent!.trim().replace(' ', '-') })
  }, 30000)
})
