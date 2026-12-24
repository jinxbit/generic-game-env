// What a religion or government does to an empire's money, before and after:
// in the pop-up of Civilise's Adopt, Discard and "play it" buttons (Lior,
// 24 Dec 2026: "when choosing to adopt or discard autocracy, show a pop up
// that shows the income and the change to it"). Autocracy halves the income
// but spares the upkeep, so both are shown, and what a Production comes to.
// The numbers are the engine's own Production (`productionOutlook`) on the
// game as the plan leaves it and as this part would leave it, so a government
// it replaces and the unrest a discard causes (08.035) are in them. For any
// other religion or government it shows only when the money changes.

import type { ReactNode } from 'react'
import type { Ctx } from '../../engine/context.ts'
import { areasOf } from '../../engine/query.ts'
import { productionOutlook, type ProductionOutlook } from '../../engine/production.ts'
import type { EmpireId } from '../../types.ts'
import { coins } from './ProductionTip.tsx'
import type { Table } from './context.ts'

const money = (v: number) => `${v < 0 ? '−' : ''}$${coins(Math.abs(v))}`
const signed = (v: number) => `${v > 0 ? '+' : ''}${money(v)}`

/** One line: the figure now, after, and the change (green when it is money gained). */
function Row({ label, now, after, strong = false }: { label: ReactNode; now: number; after: number; strong?: boolean }) {
  const change = after - now
  const line = strong ? 'border-t border-neutral-700 pt-0.5 font-bold' : ''
  return (
    <>
      <dt className={strong ? `${line} text-neutral-100` : 'text-neutral-400'}>{label}</dt>
      <dd className={`text-right ${line}`}>{money(now)}</dd>
      <dd className={`text-right ${line}`}>{money(after)}</dd>
      <dd className={`text-right ${line} ${change > 0 ? 'text-emerald-300' : change < 0 ? 'text-rose-300' : 'text-neutral-500'}`}>{change ? signed(change) : '='}</dd>
    </>
  )
}

const worth = (o: ProductionOutlook) => o.income.areas.reduce((n, a) => n + a.value, 0)
const halved = (o: ProductionOutlook) => (o.income.halvings.length ? `halved (${o.income.halvings.join(', ')})` : 'not halved')

/** `now` and `after`: the game before and after the choice; `always`: show it even when no figure changes (Autocracy). */
export function IncomeChange({ t, now, after, empireId, always = false }: { t: Table; now: Ctx; after: Ctx; empireId: EmpireId; always?: boolean }) {
  const before = now.g.empires[empireId]
  const then = after.g.empires[empireId]
  if (!before || !then) return null
  const a = productionOutlook(now, before)
  const b = productionOutlook(after, then)
  if (!always && worth(a) === worth(b) && a.income.total === b.income.total && a.upkeep === b.upkeep) return null
  const unrest = areasOf(after, empireId).filter((id) => after.g.areas[id].disordered && !now.g.areas[id].disordered)
  return (
    <div className="border-t border-neutral-800 pt-1" data-income-change={empireId}>
      <div className="mb-0.5 font-semibold text-emerald-300">{then.name} · next Production</div>
      <dl className="grid grid-cols-[1fr_auto_auto_auto] gap-x-3 gap-y-0.5">
        <dt />
        <dd className="text-right text-neutral-500">now</dd>
        <dd className="text-right text-neutral-500">after</dd>
        <dd className="text-right text-neutral-500">change</dd>
        <Row label="Areas pay" now={worth(a)} after={worth(b)} />
        <Row label="Income" now={a.income.total} after={b.income.total} />
        <Row label={a.tithes.length || b.tithes.length ? 'Upkeep and tithes' : 'Upkeep'} now={-a.upkeep} after={-b.upkeep} />
        <Row label="Income − upkeep" now={a.income.total - a.upkeep} after={b.income.total - b.upkeep} strong />
      </dl>
      {halved(a) !== halved(b) && (
        <div className="mt-0.5 text-amber-300">
          Income now {halved(a)}, after {halved(b)}.
        </div>
      )}
      {unrest.length > 0 && <div className="mt-0.5 text-rose-300">Falls into disorder: {unrest.map((id) => t.areaName(id)).join(', ')}.</div>}
      {b.remaining < 0 && <div className="mt-0.5 text-rose-300">The treasury would be ${-b.remaining} short for upkeep.</div>}
    </div>
  )
}
