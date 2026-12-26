import { terrainRow } from '../../src/data/terrain.ts'
import type { Terrain } from '../../src/types.ts'
import type { EffectArea } from '../areas.ts'

const TERRAINS: Terrain[] = ['fertile', 'steppe', 'desert', 'forest', 'tundra', 'jungle', 'mountain']

/** The general rules of disorder: temples that cause it, unpaid units, what a disordered area loses, and the ways to remove it. The cards, artefacts, religions and battles that cause or avoid it are in the lists of their own areas. */
export const area: EffectArea = {
  title: 'Disorder',
  order: 8,
  subjects: TERRAINS.map((t) => ({ id: t, name: t, text: `${2 + terrainRow(t, 1).defence} units to remove it` })),
}
