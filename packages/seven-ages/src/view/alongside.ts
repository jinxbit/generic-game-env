// Choices made at the same time as other players' (action markers, a bid, a
// trade's cards, a battle's commitments), kept while the others make theirs.
//
// The table drops what a player has half chosen once the game moves on, and
// tells that by the length of the log. In a step several players answer at
// once, another's answer lengthens the log too, but changes nothing about the
// question: a computer player's commitment arriving a second into a battle
// would empty the player's own.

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

/** How far the game has come for what `me` is choosing: the length of the log, less the others' answers to the same question at its end. */
export function choiceMark(state: GameState, me: PlayerId | null): number {
  const history = state.actionHistory
  let at = history.length
  const type = me && state.pendingPlayerIds.includes(me) ? alongside(state, me) : null
  while (type && at > 0 && history[at - 1].action.type === type && history[at - 1].action.playerId !== me) at--
  return at
}
