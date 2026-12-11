// What a Production would do for an empire, shown when you hover the
// Production action while choosing actions (a marker's P, the Production
// flip, the action track): treasury now, income (by area, any halvings),
// tithes, upkeep for its units, and what is left to build with — or how
// much it is short, when not every unit can be kept. The numbers come from
// the engine's own Production (`productionOutlook`), so they match what the
// action will do. A tooltip at the cursor, like the area cards (Shift keeps
// it shut).

import { useState, type ReactNode } from 'react'
import { productionOutlook } from '../../engine/production.ts'
import type { Empire } from '../../types.ts'
import { Tooltip } from '../tooltip.tsx'
import type { Table } from './context.ts'

/** One empire's Production outlook, as a card. */
export function ProductionCard({ t, empires }: { t: Table; empires: Empire[] }) {
  return (
    <div className="flex w-72 flex-col gap-2 rounded-lg border border-neutral-700 bg-neutral-950/95 p-2 text-xs text-neutral-200 shadow-xl" role="tooltip" aria-label="Production outlook">
      {empires.map((e) => {
        const o = productionOutlook(t.ctx, e)
        const top = [...o.income.areas].sort((a, b) => b.value - a.value)
        const shown = top.slice(0, 5)
        return (
          <div key={e.id}>
            <div className="mb-0.5 flex items-baseline gap-2">
              <strong className="text-sm text-neutral-50">Production · {e.name}</strong>
            </div>
            <dl className="grid grid-cols-[1fr_auto] gap-x-3 gap-y-0.5">
              <dt className="text-neutral-400">Treasury now</dt>
              <dd className="text-right">${o.money}</dd>
              <dt className="text-neutral-400">
                Income{o.income.halvings.length ? <span className="text-amber-300"> (halved: {o.income.halvings.join(', ')})</span> : ` from ${o.income.areas.length} area${o.income.areas.length === 1 ? '' : 's'}`}
              </dt>
              <dd className="text-right text-emerald-300">+${o.income.total}</dd>
              {o.tithes.map((x) => (
                <span key={x.empireId} className="contents">
                  <dt className="text-neutral-400">Tithe to the {x.name}</dt>
                  <dd className="text-right text-rose-300">−$1</dd>
                </span>
              ))}
              <dt className="text-neutral-400">
                Upkeep for {o.units} unit{o.units === 1 ? '' : 's'}
              </dt>
              <dd className="text-right text-rose-300">−${o.maintenance}</dd>
              <dt className="border-t border-neutral-800 pt-0.5 font-semibold text-neutral-200">{o.remaining >= 0 ? 'Left to build with' : 'Short for upkeep'}</dt>
              <dd className={`border-t border-neutral-800 pt-0.5 text-right font-bold ${o.remaining >= 0 ? 'text-amber-300' : 'text-rose-400'}`}>{o.remaining >= 0 ? `$${o.remaining}` : `$${-o.remaining}`}</dd>
            </dl>
            {o.remaining < 0 && <div className="mt-0.5 text-rose-300">Some units will have to go: upkeep costs ${-o.remaining} more than the treasury will hold.</div>}
            {shown.length > 0 && (
              <div className="mt-1 text-[11px] text-neutral-500">
                {shown.map((a) => `${t.areaName(a.area)} ${a.value}`).join(' · ')}
                {top.length > shown.length ? ` · ${top.length - shown.length} more` : ''}
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}

/** What a Production would add to (or take from) an empire's treasury: income less tithes and upkeep — the P face's text while placing markers. */
export function productionNet(t: Table, e: Empire): number {
  const o = productionOutlook(t.ctx, e)
  return o.remaining - o.money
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
