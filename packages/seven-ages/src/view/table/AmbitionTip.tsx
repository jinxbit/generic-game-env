// The ambition tooltip: hovering one of an empire card's ambitions (the
// Empires dock, ../Ambitions.tsx) shows how that glory category stands now —
// what a Harvest now would score: every empire competing, by place, with its
// value, this empire lit, and the glory it would take; glory it takes or misses only by
// a tie-breaker (Philosophers, turn order) names the empires it is level with. Homeland and resources
// are not ranked: they show held/lost or the count.
//
// It reads live state (engine/harvest.ts ambitionContest, sharing scoreCategory
// with the Harvest itself and with the chip's colour, ambitionStanding), from
// the viewer's state: nothing it reads is redacted. The last Harvest's own
// standings are in the Harvest report (./HarvestReport.tsx). A category a
// wonder made or raised, or Heimat's homeland, says what added it; the extra
// chips (religious sites, temples, Hinduism: engine/harvest.ts
// ambitionExtras) open the same card with `extra`.

import type { MouseEvent } from 'react'
import { ambitionContest, ambitionExtras, ambitionStanding, gloryCategoriesOf, gloryCategorySources, harvestWhat, ordinal, type TieOutcome } from '../../engine/harvest.ts'
import type { EmpireId, GloryCategory } from '../../types.ts'
import { ambitionOf, Dots, ExtraDots, extraAmbitionOf, standingText } from '../Ambitions.tsx'
import type { Table } from './context.ts'
import { empireHover } from './EmpireTip.tsx'

export interface AmbitionPeek {
  empire: EmpireId
  cat: GloryCategory
  /** One of ambitionExtras (its `what`) instead of a category. */
  extra?: string
  x: number
  y: number
  /** The hovered element: the popup closes if it goes away (../tooltip.tsx). */
  anchor?: Element
}

/** Spread on an extra chip (religious sites, temples, Hinduism): hovered, how it stands now shows. */
export function extraHover(t: Table, empire: EmpireId, extra: string) {
  return {
    onMouseMove: (e: MouseEvent) => t.setAmbitionPeek({ empire, cat: { kind: 'religion' }, extra, x: e.clientX, y: e.clientY, anchor: e.currentTarget }),
    onMouseLeave: () => t.setAmbitionPeek(null),
    onMouseDown: (e: MouseEvent) => {
      if (e.button === 0) t.setAmbitionPeek(null)
    },
  }
}

/** Spread on an ambition chip: hovered, its standings now show. */
export function ambitionHover(t: Table, empire: EmpireId, cat: GloryCategory) {
  return {
    onMouseMove: (e: MouseEvent) => t.setAmbitionPeek({ empire, cat, x: e.clientX, y: e.clientY, anchor: e.currentTarget }),
    onMouseLeave: () => t.setAmbitionPeek(null),
    onMouseDown: (e: MouseEvent) => {
      if (e.button === 0) t.setAmbitionPeek(null)
    },
  }
}

const STATUS_TEXT = { maxed: 'text-amber-300', scoring: 'text-emerald-300', out: 'text-rose-400' } as const

function Rows({ t, empire, rows }: { t: Table; empire: EmpireId; rows: { empireId: EmpireId; value: number; rank?: number }[] }) {
  return (
    <ul className="flex flex-col gap-0.5" aria-label="Standings">
      {rows.map((r) => (
        <li key={r.empireId} {...empireHover(t, r.empireId)} className={`flex gap-2 ${r.empireId === empire ? 'font-semibold text-amber-100' : 'text-neutral-300'}`}>
          <span className="w-8 shrink-0 text-neutral-500">{r.rank ? ordinal(r.rank) : '—'}</span>
          <span className="min-w-0 flex-1 truncate">{t.empireName(r.empireId)}</span>
          <span className="tabular-nums">{r.value}</span>
        </li>
      ))}
    </ul>
  )
}

/** "Level with Rome, ahead only by Philosophers", "… behind only by turn order": the ties that win or cost it glory. */
function TieLines({ t, s }: { t: Table; s?: TieOutcome | null }) {
  const line = (ids: EmpireId[] | undefined, how: string) => (ids?.length ? <div className="text-neutral-300">Level with {ids.map((id) => t.empireName(id)).join(', ')}, {how}</div> : null)
  return (
    <>
      {line(s?.wonByTie?.philosophers, 'ahead only by Philosophers')}
      {line(s?.wonByTie?.turnOrder, 'ahead only by turn order')}
      {line(s?.lostByTie?.philosophers, 'behind only by Philosophers')}
      {line(s?.lostByTie?.turnOrder, 'behind only by turn order')}
    </>
  )
}

const BOX = 'flex w-72 flex-col gap-1.5 rounded-lg border border-neutral-700 bg-neutral-950/95 p-2 text-xs text-neutral-200 shadow-xl'

function ExtraTipCard({ t, peek, extra }: { t: Table; peek: AmbitionPeek; extra: string }) {
  const live = t.viewCtx.g.empires[peek.empire]
  const x = live ? ambitionExtras(t.viewCtx, live).find((y) => y.what === extra) : undefined
  if (!x) return null
  const a = extraAmbitionOf(x)
  return (
    <div className={BOX} role="tooltip" aria-label={`${a.label} standings`}>
      <div>
        <strong className="text-sm text-amber-200">{a.label}</strong>
        <ExtraDots x={x} />
        <div className="text-neutral-400">{a.pays}</div>
        <div className="text-amber-300/90">✚ Added to the card’s icons{extra === 'Hinduism' ? ' by Hinduism' : ' by its religion'}</div>
        <div className={STATUS_TEXT[a.status]}>{a.now}</div>
        <TieLines t={t} s={x} />
      </div>
      <div className="border-t border-neutral-800 pt-1 font-semibold">If Harvest came now</div>
      {x.rows.length ? <Rows t={t} empire={peek.empire} rows={x.rows} /> : <div className="text-neutral-300">{extra === 'Hinduism' ? `${x.value ?? 0} glory from the rest of the Harvest` : `${x.value ?? 0} site${x.value === 1 ? '' : 's'} held`}</div>}
    </div>
  )
}

export function AmbitionTipCard({ t, peek }: { t: Table; peek: AmbitionPeek }) {
  if (peek.extra) return <ExtraTipCard t={t} peek={peek} extra={peek.extra} />
  const a = ambitionOf(peek.cat, t.view.map)
  const me = t.empireName(peek.empire)
  const live = t.viewCtx.g.empires[peek.empire]
  const now = live ? ambitionStanding(t.viewCtx, live, peek.cat) : null
  const c = live ? ambitionContest(t.viewCtx, live, peek.cat) : null
  // Matched by what it scores: a wonder's raised category is a fresh object each call.
  const i = live ? gloryCategoriesOf(t.viewCtx, live).findIndex((c) => c.kind === peek.cat.kind && harvestWhat(live, c) === harvestWhat(live, peek.cat)) : -1
  const from = live && i >= 0 ? gloryCategorySources(t.viewCtx, live)[i] : []
  return (
    <div className={BOX} role="tooltip" aria-label={`${a.label} standings`}>
      <div>
        <strong className="text-sm text-amber-200">{a.label}</strong>
        {now && <Dots a={a} s={now} />}
        <div className="text-neutral-400">{a.pays}</div>
        {from.length > 0 && <div className="text-amber-300/90">✚ {from.includes('Heimat') ? 'Added by Heimat' : `+${from.length} place${from.length === 1 ? '' : 's'} from ${from.join(', ')}`}</div>}
        {now && <div className={STATUS_TEXT[now.status]}>{standingText(now, a)}</div>}
        <TieLines t={t} s={now} />
      </div>
      {c && (
        <>
          <div className="border-t border-neutral-800 pt-1 font-semibold">If Harvest came now</div>
          {!c.line ? (
            <div className="text-neutral-400">{me} can’t compete in this now{peek.cat.kind === 'religion' ? ': only empires holding the religion compete' : ''}.</div>
          ) : c.rows.length ? (
            <Rows t={t} empire={peek.empire} rows={c.rows} />
          ) : (
            <div className="text-neutral-300">{peek.cat.kind === 'homeland' ? (c.line.glory < 0 ? 'Homeland lost' : 'Homeland held') : `${c.line.value ?? 0} area${c.line.value === 1 ? '' : 's'} counted`}</div>
          )}
        </>
      )}
    </div>
  )
}
