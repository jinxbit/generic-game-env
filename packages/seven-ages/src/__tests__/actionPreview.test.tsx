// Hovering (on a phone, long pressing) the Civilise and Trade faces while
// placing markers shows what they would bring (view/table/ActionPreview.tsx).

import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import type { PlatformSlots } from '@game-platform/sdk/ui'
import { afterEach, describe, expect, it } from 'vitest'
import { newGame, play, simplestMove } from '../testing.ts'
import type { GameState } from '../rules.ts'
import { GameView } from '../view/GameView.tsx'

const platform: PlatformSlots = { title: 'Test game', menu: null, nextGame: null, history: null, reviewBanner: null, notices: null, chat: null, chatUnread: 0, log: <p>the log</p> }

if (!('ResizeObserver' in globalThis)) {
  ;(globalThis as Record<string, unknown>).ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
}

function markersWithEmpire(): { s: GameState; me: string; empire: string } {
  let s = newGame({ players: 2 })
  for (let i = 0; i < 2000 && s.status === 'active'; i++) {
    const st = s.game.step
    if (st.kind === 'markers') {
      const me = st.waiting.find((p) => Object.values(s.game.empires).some((e) => e.owner === p))
      if (me) return { s, me, empire: Object.values(s.game.empires).find((e) => e.owner === me)!.id }
    }
    s = play(s, simplestMove(s, 1), i)
  }
  throw new Error('no marker placement with an empire reached')
}

afterEach(cleanup)

describe('marker face previews', () => {
  it('Civilise and Trade show what the empire could do', () => {
    const { s, me, empire } = markersWithEmpire()
    render(<GameView state={s} players={s.players.map((p) => ({ id: p.id, display_name: p.displayName, color: '#e11d48' }))} myPlayerId={me} submitting={false} onAction={() => {}} platform={platform} />)
    const name = s.game.empires[empire].name
    const civ = screen.getAllByRole('button', { name: /^Civilise \(\d+ left\)$/ })[0]
    expect(civ.getAttribute('title')).toBeNull()
    fireEvent.mouseMove(civ, { clientX: 10, clientY: 10 })
    const tip = screen.getByRole('tooltip', { name: `What a Civilise of ${name} could do` })
    expect(tip.textContent).toMatch(/Leaders/)
    fireEvent.mouseLeave(civ)
    const trade = screen.getAllByRole('button', { name: /^Trade \(\d+ left\)$/ })[0]
    fireEvent.mouseMove(trade, { clientX: 10, clientY: 10 })
    const tt = screen.getByRole('tooltip', { name: `Who ${name} could trade with` })
    expect(tt.textContent).toMatch(/In range/)
    expect(tt.textContent).toMatch(/Your cards/)
    expect(tt.textContent).toMatch(/progress level \d+/)
  })
})
