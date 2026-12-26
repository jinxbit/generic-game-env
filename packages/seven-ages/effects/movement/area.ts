import { terrainRow } from '../../src/data/terrain.ts'
import { STATS, UNIT_TYPES } from '../../src/data/units.ts'
import type { Terrain } from '../../src/types.ts'
import type { EffectArea } from '../areas.ts'

const TERRAINS: Terrain[] = ['fertile', 'forest', 'jungle', 'mountain', 'steppe', 'tundra', 'desert']
/** The points on a counter; the same in all three shades. */
const allowance = (id: string) => [...new Set(Object.values(STATS[id]).map((s) => (s.move >= 99 ? 'unlimited' : s.move)))].join(' or ')

/** The Manoeuvre's movement: every unit type's allowance, every terrain's cost, and the rules of going there. Battles are in ../combat, the canals and Rutters of option 16 in ../artefacts. */
export const area: EffectArea = {
  title: 'Movement',
  order: 7,
  subjects: [
    ...UNIT_TYPES.map((t) => ({ id: t.id, name: t.name, text: `movement ${allowance(t.id)}` })),
    ...TERRAINS.map((t) => ({ id: t, name: t, text: `movement cost ${terrainRow(t, 1).move}` })),
  ],
}
