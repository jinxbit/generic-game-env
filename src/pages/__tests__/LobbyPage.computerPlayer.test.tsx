// "Add computer player" in a hotseat room's lobby, against the
// production-simulating stack: the seat, the setting that makes it a
// computer's, and what becomes of both.

import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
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
vi.mock('../../lib/chatApi', () => ({ isChatEnabled: async () => false, formatUnreadBadge: () => '' }))
vi.mock('../../components/ChatPanel', () => ({ ChatPanel: () => null }))

const { createGame, duplicateGameAsHotseat, getGameByRoomCode, getGameState, listPlayers, startGameFromLobby } = await import('../../lib/gameApi')
const { createProductionStack } = await import('../../test/supabaseStack/index.ts')
const { LobbyPage } = await import('../LobbyPage')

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

async function openLobby(gameType: string) {
  const { game } = await createGame({ name: 'Table', gameType, playMode: 'hotseat', userId: 'host', displayName: 'Alice', avatarUrl: null, minPlayers: 2, maxPlayers: 4, ruleEnforcementEnabled: true })
  render(
    <MemoryRouter initialEntries={[`/lobby/${game.room_code}`]}>
      <Routes>
        <Route path="/lobby/:roomCode" element={<LobbyPage />} />
      </Routes>
    </MemoryRouter>,
  )
  await screen.findByRole('button', { name: 'Add player' })
  return async () => ({ game: (await getGameByRoomCode(game.room_code))!, players: await listPlayers(game.id) })
}

describe('computer players in the lobby', () => {
  it('are seated and removed with one button each, and keep their seats in a copy of the game', async () => {
    const room = await openLobby('seven-ages')
    const add = () => screen.getByRole('button', { name: 'Add computer player' })
    fireEvent.click(add())
    await screen.findByText('Computer')
    await waitFor(() => expect(add()).toBeEnabled())
    fireEvent.click(add())
    await screen.findByText('Computer 2')
    await waitFor(() => expect(add()).toBeEnabled())
    const seated = await room()
    expect(seated.players.map((p) => p.display_name)).toEqual(['Alice', 'Computer', 'Computer 2'])
    expect(seated.game.settings.computerPlayers).toEqual(seated.players.slice(1).map((p) => p.id))
    expect(screen.getAllByText('Computer player')).toHaveLength(2)

    fireEvent.click(within(screen.getByText('Computer 2').closest('li')!).getByRole('button', { name: 'Remove' }))
    await waitFor(() => expect(screen.queryByText('Computer 2')).toBeNull())
    const { game, players } = await room()
    expect(game.settings.computerPlayers).toEqual([players[1].id])

    await startGameFromLobby(game)
    const copy = await duplicateGameAsHotseat({ sourceGame: game, sourcePlayers: players, sourceState: (await getGameState(game.id))!.state, hostUserId: 'host' })
    const copied = await listPlayers(copy.id)
    expect(copy.settings.computerPlayers).toEqual([copied.find((p) => p.display_name === 'Computer')!.id])
  })

  it('are not offered for a game that has none', async () => {
    await openLobby('unique-pick')
    expect(screen.queryByRole('button', { name: 'Add computer player' })).toBeNull()
  })
})
