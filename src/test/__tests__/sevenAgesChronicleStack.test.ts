// @vitest-environment node
//
// 7 Ages' chronicle through the real Edge Functions, rule-enforced with
// hidden information on: a chapter the size and shape Claude actually writes
// (13 long scenes, a turn-0 anchor, scenes sharing events, a 7k notebook,
// invented char:/thread: ids, seat ids) goes through apply-action as the
// Chronicle tab posts it, and is stored whole.

import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { GameState } from '@game-platform/sdk'
import { parseChronicleReply } from '@game-platform/seven-ages/chronicle'
import type { GameData } from '@game-platform/seven-ages/rules'
import { simplestMove } from '@game-platform/seven-ages/testing'
import { decompressGameStateFromStorage, type StoredGameState } from '../../lib/gameStateCompression.ts'
import { createProductionStack, type ProductionStack } from '../supabaseStack/index.ts'
import { testGameRow, testGameSettings, testPlayers } from '../supabaseStack/sampleGame.ts'

const GAME_ID = '3f1c2d4e-0000-4000-8000-0000007a6e50'
const USERS = ['auth-user-a', 'auth-user-b', 'auth-user-c']
const PLAYERS = testPlayers(
  GAME_ID,
  USERS.map((userId, i) => ({ id: `seat-${i}`, userId, name: `Player ${i}` })),
)
const userOf = (seat: string) => USERS[Number(seat.split('-')[1])]

async function trueState(stack: ProductionStack): Promise<GameState<GameData>> {
  return (await decompressGameStateFromStorage(stack.db.table<{ state: StoredGameState }>('game_state')[0].state)) as GameState<GameData>
}

describe('7 Ages chronicle through the Edge Functions', () => {
  let stack: ProductionStack
  beforeEach(async () => {
    stack = await createProductionStack()
  })
  afterEach(() => {
    stack.dispose()
  })

  it('stores a full-size structured chapter posted as the Chronicle tab posts it', async () => {
    const game = testGameRow({ id: GAME_ID, createdBy: USERS[0], playerCount: PLAYERS.length, status: 'lobby', gameType: 'seven-ages', settings: testGameSettings({ rulesVersion: 2, hiddenInformationEnabled: true }) })
    for (const userId of USERS) stack.addUser(userId)
    stack.db.seed('games', game as unknown as Record<string, unknown>)
    for (const player of PLAYERS) stack.db.seed('players', player as unknown as Record<string, unknown>)
    const started = await stack.startGame(USERS[0], GAME_ID)
    if (!started.ok) throw new Error(`start-game refused: ${started.error}`)
    for (let i = 0; i < 40; i++) {
      const truth = await trueState(stack)
      if (truth.status !== 'active') break
      const action = simplestMove(truth as never, 5)
      const result = await stack.applyAction(userOf(action.playerId), GAME_ID, action)
      if (!result.ok) throw new Error(`${action.type}: ${result.error}`)
    }
    const before = await trueState(stack)
    const lastEvent = before.game.chronicle[before.game.chronicle.length - 1].seq
    const filler = (n: number) => 'The river rose and the reeds bent. '.repeat(Math.ceil(n / 35)).slice(0, n)
    const lengths = [866, 3257, 2100, 1800, 2600, 2900, 1900, 2200, 2500, 2400, 1700, 2000, 2300]
    const empires = Object.keys(before.game.empires)
    const chapter = {
      title: 'The Reeds Remember',
      summary: filler(1000),
      segments: lengths.map((n, i) => ({
        id: `c1-s${i + 1}`,
        anchor: { turn: i === 0 ? 0 : 1, age: 1, events: i === 0 ? [1] : [1, lastEvent] },
        dateline: `The ${i + 1}th spring`,
        entities: [...empires.slice(0, 1).map((e) => `empire:${e}`), 'char:the-three-dawns', 'thread:reed-ford', 'player:seat-1'],
        text: `[The Three Dawns](char:the-three-dawns) ${filler(n)}`,
      })),
      notebook: `## Notebook\n### World-wide threads\n- **The Reed Ford** (thread:reed-ford)\n${filler(7300)}`,
      imagePrompts: ['A ford at dawn.', 'A scribe by lamplight.'],
    }
    const r = parseChronicleReply(JSON.stringify(chapter, null, 2), before as never)
    expect(r.errors).toEqual([])
    const action = { type: 'CHRONICLE', playerId: 'seat-1', title: r.title, text: r.segments ? '' : r.text, coversThroughEvent: lastEvent, notebook: r.notebook!, summary: r.summary!, segments: r.segments!, imagePrompts: r.imagePrompts! }
    expect(JSON.stringify(action).length).toBeGreaterThan(38000)
    const result = await stack.applyAction(USERS[1], GAME_ID, action)
    expect(result).toMatchObject({ ok: true })
    const after = await trueState(stack)
    const entry = after.game.chronicleEntries.at(-1)!
    expect(entry.title).toBe('The Reeds Remember')
    expect(entry.segments).toHaveLength(13)
    expect(entry.text).toBe(r.text)
    expect(after.game.chronicleNotebook).toBe(chapter.notebook)
    // A refused post comes back with the rules' own reason, not a bare status.
    const tooLong = { ...action, text: 'x'.repeat(200001), segments: [] }
    const refused = await stack.applyAction(USERS[1], GAME_ID, tooLong)
    expect(refused).toMatchObject({ ok: false, error: expect.stringMatching(/too long/) })
  })
})
