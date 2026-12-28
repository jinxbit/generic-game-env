// A training game in a web worker: the same games, by seed, as `speed.ts` plays in Node, so a tablet can be
// compared with a computer. It says how far it is about ten times a second, because `playGame` runs in one go.
import { playGame, type Job } from '../src/training/play.ts'

const worker = self as unknown as { postMessage(m: unknown): void; onmessage: ((e: MessageEvent<number>) => void) | null }

worker.onmessage = ({ data: seed }) => {
  // The standard games: 5 players with at most 3 empires each, from age 1, stopped after turn 8.
  const job: Job = {
    n: 0, seed, turns: 14, cut: 8,
    options: { totalHistory: true, maxEmpires: 3 } as unknown as Job['options'],
    seats: Array.from({ length: 5 }, () => ({})),
  }
  let told = performance.now()
  try {
    const game = playGame(job, (moves) => {
      const now = performance.now()
      if (now - told < 100) return
      told = now
      worker.postMessage({ seed, moves })
    })
    worker.postMessage({ seed, moves: game.moves, check: `${game.glory.join('-')}/${game.moves}` })
  } catch (error) {
    worker.postMessage({ seed, error: error instanceof Error ? `${error.message}\n${error.stack ?? ''}`.slice(0, 600) : String(error) })
  }
}
worker.postMessage({ ready: true })
