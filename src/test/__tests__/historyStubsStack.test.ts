// @vitest-environment node
//
// Large log entries kept out of game_state (src/lib/historyStubs.ts,
// supabase/migrations/0009_game_history_entries.sql), through the real Edge
// Functions: a 7 Ages chronicle chapter (tens of KB) is stored once as a row
// with a stub in the saved game, a later move neither reads nor rewrites it,
// and every answer a browser gets has the whole entry back in place.

import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { historyWithUndo, resolveHistory, type GameState, type LoggedAction } from '@game-platform/sdk'
import type { GameData } from '@game-platform/seven-ages/rules'
import { simplestMove } from '@game-platform/seven-ages/testing'
import { decompressGameStateFromStorage, type StoredGameState } from '../../lib/gameStateCompression.ts'
import { gunzipFromBase64 } from '../../lib/gzip.ts'
import { isHistoryStub, STUB_MIN_BYTES } from '../../lib/historyStubs.ts'
import { createProductionStack, type ProductionStack } from '../supabaseStack/index.ts'
import { replayCheckpointFor, type StoredReplayCheckpoint } from '../../../supabase/functions/_shared/gameEnforcement.ts'
import { testGameRow, testGameSettings, testPlayers } from '../supabaseStack/sampleGame.ts'

const GAME_ID = '3f1c2d4e-0000-4000-8000-00000057b5e1'
const USERS = ['auth-user-a', 'auth-user-b', 'auth-user-c']
const PLAYERS = testPlayers(
  GAME_ID,
  USERS.map((userId, i) => ({ id: `seat-${i}`, userId, name: `Player ${i}` })),
)
const userOf = (seat: string) => USERS[Number(seat.split('-')[1])]

/** The game as stored: stubs left in place. */
async function storedState(stack: ProductionStack): Promise<GameState<GameData>> {
  return (await decompressGameStateFromStorage(stack.db.table<{ state: StoredGameState }>('game_state')[0].state)) as GameState<GameData>
}

/** The game as stored, with every stub replaced by its row — what the log really is. */
async function wholeState(stack: ProductionStack): Promise<GameState<GameData>> {
  const state = await storedState(stack)
  const rows = new Map(stack.db.table<{ id: string; entry: string }>('game_history_entries').map((row) => [row.id, row.entry]))
  const history: LoggedAction[] = []
  for (const entry of state.actionHistory) history.push(isHistoryStub(entry) ? (JSON.parse(await gunzipFromBase64(rows.get(entry.stubOf)!)) as LoggedAction) : entry)
  return { ...state, actionHistory: history }
}

const filler = (n: number) => 'The river rose and the reeds bent. '.repeat(Math.ceil(n / 35)).slice(0, n)

describe('large log entries kept out of game_state', () => {
  let stack: ProductionStack
  beforeEach(async () => {
    stack = await createProductionStack()
  })
  afterEach(() => {
    stack.dispose()
  })

  async function startedGameWithChapter(): Promise<{ chapterIndex: number; chapter: LoggedAction }> {
    const game = testGameRow({ id: GAME_ID, createdBy: USERS[0], playerCount: PLAYERS.length, status: 'lobby', gameType: 'seven-ages', settings: testGameSettings({ rulesVersion: 2, hiddenInformationEnabled: false }) })
    for (const userId of USERS) stack.addUser(userId)
    stack.db.seed('games', game as unknown as Record<string, unknown>)
    for (const player of PLAYERS) stack.db.seed('players', player as unknown as Record<string, unknown>)
    const started = await stack.startGame(USERS[0], GAME_ID)
    if (!started.ok) throw new Error(`start-game refused: ${started.error}`)
    for (let i = 0; i < 12; i++) {
      const truth = await wholeState(stack)
      const action = simplestMove(truth as never, 5)
      const result = await stack.applyAction(userOf(action.playerId), GAME_ID, action)
      if (!result.ok) throw new Error(`${action.type}: ${result.error}`)
    }
    const before = await wholeState(stack)
    const lastEvent = before.game.chronicle[before.game.chronicle.length - 1].seq
    const action = { type: 'CHRONICLE', playerId: 'seat-1', title: 'The Reeds Remember', text: filler(20000), coversThroughEvent: lastEvent }
    const result = await stack.applyAction(USERS[1], GAME_ID, action as never)
    expect(result).toMatchObject({ ok: true })
    const after = await wholeState(stack)
    return { chapterIndex: after.actionHistory.length - 1, chapter: after.actionHistory.at(-1)! }
  }

  it('stores a large entry once as a row, with a stub in the saved game', async () => {
    const { chapterIndex, chapter } = await startedGameWithChapter()
    expect(JSON.stringify(chapter).length).toBeGreaterThanOrEqual(STUB_MIN_BYTES)
    expect(chapter.action).toMatchObject({ type: 'CHRONICLE', text: filler(20000) })

    const stored = await storedState(stack)
    const stub = stored.actionHistory[chapterIndex]
    expect(isHistoryStub(stub)).toBe(true)
    // The stub keeps what a move needs (type, player) and drops the text.
    expect(stub.action).toMatchObject({ type: 'CHRONICLE', playerId: 'seat-1', title: 'The Reeds Remember' })
    expect('text' in stub.action).toBe(false)
    // Only the chapter is large enough: every ordinary move stays inline.
    expect(stored.actionHistory.filter(isHistoryStub)).toHaveLength(1)
    expect(stack.db.table('game_history_entries')).toHaveLength(1)
    expect(JSON.stringify(stack.db.table('game_state')[0].state).length).toBeLessThan(JSON.stringify(await wholeState(stack)).length)
  })

  it('a later move keeps the stub and writes no new row', async () => {
    const { chapterIndex } = await startedGameWithChapter()
    for (let i = 0; i < 3; i++) {
      const truth = await wholeState(stack)
      const action = simplestMove(truth as never, 5)
      const result = await stack.applyAction(userOf(action.playerId), GAME_ID, action, truth.actionHistory.length, 2)
      expect(result).toMatchObject({ ok: true })
      // A caught-up mover gets a delta of its own entry only.
      expect(result).toMatchObject({ actionHistoryFrom: truth.actionHistory.length })
    }
    const stored = await storedState(stack)
    expect(isHistoryStub(stored.actionHistory[chapterIndex])).toBe(true)
    expect(stack.db.table('game_history_entries')).toHaveLength(1)
  })

  it('sends every reader the whole entry, never a stub', async () => {
    const { chapterIndex, chapter } = await startedGameWithChapter()
    const whole = await wholeState(stack)

    // Cold read: the whole state, with the chapter in place.
    const full = await stack.getGameState(USERS[2], GAME_ID, undefined, 2)
    if (!('state' in full) || !full.ok) throw new Error('expected a full state')
    expect(full.state.actionHistory[chapterIndex]).toEqual(chapter)
    expect(full.state.actionHistory).toHaveLength(whole.actionHistory.length)
    expect(full.state.actionHistory.some(isHistoryStub)).toBe(false)

    // A reader behind the chapter gets it in its delta.
    const delta = await stack.getGameState(USERS[2], GAME_ID, chapterIndex - 1, 2)
    if (!('actionHistoryAppend' in delta)) throw new Error('expected a delta')
    expect(delta.actionHistoryAppend[1]).toEqual(chapter)
    expect(delta.actionHistoryAppend.some(isHistoryStub)).toBe(false)

    // The protocol-1 delta too.
    const oldDelta = await stack.getGameState(USERS[2], GAME_ID, 0)
    if (!('actionHistoryAppend' in oldDelta)) throw new Error('expected a delta')
    expect(oldDelta.actionHistoryAppend[chapterIndex]).toEqual(chapter)
  })

  it('undo and redo replay with the whole entry, and keep storing the stub', async () => {
    const { chapterIndex, chapter } = await startedGameWithChapter()
    const truth = await wholeState(stack)
    const action = simplestMove(truth as never, 5)
    expect(await stack.applyAction(userOf(action.playerId), GAME_ID, action)).toMatchObject({ ok: true })

    const undone = await stack.undoAction(USERS[0], GAME_ID, undefined, 2)
    if (!('state' in undone) || !undone.ok) throw new Error('expected the whole state after an undo')
    expect(undone.state.actionHistory[chapterIndex]).toEqual(chapter)
    expect(undone.state.game).toEqual(truth.game)

    const redone = await stack.redoAction(USERS[0], GAME_ID, undefined, 2)
    expect(redone).toMatchObject({ ok: true })

    const stored = await storedState(stack)
    expect(isHistoryStub(stored.actionHistory[chapterIndex])).toBe(true)
    expect(stack.db.table('game_history_entries')).toHaveLength(1)
    expect((await wholeState(stack)).actionHistory[chapterIndex]).toEqual(chapter)
  })

  it('a move that keeps a replay checkpoint keeps it with the whole entry, so undo can start from it', async () => {
    // Lior, 17 and 19 Dec 2026: "can't undo". apply-action loads the game with
    // its stubs in place, and a checkpoint cut from that kept a stub's small
    // action: it never fit the log an undo replays, so undo replayed from far
    // back and ran out of CPU.
    const { chapterIndex, chapter } = await startedGameWithChapter()
    for (let moves = 0; resolveHistory((await wholeState(stack)).actionHistory).effective.length < 21; moves++) {
      if (moves > 40) throw new Error('the game never reached 21 entries')
      const action = simplestMove((await wholeState(stack)) as never, 5)
      const result = await stack.applyAction(userOf(action.playerId), GAME_ID, action)
      if (!result.ok) throw new Error(`${action.type}: ${result.error}`)
    }
    // Checkpoints are kept after the response.
    await new Promise((resolve) => setTimeout(resolve, 50))
    const stored = stack.db.table<{ checkpoints: StoredReplayCheckpoint[] }>('game_replay_checkpoints')[0].checkpoints
    expect(stored.map((c) => c.position)).toContain(20)
    const truth = await wholeState(stack)
    const from = await replayCheckpointFor(stored, historyWithUndo(truth, 'seat-0'))
    expect(from?.actionHistory.length).toBe(20)
    expect(from?.actionHistory[chapterIndex].action).toEqual(chapter.action)
  })
})
