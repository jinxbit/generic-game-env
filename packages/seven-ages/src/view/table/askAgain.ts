// Asks a computer player again why it made a move, off the page's own thread
// (../thoughts.worker.ts): for the board (./thinking.ts) and for the lab's page
// of what each action did to the glory.
import { explain, tuned, WEIGHTS, type Thought, type Weights } from '../../ai/player.ts'
import type { GameState } from '../../rules.ts'
import type { GameAction, PlayerId } from '../../types.ts'

let worker: Worker | null = null
let requests = 0

/** Why `playerId` made that move there, by the numbers it played with. */
export function explainAgain(state: GameState, playerId: PlayerId, made: GameAction, numbers: Weights): Thought {
  // A number this version of the player has never heard of, and that was in use: another version played. Only the known ones
  // are set, since `tuned` would leave the others behind, to look known at the next question.
  const known = Object.fromEntries(Object.entries(numbers).filter(([k]) => k in WEIGHTS)) as Weights
  const strange = Object.entries(numbers).some(([k, n]) => n && !(k in WEIGHTS))
  const thought = tuned(known, () => explain(state, playerId, made))
  return { ...thought, same: thought.same && !strange }
}

export async function askAgain(state: GameState, playerId: PlayerId, made: GameAction, numbers: Weights): Promise<Thought> {
  if (typeof Worker === 'undefined') return explainAgain(state, playerId, made, numbers)
  const w = (worker ??= new Worker(new URL('../thoughts.worker.ts', import.meta.url), { type: 'module' }))
  const id = ++requests
  return new Promise((resolve, reject) => {
    const done = () => {
      w.removeEventListener('message', onMessage)
      w.removeEventListener('error', onError)
    }
    const onMessage = ({ data }: MessageEvent<{ id: number; thought?: Thought; error?: string }>) => {
      if (data.id !== id) return
      done()
      if (data.thought) resolve(data.thought)
      else reject(new Error(data.error))
    }
    const onError = () => {
      done()
      w.terminate()
      if (worker === w) worker = null
      reject(new Error('The computer player could not be asked.'))
    }
    w.addEventListener('message', onMessage)
    w.addEventListener('error', onError)
    w.postMessage({ id, state, playerId, made, numbers })
  })
}
