// What a worker does for a computer player's move (./computerPlayer.worker.ts).
// The one that begins a move keeps the thread of it and says which pieces it
// wants worked out; any worker, itself included, works them out; it then goes
// on with the results. The position is sent to each worker once a move and kept
// until the move is found, as a long game's is large.

import type { Action, GameState } from '@game-platform/sdk'
import { loadComputerPlayer, type ComputerPlayer } from './computerPlayers'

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
  /** How much was done in this part of the thinking, by what the player counts (`ComputerPlayer.tally`). */
  effort?: Record<string, number>
}

/** Thinks, and tells how much was done in it. */
export function measured<T>({ tally = {} }: ComputerPlayer, think: () => T): { x: T; effort: Record<string, number> } {
  const before = { ...tally }
  const x = think()
  return { x, effort: Object.fromEntries(Object.entries(tally).map(([k, n]) => [k, n - before[k]])) }
}

export function thoughtKeeper(): (request: ThinkRequest) => Promise<ThinkAnswer> {
  const states = new Map<number, GameState>()
  const threads = new Map<number, { player: ComputerPlayer; thread: Generator<unknown[], Action, unknown[]> }>()
  const on = ({ player, thread }: { player: ComputerPlayer; thread: Generator<unknown[], Action, unknown[]> }, results: unknown[]): ThinkAnswer => {
    const { x, effort } = measured(player, () => thread.next(results))
    return x.done ? { action: x.value, effort } : { pieces: x.value, effort }
  }
  return async (request) => {
    const { thought } = request
    if (request.type === 'forget') {
      states.delete(thought)
      threads.delete(thought)
      return {}
    }
    if (request.type === 'goOn') return on(threads.get(thought)!, request.results)
    if (request.state) states.set(thought, request.state)
    const state = states.get(thought)!
    const player = await loadComputerPlayer(state.gameType)
    if (request.type === 'piece') {
      const { x, effort } = measured(player, () => player.piece!(state, request.playerId, request.piece, 0))
      return { result: x, effort }
    }
    if (!player.thinking || !player.piece) {
      const { x, effort } = measured(player, () => player.choose(state, request.playerId, 0))
      return { action: x, effort }
    }
    const begun = { player, thread: player.thinking(state, request.playerId, 0) }
    threads.set(thought, begun)
    return on(begun, [])
  }
}
