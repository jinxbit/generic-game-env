// The game screen around loading a room: going from one room to another never
// carries the first room's game along, and a state that can't be read says so
// and can be asked for again.

import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { createNewGame } from '@game-platform/sdk'
import { Link, MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { GameRow, PlayerRow } from '../../lib/dbTypes'

type Snapshot = { state: ReturnType<typeof createNewGame>; version: number } | null
const api = vi.hoisted(() => ({ read: (async () => null) as (gameId: string) => Promise<unknown>, cached: [] as { gameId: string; stateGameId: string }[] }))

vi.mock('../../hooks/useAuth', () => {
  const auth = { session: { user: { id: 'host' } }, loading: false }
  return { useAuth: () => auth }
})
vi.mock('../../hooks/useIsAdmin', () => ({ useIsAdmin: () => false }))
vi.mock('../../hooks/useWarmGameFunctions', () => ({ useWarmGameFunctions: () => {} }))
vi.mock('../../hooks/useChronicleBatches', () => ({ useChronicleBatches: () => ({ sent: () => {} }) }))
vi.mock('../../hooks/useTrafficStats', () => ({ useTrafficStats: () => '' }))
vi.mock('../../components/ChatPanel', () => ({ ChatPanel: () => null }))
vi.mock('../../lib/chatApi', () => ({ CHAT_PAGE_SIZE: 50, isChatEnabled: async () => false, formatUnreadBadge: () => '', getChatDisplayNames: vi.fn(), listChatMessages: vi.fn(), listOlderChatMessages: vi.fn() }))
vi.mock('../../lib/gameStateCache', () => ({
  loadCachedGameState: async () => null,
  saveCachedGameState: async (gameId: string, _user: string, _version: number, state: { gameId: string }) => {
    api.cached.push({ gameId, stateGameId: state.gameId })
  },
}))
vi.mock('../../games/ui', () => ({ useGameUi: () => ({ layout: 'fullWindow', View: ({ state }: { state: { gameId: string } }) => <p>Board of {state.gameId}</p> }) }))
vi.mock('../../lib/gameApi', () => ({
  getGameByRoomCode: async (roomCode: string) => room(roomCode),
  listPlayers: async (gameId: string) => seats(gameId),
  getGameState: (gameId: string) => api.read(gameId),
  getGameStateRedacted: (gameId: string) => api.read(gameId),
  deriveBaseFromView: (state: unknown) => state,
  listMyGames: async () => [],
  subscribeToGame: () => () => {},
  subscribeToGameState: () => () => {},
  subscribeToPlayers: () => () => {},
}))

function room(roomCode: string): GameRow {
  return {
    id: `game-${roomCode}`, room_code: roomCode, name: `Room ${roomCode}`, game_type: 'unique-pick', play_mode: 'live', status: 'active', min_players: 2, max_players: 6,
    created_by: 'host', created_at: '', updated_at: '', settings: { ruleEnforcementEnabled: true } as GameRow['settings'], config_version: 1, visibility: 'private',
  }
}

function seats(gameId: string): PlayerRow[] {
  return ['Alice', 'Bob'].map((name, i) => ({ id: `${gameId}-p${i}`, game_id: gameId, user_id: i === 0 ? 'host' : 'guest', display_name: name, avatar_url: null, seat_index: i, color: '#e11d48', is_active: true, joined_at: '', ready_for_version: 1 }))
}

function snapshot(gameId: string, version: number): Snapshot {
  const players = seats(gameId).map((p) => ({ id: p.id, authUserId: p.user_id, displayName: p.display_name, color: p.color }))
  return { state: createNewGame({ gameId, gameType: 'unique-pick', playMode: 'live', players }), version }
}

const { GamePage } = await import('../GamePage')

afterEach(cleanup)
beforeEach(() => {
  api.cached = []
})

const show = () =>
  render(
    <MemoryRouter initialEntries={['/game/ONE']}>
      <Link to="/game/TWO">Go to TWO</Link>
      <Routes>
        <Route path="/game/:roomCode" element={<GamePage />} />
      </Routes>
    </MemoryRouter>,
  )

describe('loading a room', () => {
  it('never shows or caches the last room\'s game as the next one\'s', async () => {
    // TWO's state never arrives, so whatever is on screen for it is a leftover.
    api.read = (gameId) => (gameId === 'game-ONE' ? Promise.resolve(snapshot(gameId, 7)) : new Promise(() => {}))
    show()
    await screen.findByText('Board of game-ONE')
    fireEvent.click(screen.getByText('Go to TWO'))
    await screen.findByText('Setting up the game…')
    expect(screen.getByRole('heading', { name: 'Room TWO' })).toBeInTheDocument()
    expect(screen.queryByText('Board of game-ONE')).toBeNull()
    expect(api.cached.length).toBeGreaterThan(0)
    expect(api.cached.filter((c) => c.gameId !== c.stateGameId)).toEqual([])
  })

  it('says when the game could not be loaded, and loads it on "Try again"', async () => {
    api.read = async () => null
    show()
    await screen.findByText("The game couldn't be loaded.")
    api.read = async (gameId) => snapshot(gameId, 1)
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    await waitFor(() => expect(screen.getByText('Board of game-ONE')).toBeInTheDocument())
    expect(screen.queryByText("The game couldn't be loaded.")).toBeNull()
  })
})
