import { useEffect, useRef, useState } from 'react'
import { applyAction, type Action, type GameState, type LoggedAction } from '@game-platform/sdk'
import type { ReplayStart } from '@game-platform/sdk/ui'
import { thinkOfMove } from '../lib/computerPlayers'
import { cryptoRandomSource } from '../lib/randomSource'

export interface ReplayRun {
  start: ReplayStart
  /** The game's own state there, as a report keeps it. */
  before: GameState
  /** The position it began from, then the one after each move: the last is on screen. */
  states: GameState[]
  /** The moves made since. */
  moves: LoggedAction[]
  /** The seat's part is over (ReplayStart.done). */
  done: boolean
  /** Whose answer the computer player is working out. */
  answering: string | null
  error: string | null
}

const runOf = (start: ReplayStart, before: GameState, states: GameState[]): ReplayRun => {
  const now = states[states.length - 1]
  const moves = now.actionHistory.slice(before.actionHistory.length)
  return { start, before, states, moves, done: start.done(before, now, moves), answering: null, error: null }
}

/**
 * A turn played again on the side (PlatformSlots.startReplay): the moves run
 * through the same rules here in the page, with dice of their own, and nothing
 * is written. One seat is played by the person at the screen, whoever's it is;
 * the computer player answers for everybody else until the seat's part is done.
 *
 * The positions carry a room id of their own, so what a game's view remembers
 * per room (a plan not sent yet) stays the real game's.
 */
export function useReplay() {
  const [run, setRun] = useState<ReplayRun | null>(null)
  // Moves can come one after the other before the page has drawn the first.
  const latest = useRef<ReplayRun | null>(null)
  const show = (next: ReplayRun | null) => {
    latest.current = next
    setRun(next)
  }

  const play = (action: Action): boolean => {
    const at = latest.current
    if (!at) return false
    const result = applyAction(at.states[at.states.length - 1], action, { random: cryptoRandomSource })
    show(result.ok ? runOf(at.start, at.before, [...at.states, result.state]) : { ...at, error: result.error })
    return result.ok
  }
  const playLatest = useRef(play)
  playLatest.current = play

  const now = run?.states[run.states.length - 1] ?? null
  const seat = run?.start.playerId
  const other = now && !run!.done && now.status === 'active' && !now.pendingPlayerIds.includes(seat!) ? (now.pendingPlayerIds[0] ?? null) : null
  useEffect(() => {
    if (!now || !other) return
    let gone = false
    const stillHere = () => !gone && latest.current?.states[latest.current.states.length - 1] === now
    show({ ...latest.current!, answering: other })
    thinkOfMove(now, other).then(
      (action) => stillHere() && playLatest.current(action),
      (e: unknown) => stillHere() && show({ ...latest.current!, answering: null, error: e instanceof Error ? e.message : String(e) }),
    )
    return () => {
      gone = true
    }
  }, [now, other])

  return {
    run,
    begin: (start: ReplayStart, before: GameState) => show(runOf(start, before, [{ ...before, gameId: `${before.gameId}:replay` }])),
    play,
    /** Takes back the seat's last move, and what was answered to it. */
    undo: () => {
      const at = latest.current
      if (!at) return
      const last = at.moves.findLastIndex((x) => x.action.playerId === at.start.playerId)
      if (last >= 0) show(runOf(at.start, at.before, at.states.slice(0, last + 1)))
    },
    end: () => show(null),
  }
}
