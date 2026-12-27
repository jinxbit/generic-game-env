// Computer players in a hotseat room: which seats they have
// (`GameSettings.computerPlayers`), how their moves are worked out, and how
// far an Undo goes back past them. Which games have one is
// src/games/computerPlayers.ts; GamePage.tsx plays their moves through
// src/hooks/useComputerPlayer.ts.

import { redoableTail, resolveHistory, type Action, type GameState, type LoggedAction } from '@game-platform/sdk'
import { loadComputerPlayer } from '../games/computerPlayers'
import type { GameSettings } from './dbTypes'

export function isComputerPlayer(settings: Pick<GameSettings, 'computerPlayers'> | undefined, playerId: string | null): boolean {
  return playerId !== null && (settings?.computerPlayers ?? []).includes(playerId)
}

/** "Computer", "Computer 2", …: the first not already seated. */
export function nextComputerName(taken: string[]): string {
  const used = new Set(taken.map((n) => n.trim().toLowerCase()))
  for (let i = 1; ; i++) {
    const name = i === 1 ? 'Computer' : `Computer ${i}`
    if (!used.has(name.toLowerCase())) return name
  }
}

/** The moves in effect, each with its place in the log. */
function movesInEffect(history: LoggedAction[]): { entry: LoggedAction; index: number }[] {
  const indexOf = new Map(history.map((entry, index) => [entry, index]))
  return resolveHistory(history).effective.map((entry) => ({ entry, index: indexOf.get(entry) ?? -1 }))
}

/**
 * Where an Undo has to go back to in a room with computer players: just
 * before the last move a person made. Taking back only the last move would
 * leave a computer player to act, and it would make it again at once. Null
 * when no person's move is in effect: there is nothing to take back that
 * would stay taken back.
 */
export function undoPastComputers(history: LoggedAction[], computerPlayers: string[]): { from: number; historyLength: number } | null {
  const last = movesInEffect(history).findLast(({ entry }) => entry.action.playerId != null && !computerPlayers.includes(entry.action.playerId))
  return last && last.index >= 0 ? { from: last.index, historyLength: history.length } : null
}

/**
 * Whether a Redo would bring back this computer player's own move. It does
 * that rather than think again: a person's Redo then brings the answers back
 * too, as an Undo takes them away, and not a new answer with new draws, which
 * would also put the rest of the undone moves out of reach.
 */
export function redoesOwnMove(history: LoggedAction[], playerId: string): boolean {
  return redoableTail(history)[0]?.action.playerId === playerId
}

/** The person whose seat the screen keeps showing while a computer player acts: whoever moved last, else the first person seated. */
export function lastPersonToMove(history: LoggedAction[], seats: string[], computerPlayers: string[]): string | null {
  const people = seats.filter((id) => !computerPlayers.includes(id))
  return history.findLast((x) => x.action.playerId != null && people.includes(x.action.playerId))?.action.playerId ?? people[0] ?? null
}

let worker: Worker | null = null
let requests = 0

/** Works out a computer player's move, in a worker where the browser has them. */
export async function thinkOfMove(state: GameState, playerId: string): Promise<Action> {
  if (typeof Worker === 'undefined') return (await loadComputerPlayer(state.gameType))(state, playerId, 0)
  worker ??= new Worker(new URL('../games/computerPlayer.worker.ts', import.meta.url), { type: 'module' })
  const w = worker
  const id = ++requests
  return new Promise((resolve, reject) => {
    const done = () => {
      w.removeEventListener('message', onMessage)
      w.removeEventListener('error', onError)
    }
    const onMessage = (event: MessageEvent<{ id: number; action?: Action; error?: string }>) => {
      if (event.data.id !== id) return
      done()
      if (event.data.action) resolve(event.data.action)
      else reject(new Error(event.data.error ?? 'No move came back.'))
    }
    const onError = () => {
      done()
      // It couldn't be loaded, or broke: the next move starts another.
      w.terminate()
      if (worker === w) worker = null
      reject(new Error('The computer player could not be started. Reload the page to try again.'))
    }
    w.addEventListener('message', onMessage)
    w.addEventListener('error', onError)
    w.postMessage({ id, state, playerId })
  })
}
