// @vitest-environment node
//
// The client half of the view push (gameApi.ts's subscribeToGameState with a
// `pushUserId`): a pushed view-delta is applied without any request, a ping
// it already answered costs nothing, and anything the push didn't deliver —
// a lost push, one that can't be applied — is fetched from get-game-state as
// before. The server half is pinned in src/test/__tests__/viewPush.test.ts.
//
// As in subscribeToGameState.test.ts, Realtime itself isn't modeled (no
// socket in a Node test): `client.channel()` is stubbed to capture the
// handlers, and the test delivers what the real Edge Functions broadcast
// (the stack records it) and the game_state_meta ping by hand. Everything
// downstream — applying, the fallback fetch's real round trip — is the real
// code.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { RealtimeChannel, SupabaseClient } from '@supabase/supabase-js'
import { viewOf, type GameState } from '@game-platform/sdk'
import { decompressGameStateFromStorage, type StoredGameState } from '../gameStateCompression.ts'
import { viewPushTopic } from '../viewPush.ts'
import type { GameStateSnapshot } from '../gameApi.ts'

let currentClient: SupabaseClient
vi.mock('../supabase', () => ({
  get supabase() {
    return currentClient
  },
}))

const { subscribeToGameState, getGameStateRedacted, VIEW_PUSH_GRACE_MS } = await import('../gameApi.ts')
const { createProductionStack } = await import('../../test/supabaseStack/index.ts')
const { testGameRow, testGameSettings, testPlayers } = await import('../../test/supabaseStack/sampleGame.ts')
const { HAND_GAME_TYPE, nextHandAction, registerHandGame } = await import('../../../packages/sdk/src/__tests__/handGame.ts')
type ProductionStack = Awaited<ReturnType<typeof createProductionStack>>
type HandState = Parameters<typeof nextHandAction>[0]

registerHandGame()

const GAME_ID = '3f1c2d4e-0000-4000-8000-0000000071e3'
const USERS = ['auth-user-a', 'auth-user-b', 'auth-user-c']
const BOB = USERS[1]
const PLAYERS = testPlayers(
  GAME_ID,
  USERS.map((userId, i) => ({ id: `seat-${i}`, userId, name: `Player ${i}` })),
)
const userOf = (seat: string) => USERS[Number(seat.split('-')[1])]

/** Captures each stubbed channel's handlers by name, and reports it SUBSCRIBED. */
function stubChannels(client: SupabaseClient) {
  const handlers = new Map<string, (payload: unknown) => void>()
  const channelSpy = vi.spyOn(client, 'channel').mockImplementation(((name: string) => {
    const fake = {
      on: (_kind: string, _filter: unknown, cb: (payload: unknown) => void) => {
        handlers.set(name, cb)
        return fake
      },
      subscribe: (cb?: (status: string) => void) => {
        cb?.('SUBSCRIBED')
        return fake
      },
    }
    return fake as unknown as RealtimeChannel
  }) as SupabaseClient['channel'])
  const removeSpy = vi.spyOn(client, 'removeChannel').mockResolvedValue('ok')
  return {
    ping: (version: number) => handlers.get(`game_state:${GAME_ID}`)?.({ new: { version } }),
    push: (payload: unknown) => handlers.get(viewPushTopic(GAME_ID, BOB))?.({ event: 'view-delta', payload }),
    restore: () => {
      channelSpy.mockRestore()
      removeSpy.mockRestore()
    },
  }
}

async function flush(): Promise<void> {
  for (let i = 0; i < 20; i++) await new Promise((resolve) => setTimeout(resolve, 0))
}

describe('subscribeToGameState with the view push', () => {
  let stack: ProductionStack
  beforeEach(async () => {
    stack = await createProductionStack()
  })
  afterEach(() => {
    stack.dispose()
  })

  async function trueState(): Promise<GameState> {
    return decompressGameStateFromStorage(stack.db.table<{ state: StoredGameState }>('game_state')[0].state)
  }
  async function move(): Promise<{ version: number; pushToBob: unknown }> {
    const action = nextHandAction((await trueState()) as HandState)!
    stack.broadcasts.length = 0
    const result = await stack.applyAction(userOf(action.playerId), GAME_ID, action)
    if (!result.ok) throw new Error(result.error)
    return { version: result.version, pushToBob: stack.broadcasts.find((m) => m.topic === viewPushTopic(GAME_ID, BOB))!.payload }
  }
  const gameStateReads = () => stack.requests.filter((r) => r.includes('/functions/v1/get-game-state')).length

  it('applies pushes without fetching, and fetches only what the push did not deliver', async () => {
    const game = testGameRow({ id: GAME_ID, createdBy: USERS[0], playerCount: PLAYERS.length, status: 'lobby', gameType: HAND_GAME_TYPE, settings: testGameSettings({ rulesVersion: 1, hiddenInformationEnabled: true }) })
    for (const userId of USERS) stack.addUser(userId)
    stack.db.seed('games', game as unknown as Record<string, unknown>)
    for (const player of PLAYERS) stack.db.seed('players', player as unknown as Record<string, unknown>)
    expect(await stack.startGame(USERS[0], GAME_ID)).toMatchObject({ ok: true })

    currentClient = stack.clientFor(BOB)
    await move()
    let applied: GameStateSnapshot = (await getGameStateRedacted(GAME_ID))!
    const changes: GameStateSnapshot[] = []
    const channels = stubChannels(currentClient)
    const unsubscribe = subscribeToGameState(
      GAME_ID,
      (snapshot) => {
        changes.push(snapshot)
        if (snapshot.version > applied.version) applied = snapshot
      },
      true,
      () => applied.version,
      () => applied.base ?? applied.state,
      () => null,
      BOB,
    )
    try {
      // 1. A push arrives: applied with no request, and lands on Bob's exact view.
      const reads = gameStateReads()
      const first = await move()
      channels.push(first.pushToBob)
      expect(applied.version).toBe(first.version)
      const { actionHistory, ...view } = applied.state
      expect(view).toEqual(viewOf(await trueState(), 'seat-1'))
      expect(actionHistory).toHaveLength((await trueState()).actionHistory.length)
      // Its ping, after the push, costs nothing either — now or after the grace period.
      channels.ping(first.version)
      await new Promise((resolve) => setTimeout(resolve, VIEW_PUSH_GRACE_MS + 50))
      await flush()
      expect(gameStateReads()).toBe(reads)

      // 2. A ping whose push never comes: nothing at once, a fetch after the grace period.
      const lost = await move()
      channels.ping(lost.version)
      await flush()
      expect(gameStateReads()).toBe(reads)
      await new Promise((resolve) => setTimeout(resolve, VIEW_PUSH_GRACE_MS + 50))
      await flush()
      expect(gameStateReads()).toBe(reads + 1)
      expect(applied.version).toBe(lost.version)

      // 3. A push that doesn't fit what Bob holds (here: from a cursor he's past) is fetched at once.
      const third = await move()
      channels.push({ ...(third.pushToBob as object), from: 0 })
      await flush()
      expect(gameStateReads()).toBe(reads + 2)
      expect(applied.version).toBe(third.version)
      const now = await trueState()
      const { actionHistory: _log, ...latest } = applied.state
      void _log
      expect(latest).toEqual(viewOf(now, 'seat-1'))
      expect(changes.length).toBeGreaterThanOrEqual(3)
    } finally {
      unsubscribe()
      channels.restore()
    }
  })
})
