// Fan expansion cards. Add a file per expansion here, export its cards and
// list it below; then switch the set on for a game with the `cardSets`
// option. Use card ids from 1000 up so they never collide with the core deck.
// See ../README.md for the card format and ../../../expansions.ts for adding
// rules (hooks) that new cards need.

import type { Card } from '../../../types.ts'

export const FAN_CARDS: Record<string, { name: string; cards: Card[] }> = {
  // 'my-expansion': { name: 'My expansion', cards: MY_EXPANSION_CARDS },
}
