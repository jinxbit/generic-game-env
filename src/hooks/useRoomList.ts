import { useCallback, useEffect, useRef, useState } from 'react'
import { toAppError, type AppError } from '../lib/errors'
import { useRefetchOnVisible } from './useRefetchOnVisible'

/**
 * A list-of-rooms screen's data: loaded when `viewer` (the signed-in user, or
 * null to hold off) is known, again on every return to the tab. Keyed on who
 * is looking, not on the session object, which Supabase replaces on every
 * token refresh and return to the tab: the list would blank and load twice.
 *
 * A failed refresh over a list that is already showing stays silent — a phone
 * often wakes before its connection does, and the next return tries again —
 * and a later success clears the error of a failed first load.
 */
export function useRoomList<T>(viewer: string | null, load: (viewer: string) => Promise<T>, failure: string): { entries: T | null; error: AppError | null; dismissError: () => void } {
  const [entries, setEntries] = useState<T | null>(null)
  const [error, setError] = useState<AppError | null>(null)
  const loadRef = useRef(load)
  loadRef.current = load
  /** The latest request; an older answer arriving after a newer one is dropped. */
  const requestRef = useRef(0)
  const hasEntriesRef = useRef(false)

  const refresh = useCallback(
    async (forViewer: string) => {
      const request = ++requestRef.current
      try {
        const fresh = await loadRef.current(forViewer)
        if (request !== requestRef.current) return
        hasEntriesRef.current = true
        setEntries(fresh)
        setError(null)
      } catch (err) {
        if (request === requestRef.current && !hasEntriesRef.current) setError(toAppError(err, failure))
      }
    },
    [failure],
  )

  useEffect(() => {
    // Nothing of the previous viewer's, on screen or still on its way.
    requestRef.current++
    hasEntriesRef.current = false
    setEntries(null)
    setError(null)
    if (viewer !== null) void refresh(viewer)
  }, [viewer, refresh])

  useRefetchOnVisible(() => {
    if (viewer !== null) void refresh(viewer)
  })

  return { entries, error, dismissError: () => setError(null) }
}
