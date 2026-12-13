// The table's side of a Wild card's plan (./wildPlan.test.ts): placing a
// Wild card offers "Wild really is", and the placement carries the choice.

import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import type { PlatformSlots } from '@game-platform/sdk/ui'
import { afterEach, describe, expect, it } from 'vitest'
import { newGame, play, simplestMove } from '../testing.ts'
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

afterEach(cleanup)

describe('placing a Wild card', () => {
  it('lets its owner say what it really is, sent with the placement', () => {
    let s = newGame({ players: 2, options: { maxEmpires: 1 } })
    let me = ''
    for (let i = 0; i < 3000 && s.status === 'active'; i++) {
      const st = s.game.step
      const found = st.kind === 'markers' && !s.game.window ? st.waiting.find((p) => Object.values(s.game.empires).filter((e) => e.owner === p).length === 1) : undefined
      if (found) {
        me = found
        break
      }
      s = play(s, simplestMove(s, 1), i)
    }
    if (!me) throw new Error('no marker placement with an empire reached')
    const sent: GameAction[] = []
    render(<GameView state={s} players={s.players.map((p) => ({ id: p.id, display_name: p.displayName, color: '#e11d48' }))} myPlayerId={me} submitting={false} onAction={(a) => sent.push(a)} platform={platform} />)
    expect(screen.queryByLabelText('Wild as Destiny')).toBeNull()
    fireEvent.click(screen.getAllByLabelText(/^Wild \(/)[0])
    // With W chosen, another action button says what it really is (W stays chosen).
    const destiny = screen.getByLabelText('Wild as Destiny')
    expect(destiny.getAttribute('aria-pressed')).toBe('false')
    fireEvent.click(destiny)
    expect(screen.getByLabelText('Wild as Destiny').getAttribute('aria-pressed')).toBe('true')
    expect(screen.getByText(/Wild as Destiny: offered only then/)).toBeTruthy()
    fireEvent.click(screen.getByText('Lock in markers'))
    const placed = sent.find((a) => a.type === 'PLACE_MARKERS')
    expect(placed && placed.type === 'PLACE_MARKERS' && placed.placements).toEqual([expect.objectContaining({ face: 'wild', plan: 'destiny' })])
  })
})
