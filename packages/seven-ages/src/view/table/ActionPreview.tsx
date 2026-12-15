// What a marker face would let an empire do, shown while placing action
// markers when you hover the face (on a phone: long press it, ../longPress.tsx).
// Lior, 15 Dec 2026: on Civilise, "which actions are expected to be
// available"; on Trade, "which empires are in range, and which cards does the
// player have". Both read the game as it stands now, so they are a forecast:
// a Production, a war or a card played before the marker flips can change
// them. Like the Start and Production cards (./StartTip.tsx,
// ./ProductionTip.tsx), a tooltip at the cursor.

import { useMemo, useState, type ReactNode } from 'react'
import { ARTEFACT_BY_ID } from '../../data/artefacts.ts'
import { cardById } from '../../data/cards/index.ts'
import { tradePartners, tradeValue } from '../../engine/trade.ts'
import type { Empire } from '../../types.ts'
import { Tooltip } from '../tooltip.tsx'
import { civiliseOutlook, OUTLOOK_TITLE } from './civiliseOutlook.ts'
import type { Table } from './context.ts'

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
            <li key={p.stage} className="flex gap-2">
              <span className="w-16 shrink-0 text-neutral-400">{OUTLOOK_TITLE[p.stage]}</span>
              <span className="flex min-w-0 flex-col">
                {p.items.map((x) => (
                  <span key={x} className="text-neutral-100">
                    {x}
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

function TradeCard({ t, e }: { t: Table; e: Empire }) {
  const partners = tradePartners(t.ctx, e)
  // Partners who traded already this turn are offered only when no one else is (05.003).
  const inRange = Object.values(t.g.empires).filter((x) => x.owner !== e.owner && partners.includes(x.id))
  const value = tradeValue(t.ctx, e).total
  const hand = (t.me ? (t.g.players[t.me]?.hand ?? []) : []).filter((c): c is number => Boolean(c)).map(cardById).sort((x, y) => y.value - x.value || x.id - y.id)
  return (
    <div className={card} role="tooltip" aria-label={`Who ${e.name} could trade with`}>
      <strong className="text-sm text-neutral-50">Trade from {e.name}</strong>
      <span className="text-[11px] text-neutral-500">{FORECAST}</span>
      <div className="text-neutral-400">
        Trade number <strong className="text-amber-200">{value}</strong> · progress level <strong className="text-neutral-100">{e.level}</strong>
      </div>
      <div className="font-semibold text-neutral-300">In range</div>
      {inRange.length === 0 ? (
        <div className="text-neutral-400">No other player’s empire: you would trade with the deck.</div>
      ) : (
        <ul className="flex flex-col gap-0.5">
          {inRange.map((x) => (
            <li key={x.id} className="flex flex-col">
              <span className="flex justify-between gap-2">
                <span className="text-emerald-300">{x.name}</span>
                <span className="text-neutral-400">
                  {t.name(x.owner)}
                  {x.tradedTurn === t.g.turn ? ' · traded this turn' : ''}
                </span>
              </span>
              <span className="flex justify-between gap-2 text-[11px]">
                <span className="text-neutral-400">
                  Trade number <strong className="text-amber-200">{tradeValue(t.ctx, x).total}</strong>
                </span>
                {/* A win against a more advanced empire progresses one level more (engine/trade.ts); in a tie the partner chose, the empire behind progresses (05.010). */}
                <span className={x.level > e.level ? 'text-emerald-300' : x.level < e.level ? 'text-rose-300' : 'text-neutral-400'} title={x.level > e.level ? 'Win this trade and you progress one level more' : undefined}>
                  level {x.level} · {x.level > e.level ? `more advanced (+${x.level - e.level})` : x.level < e.level ? `less advanced (−${e.level - x.level})` : 'as advanced'}
                </span>
              </span>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-0.5 font-semibold text-neutral-300">Your cards</div>
      {hand.length === 0 ? (
        <div className="text-neutral-400">Your hand is empty.</div>
      ) : (
        <ul className="flex flex-col gap-0.5">
          {hand.map((c) => (
            <li key={c.id} className="flex items-baseline gap-2">
              <span className="w-5 shrink-0 rounded bg-neutral-800 text-center font-bold text-amber-200">{c.value}</span>
              <span className="text-neutral-100">{c.empire.name}</span>
              <span className="truncate text-[11px] text-neutral-500">{ARTEFACT_BY_ID[c.artefact]?.name}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

/** Wraps a marker face (Civilise or Trade) of an empire's row with what it would bring, at the cursor. */
export function ActionPreviewHover({ t, e, face, children }: { t: Table; e: Empire; face: 'civilise' | 'trade'; children: ReactNode }) {
  const [at, setAt] = useState<{ x: number; y: number } | null>(null)
  return (
    <span className="contents" onMouseMove={(ev) => setAt({ x: ev.clientX, y: ev.clientY })} onMouseLeave={() => setAt(null)} onMouseDown={() => setAt(null)}>
      {children}
      {at && <Tooltip x={at.x} y={at.y}>{face === 'civilise' ? <CiviliseCard t={t} e={e} /> : <TradeCard t={t} e={e} />}</Tooltip>}
    </span>
  )
}
