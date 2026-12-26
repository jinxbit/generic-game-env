import { CE_CARDS } from '../../src/data/cards/ce/index.ts'
import type { GloryCategory } from '../../src/types.ts'
import { ambitionOf } from '../../src/view/Ambitions.tsx'
import type { EffectArea } from '../areas.ts'

/** One icon of each kind the cards have, as the game words it when it is worth 2 (where it has a number). */
const icons = new Map<string, GloryCategory>()
for (const c of CE_CARDS.flatMap((x) => x.empire.glory)) if (!icons.has(c.kind)) icons.set(c.kind, { kind: c.kind, n: 2 })

export const area: EffectArea = {
  title: 'Glory and Harvest',
  order: 6,
  subjects: [...icons].map(([id, c]) => {
    const a = ambitionOf(c, null)
    return { id, name: a.label, text: `${a.label}: ${a.pays}` }
  }),
}
