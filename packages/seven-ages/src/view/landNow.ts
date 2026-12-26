// What an area's land is worth to the empire holding it now, against what the
// map prints there (Lior, 26 Dec 2026): forest that has turned fertile for an
// empire in age 6 or 7, and grain or oil its holder is not advanced enough to
// use yet. Every map and the area's details read it from here, so they agree;
// the rules themselves are in ../data/terrain.ts. Land no empire holds shows
// what is printed, as whose age would count isn't known.

import { effectiveTerrain, grainPays, oilPays } from '../data/terrain.ts'
import { ageOfEmpire } from '../engine/query.ts'
import type { Empire, GameData, MapArea, Terrain } from '../types.ts'

/** The empire holding an area; a kingdom has no age. */
export function holderOf(g: GameData | undefined, area: MapArea): Empire | undefined {
  const h = g?.areas[area.id]?.heldBy
  return h && h !== 'kingdom' ? g.empires[h] : undefined
}

/** The terrain a land area counts as now: by its holder's age, and after a climate collapse for everyone. */
export function terrainNow(g: GameData | undefined, area: MapArea): Terrain {
  const printed = area.terrain ?? 'fertile'
  const holder = holderOf(g, area)
  return effectiveTerrain(printed, holder ? ageOfEmpire(holder) : 1, g?.climateCollapsed)
}

/** The printed terrain an area no longer counts as, or null when it still does. */
export function turnedFrom(g: GameData | undefined, area: MapArea): Terrain | null {
  return area.kind === 'land' && area.terrain && terrainNow(g, area) !== area.terrain ? area.terrain : null
}

/** Why an area's grain or oil pays its holder nothing, or null when it pays (or no empire holds the area). */
export function resourceAsleep(g: GameData | undefined, area: MapArea, resource: 'grain' | 'oil'): string | null {
  if (!g) return null
  if (g.climateCollapsed) return 'pays nothing since the climate collapsed'
  const holder = holderOf(g, area)
  if (!holder) return null
  const age = ageOfEmpire(holder)
  if (resource === 'oil') return oilPays(age) ? null : `not in use until age 7 (its empire is in age ${age})`
  return grainPays(terrainNow(g, area), age) ? null : `not in use until age 5, as the land isn’t fertile (its empire is in age ${age})`
}
