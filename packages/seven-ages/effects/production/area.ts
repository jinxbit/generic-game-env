import { OCEAN_INCOME, SEA_INCOME, terrainRow } from '../../src/data/terrain.ts'
import { UNIT_COST } from '../../src/data/progress.ts'
import { COMMON_POOL, COUNTER_MIX, UNIT_TYPES } from '../../src/data/units.ts'
import type { Terrain, UnitType } from '../../src/types.ts'
import type { EffectArea } from '../areas.ts'

const TERRAINS: Terrain[] = ['fertile', 'forest', 'jungle', 'mountain', 'steppe', 'tundra', 'desert']

/** How many counters there are: in each shade of a counter set, or for all empires together. */
function counters(t: UnitType): string {
  if (t.cls === 'elephant' || t.cls === 'nuke' || t.cls === 'starwars') return `${COMMON_POOL[t.cls]} for all empires together`
  return `counters: dark ${COUNTER_MIX.dark[t.line]}, striped ${COUNTER_MIX.striped[t.line]}, light ${COUNTER_MIX.light[t.line]}`
}

/** Production, and Trade and progress: what every terrain pays, what every unit costs, and the rules round them. */
export const area: EffectArea = {
  title: 'Production and trade',
  order: 8,
  subjects: [
    ...TERRAINS.map((t) => ({ id: t, name: t, text: `income ${terrainRow(t, 1).income}` })),
    { id: 'sea', name: 'Sea', text: `income ${SEA_INCOME}` },
    { id: 'ocean', name: 'Ocean', text: `income ${OCEAN_INCOME}` },
    ...UNIT_TYPES.map((t) => ({ id: t.id, name: t.name, text: `cost ${UNIT_COST[t.cls]} · from level ${t.level} · ${counters(t)}` })),
  ],
}
