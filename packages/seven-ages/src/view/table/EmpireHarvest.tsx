// One empire's Harvest while it is followed through its history
// (./WorldHistory.tsx FollowText), written out like the ambitions in the empire
// tooltip (Lior, 28 Dec 2026: "write it out like in the empire pop up - see the
// different categories and allow to see where the empire is ranked and how other
// empires are ranked"): each glory category with its dots, its place and what it
// paid. A tap on a ranked one opens every empire's place in it; it stays open
// from one Harvest to the next, so a rank can be watched changing.
//
// The figures are the Harvest's own, from its chronicle event, like the Harvest
// report's (./HarvestReport.tsx): the places as they were then, not now.

import { useState } from 'react'
import { gloryCategoriesOf, harvestWhat, ordinal, type HarvestLine } from '../../engine/harvest.ts'
import { religionsOf } from '../../engine/query.ts'
import type { ChronicleEvent, EmpireId } from '../../types.ts'
import { ambitionOf, Dots, type Ambition } from '../Ambitions.tsx'
import { unitColour } from '../Board.tsx'
import { swatch } from '../counterStripes.tsx'
import type { Table } from './context.ts'
import { signed } from './empireHistory.ts'
import { empiresByGlory, harvestLabel, tieBreak, type HarvestData } from './HarvestReport.tsx'

const TONE = { maxed: 'text-amber-300', scoring: 'text-emerald-300', out: 'text-rose-300' } as const

/** The table as it was at the Harvest, for the category's words on the empire's card; without it, or for what its religion added, the Harvest's own. */
function wordsFor(t: Table, past: Table | null, id: EmpireId, l: HarvestLine): Ambition {
  const e = past?.g.empires[id]
  const cat = e && gloryCategoriesOf(past.ctx, e).find((c) => harvestWhat(e, c) === l.what)
  if (cat) return ambitionOf({ ...cat, n: l.places ?? cat.n }, t.g.map, religionsOf(e)[0])
  return { label: harvestLabel(t, l.what), pays: '', places: l.places ?? 0, homeland: l.what === 'homeland' }
}

/** `ids`: every empire followed, lit in the rankings. */
export function EmpireHarvest({ t, past, event, id, ids }: { t: Table; past: Table | null; event: ChronicleEvent; id: EmpireId; ids: EmpireId[] }) {
  const [open, setOpen] = useState<string[]>([])
  const d = (event.data ?? {}) as HarvestData
  const own = (d.lines ?? []).filter((l) => l.empireId === id)
  const all = empiresByGlory(t, d)
  const mine = all.find((e) => e.empireId === id)
  if (!own.length || !mine) return null
  const setOf = (x: EmpireId) => (t.g.empires[x] ?? t.g.fallen.find((e) => e.id === x))?.counterSet ?? ''
  const row = 'flex w-full items-baseline gap-1.5 py-0.5 text-left'
  return (
    <div className="mt-0.5 rounded border border-neutral-800 bg-neutral-900/60 px-1.5 py-1" role="group" aria-label={`Harvest of the ${t.empireName(id)}`}>
      <p className="text-neutral-400">
        {ordinal(mine.rank)} of {all.length} empires by glory at this Harvest
      </p>
      <ul>
        {[...own.filter((l) => l.glory !== 0), ...own.filter((l) => l.glory === 0)].map((l, i) => {
          const a = wordsFor(t, past, id, l)
          const most = l.places ?? 1
          const status = l.glory <= 0 ? 'out' : (l.places || a.homeland) && l.glory >= most ? 'maxed' : 'scoring'
          const contest = d.contests?.find((c) => c.what === l.contest)
          const shown = contest !== undefined && open.includes(l.what)
          const placed = contest?.competitors.filter((x) => x.rank !== undefined) ?? []
          const zero = contest?.competitors.filter((x) => x.rank === undefined) ?? []
          const text = (
            <>
              <span className={`min-w-0 flex-1 ${TONE[status]}`}>
                {a.label}
                {/* A loss has its number at the end of the row already. */}
                {l.glory >= 0 && <Dots a={a} s={{ status, glory: l.glory, most }} />}
              </span>
              <span className="shrink-0 text-neutral-300">{a.homeland ? (l.glory < 0 ? 'lost' : 'held') : contest ? (l.rank ? `${ordinal(l.rank)} of ${contest.competitors.length}` : 'unplaced') : ''}</span>
              <strong className={`w-5 shrink-0 text-right tabular-nums ${l.glory > 0 ? 'text-emerald-300' : l.glory < 0 ? 'text-rose-400' : 'text-neutral-500'}`}>{l.glory === 0 ? '–' : signed(l.glory)}</strong>
              <span className="w-3 shrink-0 text-neutral-500" aria-hidden>{contest ? (shown ? '▴' : '▾') : ''}</span>
            </>
          )
          return (
            <li key={i} className="border-t border-neutral-800">
              {contest ? (
                <button type="button" data-key-role="info" aria-expanded={shown} className={`${row} hover:bg-neutral-800`} title={shown ? 'Hide the ranking' : `How every empire ranked${a.pays ? `. Pays ${a.pays}` : ''}`} onClick={() => setOpen(shown ? open.filter((x) => x !== l.what) : [...open, l.what])}>
                  {text}
                </button>
              ) : (
                <div className={row}>{text}</div>
              )}
              {shown && (
                <div className="mb-1 border-l-2 border-neutral-700 pl-2">
                  <ol aria-label={`${a.label}: every empire`}>
                    {placed.map((x, k) => {
                      const next = placed[k + 1]
                      // Only the ties that place a followed empire: early on nearly everyone is level with someone.
                      const tie = next && (ids.includes(x.empireId) || ids.includes(next.empireId)) && tieBreak(x, next)
                      return (
                        <li key={x.empireId} aria-current={x.empireId === id || undefined} className={ids.includes(x.empireId) ? 'font-semibold text-amber-100' : 'text-neutral-300'}>
                          <div className="flex items-baseline gap-1.5">
                            <span className="w-7 shrink-0 text-neutral-500">{ordinal(x.rank!)}</span>
                            <span className="h-2.5 w-2.5 shrink-0 rounded-sm ring-1 ring-black/40" style={{ background: swatch(unitColour(setOf(x.empireId))) }} />
                            <span className="min-w-0 flex-1 truncate">{t.empireName(x.empireId)}</span>
                            <span className="tabular-nums">{x.value}</span>
                          </div>
                          {tie && <div className="pl-8.5 text-[11px] font-normal text-neutral-500">ahead of the {t.empireName(next.empireId)} by {tie === 'philosophers' ? 'Philosophers' : 'turn order'}</div>}
                        </li>
                      )
                    })}
                  </ol>
                  {zero.length > 0 && (
                    <p className="text-neutral-500">
                      At 0: {zero.map((x, k) => (
                        <span key={x.empireId} className={ids.includes(x.empireId) ? 'font-semibold text-amber-100' : undefined}>
                          {k > 0 && ', '}
                          {t.empireName(x.empireId)}
                        </span>
                      ))}
                    </p>
                  )}
                </div>
              )}
            </li>
          )
        })}
      </ul>
    </div>
  )
}
