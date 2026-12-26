// What a marker face would let an empire do, shown while placing action
// markers when you hover the face (on a phone: long press it, ../longPress.tsx).
// Lior, 15 Dec 2026: on Civilise, "which actions are expected to be
// available"; on Trade, "which empires are in range, and which cards does the
// player have". Both read the game as it stands now, so they are a forecast:
// a Production, a war or a card played before the marker flips can change
// them. Like the Start and Production cards (./StartTip.tsx,
// ./ProductionTip.tsx), a tooltip at the cursor.

import { useMemo, useState, type ReactNode } from 'react'
import { cardById } from '../../data/cards/index.ts'
import { tradePartners, tradeValue } from '../../engine/trade.ts'
import type { Empire } from '../../types.ts'
import { Tooltip } from '../tooltip.tsx'
import { civiliseOutlook, OUTLOOK_TITLE } from './civiliseOutlook.ts'
import { cardHover } from './CardTip.tsx'
import type { Table } from './context.ts'
import { empireHover } from './EmpireTip.tsx'

const card = 'flex w-80 flex-col gap-1 rounded-lg border border-neutral-700 bg-neutral-950/95 p-2 text-xs text-neutral-200 shadow-xl'
const FORECAST = 'As things stand now: it may change before the marker flips.'

function CiviliseCard({ t, e }: { t: Table; e: Empire }) {
  // Dozens of dry runs of the rules: only while the card is open, once per game state.
  // eslint-disable-next-line react-hooks/exhaustive-deps -- the names are functions of the state
  const outlook = useMemo(() => (t.me ? civiliseOutlook(t.state, t.me, e.id, { area: t.areaName, empire: (x) => t.empireName(x) }) : null), [t.state, t.me, e.id])
  return (
    <div className={card} role="tooltip" aria-label={`What a Civilise of ${e.name} could do`}>
      <strong className="text-sm text-neutral-50">Civilise {e.name}</strong>
      <span className="text-[11px] text-neutral-500">{FORECAST}</span>
      {!outlook || outlook.parts.length === 0 ? (
        <div className="text-rose-300">Nothing a Civilise could do now.</div>
      ) : (
        <ul className="flex flex-col gap-1">
          {outlook.parts.map((p) => (
            <li key={`${p.stage}|${p.title ?? ''}`} className="flex gap-2">
              <span className="w-16 shrink-0 text-neutral-400">{p.title ?? OUTLOOK_TITLE[p.stage]}</span>
              <span className="flex min-w-0 flex-col">
                {p.items.map((x) => (
                  <span key={x} className={p.down?.includes(x) ? 'text-red-300/70' : 'text-neutral-100'}>
                    {x}
                    {p.own?.includes(x) && <span className="ml-1.5 rounded bg-emerald-900/60 px-1 text-[10px] text-emerald-300">on {e.name}</span>}
                  </span>
                ))}
              </span>
            </li>
          ))}
        </ul>
      )}
      {outlook && <span className="mt-0.5 border-t border-neutral-800 pt-0.5 text-[11px] text-neutral-500">Treasury ${outlook.money}</span>}
    </div>
  )
}

/**
 * Trade, kept short (Lior, 15 Dec: "much more concise. Empire, trade number,
 * level"): this empire, then each one it could trade with, by trade number
 * after every modifier (engine/trade.ts tradeValue: the card's number, wonders,
 * Scientists, disorder — all but the cards traded), and progress level, green
 * when ahead of this empire (a win there progresses one level more), red when
 * behind. Then the values of the cards in hand.
 */
function TradeCard({ t, e }: { t: Table; e: Empire }) {
  const partners = tradePartners(t.ctx, e)
  // Partners who traded already this turn are offered only when no one else is (05.003).
  const inRange = Object.values(t.g.empires).filter((x) => x.owner !== e.owner && partners.includes(x.id))
  const hand = (t.me ? (t.g.players[t.me]?.hand ?? []) : []).filter((c): c is number => Boolean(c)).map(cardById).sort((x, y) => y.value - x.value || x.id - y.id)
  const row = (x: Empire, own: boolean) => (
    <tr key={x.id} {...empireHover(t, x.id)} className={own ? 'text-neutral-50' : ''}>
      <td className={`pr-2 ${own ? 'font-semibold' : 'text-emerald-300'}`}>
        {x.name}
        {!own && x.tradedTurn === t.g.turn && <span className="text-[10px] text-neutral-500"> traded</span>}
      </td>
      <td className="px-2 text-right font-bold text-amber-200">{tradeValue(t.ctx, x).total}</td>
      <td className={`pl-2 text-right ${own ? '' : x.level > e.level ? 'text-emerald-300' : x.level < e.level ? 'text-rose-300' : 'text-neutral-400'}`}>{x.level}</td>
    </tr>
  )
  return (
    <div className="flex w-60 flex-col gap-1 rounded-lg border border-neutral-700 bg-neutral-950/95 p-2 text-xs text-neutral-200 shadow-xl" role="tooltip" aria-label={`Who ${e.name} could trade with`}>
      <table>
        <thead>
          <tr className="text-[10px] text-neutral-500">
            <th className="pr-2 text-left font-normal">Empire</th>
            <th className="px-2 text-right font-normal">Trade</th>
            <th className="pl-2 text-right font-normal">Level</th>
          </tr>
        </thead>
        <tbody>
          {row(e, true)}
          {inRange.map((x) => row(x, false))}
        </tbody>
      </table>
      {inRange.length === 0 && <div className="text-neutral-400">None in range: the deck.</div>}
      <div className="flex flex-wrap items-center gap-1 border-t border-neutral-800 pt-1">
        <span className="text-neutral-500">Cards</span>
        {hand.length === 0 ? <span className="text-neutral-400">none</span> : hand.map((c) => (
          <span key={c.id} {...cardHover(t, c.id)} className="rounded bg-neutral-800 px-1 font-bold text-amber-200">
            {c.value}
          </span>
        ))}
      </div>
    </div>
  )
}

/** Wraps a marker face (Civilise or Trade) of an empire's row with what it would bring, at the cursor. */
export function ActionPreviewHover({ t, e, face, children }: { t: Table; e: Empire; face: 'civilise' | 'trade'; children: ReactNode }) {
  const [at, setAt] = useState<{ x: number; y: number; anchor: Element } | null>(null)
  return (
    <span className="contents" onMouseMove={(ev) => setAt({ x: ev.clientX, y: ev.clientY, anchor: ev.currentTarget })} onMouseLeave={() => setAt(null)} onMouseDown={() => setAt(null)}>
      {children}
      {at && <Tooltip x={at.x} y={at.y} anchor={at.anchor} onGone={() => setAt(null)}>{face === 'civilise' ? <CiviliseCard t={t} e={e} /> : <TradeCard t={t} e={e} />}</Tooltip>}
    </span>
  )
}
