// The Terrain Effects Chart (printed on the map) — movement cost, defence
// modifier and income by terrain and age. PLACEHOLDER values (RULES.md
// AMBIG-1), chosen so the rulebook's own worked examples come out right:
//   - Egypt, fertile with grain and a value-1 city, earns 6 (04.001 example);
//   - Germany, forest with grain and a value-3 city, earns 5 before age 5,
//     7 in age 5 and 8 in ages 6-7 because forest becomes fertile (04.002);
//   - Armenia, mountain, defence 3 (06.030 example); Epirus mountain + river 4.

import type { Terrain } from '../types.ts'

export interface TerrainRow {
  move: number
  defence: number
  income: number
}

const BASE: Record<Terrain, TerrainRow> = {
  fertile: { move: 1, defence: 0, income: 3 },
  forest: { move: 2, defence: 1, income: 2 },
  jungle: { move: 3, defence: 2, income: 1 },
  mountain: { move: 3, defence: 3, income: 1 },
  steppe: { move: 1, defence: 0, income: 1 },
  tundra: { move: 2, defence: 1, income: 0 },
  desert: { move: 2, defence: 1, income: 0 },
}

/** Terrain an area counts as in an age (forest becomes fertile in age 6, 04.002), and after climate collapse (04.015). */
export function effectiveTerrain(terrain: Terrain, age: number, climateCollapsed = false): Terrain {
  if (climateCollapsed) {
    if (terrain === 'fertile' || terrain === 'forest') return 'desert'
    if (terrain === 'jungle') return 'forest'
    if (terrain === 'tundra') return 'fertile'
    return terrain
  }
  if (terrain === 'forest' && age >= 6) return 'fertile'
  return terrain
}

export function terrainRow(terrain: Terrain, age: number, climateCollapsed = false): TerrainRow {
  return BASE[effectiveTerrain(terrain, age, climateCollapsed)]
}

/** Grain income: always for fertile areas, non-fertile only in ages 5-7 (04.003). */
export const GRAIN_INCOME = 2
/** Oil income: age 7 only (04.004). */
export const OIL_INCOME = 3
/** Crossing a river or crossing arrow into an area: +1 defence (06.038). */
export const RIVER_DEFENCE = 1
/** Cavalry, ships and aircraft fight at -1 front and support in forest, jungle and mountain (rules index issue #14). */
export const ROUGH_TERRAIN: Terrain[] = ['forest', 'jungle', 'mountain']
