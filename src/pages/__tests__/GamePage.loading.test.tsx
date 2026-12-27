// The game screen around loading a room: going from one room to another never
// carries the first room's game along, and a state that can't be read says so
// and can be asked for again.

import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { createNewGame } from '@game-platform/sdk'
import type { ReactNode } from 'react'
import { Link, MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { GameRow, PlayerRow } from '../../lib/dbTypes'

type Snapshot = { state: ReturnType<typeof createNewGame>; version: number } | null
const api = vi.hoisted(() => ({ read: (async () => null) as (gameId: string) => Promise<unknown>, offline: false, history: (async () => null) as () => Promise<unknown>, cached: [] as { gameId: string; stateGameId: string }[] }))

vi.mock('../../hooks/useAuth', () => {
  const auth = { session: { user: { id: 'host' } }, loading: false }
  return { useAuth: () => auth }
})
vi.mock('../../hooks/useIsAdmin', () => ({ useIsAdmin: () => false }))
vi.mock('../../hooks/useWarmGameFunctions', () => ({ useWarmGameFunctions: () => {} }))
vi.mock('../../hooks/useChronicleBatches', () => ({ useChronicleBatches: () => ({ sent: () => {} }) }))
vi.mock('../../hooks/useTrafficStats', () => ({ useTrafficStats: () => '' }))
vi.mock('../../components/ChatPanel', () => ({ ChatPanel: () => null }))
vi.mock('../../lib/moveReports', () => ({ saveMoveReport: vi.fn() }))
vi.mock('../../lib/chatApi', () => ({ CHAT_PAGE_SIZE: 50, isChatEnabled: async () => false, formatUnreadBadge: () => '', getChatDisplayNames: vi.fn(), listChatMessages: vi.fn(), listOlderChatMessages: vi.fn() }))
vi.mock('../../lib/gameStateCache', () => ({
  loadCachedGameState: async () => null,
  saveCachedGameState: async (gameId: string, _user: string, _version: number, state: { gameId: string }) => {
    api.cached.push({ gameId, stateGameId: state.gameId })
  },
}))
vi.mock('../../games/ui', () => ({ useGameUi: () => ({ layout: 'fullWindow', View: ({ state, platform }: { state: { gameId: string }; platform: { menu: ReactNode; history: ReactNode; notices: ReactNode; reviewBanner: ReactNode } }) => <div><p>Board of {state.gameId}</p>{platform.menu}{platform.history}{platform.notices}{platform.reviewBanner}</div> }) }))
vi.mock('../../lib/gameApi', () => ({
  getGameByRoomCode: async (roomCode: string) => {
    if (api.offline) throw new Error('offline')
    return room(roomCode)
  },
  getViewLogHistory: () => api.history(),
  cancelGame: async () => {},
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
  api.offline = false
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
    await screen.findByText(/^The game couldn't be loaded\./)
    api.read = async (gameId) => snapshot(gameId, 1)
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    await waitFor(() => expect(screen.getByText('Board of game-ONE')).toBeInTheDocument())
    expect(screen.queryByText("The game couldn't be loaded.")).toBeNull()
  })

  it('can try again when the room itself could not be read', async () => {
    api.read = async (gameId) => snapshot(gameId, 1)
    api.offline = true
    show()
    const again = await screen.findByRole('button', { name: 'Try again' })
    api.offline = false
    fireEvent.click(again)
    expect(await screen.findByText('Board of game-ONE')).toBeInTheDocument()
  })

  it('shows a canceled room as canceled without waiting for Realtime', async () => {
    api.read = async (gameId) => snapshot(gameId, 1)
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    show()
    await screen.findByText('Board of game-ONE')
    fireEvent.click(screen.getByTitle('Menu'))
    fireEvent.click(screen.getByRole('menuitem', { name: 'Cancel room' }))
    expect(await screen.findByText(/This room was canceled/)).toBeInTheDocument()
  })
})

describe('history review of a game that hides information', () => {
  const entries = [{ action: { type: 'HIDDEN_ACTION', playerId: 'game-ONE-p0' }, turn: 1, timestamp: '', lines: [] }]
  const viewLogRead = async (gameId: string) => {
    const read = snapshot(gameId, 1)!
    return { ...read, state: { ...read.state, actionHistory: entries } }
  }

  it('says it is loading or failed, with the way out, where a full-window board would be black', async () => {
    api.read = viewLogRead
    let answer: (history: unknown) => void = () => {}
    api.history = () => new Promise((resolve) => (answer = resolve))
    show()
    await screen.findByText('Board of game-ONE')
    fireEvent.click(screen.getByRole('button', { name: 'Review history' }))
    expect(await screen.findByText('Loading the history…')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Back to live' })).toBeInTheDocument()

    answer(null)
    await screen.findByText("The history couldn't be loaded.")
    const { actionHistory: _log, ...genesisView } = snapshot('game-ONE', 1)!.state
    api.history = async () => ({ genesisView, entries })
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByText('Board of game-ONE')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Back to live' })).toBeInTheDocument()
  })

  it('does not offer a hot seat copy of a view that lacks what it hides', async () => {
    api.read = viewLogRead
    show()
    await screen.findByText('Board of game-ONE')
    fireEvent.click(screen.getByTitle('Menu'))
    expect(screen.getByRole('menuitem', { name: 'Duplicate as hot seat' })).toBeDisabled()
  })
})
