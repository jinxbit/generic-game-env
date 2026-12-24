// "Income and spending" on an empire's card (./EmpiresPanel.tsx; Lior, 24 Dec
// 2026: "to the empire's panel, add an income and spendings section
// (collapsible)"): what the empire earned and spent in each turn, the latest
// first, over a line for what its next Production would bring.
//
// Folded until clicked, because the figures come from the game's past
// (./moneyLedger.ts, walked by ./worldHistory.ts), which takes a moment to
// read in a long game: nothing is read until a section is open.

import { useEffect, useState } from 'react'
import { productionOutlook } from '../../engine/production.ts'
import type { Empire } from '../../types.ts'
import type { Table } from './context.ts'
import { MONEY_LABEL, type LedgerTurn } from './moneyLedger.ts'
import { productionTitle } from './ProductionTip.tsx'

/** The turns shown before "earlier turns" is asked for. */
const RECENT = 3

const money = (n: number) => (n < 0 ? `−$${-n}` : `$${n}`)
const sum = (row: LedgerTurn, sign: 1 | -1) => row.lines.reduce((n, l) => (l.amount * sign > 0 ? n + Math.abs(l.amount) : n), 0)

function Turn({ row, now }: { row: LedgerTurn; now: boolean }) {
  const earned = sum(row, 1)
  const spent = sum(row, -1)
  const lines = [...row.lines].sort((a, b) => Number(b.amount > 0) - Number(a.amount > 0))
  return (
    <li className="border-t border-neutral-800 pt-0.5" aria-label={`Turn ${row.turn}`}>
      <div className="flex items-baseline gap-1.5">
        <strong className="text-neutral-200">Turn {row.turn}</strong>
        {now && <span className="text-neutral-500">so far</span>}
        <span className="ml-auto text-emerald-300">+${earned}</span>
        <span className="text-rose-300">−${spent}</span>
        <span className="min-w-8 text-right font-semibold text-amber-300" title="Treasury after it">
          ${row.left}
        </span>
      </div>
      <dl className="grid grid-cols-[1fr_auto] gap-x-3 pl-2 text-neutral-400">
        {lines.map((l) => (
          <span key={`${l.kind}${l.amount > 0}`} className="contents">
            <dt>{MONEY_LABEL[l.kind]}</dt>
            <dd className={`text-right ${l.amount > 0 ? 'text-emerald-300/80' : 'text-rose-300/80'}`}>{l.amount > 0 ? `+$${l.amount}` : money(l.amount)}</dd>
          </span>
        ))}
      </dl>
    </li>
  )
}

function Turns({ t, e }: { t: Table; e: Empire }) {
  const [all, setAll] = useState(false)
  const ledger = t.ledger!
  const { watch } = ledger
  // Read the past while a section is open.
  useEffect(() => watch(), [watch])
  if (ledger.failed) {
    return (
      <p className="text-neutral-500">
        The past couldn’t be read.{' '}
        <button type="button" className="underline hover:text-neutral-300" onClick={ledger.retry}>
          Try again
        </button>
      </p>
    )
  }
  if (!ledger.book) return <p className="text-neutral-500">Reading the past… {Math.round(ledger.progress * 100)}%</p>
  const turns = [...(ledger.book[e.id] ?? [])].reverse()
  if (!turns.length) return <p className="text-neutral-500">Nothing earned or spent yet.</p>
  const shown = all ? turns : turns.slice(0, RECENT)
  return (
    <>
      <ul className="flex flex-col gap-1">
        {shown.map((row) => (
          <Turn key={row.turn} row={row} now={row.turn === t.g.turn} />
        ))}
      </ul>
      {turns.length > RECENT && (
        <button type="button" className="self-start text-neutral-400 hover:text-neutral-200" onClick={() => setAll(!all)}>
          {all ? 'Only the latest turns' : `Show ${turns.length - RECENT} earlier turn${turns.length - RECENT === 1 ? '' : 's'}`}
        </button>
      )}
    </>
  )
}

/** The section; `e` is the empire as it is, not as a plan leaves it. Nothing where the platform can't hand over the past. */
export function IncomeSpending({ t, e }: { t: Table; e: Empire }) {
  const [open, setOpen] = useState(false)
  if (!t.ledger) return null
  const o = open ? productionOutlook(t.ctx, e) : null
  return (
    <div className="mt-1 text-[11px]">
      <button type="button" className="text-neutral-400 hover:text-neutral-200" onClick={() => setOpen(!open)} aria-expanded={open}>
        {open ? '▾' : '▸'} Income and spending
      </button>
      {o && (
        <div className="mt-0.5 flex flex-col gap-1 pl-1 tabular-nums" role="group" aria-label={`Income and spending of ${e.name}`}>
          <div className="flex items-baseline gap-1.5 text-neutral-400" title={productionTitle(t.ctx, e)}>
            Next Production
            <span className="ml-auto text-emerald-300">+${o.income.total}</span>
            <span className="text-rose-300">−${o.upkeep}</span>
            <span className={`min-w-8 text-right font-semibold ${o.remaining < 0 ? 'text-rose-400' : 'text-amber-300'}`}>{money(o.remaining)}</span>
          </div>
          <Turns t={t} e={e} />
        </div>
      )}
    </div>
  )
}
