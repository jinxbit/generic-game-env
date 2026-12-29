// Plays one game of a round (round.json) in a web worker. The page sends the job, with the moves already chosen when
// the game was broken off; back come the moves one by one and, at the end, the game as `playGame` gives it.
import { playGame } from 'tree:play'
import { moves } from 'tree:moves'

interface Ask { job: { n: number; seed: number }; known: unknown[] }
const worker = self as unknown as { postMessage(m: unknown): void; onmessage: ((e: { data: Ask }) => void) | null }

/** What `gzipSync` and base64 give in Node; a browser can only do it asynchronously. */
async function zipped(text: string): Promise<string> {
  const bytes = new Uint8Array(await new Response(new Blob([text]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer())
  let s = ''
  for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode(...bytes.subarray(i, i + 8192))
  return btoa(s)
}

worker.onmessage = async ({ data: { job, known } }) => {
  try {
    moves.known = known as typeof moves.known
    moves.count = 0
    moves.tell = (move, count, turn) => worker.postMessage({ n: job.n, move, count, turn })
    const game = playGame(job)
    worker.postMessage({ n: job.n, game: { ...game, log: await zipped(game.log) } })
  } catch (error) {
    worker.postMessage({ n: job.n, error: error instanceof Error ? `${error.message}\n${error.stack ?? ''}`.slice(0, 1500) : String(error) })
  }
}
