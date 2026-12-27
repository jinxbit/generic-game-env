// Newer rules for a running game, on the game screen: the banner the room's
// owner sees, ignoring it, and changing the version from the room menu — on
// the client-trusted path, where the page runs and writes the change itself.

import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { applyAction, createNewGame, type GameState } from '@game-platform/sdk'
import type { ReactNode } from 'react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { GameRow, PlayerRow } from '../../lib/dbTypes'

const api = vi.hoisted(() => ({ owner: 'host', state: null as unknown, settings: {}, written: vi.fn() }))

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
vi.mock('../../lib/gameStateCache', () => ({ loadCachedGameState: async () => null, saveCachedGameState: async () => {} }))
vi.mock('../../games/ui', () => ({ useGameUi: () => ({ layout: 'fullWindow', View: ({ platform }: { platform: { menu: ReactNode; notices: ReactNode; log: ReactNode; undoFrom?: ((i: number) => void) | null } }) => <div><p>Board</p>{platform.menu}{platform.notices}{platform.log}{platform.undoFrom && <button onClick={() => platform.undoFrom!(0)}>Undo from the first move</button>}</div> }) }))
vi.mock('../../lib/gameApi', () => ({
  getGameByRoomCode: async () => room(),
  listPlayers: async () => seats,
  getGameState: async () => ({ state: api.state, version: 1 }),
  getGameStateRedacted: async () => ({ state: api.state, version: 1 }),
  writeGameState: async (_id: string, state: unknown) => {
    api.written(state)
    return true
  },
  deriveBaseFromView: (state: unknown) => state,
  listMyGames: async () => [],
  subscribeToGame: () => () => {},
  subscribeToGameState: () => () => {},
  subscribeToPlayers: () => () => {},
}))

const seats: PlayerRow[] = ['Alice', 'Bob', 'Cem'].map((name, i) => ({ id: `p${i}`, game_id: 'game', user_id: `${i === 0 ? 'host' : `guest${i}`}`, display_name: name, avatar_url: null, seat_index: i, color: '#e11d48', is_active: true, joined_at: '', ready_for_version: 1 }))

function room(): GameRow {
  return {
    id: 'game', room_code: 'ONE', name: 'Room ONE', game_type: 'shark', play_mode: 'live', status: 'active', min_players: 3, max_players: 6,
    created_by: api.owner, created_at: '', updated_at: '', settings: { ruleEnforcementEnabled: false, rulesVersion: 1, ...api.settings } as GameRow['settings'], config_version: 1, visibility: 'private',
  }
}

const { GamePage } = await import('../GamePage')

afterEach(cleanup)
beforeEach(() => {
  localStorage.clear()
  api.owner = 'host'
  api.settings = {}
  api.written.mockClear()
  api.state = createNewGame({ gameId: 'game', gameType: 'shark', rulesVersion: 1, playMode: 'live', players: seats.map((p) => ({ id: p.id, authUserId: p.user_id, displayName: p.display_name, color: p.color })) })
})

const show = async () => {
  const page = render(
    <MemoryRouter initialEntries={['/game/ONE']}>
      <Routes>
        <Route path="/game/:roomCode" element={<GamePage />} />
      </Routes>
    </MemoryRouter>,
  )
  await screen.findByText('Board')
  return page
}

describe('newer rules on the game screen', () => {
  it('are applied from the banner, as an entry of the log', async () => {
    await show()
    expect(screen.getByText(/new rules: version 2/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }))
    await waitFor(() => expect(screen.queryByText(/new rules: version 2/)).toBeNull())
    const written = api.written.mock.calls[0][0] as GameState
    expect(written).toMatchObject({ rulesVersion: 2, startRulesVersion: 1 })
    expect(written.actionHistory.map((e) => e.action)).toEqual([{ type: 'CHANGE_RULES', playerId: 'p0', rulesVersion: 2 }])
    expect(await screen.findByText(/moved the game to rules version 2/)).toBeInTheDocument()
  })

  it('stay ignored on the next visit, and can still be applied from the menu', async () => {
    const page = await show()
    fireEvent.click(screen.getByRole('button', { name: 'Ignore' }))
    expect(screen.queryByLabelText('Rules update')).toBeNull()
    page.unmount()
    await show()
    expect(screen.queryByLabelText('Rules update')).toBeNull()
    fireEvent.click(screen.getByTitle('Menu'))
    fireEvent.click(screen.getByRole('menuitem', { name: 'Change rules version (now 1)' }))
    fireEvent.click(screen.getByRole('button', { name: 'Apply version 2' }))
    await waitFor(() => expect(api.written).toHaveBeenCalled())
  })

  it('are only the owner’s to change', async () => {
    api.owner = 'guest1'
    await show()
    expect(screen.queryByLabelText('Rules update')).toBeNull()
    fireEvent.click(screen.getByTitle('Menu'))
    expect(screen.queryByRole('menuitem', { name: /Change rules version/ })).toBeNull()
  })

  it('that this page doesn’t have yet ask for a reload instead of a broken board', async () => {
    const state = api.state as GameState
    api.state = { ...state, rulesVersion: 99, startRulesVersion: 1, actionHistory: [{ turn: 1, timestamp: '', action: { type: 'CHANGE_RULES', playerId: 'p0', rulesVersion: 99 } }] }
    render(
      <MemoryRouter initialEntries={['/game/ONE']}>
        <Routes>
          <Route path="/game/:roomCode" element={<GamePage />} />
        </Routes>
      </MemoryRouter>,
    )
    expect(await screen.findByText(/plays by newer rules/)).toBeInTheDocument()
    expect(screen.queryByText('Board')).toBeNull()
  })
})

describe('an undo from the log', () => {
  it('asks first, and leaves a change of the rules to the owner', async () => {
    api.owner = 'guest1'
    api.state = (applyAction(api.state as GameState, { type: 'CHANGE_RULES', playerId: 'p1', rulesVersion: 2 }) as { state: GameState }).state
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false)
    await show()
    fireEvent.click(screen.getByRole('button', { name: 'Undo from the first move' }))
    expect(confirm).toHaveBeenCalledWith(expect.stringContaining('Undo the last move?'))
    expect(api.written).not.toHaveBeenCalled()

    confirm.mockReturnValue(true)
    fireEvent.click(screen.getByRole('button', { name: 'Undo from the first move' }))
    expect(await screen.findByText(/only the room owner or an admin can undo/)).toBeInTheDocument()
    expect(api.written).not.toHaveBeenCalled()
    confirm.mockRestore()
  })

  it('is not offered on a view cut short at a secret move: neither its length nor its count is the game’s', async () => {
    api.settings = { ruleEnforcementEnabled: true, hiddenInformationEnabled: true }
    api.state = (applyAction(api.state as GameState, { type: 'CHANGE_RULES', playerId: 'p0', rulesVersion: 2 }) as { state: GameState }).state
    await show()
    expect(screen.queryByRole('button', { name: 'Undo from the first move' })).toBeNull()
  })
})
