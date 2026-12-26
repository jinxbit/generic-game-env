import { ARTEFACTS } from '../../src/data/artefacts.ts'
import type { EffectArea } from '../areas.ts'

/** The seven religions and four governments, with the artefact effects (option 16) in force. */
export const area: EffectArea = {
  title: 'Religions and governments',
  order: 2,
  subjects: ARTEFACTS.filter((a) => a.kind).map((a) => ({ id: a.id, name: a.name, text: [a.condition, a.effect].filter(Boolean).join(' · ') })),
}
