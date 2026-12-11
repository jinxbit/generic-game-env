// A window to play a card while the step stands at marker placement (rules
// version 12, hotseat): at the start of a turn, or once every marker is down
// (Slept in, Time Wrinkle, Bribed Minister...). The step stays `markers` with
// nobody placing, so the Orders panel must show the window, not "Waiting for
// the others to place their markers" with everyone done and nothing to press.

import { cleanup, render, screen } from '@testing-library/react'
import type { PlatformSlots } from '@game-platform/sdk/ui'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { CE_ID_BASE } from '../data/cards/ce/index.ts'
import { newGame, play, simplestMove } from '../testing.ts'
import type { GameState } from '../rules.ts'
import type { GameAction } from '../types.ts'
import { GameView } from '../view/GameView.tsx'
import { specsFor } from '../view/actionForms.ts'

const platform: PlatformSlots = { title: 'Test game', menu: null, nextGame: null, history: null, reviewBanner: null, notices: null, chat: null, chatUnread: 0, log: <p>the log</p> }

if (!('ResizeObserver' in globalThis)) {
  ;(globalThis as Record<string, unknown>).ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
}

const SLEPT_IN = CE_ID_BASE + 39

/** A 5-player hotseat game where every marker is down and the window for Slept in is open. */
function windowAfterMarkers(): GameState {
  let s = newGame({ players: 5, playMode: 'hotseat', options: { map: 'ce', cardSets: ['ce'] } })
  let dealt = false
  for (let i = 0; i < 3000; i++) {
    const st = s.game.step
    if (st.kind === 'markers' && !dealt && st.waiting.length === 5) {
      s = structuredClone(s)
      const last = st.waiting[st.waiting.length - 1]
      s.game.players[last].hand.push(SLEPT_IN)
      dealt = true
    }
    if (dealt && s.game.window && s.game.step.kind === 'markers') return s
    s = play(s, simplestMove(s, 1), i)
  }
  throw new Error('no window after the markers reached')
}

beforeEach(() => localStorage.clear())
afterEach(cleanup)

describe('a window while the step stands at markers', () => {
  it('shows the asked player the window and its Pass, not the markers wait', () => {
    const s = windowAfterMarkers()
    expect(s.game.step).toMatchObject({ kind: 'markers', waiting: [] })
    const me = s.pendingPlayerIds[0]
    expect(s.game.window!.asked[0]).toBe(me)
    const sent: GameAction[] = []
    render(<GameView state={s} players={s.players.map((p) => ({ id: p.id, display_name: p.displayName, color: '#e11d48' }))} myPlayerId={me} submitting={false} onAction={(a) => void sent.push(a)} platform={platform} />)
    expect(screen.queryByText('Waiting for the others to place their markers')).toBeNull()
    expect(screen.getByText(/Play a card\?/)).toBeTruthy()
    screen.getByRole('button', { name: /^Pass/ }).click()
    expect(sent).toContainEqual(expect.objectContaining({ type: 'PASS_WINDOW' }))
    expect(specsFor(s.game, me).map((x) => x.type)).toEqual(['PASS_WINDOW'])
  })
})
