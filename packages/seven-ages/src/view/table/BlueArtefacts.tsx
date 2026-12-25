// The blue artefacts an empire has, for its card (./EmpiresPanel.tsx) and its
// tooltip (./EmpireTip.tsx). Lior, 25 Dec 2026: "show which blue artefacts an
// empire has (even if it is from the progress track)". An empire has one by
// owning its counter on the map, or by being at or past its marker on the
// Progress track (08.023), which no area showed. Each says which: the area, or
// the marker's level. `holds` (engine/query.ts) decides, so the list is what
// the rules go by, and with option 16 off only counters count.

import { ARTEFACTS } from '../../data/artefacts.ts'
import type { Ctx } from '../../engine/context.ts'
import { holds } from '../../engine/query.ts'
import type { AreaId, Empire } from '../../types.ts'
import { ArtefactBadge } from '../ArtefactBadge.tsx'
import type { Table } from './context.ts'

export interface BlueArtefact {
  id: string
  /** The areas with the empire's own counter; empty when it has it from the Progress track alone. */
  areas: AreaId[]
  /** The level of its marker on the Progress track, if it has one. */
  level: number | undefined
}

/** The blue artefacts the empire has, in the order of the artefact list. */
export function blueArtefactsOf(ctx: Ctx, e: Empire): BlueArtefact[] {
  return ARTEFACTS.filter((a) => a.colour === 'blue' && holds(ctx, e.id, a.id)).map((a) => ({
    id: a.id,
    areas: Object.entries(ctx.g.areas).flatMap(([area, st]) => (st.artefacts.some((x) => x.id === a.id && x.empireId === e.id) ? [area] : [])),
    level: ctx.g.blueMarkers[a.id],
  }))
}

/** "Blue artefacts: Renaissance (track, level 24) Universal suffrage in Castile". Nothing when it has none. */
export function BlueArtefactsLine({ t, e, className = '' }: { t: Table; e: Empire; className?: string }) {
  const blue = blueArtefactsOf(t.viewCtx, e)
  if (!blue.length) return null
  return (
    <div className={`flex flex-wrap items-center gap-x-2 gap-y-0.5 text-neutral-400 ${className}`} aria-label="Blue artefacts">
      Blue artefacts:
      {blue.map((x) => (
        <span key={x.id} className="inline-flex items-center gap-1">
          <ArtefactBadge id={x.id} ages={false} />
          {x.areas.length > 0 ? (
            <span className="text-neutral-500">in {x.areas.map((a) => t.areaName(a)).join(', ')}</span>
          ) : (
            <span className="whitespace-nowrap text-neutral-500" title={`From the Progress track: every empire at level ${x.level} or beyond has it`}>
              (track, level {x.level})
            </span>
          )}
        </span>
      ))}
    </div>
  )
}
