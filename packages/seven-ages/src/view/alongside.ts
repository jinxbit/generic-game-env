// Choices made at the same time as other players' (action markers, a bid, a
// trade's cards, a battle's commitments), kept while the others make theirs.
//
// The table drops what a player has half chosen once the game moves on, and
// tells that by the length of the log. In a step several players answer at
// once, another's answer lengthens the log too, but changes nothing about the
// question: a computer player's commitment arriving a second into a battle
// would empty the player's own. Nor does saying when to be asked about a
// reaction card (./table/ReactionAsk.tsx) move the game on: half a choice, and
// the pop-up it was said in, stay.

import type { GameState } from '../rules.ts'
import type { GameAction, PlayerId } from '../types.ts'

/** What the others may send while `me` answers the same question; null when nobody answers alongside. */
function alongside(state: GameState, me: PlayerId): GameAction['type'] | null {
  const g = state.game
  // A card or an artefact asks one player at a time.
  if (g.reaction || g.plague || g.nineLives || g.choices?.length || g.window) return null
  const s = g.step
  switch (s.kind) {
    case 'subdeck':
      return 'SUBDECK_PICK'
    case 'markers':
      return 'PLACE_MARKERS'
    case 'bid':
      return 'BID'
    case 'heresyVote':
      return 'HERESY_VOTE'
    case 'trade':
      return s.trade.waiting.includes(me) ? 'TRADE_CARD' : s.trade.settling.includes(me) ? 'TRADE_SETTLE' : null
    case 'conflicts':
      return s.conflict?.sub === 'commit' ? 'COMMIT' : null
    default:
      return null
  }
}

/**
 * What `me` is choosing at, to tell a half-made choice of theirs from a stale one: the player, and the length of the log less the
 * others' answers to the same question, and anyone's ASK_REACTION, at its end. The player too, because at a shared device the next one answers that question on
 * the same page, and must not find the last one's secret choice there.
 */
export function choiceMark(state: GameState, me: PlayerId | null): string {
  const history = state.actionHistory
  let at = history.length
  const type = me && state.pendingPlayerIds.includes(me) ? alongside(state, me) : null
  const skipped = (a: { type: string; playerId?: PlayerId | null }) => a.type === 'ASK_REACTION' || (type !== null && a.type === type && a.playerId !== me)
  while (at > 0 && skipped(history[at - 1].action)) at--
  return `${me ?? ''}@${at}`
}
