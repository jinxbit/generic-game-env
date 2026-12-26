// The artefacts an empire has, for its card (./EmpiresPanel.tsx) and its
// tooltip (./EmpireTip.tsx): one list of the markers it owns, wherever they
// lie (08.016; Lior, 21 Dec 2026), then the blue artefacts it has only by
// being at or past their marker on the Progress track (08.023; Lior, 25 Dec
// 2026: "just show all the artefacts, including the ones from the track").
// Each says where it comes from: the area, or the track marker's level. A
// Peace treaty names its other side (./treaties.ts).
// `holds` (engine/query.ts) decides the track's, so the list is what the
// rules go by; with option 16 off the track gives nothing.

import { ARTEFACTS } from '../../data/artefacts.ts'
import type { Ctx } from '../../engine/context.ts'
import { holds } from '../../engine/query.ts'
import type { AreaId, Empire } from '../../types.ts'
import { ArtefactBadge } from '../ArtefactBadge.tsx'
import { areaHover } from './areaHover.ts'
import type { Table } from './context.ts'
import { empireHover } from './EmpireTip.tsx'
import { treatyOf, unmarkedTreaties, type TreatySide } from './treaties.ts'

/** An artefact of an empire: its own in `area` (a Peace treaty with its `treaty`), or one it has from the Progress track marker at `level`. */
export type EmpireArtefact = { id: string; area: AreaId; treaty?: TreatySide } | { id: string; level: number }

/** The empire's own markers on the map, its Peace treaties without one, then the blue artefacts it has from the Progress track alone. */
export function empireArtefacts(ctx: Ctx, e: Empire): EmpireArtefact[] {
  const own: EmpireArtefact[] = Object.entries(ctx.g.areas).flatMap(([area, st]) => {
    let treaties = 0
    return (st?.artefacts ?? [])
      .filter((x) => x.empireId === e.id)
      .map(({ id }) => {
        const treaty = id === 'peaceTreaty' ? treatyOf(ctx.g, area, e.id, treaties++) : undefined
        return treaty ? { id, area, treaty } : { id, area }
      })
  })
  const unmarked = unmarkedTreaties(ctx.g)
    .filter((x) => x.empire === e.id)
    .map((treaty) => ({ id: 'peaceTreaty', area: treaty.area, treaty }))
  const track = ARTEFACTS.filter((a) => a.colour === 'blue' && !own.some((x) => x.id === a.id) && holds(ctx, e.id, a.id)).map((a) => ({ id: a.id, level: ctx.g.blueMarkers[a.id] }))
  return [...own, ...unmarked, ...track]
}

/** "Artefacts: Peace treaty in Castile · Renaissance (track, level 24)". Nothing when it has none. */
export function ArtefactLine({ t, e, className = '' }: { t: Table; e: Empire; className?: string }) {
  const all = empireArtefacts(t.viewCtx, e)
  if (!all.length) return null
  return (
    <div className={`flex flex-wrap items-center gap-x-2 gap-y-0.5 text-neutral-400 ${className}`} aria-label="Artefacts">
      Artefacts:
      {all.map((x, i) => (
        <span key={`${x.id}-${i}`} className="inline-flex items-center gap-1">
          <ArtefactBadge id={x.id} />
          {'area' in x ? (
            <span className="text-neutral-500" {...areaHover(t, x.area)}>in {t.areaName(x.area)}</span>
          ) : (
            <span className="whitespace-nowrap text-neutral-500" title={`From the Progress track: every empire at level ${x.level} or beyond has it`}>
              (track, level {x.level})
            </span>
          )}
          {'treaty' in x && x.treaty && (
            <span>
              with <strong className="text-neutral-200" {...empireHover(t, x.treaty.other)}>{t.empireName(x.treaty.other)}</strong>
            </span>
          )}
        </span>
      ))}
    </div>
  )
}
