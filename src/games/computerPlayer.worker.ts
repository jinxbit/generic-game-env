// Thinks for the computer players off the page's own thread, so the board
// stays usable while one works out its move (up to some ten seconds for 7 Ages).
// Started by src/lib/computerPlayers.ts, several where there are cores for
// them; each takes one request after the other. What it does with one is
// ./computerPlayerThoughts.ts.

import { thoughtKeeper, type ThinkRequest } from './computerPlayerThoughts'

const answer = thoughtKeeper()

self.onmessage = async (event: MessageEvent<{ id: number; request: ThinkRequest }>) => {
  const { id, request } = event.data
  try {
    self.postMessage({ id, answer: await answer(request) })
  } catch (error) {
    self.postMessage({ id, error: error instanceof Error ? error.message : String(error) })
  }
}
