// Playing an event card from the Orders panel (08.002-08.006): the hand's
// cards whose event may be played now, then — for the one picked — what it
// can be played on, as buttons. The targets come from the rules
// (../eventTargets.ts: every candidate dry-run as a PLAY_EVENT), so an event
// that needs an empire offers exactly the empires it may name, one that needs
// an area of an empire exactly those areas, and one that needs nothing is
// simply played. An event with a second choice (Land Reforms: which artefact
// or the disorder; Freikorps: the unit type; Chaos with two artefacts in the
// area) shows those choices, again only the legal ones, once the target is
// picked. Used by Destiny, Production and Start empire (Orders.tsx) and the
// Civilise planner.
//
// Only events the rules would take now on some target are listed (a card
// with nothing to aim at isn't offered). Given a `plan` (the Civilise or build plan), a play joins the plan instead
// of being sent: the hand and the targets are those the plan leaves, checked
// in the event's place in the plan. An event whose effect is random (a card
// pick) can't be previewed, so it sends the plan so far with it.
//
// In a reaction window ("Play a card?") a right-click on a card stops you
// being asked about it (`mute`, ./muteReaction.ts).

import { useMemo, useState } from 'react'
import { cardById } from '../../data/cards/index.ts'
import { ceEventEffect } from '../../engine/events.ts'
import type { ActionBody, Table } from './context.ts'
import { reactionPossible } from '../../engine/reactions.ts'
import { eventChoices, eventImplemented, eventPickCount, eventPlayProblem, eventRandom, eventTargets, playableEventCards, type EventPlay, type EventProbe } from '../eventTargets.ts'
import type { GameState } from '../../rules.ts'
import { areaHover } from './areaHover.ts'
import { empireHover } from './EmpireTip.tsx'
import { cardHover } from './CardTip.tsx'
import { ArtefactBadge } from '../ArtefactBadge.tsx'
import { rightClick } from './muteReaction.ts'

const chip = (on: boolean) => `rounded border px-2 py-1 text-xs ${on ? 'border-amber-400 bg-amber-900/60 text-amber-100' : 'border-neutral-700 text-neutral-200 hover:bg-neutral-800'} disabled:cursor-not-allowed disabled:opacity-35`

const TIMING_LABEL = { destiny: 'Destiny ', civilise: '', production: 'Production ', start: 'Start empire ', trade: 'Trade ', manoeuvre: 'Manoeuvre ', harvest: 'Harvest ', discard: 'Discard empire ', any: '' } as const

/** A plan the event joins: the game as it leaves it, its check for a part, and how to add one or send the plan with one. */
export interface EventPlan {
  state: GameState
  probe: EventProbe
  add: (play: EventPlay) => void
  sendWith: (play: EventPlay) => void
}

/** A window's right-click mute (./muteReaction.ts): whether a card is muted, and toggle it (`others`: the other unmuted cards listed). */
export interface EventMute {
  muted: (id: number) => boolean
  toggle: (id: number, others: number) => void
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
  const chosen = card !== null && cards.includes(card) ? card : null
  const targets = useMemo(() => (chosen !== null && me ? eventTargets(state, me, chosen, probe) : null), [state, me, chosen, probe])
  const choices = useMemo(() => (chosen !== null && me && aim !== null ? eventChoices(state, me, chosen, aim, undefined, probe) : []), [state, me, chosen, aim, probe])
  // Hotseat (rules version 11): another player could cancel it, so it can't be planned past either.
  const answerable = chosen !== null && me ? reactionPossible(state.game, me, chosen) : false
  const random = (chosen !== null && eventRandom(state, chosen)) || answerable
  const opens = chosen !== null && Boolean(ceEventEffect(state.game, chosen)?.sends)
  const pickCount = chosen !== null ? eventPickCount(state, chosen) : 1
  const tickedNow = ticked.filter((id) => choices.some((c) => c.id === id))
  const tickedProblem = chosen !== null && me && aim !== null && tickedNow.length ? eventPlayProblem(state, me, { type: 'PLAY_EVENT', cardId: chosen, target: aim, choice: tickedNow.join('|') }, probe) : null
  if (!me) return null
  if (!cards.length) return <span className="text-xs text-neutral-500">No {TIMING_LABEL[timing]}event in your hand can be played now.</span>
  const send = (target?: string, choice?: string) => {
    if (chosen === null) return
    const action: EventPlay = { type: 'PLAY_EVENT', cardId: chosen, ...(target ? { target } : {}), ...(choice ? { choice } : {}) }
    if (!plan) t.act(action as ActionBody)
    else if (random) plan.sendWith(action)
    else plan.add(action)
    setCard(null)
    setAim(null)
    setTicked([])
  }
  const play = (target?: string) => {
    setTicked([])
    if (chosen !== null && me && target && eventChoices(state, me, chosen, target, undefined, probe).length) setAim(target)
    else send(target)
  }
  const tick = (id: string) => setTicked(tickedNow.includes(id) ? tickedNow.filter((x) => x !== id) : tickedNow.length < pickCount ? [...tickedNow, id] : tickedNow)
  const ev = chosen !== null ? cardById(chosen).event : null
  const on = (label: string, ids: string[], name: (id: string) => string, hover: (id: string) => object) =>
    ids.length > 0 && (
      <div>
        <div className="mb-1 text-[11px] text-neutral-400">{label}</div>
        <div className="flex flex-wrap gap-1.5">
          {ids.map((id) => (
            <button key={id} type="button" {...hover(id)} className={chip(aim === id)} aria-pressed={aim === id} disabled={t.submitting} onClick={() => play(id)} aria-label={`Play ${ev!.name} on ${name(id)}`}>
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
          const off = mute?.muted(id) ?? false
          return (
            <button key={id} type="button" className={`${chip(chosen === id)} ${off ? 'line-through opacity-60' : ''}`} aria-pressed={chosen === id} onClick={() => {
              setCard(chosen === id ? null : id)
              setAim(null)
              setTicked([])
            }} {...cardHover(t, id)} {...(mute ? rightClick(() => mute.toggle(id, cards.filter((x) => x !== id && !mute.muted(x)).length), off ? 'You won’t be asked about this card again. Right-click to be asked again.' : 'Right-click: don’t ask me about this card again') : {})} aria-label={`${c.event.name} (the ${c.empire.name} card)${off ? ', muted' : ''}`}>
              {c.event.name} <span className="text-[10px] text-neutral-400">· {c.empire.name} · </span><ArtefactBadge id={c.artefact} className="text-[10px]" />
            </button>
          )
        })}
      </div>
      {ev && targets && (
        <div className="flex flex-col gap-1.5 rounded border border-neutral-800 p-1.5">
          <p className="text-xs text-neutral-300">
            <strong>{ev.name}</strong>: {ev.text}
            {chosen !== null && !eventImplemented(t.state, chosen) && <span className="ml-1 text-neutral-500">(no effect in this version yet)</span>}
            {plan && <span className="ml-1 text-neutral-500">{random ? (answerable ? '(another player could cancel it: playing it sends your plan so far with it)' : opens ? '(it opens a step of its own: playing it sends your plan so far with it)' : '(a card decides it: playing it sends your plan so far with it)') : '(joins your plan)'}</span>}
          </p>
          {targets.free && (
            <button type="button" className={`${chip(false)} self-start`} disabled={t.submitting} onClick={() => play()}>
              {plan && !random ? `Add ${ev.name} to the plan` : `Play ${ev.name}`}
            </button>
          )}
          {targets.why && <span className="text-xs text-rose-300">{targets.why}</span>}
          {on('On an empire', targets.empires, t.empireName, (id) => empireHover(t, id))}
          {on('On an area', targets.areas, t.areaName, (id) => areaHover(t, id))}
          {on('On a player', targets.players, (id) => t.state.players.find((p) => p.id === id)?.displayName ?? id, () => ({}))}
          {aim !== null && choices.length > 0 && pickCount === 1 && (
            <div>
              <div className="mb-1 text-[11px] text-neutral-400">Then</div>
              <div className="flex flex-wrap gap-1.5">
                {choices.map((c) => (
                  <button key={c.id} type="button" className={chip(false)} disabled={t.submitting} onClick={() => send(aim, c.id)} aria-label={`Play ${ev.name}: ${c.label}`}>
                    {c.label}
                  </button>
                ))}
              </div>
            </div>
          )}
          {aim !== null && choices.length > 0 && pickCount > 1 && (
            <div>
              <div className="mb-1 text-[11px] text-neutral-400">Then choose up to {pickCount}</div>
              <div className="flex flex-wrap gap-1.5">
                {choices.map((c) => (
                  <button key={c.id} type="button" className={chip(tickedNow.includes(c.id))} aria-pressed={tickedNow.includes(c.id)} disabled={t.submitting || (!tickedNow.includes(c.id) && tickedNow.length >= pickCount)} onClick={() => tick(c.id)} aria-label={`${ev.name}: ${c.label}`}>
                    {c.label}
                  </button>
                ))}
              </div>
              <div className="mt-1.5 flex flex-wrap items-center gap-2">
                <button type="button" className={chip(false)} disabled={t.submitting || !tickedNow.length || Boolean(tickedProblem)} onClick={() => send(aim, tickedNow.join('|'))}>
                  {plan && !random ? `Add ${ev.name} to the plan` : `Play ${ev.name}`}{tickedNow.length ? ` (${tickedNow.length})` : ''}
                </button>
                {tickedProblem && <span className="text-xs text-rose-300">{tickedProblem}</span>}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
