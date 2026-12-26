// Pure map geometry: adjacency, coasts, regions (incl. the seas that belong
// to a region, 11.012) and validation of a map payload (a saved map asset
// comes from a client-writable row, so it must accept anything).

import type { AreaId, MapArea, MapBorder, MapData, MapRegion, Religion, Terrain } from '../types.ts'

export interface MapIndex {
  map: MapData
  area: Map<AreaId, MapArea>
  neighbours: Map<AreaId, AreaId[]>
  border: Map<string, MapBorder>
  coastal: Set<AreaId>
  /** Regions per area, with seas joined to the regions of the land areas they touch (11.012). */
  regionsOf: Map<AreaId, Set<string>>
  /** Continent of each region id. */
  continentOf: Map<string, string>
}

const CACHE = new WeakMap<MapData, MapIndex>()

/**
 * Seas a built-in map joins in open water that its first digitisation had
 * only as a canal, by map id. A game keeps the copy of the map it started
 * with, so these are laid over that copy here, and games already under way
 * get them too: each only allows ship moves that were refused, so every
 * logged game still replays (RULES.md AMBIG-28).
 */
const STRAITS: Record<string, [AreaId, AreaId][]> = {
  'ce-world': [['balticSea', 'northSea']],
}

/**
 * Borders a built-in map lacked when games first started on it, by map id
 * (RULES.md AMBIG-31). A game keeps the copy of the map it started with, so
 * setup adds each to a new game's copy from the rules version it came in with
 * (`since`), or to an older room's: the version 19 one with the `lateBorders`
 * game option, the version 26 one from a turn on with `westMedBorderFromTurn`
 * (./turn.ts); a running game also gets them when it moves to newer rules
 * (./rulesUpdates.ts). Unlike STRAITS they are not laid
 * over games under way: a new neighbour changes more than the moves allowed
 * (a hurricane's reach, reinforcements, aircraft range), so an old log could
 * replay differently.
 */
export const LATE_BORDERS: Record<string, { a: AreaId; b: AreaId; since: number }[]> = {
  // The printed map joins the Black Sea to the Eastern Mediterranean (Lior 2026-12-20).
  // And the Pillars of Hercules to the Western Mediterranean, through the strait (Lior 2026-12-22, AMBIG-38).
  // And the Tasman Sea to the areas round it, New Zealand to the Pacific Islands (read off the printed map 2026-12-24, AMBIG-48).
  // And the Cape Basin to the areas west of it (Lior 2026-12-25, AMBIG-52; FALSE_BORDERS below).
  // And Mordovia to the Caucasus, over land between the Don and the Volga (Lior 2026-12-26, AMBIG-56).
  // And Cis-Alpine to Illyria, at the head of the Adriatic (Lior 2026-12-26, AMBIG-58).
  // And the borders found missing when every one was compared with the printed map (Lior 2026-12-26, AMBIG-59).
  'ce-world': [
    { a: 'blackSea', b: 'easternMediterranean', since: 19 },
    { a: 'pillarsOfHercules', b: 'westernMediterranean', since: 26 },
    { a: 'tasmanSea', b: 'greatAustralianBight', since: 38 },
    { a: 'tasmanSea', b: 'murray', since: 38 },
    { a: 'tasmanSea', b: 'tasmania', since: 38 },
    { a: 'tasmanSea', b: 'newZealand', since: 38 },
    { a: 'pacificIslands', b: 'newZealand', since: 38 },
    { a: 'capeBasin', b: 'westAfricanCoast', since: 43 },
    { a: 'capeBasin', b: 'tristanDeCunha', since: 43 },
    { a: 'capeBasin', b: 'namibia', since: 43 },
    { a: 'mordovia', b: 'caucasus', since: 47 },
    { a: 'cisalpine', b: 'illyria', since: 50 },
    { a: 'england', b: 'theFaeroes', since: 51 },
    { a: 'wales', b: 'theFaeroes', since: 51 },
    { a: 'norway', b: 'balticSea', since: 51 },
    { a: 'donBasin', b: 'blackSea', since: 51 },
    { a: 'gulfOfAlaska', b: 'beringSea', since: 51 },
    { a: 'seaOfJapan', b: 'japaneseCoast', since: 51 },
    { a: 'seaOfJapan', b: 'shikokuKyushu', since: 51 },
    { a: 'javaSea', b: 'bayOfBengal', since: 51 },
    { a: 'javaSea', b: 'northWestCape', since: 51 },
    { a: 'theSolomons', b: 'coralSea', since: 51 },
    { a: 'roaringForties', b: 'greatSouthernOcean', since: 51 },
  ],
}

/**
 * Borders a built-in map had that the printed one doesn't, taken off a game's
 * copy from the rules version `since`, the same way LATE_BORDERS are added.
 * The digitising gave the Cape Basin's western half to the West African Coast
 * and Tristan de Cunha, so both reached The Cape (AMBIG-52).
 * It also put the Irish Sea, the Skagerrak and the water round the Bismarck
 * Archipelago in the wrong sea (AMBIG-59).
 */
export const FALSE_BORDERS: Record<string, { a: AreaId; b: AreaId; since: number }[]> = {
  'ce-world': [
    { a: 'theCape', b: 'westAfricanCoast', since: 43 },
    { a: 'theCape', b: 'tristanDeCunha', since: 43 },
    { a: 'scotland', b: 'bayOfBiscay', since: 51 },
    { a: 'sweden', b: 'northSea', since: 51 },
    { a: 'bismarckArchipelago', b: 'coralSea', since: 51 },
  ],
}

/**
 * Borders a built-in map had as plain land that the printed one draws as a
 * river, made one on a game's copy from the rules version `since`, the same
 * way LATE_BORDERS are added. The lower Don runs behind the word "EUROPE" on
 * the printed map, and the digitising missed it (Lior 2026-12-26, AMBIG-56).
 * So it did the Ural beside Bashkir, along the purple edge of Europe, and the
 * upper Mekong, behind the words "S.E. ASIA" (AMBIG-57).
 */
export const LATE_RIVERS: Record<string, { a: AreaId; b: AreaId; since: number }[]> = {
  'ce-world': [
    { a: 'donBasin', b: 'caucasus', since: 47 },
    { a: 'bashkir', b: 'kalmyk', since: 49 },
    { a: 'bashkir', b: 'transOxiana', since: 49 },
    { a: 'tongKing', b: 'burma', since: 49 },
  ],
}

/**
 * Crossing arrows a built-in map had over a sea they don't cross on the printed
 * one, with the seas they do cross, set on a game's copy from the rules version
 * `since`, the same way LATE_BORDERS are added (AMBIG-59). Three were digitised
 * without a sea, and so could never be crossed (AMBIG-140).
 */
export const LATE_ARROWS: Record<string, { a: AreaId; b: AreaId; seas: AreaId[]; since: number }[]> = {
  'ce-world': [
    { a: 'alaska', b: 'aleutianIs', seas: ['beringSea'], since: 51 },
    { a: 'papua', b: 'bismarckArchipelago', seas: ['theSolomons'], since: 51 },
    { a: 'bismarckArchipelago', b: 'solomons', seas: ['theSolomons'], since: 51 },
    { a: 'denmark', b: 'sweden', seas: ['balticSea'], since: 58 },
    { a: 'formosa', b: 'fukien', seas: ['eastChinaSea', 'southChinaSea'], since: 58 },
    { a: 'labrador', b: 'newfoundland', seas: ['baffinBay'], since: 58 },
  ],
}

/**
 * Areas a built-in map had with another terrain than the printed one, set on a
 * game's copy from the rules version `since`, the same way LATE_BORDERS are
 * added (every land area compared with the printed map 2026-12-26, AMBIG-180).
 */
export const LATE_TERRAIN: Record<string, { area: AreaId; terrain: Terrain; since: number }[]> = {
  'ce-world': [
    { area: 'lowCountries', terrain: 'forest', since: 60 },
    { area: 'cyprus', terrain: 'forest', since: 60 },
    { area: 'kurileIs', terrain: 'forest', since: 60 },
    { area: 'cambodia', terrain: 'fertile', since: 60 },
    { area: 'mindanao', terrain: 'mountain', since: 60 },
  ],
}

/** The map with the borders that rules versions `from` to `version` added (LATE_BORDERS) or made rivers (LATE_RIVERS), without those they took off (FALSE_BORDERS), with the seas they gave the crossing arrows (LATE_ARROWS) and the terrain they corrected (LATE_TERRAIN), as a new object; the map itself when nothing changes. */
export function withLateBorders(map: MapData, version: number, from = 0): MapData {
  const now = (b: { since: number }) => b.since >= from && b.since <= version
  const gone = new Set((FALSE_BORDERS[map.id] ?? []).filter(now).map((b) => key(b.a, b.b)))
  const wet = new Set((LATE_RIVERS[map.id] ?? []).filter(now).map((b) => key(b.a, b.b)))
  const dry = (b: MapBorder) => !b.river && wet.has(key(b.a, b.b))
  const arrows = new Map((LATE_ARROWS[map.id] ?? []).filter(now).map((b) => [key(b.a, b.b), b.seas]))
  const crosses = (b: MapBorder) => b.arrow !== undefined && arrows.has(key(b.a, b.b))
  const kept = map.borders.filter((b) => !gone.has(key(b.a, b.b))).map((b) => (dry(b) ? { ...b, river: true } : crosses(b) ? { ...b, arrow: { seas: [...arrows.get(key(b.a, b.b))!] } } : b))
  const have = new Set(kept.map((b) => key(b.a, b.b)))
  const extra = (LATE_BORDERS[map.id] ?? []).filter((b) => now(b) && !have.has(key(b.a, b.b))).map(({ a, b }) => ({ a, b }))
  const terrain = new Map((LATE_TERRAIN[map.id] ?? []).filter(now).map((x) => [x.area, x.terrain]))
  const areas = terrain.size ? map.areas.map((a) => (terrain.has(a.id) ? { ...a, terrain: terrain.get(a.id) } : a)) : map.areas
  return terrain.size || extra.length || kept.length < map.borders.length || map.borders.some((b) => dry(b) || crosses(b)) ? { ...map, areas, borders: [...kept, ...extra] } : map
}

function key(a: AreaId, b: AreaId): string {
  return a < b ? `${a}|${b}` : `${b}|${a}`
}

export function indexMap(map: MapData): MapIndex {
  const cached = CACHE.get(map)
  if (cached) return cached
  const area = new Map(map.areas.map((a) => [a.id, a]))
  const neighbours = new Map<AreaId, AreaId[]>(map.areas.map((a) => [a.id, []]))
  const border = new Map<string, MapBorder>()
  for (const b of map.borders) {
    if (!area.has(b.a) || !area.has(b.b) || b.a === b.b) continue
    if (border.has(key(b.a, b.b))) continue
    const strait = !b.strait && STRAITS[map.id]?.some(([x, y]) => key(x, y) === key(b.a, b.b))
    border.set(key(b.a, b.b), strait ? { ...b, strait: true } : b)
    neighbours.get(b.a)!.push(b.b)
    neighbours.get(b.b)!.push(b.a)
  }
  const coastal = new Set<AreaId>()
  for (const a of map.areas) {
    if (a.kind !== 'land') continue
    if (neighbours.get(a.id)!.some((n) => area.get(n)!.kind !== 'land')) coastal.add(a.id)
  }
  const continentOf = new Map(map.regions.map((r) => [r.id, r.continent]))
  const regionsOf = new Map<AreaId, Set<string>>()
  for (const a of map.areas) {
    const set = new Set<string>()
    for (const r of a.regions) {
      set.add(r)
      const c = continentOf.get(r)
      if (c) set.add(c)
    }
    regionsOf.set(a.id, set)
  }
  for (const a of map.areas) {
    if (a.kind === 'land') continue
    const set = regionsOf.get(a.id)!
    for (const n of neighbours.get(a.id)!) {
      if (area.get(n)!.kind !== 'land') continue
      for (const r of regionsOf.get(n)!) set.add(r)
    }
  }
  const index: MapIndex = { map, area, neighbours, border, coastal, regionsOf, continentOf }
  CACHE.set(map, index)
  return index
}

export function borderBetween(ix: MapIndex, a: AreaId, b: AreaId): MapBorder | undefined {
  return ix.border.get(key(a, b))
}

export function isLand(ix: MapIndex, a: AreaId): boolean {
  return ix.area.get(a)?.kind === 'land'
}

export function isOcean(ix: MapIndex, a: AreaId): boolean {
  return ix.area.get(a)?.kind === 'ocean'
}

export function isWater(ix: MapIndex, a: AreaId): boolean {
  const k = ix.area.get(a)?.kind
  return k === 'sea' || k === 'ocean'
}

export function inRegion(ix: MapIndex, a: AreaId, region: string): boolean {
  if (region === 'world') return true
  return ix.regionsOf.get(a)?.has(region) ?? false
}

/**
 * Every region an area counts as in, for showing (the area card): its own
 * regions, the continents they lie on, and for a sea the regions of the land
 * it touches (11.012) — exactly what `inRegion` answers. Regions first, then
 * continents, each in the map's own order.
 */
export function regionsOfArea(ix: MapIndex, a: AreaId): MapRegion[] {
  const ids = ix.regionsOf.get(a)
  if (!ids) return []
  const all = ix.map.regions.filter((r) => ids.has(r.id))
  return [...all.filter((r) => !r.isContinent), ...all.filter((r) => r.isContinent)]
}

/** Areas of a river: land areas on a river border (Irrigation, "River area"). */
/** Every religion whose site is printed on the area (11.014). */
export function siteReligions(a: MapArea): Religion[] {
  return a.religiousSites ?? (a.religiousSite ? [a.religiousSite] : [])
}

export function riverAreas(ix: MapIndex): Set<AreaId> {
  const out = new Set<AreaId>()
  for (const b of ix.map.borders) if (b.river) {
    out.add(b.a)
    out.add(b.b)
  }
  return out
}

/** Check a map payload; returns null when it isn't usable. */
export function normalizeMap(raw: unknown): MapData | null {
  if (typeof raw !== 'object' || raw === null) return null
  const m = raw as Partial<MapData>
  if (typeof m.id !== 'string' || typeof m.name !== 'string' || !Array.isArray(m.areas) || !Array.isArray(m.borders) || !Array.isArray(m.regions)) return null
  const ids = new Set<string>()
  for (const a of m.areas) {
    if (typeof a !== 'object' || a === null) return null
    if (typeof a.id !== 'string' || !a.id || ids.has(a.id)) return null
    if (a.kind !== 'land' && a.kind !== 'sea' && a.kind !== 'ocean') return null
    if (a.kind === 'land' && !['fertile', 'forest', 'jungle', 'mountain', 'steppe', 'tundra', 'desert'].includes(a.terrain as string)) return null
    if (typeof a.x !== 'number' || typeof a.y !== 'number' || !Array.isArray(a.regions)) return null
    ids.add(a.id)
  }
  for (const b of m.borders) {
    if (typeof b !== 'object' || b === null || !ids.has(b.a) || !ids.has(b.b)) return null
  }
  if (ids.size < 2) return null
  return JSON.parse(JSON.stringify(m)) as MapData
}
