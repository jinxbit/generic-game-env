import { CE_CARDS } from '../../src/data/cards/ce/index.ts'
import type { EffectArea } from '../areas.ts'

/** Every event of the CE deck once, by the first card that prints it (`c93` is Gold Mine, also on card 156). */
export const area: EffectArea = {
  title: 'Event cards',
  order: 3,
  subjects: CE_CARDS.filter((c, i) => CE_CARDS.findIndex((x) => x.event.name === c.event.name && x.event.text === c.event.text) === i).map((c) => ({ id: `c${c.id - 1000}`, name: c.event.name, text: c.event.text })),
}
