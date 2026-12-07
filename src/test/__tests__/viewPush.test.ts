// @vitest-environment node
//
// The view push (supabase/functions/_shared/gameEnforcement.ts's
// viewPushMessages): after every write to a hidden-information game, each
// seated user is sent their own view-delta on a private Broadcast topic, so
// their client needn't call get-game-state. Pinned here through the real Edge
// Functions:
//   - a client that only ever applies its pushes keeps an exact view and the
//     whole log, through undo and redo;
//   - every push is byte-for-byte what get-game-state would have answered that
//     user from the same cursor — so it carries nothing a pull wouldn't (the
//     secrecy argument), and goes only to that user's own topic;
//   - games without a view log push nothing.

import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { viewOf, type GameState } from '@game-platform/sdk'
import { decompressGameStateFromStorage, type StoredGameState } from '../../lib/gameStateCompression.ts'
import { applyViewLogResponse, type ViewLogResponse } from '../../lib/viewLogClient.ts'
import { VIEW_PUSH_EVENT, viewPushTopic } from '../../lib/viewPush.ts'
import { createProductionStack, type BroadcastMessage, type ProductionStack } from '../supabaseStack/index.ts'
import { testGameRow, testGameSettings, testPlayers } from '../supabaseStack/sampleGame.ts'
import { HAND_GAME_TYPE, nextHandAction, registerHandGame, type HandState } from '../../../packages/sdk/src/__tests__/handGame.ts'

registerHandGame()

const GAME_ID = '3f1c2d4e-0000-4000-8000-0000000071e2'
const USERS = ['auth-user-a', 'auth-user-b', 'auth-user-c', 'auth-user-d']
const PLAYERS = testPlayers(
  GAME_ID,
  USERS.map((userId, i) => ({ id: `seat-${i}`, userId, name: `Player ${i}` })),
)
const userOf = (seat: string) => USERS[Number(seat.split('-')[1])]

async function startRoom(stack: ProductionStack, hiddenInformationEnabled: boolean): Promise<void> {
  const game = testGameRow({ id: GAME_ID, createdBy: USERS[0], playerCount: PLAYERS.length, status: 'lobby', gameType: HAND_GAME_TYPE, settings: testGameSettings({ rulesVersion: 1, hiddenInformationEnabled }) })
  for (const userId of USERS) stack.addUser(userId)
  stack.db.seed('games', game as unknown as Record<string, unknown>)
  for (const player of PLAYERS) stack.db.seed('players', player as unknown as Record<string, unknown>)
  const started = await stack.startGame(USERS[0], GAME_ID)
  if (!started.ok) throw new Error(`start-game refused: ${started.error}`)
}

async function trueState(stack: ProductionStack): Promise<GameState> {
  return decompressGameStateFromStorage(stack.db.table<{ state: StoredGameState }>('game_state')[0].state)
}

describe('the view push', () => {
  let stack: ProductionStack
  beforeEach(async () => {
    stack = await createProductionStack()
  })
  afterEach(() => {
    stack.dispose()
  })

  it('keeps every player exact from pushes alone, each push equal to their own get-game-state answer', async () => {
    await startRoom(stack, true)
    const held = new Map<string, GameState>()
    let moves = 0
    for (;;) {
      if (moves === 6 || moves === 20) {
        for (const write of [() => stack.undoAction(USERS[0], GAME_ID), () => stack.redoAction(USERS[0], GAME_ID)]) {
          const before = (await trueState(stack)).actionHistory.length
          stack.broadcasts.length = 0
          expect(await write()).toMatchObject({ ok: true })
          await checkPushes(before)
        }
      }
      const action = nextHandAction((await trueState(stack)) as HandState)
      if (!action) break
      const before = (await trueState(stack)).actionHistory.length
      stack.broadcasts.length = 0
      const result = await stack.applyAction(userOf(action.playerId), GAME_ID, action)
      if (!result.ok) throw new Error(result.error)
      moves++
      await checkPushes(before)
    }
    expect((await trueState(stack)).status).toBe('completed')

    async function checkPushes(from: number): Promise<void> {
      const now = await trueState(stack)
      // One private message per seated user, on that user's own topic.
      expect(stack.broadcasts.map((m) => m.topic).sort()).toEqual(USERS.map((u) => viewPushTopic(GAME_ID, u)).sort())
      for (const message of stack.broadcasts) {
        expect(message).toMatchObject({ event: VIEW_PUSH_EVENT, private: true })
        const userId = message.topic.split(':')[2]
        const seat = PLAYERS.find((p) => p.user_id === userId)!.id
        // Exactly what this user's own pull from the same cursor returns.
        const pulled = await stack.rawInvoke(userId, 'get-game-state', { gameId: GAME_ID, protocol: 3, sinceActionIndex: from, viewLog: true })
        expect(message.payload).toEqual(pulled.body)
        // A client holding a view-log state applies it and lands on its exact view. (The
        // very first entry can't be applied: an empty log isn't recognisably a view-log
        // state, so a client cold-reads once — gameApi.ts falls back the same way.)
        const previous = held.get(seat)
        if (previous) {
          const applied = applyViewLogResponse(previous, message.payload as ViewLogResponse)
          if (!applied.ok) throw new Error(`${seat} could not apply its push: ${applied.reason}`)
          held.set(seat, applied.state)
        } else {
          const cold = await stack.rawInvoke(userId, 'get-game-state', { gameId: GAME_ID, protocol: 3 })
          const applied = applyViewLogResponse(null, cold.body as ViewLogResponse)
          if (!applied.ok) throw new Error(`${seat} could not cold-read: ${applied.reason}`)
          held.set(seat, applied.state)
        }
        const { actionHistory, ...view } = held.get(seat)!
        expect(view).toEqual(viewOf(now, seat))
        expect(actionHistory).toHaveLength(now.actionHistory.length)
      }
    }
  })

  it('sends nothing for a game without hidden information', async () => {
    await startRoom(stack, false)
    const action = nextHandAction((await trueState(stack)) as HandState)!
    const result = await stack.applyAction(userOf(action.playerId), GAME_ID, action)
    expect(result.ok).toBe(true)
    expect(stack.broadcasts).toEqual([] as BroadcastMessage[])
  })
})
