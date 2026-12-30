import { useCallback, useEffect, useRef, useState } from 'react'
import type { Action, GameState } from '@game-platform/sdk'
import { accepts, redoesOwnMove, startThought, stillWanted, type Thought } from '../lib/computerPlayers'
import { movePosition, type MovePosition } from '../lib/movePosition'

/** The least time between a computer player's moves, so that they can be followed on the board. */
const PAUSE_MS = 400

/** How long after each failure at one position it tries again; after the last it waits for the game to change or the page to be reloaded. */
export const RETRY_MS = [1000, 3000, 10_000, 30_000]

/**
 * Plays for the computer player whose turn it is (`playerId`, null when it is
 * nobody's): works its move out from `state` and hands it to `submit`, as if
 * someone had made it on this device. Only while `playing`: not during a
 * review, or while a move or an undo is being sent. A state that changes
 * meanwhile drops the thought and starts over, unless only the others acting
 * at the same time have moved: a person who chooses quickly then doesn't wait
 * for it to think from the beginning.
 *
 * The other computer players awaited at the same time (`alongside`) think
 * meanwhile, so that several that each take a few seconds take them together.
 *
 * A move of its own that a Redo would bring back is redone (`redo`) instead.
 *
 * One attempt per position at a time: a move that can't be found (told through
 * `fail`), or that `submit` or `redo` answers false for, is thought of again
 * after a while, a few times (RETRY_MS), once `refresh` has read the game from
 * the server: what the page showed may have been wrong or old, and a game with
 * only computers to move would otherwise stand still until a reload.
 * A tab in the background waits, so that a game left open on two devices
 * isn't usually played by both. Where both are on screen, each move and redo
 * says which position it was made for (movePosition.ts), and the later one is
 * refused.
 */
export function useComputerPlayer(params: { state: GameState | null; playerId: string | null; alongside?: string[]; playing: boolean; submit: (action: Action, position: MovePosition) => Promise<boolean>; redo: (position: MovePosition) => Promise<boolean>; refresh: () => Promise<void>; fail: (message: string) => void }): void {
  const { state, playerId, playing } = params
  const latest = useRef(params)
  latest.current = params
  const tried = useRef(new Set<string>())
  const failures = useRef(new Map<string, number>())
  const retries = useRef(new Set<ReturnType<typeof setTimeout>>())
  const [retried, setRetried] = useState(0)
  const thoughts = useRef(new Map<string, Thought>())
  // The log only ever grows, undo and redo included, so its length names a position. All of them are kept: moves are shown before
  // the server confirms them, so a refused one can put back a position several moves ago.
  const position = state && `${state.gameId}:${state.actionHistory.length}`
  const [visible, setVisible] = useState(() => document.visibilityState !== 'hidden')

  useEffect(() => {
    const update = () => setVisible(document.visibilityState !== 'hidden')
    document.addEventListener('visibilitychange', update)
    return () => document.removeEventListener('visibilitychange', update)
  }, [])

  useEffect(() => {
    const waiting = retries.current
    return () => {
      for (const timer of waiting) clearTimeout(timer)
      waiting.clear()
    }
  }, [])

  const failedAt = useCallback((where: string, id: string) => {
    const before = failures.current.get(where) ?? 0
    failures.current.set(where, before + 1)
    if (before >= RETRY_MS.length) return
    const timer = setTimeout(() => {
      retries.current.delete(timer)
      const again = () => {
        tried.current.delete(where)
        setRetried((n) => n + 1)
      }
      const now = latest.current.state
      // The game has gone on by itself: only for if it comes back here.
      if (!now || `${now.gameId}:${now.actionHistory.length}` !== where) return again()
      thoughts.current.delete(id)
      void latest.current.refresh().catch(() => {}).then(again)
    }, RETRY_MS[before])
    retries.current.add(timer)
  }, [])

  useEffect(() => {
    if (!state || !playerId || !playing || !visible || (position && tried.current.has(position))) return
    let dropped = false
    const here = `${state.gameId}:${state.actionHistory.length}`
    const think = async () => {
      // Its next move was undone and can come back: a null move here is a Redo.
      if (redoesOwnMove(state.actionHistory, playerId)) return null
      const start = (id: string): Thought => {
        const fresh = startThought(state, id)
        // Whoever waits for it hears of its failure; it may be nobody.
        fresh.move.catch(() => {})
        thoughts.current.set(id, fresh)
        return fresh
      }
      const thoughtOf = (id: string): Thought => {
        const held = thoughts.current.get(id)
        return held && stillWanted(held, state, id) ? held : start(id)
      }
      const now = thoughtOf(playerId)
      for (const id of latest.current.alongside ?? []) if (id !== playerId) thoughtOf(id)
      try {
        const action = await now.move
        if (dropped || now.state === state || accepts(state, action)) return action
        return await start(playerId).move
      } catch (error) {
        if (!dropped) thoughts.current.delete(playerId)
        throw error
      }
    }
    void Promise.all([think(), new Promise((resolve) => setTimeout(resolve, PAUSE_MS))]).then(
      ([action]) => {
        if (dropped) return
        tried.current.add(here)
        const made = action ? latest.current.submit(action, movePosition(state, playerId)) : latest.current.redo(movePosition(state, playerId))
        void made.catch(() => false).then((ok) => {
          if (!ok) failedAt(here, playerId)
        })
      },
      (error: unknown) => {
        if (dropped) return
        tried.current.add(here)
        failedAt(here, playerId)
        latest.current.fail(error instanceof Error ? error.message : String(error))
      },
    )
    return () => {
      dropped = true
    }
  }, [state, position, playerId, playing, visible, retried, failedAt])
}
