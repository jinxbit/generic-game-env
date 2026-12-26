// What the artefacts of rules version 46 show on the table: their questions as
// buttons, a canal's price for its owner, and what Satellites saw.

import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import type { PlatformSlots } from '@game-platform/sdk/ui'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { GameState } from '../rules.ts'
import { play } from '../testing.ts'
import type { GameAction, GameData } from '../types.ts'
import { GameView } from '../view/GameView.tsx'
import { game } from './artefactWorld.ts'

const platform: PlatformSlots = { title: 'Test game', menu: null, nextGame: null, history: null, reviewBanner: null, notices: null, chat: null, chatUnread: 0, log: <p>the log</p> }

if (!('ResizeObserver' in globalThis)) {
  ;(globalThis as Record<string, unknown>).ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
}

afterEach(cleanup)

function table(s: GameState, me: string) {
  const onAction = vi.fn<(a: GameAction) => void>()
  render(<GameView state={s} players={s.players.map((p) => ({ id: p.id, display_name: p.displayName, color: '#e11d48' }))} myPlayerId={me} submitting={false} onAction={onAction as never} platform={platform} />)
  return onAction
}
const canal = (g: GameData) => {
  g.areas.egypt.artefacts.push({ id: 'greatCanal', empireId: 'e2' })
  g.canals.push({ canal: 'suez', area: 'egypt', empireId: 'e2' })
}

describe('artefacts on the table', () => {
  it('ask about the climate as two buttons', () => {
    const s = play(game('production', { areas: ['egypt'], age: 7 }, { areas: ['greece'], age: 7 }, undefined, (g) => void (g.climateClock = 4)), { type: 'FLIP', playerId: 'p1', markerId: 'm1' })
    const sent = table(s, 'p1')
    expect(screen.getAllByText('Halve the income of the Empire 1 for the climate?').length).toBeGreaterThan(0)
    fireEvent.click(screen.getAllByRole('button', { name: /^Halve the income/ })[0])
    expect(sent.mock.calls[0][0]).toMatchObject({ type: 'ANSWER_ARTEFACT', pick: 'halve' })
  })

  it('let a canal’s owner set its price while another player moves', () => {
    const sent = table(game('manoeuvre', { areas: ['cyrenaica'], age: 6 }, { areas: ['egypt'], age: 6 }, undefined, canal), 'p2')
    expect(screen.getAllByText(/Suez canal of the Empire 2: free for all/).length).toBeGreaterThan(0)
    fireEvent.click(screen.getAllByRole('button', { name: '$3', hidden: true })[0])
    expect(sent.mock.calls[0][0]).toMatchObject({ type: 'SET_CANAL', canal: 'suez', price: 3 })
  })

  it('let whoever holds land beside a canal close it without option 16', () => {
    const s = game('manoeuvre', { areas: ['cyrenaica'], age: 6 }, { areas: ['egypt'], age: 6 })
    const sent = table({ ...s, options: { ...s.options, artefactEffects: false } }, 'p2')
    expect(screen.getAllByText(/Suez canal, beside the Empire 2: open to others/).length).toBeGreaterThan(0)
    fireEvent.click(screen.getAllByRole('button', { name: 'Closed', hidden: true })[0])
    expect(sent.mock.calls[0][0]).toMatchObject({ type: 'SET_CANAL', canal: 'suez', price: null })
  })

  it('show the stacks Satellites looked at', () => {
    table(game('manoeuvre', { areas: ['egypt'], age: 7 }, { areas: ['greece'], age: 7 }, undefined, (g) => void g.peeks.push({ player: 'p1', target: 'p2', cards: [], turn: 3, source: 'Satellites', stacks: [{ area: 'greece', empireId: 'e2', types: ['spear', 'spear'] }] })), 'p1')
    expect(screen.getAllByText(/Greece, Empire 2: Spear, Spear/).length).toBeGreaterThan(0)
  })
})
