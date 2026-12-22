// The React half of every registered game (src/games/registry.ts), keyed by
// game id — browser-only, never imported by the Edge Functions. Each game's is
// downloaded when a screen first needs it, so a room of one game doesn't wait
// for the boards of all the others.

import { useEffect, useState } from 'react'
import type { AnyGameUi } from '@game-platform/sdk/ui'
import { loadOrReload } from '../lib/lazyPage'
import './registry'

/** One line per game; the key must be the game's id (gameUi.test.ts checks it). */
export const GAME_UI_LOADERS: Record<string, () => Promise<{ ui: AnyGameUi }>> = {
  'unique-pick': () => import('@game-platform/unique-pick/view'),
  incorporated: () => import('@game-platform/incorporated/view'),
  kogge: () => import('@game-platform/kogge/view'),
  shark: () => import('@game-platform/shark/view'),
  'rise-and-fall': () => import('@game-platform/rise-and-fall/view'),
  'texas-holdem': () => import('@game-platform/texas-holdem/view'),
  bauernschlau: () => import('@game-platform/bauernschlau/view'),
  'magna-grecia': () => import('@game-platform/magna-grecia/view'),
  magic: () => import('@game-platform/magic/view'),
  'seven-ages': () => import('@game-platform/seven-ages/view'),
}

/** What has been downloaded so far, so a screen opened again draws at once. */
const loaded = new Map<string, AnyGameUi>()

/** The UI for `gameType`, or null if this deployment doesn't ship it. */
export async function loadGameUi(gameType: string): Promise<AnyGameUi | null> {
  if (!Object.hasOwn(GAME_UI_LOADERS, gameType)) return null
  const { ui } = await loadOrReload(GAME_UI_LOADERS[gameType])
  loaded.set(gameType, ui)
  return ui
}

/**
 * The UI for `gameType`: undefined while it is downloading (or while
 * `gameType` itself isn't known yet), null if this deployment doesn't ship it.
 * A download that fails for good is thrown to the ErrorBoundary.
 */
export function useGameUi(gameType: string | null): AnyGameUi | null | undefined {
  const [, setArrived] = useState<string | null>(null)
  const [failure, setFailure] = useState<{ gameType: string; error: unknown } | null>(null)

  useEffect(() => {
    if (gameType === null || loaded.has(gameType)) return
    let cancelled = false
    loadGameUi(gameType).then(
      () => {
        if (!cancelled) setArrived(gameType)
      },
      (error: unknown) => {
        if (!cancelled) setFailure({ gameType, error })
      },
    )
    return () => {
      cancelled = true
    }
  }, [gameType])

  if (failure && failure.gameType === gameType) throw failure.error
  if (gameType === null) return undefined
  if (!Object.hasOwn(GAME_UI_LOADERS, gameType)) return null
  return loaded.get(gameType)
}
