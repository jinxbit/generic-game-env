// The Terrain Effects Chart printed on the map — movement cost, defence
// modifier and income by terrain. Values from the 7 Ages CE world map
// (VASSAL module 1.0.8, "7Ages CE Worldmap 21 Jun 2026"), with its notes:
//   1. all forests become fertile for age 6 and 7 empires;
//   2. aircraft, naval and cavalry units in forest, jungle or mountains -1
//      front and support;
//   3. tundra and desert don't count during Harvest glory;
//   6. +1 defence if any units enter directly across a river or crossing
//      arrow (+2 if both);
//   9. non-fertile grain only earns (and counts) in ages 5-7.
// Sea 3 and ocean 2 income (from rules version 10; engine/production.ts).

import type { Terrain } from '../types.ts'

export interface TerrainRow {
  move: number
  defence: number
  income: number
}

const BASE: Record<Terrain, TerrainRow> = {
  fertile: { move: 1, defence: 0, income: 3 },
  forest: { move: 1, defence: 1, income: 2 },
  jungle: { move: 2, defence: 2, income: 2 },
  mountain: { move: 2, defence: 3, income: 2 },
  steppe: { move: 1, defence: 0, income: 2 },
  tundra: { move: 2, defence: 1, income: 1 },
  desert: { move: 1, defence: 0, income: 0 },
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
/** Whether an area's grain pays an empire of this age, for the terrain it counts as (`effectiveTerrain`); never after a climate collapse. */
export const grainPays = (terrain: Terrain, age: number, climateCollapsed = false): boolean => !climateCollapsed && (terrain === 'fertile' || age >= 5)
/** Income of a sea and an ocean area its empire controls, from the map's chart (rules version 10, `GameData.lateSpecials`). */
export const SEA_INCOME = 3
export const OCEAN_INCOME = 2
/** Oil income: age 7 only (04.004). */
export const OIL_INCOME = 4
/** Whether an area's oil pays an empire of this age; never after a climate collapse. */
export const oilPays = (age: number, climateCollapsed = false): boolean => !climateCollapsed && age >= 7
/** Crossing a river or crossing arrow into an area: +1 defence (06.038). */
export const RIVER_DEFENCE = 1
/** Cavalry, ships and aircraft fight at -1 front and support in forest, jungle and mountain (rules index issue #14). */
export const ROUGH_TERRAIN: Terrain[] = ['forest', 'jungle', 'mountain']
