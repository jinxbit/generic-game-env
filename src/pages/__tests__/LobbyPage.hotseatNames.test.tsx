// A hotseat room's "Add player" field starts with the next unused name of
// Alice, Bob, Carol… (src/lib/localPlayerNames.ts), still editable, and moves
// on to the next one after each player is added.

import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { GameRow, PlayerRow } from '../../lib/dbTypes'
import { nextLocalPlayerName } from '../../lib/localPlayerNames'

const api = vi.hoisted(() => ({ players: [] as PlayerRow[], added: [] as string[] }))

vi.mock('../../hooks/useAuth', () => ({ useAuth: () => ({ session: { user: { id: 'host' } }, loading: false }) }))
vi.mock('../../hooks/useDisplayName', () => ({ useDisplayName: () => ({ displayName: 'Alice', loading: false }) }))
vi.mock('../../hooks/useIsAdmin', () => ({ useIsAdmin: () => false }))
vi.mock('../../lib/chatApi', () => ({ isChatEnabled: async () => false, formatUnreadBadge: () => '' }))
vi.mock('../../components/ChatPanel', () => ({ ChatPanel: () => null }))
vi.mock('../../lib/gameApi', () => {
  const game: GameRow = {
    id: 'g1', room_code: 'ROOM', name: 'Room', game_type: 'unique-pick', play_mode: 'hotseat', status: 'lobby', min_players: 2, max_players: 6,
    created_by: 'host', created_at: '', updated_at: '', settings: {} as GameRow['settings'], config_version: 1, visibility: 'private',
  }
  const seat = (name: string, i: number): PlayerRow => ({ id: `p${i}`, game_id: 'g1', user_id: 'host', display_name: name, avatar_url: null, seat_index: i, color: '#e11d48', is_active: true, joined_at: '', ready_for_version: 1 })
  return {
    MAX_PLAYERS: 8,
    getGameByRoomCode: async () => game,
    listPlayers: async () => api.players,
    subscribeToPlayers: () => () => {},
    subscribeToGame: () => () => {},
    addLocalPlayer: async ({ displayName }: { displayName: string }) => {
      api.added.push(displayName)
      api.players = [...api.players, seat(displayName, api.players.length)]
      return api.players[api.players.length - 1]
    },
    joinGame: vi.fn(), markReady: vi.fn(), removePlayer: vi.fn(), deleteGame: vi.fn(), setGameVisibility: vi.fn(), startGameFromLobby: vi.fn(), updateGameSettings: vi.fn(),
    seat,
  }
})

const { LobbyPage } = await import('../LobbyPage')
const { seat } = (await import('../../lib/gameApi')) as unknown as { seat: (name: string, i: number) => PlayerRow }

afterEach(cleanup)
beforeEach(() => {
  api.players = [seat('Alice', 0)]
  api.added = []
})

const show = () =>
  render(
    <MemoryRouter initialEntries={['/lobby/ROOM']}>
      <Routes>
        <Route path="/lobby/:roomCode" element={<LobbyPage />} />
      </Routes>
    </MemoryRouter>,
  )

describe('hotseat player names', () => {
  it('suggests the next unused name in order, then "Player N"', () => {
    expect(nextLocalPlayerName([])).toBe('Alice')
    expect(nextLocalPlayerName(['Alice'])).toBe('Bob')
    expect(nextLocalPlayerName(['bob', 'Alice'])).toBe('Carol')
    expect(nextLocalPlayerName(['Alice', 'Carol'])).toBe('Bob')
    const all = ['Alice', 'Bob', 'Carol', 'Dave', 'Eve', 'Frank', 'Grace', 'Heidi', 'Ivan', 'Judy']
    expect(nextLocalPlayerName(all)).toBe('Player 11')
  })

  it('prefills the Add player field with the next name, keeps it editable, and moves on after each add', async () => {
    show()
    const field = (await screen.findByPlaceholderText('Local player name')) as HTMLInputElement
    await waitFor(() => expect(field.value).toBe('Bob'))
    fireEvent.click(screen.getByRole('button', { name: 'Add player' }))
    await waitFor(() => expect(api.added).toEqual(['Bob']))
    await waitFor(() => expect(field.value).toBe('Carol'))
    fireEvent.change(field, { target: { value: 'Zed' } })
    expect(field.value).toBe('Zed')
    fireEvent.click(screen.getByRole('button', { name: 'Add player' }))
    await waitFor(() => expect(api.added).toEqual(['Bob', 'Zed']))
    await waitFor(() => expect(field.value).toBe('Carol'))
  })
})
