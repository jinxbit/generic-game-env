import { cardById } from '../../src/data/cards/index.ts'
import { PRINTED_CARDS } from '../../src/data/cards/ce/printed.ts'
import { LEADER_TYPE_LABEL } from '../../src/data/leaders.ts'
import type { EffectArea } from '../areas.ts'

/**
 * What holds for every leader, the ten types, and the named leaders of each
 * card (the text is the card's own Leader box: its Leader number and names).
 */
export const area: EffectArea = {
  title: 'Leaders',
  order: 5.5,
  subjects: [
    { id: 'leaders', name: 'All leaders' },
    ...Object.entries(LEADER_TYPE_LABEL).map(([id, name]) => ({ id, name })),
    ...PRINTED_CARDS.filter((p) => p.leaders.includes('~')).map((p) => ({ id: `card-${p.no}`, name: cardById(1000 + p.no).empire.name, text: p.leaders })),
  ],
}
