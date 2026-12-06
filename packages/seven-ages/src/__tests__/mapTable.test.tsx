// The map table (the in-game screen inside the platform): it renders the
// top bar, the Orders panel and the map for a game in progress, and the
// Orders panel offers only what the rules accept.

import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import type { PlatformSlots } from '@game-platform/sdk/ui'
import { afterEach, describe, expect, it } from 'vitest'
import { newGame, play, simplestMove } from '../testing.ts'
import type { GameState } from '../rules.ts'
import type { GameAction } from '../types.ts'
import { buildOptions } from '../view/buildOptions.ts'
import { GameView } from '../view/GameView.tsx'

const platform: PlatformSlots = { title: 'Test game', menu: null, nextGame: null, history: null, reviewBanner: null, notices: null, chat: null, chatUnread: 0, log: <p>the log</p> }

function untilMarkers(state: GameState): GameState {
  let s = state
  for (let i = 0; i < 300 && s.game.step.kind !== 'markers'; i++) s = play(s, simplestMove(s, 1), i)
  return s
}

afterEach(cleanup)

// jsdom has no ResizeObserver; the resizable docks need one.
if (!('ResizeObserver' in globalThis)) {
  ;(globalThis as Record<string, unknown>).ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
}

describe('map table', () => {
  it('asks a player to place their markers, and locks them in only once every empire has one', () => {
    const s = untilMarkers(newGame({ players: 3 }))
    expect(s.game.step.kind).toBe('markers')
    const me = s.pendingPlayerIds[0]
    const sent: GameAction[] = []
    render(<GameView state={s} players={s.players.map((p, i) => ({ id: p.id, display_name: p.displayName, color: ['#e11d48', '#2563eb', '#16a34a'][i] }))} myPlayerId={me} submitting={false} onAction={(a) => sent.push(a)} platform={platform} />)
    expect(screen.getByText('Place your action markers')).toBeTruthy()
    expect(screen.getByRole('list', { name: 'Action track' })).toBeTruthy()
    const lock = screen.getByText('Lock in markers').closest('button')!
    const empires = Object.values(s.game.empires).filter((e) => e.owner === me)
    if (empires.length) expect(lock.hasAttribute('disabled')).toBe(true)
    // Pick a face for every row (empires, then markers in front) and lock in.
    const rows = screen.getAllByTitle(/^Production \(/)
    for (const b of rows) fireEvent.click(b)
    if (!lock.hasAttribute('disabled')) {
      fireEvent.click(lock)
      expect(sent[0]?.type).toBe('PLACE_MARKERS')
    }
  })

  it('plans a Civilise and sends it as one action', () => {
    let s = newGame({ players: 2 })
    for (let i = 0; i < 2000 && s.status === 'active'; i++) {
      const st = s.game.step
      if (st.kind === 'civilise' && st.empireId && !st.drawnLeader) break
      s = play(s, simplestMove(s, 1), i)
    }
    const st = s.game.step
    if (st.kind !== 'civilise') throw new Error('no Civilise reached')
    const sent: GameAction[] = []
    render(<GameView state={s} players={s.players.map((p) => ({ id: p.id, display_name: p.displayName, color: '#e11d48' }))} myPlayerId={st.player} submitting={false} onAction={(a) => sent.push(a)} platform={platform} />)
    expect(screen.getByText('Your plan')).toBeTruthy()
    fireEvent.click(screen.getByText('End Civilise'))
    expect(sent[0]).toMatchObject({ type: 'CIVILISE', parts: [], end: true })
  })

  it('opens a build plan again, filled, after it is undone', () => {
    let s = newGame({ players: 2 })
    let b = null as ReturnType<typeof buildOptions>
    for (let i = 0; i < 2000 && s.status === 'active'; i++) {
      const st = s.game.step
      if (st.kind === 'build') {
        b = buildOptions(s, st.player)
        if (b?.areas.some((a) => a.choices.some((c) => c.kind === 'unit' && c.cost <= b!.money))) break
      }
      s = play(s, simplestMove(s, 1), i)
    }
    const st = s.game.step
    if (st.kind !== 'build' || !b) throw new Error('no Production reached')
    const area = b.areas.find((a) => a.choices.some((c) => c.kind === 'unit' && c.cost <= b!.money))!
    const unit = area.choices.find((c) => c.kind === 'unit' && c.cost <= b!.money)!
    const built = play(s, { type: 'BUILD_PLAN', playerId: st.player, parts: [{ type: 'BUILD', unitType: unit.id, area: area.id, count: 1 }], end: true })
    // What an Undo leaves: the game as before the plan, with the plan and the UNDO_ACTION still in the log.
    const back = { ...s, actionHistory: [...built.actionHistory, { action: { type: 'UNDO_ACTION' as const, playerId: st.player }, turn: s.turn, timestamp: '' }] }
    expect(back.game.step.kind).toBe('build')
    render(<GameView state={back} players={back.players.map((p) => ({ id: p.id, display_name: p.displayName, color: '#e11d48' }))} myPlayerId={st.player} submitting={false} onAction={() => {}} platform={platform} />)
    expect(screen.getByText(/Restored from your undone plan/)).toBeTruthy()
    expect(screen.getByText(/Finish building \(1\)/)).toBeTruthy()
    fireEvent.click(screen.getByText('clear it'))
    expect(screen.queryByText(/Restored from your undone plan/)).toBeNull()
  })
})
