// Asks the AI why it made a move of a finished game, off the page's own thread:
// a turn's choice of actions takes it a second or two. One request at a time,
// from ./WhyTurn.tsx.
import { explain, tuned, WEIGHTS, type GameAction, type PlayerId, type Weights } from '@game-platform/seven-ages/why'
import type { GameState } from '@game-platform/seven-ages/rules'

self.onmessage = ({ data: { id, state, player, action, numbers } }: MessageEvent<{ id: number; state: GameState; player: PlayerId; action: GameAction; numbers: Weights }>) => {
  try {
    // A number this version of the AI has never heard of, and that was in use: another version played. Only the known ones
    // are set, since `tuned` would leave the others behind, to look known at the next question.
    const known = Object.fromEntries(Object.entries(numbers).filter(([k]) => k in WEIGHTS)) as Weights
    const strange = Object.entries(numbers).some(([k, n]) => n && !(k in WEIGHTS))
    const thought = tuned(known, () => explain(state, player, action))
    self.postMessage({ id, thought: { ...thought, same: thought.same && !strange } })
  } catch (error) {
    self.postMessage({ id, error: error instanceof Error ? error.message : String(error) })
  }
}
