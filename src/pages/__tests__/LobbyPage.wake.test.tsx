// The lobby on a phone: it catches up on return from another app (Realtime
// replays nothing it missed), and its room link copies over plain http too,
// where navigator.clipboard doesn't exist.

import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { GameRow } from '../../lib/dbTypes'

const api = vi.hoisted(() => ({ status: 'lobby', fail: false, gone: false, seats: [] as string[], removed: (_playerId: string) => {} }))
const session = { user: { id: 'guest' } }

vi.mock('../../hooks/useAuth', () => ({ useAuth: () => ({ session, loading: false }) }))
vi.mock('../../hooks/useDisplayName', () => ({ useDisplayName: () => ({ displayName: 'Bob', loading: false }) }))
vi.mock('../../hooks/useIsAdmin', () => ({ useIsAdmin: () => false }))
vi.mock('../../lib/chatApi', () => ({ isChatEnabled: async () => false, formatUnreadBadge: () => '' }))
vi.mock('../../components/ChatPanel', () => ({ ChatPanel: () => null }))
vi.mock('../../lib/gameApi', () => ({
  MAX_PLAYERS: 8,
  getGameByRoomCode: async () => {
    if (api.fail) throw new Error('offline')
    if (api.gone) return null
    return {
      id: 'g1', room_code: 'ROOM', name: 'Room', game_type: 'unique-pick', play_mode: 'live', status: api.status, min_players: 2, max_players: 6,
      created_by: 'host', created_at: '', updated_at: '', settings: {} as GameRow['settings'], config_version: 1, visibility: 'private',
    }
  },
  listPlayers: async () => api.seats.map((name, i) => ({ id: name, game_id: 'g1', user_id: name, display_name: name, avatar_url: null, seat_index: i, color: '#e11d48', is_active: true, joined_at: '', ready_for_version: 1 })),
  subscribeToPlayers: (_gameId: string, onChange: () => void, isSeatShown: (playerId: string) => boolean) => {
    api.removed = (playerId) => {
      if (isSeatShown(playerId)) onChange()
    }
    return () => {}
  },
  subscribeToGame: () => () => {},
}))

const { LobbyPage } = await import('../LobbyPage')

const originalExecCommand = document.execCommand
beforeEach(() => {
  api.status = 'lobby'
  api.fail = false
  api.gone = false
  api.seats = []
})
afterEach(() => {
  cleanup()
  document.execCommand = originalExecCommand
})

const show = () =>
  render(
    <MemoryRouter initialEntries={['/lobby/ROOM']}>
      <Routes>
        <Route path="/lobby/:roomCode" element={<LobbyPage />} />
        <Route path="/game/:roomCode" element={<p>The game</p>} />
      </Routes>
    </MemoryRouter>,
  )
const wake = () => fireEvent(document, new Event('visibilitychange'))

describe('the lobby on a phone', () => {
  it('goes to the game on return when it started meanwhile', async () => {
    show()
    await screen.findByText('Room ROOM')
    api.status = 'active'
    wake()
    expect(await screen.findByText('The game')).toBeInTheDocument()
  })

  it('shows no error when the refresh on return fails', async () => {
    show()
    await screen.findByText('Room ROOM')
    api.fail = true
    wake()
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(screen.queryByText('Copy details')).not.toBeInTheDocument()
  })

  it('copies the room link without the Clipboard API, and shows the link when that fails too', async () => {
    document.execCommand = vi.fn(() => true)
    show()
    fireEvent.click(await screen.findByRole('button', { name: 'Copy room link' }))
    expect(await screen.findByText('Link copied!')).toBeInTheDocument()

    cleanup()
    document.execCommand = vi.fn(() => false)
    show()
    fireEvent.click(await screen.findByRole('button', { name: 'Copy room link' }))
    expect(await screen.findByText(/\/lobby\/ROOM/)).toBeInTheDocument()
  })

  it('drops a player who leaves, and says when the host deleted the room', async () => {
    api.seats = ['Alice', 'Carol']
    show()
    await screen.findByText('Carol')
    api.seats = ['Alice']
    api.removed('Carol')
    await waitFor(() => expect(screen.queryByText('Carol')).not.toBeInTheDocument())
    expect(screen.getByText('Alice')).toBeInTheDocument()

    api.gone = true
    api.removed('Alice')
    expect(await screen.findByText('Room ROOM not found.')).toBeInTheDocument()
  })
})
