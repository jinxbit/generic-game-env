import { useEffect, useRef, useState } from 'react'
import type { Action, GameState } from '@game-platform/sdk'
import { redoesOwnMove, thinkOfMove } from '../lib/computerPlayers'

/** The least time between a computer player's moves, so that they can be followed on the board. */
const PAUSE_MS = 400

/**
 * Plays for the computer player whose turn it is (`playerId`, null when it is
 * nobody's): works its move out from `state` and hands it to `submit`, as if
 * someone had made it on this device. Only while `playing`: not during a
 * review, or while a move or an undo is being sent. A state that changes
 * meanwhile drops the thought and starts over.
 *
 * A move of its own that a Redo would bring back is redone (`redo`) instead.
 *
 * One attempt per position: a move that can't be found or sent says so through
 * `fail` and isn't tried again until the game changes or the page reloads.
 * A tab in the background waits, so that a game left open on two devices
 * isn't played by both.
 */
export function useComputerPlayer(params: { state: GameState | null; playerId: string | null; playing: boolean; submit: (action: Action) => Promise<void>; redo: () => Promise<void>; fail: (message: string) => void }): void {
  const { state, playerId, playing } = params
  const latest = useRef(params)
  latest.current = params
  const tried = useRef(new Set<string>())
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
    if (!state || !playerId || !playing || !visible || (position && tried.current.has(position))) return
    let dropped = false
    // Its next move was undone and can come back: a null move here is a Redo.
    const move = redoesOwnMove(state.actionHistory, playerId) ? null : thinkOfMove(state, playerId)
    void Promise.all([move, new Promise((resolve) => setTimeout(resolve, PAUSE_MS))]).then(
      ([action]) => {
        if (dropped) return
        tried.current.add(`${state.gameId}:${state.actionHistory.length}`)
        void (action ? latest.current.submit(action) : latest.current.redo())
      },
      (error: unknown) => {
        if (dropped) return
        tried.current.add(`${state.gameId}:${state.actionHistory.length}`)
        latest.current.fail(error instanceof Error ? error.message : String(error))
      },
    )
    return () => {
      dropped = true
    }
  }, [state, position, playerId, playing, visible])
}
