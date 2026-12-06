// One narrative feed builder per game for the view (chronicleFeed.ts's
// feedBuilder): the Chronicle tab's Copy replays only the log entries added
// since the last copy instead of the whole game.

import { feedBuilder, type FeedBuilder, type NarrativeFeed } from '../chronicleFeed.ts'
import type { GameState } from '../rules.ts'

const builders = new Map<string, FeedBuilder>()
const last = new Map<string, NarrativeFeed>()

/** The game's narrative feed now, kept per game between calls. */
export function cachedFeed(state: GameState): NarrativeFeed {
  let b = builders.get(state.gameId)
  if (!b) {
    b = feedBuilder()
    builders.set(state.gameId, b)
  }
  const feed = b.advance(state)
  last.set(state.gameId, feed)
  return feed
}

/**
 * The feed as last built for this game, without building it (null if it never
 * was): the follow pages use it for leaders gone from the map and battle
 * events when a Copy has built it, and do without when not — building it
 * first can take seconds on a long game.
 */
export function lastFeed(gameId: string): NarrativeFeed | null {
  return last.get(gameId) ?? null
}
