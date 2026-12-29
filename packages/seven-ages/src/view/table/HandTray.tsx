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
// (./muteReaction.ts); the opened card also offers being asked only on your
// own turn (Lior, 29 Dec 2026).
//
// On a desktop (`wrap`, the dock's Hand panel) the cards wrap into rows as wide
// as the panel and the panel scrolls top to bottom (Lior, 19 Dec 2026: a
// narrow dock scrolling the hand sideways made no sense). On a phone the hand
// is a list, one card per row across the whole width, scrolled top to bottom
// with the panel (Lior, 25 Dec 2026: the sideways row of small cards "is not
// really comfortable"), and a card opens right under its own row.
//
// Either way a card's event shows its one-line summary (../eventSummaries.ts)
// under its name (Lior, 25 Dec 2026).

import { useMemo, type MouseEvent, type ReactNode } from 'react'
import { ARTEFACT_BY_ID } from '../../data/artefacts.ts'
import { cardById } from '../../data/cards/index.ts'
import { startAge } from '../../engine/start.ts'
import { AgeBadge } from '../HandCard.tsx'
import { ArtefactBadge, ArtefactDetails, ArtefactEffect, noCounterLeft } from '../ArtefactBadge.tsx'
import { SpecialText, specialsRules } from '../SpecialText.tsx'
import { TIMING_LETTER, type Table } from './context.ts'
import { cardHover } from './CardTip.tsx'
import { allMuted, askedParts, toggleCardMute } from './muteReaction.ts'
import { cancelText, effectText, hasMyTurn, modifierOf, muted, onlyMyTurn } from '../../engine/reactions.ts'
import { useShowUnder } from './useShowUnder.ts'
import { eventSummary } from '../eventSummaries.ts'
import type { Card } from '../../types.ts'
import { startAreasText } from '../startConditionsText.ts'

/** What the step wants from the hand: nothing, one card or several. */
export function handPickMode(t: Table): { many: boolean; label: string } | null {
  const s = t.g.step
  if (!t.myTurn || !t.me) return null
  switch (s.kind) {
    case 'destiny':
      // Kismet asks about the card just drawn, not the hand.
      return s.kismet ? null : { many: true, label: 'Pick the cards to discard' }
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

const cardLabel = (t: Table, c: Card, startable: boolean) => `${c.empire.name} · ${ARTEFACT_BY_ID[c.artefact]?.name ?? c.artefact}${noCounterLeft(t.ctx, c.artefact) ? ' (no counter left)' : ''} · ${c.event.name}${startable ? ' · can start now' : ''}`

/** A right-click on a card that can react mutes it, or asks about it again. */
const muteOnRightClick = (t: Table, id: number) =>
  askedParts(t, id).length
    ? {
        onContextMenu: (e: MouseEvent) => {
          e.preventDefault()
          toggleCardMute(t, id)
        },
      }
    : {}

/** "↯ reaction" on a card the game may ask about, struck through once muted. */
function ReactionTag({ t, id, className = '' }: { t: Table; id: number; className?: string }) {
  const parts = askedParts(t, id)
  if (!parts.length) return null
  const off = allMuted(t, id)
  const mine = !off && parts.some((part) => onlyMyTurn(t.g, t.me!, id, part))
  return (
    <span
      className={`${className} ${off ? 'text-neutral-500 line-through' : 'text-amber-300'}`}
      title={`${parts.map((part) => (part === 'cancel' ? `Can cancel ${cancelText(id)}` : `Can be played at ${effectText(id)}`)).join('; ')}. ${off ? 'You aren’t asked about it: right-click the card to be asked again.' : mine ? 'You’re asked about it only on your own turn.' : 'Right-click the card to stop being asked about it.'}`}
    >
      ↯ reaction{off ? ' · muted' : mine ? ' · my turn' : ''}
    </span>
  )
}

/** Everything a hand card opens to: where it starts, its special, artefact and event in full, and its reactions. */
function OpenCard({ t, card }: { t: Table; card: Card }) {
  return (
    <>
      {card.empire.startExtras?.oneOf || card.empire.startExtras?.plus ? <div className="text-neutral-400">Starts in {startAreasText(card.empire, t.areaName)}; outlined on the map</div> : card.empire.starts.length > 0 ? <div className="text-neutral-400">Start areas outlined on the map</div> : card.empire.startRule ? <div className="text-neutral-400">You pick its start area; where it may start now is outlined on the map</div> : <div className="text-amber-300">No fixed start area</div>}
      {card.empire.specialText && (
        <div className="mt-1">
          <span className="text-amber-200">Special: </span>
          <SpecialText card={card} on={Boolean(t.g.specials)} rules={specialsRules(t.g)} />
        </div>
      )}
      <ArtefactDetails id={card.artefact} ctx={t.ctx} className="mt-1" />
      <div className="text-sky-300">
        Event: {card.event.name} ({card.event.timing.map((x) => TIMING_LETTER[x] ?? x).join(' ')})
      </div>
      {eventSummary(card) && <div className="font-medium text-neutral-100">{eventSummary(card)}</div>}
      <div className="whitespace-pre-line text-neutral-300">{card.event.text}</div>
      {t.me && askedParts(t, card.id).map((part) => {
        const now = muted(t.g, t.me!, card.id, part) ? false : onlyMyTurn(t.g, t.me!, card.id, part) ? 'myTurn' : true
        const choices = [[true, 'Always'], ...(hasMyTurn(card.id, part) ? [['myTurn', 'Only on my turn']] : []), [false, 'Never']] as [boolean | 'myTurn', string][]
        return (
          <div key={part} className="mt-1 text-amber-200">
            <div>↯ Reaction: {part === 'cancel' ? `cancels ${cancelText(card.id)}` : `played at ${effectText(card.id)}${modifierOf(card.id) ? '' : ' of an empire in Range'}`}.</div>
            <div role="group" aria-label={`Ask me to ${part === 'cancel' ? `cancel with ${card.event.name}` : `play ${card.event.name}`}`} className="mt-1 flex flex-wrap items-center gap-1.5">
              <span className="text-neutral-400">Ask me:</span>
              {choices.map(([ask, label]) => (
                <button key={label} type="button" aria-pressed={now === ask} disabled={t.submitting || now === ask} className={`rounded border px-2 py-1 ${now === ask ? 'border-amber-300 bg-amber-900/60 text-amber-100' : 'border-neutral-600 text-neutral-200 hover:bg-neutral-800'}`} onClick={() => t.act({ type: 'ASK_REACTION', cardId: card.id, part, ask })}>
                  {label}
                </button>
              ))}
            </div>
          </div>
        )
      })}
    </>
  )
}

/** When an event may be played, in words: a phone row has the room, and no hover to explain a letter. */
const TIMING_WORD: Record<string, string> = { start: 'Start empire', production: 'Production', trade: 'Trade', manoeuvre: 'Manoeuvre', destiny: 'Destiny', civilise: 'Civilise', discard: 'Discard empire', harvest: 'Harvest', any: 'any time' }

/** The phone's hand: one card per row, full width; a tapped card opens under its own row (or is picked, when the step asks for cards). */
function HandRows({ t, cards, mode, startable, focus, click, under, spread = false }: { t: Table; cards: Card[]; mode: ReturnType<typeof handPickMode>; startable: Set<number>; focus: number | null; click: (id: number) => void; under?: (card: Card) => ReactNode; /** As many columns as fit. */ spread?: boolean }) {
  const { list, tapped } = useShowUnder(t.handPick)
  return (
    <div ref={list} className="flex flex-col gap-1.5">
      {mode && <div className="sticky top-0 z-10 rounded bg-amber-900 px-2 py-1 text-xs text-amber-100">{mode.label}</div>}
      <div className={spread ? 'grid grid-cols-[repeat(auto-fill,minmax(17rem,1fr))] gap-1.5' : 'flex flex-col gap-1.5'} aria-label="Your hand">
        {cards.map((c, i) => {
          const picked = Boolean(mode) && t.handPick.includes(c.id)
          const open = !mode && focus === c.id
          const opened = picked ? under?.(c) : null
          return (
            <div key={`${c.id}-${i}`} className={`rounded-lg border bg-neutral-900 ${picked ? 'border-amber-300 ring-1 ring-amber-300' : open ? 'border-sky-400' : mode ? 'border-emerald-700' : 'border-neutral-700'}`}>
              <button
                type="button"
                onClick={() => {
                  tapped()
                  click(c.id)
                }}
                aria-pressed={mode ? picked : undefined}
                aria-expanded={mode ? undefined : open}
                aria-label={cardLabel(t, c, startable.has(c.id))}
                {...cardHover(t, c.id)}
                {...muteOnRightClick(t, c.id)}
                className="flex w-full items-start gap-2.5 p-2 text-left text-xs"
              >
                <span className={`flex shrink-0 gap-1 ${open ? 'items-center' : 'w-16 flex-col items-stretch'}`}>
                  <AgeBadge ages={c.empire.ages} empire={c.empire} />
                  <span className="rounded bg-neutral-800 px-1.5 text-center text-sm font-bold text-amber-200" title="Card value">
                    {c.value}
                  </span>
                </span>
                <span className="flex min-w-0 flex-1 flex-col gap-1">
                  <span className="flex flex-wrap items-baseline gap-x-2">
                    <strong className="text-sm text-neutral-100">{c.empire.name}</strong>
                    {startable.has(c.id) && <span className="text-[11px] text-emerald-400">can start now</span>}
                    <ReactionTag t={t} id={c.id} className="ml-auto text-[11px]" />
                  </span>
                  {!open && (
                    <>
                      <span className="flex flex-col">
                        <ArtefactBadge id={c.artefact} ctx={t.ctx} />
                        <ArtefactEffect id={c.artefact} lines={spread ? 0 : 2} className="text-[11px]" />
                      </span>
                      <span className="flex flex-col">
                        <span className="text-sky-300">
                          {c.event.name} <span className="text-neutral-400">{c.event.timing.map((x) => TIMING_WORD[x] ?? x).join(', ')}</span>
                        </span>
                        {eventSummary(c) && <span className="text-[11px] leading-snug text-sky-100/80">{eventSummary(c)}</span>}
                      </span>
                    </>
                  )}
                </span>
              </button>
              {open && (
                <div className="border-t border-neutral-800 p-2 text-xs text-neutral-200">
                  <OpenCard t={t} card={c} />
                </div>
              )}
              {opened && <div data-under-card className="px-2 pb-2">{opened}</div>}
            </div>
          )
        })}
      </div>
    </div>
  )
}

/** The whole hand on one screen, for its preview (./PanelPreview.tsx): the phone's rows, in as many columns as fit. */
export function HandPreview({ t }: { t: Table }) {
  return t.me && t.g.players[t.me]?.hand.length ? <HandTray t={t} focus={null} setFocus={() => {}} spread /> : <p className="text-neutral-500">No cards in hand.</p>
}

export function HandTray({ t, focus, setFocus, wrap = false, under, spread }: { t: Table; focus: number | null; setFocus: (id: number | null) => void; wrap?: boolean; /** On a phone: what opens right under a picked card (Start empire: its colour and Start button). */ under?: (card: Card) => ReactNode; spread?: boolean }) {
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
  if (!t.me || hand.length === 0) return null
  const cards = hand.filter(Boolean).map((id) => cardById(id)).sort((x, y) => Math.min(...x.empire.ages) - Math.min(...y.empire.ages) || x.id - y.id)
  const click = (id: number) => {
    if (mode) {
      const on = t.handPick.includes(id)
      t.setHandPick(mode.many ? (on ? t.handPick.filter((x) => x !== id) : [...t.handPick, id]) : on ? [] : [id])
    } else setFocus(focus === id ? null : id)
  }
  if (!wrap) return <HandRows t={t} cards={cards} mode={mode} startable={startable} focus={focus} click={click} under={under} spread={spread} />
  const focused = focus ? cardById(focus) : null
  return (
    <div className="pointer-events-auto flex max-w-full flex-col items-stretch gap-1">
      {focused && !mode && (
        <div className="max-w-xl rounded border border-neutral-700 bg-neutral-950/95 p-2 text-xs text-neutral-200 shadow-xl">
          <strong className="text-sm">{focused.empire.name}</strong> <span className="text-neutral-500">#{focused.id}</span>
          <OpenCard t={t} card={focused} />
        </div>
      )}
      {mode && <div className="rounded bg-amber-900/90 px-2 py-0.5 text-xs text-amber-100">{mode.label}</div>}
      <div className="flex max-w-full flex-wrap gap-1.5 rounded-lg bg-neutral-950/85 px-2 pt-3 pb-2 backdrop-blur" aria-label="Your hand">
        {cards.map((c, i) => {
          const picked = t.handPick.includes(c.id)
          const usable = mode ? true : t.g.step.kind === 'startEmpire' ? startable.has(c.id) : false
          return (
            <button
              key={`${c.id}-${i}`}
              type="button"
              onClick={() => click(c.id)}
              aria-pressed={mode ? picked : focus === c.id}
              aria-label={cardLabel(t, c, startable.has(c.id))}
              {...cardHover(t, c.id)}
              {...muteOnRightClick(t, c.id)}
              className={`flex w-32 shrink-0 flex-col gap-1 rounded-md border bg-neutral-900 p-1.5 text-left transition ${picked ? '-translate-y-2 border-amber-300 ring-2 ring-amber-300' : focus === c.id ? 'border-sky-400' : usable ? 'border-emerald-500 shadow-[0_0_10px_rgba(16,185,129,0.55)]' : 'border-neutral-700'} hover:-translate-y-1`}
            >
              <span className="flex items-start gap-1">
                <AgeBadge ages={c.empire.ages} empire={c.empire} />
                <span className="ml-auto rounded bg-neutral-800 px-1.5 text-sm font-bold text-amber-200" title="Card value">
                  {c.value}
                </span>
              </span>
              <span className="truncate text-xs font-semibold text-neutral-100">{c.empire.name}</span>
              <ArtefactBadge id={c.artefact} ctx={t.ctx} className="text-[10px]" />
              <ArtefactEffect id={c.artefact} lines={3} className="-mt-0.5" />
              <span className="truncate text-[10px] text-sky-300">
                {c.event.name} <span className="text-neutral-500">{c.event.timing.map((x) => TIMING_LETTER[x] ?? x).join('')}</span>
              </span>
              {eventSummary(c) && <span className="-mt-0.5 text-[10px] leading-snug text-sky-100/80">{eventSummary(c)}</span>}
              {startable.has(c.id) && <span className="text-[10px] text-emerald-400">can start now</span>}
              <ReactionTag t={t} id={c.id} className="text-[10px]" />
            </button>
          )
        })}
      </div>
    </div>
  )
}
