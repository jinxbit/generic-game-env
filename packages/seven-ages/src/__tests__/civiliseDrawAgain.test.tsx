// A leader drawn from the cup in Civilise offers "Draw again" right in the
// result, when the rules allow another draw (Lior, 18 Dec 2026): one CIVILISE
// action returns it and draws again (view/table/CivilisePlanner.tsx).
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { createRandom } from '@game-platform/sdk'
import type { PlatformSlots } from '@game-platform/sdk/ui'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { simplestMove } from '../bots.ts'
import { gameDefinition, type GameState } from '../rules.ts'
import { newGame, play } from '../testing.ts'
import { GameView } from '../view/GameView.tsx'
import { legal } from '../view/probe.ts'
import type { GameAction } from '../types.ts'

const platform: PlatformSlots = { title: 'Test game', menu: null, nextGame: null, history: null, reviewBanner: null, notices: null, chat: null, chatUnread: 0, log: <p>the log</p> }

afterEach(cleanup)
if (!('ResizeObserver' in globalThis)) {
  ;(globalThis as Record<string, unknown>).ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
}

const AGAIN = (playerId: string): GameAction => ({ type: 'CIVILISE', playerId, parts: [{ type: 'KEEP_LEADER', keep: false }, { type: 'DRAW_LEADER' }], end: false }) as GameAction

/** A Civilise with a leader just drawn; `again`: whether another draw is allowed. */
function drawnMoment(again: boolean): GameState {
  let s = newGame({ players: 3, seed: 3, options: { endAfterTurn: 5 } })
  for (let i = 0; i < 4000 && s.status === 'active'; i++) {
    const st = s.game.step
    if (st.kind === 'civilise' && st.empireId && !st.drawnLeader && legal(s, { type: 'DRAW_LEADER', playerId: st.player } as GameAction)) {
      const r = gameDefinition.applyAction(s, { type: 'DRAW_LEADER', playerId: st.player } as GameAction, createRandom('draw', i))
      const drawn = r.ok ? r.state : null
      if (drawn && legal(drawn, AGAIN(st.player)) === again) return drawn
    }
    s = play(s, simplestMove(s, 3), 4000 + i)
  }
  throw new Error('no such Civilise came up')
}

function show(s: GameState, onAction: (a: GameAction) => void) {
  const st = s.game.step
  if (st.kind !== 'civilise') throw new Error('not civilising')
  render(<GameView state={s} players={s.players.map((p) => ({ id: p.id, display_name: p.displayName, color: '#e11d48' }))} myPlayerId={st.player} submitting={false} onAction={onAction} platform={platform} />)
  return st.player
}

describe('Civilise: draw again', () => {
  it('returns the drawn leader and draws another in one action', () => {
    const s = drawnMoment(true)
    const onAction = vi.fn()
    const me = show(s, onAction)
    fireEvent.click(screen.getAllByRole('button', { name: /draw again/i })[0])
    expect(onAction).toHaveBeenCalledWith(AGAIN(me))
    const st = s.game.step
    if (st.kind !== 'civilise') throw new Error('not civilising')
    const r = gameDefinition.applyAction(s, AGAIN(me), createRandom('again'))
    expect(r.ok).toBe(true)
    const after = r.ok ? r.state.game.step : null
    expect(after?.kind === 'civilise' && after.leaderDraws).toBe(st.leaderDraws + 1)
    expect(after?.kind === 'civilise' && after.drawnLeader).toBeTruthy()
  }, 60000)

  it('is not offered when no draw is left', () => {
    const s = drawnMoment(false)
    show(s, () => {})
    expect(screen.queryByRole('button', { name: /draw again/i })).toBeNull()
  }, 60000)
})
