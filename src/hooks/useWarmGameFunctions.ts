import { useEffect } from 'react'
import { WARM_AFTER_WRITE_MS, warmFunction } from '../lib/functionWarmup'

/** While it stays this player's turn, warm apply-action this often — under the local Edge Runtime's few minutes of worker wall clock. */
const REWARM_EVERY_MS = 60_000
/** Stop re-warming after this long without a new state: the player has likely walked away. The next state or a return to the tab starts again. */
const REWARM_FOR_MS = 15 * 60_000

/**
 * Warms apply-action (src/lib/functionWarmup.ts) while `canAct`: soon after
 * it becomes true or `stateKey` changes, when the tab comes back into view,
 * and every minute for a while after, so the move the player is choosing
 * meets a worker that has already started.
 */
export function useWarmGameFunctions(canAct: boolean, stateKey: unknown): void {
  useEffect(() => {
    if (!canAct) return
    const startedAt = Date.now()
    const warmIfVisible = () => {
      if (document.visibilityState === 'visible') warmFunction('apply-action')
    }
    // Not at once: a new state often follows this player's own write, whose
    // worker may still be retiring, and a call without a delay would cancel the
    // delayed warm-up that write scheduled (invokeGameFunction, gameApi.ts).
    if (document.visibilityState === 'visible') warmFunction('apply-action', WARM_AFTER_WRITE_MS)
    const timer = setInterval(() => {
      if (Date.now() - startedAt > REWARM_FOR_MS) clearInterval(timer)
      else warmIfVisible()
    }, REWARM_EVERY_MS)
    document.addEventListener('visibilitychange', warmIfVisible)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', warmIfVisible)
    }
  }, [canAct, stateKey])
}
