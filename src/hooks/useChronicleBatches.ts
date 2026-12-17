import { useCallback, useEffect, useState } from 'react'
import { CHRONICLE_BATCH_POLL_MS, collectChronicleBatches } from '../lib/gameApi'

/**
 * Keeps a game's chronicle batches moving (supabase/functions/chronicle-ai,
 * `collect`): a request to Claude sent through the Message Batches API is
 * answered minutes after it was sent, and nothing on the server wakes up
 * for it. So an open game view asks once when it opens (a batch may have
 * ended while nobody had the game open) and then every
 * CHRONICLE_BATCH_POLL_MS while the server says any are still out; what an
 * ended batch writes arrives as a move. `sent()` restarts the polling after
 * this view sent one. Off (`enabled` false) for a game without a chronicle,
 * or a viewer with no seat.
 */
export function useChronicleBatches(gameId: string | null, enabled: boolean, pollMs = CHRONICLE_BATCH_POLL_MS): { pending: number; sent: () => void } {
  const [pending, setPending] = useState(0)
  const [kick, setKick] = useState(0)
  useEffect(() => {
    if (!gameId || !enabled) return
    // Per run, not a shared ref: a check still in flight when this effect
    // re-runs (a send, a new game) must not start a second polling chain.
    let alive = true
    let timer: ReturnType<typeof setTimeout> | null = null
    const check = async () => {
      const r = await collectChronicleBatches(gameId)
      if (!alive) return
      const out = r.ok ? r.pending : 0
      setPending(out)
      if (out > 0) timer = setTimeout(check, pollMs)
    }
    // Right away when the view opens; a little later after a send, when the batch can't have ended yet.
    timer = setTimeout(check, kick === 0 ? 0 : pollMs)
    return () => {
      alive = false
      if (timer) clearTimeout(timer)
    }
  }, [gameId, enabled, kick, pollMs])
  const sent = useCallback(() => setKick((k) => k + 1), [])
  return { pending, sent }
}
