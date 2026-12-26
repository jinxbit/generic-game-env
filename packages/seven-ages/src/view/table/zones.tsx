// The Zones map mode: which continent and region every land area belongs to
// (Lior, 26 Dec 2026: "a zone map mode (listing continent, regions, etc)"), as
// glory, start conditions and events ask for them.
//
// Each continent has a family of colours and each of its regions one of them;
// land in no smaller region (most of Europe, all of Africa) wears the
// continent's own, and land in no region at all (the Pacific islands) stays
// muted. Every zone's name is written across its land, like the
// religion map's faiths (../realmLabels.ts `Grouping`). Seas stay uncoloured:
// one counts in every region it touches (11.012), often several, which its
// area card lists. The key lists the continents with their regions; pressing
// one shows its land on the map. All read from the map's own data, so any map
// asset gets it.

import { useMemo, useState } from 'react'
import type { AreaId, MapData, MapRegion } from '../../types.ts'
import type { Table } from './context.ts'

export interface Zone {
  region: MapRegion
  colour: string
  /** Every land area in it: a continent's include its regions'. */
  lands: AreaId[]
}

export interface ContinentZone extends Zone {
  /** Its smaller regions, in the map's order. */
  regions: Zone[]
  /** Its land in none of them. */
  rest: AreaId[]
}

/** Each continent's hues, in the map's order: from, to, and its own land's. None is red, which reads as disorder on the map. */
const HUES: [number, number, number][] = [
  [190, 245, 215],
  [30, 50, 38],
  [70, 172, 125],
  [275, 325, 300],
]

function hex(h: number, s: number, l: number): string {
  const f = (n: number) => {
    const k = (n + h / 30) % 12
    return Math.round(255 * (l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1))))
      .toString(16)
      .padStart(2, '0')
  }
  return `#${f(0)}${f(8)}${f(4)}`
}

/** The map's continents that have land, each with its regions, coloured. */
export function zonesOf(map: MapData): ContinentZone[] {
  const land = map.areas.filter((a) => a.kind === 'land')
  const inside = (r: MapRegion) => land.filter((a) => a.regions.includes(r.id)).map((a) => a.id)
  return map.regions
    .filter((r) => r.isContinent)
    .map((c, i) => {
      const [from, to, own] = HUES[i % HUES.length]
      const smaller = map.regions.filter((r) => !r.isContinent && r.continent === c.id).map((region) => ({ region, lands: inside(region) })).filter((z) => z.lands.length)
      // Light and dark by turns as well as in hue, so two regions side by side are told apart.
      const regions = smaller.map((z, k) => ({ ...z, colour: hex(from + ((to - from) * k) / Math.max(1, smaller.length - 1), 0.62, k % 2 ? 0.66 : 0.46) }))
      const named = new Set(regions.flatMap((z) => z.lands))
      const lands = [...new Set([...inside(c), ...named])]
      return { region: c, colour: hex(own, 0.3, 0.55), lands, regions, rest: lands.filter((a) => !named.has(a)) }
    })
    .filter((c) => c.lands.length)
}

/** Land in no region, not even a continent: the CE map's Pacific islands. */
export function unzonedLand(map: MapData): AreaId[] {
  const zoned = new Set(zonesOf(map).flatMap((c) => c.lands))
  return map.areas.filter((a) => a.kind === 'land' && !zoned.has(a.id)).map((a) => a.id)
}

/** Each land area's colour and the name written across its zone: its smallest region's, else its continent's. */
export function zoneTint(map: MapData): { tint: Record<AreaId, string>; names: Record<AreaId, string> } {
  const tint: Record<AreaId, string> = {}
  const names: Record<AreaId, string> = {}
  const paint = (areas: AreaId[], z: Zone) => {
    for (const a of areas) {
      tint[a] = z.colour
      names[a] = z.region.name
    }
  }
  for (const c of zonesOf(map)) {
    paint(c.rest, c)
    for (const r of c.regions) paint(r.lands, r)
  }
  return { tint, names }
}

/** The Zones map's key, under the mode bar: each continent with its regions and how many land areas each has. Open at first on a desktop, folded on a phone, like the religion map's. */
export function ZoneKey({ t, compact = false }: { t: Table; compact?: boolean }) {
  const [open, setOpen] = useState(!compact)
  const map = t.g.map
  const zones = useMemo(() => zonesOf(map), [map])
  const none = useMemo(() => unzonedLand(map), [map])
  const button = (z: Zone, chip: boolean, className = '') => (
    <button key={z.region.id} type="button" className={`rounded px-1 text-left hover:bg-neutral-800 ${compact ? 'py-1.5' : 'py-0.5'} ${className}`} title={`Show ${z.region.name} on the map`} onClick={() => t.showAreas(z.lands)}>
      {chip && <span className="mr-1 inline-block h-2.5 w-2.5 rounded-sm align-[-1px]" style={{ background: z.colour }} aria-hidden />}
      {z.region.name} <span className="font-normal text-neutral-400">{z.lands.length}</span>
    </button>
  )
  return (
    <div className="pointer-events-auto max-w-xs rounded border border-neutral-700 bg-neutral-900/90 px-2 py-1.5 text-xs text-neutral-200" role="group" aria-label="Continents and regions">
      <button type="button" className="flex w-full items-center justify-between gap-2 text-left text-neutral-300 hover:text-white" aria-expanded={open} onClick={() => setOpen(!open)} title={open ? 'Hide the continents and regions' : 'Show the continents and regions'}>
        <span className="font-semibold">Continents and regions</span>
        <span aria-hidden>{open ? '▴' : '▾'}</span>
      </button>
      {open && (
        <div className="mt-1 flex flex-col gap-1">
          {zones.map((c) => (
            <div key={c.region.id}>
              {/* A continent all of whose land is in smaller regions has no colour of its own on the map. */}
              {button(c, c.rest.length > 0, 'font-semibold')}
              {c.regions.length > 0 && <div className="flex flex-wrap gap-x-1 pl-2">{c.regions.map((r) => button(r, true))}</div>}
            </div>
          ))}
          {none.length > 0 && (
            <button type="button" className={`self-start rounded px-1 text-left text-neutral-300 hover:bg-neutral-800 ${compact ? 'py-1.5' : 'py-0.5'}`} title="Show the land in no region on the map" onClick={() => t.showAreas(none)}>
              In no region <span className="text-neutral-400">{none.length}</span>
            </button>
          )}
          <div className="text-[11px] text-neutral-500">Number of land areas; a continent’s includes its regions’. A sea counts in every region it touches.</div>
        </div>
      )}
    </div>
  )
}
