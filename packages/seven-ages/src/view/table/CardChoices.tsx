// Picking cards from the Orders panel, not only the hand tray: every step
// that asks for cards (Destiny's discards, discarding to the limit,
// redemption, the empire to start, a bid, a trade card) lists the hand here
// as buttons — the starting age first, the value, the empire, the event and
// when it may be played — kept in step with the tray (both read and write
// `t.handPick`). A card the step can't take is disabled with the rules'
// reason beside it. A card's full text is in its tooltip (./CardTip.tsx);
// on a phone that needs tap-to-show (todo.md, "Phone / no-hover"). A step
// may open its own controls right under the picked card (`under`).
//
// `CardButton` is one such card: the standard look of a card in the Orders
// panel, also for one shown to decide about rather than pick (Kismet's drawn
// card, Lior 27 Dec 2026), so its pop-up opens there like anywhere else.

import type { ReactNode } from 'react'
import { cardById } from '../../data/cards/index.ts'
import { AgeBadge } from '../HandCard.tsx'
import { ArtefactBadge, ArtefactEffect, noCounterLeft } from '../ArtefactBadge.tsx'
import { ARTEFACT_BY_ID } from '../../data/artefacts.ts'
import { TIMING_LETTER, type Table } from './context.ts'
import { cardHover } from './CardTip.tsx'
import { useShowUnder } from './useShowUnder.ts'
import { eventSummary } from '../eventSummaries.ts'

/** One card as the Orders panel shows it, its pop-up on hover or a long press. Without `onClick` it isn't a button: the choices about it stand beside it. */
export function CardButton({ t, id, on = false, disabled, onClick }: { t: Table; id: number; on?: boolean; disabled?: boolean; onClick?: () => void }) {
  const c = cardById(id)
  const label = `${c.empire.name}, value ${c.value}, ages ${c.empire.ages.join(' ')}, artefact ${ARTEFACT_BY_ID[c.artefact]?.name ?? c.artefact}${noCounterLeft(t.ctx, c.artefact) ? ' (no counter left)' : ''}: ${c.event.name}`
  const look = 'flex items-center gap-2 rounded border px-1.5 py-1 text-left text-xs'
  const face = (
    <>
      <AgeBadge ages={c.empire.ages} empire={c.empire} />
      <span className="rounded bg-neutral-800 px-1.5 font-bold text-amber-200" title="Card value">
        {c.value}
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline gap-1.5">
          <span className="truncate font-semibold text-neutral-100">{c.empire.name}</span>
          <ArtefactBadge id={c.artefact} ctx={t.ctx} className="text-[10px]" />
        </span>
        <ArtefactEffect id={c.artefact} lines={1} />
        <span className="block truncate text-[10px] text-sky-300">
          {c.event.name} <span className="text-neutral-500">{c.event.timing.map((x) => TIMING_LETTER[x] ?? x).join('')}</span>
          {eventSummary(c) && <span className="font-medium text-neutral-200"> — {eventSummary(c)}.</span>}
          <span className="text-neutral-400"> {eventSummary(c) ? '' : '— '}{c.event.text}</span>
        </span>
      </span>
      {on && <span className="text-amber-300">✓</span>}
    </>
  )
  if (!onClick) {
    return (
      <div role="group" aria-label={label} {...cardHover(t, id)} className={`${look} border-neutral-700`}>
        {face}
      </div>
    )
  }
  return (
    <button
      type="button"
      disabled={disabled}
      aria-pressed={on}
      aria-label={label}
      onClick={onClick}
      {...cardHover(t, id)}
      className={`${look} disabled:cursor-not-allowed disabled:opacity-45 ${on ? 'border-amber-400 bg-amber-900/50' : 'border-neutral-700 hover:bg-neutral-800'}`}
    >
      {face}
    </button>
  )
}

export function CardChoices({ t, many, why, note, under, label = 'Your hand' }: { t: Table; many: boolean; why?: (id: number) => string | null; /** A line under a card that can be picked (Start empire: what Friendly Natives could win over). */ note?: (id: number) => string | null; /** What opens right under a picked card (Start empire: its colour and Start button). */ under?: (id: number) => ReactNode; label?: string }) {
  const { list, tapped } = useShowUnder(t.handPick)
  const hand = (t.me ? (t.g.players[t.me]?.hand ?? []) : []).filter((id): id is number => Boolean(id))
  const cards = [...new Set(hand)].map(cardById).sort((x, y) => Math.min(...x.empire.ages) - Math.min(...y.empire.ages) || x.id - y.id)
  if (!cards.length) return <span className="text-xs text-neutral-500">Your hand is empty.</span>
  const toggle = (id: number) => {
    tapped()
    const on = t.handPick.includes(id)
    t.setHandPick(many ? (on ? t.handPick.filter((x) => x !== id) : [...t.handPick, id]) : on ? [] : [id])
  }
  return (
    <div ref={list} className="mb-2 flex flex-col gap-1.5" role="group" aria-label={label}>
      <div className="flex flex-col gap-1">
        {cards.map((c) => {
          const reason = why?.(c.id) ?? null
          const on = t.handPick.includes(c.id)
          const opened = on ? under?.(c.id) : null
          return (
            <div key={c.id} className="flex flex-col">
              <CardButton t={t} id={c.id} on={on} disabled={Boolean(reason)} onClick={() => toggle(c.id)} />
              {reason && <span className="ml-1 text-[11px] text-rose-300">{reason}</span>}
              {!reason && note?.(c.id) && <span className="ml-1 text-[11px] text-sky-300">{note(c.id)}</span>}
              {opened && <div data-under-card className="mt-1 mb-1">{opened}</div>}
            </div>
          )
        })}
      </div>
    </div>
  )
}
