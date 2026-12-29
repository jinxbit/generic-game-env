// Works out why a computer player made a move (../ai/thoughts.ts) off the
// page's own thread: thinking a turn's markers through again can take a few
// seconds. One request at a time, from ./table/askAgain.ts.

import type { Weights } from '../ai/player.ts'
import type { GameState } from '../rules.ts'
import type { GameAction, PlayerId } from '../types.ts'
import { explainAgain } from './table/askAgain.ts'

self.onmessage = ({ data: { id, state, playerId, made, numbers } }: MessageEvent<{ id: number; state: GameState; playerId: PlayerId; made: GameAction; numbers: Weights }>) => {
  try {
    self.postMessage({ id, thought: explainAgain(state, playerId, made, numbers) })
  } catch (error) {
    self.postMessage({ id, error: error instanceof Error ? error.message : String(error) })
  }
}
