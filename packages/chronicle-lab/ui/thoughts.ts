// Why the AI made a move of a kept game: read from what was saved with the game
// (../src/training/thoughts.ts), else asked of the AI once and saved. Shared by
// the page of what each action did to the glory and by the board.
import { askAgain, type GameAction, type PlayerId, type Thought } from '@game-platform/seven-ages/why'
import type { GameState } from '@game-platform/seven-ages/rules'
import type { KeptThought } from '../src/training/thoughts.ts'
import type { WatchData } from '../src/training/view.ts'

const saved = new Map<string, Promise<Record<number, KeptThought>>>()

const urlOf = (round: string, data: WatchData) => `/api/training/${encodeURIComponent(round)}/${data.n}/thoughts`

/** All that was saved of a game, read once. Without it everything is simply asked again. */
function savedOf(round: string, data: WatchData): Promise<Record<number, KeptThought>> {
  // While a game is being played nothing is saved of it yet.
  if (!data.finished) return Promise.resolve({})
  const key = `${round}/${data.n}/${data.at}`
  const known = saved.get(key) ?? fetch(`${urlOf(round, data)}?at=${encodeURIComponent(data.at)}`).then((res) => (res.ok ? (res.json() as Promise<Record<number, KeptThought>>) : {})).catch(() => ({}))
  saved.set(key, known)
  return known
}

/** Why `player` made the move at `index` of the log, in the position `state`. */
export async function whyMove(round: string, data: WatchData, index: number, state: GameState, player: PlayerId, action: GameAction): Promise<Thought> {
  const all = await savedOf(round, data)
  if (all[index]) return { ...all[index], action }
  const thought = await askAgain(state, player, action, data.numbers[Number(player.slice(1)) - 1] ?? {})
  if (data.finished) {
    const { action: _, ...kept } = thought
    all[index] = kept
    // Not saved, it is asked again another time.
    void fetch(urlOf(round, data), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ at: data.at, index, thought: kept }) }).catch(() => {})
  }
  return thought
}
