// Hotseat: the next player places markers on the same page. A player at the
// maximum of empires must not inherit the last player's marker in front of
// them (01.003).

import { cleanup, render, screen } from '@testing-library/react'
import type { PlatformSlots } from '@game-platform/sdk/ui'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { empiresOf } from '../engine/query.ts'
import { nonEmpireAllowance } from '../engine/turn.ts'
import { contextFor, type GameState } from '../rules.ts'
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

/** Marker placement where one player may still place in front of them and another, at the maximum, may not. */
function mixedPlacement(): { s: GameState; below: string; capped: string } {
  let s = newGame({ players: 5, playMode: 'hotseat', options: { map: 'ce', cardSets: ['ce'], maxEmpires: 1 } })
  for (let i = 0; i < 3000; i++) {
    const st = s.game.step
    if (st.kind === 'markers' && !s.game.window) {
      const ctx = contextFor(s, null)
      const below = st.waiting.find((p) => nonEmpireAllowance(ctx, p) > 0)
      const capped = st.waiting.find((p) => nonEmpireAllowance(ctx, p) === 0 && empiresOf(ctx, p).length > 0)
      if (below && capped) return { s, below, capped }
    }
    s = play(s, simplestMove(s, 1), i)
  }
  throw new Error('no placement with one player at the maximum and one below it')
}

beforeEach(() => localStorage.clear())
afterEach(cleanup)

it('drops the marker in front of you when the device passes to a player at the maximum of empires', () => {
  const { s, below, capped } = mixedPlacement()
  const view = (me: string) => <GameView state={s} players={s.players.map((p) => ({ id: p.id, display_name: p.displayName, color: '#e11d48' }))} myPlayerId={me} submitting={false} onAction={() => {}} platform={platform} />
  const { rerender } = render(view(below))
  expect(screen.getAllByText('In front of you').length).toBeGreaterThan(0)
  rerender(view(capped))
  expect(screen.getByText(/You hold your maximum of 1 empire/)).toBeTruthy()
  expect(screen.queryByText('In front of you')).toBeNull()
})
