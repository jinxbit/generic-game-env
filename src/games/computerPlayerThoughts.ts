// What a worker does for a computer player's move (./computerPlayer.worker.ts).
// The one that begins a move keeps the thread of it and says which pieces it
// wants worked out; any worker, itself included, works them out; it then goes
// on with the results. The position is sent to each worker once a move and kept
// until the move is found, as a long game's is large.

import type { Action, GameState } from '@game-platform/sdk'
import { loadComputerPlayer } from './computerPlayers'

/** `thought` names the move being worked out. */
export type ThinkRequest =
  | { type: 'begin'; thought: number; state: GameState; playerId: string }
  | { type: 'piece'; thought: number; state?: GameState; playerId: string; piece: unknown }
  | { type: 'goOn'; thought: number; results: unknown[] }
  | { type: 'forget'; thought: number }

/** The move, or the pieces wanted first; or what a piece came to. */
export interface ThinkAnswer {
  action?: Action
  pieces?: unknown[]
  result?: unknown
}

export function thoughtKeeper(): (request: ThinkRequest) => Promise<ThinkAnswer> {
  const states = new Map<number, GameState>()
  const threads = new Map<number, Generator<unknown[], Action, unknown[]>>()
  const said = (x: IteratorResult<unknown[], Action>): ThinkAnswer => (x.done ? { action: x.value } : { pieces: x.value })
  return async (request) => {
    const { thought } = request
    if (request.type === 'forget') {
      states.delete(thought)
      threads.delete(thought)
      return {}
    }
    if (request.type === 'goOn') return said(threads.get(thought)!.next(request.results))
    if (request.state) states.set(thought, request.state)
    const state = states.get(thought)!
    const player = await loadComputerPlayer(state.gameType)
    if (request.type === 'piece') return { result: player.piece!(state, request.playerId, request.piece, 0) }
    if (!player.thinking || !player.piece) return { action: player.choose(state, request.playerId, 0) }
    const thread = player.thinking(state, request.playerId, 0)
    threads.set(thought, thread)
    return said(thread.next([]))
  }
}
