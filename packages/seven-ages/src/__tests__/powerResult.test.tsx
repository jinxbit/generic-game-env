// What a power used before an action did (view/table/PowerResult.tsx; Lior, 26
// Dec 2026: "Conversion event happened, but there is no way to see what
// happened"): on top of the Orders while the action goes on, and in the Events
// panel for good.

import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import type { PlatformSlots } from '@game-platform/sdk/ui'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { runCase } from '../../effects/kit.ts'
import { cases } from '../../effects/faiths/religions.cases.ts'
import { contextFor, type GameState } from '../rules.ts'
import { GameView } from '../view/GameView.tsx'
import { makeQueries, type Table } from '../view/table/context.ts'
import { EventsPanel } from '../view/table/EventsPanel.tsx'
import { powersOfAction, PowerResults } from '../view/table/PowerResult.tsx'

afterEach(cleanup)
if (!('ResizeObserver' in globalThis)) {
  ;(globalThis as Record<string, unknown>).ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
}

/** The position an effect case ends in: Red (Rome, Christian) used its power and went on to its Civilise. */
const after = (id: string): GameState => runCase(cases.find((c) => c.id === id)!).frames.findLast((f) => f.state.game.step.kind === 'civilise')!.state

const seats = (s: GameState) => s.players.map((p) => ({ id: p.id, display_name: p.displayName, color: '#ef4444' }))
function table(s: GameState) {
  const goTo = vi.fn()
  return { goTo, t: { ...makeQueries(s, seats(s)), g: s.game, ctx: contextFor(s, null), state: s, me: 'p1', players: seats(s), goTo } as unknown as Table }
}

describe('what a power did', () => {
  it('a kingdom won over: the card picked, what it needed, and who holds the area now', () => {
    const { t, goTo } = table(after('CHR-11a'))
    render(<PowerResults t={t} />)
    const box = screen.getByRole('status')
    expect(box.textContent).toContain('Apulia converted')
    expect(box.textContent).toContain('Card picked: 3, needed 3 or more. Its 3 neutral units are gone.')
    expect(box.textContent).toMatch(/hold it now, with their Spears? from Rome\./)
    fireEvent.click(screen.getByRole('button', { name: 'Show Apulia on the map' }))
    expect(goTo).toHaveBeenCalledWith('apulia')
  })

  it('a kingdom that resisted: the card was too low and nothing changed', () => {
    render(<PowerResults t={table(after('CHR-12a')).t} />)
    const box = screen.getByRole('status')
    expect(box.textContent).toContain('Apulia resisted')
    expect(box.textContent).toContain('Card picked: 1. Its 2 neutral units needed 2 or more.')
    expect(box.textContent).toContain('Nothing changed')
  })

  it('empty land has no card to tell of, and a disorder says what it hit', () => {
    render(<PowerResults t={table(after('CHR-6a')).t} />)
    expect(screen.getByRole('status').textContent).toContain('Apulia converted')
    expect(screen.getByRole('status').textContent).not.toContain('Card picked')
    cleanup()
    render(<PowerResults t={table(after('CHR-8a')).t} />)
    expect(screen.getByRole('status').textContent).toContain('Apulia fell into disorder')
  })

  it('is gone from the Orders once the action is over, or closed, but stays in the Events panel', () => {
    const s = after('CHR-12a')
    const { t } = table(s)
    const over = { ...s.game, step: { kind: 'flip', action: 'civilise', player: 'p1', passed: [] } } as GameState['game']
    expect(powersOfAction(s.game)).toHaveLength(1)
    expect(powersOfAction(over)).toEqual([])
    const shown = render(<PowerResults t={t} />)
    fireEvent.click(screen.getByRole('button', { name: 'Close this result' }))
    expect(screen.queryByRole('status')).toBeNull()
    // The phone's tabs take the Orders away and bring them back: it stays closed.
    shown.unmount()
    render(<PowerResults t={t} />)
    expect(screen.queryByRole('status')).toBeNull()
    render(<EventsPanel t={{ ...t, g: over } as Table} />)
    expect(screen.getByRole('listitem').textContent).toContain('Apulia resisted')
  })

  it('is not shown again when the empire takes the same action a second time in the turn', () => {
    const g = after('CHR-11a').game
    if (!('marker' in g.step)) throw new Error('no action under way')
    const first = g.markers.find((m) => m.id === (g.step as { marker: string }).marker)!
    const again = { ...g, markers: [...g.markers, { ...first, id: 'again1' }], step: { ...g.step, marker: 'again1' } } as GameState['game']
    expect(powersOfAction(g)).toHaveLength(1)
    expect(powersOfAction(again)).toEqual([])
  })

  it('stands on top of the Orders of the action it came before', () => {
    const s = after('CHR-11a')
    const platform: PlatformSlots = { title: 'Test game', menu: null, nextGame: null, history: null, reviewBanner: null, notices: null, chat: null, chatUnread: 0, log: null }
    render(<GameView state={s} players={seats(s)} myPlayerId="p1" submitting={false} onAction={() => {}} platform={platform} />)
    expect(screen.getByRole('status', { name: 'What the power did' }).textContent).toContain('Apulia converted')
  })
})
