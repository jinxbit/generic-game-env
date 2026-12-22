// The lobby on a phone: it catches up on return from another app (Realtime
// replays nothing it missed), and its room link copies over plain http too,
// where navigator.clipboard doesn't exist.

import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { GameRow } from '../../lib/dbTypes'

const api = vi.hoisted(() => ({ status: 'lobby', fail: false }))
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
    return {
      id: 'g1', room_code: 'ROOM', name: 'Room', game_type: 'unique-pick', play_mode: 'live', status: api.status, min_players: 2, max_players: 6,
      created_by: 'host', created_at: '', updated_at: '', settings: {} as GameRow['settings'], config_version: 1, visibility: 'private',
    }
  },
  listPlayers: async () => [],
  subscribeToPlayers: () => () => {},
  subscribeToGame: () => () => {},
}))

const { LobbyPage } = await import('../LobbyPage')

const originalExecCommand = document.execCommand
beforeEach(() => {
  api.status = 'lobby'
  api.fail = false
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
})
