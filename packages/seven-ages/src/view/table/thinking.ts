// Asks why the computer players made the moves of a step of "What happened"
// (./Why.tsx), and remembers whether the table wants to see their cards and
// plans too (Lior, 27 Dec 2026: "make a switch to show them too"; off unless
// switched on, for games one only watches or tries things in).

import { resolveHistory } from '@game-platform/sdk'
import type { PlatformSlots } from '@game-platform/sdk/ui'
import { useEffect, useState, useSyncExternalStore } from 'react'
import { explain, tuned, type Thought, type Weights } from '../../ai/player.ts'
import type { GameState } from '../../rules.ts'
import type { GameAction, PlayerId } from '../../types.ts'

let worker: Worker | null = null
let requests = 0

/** What a computer player went by, where that isn't today's numbers: a training game watched in the lab, whose seats each had their own. */
let numbersOf: (player: PlayerId) => Weights = () => ({})
export function thinkWith(numbers: typeof numbersOf): void {
  numbersOf = numbers
}

/** A player who told their own reasons (Claude in a lab game, packages/chronicle-lab/src/training/seat.ts): what they said of a move by its place in the log, '' where they said nothing. Undefined for the computer player, who is asked. */
let toldOf: (player: PlayerId, index: number) => string | undefined = () => undefined
export function tellWith(told: typeof toldOf): void {
  toldOf = told
}

async function ask(state: GameState, playerId: PlayerId, made: GameAction): Promise<Thought> {
  if (typeof Worker === 'undefined') return tuned(numbersOf(playerId), () => explain(state, playerId, made))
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
    w.postMessage({ id, state, playerId, made, numbers: numbersOf(playerId) })
  })
}

export interface TheirThought extends Thought {
  player: PlayerId
  /** Its place in the log. */
  index: number
}

/** The latest asked, by log entry: the entry object is the key, so a move undone and made anew is asked again. */
const known = new WeakMap<object, Promise<TheirThought>>()

/** Why the computer players made their moves from log entry `from` to `to`; null while it is being worked out. */
export function useThoughts(platform: PlatformSlots | undefined, computers: PlayerId[], from: number, to: number): { thoughts: TheirThought[] | null; failed: boolean } {
  const [found, setFound] = useState<{ key: string; thoughts: TheirThought[] | null; failed: boolean } | null>(null)
  const history = platform?.logEvents?.state.actionHistory
  const stateAfter = platform?.stateAfter
  const key = `${from}-${to}`
  useEffect(() => {
    if (!history || !stateAfter || !computers.length) return
    let gone = false
    const effective = new Set(resolveHistory(history).effective)
    const theirs = history.slice(from, to + 1).flatMap((entry, i) => (effective.has(entry) && entry.action.playerId && computers.includes(entry.action.playerId) ? [{ entry, index: from + i }] : []))
    const read = async () => {
      const thoughts: TheirThought[] = []
      for (const { entry, index } of theirs) {
        if (gone) return
        const own = toldOf(entry.action.playerId as PlayerId, index)
        if (own !== undefined) {
          // One reason often stands for several moves in a row: said once.
          if (own && !thoughts.some((x) => x.said[0] === own)) thoughts.push({ action: entry.action as unknown as GameAction, same: true, choices: [], said: [own], player: entry.action.playerId as PlayerId, index })
          continue
        }
        let asked = known.get(entry)
        if (!asked) {
          const player = entry.action.playerId as PlayerId
          asked = Promise.resolve(stateAfter(index - 1)).then(async (state) => {
            if (!state) throw new Error('No position to think from.')
            return { ...(await ask(state as unknown as GameState, player, entry.action as unknown as GameAction)), player, index }
          })
          known.set(entry, asked)
          asked.catch(() => known.delete(entry))
        }
        thoughts.push(await asked)
      }
      if (!gone) setFound({ key, thoughts, failed: false })
    }
    read().catch(() => {
      if (!gone) setFound({ key, thoughts: null, failed: true })
    })
    return () => {
      gone = true
    }
    // Not `history`: a new list after every move, and the past doesn't change with it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, Boolean(history), Boolean(stateAfter), computers.join()])
  return found?.key === key ? found : { thoughts: null, failed: false }
}

/** Where in the log the player of an action placed the markers it came from; -1 if nowhere. */
export function markersBefore(platform: PlatformSlots | undefined, { player, from, turn }: { player: PlayerId | null; from: number; turn: number }): number {
  const history = platform?.logEvents?.state.actionHistory ?? []
  const effective = new Set(resolveHistory(history).effective)
  for (let i = Math.min(from, history.length - 1); i >= 0 && history[i].turn >= turn; i--) {
    if (history[i].action.type === 'PLACE_MARKERS' && history[i].action.playerId === player && effective.has(history[i])) return i
  }
  return -1
}

const OPEN_KEY = 'seven-ages:computer-cards-open'
const listeners = new Set<() => void>()
let open: boolean | null = null

function isOpen(): boolean {
  if (open === null) {
    try {
      open = localStorage.getItem(OPEN_KEY) === '1'
    } catch {
      open = false
    }
  }
  return open
}

/** Whether to show the computer players' cards and coming plans, and the switch for it. Kept on this device. */
export function useOpenCards(): [boolean, (on: boolean) => void] {
  const on = useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    isOpen,
    () => false,
  )
  const set = (next: boolean) => {
    open = next
    try {
      localStorage.setItem(OPEN_KEY, next ? '1' : '0')
    } catch {
      // private mode: not remembered
    }
    for (const listener of listeners) listener()
  }
  return [on, set]
}
