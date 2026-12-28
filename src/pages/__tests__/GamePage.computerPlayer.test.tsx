// A computer player at a hotseat table, on the game screen: the owner's page
// makes its moves, the screen stays with the person, nobody is handed the
// device for it, and an Undo goes back past what it answered.

import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { applyAction, createNewGame, currentActorId, resolveHistory, type Action, type GameState } from '@game-platform/sdk'
import { NEW_ROOM_OPTIONS } from '@game-platform/seven-ages/rules'
import { simplestMove, testRandom } from '@game-platform/seven-ages/testing'
import type { ReactNode } from 'react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { GameRow, PlayerRow } from '../../lib/dbTypes'

const api = vi.hoisted(() => ({ owner: 'host', state: null as unknown, version: 1, skipGate: true, slow: 0 }))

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
type ViewProps = { state: GameState; myPlayerId: string | null; onAction: (a: Action) => void; platform: { notices: ReactNode; undo?: (() => void) | null; history?: ReactNode } }
vi.mock('../../games/ui', () => ({
  useGameUi: () => ({
    layout: 'fullWindow',
    View: ({ state, myPlayerId, onAction, platform }: ViewProps) => (
      <div>
        <p>Seen by {myPlayerId}</p>
        {platform.notices}
        {platform.history}
        <button disabled={currentActorId(state) !== 'p0'} onClick={() => onAction(simplestMove(state as never) as Action)}>Move</button>
        <button disabled={!platform.undo} onClick={() => platform.undo!()}>Take back</button>
      </div>
    ),
  }),
}))
vi.mock('../../lib/gameApi', () => ({
  getGameByRoomCode: async () => room(),
  listPlayers: async () => seats,
  getGameState: async () => ({ state: api.state, version: api.version }),
  writeGameState: async (_id: string, state: unknown, expected: number) => {
    if (api.slow) await new Promise((resolve) => setTimeout(resolve, api.slow))
    // As the server does: a write based on an older version is refused.
    if (expected !== api.version) return false
    api.state = state
    api.version += 1
    return true
  },
  deriveBaseFromView: (state: unknown) => state,
  listMyGames: async () => [],
  subscribeToGame: () => () => {},
  subscribeToGameState: () => () => {},
  subscribeToPlayers: () => () => {},
}))

const seats: PlayerRow[] = ['Alice', 'Computer'].map((name, i) => ({ id: `p${i}`, game_id: 'game', user_id: 'host', display_name: name, avatar_url: null, seat_index: i, color: '#e11d48', is_active: true, joined_at: '', ready_for_version: 1 }))

function room(): GameRow {
  return {
    id: 'game', room_code: 'ONE', name: 'Room ONE', game_type: 'seven-ages', play_mode: 'hotseat', status: 'active', min_players: 2, max_players: 2,
    created_by: api.owner, created_at: '', updated_at: '', settings: { ruleEnforcementEnabled: false, skipHotseatPassGate: api.skipGate, gameOptions: NEW_ROOM_OPTIONS, computerPlayers: ['p1'] } as unknown as GameRow['settings'], config_version: 1, visibility: 'private',
  }
}

const { GamePage } = await import('../GamePage')

afterEach(cleanup)
beforeEach(() => {
  localStorage.clear()
  Object.assign(api, { owner: 'host', version: 1, skipGate: true, slow: 0 })
  api.state = createNewGame({ gameId: 'game', gameType: 'seven-ages', playMode: 'hotseat', options: NEW_ROOM_OPTIONS, setupRandom: testRandom(2), players: seats.map((p) => ({ id: p.id, authUserId: p.user_id, displayName: p.display_name, color: p.color })) })
})

const show = () =>
  render(
    <MemoryRouter initialEntries={['/game/ONE']}>
      <Routes>
        <Route path="/game/:roomCode" element={<GamePage />} />
      </Routes>
    </MemoryRouter>,
  )

const state = () => api.state as GameState
const effective = () => resolveHistory(state().actionHistory).effective
const movers = () => effective().map((e) => e.action.playerId)
/** Alice's go, however many moves the computer has to make first. */
const alicesGo = () => waitFor(() => expect(screen.getByRole('button', { name: 'Move' })).toBeEnabled(), { timeout: 15_000 })

describe('a computer player on the game screen', () => {
  it('moves by itself while the screen stays with the person, and an Undo takes its answer back too', { timeout: 60_000 }, async () => {
    show()
    await alicesGo()
    for (let i = 0; i < 6 && !(movers().includes('p0') && movers().at(-1) === 'p1'); i++) {
      fireEvent.click(screen.getByRole('button', { name: 'Move' }))
      const before = state().actionHistory.length
      await waitFor(() => expect(state().actionHistory.length).toBeGreaterThan(before))
      await alicesGo()
      expect(screen.getByText('Seen by p0')).toBeInTheDocument()
    }
    const played = movers()
    expect(played.at(-1)).toBe('p1')
    const answers = effective()
    const lastOwn = played.lastIndexOf('p0')
    fireEvent.click(screen.getByRole('button', { name: 'Take back' }))
    await waitFor(() => expect(movers()).toEqual(played.slice(0, lastOwn)))
    // It is Alice's go again, so nothing is played over what was taken back.
    expect(currentActorId(state())).toBe('p0')

    // One Redo brings back her move and the very answers it got, not new ones.
    fireEvent.click(screen.getByRole('button', { name: 'Redo' }))
    await waitFor(() => expect(movers()).toEqual(played), { timeout: 15_000 })
    expect(effective()).toEqual(answers)
    expect(resolveHistory(state().actionHistory).canRedo).toBe(false)
  })

  it('chooses its actions while the person is still choosing, and keeps them through an Undo and a Redo', { timeout: 60_000 }, async () => {
    const waiting = () => {
      const { step } = (state() as unknown as { game: { step: { kind: string; waiting?: string[] } } }).game
      return step.kind === 'markers' ? step.waiting : null
    }
    let draw = 0
    while (waiting()?.length !== 2) {
      const next = applyAction(state(), simplestMove(state() as never) as Action, { random: () => (draw = (draw * 1103515245 + 12345) % 2 ** 32) })
      if (!next.ok) throw new Error(next.error)
      api.state = next.state
    }
    show()
    // Nobody has pressed anything.
    await waitFor(() => expect(waiting()).toEqual(['p0']), { timeout: 15_000 })
    expect(screen.getByText('Seen by p0')).toBeInTheDocument()
    expect(screen.queryByText(/is playing/)).not.toBeInTheDocument()
    const chosen = effective().length
    fireEvent.click(await screen.findByRole('button', { name: 'Move' }))
    await waitFor(() => expect(effective().length).toBeGreaterThan(chosen))
    await alicesGo()
    const played = effective()
    fireEvent.click(screen.getByRole('button', { name: 'Take back' }))
    await waitFor(() => expect(effective().length).toBeLessThan(played.length))
    await new Promise((resolve) => setTimeout(resolve, 1000))
    expect(resolveHistory(state().actionHistory).canRedo).toBe(true)
  })

  it('takes an Undo pressed while the computer’s own choice is being sent after that choice', { timeout: 60_000 }, async () => {
    const waiting = () => {
      const { step } = (state() as unknown as { game: { step: { kind: string; waiting?: string[] } } }).game
      return step.kind === 'markers' ? (step.waiting ?? []) : []
    }
    let draw = 0
    while (!(waiting().length === 2 && movers().includes('p0'))) {
      const next = applyAction(state(), simplestMove(state() as never) as Action, { random: () => (draw = (draw * 1103515245 + 12345) % 2 ** 32) })
      if (!next.ok) throw new Error(next.error)
      api.state = next.state
    }
    const played = movers()
    api.slow = 500
    show()
    await screen.findByText('Sending…', {}, { timeout: 15_000 })
    fireEvent.click(screen.getByRole('button', { name: 'Take back' }))
    await waitFor(() => expect(movers()).toEqual(played.slice(0, played.lastIndexOf('p0'))), { timeout: 10_000 })
    expect(state().actionHistory.filter((x) => x.action.type === 'PLACE_MARKERS').at(-1)?.action.playerId).toBe('p1')
    expect(screen.queryByText(/moved on since/)).not.toBeInTheDocument()
  })

  it('asks for the device to be passed only to people', { timeout: 60_000 }, async () => {
    api.skipGate = false
    show()
    expect(await screen.findByText('Pass the device to', {}, { timeout: 15_000 })).toBeInTheDocument()
    expect(currentActorId(state())).toBe('p0')
    expect(screen.getByText('Alice')).toBeInTheDocument()
  })

  it('waits for the owner’s page on anyone else’s', { timeout: 60_000 }, async () => {
    let s = state()
    if (currentActorId(s) === 'p0') {
      show()
      await alicesGo()
      fireEvent.click(screen.getByRole('button', { name: 'Move' }))
      await waitFor(() => expect(state().actionHistory.length).toBeGreaterThan(0))
      cleanup()
      s = state()
    }
    api.owner = 'someone-else'
    show()
    await screen.findByText(/Seen by/)
    await new Promise((resolve) => setTimeout(resolve, 1500))
    expect(state().actionHistory.length).toBe(s.actionHistory.length)
  })
})
