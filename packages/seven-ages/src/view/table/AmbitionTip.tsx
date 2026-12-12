// The ambition tooltip: hovering one of an empire card's ambitions (the
// Empires dock, ../Ambitions.tsx) shows how that glory category stood at the
// last Harvest — every empire that competed, by place, with its value, this
// empire lit, and the glory it took. Homeland and resources are not ranked:
// they show held/lost or the count.
//
// Like the Harvest report (./HarvestReport.tsx) its standings read only the
// last 'harvest' chronicle event, never live state, so a redacted viewer sees
// exactly what everyone saw then. One line under the title says how the
// category stands now, as the chip's colour does (engine/harvest.ts
// ambitionStanding, from the viewer's state: nothing it reads is redacted). The category is matched by the `what` the
// Harvest wrote for it (engine/harvest.ts harvestWhat). An empire started
// since, or a category it gained since (a wonder's +1), says it wasn't scored.

import type { MouseEvent } from 'react'
import { ambitionStanding, harvestWhat, ordinal } from '../../engine/harvest.ts'
import type { EmpireId, GloryCategory } from '../../types.ts'
import { ambitionOf, standingText } from '../Ambitions.tsx'
import type { Table } from './context.ts'
import { harvestEvents, type HarvestData } from './HarvestReport.tsx'

export interface AmbitionPeek {
  empire: EmpireId
  cat: GloryCategory
  x: number
  y: number
}

/** Spread on an ambition chip: hovered, its standings at the last Harvest show. */
export function ambitionHover(t: Table, empire: EmpireId, cat: GloryCategory) {
  return {
    onMouseMove: (e: MouseEvent) => t.setAmbitionPeek({ empire, cat, x: e.clientX, y: e.clientY }),
    onMouseLeave: () => t.setAmbitionPeek(null),
    onMouseDown: (e: MouseEvent) => {
      if (e.button === 0) t.setAmbitionPeek(null)
    },
  }
}

const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0')

interface Row {
  empireId: EmpireId
  value: number
  rank?: number
}

/** The standings of one category for `empire` at the last Harvest, or why there are none. */
export function lastStandings(t: Table, empire: EmpireId, cat: GloryCategory) {
  const ev = harvestEvents(t.g).at(-1)
  if (!ev) return { kind: 'none' as const }
  const e = t.g.empires[empire]
  const data = (ev.data ?? {}) as HarvestData
  const what = e ? harvestWhat(e, cat) : ''
  const line = data.lines?.find((l) => l.empireId === empire && l.what === what)
  const contest = data.contests?.find((c) => c.what === what)
  let rows: Row[] = []
  if (contest) rows = contest.competitors.map((c) => ({ empireId: c.empireId, value: c.value, rank: c.rank }))
  else if (line?.rivals) {
    // Older Harvests carry no contests: the line's own value and its rivals'.
    rows = [{ empireId: empire, value: line.value ?? 0, rank: line.rank }, ...Object.entries(line.rivals).map(([id, value]) => ({ empireId: id, value }))].sort((a, b) => b.value - a.value)
  }
  return { kind: 'harvest' as const, turn: ev.turn, line, rows }
}

export function AmbitionTipCard({ t, peek }: { t: Table; peek: AmbitionPeek }) {
  const a = ambitionOf(peek.cat, t.view.map)
  const s = lastStandings(t, peek.empire, peek.cat)
  const me = t.empireName(peek.empire)
  const live = t.viewCtx.g.empires[peek.empire]
  const now = live ? ambitionStanding(t.viewCtx, live, peek.cat) : null
  return (
    <div className="flex w-72 flex-col gap-1.5 rounded-lg border border-neutral-700 bg-neutral-950/95 p-2 text-xs text-neutral-200 shadow-xl" role="tooltip" aria-label={`${a.label} standings`}>
      <div>
        <strong className="text-sm text-amber-200">{a.label}</strong>
        <div className="text-neutral-400">{a.pays}</div>
        {now && <div className={now.status === 'maxed' ? 'text-amber-300' : now.status === 'scoring' ? 'text-emerald-300' : 'text-rose-400'}>{standingText(now, a)}</div>}
      </div>
      {s.kind === 'none' ? (
        <div className="text-neutral-400">No Harvest yet: standings show after the first one.</div>
      ) : (
        <>
          <div className="border-t border-neutral-800 pt-1 font-semibold">Last Harvest · turn {s.turn}</div>
          {!s.line ? (
            <div className="text-neutral-400">{me} didn’t compete in this at that Harvest{peek.cat.kind === 'religion' ? ': only empires holding the religion compete' : ''}.</div>
          ) : s.rows.length ? (
            <ul className="flex flex-col gap-0.5" aria-label="Standings">
              {s.rows.map((r) => (
                <li key={r.empireId} className={`flex gap-2 ${r.empireId === peek.empire ? 'font-semibold text-amber-100' : 'text-neutral-300'}`}>
                  <span className="w-8 shrink-0 text-neutral-500">{r.rank ? ordinal(r.rank) : '—'}</span>
                  <span className="min-w-0 flex-1 truncate">{t.empireName(r.empireId)}</span>
                  <span className="tabular-nums">{r.value}</span>
                </li>
              ))}
            </ul>
          ) : (
            <div className="text-neutral-300">{peek.cat.kind === 'homeland' ? (s.line.glory < 0 ? 'Homeland lost' : 'Homeland held') : `${s.line.value ?? 0} area${s.line.value === 1 ? '' : 's'} counted`}</div>
          )}
          {s.line && (
            <div className={s.line.glory > 0 ? 'text-emerald-300' : s.line.glory < 0 ? 'text-rose-400' : 'text-neutral-500'}>
              {me}: {s.line.glory ? `${signed(s.line.glory)} glory` : 'scored nothing'}
              {s.line.rank ? ` (${ordinal(s.line.rank)})` : ''}
            </div>
          )}
        </>
      )}
    </div>
  )
}
