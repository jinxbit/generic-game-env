// The card registry: every card set the engine knows, by set id. A game's
// deck is the union of the sets named in its options (`cardSets`). Add a set
// by writing a file in this directory (see ./README.md) and listing it here;
// a fan expansion can also bring its own cards (expansions.ts).

import type { Card } from '../../types.ts'
import { SAMPLE_CARDS } from './sample.ts'
import { FAN_CARDS } from './fan/index.ts'
import { CE_CARDS } from './ce/index.ts'

export const CARD_SETS: Record<string, { name: string; cards: Card[] }> = {
  'core-sample': { name: 'Core (sample cards)', cards: SAMPLE_CARDS },
  // The real 7 Ages CE deck (165 cards), transcribed from the VASSAL module. Needs the CE world map.
  ce: { name: '7 Ages CE (165 cards, needs the CE world map)', cards: CE_CARDS },
  ...FAN_CARDS,
}

export const ALL_CARDS: Card[] = Object.values(CARD_SETS).flatMap((set) => set.cards)

const BY_ID = new Map<number, Card>(ALL_CARDS.map((card) => [card.id, card]))

export function cardById(id: number): Card {
  const card = BY_ID.get(id)
  if (!card) throw new Error(`Unknown card ${id}`)
  return card
}

export function hasCard(id: number): boolean {
  return BY_ID.has(id)
}

export function cardsInSets(sets: string[]): number[] {
  return sets.flatMap((s) => CARD_SETS[s]?.cards.map((c) => c.id) ?? [])
}
