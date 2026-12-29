// Rivers as wholes, for Irrigation (rules version 46, RULES.md AMBIG-55):
// which borders are one river (../data/rivers.ts on the CE map; elsewhere,
// river borders that share an area), and which areas the Irrigation markers on
// the map water. Worked out from the markers each time, so the water stops
// with the marker.

import { ageOf } from '../data/progress.ts'
import { CANAL_BANKS, RIVERS } from '../data/rivers.ts'
import type { AreaId, MapData } from '../types.ts'
import type { Ctx } from './context.ts'
import { areaEntries, markersOf } from './query.ts'

const KNOWN = new WeakMap<MapData, AreaId[][]>()

const key = (a: AreaId, b: AreaId) => (a < b ? `${a}|${b}` : `${b}|${a}`)

/** The map's rivers, each as the land areas along it. */
export function riversOf(map: MapData): AreaId[][] {
  const hit = KNOWN.get(map)
  if (hit) return hit
  const left = new Map(map.borders.filter((b) => b.river).map((b) => [key(b.a, b.b), [b.a, b.b] as AreaId[]]))
  const out: AreaId[][] = []
  for (const borders of Object.values(RIVERS)) {
    const here = borders.filter(([a, b]) => left.delete(key(a, b)))
    if (here.length) out.push([...new Set(here.flat())])
  }
  // Borders the table doesn't know: those that touch are one river.
  while (left.size) {
    const [[first, ends]] = left
    left.delete(first)
    const river = new Set(ends)
    for (let grew = true; grew; ) {
      grew = false
      for (const [k, [a, b]] of left) if (river.has(a) || river.has(b)) {
        left.delete(k)
        river.add(a).add(b)
        grew = true
      }
    }
    out.push([...river])
  }
  KNOWN.set(map, out)
  return out
}

/** The rivers along each area asked about, by the map's rivers: asked for the income of every area, over and over. */
const ALONG = new WeakMap<AreaId[][], Map<AreaId, AreaId[][]>>()

/** Whether an Irrigation marker on the map waters this land area: both lie along one river. */
export function irrigated(ctx: Ctx, area: AreaId): boolean {
  const all = riversOf(ctx.g.map)
  let along = ALONG.get(all)
  if (!along) ALONG.set(all, (along = new Map()))
  let rivers = along.get(area)
  if (!rivers) along.set(area, (rivers = all.filter((r) => r.includes(area))))
  const markers = rivers.length ? markersOf(ctx, 'irrigation') : undefined
  if (markers) return markers.some(({ area: a }) => rivers.some((r) => r.includes(a)))
  return rivers.length > 0 && areaEntries(ctx.g).some(([a, st]) => st.artefacts.some((mk) => mk.id === 'irrigation') && rivers.some((r) => r.includes(a)))
}

/** The built canal along the border between two land areas, which counts as a river in a conflict (Great Canal). */
export function canalBetween(ctx: Ctx, a: AreaId, b: AreaId): boolean {
  // Without option 16 every canal is a river while any empire is in ages 5-7 (Terrain Effects Chart, note 7; rules version 54).
  if (ctx.g.printedCombat && !ctx.opts.artefactEffects) return a !== b && Object.values(ctx.g.empires).some((e) => ageOf(e.level) >= 5) && Object.values(CANAL_BANKS).some((bank) => bank.includes(a) && bank.includes(b))
  return Object.entries(CANAL_BANKS).some(([canal, bank]) => bank.includes(a) && bank.includes(b) && a !== b && ctx.g.canals.some((c) => c.canal === canal && ctx.g.areas[c.area]?.artefacts.some((mk) => mk.id === 'greatCanal')))
}
