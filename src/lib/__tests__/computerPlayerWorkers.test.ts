// A computer player's thinking spread over workers (thinkOfMove): the same
// move with one core and with several, each position sent to a worker once, and
// a worker that breaks says so.

import type { GameState } from '@game-platform/sdk'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { thoughtKeeper, type ThinkRequest } from '../../games/computerPlayerThoughts'

const tally = vi.hoisted(() => ({ pieces: 0 }))

vi.mock('../../games/computerPlayers', () => ({
  loadComputerPlayer: async () => ({
    tally,
    choose: () => ({ type: 'WHOLE' }),
    // Two rounds: squares, then what the sum of them makes.
    *thinking(state: { n: number }) {
      const squares = (yield Array.from({ length: state.n }, (_, i) => i)) as number[]
      const [sum] = (yield [squares]) as number[]
      return { type: 'MOVE', sum, squares }
    },
    piece: (_state: unknown, _playerId: string, piece: number | number[]) => (tally.pieces++, Array.isArray(piece) ? piece.reduce((a, b) => a + b, 0) : piece ** 2),
  }),
}))

let started: FakeWorker[] = []
let broken = false

class FakeWorker {
  requests: ThinkRequest[] = []
  private readonly answer = thoughtKeeper()
  private readonly heard: Record<string, (event: unknown) => void> = {}
  constructor() {
    started.push(this)
  }
  addEventListener(kind: string, hear: (event: unknown) => void) {
    this.heard[kind] = hear
  }
  terminate() {}
  postMessage({ id, request }: { id: number; request: ThinkRequest }) {
    this.requests.push(request)
    // Out of step with the others.
    setTimeout(() => (broken ? this.heard.error({}) : void this.answer(structuredClone(request)).then((answer) => this.heard.message({ data: { id, answer } }))), (id * 7) % 5)
  }
}

const state = { gameId: 'g', gameType: 'x', n: 9, actionHistory: [{ action: { playerId: 'a' } }] } as unknown as GameState
const think = async (cores: number) => {
  vi.resetModules()
  started = []
  vi.stubGlobal('navigator', { hardwareConcurrency: cores })
  return (await import('../computerPlayers')).thinkOfMove(state, 'c')
}

beforeEach(() => {
  broken = false
  vi.stubGlobal('Worker', FakeWorker)
})
afterEach(() => vi.unstubAllGlobals())

describe('a computer player’s thinking over several workers', () => {
  it('comes to the same move with any number of cores', async () => {
    const alone = await think(1)
    expect(started).toHaveLength(1)
    expect(alone).toMatchObject({ type: 'MOVE', sum: 204 })
    expect(await think(8)).toEqual(alone)
    expect(started).toHaveLength(4)
    for (const w of started) {
      expect(w.requests.filter((r) => 'state' in r && r.state)).toHaveLength(1)
      expect(w.requests.at(-1)?.type).toBe('forget')
    }
  })

  it('tells what a move took, over all of them', async () => {
    await think(8)
    const { effortOf } = await import('../computerPlayers')
    const log = (...players: string[]) => ({ gameId: 'g', actionHistory: players.map((playerId) => ({ action: { playerId } })) }) as unknown as GameState
    // Nine squares and their sum.
    expect(effortOf(log('a', 'c'), 1)).toMatchObject({ counts: { pieces: 10 }, cores: 4 })
    // Another moved meanwhile.
    expect(effortOf(log('a', 'b', 'c'), 2)?.counts).toEqual({ pieces: 10 })
    // The one after it, another player's, and another game's were not thought of here.
    expect(effortOf(log('a', 'c', 'c'), 2)).toBeNull()
    expect(effortOf(log('a', 'b'), 1)).toBeNull()
    expect(effortOf({ ...log('a', 'c'), gameId: 'h' }, 1)).toBeNull()
  })

  it('fails when a worker breaks', async () => {
    broken = true
    await expect(think(4)).rejects.toThrow('could not be started')
  })
})
