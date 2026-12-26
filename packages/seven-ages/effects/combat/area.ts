import { STATS, UNIT_TYPES } from '../../src/data/units.ts'
import { terrainRow } from '../../src/data/terrain.ts'
import type { Terrain, UnitType } from '../../src/types.ts'
import type { EffectArea } from '../areas.ts'

const TERRAINS: Terrain[] = ['fertile', 'forest', 'jungle', 'mountain', 'steppe', 'tundra', 'desert']

/** A counter's front and support in the three shades; the units everybody shares have one. */
function values(t: UnitType): string {
  const of = (shade: 'dark' | 'striped' | 'light') => `${STATS[t.id][shade].front}+${STATS[t.id][shade].support}`
  return ['elephant', 'nuke', 'starwars'].includes(t.cls) ? of('dark') : `dark ${of('dark')}, striped ${of('striped')}, light ${of('light')}`
}

/** The rules of battle: every unit type and every terrain, the general rules, and options 6, 10, 13 and 14. The cards played in battle are in ../events. */
export const area: EffectArea = {
  title: 'Combat',
  order: 3,
  subjects: [
    ...UNIT_TYPES.map((t) => ({ id: t.id, name: t.name, text: `front+support ${values(t)}${t.siege ? ' · siege' : ''}` })),
    ...TERRAINS.map((t) => ({ id: t, name: t, text: `defence +${terrainRow(t, 1).defence}` })),
  ],
}
