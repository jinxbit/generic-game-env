/**
 * The game's past as steps to walk (PlatformSlots.pastStates,
 * @game-platform/sdk/ui): what a full-window game builds its own view of
 * history from. Two sources, like history review's: the log replayed from
 * genesis, or — for a redacted viewer of a hidden-information game, who can't
 * replay — their own recorded patches (./viewLogClient.ts), so a past state
 * never shows more than that viewer could see at the time.
 *
 * Pure — no Supabase client — so it can be tested directly.
 */
import { applyLoggedAction, applyViewerEntries, resolveHistory, type GameState, type LoggedAction, type ViewerLogEntry } from '@game-platform/sdk'
import type { PastStates } from '@game-platform/sdk/ui'
import type { ViewLogHistory } from './viewLogClient'

/** Replays the moves in effect. Undone ones are left out altogether: nothing after them builds on them. */
export function replayedPast(genesis: GameState, history: LoggedAction[]): PastStates {
  return {
    start: genesis,
    steps: resolveHistory(history).effective.map((entry) => ({ entry, inEffect: true })),
    next: (before, { entry }) => {
      const result = applyLoggedAction(before, entry)
      if (!result.ok) throw new Error(`Replay failed at ${entry.action.type}: ${result.error}`)
      return result.state
    },
  }
}

/** Folds a viewer's patches. Every entry is a step, undone ones and Undos too: each patch is against the view the one before it left. */
export function viewLogPast(history: ViewLogHistory): PastStates {
  const entries = history.entries as unknown as LoggedAction[]
  const effective = new Set(resolveHistory(entries).effective)
  return {
    start: { ...history.genesisView, actionHistory: [] },
    steps: entries.map((entry) => ({ entry, inEffect: effective.has(entry) })),
    next: (before, { entry }) => ({ ...applyViewerEntries(before, [entry as unknown as ViewerLogEntry]), actionHistory: [] }),
  }
}
