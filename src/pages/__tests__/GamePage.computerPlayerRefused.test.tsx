// A person's move while a computer player's own is on its way to the server
// (Lior, 29 Dec 2026: changing a Wild card's plan just as a computer opened a
// battle made the computer open it again, which the server refused), and a
// computer's move the server refuses or whose answer is lost. A made-up game, as it needs a move that
// draws random numbers, a choice of several players at once, and one a person
// may change at any time.

import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { applyAction, createNewGame, registerGame, type Action, type AnyGameDefinition, type GameState } from '@game-platform/sdk'
import type { ReactNode } from 'react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { GameRow, PlayerRow } from '../../lib/dbTypes'
import { isLateMove, LATE_MOVE_ERROR, type MovePosition } from '../../lib/movePosition'

type Sent = { type: string; playerId: string; ok: boolean }
const server = vi.hoisted(() => ({ state: null as unknown, version: 1, sent: [] as unknown[], delay: (_type: string): number => 100, refuse: (_type: string): string | null => null, lose: (_type: string): boolean => false, before: (_type: string): void => {} }))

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
vi.mock('../../games/computerPlayers', () => ({
  hasComputerPlayer: () => true,
  loadComputerPlayer: async () => ({
    choose: (state: GameState, playerId: string) => ({ type: state.phase === 'open' ? 'OPEN' : 'COMMIT', playerId }),
  }),
}))
type ViewProps = { onAction: (a: Action) => void; platform: { notices: ReactNode } }
vi.mock('../../games/ui', () => ({
  useGameUi: () => ({
    layout: 'fullWindow',
    View: ({ onAction, platform }: ViewProps) => (
      <div>
        {platform.notices}
        <button onClick={() => onAction({ type: 'PLAN', playerId: 'p0' } as Action)}>Plan</button>
      </div>
    ),
  }),
}))
vi.mock('../../lib/gameApi', () => ({
  getGameByRoomCode: async () => room,
  listPlayers: async () => seats,
  getGameState: async () => ({ state: server.state, version: server.version }),
  getGameStateRedacted: async () => ({ state: server.state, version: server.version }),
  applyActionEnforced: async (_id: string, action: Action, _previous: unknown, _replay: unknown, position?: MovePosition) => {
    server.before(action.type)
    // Read, checked and written in one go, then answered after a while.
    const late = isLateMove((server.state as GameState).actionHistory, position)
    const said = late ? LATE_MOVE_ERROR : server.refuse(action.type)
    const result = said ? { ok: false as const, error: said, conflict: late } : applyAction(server.state as GameState, action, { random: () => 7 })
    server.sent.push({ type: action.type, playerId: action.playerId, ok: result.ok })
    if (result.ok) Object.assign(server, { state: result.state, version: server.version + 1 })
    const version = server.version
    await new Promise((resolve) => setTimeout(resolve, server.delay(action.type)))
    if (server.lose(action.type)) throw new Error('The connection was lost.')
    return result.ok ? { ok: true, state: result.state, version } : result
  },
  deriveBaseFromView: (state: unknown) => state,
  listMyGames: async () => [],
  subscribeToGame: () => () => {},
  subscribeToGameState: () => () => {},
  subscribeToPlayers: () => () => {},
}))

/** p1 opens, which draws a number; then p1 and p2 commit, each without waiting for the other; then it is p0's go. PLAN is p0's at any time. */
const GAME = {
  id: 'open-and-commit', rulesVersion: 1, title: 'Open and commit', turnLabel: 'Turn', minPlayers: 3, maxPlayers: 3,
  defaultOptions: {}, normalizeOptions: () => ({}), describeOptions: () => '',
  setup: (lobby: GameState) => ({ ...lobby, status: 'active', phase: 'open', turn: 1, turnOrder: ['p0', 'p1', 'p2'], activePlayerId: 'p1', pendingPlayerIds: ['p1'], winnerPlayerIds: [], game: {} }),
  applyAction: (state: GameState, action: Action, random: { int(min: number, max: number): number }) => {
    if (action.type === 'PLAN') return { ok: true, state }
    if (action.type !== (state.phase === 'open' ? 'OPEN' : 'COMMIT') || !state.pendingPlayerIds.includes(action.playerId!)) return { ok: false, error: 'Not now.' }
    if (action.type === 'OPEN') {
      random.int(1, 6)
      return { ok: true, state: { ...state, phase: 'commit', pendingPlayerIds: ['p1', 'p2'] } }
    }
    const pendingPlayerIds = state.pendingPlayerIds.filter((id) => id !== action.playerId)
    return { ok: true, state: pendingPlayerIds.length ? { ...state, pendingPlayerIds } : { ...state, phase: 'rest', pendingPlayerIds: ['p0'] } }
  },
  onPlayerEliminated: (state: GameState) => state, nextForcedAction: () => null, redactGame: (state: GameState) => state.game, isActionSecret: () => false,
  describeAction: (action: Action) => ({ message: action.type }), describePhase: () => '',
} as unknown as AnyGameDefinition
registerGame(GAME)

const seats: PlayerRow[] = ['Alice', 'Computer', 'Computer 2'].map((name, i) => ({ id: `p${i}`, game_id: 'game', user_id: 'host', display_name: name, avatar_url: null, seat_index: i, color: '#e11d48', is_active: true, joined_at: '', ready_for_version: 1 }))
const room = {
  id: 'game', room_code: 'ONE', name: 'Room ONE', game_type: GAME.id, play_mode: 'hotseat', status: 'active', min_players: 3, max_players: 3,
  created_by: 'host', created_at: '', updated_at: '', settings: { ruleEnforcementEnabled: true, skipHotseatPassGate: true, computerPlayers: ['p1', 'p2'] } as unknown as GameRow['settings'], config_version: 1, visibility: 'private',
} as GameRow

const { GamePage } = await import('../GamePage')

afterEach(cleanup)
beforeEach(() => {
  localStorage.clear()
  Object.assign(server, { version: 1, sent: [], delay: () => 100, refuse: () => null, lose: () => false, before: () => {} })
  server.state = createNewGame({ gameId: 'game', gameType: GAME.id, playMode: 'hotseat', options: {}, players: seats.map((p) => ({ id: p.id, authUserId: p.user_id, displayName: p.display_name, color: p.color })) })
})

const show = () =>
  render(
    <MemoryRouter initialEntries={['/game/ONE']}>
      <Routes>
        <Route path="/game/:roomCode" element={<GamePage />} />
      </Routes>
    </MemoryRouter>,
  )
const sent = () => server.sent as Sent[]
const phase = () => (server.state as GameState).phase
const plan = () => fireEvent.click(screen.getByRole('button', { name: 'Plan' }))
const pass = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
const opened = () => waitFor(() => expect(sent().some((s) => s.type === 'OPEN')).toBe(true), { timeout: 5000 })
const rested = () => waitFor(() => expect(phase()).toBe('rest'), { timeout: 10_000 })

describe('a computer player whose move is on its way, or refused', () => {
  it('does not send its move a second time when a person moves meanwhile', { timeout: 30_000 }, async () => {
    server.delay = (type) => (type === 'PLAN' ? 1500 : 400)
    show()
    await opened()
    await pass(100)
    plan()
    await pass(900)
    plan()
    await rested()
    await waitFor(() => expect(sent().filter((s) => s.type === 'PLAN')).toHaveLength(2), { timeout: 5000 })
    expect(sent().filter((s) => !s.ok)).toEqual([])
    expect(sent().filter((s) => s.type === 'OPEN')).toHaveLength(1)
  })

  it.each(['OPEN', 'COMMIT'])('tries again by itself after a refused %s', { timeout: 30_000 }, async (type) => {
    let refusals = 1
    server.refuse = (sending) => (sending === type && refusals-- > 0 ? 'Not now.' : null)
    show()
    await opened()
    await rested()
    expect(sent().filter((s) => !s.ok).map((s) => s.type)).toContain(type)
    await waitFor(() => expect(screen.queryByText('Not now.')).not.toBeInTheDocument())
  })

  it.each(['OPEN', 'COMMIT'])('says nothing and goes on when another device had already made its %s', { timeout: 30_000 }, async (type) => {
    let others = 1
    server.before = (sending) => {
      if (sending !== type || others-- <= 0) return
      const made = applyAction(server.state as GameState, { type, playerId: 'p1' } as unknown as Action, { random: () => 7 })
      if (made.ok) Object.assign(server, { state: made.state, version: server.version + 1 })
    }
    show()
    await waitFor(() => expect(sent().some((s) => !s.ok)).toBe(true), { timeout: 5000 })
    await pass(200)
    expect(screen.queryByText(LATE_MOVE_ERROR)).not.toBeInTheDocument()
    await rested()
    expect(sent().filter((s) => !s.ok)).toHaveLength(1)
    expect((server.state as GameState).actionHistory).toHaveLength(3)
  })

  it('goes on after an answer that got lost though the move was saved', { timeout: 30_000 }, async () => {
    let lost = 1
    server.lose = (type) => type === 'OPEN' && lost-- > 0
    show()
    await rested()
    expect(sent().filter((s) => s.type === 'OPEN')).toHaveLength(1)
  })
})
