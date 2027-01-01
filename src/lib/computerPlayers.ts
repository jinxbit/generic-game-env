// Computer players in a hotseat room: which seats they have
// (`GameSettings.computerPlayers`), how their moves are worked out, and how
// far an Undo goes back past them. Which games have one is
// src/games/computerPlayers.ts; GamePage.tsx plays their moves through
// src/hooks/useComputerPlayer.ts.

import { applyAction, isFrameworkAction, pendingActorIds, redoableTail, resolveHistory, type Action, type GameState, type LoggedAction } from '@game-platform/sdk'
import type { MoveEffort } from '@game-platform/sdk/ui'
import { measured, type ThinkAnswer, type ThinkRequest } from '../games/computerPlayerThoughts'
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

/** At most this many workers think at once, and one core stays free for the page. */
const MOST_WORKERS = 4
const room = () => Math.max(1, Math.min(MOST_WORKERS, (navigator.hardwareConcurrency || 2) - 1))
/** The workers there are, each with what it has been asked and not answered: it does one after the other. */
const workers = new Map<Worker, Map<number, { resolve: (answer: ThinkAnswer) => void; reject: (error: Error) => void }>>()
let requests = 0

function startWorker(): Worker {
  const w = new Worker(new URL('../games/computerPlayer.worker.ts', import.meta.url), { type: 'module' })
  workers.set(w, new Map())
  w.addEventListener('message', (event: MessageEvent<{ id: number; answer?: ThinkAnswer; error?: string }>) => {
    const { id, answer, error } = event.data
    const asked = workers.get(w)?.get(id)
    workers.get(w)?.delete(id)
    if (answer) asked?.resolve(answer)
    else asked?.reject(new Error(error ?? 'No move came back.'))
  })
  w.addEventListener('error', () => {
    // It couldn't be loaded, or broke: the next move starts another.
    const asked = [...(workers.get(w)?.values() ?? [])]
    w.terminate()
    workers.delete(w)
    for (const { reject } of asked) reject(new Error('The computer player could not be started. Reload the page to try again.'))
  })
  return w
}

/** An idle worker, a new one while there may be more, else the least busy one. */
function pickWorker(): Worker {
  const [least] = [...workers].sort(([, a], [, b]) => a.size - b.size)
  return least && (least[1].size === 0 || workers.size >= room()) ? least[0] : startWorker()
}

function ask(w: Worker, request: ThinkRequest): Promise<ThinkAnswer> {
  const id = ++requests
  return new Promise((resolve, reject) => {
    const asked = workers.get(w)
    if (!asked) return reject(new Error('The computer player stopped. Reload the page to try again.'))
    asked.set(id, { resolve, reject })
    w.postMessage({ id, request })
  })
}

/** What each move thought of on this page took, by game and player and the length of the log it was thought of at. A handful of numbers a move, so all are kept. */
const efforts = new Map<string, Map<number, MoveEffort>>()

function keepEffort(state: GameState, playerId: string, parts: Record<string, number>[], start: number, cores: number): void {
  const counts: Record<string, number> = {}
  for (const part of parts) for (const [k, n] of Object.entries(part)) counts[k] = (counts[k] ?? 0) + n
  const key = `${state.gameId} ${playerId}`
  const of = efforts.get(key) ?? new Map<number, MoveEffort>()
  efforts.set(key, of)
  of.set(state.actionHistory.length, { counts, cores, seconds: (performance.now() - start) / 1000 })
}

/** What it took a computer player to think of the move at `index` in the log, if that was on this page, since it was loaded. */
export function effortOf({ gameId, actionHistory }: Pick<GameState, 'gameId' | 'actionHistory'>, index: number): MoveEffort | null {
  const playerId = actionHistory[index]?.action.playerId
  const of = efforts.get(`${gameId} ${playerId}`)
  if (!of) return null
  // Others acting at the same time may have moved before it did, but not the player itself.
  for (let at = index; at >= 0; at--) {
    const found = of.get(at)
    if (found) return found
    if (actionHistory[at - 1]?.action.playerId === playerId) return null
  }
  return null
}

/**
 * Works out a computer player's move, in workers where the browser has them. A game that says how to split its thinking up gets as many of them as there
 * is room for; the move is the same with any number. What it took is kept for `effortOf`.
 */
export async function thinkOfMove(state: GameState, playerId: string): Promise<Action> {
  const start = performance.now()
  if (typeof Worker === 'undefined') {
    const player = await loadComputerPlayer(state.gameType)
    const { x, effort } = measured(player, () => player.choose(state, playerId, 0))
    keepEffort(state, playerId, [effort], start, 1)
    return x
  }
  const parts: Record<string, number>[] = []
  const told = (answer: ThinkAnswer): ThinkAnswer => {
    if (answer.effort) parts.push(answer.effort)
    return answer
  }
  const thought = ++requests
  const first = pickWorker()
  const hold = new Set([first])
  try {
    let said = told(await ask(first, { type: 'begin', thought, state, playerId }))
    while (!said.action) {
      const pieces = said.pieces ?? []
      const results = pieces.map(() => null as unknown)
      let next = 0
      const work = async () => {
        while (next < pieces.length) {
          const i = next++
          const w = pickWorker()
          const known = hold.has(w)
          hold.add(w)
          results[i] = told(await ask(w, { type: 'piece', thought, playerId, piece: pieces[i], ...(known ? {} : { state }) })).result
        }
      }
      await Promise.all(Array.from({ length: room() }, work))
      said = told(await ask(first, { type: 'goOn', thought, results }))
    }
    keepEffort(state, playerId, parts, start, hold.size)
    return said.action
  } finally {
    for (const w of hold) if (workers.has(w)) ask(w, { type: 'forget', thought }).catch(() => {})
  }
}
