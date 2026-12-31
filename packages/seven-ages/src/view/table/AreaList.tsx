// What every list of areas in the panels shares (Lior, 31 Dec 2026):
//
// HighlightAreas: a button that shows the list on the map. While it is on, the
// list's areas are outlined and every other area is darkened (Table.lit,
// ./MapTable.tsx), and the map zooms out where that is needed to fit them. It
// stays on, following the list as the plan changes it, until it is pressed
// again, another list's is pressed, or the list is gone. Where the battle
// board covers the map there is none.
//
// AreasByRegion: the list's buttons, a long one under the names of the regions
// its areas are in (../areaGroups.ts groupAreasByRegion).

import { Fragment, useEffect, useId, type ReactNode } from 'react'
import type { AreaId } from '../../types.ts'
import { groupAreasByRegion } from '../areaGroups.ts'
import { MapIcon } from '../icons.tsx'
import type { Table } from './context.ts'

/** A list with more areas than this goes by region. */
export const BY_REGION_OVER = 6

/** `of`: what the areas are, for screen readers, where a panel has several lists. */
export function HighlightAreas({ t, areas, of, className = '' }: { t: Table; areas: AreaId[]; of?: string; className?: string }) {
  const id = useId()
  const { lit, setLit } = t
  const on = lit?.by === id
  const key = areas.join('|')
  // The list changed while it is shown: so does the map.
  useEffect(() => {
    setLit((x) => (x?.by !== id ? x : key ? { by: id, areas: key.split('|') } : null))
  }, [id, key, setLit])
  useEffect(() => () => setLit((x) => (x?.by === id ? null : x)), [id, setLit])
  if (!areas.length) return null
  return (
    <button
      type="button"
      data-key-role="none"
      aria-pressed={on}
      aria-label={`Highlight on the map${of ? `: ${of}` : ''}`}
      title={on ? 'Stop highlighting these areas' : 'Highlight all these areas on the map'}
      className={`inline-flex min-h-7 items-center gap-1 rounded border px-1.5 text-[11px] font-normal ${on ? 'border-amber-400 bg-amber-900/60 text-amber-100' : 'border-neutral-700 text-neutral-300 hover:bg-neutral-800'} ${className}`}
      onClick={() => {
        setLit(on ? null : { by: id, areas })
        if (!on) t.centre(areas)
      }}
    >
      <MapIcon className="h-3.5 w-3.5" />
      Highlight
    </button>
  )
}

/** `children`: one area's button. The order given is kept inside each region. */
export function AreasByRegion({ t, areas, children }: { t: Table; areas: AreaId[]; children: (area: AreaId) => ReactNode }) {
  const buttons = (ids: AreaId[]) => (
    <div className="flex flex-wrap gap-1.5">
      {ids.map((a) => (
        <Fragment key={a}>{children(a)}</Fragment>
      ))}
    </div>
  )
  if (areas.length <= BY_REGION_OVER) return buttons(areas)
  return (
    <div className="flex flex-col gap-1.5">
      {groupAreasByRegion(t.g.map, areas).map((grp) => (
        <div key={grp.name} role="group" aria-label={grp.name}>
          <div className="mb-0.5 text-[10px] tracking-wide text-neutral-500 uppercase">{grp.name}</div>
          {buttons(grp.areas)}
        </div>
      ))}
    </div>
  )
}
