// Works out why a computer player made a move (../ai/thoughts.ts) off the
// page's own thread: thinking a turn's markers through again can take a few
// seconds. One request at a time, from ./table/thinking.ts.

import { explain, tuned, type Weights } from '../ai/player.ts'
import type { GameState } from '../rules.ts'
import type { GameAction, PlayerId } from '../types.ts'

self.onmessage = ({ data: { id, state, playerId, made, numbers } }: MessageEvent<{ id: number; state: GameState; playerId: PlayerId; made: GameAction; numbers: Weights }>) => {
  try {
    self.postMessage({ id, thought: tuned(numbers, () => explain(state, playerId, made)) })
  } catch (error) {
    self.postMessage({ id, error: error instanceof Error ? error.message : String(error) })
  }
}
