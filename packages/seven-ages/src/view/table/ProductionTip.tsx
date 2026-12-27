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
//
// Under the outlook, the card lists what the Production could build (Lior,
// 15 Dec 2026: "in the production action selection pop up, show which units
// can be produced"): each unit type within the empire's reach and a fort,
// with its cost and counters left (engine `productionBuilds`), dimmed when
// what is left after production won't pay for one, or when it can't be built
// at all (no counters, a trade still needed: the reason in its title).

import { useState, type ReactNode } from 'react'
import type { Ctx } from '../../engine/context.ts'
import { incomeByArea, isWaterArea, payingAreas, productionBuilds, productionOutlook, templeHalves, type AreaIncomeLine, type BuildForecast, type IncomePart } from '../../engine/production.ts'
import type { Empire } from '../../types.ts'
import { unitColour } from '../Board.tsx'
import { modernOnly } from '../modernUnits.ts'
import { ink } from '../MapPieces.tsx'
import { UnitIcon } from '../unitIcons.tsx'
import { Tooltip } from '../tooltip.tsx'
import { areaHover } from './areaHover.ts'
import type { Table } from './context.ts'
import { empireHover } from './EmpireTip.tsx'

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
          <ProductionBuilds ctx={t.ctx} e={e} />
        </div>
      ))}
    </div>
  )
}

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`
/** Area incomes are unrounded (a Drought halves one): whole numbers stay whole. */
export const coins = (v: number) => (Number.isInteger(v) ? `${v}` : v.toFixed(1))

/**
 * An empire's income and what a Production does with it, line by line: the
 * very parts `productionOutlook` adds up — each area's income (land, sea or
 * tribute; one its temple halves says so), any halvings, each tithe, upkeep for its units
 * (with what Universal suffrage already took off it, by city), and what is left.
 * `areas` caps the area lines (the rest summed as "N more areas"); `ctx` is
 * the game to read (the table's, or the plan's preview). `detail` (the empire
 * card's Income and spending) says beside each area what makes up its income
 * and lists the areas that pay nothing with the reason (Lior, 27 Dec 2026);
 * the tooltips, which can't scroll, only count those. Shared by the
 * Production card here and the empire tooltip, so they can't disagree.
 */
export function ProductionLines({ t, ctx, e, areas = Infinity, detail = false }: { t: Table; ctx: Ctx; e: Empire; areas?: number; detail?: boolean }) {
  const o = productionOutlook(ctx, e)
  const all = incomeByArea(ctx, e).sort((a, b) => b.value - a.value || t.areaName(a.area).localeCompare(t.areaName(b.area)))
  const sorted = all.filter((a) => a.value > 0)
  const none = all.filter((a) => a.value <= 0)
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
          <span key={a.area} className="contents text-neutral-500" {...areaHover(t, a.area)}>
            <dt className={detail ? 'pl-2 text-neutral-300' : 'truncate pl-2'}>
              {t.areaName(a.area)}
              {tribute(a.area) ? ' (tribute)' : !detail && isWaterArea(ctx, a.area) ? ' (sea)' : ''}
              {detail && <Parts parts={a.parts} />}
              {!detail && templeHalves(ctx, a.area) && <span className="text-amber-300"> (halved: temple)</span>}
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
        {detail
          ? none.map((a) => (
              <span key={a.area} className="contents text-neutral-500" {...areaHover(t, a.area)}>
                <dt className="pl-2">
                  {t.areaName(a.area)}
                  {tribute(a.area) ? ' (tribute)' : ''} <NoIncome line={a} />
                </dt>
                <dd className="text-right">0</dd>
              </span>
            ))
          : none.length > 0 && (
              <span className="contents text-neutral-500">
                <dt className="pl-2">{plural(none.length, 'area')} without income</dt>
                <dd className="text-right">0</dd>
              </span>
            )}
        {o.income.halvings.map((h) => (
          <span key={h} className="contents text-amber-300">
            <dt className="pl-2">Halved: {h}</dt>
            <dd className="text-right">÷2</dd>
          </span>
        ))}
        <dt className="text-neutral-400">Income{o.income.halvings.length ? ` (${coins(sum)}, halved)` : ` from ${plural(sorted.length, 'area')}`}</dt>
        <dd className="text-right text-emerald-300">+${o.income.total}</dd>
        {o.tithes.map((x) => (
          <span key={x.empireId} className="contents" {...empireHover(t, x.empireId)}>
            <dt className="text-neutral-400">Tithe to the {x.name}</dt>
            <dd className="text-right text-rose-300">−$1</dd>
          </span>
        ))}
        <dt className="text-neutral-400">Upkeep for {plural(o.units, 'unit')}</dt>
        <dd className="text-right text-rose-300">−${o.maintenance}</dd>
        {o.suffrage.map((x) => (
          <span key={x.area} className="contents text-emerald-300" {...areaHover(t, x.area)}>
            <dt className="pl-2">Universal suffrage: city in {t.areaName(x.area)}</dt>
            <dd className="text-right">${x.saved} less</dd>
          </span>
        ))}
        <dt className="border-t border-neutral-800 pt-0.5 font-semibold text-neutral-200">{o.remaining >= 0 ? 'After production' : 'Short for upkeep'}</dt>
        <dd className={`border-t border-neutral-800 pt-0.5 text-right font-bold ${o.remaining >= 0 ? 'text-amber-300' : 'text-rose-400'}`}>{o.remaining >= 0 ? `$${o.remaining}` : `$${-o.remaining}`}</dd>
      </dl>
      {o.remaining < 0 && <div className="mt-0.5 text-rose-300">Some units will have to go: upkeep costs ${-o.remaining} more than the treasury will hold.</div>}
    </>
  )
}

/** What makes up an area's income, beside its name: "fertile 3 + grain 2 + city 5, ×2 Populist, ÷2 temple". */
function Parts({ parts }: { parts: IncomePart[] }) {
  const adds = parts.filter((p) => 'add' in p).filter((p) => p.add !== 0)
  const times = parts.filter((p) => 'times' in p)
  return (
    <span className="text-neutral-500">
      {' '}
      {adds.map((p) => `${p.label} ${coins(p.add)}`).join(' + ')}
      {times.map((p) => (
        <span key={p.label}>
          , <span className={p.times < 1 ? 'text-amber-300' : 'text-emerald-300'}>{p.times < 1 ? `÷${1 / p.times}` : `×${p.times}`} {p.label}</span>
        </span>
      ))}
    </span>
  )
}

/** Why an area pays nothing, and what a disordered one would pay. */
function NoIncome({ line }: { line: AreaIncomeLine }) {
  if (line.unpaid === 'disordered') return <span className="text-rose-300">disordered{line.full > 0 ? `, would pay ${coins(line.full)}` : ''}</span>
  return <span>{line.unpaid === 'water' ? 'no income at sea' : `${line.parts[0].label} pays nothing`}</span>
}

/** Why `b` can't be built after this Production, or null when it can: `remaining` is what the treasury will hold then. */
export function buildBlock(b: BuildForecast, remaining: number): string | null {
  if (b.blocked.length) return b.blocked.join(' ')
  if (b.pool && b.pool.left < 1) return `No ${b.name} counters left.`
  if (b.cost > remaining) return `Costs $${b.cost}; $${Math.max(0, remaining)} will be left after production.`
  return null
}

/** What the empire could build with what a Production leaves it: each type with its icon, cost and counters left. */
export function ProductionBuilds({ ctx, e }: { ctx: Ctx; e: Empire }) {
  const { remaining } = productionOutlook(ctx, e)
  // As the build panel offers them: no older side of a counter whose modern side can be built.
  const builds = modernOnly(productionBuilds(ctx, e), (b) => buildBlock(b, remaining) === null)
  const fill = unitColour(e.counterSet)
  const can = builds.filter((b) => buildBlock(b, remaining) === null).length
  return (
    <div className="mt-1.5 border-t border-neutral-800 pt-1">
      <div className="mb-0.5 text-neutral-400">
        {can ? `Can build ${can} kind${can === 1 ? '' : 's'}` : 'Can build nothing'} with ${Math.max(0, remaining)}
      </div>
      {builds.length === 0 ? (
        <div className="text-neutral-500">Nothing within reach.</div>
      ) : (
        <ul className="grid grid-cols-2 gap-x-2 gap-y-0.5">
          {builds.map((b) => {
            const why = buildBlock(b, remaining)
            const cost = b.maxCost > b.cost ? `$${b.cost}–${b.maxCost}` : `$${b.cost}`
            return (
              <li key={b.id} className={`flex min-w-0 items-center gap-1 ${why ? 'opacity-40' : ''}`} title={why ?? `${b.name}: ${cost}${b.pool ? `, ${b.pool.left} of ${b.pool.total} counters left` : ''}${b.areas > 1 ? `, in ${b.areas} areas` : ''}`} data-build={b.id} data-can={why ? undefined : 'true'}>
                <svg width={16} height={16} className="shrink-0" aria-hidden>
                  <UnitIcon type={b.id} x={0} y={0} size={16} fill={fill} ink={ink(fill)} />
                </svg>
                <span className="min-w-0 truncate text-neutral-100">{b.name}</span>
                <span className="ml-auto shrink-0 font-semibold text-amber-300">{cost}</span>
                {b.pool && <span className={`shrink-0 text-[10px] ${b.pool.left ? 'text-neutral-500' : 'text-rose-300'}`}>×{b.pool.left}</span>}
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}

/**
 * What an empire's treasury would hold after a Production (negative: short
 * for upkeep), how much that changes it, and the income in it before upkeep —
 * the P face's text while placing markers (Lior, 15 Dec 2026: "show on the
 * button what will the empire have after production"; the income on a phone
 * only, 22 Dec 2026).
 */
export function productionAfter(t: Table, e: Empire): { after: number; net: number; income: number } {
  const o = productionOutlook(t.ctx, e)
  return { after: o.remaining, net: o.remaining - o.money, income: o.income.total }
}

/** The outlook as one line (a title), in the Treasury window's words: "Income $9 from 5 areas · upkeep $4 · after production $12". */
export function productionTitle(ctx: Ctx, e: Empire): string {
  const o = productionOutlook(ctx, e)
  const income = `Income $${o.income.total}${o.income.halvings.length ? ` (halved: ${o.income.halvings.join(', ')})` : ` from ${plural(payingAreas(o.income), 'area')}`}`
  return `${income} · upkeep $${o.upkeep} · after production ${o.remaining >= 0 ? `$${o.remaining}` : `short $${-o.remaining}`}`
}

/** Wraps something you hover (a P button, a track pill) with the Production card at the cursor. */
export function ProductionHover({ t, empires, children, className }: { t: Table; empires: Empire[]; children: ReactNode; className?: string }) {
  const [at, setAt] = useState<{ x: number; y: number; anchor: Element } | null>(null)
  if (!empires.length) return <>{children}</>
  return (
    <span className={className ?? 'contents'} onMouseMove={(e) => setAt({ x: e.clientX, y: e.clientY, anchor: e.currentTarget })} onMouseLeave={() => setAt(null)} onMouseDown={() => setAt(null)}>
      {children}
      {at && (
        <Tooltip x={at.x} y={at.y} anchor={at.anchor} onGone={() => setAt(null)}>
          <ProductionCard t={t} empires={empires} />
        </Tooltip>
      )}
    </span>
  )
}
