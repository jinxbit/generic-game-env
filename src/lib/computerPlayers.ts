// Computer players in a hotseat room: which seats they have
// (`GameSettings.computerPlayers`), how their moves are worked out, and how
// far an Undo goes back past them. Which games have one is
// src/games/computerPlayers.ts; GamePage.tsx plays their moves through
// src/hooks/useComputerPlayer.ts.

import { applyAction, isFrameworkAction, pendingActorIds, redoableTail, resolveHistory, type Action, type GameState, type LoggedAction } from '@game-platform/sdk'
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

/**
 * Whose move it is: the first person awaited, and the computer player that
 * may play now. Both at once where several players act at the same time (7
 * Ages' action markers, a battle's commitments): the computer then plays
 * while the person is still choosing, and nobody waits for the other.
 *
 * Except after an Undo: while a person's own undone move can still be
 * redone, a computer player leaves the table to them, as any move of its own
 * would put that Redo out of reach.
 */
export function whoseMove(state: GameState, computerPlayers: string[]): { person: string | null; computer: string | null } {
  const pending = pendingActorIds(state)
  const person = pending.find((id) => !computerPlayers.includes(id)) ?? null
  const computers = pending.filter((id) => computerPlayers.includes(id))
  if (!computers.length) return { person, computer: null }
  const undone = redoableTail(state.actionHistory)[0]
  const redoes = undone && computers.find((id) => id === undone.action.playerId)
  return { person, computer: redoes ?? (undone && person ? null : computers[0]) }
}

/** The person whose seat the screen keeps showing while a computer player acts: whoever moved last, else the first person seated. */
export function lastPersonToMove(history: LoggedAction[], seats: string[], computerPlayers: string[]): string | null {
  const people = seats.filter((id) => !computerPlayers.includes(id))
  return history.findLast((x) => x.action.playerId != null && people.includes(x.action.playerId))?.action.playerId ?? people[0] ?? null
}

/** A move being worked out, and the position it is worked out from. */
export interface Thought {
  state: GameState
  playerId: string
  move: Promise<Action>
}

export function startThought(state: GameState, playerId: string): Thought {
  return { state, playerId, move: thinkOfMove(state, playerId) }
}

/**
 * Whether a move being worked out is still wanted at `state`: at the same
 * position, or where the others acting at the same time have moved meanwhile.
 * What they did can't have ended a step that still waits for this player, and
 * a simultaneous choice is made without knowing theirs. An event card among
 * their moves may still have made it illegal: ask `accepts`.
 */
export function stillWanted(thought: Thought, state: GameState, playerId: string): boolean {
  if (thought.playerId !== playerId || thought.state.gameId !== state.gameId) return false
  if (thought.state === state) return true
  const then = thought.state.actionHistory
  const now = state.actionHistory
  const same = (a: LoggedAction | undefined, b: LoggedAction | undefined) => JSON.stringify([a?.action, a?.random]) === JSON.stringify([b?.action, b?.random])
  if (now.length < then.length || !same(then.at(-1), now[then.length - 1])) return false
  const since = now.slice(then.length)
  return since.length === 0 || (pendingActorIds(thought.state).length > 1 && since.every((x) => x.action.playerId !== playerId && !isFrameworkAction(x.action)))
}

/** Whether the rules accept a move here; what it would draw doesn't matter. */
export function accepts(state: GameState, action: Action): boolean {
  return applyAction(state, action, { random: () => 0 }).ok
}

/** At most this many computer players think at once, and one core stays free for the page. */
const MOST_WORKERS = 4
/** The workers there are, each with the number of moves it is working out: one after the other. */
const workers = new Map<Worker, number>()
let requests = 0

/** An idle worker, a new one while there may be more, else the least busy one. */
function pickWorker(): Worker {
  const [least] = [...workers].sort(([, a], [, b]) => a - b)
  if (least && (least[1] === 0 || workers.size >= Math.max(1, Math.min(MOST_WORKERS, (navigator.hardwareConcurrency || 2) - 1)))) return least[0]
  return new Worker(new URL('../games/computerPlayer.worker.ts', import.meta.url), { type: 'module' })
}

/** Works out a computer player's move, in a worker where the browser has them. */
export async function thinkOfMove(state: GameState, playerId: string): Promise<Action> {
  if (typeof Worker === 'undefined') return (await loadComputerPlayer(state.gameType))(state, playerId, 0)
  const w = pickWorker()
  workers.set(w, (workers.get(w) ?? 0) + 1)
  const id = ++requests
  return new Promise((resolve, reject) => {
    const done = () => {
      w.removeEventListener('message', onMessage)
      w.removeEventListener('error', onError)
    }
    const onMessage = (event: MessageEvent<{ id: number; action?: Action; error?: string }>) => {
      if (event.data.id !== id) return
      done()
      workers.set(w, workers.get(w)! - 1)
      if (event.data.action) resolve(event.data.action)
      else reject(new Error(event.data.error ?? 'No move came back.'))
    }
    const onError = () => {
      done()
      // It couldn't be loaded, or broke: the next move starts another.
      w.terminate()
      workers.delete(w)
      reject(new Error('The computer player could not be started. Reload the page to try again.'))
    }
    w.addEventListener('message', onMessage)
    w.addEventListener('error', onError)
    w.postMessage({ id, state, playerId })
  })
}
