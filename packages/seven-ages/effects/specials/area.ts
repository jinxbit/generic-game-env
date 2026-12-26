import { cardById } from '../../src/data/cards/index.ts'
import { PRINTED_CARDS } from '../../src/data/cards/ce/printed.ts'
import type { EffectArea } from '../areas.ts'

/**
 * Every empire card with a special, or with glory it earns at once (the gold
 * box), by its printed number. The text is the card's own, as the game shows it.
 */
export const area: EffectArea = {
  title: 'Empire specials',
  order: 5,
  subjects: PRINTED_CARDS.filter((p) => (p.special && p.special !== 'None') || p.immediate).map((p) => ({
    id: `card-${p.no}`,
    name: cardById(1000 + p.no).empire.name,
    text: [p.special === 'None' ? '' : p.special, p.immediate ? `Glory at once: ${p.immediate}` : ''].filter(Boolean).join(' / ').replaceAll('\n', ' '),
  })),
}
