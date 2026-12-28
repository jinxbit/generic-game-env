// Thinks for the computer players off the page's own thread, so the board
// stays usable while one works out its move (up to some ten seconds for 7 Ages).
// Started by src/lib/computerPlayers.ts, several where computer players choose
// at the same time; each takes one request after the other.

import type { GameState } from '@game-platform/sdk'
import { loadComputerPlayer } from './computerPlayers'

export interface ThinkRequest {
  id: number
  state: GameState
  playerId: string
}

self.onmessage = async (event: MessageEvent<ThinkRequest>) => {
  const { id, state, playerId } = event.data
  try {
    const chooseMove = await loadComputerPlayer(state.gameType)
    self.postMessage({ id, action: chooseMove(state, playerId, 0) })
  } catch (error) {
    self.postMessage({ id, error: error instanceof Error ? error.message : String(error) })
  }
}
