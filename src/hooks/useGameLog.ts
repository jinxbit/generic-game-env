import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createGameLogBuilder, type BuiltGameLog, type GameState } from '@game-platform/sdk'
import { loadGameLog, saveGameLog } from '../lib/gameLogCache'

/** How long one slice of the reading may hold the page, in ms. */
const SLICE = 12
/** A log is saved again once this many entries are new: each save writes the whole of it. */
const SAVE_EVERY = 50
/** Shorter games are read in a moment, so nothing is saved of them. */
const WORTH_SAVING = 300

/**
 * The game's narration log (createGameLogBuilder), read a slice at a time: a
 * game of 3,000 moves takes many seconds to replay, which would freeze the
 * page. A short game's, and what a move adds to a log already read, fits in
 * the first slice, done while rendering, so it is there at once.
 *
 * While a long one is being read, `log` is null and `reading` says how far it
 * is; after that a longer catch-up (an undo far back) leaves the last whole
 * log in place until it is done. What was read is kept in this browser for the
 * next visit (../lib/gameLogCache.ts), except of a hidden-information game,
 * whose full log only an admin's browser ever has.
 *
 * `stateAfter` gives the state right after one entry (GameLogBuilder.stateAfter),
 * in slices too.
 *
 * `state` is null when there is no log to read this way (a view-log game).
 */
export function useGameLog(gameId: string | null, genesis: GameState | null, state: GameState | null): { log: BuiltGameLog | null; reading: number | null; stateAfter: (index: number) => Promise<GameState | null> } {
  const history = state?.actionHistory ?? null
  const reader = useMemo(() => (genesis ? { builder: createGameLogBuilder(genesis), saved: 0, asked: false } : null), [genesis])
  const [, setTick] = useState(0)
  const whole = useRef<{ reader: typeof reader; log: BuiltGameLog } | null>(null)

  const first = useMemo(() => {
    if (!reader || !history) return null
    try {
      const steps = reader.builder.walk(history)
      const until = performance.now() + SLICE
      let step = steps.next()
      while (!step.done && performance.now() < until) step = steps.next()
      return { steps, done: step.done ? step.value : null, at: step.done ? history.length : step.value, failed: false }
    } catch {
      return { steps: null, done: null, at: 0, failed: true }
    }
  }, [reader, history])

  useEffect(() => {
    if (!first?.steps || first.done || !reader || !history || !genesis) return
    let gone = false
    const read = async () => {
      let steps = first.steps!
      // Only a reading from the start asks what is saved: later ones go on from what this page has.
      if (!reader.asked && gameId && history.length >= WORTH_SAVING && !state?.hiddenInformationEnabled) {
        reader.asked = true
        const saved = await loadGameLog(gameId, genesis)
        if (gone) return void (reader.asked = false)
        if (saved && saved.count > first.at && reader.builder.restore(saved, history)) {
          reader.saved = saved.count
          steps = reader.builder.walk(history)
        }
      }
      for (;;) {
        const until = performance.now() + SLICE
        let step = steps.next()
        while (!step.done && performance.now() < until) step = steps.next()
        if (step.done) first.done = step.value
        else first.at = step.value
        setTick((n) => n + 1)
        if (step.done) return
        await new Promise((resolve) => setTimeout(resolve))
        if (gone) return
      }
    }
    read().catch(() => {
      first.failed = true
      if (!gone) setTick((n) => n + 1)
    })
    return () => {
      gone = true
    }
    // `first` changes with everything else read here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [first])

  const done = first?.done ?? null
  if (done && whole.current?.log !== done) whole.current = { reader, log: done }
  useEffect(() => {
    if (!done?.ok || !reader || !gameId || !genesis || state?.hiddenInformationEnabled) return
    const count = done.state.actionHistory.length
    if (count < WORTH_SAVING || Math.abs(count - reader.saved) < SAVE_EVERY) return
    reader.saved = count
    const saved = reader.builder.save()
    if (saved) void saveGameLog(gameId, genesis, saved)
    // Once per log read.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [done])

  const stateAfter = useCallback(
    async (index: number) => {
      if (!reader) return null
      const steps = reader.builder.stateAfter(index)
      for (;;) {
        const until = performance.now() + SLICE
        let step = steps.next()
        while (!step.done && performance.now() < until) step = steps.next()
        if (step.done) return step.value
        await new Promise((resolve) => setTimeout(resolve))
      }
    },
    [reader],
  )

  const log = done ?? (first && !first.failed && whole.current?.reader === reader ? whole.current.log : null)
  return { log, reading: log || !first || first.failed || !history?.length ? null : first.at / history.length, stateAfter }
}
