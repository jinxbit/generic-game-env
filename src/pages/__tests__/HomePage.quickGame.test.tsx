// The home page's one-press game against computers (src/games/quickGames.ts),
// against the production-simulating stack.

import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { MemoryRouter, Route, Routes, useParams } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

let currentClient: SupabaseClient
vi.mock('../../lib/supabase', () => ({
  get supabase() {
    return currentClient
  },
}))
vi.mock('../../hooks/useAuth', () => {
  const auth = { session: { user: { id: 'host' } }, loading: false }
  return { useAuth: () => auth }
})
vi.mock('../../hooks/useDisplayName', () => ({ useDisplayName: () => ({ displayName: 'Alice', loading: false }) }))
vi.mock('../../hooks/useIsAdmin', () => ({ useIsAdmin: () => false }))
vi.mock('../../components/ChatPanel', () => ({ ChatPanel: () => null }))

const { getGameByRoomCode, getGameState, listPlayers } = await import('../../lib/gameApi')
const { createProductionStack } = await import('../../test/supabaseStack/index.ts')
const { hasComputerPlayer } = await import('../../games/computerPlayers')
const { QUICK_GAMES } = await import('../../games/quickGames')
const { HomePage } = await import('../HomePage')

let stack: Awaited<ReturnType<typeof createProductionStack>>
beforeEach(async () => {
  stack = await createProductionStack()
  stack.addUser('host', { displayName: 'Alice' })
  currentClient = stack.clientFor('host')
})
afterEach(async () => {
  cleanup()
  await stack.dispose()
})

function At({ screen: name }: { screen: string }) {
  return <p data-testid={name}>{useParams().roomCode}</p>
}

function openHome() {
  render(
    <MemoryRouter initialEntries={['/']}>
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/lobby/:roomCode" element={<At screen="lobby" />} />
        <Route path="/game/:roomCode" element={<At screen="game" />} />
      </Routes>
    </MemoryRouter>,
  )
  return screen.findByRole('button', { name: /Play 7 Ages against computers/ })
}

it('links to the random battles', async () => {
  await openHome()
  expect(screen.getByRole('link', { name: /Fight random 7 Ages battles/ }).getAttribute('href')).toBe('/battles')
})

describe('the quick game against computers', () => {
  it('only offers games that have a computer player', () => {
    for (const quick of QUICK_GAMES) expect(hasComputerPlayer(quick.gameType)).toBe(true)
  })

  it('creates, fills and starts the room with one press, and opens the game', async () => {
    fireEvent.click(await openHome())
    const game = (await getGameByRoomCode((await screen.findByTestId('game')).textContent!))!
    expect(game).toMatchObject({ status: 'active', play_mode: 'hotseat', visibility: 'private', min_players: 5, max_players: 5 })
    expect(game.settings).toMatchObject({ ruleEnforcementEnabled: true, skipHotseatPassGate: true })

    const players = await listPlayers(game.id)
    expect(players.map((p) => p.display_name)).toEqual(['Alice', 'Computer', 'Computer 2', 'Computer 3', 'Computer 4'])
    expect(new Set(players.map((p) => p.color)).size).toBe(5)
    expect(game.settings.computerPlayers).toEqual(players.slice(1).map((p) => p.id))

    const { state } = (await getGameState(game.id))!
    // The new-room options (the CE map and deck) with the quick game's own on top.
    expect(state.options).toMatchObject({ totalHistory: true, maxEmpires: 3, cardSets: ['ce'], artefactEffects: true })
    expect(state.turnOrder).toHaveLength(5)
  })

  it('leaves the filled room in its lobby when only the start fails', async () => {
    const button = await openHome()
    // `functions` is a getter that makes a new client each time, so the whole of it is stood in for.
    Object.defineProperty(currentClient, 'functions', { value: { invoke: async () => ({ data: null, error: new Error('offline') }) } })
    fireEvent.click(button)
    const game = (await getGameByRoomCode((await screen.findByTestId('lobby')).textContent!))!
    expect(game.status).toBe('lobby')
    expect(await listPlayers(game.id)).toHaveLength(5)
  })
})
