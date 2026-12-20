// Your hand, as a tray of small cards in the Hand panel (on a phone, the
// sheet's Hand tab) — no longer over the map on a desktop: one small card each —
// the starting age badge first and biggest (the question asked of a hand most
// is "what can I start, and when?"), the value, and the event's name with the
// letters of when it may be played. A card glows when it is usable in the
// step at hand (it could start an empire now, or the step asks for cards).
//
// When the step asks for cards (Destiny discards, the empire to start, a
// trade card, a bid) a click picks it for the Orders panel; otherwise a click
// opens the card and shows its start areas on the map. A right-click on a
// card that can react (↯) stops you being asked about it, or asks again
// (./muteReaction.ts).
//
// Cards are always whole. On a desktop (`wrap`, the dock's Hand panel) they
// wrap into rows as wide as the panel and the panel scrolls top to bottom
// (Lior, 19 Dec 2026: a narrow dock scrolling the hand sideways made no
// sense). On a phone they stay one row that keeps room above them (a picked
// card rises) and below them (its own scrollbar), and when the hand is wider
// than the screen it scrolls sideways, with ‹ › buttons at the ends that show
// while there is more to see. The mouse wheel scrolls that row sideways too
// (useWheelSideways.ts).

import { useEffect, useMemo, useRef, useState } from 'react'
import { ARTEFACT_BY_ID } from '../../data/artefacts.ts'
import { cardById } from '../../data/cards/index.ts'
import { startAge } from '../../engine/start.ts'
import { AgeBadge } from '../HandCard.tsx'
import { ArtefactBadge, ArtefactDetails, ArtefactEffect } from '../ArtefactBadge.tsx'
import { SpecialText, specialsRules } from '../SpecialText.tsx'
import { TIMING_LETTER, type Table } from './context.ts'
import { cardHover } from './CardTip.tsx'
import { useWheelSideways } from './useWheelSideways.ts'
import { allMuted, askedParts, toggleCardMute } from './muteReaction.ts'
import { cancelText, effectText, muted } from '../../engine/reactions.ts'
import { eventSummary } from '../eventSummaries.ts'

/** What the step wants from the hand: nothing, one card or several. */
export function handPickMode(t: Table): { many: boolean; label: string } | null {
  const s = t.g.step
  if (!t.myTurn || !t.me) return null
  switch (s.kind) {
    case 'destiny':
      return { many: true, label: 'Pick the cards to discard' }
    case 'destinyDiscard':
      return { many: true, label: `Pick cards to discard down to ${s.limit}` }
    case 'redemption':
    case 'enhancedDiscard':
      return { many: true, label: 'Pick the cards to discard' }
    case 'startEmpire':
      return { many: false, label: 'Pick the empire to start' }
    case 'bid':
      return { many: false, label: 'Pick the card to bid' }
    case 'trade':
      return s.trade.waiting.includes(t.me) ? { many: false, label: 'Pick your trade card' } : null
    default:
      return null
  }
}

export function HandTray({ t, focus, setFocus, wrap = false }: { t: Table; focus: number | null; setFocus: (id: number | null) => void; wrap?: boolean }) {
  const hand = useMemo(() => (t.me ? (t.g.players[t.me]?.hand ?? []) : []), [t.me, t.g.players])
  const mode = handPickMode(t)
  const startable = useMemo(() => {
    const out = new Set<number>()
    for (const id of hand) {
      if (!id) continue
      try {
        if ('age' in startAge(t.ctx, cardById(id))) out.add(id)
      } catch {
        // not startable
      }
    }
    return out
  }, [hand, t.ctx])
  // Whether the row has more to show on either side (the ‹ › buttons).
  const row = useRef<HTMLDivElement>(null)
  const [more, setMore] = useState({ left: false, right: false })
  const measure = () => {
    const el = row.current
    if (!el) return
    const next = wrap ? { left: false, right: false } : { left: el.scrollLeft > 1, right: el.scrollLeft + el.clientWidth < el.scrollWidth - 1 }
    setMore((m) => (m.left === next.left && m.right === next.right ? m : next))
  }
  useEffect(() => {
    const el = row.current
    measure()
    if (!el || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  })
  useWheelSideways(row, !wrap && Boolean(t.me) && hand.length > 0)
  const scrollBy = (dir: number) => row.current?.scrollBy({ left: dir * Math.max(140, (row.current?.clientWidth ?? 0) * 0.8), behavior: 'smooth' })
  if (!t.me || hand.length === 0) return null
  const cards = hand.filter(Boolean).map((id) => cardById(id)).sort((x, y) => Math.min(...x.empire.ages) - Math.min(...y.empire.ages) || x.id - y.id)
  const click = (id: number) => {
    if (mode) {
      const on = t.handPick.includes(id)
      t.setHandPick(mode.many ? (on ? t.handPick.filter((x) => x !== id) : [...t.handPick, id]) : on ? [] : [id])
    } else setFocus(focus === id ? null : id)
  }
  const focused = focus ? cardById(focus) : null
  return (
    <div className={`pointer-events-auto flex max-w-full flex-col gap-1 ${wrap ? 'items-stretch' : 'items-center'}`}>
      {focused && !mode && (
        <div className="max-w-xl rounded border border-neutral-700 bg-neutral-950/95 p-2 text-xs text-neutral-200 shadow-xl">
          <strong className="text-sm">{focused.empire.name}</strong> <span className="text-neutral-500">#{focused.id}</span>
          {focused.empire.starts.length > 0 ? <span className="text-neutral-400"> · start areas outlined on the map</span> : focused.empire.startRule ? <span className="text-neutral-400"> · you pick its start area; where it may start now is outlined on the map</span> : <span className="text-amber-300"> · no fixed start area</span>}
          {focused.empire.specialText && (
            <div className="mt-1">
              <span className="text-amber-200">Special: </span>
              <SpecialText card={focused} on={Boolean(t.g.specials)} rules={specialsRules(t.g)} />
            </div>
          )}
          <ArtefactDetails id={focused.artefact} className="mt-1" />
          <div className="text-sky-300">
            Event: {focused.event.name} ({focused.event.timing.map((x) => TIMING_LETTER[x] ?? x).join(' ')})
          </div>
          {eventSummary(focused) && <div className="font-medium text-neutral-100">{eventSummary(focused)}</div>}
          <div className="whitespace-pre-line text-neutral-300">{focused.event.text}</div>
          {t.me && askedParts(t, focused.id).map((part) => {
            const off = muted(t.g, t.me!, focused.id, part)
            return (
              <div key={part} className="mt-1 flex items-center gap-2 text-amber-200">
                <span>↯ Reaction: {part === 'cancel' ? `cancels ${cancelText(focused.id)}` : `played at ${effectText(focused.id)} of an empire in Range`}.</span>
                <button type="button" disabled={t.submitting} className="ml-auto rounded border border-neutral-600 px-1.5 py-0.5 text-neutral-200 hover:bg-neutral-800" onClick={() => t.act({ type: 'ASK_REACTION', cardId: focused.id, part, ask: off })}>
                  {off ? 'Ask me again' : 'Don’t ask me about this'}
                </button>
              </div>
            )
          })}
        </div>
      )}
      {mode && <div className="rounded bg-amber-900/90 px-2 py-0.5 text-xs text-amber-100">{mode.label}</div>}
      <div className="relative flex max-w-full items-stretch rounded-lg bg-neutral-950/85 backdrop-blur">
        {more.left && (
          <button type="button" className="shrink-0 rounded-l-lg px-1.5 text-2xl leading-none text-neutral-300 hover:bg-neutral-800 hover:text-white" onClick={() => scrollBy(-1)} aria-label="Earlier cards">
            ‹
          </button>
        )}
      <div ref={row} onScroll={measure} className={wrap ? 'flex min-w-0 flex-1 flex-wrap gap-1.5 px-2 pt-3 pb-2' : 'flex min-w-0 gap-1.5 overflow-x-auto overflow-y-hidden px-2 pt-3 pb-2 [scrollbar-width:thin]'} aria-label="Your hand">
        {cards.map((c, i) => {
          const picked = t.handPick.includes(c.id)
          const usable = mode ? true : t.g.step.kind === 'startEmpire' ? startable.has(c.id) : false
          return (
            <button
              key={`${c.id}-${i}`}
              type="button"
              onClick={() => click(c.id)}
              aria-pressed={mode ? picked : focus === c.id}
              aria-label={`${c.empire.name} · ${ARTEFACT_BY_ID[c.artefact]?.name ?? c.artefact} · ${c.event.name}${startable.has(c.id) ? ' · can start now' : ''}`}
              {...cardHover(t, c.id)}
              onContextMenu={askedParts(t, c.id).length ? (e) => {
                e.preventDefault()
                toggleCardMute(t, c.id)
              } : undefined}
              className={`flex w-32 shrink-0 flex-col gap-1 rounded-md border bg-neutral-900 p-1.5 text-left transition ${picked ? '-translate-y-2 border-amber-300 ring-2 ring-amber-300' : focus === c.id ? 'border-sky-400' : usable ? 'border-emerald-500 shadow-[0_0_10px_rgba(16,185,129,0.55)]' : 'border-neutral-700'} hover:-translate-y-1`}
            >
              <span className="flex items-start gap-1">
                <AgeBadge ages={c.empire.ages} empire={c.empire} />
                <span className="ml-auto rounded bg-neutral-800 px-1.5 text-sm font-bold text-amber-200" title="Card value">
                  {c.value}
                </span>
              </span>
              <span className="truncate text-xs font-semibold text-neutral-100">{c.empire.name}</span>
              <ArtefactBadge id={c.artefact} className="text-[10px]" />
              <ArtefactEffect id={c.artefact} lines={3} className="-mt-0.5" />
              <span className="truncate text-[10px] text-sky-300">
                {c.event.name} <span className="text-neutral-500">{c.event.timing.map((x) => TIMING_LETTER[x] ?? x).join('')}</span>
              </span>
              {startable.has(c.id) && <span className="text-[10px] text-emerald-400">can start now</span>}
              {askedParts(t, c.id).length > 0 && (
                <span className={`text-[10px] ${allMuted(t, c.id) ? 'text-neutral-500 line-through' : 'text-amber-300'}`} title={`${askedParts(t, c.id).map((part) => (part === 'cancel' ? `Can cancel ${cancelText(c.id)}` : `Can be played at ${effectText(c.id)}`)).join('; ')}. ${allMuted(t, c.id) ? 'You aren’t asked about it: right-click the card to be asked again.' : 'Right-click the card to stop being asked about it.'}`}>
                  ↯ reaction{allMuted(t, c.id) ? ' · muted' : ''}
                </span>
              )}
            </button>
          )
        })}
      </div>
        {more.right && (
          <button type="button" className="shrink-0 rounded-r-lg px-1.5 text-2xl leading-none text-neutral-300 hover:bg-neutral-800 hover:text-white" onClick={() => scrollBy(1)} aria-label="More cards">
            ›
          </button>
        )}
      </div>
    </div>
  )
}
