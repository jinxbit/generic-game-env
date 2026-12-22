import { lazy, type ComponentType, type LazyExoticComponent } from 'react'

/** When this tab last reloaded because a page's code was missing (sessionStorage). */
const RELOADED_AT_KEY = 'lazy-page-reloaded-at'
/** A second failure this soon after a reload means that reloading doesn't help. */
const RELOAD_AGAIN_AFTER_MS = 60_000

/**
 * A routed page whose code is downloaded when it is first opened (App.tsx), so
 * the home page doesn't wait for every game's board.
 */
export function lazyPage(load: () => Promise<ComponentType>): LazyExoticComponent<ComponentType> {
  return lazy(async () => ({ default: await loadOrReload(load) }))
}

/**
 * Runs `load`; if it fails, reloads the tab, once. Build files are named by
 * their content and a deploy replaces them, so a tab opened before one asks for
 * a file that is gone; the reload gets the new build at the same address.
 * Offline, or when it fails again straight after a reload, the error goes to
 * the ErrorBoundary instead.
 */
export async function loadOrReload<T>(load: () => Promise<T>, reload: () => void = () => window.location.reload()): Promise<T> {
  try {
    return await load()
  } catch (error) {
    if (!navigator.onLine || !claimReload()) throw error
    reload()
    // The page is going away: keep showing "Loading…" until it does.
    return new Promise<T>(() => {})
  }
}

/** Notes a reload and allows it, unless there was one just now (or that can't be told). */
function claimReload(): boolean {
  try {
    if (Date.now() - Number(sessionStorage.getItem(RELOADED_AT_KEY)) < RELOAD_AGAIN_AFTER_MS) return false
    sessionStorage.setItem(RELOADED_AT_KEY, String(Date.now()))
    return true
  } catch {
    return false
  }
}
