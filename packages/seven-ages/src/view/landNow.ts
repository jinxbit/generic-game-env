// What an area's land is to the empire taking its action now, against what the
// map prints there (Lior, 26 Dec 2026: "through the current empire eyes"):
// forest that is fertile for an empire in age 6 or 7, and grain or oil an
// empire is not advanced enough to use yet. So the whole map changes with the
// empire acting, whoever holds the land; while none is (markers being placed),
// each area goes by its holder, and land no empire holds is as printed. A forest
// that is something else to its holder, whose age decides its income and the
// defender's bonus, carries a shield saying so (Lior: "the 4 states"). Every
// map and the area's details read it from here, so they agree; the rules
// themselves are in ../data/terrain.ts.

import { effectiveTerrain, grainPays, oilPays, ROUGH_TERRAIN, terrainRow } from '../data/terrain.ts'
import { ageOfEmpire } from '../engine/query.ts'
import type { Empire, EmpireId, GameData, MapArea, Terrain } from '../types.ts'

/** The empire holding an area; a kingdom has no age. */
export function holderOf(g: GameData | undefined, area: MapArea): Empire | undefined {
  const h = g?.areas[area.id]?.heldBy
  return h && h !== 'kingdom' ? g.empires[h] : undefined
}

/** The empire the step is about (building, moving, trading…), if any. */
export function stepEmpire(g: GameData): EmpireId | null {
  const s = g.step
  if ('empireId' in s && typeof s.empireId === 'string') return s.empireId
  if (s.kind === 'trade') return s.trade.empireId
  if ('marker' in s && typeof s.marker === 'string') return g.markers.find((m) => m.id === s.marker)?.empireId ?? null
  return null
}

/** The empire through whose eyes an area's land is shown: the one acting, else its holder. */
export function landEmpire(g: GameData | undefined, area: MapArea): Empire | undefined {
  return g && (g.empires[stepEmpire(g) ?? ''] ?? holderOf(g, area))
}

/** The terrain a land area counts as for an empire (its `landEmpire`), and after a climate collapse for everyone. */
export function terrainNow(g: GameData | undefined, area: MapArea, empire = landEmpire(g, area)): Terrain {
  return effectiveTerrain(area.terrain ?? 'fertile', empire ? ageOfEmpire(empire) : 1, g?.climateCollapsed)
}

/** The printed terrain an area no longer counts as, or null when it still does. */
export function turnedFrom(g: GameData | undefined, area: MapArea): Terrain | null {
  return area.kind === 'land' && area.terrain && terrainNow(g, area) !== area.terrain ? area.terrain : null
}

/** What a forest counts as for the empire holding it, when that isn't what it is to the empire acting; else null. */
export function holderSees(g: GameData | undefined, area: MapArea): Terrain | null {
  const holder = holderOf(g, area)
  if (!holder || area.kind !== 'land' || !area.terrain) return null
  const theirs = terrainNow(g, area, holder)
  return theirs === terrainNow(g, area) ? null : theirs
}

/** One empire's (or two empires') view of a forest, and what follows from it (../data/terrain.ts, ../engine/conflict.ts). */
export interface ForestView {
  empires: Empire[]
  terrain: Terrain
  effects: string
}

/** A printed forest as the empire acting and the one holding it see it, one entry when they agree; none after a climate collapse, or with no empire to ask about. */
export function forestViews(g: GameData, area: MapArea): ForestView[] {
  if (area.kind !== 'land' || area.terrain !== 'forest' || g.climateCollapsed) return []
  const empires = [...new Set([landEmpire(g, area), holderOf(g, area)])].filter((e) => e !== undefined)
  const views: ForestView[] = []
  for (const e of empires) {
    const terrain = terrainNow(g, area, e)
    const same = views.find((v) => v.terrain === terrain)
    if (same) same.empires.push(e)
    else {
      const row = terrainRow(area.terrain, ageOfEmpire(e))
      const rough = ROUGH_TERRAIN.includes(terrain)
      views.push({ empires: [e], terrain, effects: `land income $${row.income}; ${row.defence ? `+${row.defence}` : 'no bonus'} when defending; cavalry, ships and aircraft ${rough ? 'at −1 front and support' : 'at full strength'}` })
    }
  }
  return views
}

/** Why an area's grain or oil is no use to an empire (its `landEmpire`), or null when it is (or there is no empire to ask about). */
export function resourceAsleep(g: GameData | undefined, area: MapArea, resource: 'grain' | 'oil', empire = landEmpire(g, area)): string | null {
  if (!g) return null
  if (g.climateCollapsed) return 'pays nothing since the climate collapsed'
  if (!empire) return null
  const age = ageOfEmpire(empire)
  const until = (from: number, why = '') => `not in use by the ${empire.name.replace(/^The /, '')} until age ${from}${why} (now in age ${age})`
  if (resource === 'oil') return oilPays(age) ? null : until(7)
  return grainPays(terrainNow(g, area, empire), age) ? null : until(5, ', as this isn’t fertile land')
}

/** Whether an area's grain or oil is no use yet to anyone it matters to now: neither the empire acting nor the one holding it, and, for land with neither, no empire in the game. What the "Unused grain & oil" switch takes off the map (Lior, 29 Dec 2026: "irrelevant resources … like oil in early age"). A rival's land keeps a resource the rival can use. */
export function resourceIdle(g: GameData | undefined, area: MapArea, resource: 'grain' | 'oil'): boolean {
  if (!g) return false
  if (g.climateCollapsed) return true
  const near = [landEmpire(g, area), holderOf(g, area)].filter((e) => e !== undefined)
  const empires = near.length ? near : Object.values(g.empires)
  // Nobody has started yet: as for an empire of age 1.
  if (!empires.length) return resource === 'oil' ? !oilPays(1) : !grainPays(effectiveTerrain(area.terrain ?? 'fertile', 1), 1)
  return empires.every((e) => resourceAsleep(g, area, resource, e) !== null)
}
