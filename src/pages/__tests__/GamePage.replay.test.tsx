// "Best move" on the game screen: a turn played again on the side
// (src/hooks/useReplay.ts) while the game itself waits, then kept, left, or
// gone on from.

import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { createNewGame, resolveHistory, type Action, type GameState } from '@game-platform/sdk'
import { NEW_ROOM_OPTIONS } from '@game-platform/seven-ages/rules'
import { chooseMove } from '@game-platform/seven-ages/ai'
import { testRandom } from '@game-platform/seven-ages/testing'
import type { PlatformSlots } from '@game-platform/sdk/ui'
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
vi.mock('../../lib/moveReports', () => ({ saveMoveReport: vi.fn(async () => ({ ok: true })) }))
vi.mock('../../lib/chatApi', () => ({ CHAT_PAGE_SIZE: 50, isChatEnabled: async () => false, formatUnreadBadge: () => '', getChatDisplayNames: vi.fn(), listChatMessages: vi.fn(), listOlderChatMessages: vi.fn() }))
vi.mock('../../lib/gameStateCache', () => ({ loadCachedGameState: async () => null, saveCachedGameState: async () => {} }))
type ViewProps = { state: GameState; myPlayerId: string | null; onAction: (a: Action) => void; platform: Pick<PlatformSlots, 'startReplay' | 'replay'> }
vi.mock('../../games/ui', () => ({
  useGameUi: () => ({
    layout: 'fullWindow',
    View: ({ state, myPlayerId, onAction, platform: { startReplay, replay } }: ViewProps) => {
      const start = (from: number, playerId: string) => void startReplay!({ from, playerId, notes: { best: 'replayed' }, done: (_before, _now, moves) => moves.filter((x) => x.action.playerId === playerId).length >= 2 })
      const lastOf = (id: string) => state.actionHistory.findLastIndex((x) => x.action.playerId === id)
      return (
        <div>
          <p>Seen by {myPlayerId}, {replay ? 'aside' : 'live'}</p>
          <button disabled={!state.pendingPlayerIds.includes(myPlayerId!)} onClick={() => onAction(chooseMove(state as never, myPlayerId!) as Action)}>Move</button>
          {startReplay && <button onClick={() => start(lastOf('p0'), 'p0')}>Replay mine</button>}
          {startReplay && <button onClick={() => start(lastOf('p1'), 'p1')}>Replay theirs</button>}
          {replay && (
            <>
              <p>{replay.done ? 'done' : 'under way'}, takes back {replay.takesBack}, {replay.moves.length} made</p>
              <button disabled={!replay.undo} onClick={() => replay.undo!()}>Undo aside</button>
              <button onClick={() => void replay.save('Better.')}>Save</button>
              <button onClick={() => replay.playOn!()}>Go on</button>
              <button onClick={replay.leave}>Leave</button>
            </>
          )}
        </div>
      )
    },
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
const { saveMoveReport } = await import('../../lib/moveReports')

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
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }))
const ready = () => waitFor(() => expect(screen.getByRole('button', { name: 'Move' })).toBeEnabled(), { timeout: 15_000 })

/** The live game a few moves in, Alice to play. */
async function begun() {
  show()
  await ready()
  for (let i = 0; i < 8 && !(effective().some((x) => x.action.playerId === 'p0') && effective().at(-1)?.action.playerId === 'p1'); i++) {
    const before = state().actionHistory.length
    press('Move')
    await waitFor(() => expect(state().actionHistory.length).toBeGreaterThan(before))
    await ready()
  }
  // The computer player may still be choosing its actions beside Alice: only once it waits too does the game stand still.
  await waitFor(() => expect(state().pendingPlayerIds).toEqual(['p0']), { timeout: 15_000 })
  expect(effective().at(-1)?.action.playerId).toBe('p1')
}

/** Plays the seat's two moves on the side. */
async function playAside() {
  for (let i = 0; i < 2; i++) {
    await ready()
    press('Move')
  }
  await screen.findByText(/^done/)
}

describe('a turn played again on the side', () => {
  it('leaves the game alone, is saved with where it began, and is left again', { timeout: 60_000 }, async () => {
    await begun()
    const was = JSON.stringify(state())
    const from = state().actionHistory.findLastIndex((x) => x.action.playerId === 'p0')
    press('Replay mine')
    await screen.findByText('Seen by p0, aside')
    await playAside()
    press('Undo aside')
    await screen.findByText(/^under way/)
    await ready()
    press('Move')
    await screen.findByText(/^done/)
    // Long enough for a computer player's move in the game itself.
    await new Promise((resolve) => setTimeout(resolve, 1000))
    expect(JSON.stringify(state())).toBe(was)

    press('Save')
    await waitFor(() => expect(saveMoveReport).toHaveBeenCalled())
    const [gameId, , report, before, , moves] = vi.mocked(saveMoveReport).mock.calls[0]
    expect([gameId, before.gameId]).toEqual(['game', 'game'])
    expect(report).toEqual({ from, to: from - 1, comment: 'Better.', notes: { best: 'replayed' } })
    expect(before.actionHistory).toHaveLength(from)
    expect(moves!.filter((x) => x.action.playerId === 'p0')).toHaveLength(2)

    press('Leave')
    await screen.findByText('Seen by p0, live')
    expect(JSON.stringify(state())).toBe(was)
  })

  it('goes on in the game from there: back to where it began, then the moves made', { timeout: 60_000 }, async () => {
    await begun()
    const from = state().actionHistory.findLastIndex((x) => x.action.playerId === 'p0')
    const kept = resolveHistory(state().actionHistory.slice(0, from)).effective
    press('Replay mine')
    await screen.findByText('Seen by p0, aside')
    await playAside()
    expect(screen.getByText(new RegExp(`takes back ${effective().length - kept.length},`))).toBeInTheDocument()
    const length = state().actionHistory.length
    press('Go on')
    await screen.findByText('Seen by p0, live', {}, { timeout: 15_000 })
    expect(state().actionHistory[length].action.type).toBe('UNDO_ACTION')
    expect(state().actionHistory[length + 1].action.playerId).toBe('p0')
    expect(effective().slice(0, kept.length)).toEqual(kept)
  })

  it('plays a computer player’s seat by hand', { timeout: 60_000 }, async () => {
    await begun()
    press('Replay theirs')
    await screen.findByText('Seen by p1, aside')
    await ready()
    press('Move')
    await screen.findByText(/1 made|2 made/)
  })
})
