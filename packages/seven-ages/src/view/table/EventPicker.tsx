// Playing an event card from the Orders panel (08.002-08.006): the hand's
// cards whose event may be played now, then — for the one picked — what it
// can be played on, as buttons. The targets come from the rules
// (../eventTargets.ts: every candidate dry-run as a PLAY_EVENT), so an event
// that needs an empire offers exactly the empires it may name, one that needs
// an area of an empire exactly those areas, and one that needs nothing is
// simply played. An event with a second choice (Land Reforms: which artefact
// or the disorder; Freikorps: the unit type; Chaos with two artefacts in the
// area) shows those choices, again only the legal ones, once the target is
// picked. One that takes a sum from an empire (Currency Crisis) asks for the
// empire, shown with its money, then for the sum (SumPicker). Used by Destiny, Production and Start empire (Orders.tsx) and the
// Civilise planner.
//
// Each event is listed with its one-line summary (../eventSummaries.ts) under
// its name, so what it does shows without hovering or holding the card (Lior,
// 23 Dec 2026); picking it opens its full printed text and its targets right
// under it, not under the whole list (Lior, 24 Dec 2026): across the full
// width, below its row when two events stand side by side. A Vizier's
// buttons name the card it would take instead (Lior, 24 Dec 2026): in the list
// in place of the summary, and on the button that plays it, which shows that
// card when hovered or held.
//
// Only events the rules would take now on some target are listed (a card
// with nothing to aim at isn't offered). Given a `plan` (the Civilise or build plan), a play joins the plan instead
// of being sent: the hand and the targets are those the plan leaves, checked
// in the event's place in the plan. An event whose effect is random (a card
// pick) can't be previewed, so it sends the plan so far with it.
//
// An area question (the event's target, or a second choice of areas like New
// World's) can be answered three ways (Lior, 19 Dec 2026): its buttons — more
// than a dozen are grouped by continent, A to Z inside each (../areaGroups.ts),
// with a box to filter them by name —, a click on the map, where its areas are
// outlined (Table.eventPick), or the ~ area search, which lists them first.
//
// An event that is plainly good or bad for the empire it goes on lists the
// likely side's empires and folds the other's (./EmpireSides.tsx,
// ../eventSides.ts; Lior, 24 Dec 2026).
//
// Hidden Treasure plays the artefact on the card of the empire picked, so its
// empires are listed with that artefact (TreasureButtons; Lior, 25 Dec 2026).
//
// Infiltration plays the event on an empire's card, so it first lists the
// events it can play now, each with its empire and summary, and asks for the
// target of the one picked under it, just as if that card were in the hand
// (Lior, 30 Dec 2026).
//
// In a reaction window ("Play a card?") a right-click on a card stops you
// being asked about it (`mute`, ./muteReaction.ts).

import { Fragment, useEffect, useMemo, useRef, useState } from 'react'
import { cardById } from '../../data/cards/index.ts'
import type { ActionBody, Table } from './context.ts'
import { reactionPossible } from '../../engine/reactions.ts'
import { eventChoices, eventImplemented, eventPickCount, eventPlayProblem, eventRandom, eventTargets, infiltrated, infiltrating, infiltratingProbe, playableEventCards, playsAnother, vizierTakes, type EventPlay, type EventProbe } from '../eventTargets.ts'
import { contextFor, type GameState } from '../../rules.ts'
import { AreaButton } from './AreaButton.tsx'
import { HighlightAreas } from './AreaList.tsx'
import { empireHover } from './EmpireTip.tsx'
import { empireButton } from '../empireButton.ts'
import { cardHover } from './CardTip.tsx'
import { cardOf } from '../../playedCard.ts'
import { ARTEFACT_BY_ID } from '../../data/artefacts.ts'
import { ArtefactBadge, noCounterLeft } from '../ArtefactBadge.tsx'
import { WhyNotButton } from './WhyNot.tsx'
import { rightClick } from './muteReaction.ts'
import { groupAreasByContinent } from '../areaGroups.ts'
import { eventSummary } from '../eventSummaries.ts'
import { eventChoiceSide, eventTargetSide, type EventSide } from '../eventSides.ts'
import { EmpireSides } from './EmpireSides.tsx'
import { foldName } from '../areaSearch.ts'
import type { AreaId } from '../../types.ts'

const chip = (on: boolean) => `rounded border px-2 py-1 text-xs ${on ? 'border-amber-400 bg-amber-900/60 text-amber-100' : 'border-neutral-700 text-neutral-200 hover:bg-neutral-800'} disabled:cursor-not-allowed disabled:opacity-35`

const TIMING_LABEL = { destiny: 'Destiny ', civilise: '', production: 'Production ', start: 'Start empire ', trade: 'Trade ', manoeuvre: 'Manoeuvre ', harvest: 'Harvest ', discard: 'Discard empire ', any: '' } as const

/** A plan the event joins: the game as it leaves it, its check for a part, and how to add one or send the plan with one. */
export interface EventPlan {
  state: GameState
  probe: EventProbe
  add: (play: EventPlay) => void
  sendWith: (play: EventPlay) => void
  /**
   * A Manoeuvre's plan: whether this play, on its target, stops for another
   * player's answer. Then (or when a card decides it) `sendWith` plays it on
   * its own and the plan stays; any other joins the plan.
   */
  answered?: (play: EventPlay) => boolean
}

/** A window's right-click mute (./muteReaction.ts): whether a card is muted, and toggle it (`others`: the other unmuted cards listed). */
export interface EventMute {
  muted: (id: number) => boolean
  toggle: (id: number, others: number) => void
}

/** A target's or choice's button: an empire's has a band of its colour, any other is a plain chip. */
const pickLook = (t: Table, id: string, on: boolean) => {
  const e = t.g.empires[id]
  if (!e) return { className: chip(on) }
  const look = empireButton(e.counterSet, on)
  return { className: `${look.className} px-2 py-1 text-xs`, style: look.style }
}

export function EventPicker({ t, timing, plan, mute }: { t: Table; timing: 'destiny' | 'civilise' | 'production' | 'start' | 'trade' | 'manoeuvre' | 'harvest' | 'discard' | 'any'; plan?: EventPlan; mute?: EventMute }) {
  const me = t.me
  const state = plan?.state ?? t.state
  const probe = plan?.probe
  // Only the events the rules would take now (on some target), in the plan's place when there is one.
  // Keyed on the state (a plan's preview changes with the plan): a planner passes a fresh probe each render.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const cards = useMemo(() => (me ? playableEventCards(state, me, timing, probe) : []), [state, me, timing])
  const [card, setCard] = useState<number | null>(null)
  const [aim, setAim] = useState<string | null>(null)
  // An event that takes several choices at once (New World's areas): the ones ticked so far.
  const [ticked, setTicked] = useState<string[]>([])
  // An event that takes a sum from an empire (Currency Crisis): the offer opened, and the sum picked (null = the most allowed).
  const [from, setFrom] = useState<string | null>(null)
  const [sum, setSum] = useState<number | null>(null)
  const chosen = card !== null && cards.includes(card) ? card : null
  // Infiltration: the empires whose card's event it can play, and the one picked (the only one, if there is no choice).
  const [through, setThrough] = useState<string | null>(null)
  const another = chosen !== null && playsAnother(chosen)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const sources = useMemo(() => (another && me ? infiltrated(state, me, chosen, probe) : []), [state, me, chosen, another])
  const source = sources.length === 1 ? sources[0] : through !== null && sources.includes(through) ? through : null
  // The card whose event is played: the one in the hand, or the one Infiltration plays, and its check.
  const playing = another ? (source !== null ? state.game.empires[source].cardId : null) : chosen
  const check = useMemo(() => (chosen !== null && me && source !== null ? infiltratingProbe(chosen, source, probe ?? ((b) => eventPlayProblem(state, me, b))) : probe), [state, me, chosen, source, probe])
  const targets = useMemo(() => (playing !== null && me ? eventTargets(state, me, playing, check) : null), [state, me, playing, check])
  const choices = useMemo(() => (playing !== null && me && aim !== null ? eventChoices(state, me, playing, aim, undefined, check) : []), [state, me, playing, aim, check])
  // Hotseat (rules version 11): another player could cancel it, so it can't be planned past either.
  const answerable = chosen !== null && me ? reactionPossible(state.game, me, chosen) : false
  const random = (chosen !== null && eventRandom(state, chosen)) || (playing !== null && eventRandom(state, playing)) || (answerable && !plan?.answered)
  const pickCount = playing !== null ? eventPickCount(state, playing) : 1
  const tickedNow = ticked.filter((id) => choices.some((c) => c.id === id))
  const tickedProblem = playing !== null && me && aim !== null && tickedNow.length ? eventPlayProblem(state, me, { type: 'PLAY_EVENT', cardId: playing, target: aim, choice: tickedNow.join('|') }, check) : null
  // The area question now, for the map and the ~ search (Table.eventPick): the target's areas, or — once it is picked — its choices when they are areas.
  const areaIds = useMemo(() => new Set(t.g.map.areas.map((a) => a.id)), [t.g.map.areas])
  const choiceAreas = aim !== null && choices.length > 0 && choices.every((c) => areaIds.has(c.id))
  const mapAreas: AreaId[] = !targets ? [] : aim === null ? targets.areas : choiceAreas ? choices.map((c) => c.id) : []
  const handler = useRef<(a: AreaId) => void>(() => {})
  handler.current = (a) => {
    if (aim === null) play(a)
    else if (pickCount === 1) send(aim, a)
    else tick(a)
  }
  const mapKey = `${chosen}|${source}|${aim}|${mapAreas.join(',')}|${tickedNow.join(',')}`
  const setEventPick = t.setEventPick
  useEffect(() => {
    if (!mapAreas.length || playing === null) return
    setEventPick({ areas: mapAreas, picked: tickedNow, label: cardById(playing).event.name, pick: (a) => handler.current(a) })
    return () => setEventPick(null)
  }, [mapKey]) // eslint-disable-line react-hooks/exhaustive-deps
  // Picking an event closes the one open before, which can move the new one off the panel: keep its details, and above all its button, in view.
  const chosenRef = useRef<HTMLButtonElement>(null)
  const detailsRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (chosen === null) return
    detailsRef.current?.scrollIntoView?.({ block: 'nearest' })
    chosenRef.current?.scrollIntoView?.({ block: 'nearest' })
  }, [chosen])
  // An event picked through Infiltration opens its targets under it: bring them into view too.
  const throughRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (through !== null) throughRef.current?.scrollIntoView?.({ block: 'nearest' })
  }, [through])
  if (!me) return null
  if (!cards.length) return <span className="text-xs text-neutral-500">No {TIMING_LABEL[timing]}event in your hand can be played now.</span>
  /** Forget what was picked for the event: another event, or another one through Infiltration. */
  const reset = (empire: string | null = null) => {
    setThrough(empire)
    setAim(null)
    setTicked([])
    setFrom(null)
    setSum(null)
  }
  const send = (target?: string, choice?: string) => {
    if (chosen === null) return
    const own: EventPlay = { type: 'PLAY_EVENT', cardId: chosen, ...(target ? { target } : {}), ...(choice ? { choice } : {}) }
    const action = source !== null ? infiltrating(chosen, source, own) : own
    if (!plan) t.act(action as ActionBody)
    else if (random || plan.answered?.(action)) plan.sendWith(action)
    else plan.add(action)
    setCard(null)
    reset()
  }
  const play = (target?: string) => {
    setTicked([])
    setFrom(null)
    setSum(null)
    if (playing !== null && me && target && eventChoices(state, me, playing, target, undefined, check).length) setAim(target)
    else send(target)
  }
  const tick = (id: string) => setTicked(tickedNow.includes(id) ? tickedNow.filter((x) => x !== id) : tickedNow.length < pickCount ? [...tickedNow, id] : tickedNow)
  // Sums: the richest empire first. An offer the plan no longer allows closes itself.
  const offers = choices.some((c) => c.sum) ? [...choices].sort((a, b) => (b.sum?.saved ?? 0) - (a.sum?.saved ?? 0)) : choices
  const offer = choices.find((c) => c.sum && c.sum.prefix === from)?.sum ?? null
  const ev = playing !== null ? cardById(playing).event : null
  // Vizier (from the hand, or on an empire's card through Infiltration): the card it would take, named on the button that plays it (Lior, 20 and 24 Dec 2026).
  const takes = playing !== null ? vizierTakes(state, playing) : undefined
  const on = (label: string, ids: string[], name: (id: string) => string, hover: (id: string) => object, side?: EventSide) => {
    if (!ids.length) return null
    const button = (id: string) => (
      <button key={id} type="button" {...hover(id)} {...pickLook(t, id, aim === id)} aria-pressed={aim === id} disabled={t.submitting} onClick={() => play(id)} aria-label={`Play ${ev!.name} on ${name(id)}`}>
        {name(id)}
      </button>
    )
    return (
      <div>
        <div className="mb-1 text-[11px] text-neutral-400">{label}</div>
        <div className="flex flex-wrap gap-1.5">{side ? <EmpireSides key={playing ?? undefined} t={t} empires={ids.map((id) => state.game.empires[id])} harmful={side === 'bad'} button={(e) => button(e.id)} /> : ids.map(button)}</div>
      </div>
    )
  }
  const choiceSide = playing !== null ? eventChoiceSide(cardById(playing)) : undefined
  const offerButton = (c: (typeof choices)[number]) => {
    const s = c.sum
    return (
      <button
        key={c.id}
        type="button"
        {...pickLook(t, s?.empire ?? c.id, Boolean(s && s.prefix === from))}
        disabled={t.submitting}
        {...(s ? { ...empireHover(t, s.empire), 'aria-pressed': s.prefix === from } : {})}
        onClick={() => {
          if (!s) return send(aim ?? undefined, c.id)
          setFrom(s.prefix === from ? null : s.prefix)
          setSum(null)
        }}
        aria-label={s ? `${ev!.name}: ${c.label}` : `Play ${ev!.name}: ${c.label}`}
      >
        {c.label}
      </button>
    )
  }
  // What the event played can go on, then its second choice.
  const aiming = ev && targets && (
    <>
      {targets.free && (
        <button type="button" className={`${chip(false)} self-start text-left`} disabled={t.submitting} onClick={() => play()} {...cardHover(t, takes)}>
          {plan && !random ? `Add ${ev.name} to the plan` : `Play ${ev.name}`}
          {takes && <>: take <TakenCard t={t} id={takes} /></>}
        </button>
      )}
      {targets.why && <span className="text-xs text-rose-300">{targets.why}</span>}
      {ev.name === HIDDEN_TREASURE ? (
        <TreasureButtons t={t} state={state} can={targets.empires} onPlay={play} />
      ) : on('On an empire', targets.empires, t.empireName, (id) => empireHover(t, id), eventTargetSide(cardById(playing!)))}
      {targets.areas.length > 0 && (
        <AreaButtons t={t} label="On an area" ids={targets.areas} name={t.areaName} on={(id) => aim === id} disabled={() => t.submitting} onClick={(id) => play(id)} aria={(id) => `Play ${ev!.name} on ${t.areaName(id)}`} />
      )}
      {on('On a player', targets.players, (id) => t.state.players.find((p) => p.id === id)?.displayName ?? id, () => ({}))}
      {aim !== null && choiceAreas && pickCount === 1 && (
        <AreaButtons t={t} label="Then" ids={choices.map((c) => c.id)} name={(id) => choices.find((c) => c.id === id)?.label ?? t.areaName(id)} on={() => false} disabled={() => t.submitting} onClick={(id) => send(aim, id)} aria={(id) => `Play ${ev!.name}: ${choices.find((c) => c.id === id)?.label ?? id}`} />
      )}
      {aim !== null && !choiceAreas && choices.length > 0 && pickCount === 1 && (
        <div>
          <div className="mb-1 text-[11px] text-neutral-400">{choices.every((c) => c.sum) ? 'Take money from' : 'Then'}</div>
          <div className="flex flex-wrap gap-1.5">
            {choiceSide && offers.every((c) => c.sum) ? (
              <EmpireSides
                key={`${playing}|${aim}`}
                t={t}
                empires={offers.map((c) => state.game.empires[c.sum!.empire])}
                harmful={choiceSide === 'bad'}
                button={(e) => offers.filter((c) => c.sum!.empire === e.id).map(offerButton)}
              />
            ) : (
              offers.map(offerButton)
            )}
          </div>
          {offer && (
            <SumPicker
              max={offer.max}
              sum={Math.min(sum ?? offer.max, offer.max)}
              saved={offer.saved}
              from={t.empireName(offer.empire)}
              to={state.game.empires[aim] ? { name: t.empireName(aim), money: state.game.empires[aim].money } : null}
              disabled={t.submitting}
              label={plan && !random ? `Add ${ev.name} to the plan` : `Play ${ev.name}`}
              onPick={setSum}
              onPlay={(n) => send(aim, `${offer.prefix}${n}`)}
            />
          )}
        </div>
      )}
      {aim !== null && choices.length > 0 && pickCount > 1 && (
        <div>
          {choiceAreas ? (
            <AreaButtons t={t} label={`Then choose up to ${pickCount}`} ids={choices.map((c) => c.id)} name={(id) => choices.find((c) => c.id === id)?.label ?? t.areaName(id)} on={(id) => tickedNow.includes(id)} disabled={(id) => t.submitting || (!tickedNow.includes(id) && tickedNow.length >= pickCount)} onClick={tick} aria={(id) => `${ev.name}: ${choices.find((c) => c.id === id)?.label ?? id}`} />
          ) : (
            <>
              <div className="mb-1 text-[11px] text-neutral-400">Then choose up to {pickCount}</div>
              <div className="flex flex-wrap gap-1.5">
                {choices.map((c) => (
                  <button key={c.id} type="button" {...pickLook(t, c.id, tickedNow.includes(c.id))} aria-pressed={tickedNow.includes(c.id)} disabled={t.submitting || (!tickedNow.includes(c.id) && tickedNow.length >= pickCount)} onClick={() => tick(c.id)} aria-label={`${ev.name}: ${c.label}`}>
                    {c.label}
                  </button>
                ))}
              </div>
            </>
          )}
          <div className="mt-1.5 flex flex-wrap items-center gap-2">
            <button type="button" className={chip(false)} disabled={t.submitting || !tickedNow.length || Boolean(tickedProblem)} onClick={() => send(aim, tickedNow.join('|'))}>
              {plan && !random ? `Add ${ev.name} to the plan` : `Play ${ev.name}`}{tickedNow.length ? ` (${tickedNow.length})` : ''}
            </button>
            {tickedProblem && <span className="text-xs text-rose-300">{tickedProblem}</span>}
          </div>
        </div>
      )}
    </>
  )
  const held = chosen !== null ? cardById(chosen).event : null
  // Infiltration's own text goes under its events, so a phone shows them at once.
  const text = held && (
    <p className="text-xs text-neutral-300">
      <strong>{held.name}</strong>: {held.text}
      {chosen !== null && !eventImplemented(t.state, chosen) && <span className="ml-1 text-neutral-500">(no effect in this version yet)</span>}
      {plan && (!another || source !== null) && <span className="ml-1 text-neutral-500">{plan.answered ? (random ? '(played at once)' : answerable ? '(joins your plan, or played at once if it can be answered)' : '(joins your plan)') : random ? '(sends your plan so far with it)' : '(joins your plan)'}</span>}
    </p>
  )
  const details = held && (another || targets) && (
    <div ref={detailsRef} className="col-span-full flex flex-col gap-1.5 rounded border border-amber-400/60 p-1.5" role="group" aria-label={`${held.name}: details`}>
      {another ? (
        <div role="group" aria-label={`Events ${held.name} can play`}>
          <div className="mb-1 text-[11px] text-neutral-400">{sources.length ? 'Events it can play now, each on an empire’s card' : 'No event on an empire’s card can be played now.'}</div>
          <div className="grid grid-flow-row-dense grid-cols-[repeat(auto-fill,minmax(min(13rem,100%),1fr))] gap-1.5">
            {sources.map((id) => {
              const c = cardById(state.game.empires[id].cardId)
              const look = pickLook(t, id, source === id)
              const taken = vizierTakes(state, c.id)
              const summary = taken ? `Take the ${cardById(taken).empire.name} card (${cardById(taken).event.name}) from the discard pile` : eventSummary(c)
              return (
                <Fragment key={id}>
                  <button type="button" {...look} className={`${look.className} text-left`} aria-pressed={source === id} disabled={t.submitting} onClick={() => reset(source === id ? null : id)} {...cardHover(t, c.id)} aria-label={`${c.event.name} (on the ${t.empireName(id)}’ card)`} aria-description={summary}>
                    <span className="font-semibold">{c.event.name}</span> <span className="text-[10px] opacity-75">· {t.empireName(id)}</span>
                    {taken ? <span className="block text-[11px]">Take <TakenCard t={t} id={taken} /></span> : summary && <span className="block text-[11px] opacity-90">{summary}</span>}
                  </button>
                  {source === id && ev && (
                    <div ref={throughRef} className="col-span-full flex flex-col gap-1.5 border-l-2 border-amber-400/60 pl-2" role="group" aria-label={`${ev.name}: details`}>
                      <p className="text-xs text-neutral-300">{ev.text}</p>
                      {aiming}
                    </div>
                  )}
                </Fragment>
              )
            })}
          </div>
        </div>
      ) : (
        <>
          {text}
          {aiming}
        </>
      )}
      {another && text}
    </div>
  )
  return (
    <div className="flex flex-col gap-2" role="group" aria-label="Play an event">
      <div className="grid grid-flow-row-dense grid-cols-[repeat(auto-fill,minmax(min(13rem,100%),1fr))] gap-1.5">
        {cards.map((id) => {
          const c = cardById(id)
          const taken = vizierTakes(state, id)
          const summary = taken ? `Take the ${cardById(taken).empire.name} card (${cardById(taken).event.name}) from the discard pile` : eventSummary(c)
          const off = mute?.muted(id) ?? false
          return (
            <Fragment key={id}>
              <button ref={chosen === id ? chosenRef : undefined} type="button" className={`${chip(chosen === id)} text-left ${off ? 'line-through opacity-60' : ''}`} aria-pressed={chosen === id} onClick={() => {
                setCard(chosen === id ? null : id)
                reset()
              }} {...cardHover(t, id)} {...(mute ? rightClick(() => mute.toggle(id, cards.filter((x) => x !== id && !mute.muted(x)).length), off ? 'You won’t be asked about this card again. Right-click to be asked again.' : 'Right-click: don’t ask me about this card again') : {})} aria-label={`${c.event.name} (the ${c.empire.name} card)${off ? ', muted' : ''}`} aria-description={summary}>
                <span className="font-semibold">{c.event.name}</span> <span className="text-[10px] text-neutral-400">· <span className="font-semibold whitespace-nowrap text-neutral-200">{cardOf(id)}</span> · </span><ArtefactBadge id={c.artefact} ctx={t.ctx} className="text-[10px]" />
                {taken ? <span className="block text-[11px] text-neutral-300">Take <TakenCard t={t} id={taken} /></span> : summary && <span className="block text-[11px] text-neutral-300">{summary}</span>}
              </button>
              {chosen === id && details}
            </Fragment>
          )
        })}
      </div>
    </div>
  )
}

const HIDDEN_TREASURE = 'Hidden Treasure'

/**
 * Hidden Treasure's empires, each with the artefact on its card, which is what
 * the event is played for (Lior, 25 Dec 2026). An empire it can't go on because
 * no counter of its artefact is left comes last, greyed, its pop-up saying where
 * the counters are.
 */
function TreasureButtons({ t, state, can, onPlay }: { t: Table; state: GameState; can: string[]; onPlay: (id: string) => void }) {
  const ctx = useMemo(() => contextFor(state, null), [state])
  const artefactOf = (id: string) => cardById(state.game.empires[id].cardId).artefact
  const spent = Object.keys(state.game.empires).flatMap((id) => {
    const why = can.includes(id) ? null : noCounterLeft(ctx, artefactOf(id))
    return why ? [{ id, why }] : []
  })
  if (!can.length && !spent.length) return null
  const look = (id: string) => {
    const { className, style } = pickLook(t, id, false)
    return { className: `${className} flex flex-wrap items-center gap-x-2 gap-y-1 text-left`, style }
  }
  const face = (id: string) => (
    <>
      <span>{t.empireName(id)}</span>
      <ArtefactBadge id={artefactOf(id)} ctx={ctx} className="ml-auto" />
    </>
  )
  return (
    <div role="group" aria-label="Empires and their artefacts">
      <div className="mb-1 text-[11px] text-neutral-400">On an empire, for the artefact on its card</div>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(min(17rem,100%),1fr))] gap-1.5">
        {can.map((id) => (
          <button key={id} type="button" {...empireHover(t, id)} {...look(id)} disabled={t.submitting} onClick={() => onPlay(id)} aria-label={`Play ${HIDDEN_TREASURE} on ${t.empireName(id)}: ${ARTEFACT_BY_ID[artefactOf(id)]?.name ?? artefactOf(id)}`}>
            {face(id)}
          </button>
        ))}
        {spent.map(({ id, why }) => (
          <WhyNotButton key={id} name={`${t.empireName(id)}: ${ARTEFACT_BY_ID[artefactOf(id)].name}`} cant="has no counter left" reasons={[why]} {...look(id)}>
            {face(id)}
          </WhyNotButton>
        ))}
      </div>
    </div>
  )
}

/** The card a Vizier takes, on its buttons: its empire, event and artefact, as the hand's cards are named. */
function TakenCard({ t, id }: { t: Table; id: number }) {
  const c = cardById(id)
  return (
    <>
      <strong className="text-amber-100">{c.empire.name}</strong> <span className="text-[10px] text-neutral-400">· {c.event.name} · </span>
      <ArtefactBadge id={c.artefact} ctx={t.ctx} className="text-[10px]" />
    </>
  )
}

/**
 * How much to take from the empire picked (Currency Crisis; Lior, 23 Dec
 * 2026): every sum allowed as a button, the most first and picked to begin
 * with, and what each side is left with. The empire keeps exactly the sum
 * taken from it, whatever it had.
 */
function SumPicker({ max, sum, saved, from, to, disabled, label, onPick, onPlay }: { max: number; sum: number; saved: number; from: string; to: { name: string; money: number } | null; disabled: boolean; label: string; onPick: (n: number) => void; onPlay: (n: number) => void }) {
  return (
    <div className="mt-2 flex flex-col gap-1.5" role="group" aria-label="How much to take">
      <div className="text-[11px] text-neutral-400">Take how much? They keep the same sum.</div>
      <div className="flex flex-wrap gap-1.5">
        {Array.from({ length: max + 1 }, (_, i) => max - i).map((n) => (
          <button key={n} type="button" className={`${chip(n === sum)} min-w-9 tabular-nums`} aria-pressed={n === sum} disabled={disabled} onClick={() => onPick(n)} aria-label={`Take $${n}, they keep $${n}`}>
            ${n}
          </button>
        ))}
      </div>
      <p className="text-xs text-neutral-300" aria-live="polite">
        The {from} keep <strong>${sum}</strong> of their ${saved}
        {to && (
          <>
            ; the {to.name} go from ${to.money} to <strong>${to.money + sum}</strong>
          </>
        )}
        .
      </p>
      <button type="button" className={`${chip(false)} self-start`} disabled={disabled} onClick={() => onPlay(sum)}>
        {label}
      </button>
    </div>
  )
}

/**
 * An event's area buttons, the standard ones (./AreaButton.tsx). More than a dozen: grouped by continent, A to Z
 * inside each (../areaGroups.ts), with a box that filters them by name (Enter
 * picks the only one left). The map and the ~ search answer the same question
 * (Table.eventPick).
 */
function AreaButtons({ t, label, ids, name, on, disabled, onClick, aria }: { t: Table; label: string; ids: AreaId[]; name: (id: AreaId) => string; on: (id: AreaId) => boolean; disabled: (id: AreaId) => boolean; onClick: (id: AreaId) => void; aria: (id: AreaId) => string }) {
  const [filter, setFilter] = useState('')
  const groups = useMemo(() => groupAreasByContinent(t.g.map, ids, t.areaName), [t.g.map, ids, t.areaName])
  const q = foldName(filter)
  const shown = (id: AreaId) => !q || foldName(name(id)).includes(q) || foldName(t.areaName(id)).includes(q)
  const left = ids.filter(shown)
  const button = (id: AreaId) => (
    <AreaButton key={id} t={t} area={id} name={name(id)} on={on(id)} disabled={disabled(id)} onClick={() => onClick(id)} label={aria(id)} />
  )
  return (
    <div>
      <div className="mb-1 flex flex-wrap items-center gap-2 text-[11px] text-neutral-400">
        <span>{label}</span>
        <HighlightAreas t={t} areas={left} of={label} />
        <span className="text-neutral-500">· or click it on the map{groups ? ' · ~ to search' : ''}</span>
        {groups && (
          <input
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') setFilter('')
              if (e.key === 'Enter' && left.length === 1 && !disabled(left[0])) {
                e.preventDefault()
                onClick(left[0])
                setFilter('')
              }
            }}
            placeholder="Filter areas…"
            aria-label="Filter areas"
            className="ml-auto w-36 rounded border border-neutral-700 bg-neutral-900 px-1.5 py-0.5 text-xs text-neutral-100 outline-none placeholder:text-neutral-500 focus:border-amber-400"
          />
        )}
      </div>
      {groups ? (
        <div className="flex flex-col gap-1.5">
          {groups.map((grp) => {
            const mine = grp.areas.filter(shown)
            if (!mine.length) return null
            return (
              <div key={grp.name}>
                <div className="mb-0.5 text-[10px] tracking-wide text-neutral-500 uppercase">{grp.name}</div>
                <div className="flex flex-wrap gap-1.5">{mine.map(button)}</div>
              </div>
            )
          })}
          {!left.length && <span className="text-xs text-neutral-500">No area by that name</span>}
        </div>
      ) : (
        <div className="flex flex-wrap gap-1.5">{ids.map(button)}</div>
      )}
    </div>
  )
}
