// Playing an event card from the Orders panel (08.002-08.006): the hand's
// cards whose event may be played now, then — for the one picked — what it
// can be played on, as buttons. The targets come from the rules
// (../eventTargets.ts: every candidate dry-run as a PLAY_EVENT), so an event
// that needs an empire offers exactly the empires it may name, one that needs
// an area of an empire exactly those areas, and one that needs nothing is
// simply played. Used by Destiny (Orders.tsx) and the Civilise planner.

import { useMemo, useState } from 'react'
import { cardById } from '../../data/cards/index.ts'
import type { ActionBody, Table } from './context.ts'
import { eventCards, eventTargets } from '../eventTargets.ts'
import { areaHover } from './areaHover.ts'
import { empireHover } from './EmpireTip.tsx'
import { cardHover } from './CardTip.tsx'

const chip = (on: boolean) => `rounded border px-2 py-1 text-xs ${on ? 'border-amber-400 bg-amber-900/60 text-amber-100' : 'border-neutral-700 text-neutral-200 hover:bg-neutral-800'} disabled:cursor-not-allowed disabled:opacity-35`

export function EventPicker({ t, timing }: { t: Table; timing: 'destiny' | 'civilise' }) {
  const me = t.me
  const cards = me ? eventCards(t.state, me, timing) : []
  const [card, setCard] = useState<number | null>(null)
  const chosen = card !== null && cards.includes(card) ? card : null
  const targets = useMemo(() => (chosen !== null && me ? eventTargets(t.state, me, chosen) : null), [t.state, me, chosen])
  if (!me) return null
  if (!cards.length) return <span className="text-xs text-neutral-500">No {timing === 'destiny' ? 'Destiny ' : ''}events in your hand.</span>
  const play = (target?: string) => {
    if (chosen === null) return
    const action: ActionBody = { type: 'PLAY_EVENT', cardId: chosen, ...(target ? { target } : {}) }
    t.act(action)
    setCard(null)
  }
  const ev = chosen !== null ? cardById(chosen).event : null
  const on = (label: string, ids: string[], name: (id: string) => string, hover: (id: string) => object) =>
    ids.length > 0 && (
      <div>
        <div className="mb-1 text-[11px] text-neutral-400">{label}</div>
        <div className="flex flex-wrap gap-1.5">
          {ids.map((id) => (
            <button key={id} type="button" {...hover(id)} className={chip(false)} disabled={t.submitting} onClick={() => play(id)} aria-label={`Play ${ev!.name} on ${name(id)}`}>
              {name(id)}
            </button>
          ))}
        </div>
      </div>
    )
  return (
    <div className="flex flex-col gap-2" role="group" aria-label="Play an event">
      <div className="flex flex-wrap gap-1.5">
        {cards.map((id) => {
          const c = cardById(id)
          return (
            <button key={id} type="button" className={chip(chosen === id)} aria-pressed={chosen === id} onClick={() => setCard(chosen === id ? null : id)} {...cardHover(t, id)} aria-label={`${c.event.name} (the ${c.empire.name} card)`}>
              {c.event.name} <span className="text-[10px] text-neutral-400">· {c.empire.name}</span>
            </button>
          )
        })}
      </div>
      {ev && targets && (
        <div className="flex flex-col gap-1.5 rounded border border-neutral-800 p-1.5">
          <p className="text-xs text-neutral-300">
            <strong>{ev.name}</strong>: {ev.text}
            {!ev.hook && <span className="ml-1 text-neutral-500">(no effect in this version yet)</span>}
          </p>
          {targets.free && (
            <button type="button" className={`${chip(false)} self-start`} disabled={t.submitting} onClick={() => play()}>
              Play {ev.name}
            </button>
          )}
          {targets.why && <span className="text-xs text-rose-300">{targets.why}</span>}
          {on('On an empire', targets.empires, t.empireName, (id) => empireHover(t, id))}
          {on('On an area', targets.areas, t.areaName, (id) => areaHover(t, id))}
          {on('On a player', targets.players, (id) => t.state.players.find((p) => p.id === id)?.displayName ?? id, () => ({}))}
        </div>
      )}
    </div>
  )
}
