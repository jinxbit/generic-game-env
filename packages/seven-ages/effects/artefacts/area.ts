import { ARTEFACTS } from '../../src/data/artefacts.ts'
import type { EffectArea } from '../areas.ts'

/** Every artefact but the religions and governments (../faiths), with the artefact effects (option 16) in force. */
export const area: EffectArea = {
  title: 'Artefacts',
  order: 1,
  subjects: ARTEFACTS.filter((a) => !a.kind).map((a) => ({ id: a.id, name: a.name, text: [a.condition, a.effect].filter(Boolean).join(' · ') })),
}
