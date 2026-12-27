// The Treasury window: how much money every empire has, at a glance (Lior,
// 13 Dec 2026: "create a window showing how much money each empire has").
// One row per empire — its colour, name, treasury, and what its next
// Production would do: income, upkeep for its units, and what it would have
// left (the engine's own `productionOutlook`, as ./ProductionTip.tsx shows
// it, so the figures match the action). Grouped by player with each
// player's total, or as one list richest first.
//
// It is a panel of the table (./layout.ts), so on a desktop it docks, floats
// over the map or pops out like the others; M floats it over the map and puts
// it back (../hotkeys.tsx registry in ./TopBar.tsx). On a phone it is a tab of
// the bottom sheet (./MapTable.tsx MobileTable). Treasuries are open
// information in 7 Ages (rules.ts `redact` hides hands, markers and glory,
// never money), so every viewer sees every row.
//
// While you plan, your own empire shows the treasury the plan leaves it,
// the current figure struck through, as the Empires cards do. A name glides
// the map to the empire's capital and hovering it shows the empire tooltip.

import { useState } from 'react'
import { payingAreas, productionOutlook } from '../../engine/production.ts'
import type { Empire, PlayerId } from '../../types.ts'
import { unitColour } from '../Board.tsx'
import { actingEmpire, homeArea } from './EmpiresPanel.tsx'
import { empireHover } from './EmpireTip.tsx'
import type { Table } from './context.ts'
import { swatch } from '../counterStripes.tsx'

type Order = 'player' | 'richest'

const ORDER_KEY = 'seven-ages:treasuryOrder'

function savedOrder(): Order {
  try {
    return localStorage.getItem(ORDER_KEY) === 'richest' ? 'richest' : 'player'
  } catch {
    return 'player'
  }
}

/** Every empire's treasury and next Production, as rows. */
export function TreasuryPanel({ t, compact = false }: { t: Table; compact?: boolean }) {
  const [order, setOrderState] = useState<Order>(savedOrder)
  const setOrder = (o: Order) => {
    setOrderState(o)
    try {
      localStorage.setItem(ORDER_KEY, o)
    } catch {
      // private mode: the order just isn't remembered
    }
  }
  const acting = actingEmpire(t)
  const empires = Object.values(t.g.empires)
  const players = [...t.state.turnOrder].sort((a, b) => (a === t.me ? -1 : b === t.me ? 1 : 0))
  const ofPlayer = (p: PlayerId) => empires.filter((e) => e.owner === p)
  const money = (e: Empire) => (t.view.empires[e.id] ?? e).money
  const total = empires.reduce((n, e) => n + money(e), 0)
  return (
    <div className="flex flex-col gap-2 text-xs">
      <div className={`flex items-center gap-1 ${compact ? 'pr-9' : ''}`} role="group" aria-label="Order">
        {(
          [
            ['player', 'By player'],
            ['richest', 'Richest first'],
          ] as const
        ).map(([o, label]) => (
          <button key={o} type="button" data-key-role="info" aria-pressed={order === o} onClick={() => setOrder(o)} className={`rounded border px-2 py-0.5 ${order === o ? 'border-amber-600 bg-amber-950/50 text-amber-200' : 'border-neutral-700 text-neutral-400 hover:bg-neutral-800'}`}>
            {label}
          </button>
        ))}
        <span className="ml-auto text-neutral-500" title="Money in every treasury together">
          All: <strong className="text-amber-300 tabular-nums">${total}</strong>
        </span>
      </div>
      {empires.length === 0 ? (
        <p className="text-neutral-500">No empires in play yet.</p>
      ) : (
        <table className="w-full border-collapse tabular-nums" aria-label="Treasury">
          <thead>
            <tr className="text-[10px] tracking-wide text-neutral-500 uppercase">
              <th className="py-0.5 text-left font-normal">Empire</th>
              <th className="py-0.5 pl-2 text-right font-normal" title="Money in the treasury now">
                Treasury
              </th>
              {!compact && (
                <th className="py-0.5 pl-2 text-right font-normal" title="Income at the next Production, from its areas (halvings included)">
                  Income
                </th>
              )}
              {!compact && (
                <th className="py-0.5 pl-2 text-right font-normal" title="Upkeep for its units at the next Production, and any tithes">
                  Upkeep
                </th>
              )}
              <th className="py-0.5 pl-2 text-right font-normal" title="What a Production would leave it to build with: treasury + income − tithes − upkeep">
                After prod.
              </th>
            </tr>
          </thead>
          {order === 'player' ? (
            players.map((p) => {
              const own = ofPlayer(p)
              if (!own.length) return null
              const sum = own.reduce((n, e) => n + money(e), 0)
              return (
                <tbody key={p} className="border-t border-neutral-800">
                  <tr>
                    <th colSpan={compact ? 3 : 5} className="pt-1.5 pb-0.5 text-left font-normal text-neutral-400">
                      <span className="flex items-baseline gap-1.5">
                        <span className="h-2 w-2 shrink-0 self-center rounded-full" style={{ background: t.players.find((x) => x.id === p)?.color ?? '#888' }} />
                        <span className="truncate">
                          {t.name(p)}
                          {p === t.me ? ' (you)' : ''}
                        </span>
                        {own.length > 1 && (
                          <span className="ml-auto text-neutral-500">
                            total <strong className="text-amber-200">${sum}</strong>
                          </span>
                        )}
                      </span>
                    </th>
                  </tr>
                  {own.map((e) => (
                    <Row key={e.id} t={t} e={e} acting={e.id === acting} compact={compact} />
                  ))}
                </tbody>
              )
            })
          ) : (
            <tbody className="border-t border-neutral-800">
              {[...empires]
                .sort((a, b) => money(b) - money(a) || a.name.localeCompare(b.name))
                .map((e) => (
                  <Row key={e.id} t={t} e={e} acting={e.id === acting} compact={compact} owner />
                ))}
            </tbody>
          )}
        </table>
      )}
    </div>
  )
}

function Row({ t, e, acting, compact, owner = false }: { t: Table; e: Empire; acting: boolean; compact: boolean; owner?: boolean }) {
  const planned = t.view.empires[e.id] ?? e
  const o = productionOutlook(t.ctx, e)
  const home = homeArea(t, e)
  const upkeep = o.upkeep
  return (
    <tr className={acting ? 'bg-amber-950/40' : undefined}>
      <td className="w-full py-0.5 pr-1">
        <span className="flex min-w-0 items-center gap-1.5">
          <span className="h-2.5 w-2.5 shrink-0 rounded-sm ring-1 ring-black/40" style={{ background: swatch(unitColour(e.counterSet)) }} />
          <button type="button" data-key-role="none" className="text-left font-semibold whitespace-nowrap text-neutral-100 hover:underline disabled:hover:no-underline" disabled={!home} onClick={() => home && t.goTo(home)} {...empireHover(t, e.id)}>
            {e.name}
          </button>
          {acting && <span className="shrink-0 rounded bg-amber-600 px-1 text-[9px] font-semibold text-white">acting</span>}
          {owner && <span className="shrink-0 truncate text-[10px] text-neutral-500">{t.name(e.owner)}</span>}
        </span>
      </td>
      <td className="py-0.5 pl-2 text-right text-sm font-bold whitespace-nowrap text-amber-300">
        {planned.money !== e.money && (
          <span className="mr-1 text-[10px] font-normal text-neutral-500 line-through" title="Before the plan you are making">
            ${e.money}
          </span>
        )}
        ${planned.money}
      </td>
      {!compact && <td className="py-0.5 pl-2 text-right text-emerald-300" title={o.income.halvings.length ? `Halved: ${o.income.halvings.join(', ')}` : `From ${payingAreas(o.income)} area${payingAreas(o.income) === 1 ? '' : 's'}`}>+${o.income.total}{o.income.halvings.length > 0 && <span className="ml-1 text-[10px] text-amber-300">halved</span>}</td>}
      {!compact && (
        <td className="py-0.5 pl-2 text-right text-rose-300" title={`${o.units} unit${o.units === 1 ? '' : 's'}${o.tithes.length ? `; tithe to ${o.tithes.map((x) => x.name).join(', ')}` : ''}`}>
          −${upkeep}
        </td>
      )}
      <td className={`py-0.5 pl-2 text-right whitespace-nowrap ${o.remaining >= 0 ? 'text-neutral-200' : 'text-rose-400'}`} title={o.remaining >= 0 ? 'Left to build with after a Production' : `Short $${-o.remaining} for upkeep: some units would have to go`}>
        {o.remaining >= 0 ? `$${o.remaining}` : `−$${-o.remaining}`}
        {compact && <span className="ml-1 text-[10px] text-neutral-500">(+{o.income.total} −{upkeep})</span>}
      </td>
    </tr>
  )
}
