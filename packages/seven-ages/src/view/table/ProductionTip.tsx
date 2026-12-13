// What a Production would do for an empire, shown when you hover the
// Production action while choosing actions (a marker's P, the Production
// flip, the action track): treasury now, income (by area, any halvings),
// tithes, upkeep for its units, and what is left to build with — or how
// much it is short, when not every unit can be kept. The numbers come from
// the engine's own Production (`productionOutlook`), so they match what the
// action will do. A tooltip at the cursor, like the area cards (Shift keeps
// it shut).
//
// The same lines (ProductionLines) are the income breakdown in the empire
// tooltip (./EmpireTip.tsx), and `productionTitle` the title of the income
// on the Empires cards (./EmpiresPanel.tsx; Lior, 13 Dec 2026: "Show
// the empires current income on its card and popup … with breakdown").

import { useState, type ReactNode } from 'react'
import type { Ctx } from '../../engine/context.ts'
import { isWaterArea, productionOutlook } from '../../engine/production.ts'
import type { Empire } from '../../types.ts'
import { Tooltip } from '../tooltip.tsx'
import type { Table } from './context.ts'

/** One empire's Production outlook, as a card. */
export function ProductionCard({ t, empires }: { t: Table; empires: Empire[] }) {
  return (
    <div className="flex w-72 flex-col gap-2 rounded-lg border border-neutral-700 bg-neutral-950/95 p-2 text-xs text-neutral-200 shadow-xl" role="tooltip" aria-label="Production outlook">
      {empires.map((e) => (
        <div key={e.id}>
          <div className="mb-0.5 flex items-baseline gap-2">
            <strong className="text-sm text-neutral-50">Production · {e.name}</strong>
          </div>
          <ProductionLines t={t} ctx={t.ctx} e={e} areas={5} />
        </div>
      ))}
    </div>
  )
}

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`
/** Area incomes are unrounded (a Drought halves one): whole numbers stay whole. */
const coins = (v: number) => (Number.isInteger(v) ? `${v}` : v.toFixed(1))

/**
 * An empire's income and what a Production does with it, line by line: the
 * very parts `productionOutlook` adds up — each area's income (land, sea or
 * tribute), any halvings, each tithe, upkeep for its units, and what is left.
 * `areas` caps the area lines (the rest summed as "N more areas"); `ctx` is
 * the game to read (the table's, or the plan's preview). Shared by the
 * Production card here and the empire tooltip, so the two can't disagree.
 */
export function ProductionLines({ t, ctx, e, areas = Infinity }: { t: Table; ctx: Ctx; e: Empire; areas?: number }) {
  const o = productionOutlook(ctx, e)
  const sorted = [...o.income.areas].sort((a, b) => b.value - a.value || t.areaName(a.area).localeCompare(t.areaName(b.area)))
  const shown = sorted.slice(0, areas)
  const rest = sorted.slice(shown.length)
  const tribute = (area: string) => ctx.g.tributes?.some((x) => x.empireId === e.id && x.neutral === area)
  const sum = o.income.areas.reduce((n, a) => n + a.value, 0)
  return (
    <>
      <dl className="grid grid-cols-[1fr_auto] gap-x-3 gap-y-0.5">
        <dt className="text-neutral-400">Treasury now</dt>
        <dd className="text-right">${o.money}</dd>
        {shown.map((a) => (
          <span key={a.area} className="contents text-neutral-500">
            <dt className="truncate pl-2">
              {t.areaName(a.area)}
              {tribute(a.area) ? ' (tribute)' : isWaterArea(ctx, a.area) ? ' (sea)' : ''}
            </dt>
            <dd className="text-right">{coins(a.value)}</dd>
          </span>
        ))}
        {rest.length > 0 && (
          <span className="contents text-neutral-500">
            <dt className="pl-2">{plural(rest.length, 'more area')}</dt>
            <dd className="text-right">{coins(rest.reduce((n, a) => n + a.value, 0))}</dd>
          </span>
        )}
        {o.income.halvings.map((h) => (
          <span key={h} className="contents text-amber-300">
            <dt className="pl-2">Halved: {h}</dt>
            <dd className="text-right">÷2</dd>
          </span>
        ))}
        <dt className="text-neutral-400">Income{o.income.halvings.length ? ` (${coins(sum)}, halved)` : ` from ${plural(o.income.areas.length, 'area')}`}</dt>
        <dd className="text-right text-emerald-300">+${o.income.total}</dd>
        {o.tithes.map((x) => (
          <span key={x.empireId} className="contents">
            <dt className="text-neutral-400">Tithe to the {x.name}</dt>
            <dd className="text-right text-rose-300">−$1</dd>
          </span>
        ))}
        <dt className="text-neutral-400">Upkeep for {plural(o.units, 'unit')}</dt>
        <dd className="text-right text-rose-300">−${o.maintenance}</dd>
        <dt className="border-t border-neutral-800 pt-0.5 font-semibold text-neutral-200">{o.remaining >= 0 ? 'After production' : 'Short for upkeep'}</dt>
        <dd className={`border-t border-neutral-800 pt-0.5 text-right font-bold ${o.remaining >= 0 ? 'text-amber-300' : 'text-rose-400'}`}>{o.remaining >= 0 ? `$${o.remaining}` : `$${-o.remaining}`}</dd>
      </dl>
      {o.remaining < 0 && <div className="mt-0.5 text-rose-300">Some units will have to go: upkeep costs ${-o.remaining} more than the treasury will hold.</div>}
    </>
  )
}

/** What a Production would add to (or take from) an empire's treasury: income less tithes and upkeep — the P face's text while placing markers. */
export function productionNet(t: Table, e: Empire): number {
  const o = productionOutlook(t.ctx, e)
  return o.remaining - o.money
}

/** The outlook as one line (a title), in the Treasury window's words: "Income $9 from 5 areas · upkeep $4 · after production $12". */
export function productionTitle(ctx: Ctx, e: Empire): string {
  const o = productionOutlook(ctx, e)
  const income = `Income $${o.income.total}${o.income.halvings.length ? ` (halved: ${o.income.halvings.join(', ')})` : ` from ${plural(o.income.areas.length, 'area')}`}`
  return `${income} · upkeep $${o.upkeep} · after production ${o.remaining >= 0 ? `$${o.remaining}` : `short $${-o.remaining}`}`
}

/** Wraps something you hover (a P button, a track pill) with the Production card at the cursor. */
export function ProductionHover({ t, empires, children, className }: { t: Table; empires: Empire[]; children: ReactNode; className?: string }) {
  const [at, setAt] = useState<{ x: number; y: number } | null>(null)
  if (!empires.length) return <>{children}</>
  return (
    <span className={className ?? 'contents'} onMouseMove={(e) => setAt({ x: e.clientX, y: e.clientY })} onMouseLeave={() => setAt(null)} onMouseDown={() => setAt(null)}>
      {children}
      {at && (
        <Tooltip x={at.x} y={at.y}>
          <ProductionCard t={t} empires={empires} />
        </Tooltip>
      )}
    </span>
  )
}
