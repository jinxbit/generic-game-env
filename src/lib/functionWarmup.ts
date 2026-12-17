/**
 * Keeps the Edge Function a player is about to call warm, so their move
 * doesn't wait for a fresh worker to start.
 *
 * The local Edge Runtime (the Supabase CLI's `functions serve`, which the
 * home server runs) retires a worker once it has used 1 s of CPU in total,
 * hard-coded, and after a few minutes of wall clock. Loading every
 * registered game's rules takes much of that second, so an apply-action
 * worker serves only about four moves of a big 7 Ages game before it goes,
 * and the next move waits ~0.8 s for a new one to load. Hosted Supabase
 * boots workers too, after idle time or a deploy.
 *
 * So the client sends a plain OPTIONS request to the function a moment
 * after each write, whenever it becomes this player's turn, and now and then
 * while it stays their turn: if the worker was retired, the new one starts
 * while the player is still thinking. The browser's own CORS preflight for
 * it never reaches the function (the gateway answers those), but the OPTIONS
 * itself does, with no login needed, and the functions answer it before
 * doing anything else (no auth, no database, no rules), so a warm-up costs a
 * worker nothing beyond the start it would have paid for anyway. Each
 * function has its own workers: warming one warms no other.
 */
import { supabaseUrl } from './supabase'

export type WarmableFunction = 'apply-action' | 'undo-action' | 'redo-action' | 'get-game-state'

/** How long after a write to warm the function again: long enough for a worker that just hit its CPU limit to have been retired, so the warm-up reaches its replacement. */
export const WARM_AFTER_WRITE_MS = 1500

const pending = new Map<WarmableFunction, ReturnType<typeof setTimeout>>()

/** Warms `name` after `delayMs`; a second call before then restarts the wait rather than sending twice. Never throws. */
export function warmFunction(name: WarmableFunction, delayMs = 0): void {
  // Tests run the real functions in-process (src/test/supabaseStack/): a
  // stray request after a test ends would only be noise there.
  if (import.meta.env.MODE === 'test') return
  clearTimeout(pending.get(name))
  pending.set(
    name,
    setTimeout(() => {
      pending.delete(name)
      fetch(`${supabaseUrl}/functions/v1/${name}`, { method: 'OPTIONS' }).catch(() => {})
    }, delayMs),
  )
}
