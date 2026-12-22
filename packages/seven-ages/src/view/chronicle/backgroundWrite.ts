// Waiting for something Claude writes in the background (an article, a
// retelling): the server answers at once (`pending`) and stores the result
// later as an ordinary move, which reaches every view like any other. So a
// view waits for its `marker` (the seq of the newest stored article or
// retelling) to change, rather than for the request: a request that waited
// would be cut off by the Supabase gateway at 150 s, locally and hosted.
// A marker that goes back (the newest story was deleted, to be written again)
// is not an arrival: the wait goes on from there.
// The wait is kept per key outside the component, so closing and reopening a
// page keeps showing "writing"; it gives up after WAIT_MS, or after
// BATCH_WAIT_MS when the server sent the request as a batch (`batch` on the
// answer), which can take up to a day. Giving up sooner on a batch would
// invite a "Try again" that pays for a second batch and keeps both replies.

import type { ChronicleAIResponse } from '@game-platform/sdk'
import { useEffect, useState } from 'react'

const WAIT_MS = 7 * 60_000
const BATCH_WAIT_MS = 24 * 60 * 60_000
const waiting = new Map<string, { marker: number | null; at: number; limit: number }>()

export function useBackgroundWrite(key: string, marker: number | null): { busy: boolean; error: string | null; start: (run: () => Promise<ChronicleAIResponse>) => void } {
  const [error, setError] = useState<string | null>(null)
  const [, setTick] = useState(0)
  const w = waiting.get(key)
  if (w && w.marker !== marker) {
    if (w.marker !== null && (marker === null || marker < w.marker)) w.marker = marker
    else waiting.delete(key)
  }
  const live = waiting.get(key)
  const timedOut = !!live && Date.now() - live.at > live.limit
  useEffect(() => {
    if (!live) return
    const t = setInterval(() => setTick((n) => n + 1), 10_000)
    return () => clearInterval(t)
  }, [live])
  const batch = live?.limit === BATCH_WAIT_MS
  useEffect(() => {
    if (!timedOut) return
    waiting.delete(key)
    setError(batch ? 'The batch didn’t end within a day. Try again.' : 'Claude didn’t finish within 7 minutes. Try again.')
  }, [timedOut, key, batch])
  const start = (run: () => Promise<ChronicleAIResponse>) => {
    const entry = { marker, at: Date.now(), limit: WAIT_MS }
    waiting.set(key, entry)
    setError(null)
    setTick((n) => n + 1)
    void run()
      .then((r) => {
        if (r.ok && r.batch && waiting.get(key) === entry) entry.limit = BATCH_WAIT_MS
        if (r.ok && (r.pending || r.stored)) return
        waiting.delete(key)
        setError(r.ok ? (r.note ?? 'It was written but not kept.') : r.error)
      })
      .catch((e: unknown) => {
        waiting.delete(key)
        setError(String((e as Error)?.message ?? e))
      })
      .finally(() => setTick((n) => n + 1))
  }
  return { busy: !!live && !timedOut, error, start }
}
