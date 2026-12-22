// The card tooltip: a whole card under the cursor, wherever a card shows —
// the hand tray, the Orders panel's card buttons and event picker, cards
// face up on the trade table. Like the empire tooltip (./EmpireTip.tsx) an
// element spreads `cardHover(t, id)` on itself and MapTable shows this card
// at the pointer (../tooltip.tsx: near the cursor, hidden while Shift is
// held). Only cards the viewer can see get one: a hidden card is a null in
// the redacted hand, and has nothing to hover.
//
// The card: its empire face (ages, with the special starting ages and their
// conditions (../startConditionsText.ts), value, the age and level it would
// start at now or why it can't, money, trade number, leaders (named ones with their types), start areas,
// whether it is Barbarian and what it can't build (../Limits.tsx), its
// ambitions (glory categories, ../Ambitions.tsx), the special with what the engine runs), its artefact and its event (when it
// may be played, its text, and whether this version runs it).

import type { MouseEvent } from 'react'
import { cardById, hasCard } from '../../data/cards/index.ts'
import { startAge } from '../../engine/start.ts'
import { AgeBadge } from '../HandCard.tsx'
import { agesText } from '../agesText.ts'
import { conditionalStarts, onlyIfText } from '../startConditionsText.ts'
import { SpecialText, specialsRules } from '../SpecialText.tsx'
import { Ambitions, immediateAmbitions } from '../Ambitions.tsx'
import { LimitsLine, cardLimits } from '../Limits.tsx'
import { ArtefactDetails } from '../ArtefactBadge.tsx'
import { NamedLeader } from '../LeaderTags.tsx'
import { TIMING_LETTER, type Table } from './context.ts'
import { eventSummary } from '../eventSummaries.ts'

export interface CardPeek {
  card: number
  x: number
  y: number
  /** The hovered element: the popup closes if it goes away (../tooltip.tsx). */
  anchor?: Element
}

/** Spread on anything that shows a card: hovered, the card's tooltip shows. */
export function cardHover(t: Table, card: number | null | undefined) {
  if (!card || !hasCard(card)) return {}
  return {
    onMouseMove: (e: MouseEvent) => t.setCardPeek({ card, x: e.clientX, y: e.clientY, anchor: e.currentTarget }),
    onMouseLeave: () => t.setCardPeek(null),
    onMouseDown: (e: MouseEvent) => {
      if (e.button === 0) t.setCardPeek(null)
    },
  }
}

export function CardTipCard({ t, id }: { t: Table; id: number }) {
  const c = cardById(id)
  const e = c.empire
  let start: ReturnType<typeof startAge> | null = null
  try {
    start = startAge(t.ctx, c)
  } catch {
    start = null
  }
  const starts = e.starts.map((a) => t.areaName(a)).join(', ')
  const nameOf = (a: string) => {
    const grid = t.g.map.areas.find((x) => x.id === a)?.grid
    return grid ? `${t.areaName(a)} (${grid})` : t.areaName(a)
  }
  const special = conditionalStarts(e, nameOf)
  const onlyIf = onlyIfText(e, nameOf)
  return (
    <div className="flex w-80 flex-col gap-1.5 rounded-lg border border-neutral-700 bg-neutral-950/95 p-2 text-xs text-neutral-200 shadow-xl" role="tooltip" aria-label={`${e.name} card`}>
      <div className="flex items-center gap-1.5">
        <AgeBadge ages={e.ages} empire={e} />
        <strong className="text-sm">{e.name}</strong>
        <span className="text-neutral-500">#{c.id}</span>
        <span className="ml-auto rounded bg-neutral-800 px-1.5 font-bold text-amber-200" title="Card value">
          {c.value}
        </span>
      </div>
      <div className="text-neutral-300">
        Empire · age{e.ages.length === 1 ? '' : 's'} {agesText(e.ages)}
        {onlyIf ? `, ${onlyIf}` : ''}
      </div>
      {special.length > 0 && (
        <div className="text-amber-200">
          {special.map((x, i) => (
            <div key={i}>
              Also age{x.ages.length === 1 ? '' : 's'} {agesText(x.ages)} {x.when}
            </div>
          ))}
          {(e.startConditions || e.startAreaAges) && !t.g.lateSpecials ? <div className="text-neutral-500">Printed only: this game's rules version doesn't apply these.</div> : null}
        </div>
      )}
      {start && ('age' in start ? <div className="text-emerald-300">Could start now: age {start.age}, level {start.level}</div> : <div className="text-neutral-400">{start.problem}</div>)}
      <div className="text-neutral-400">
        ${e.money}
        {e.moneyPerAge ? ` +${e.moneyPerAge}/age` : ''} · trade {e.trade} · {e.leaders} leader{e.leaders === 1 ? '' : 's'}
        {e.setup ? ` · set-up ${e.setup > 0 ? '+' : ''}${e.setup}` : ''}
      </div>
      {starts && <div className="text-neutral-400">Starts in {starts}</div>}
      <LimitsLine limits={cardLimits(t.g, c)} />
      {e.namedLeaders?.length ? (
        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-neutral-400">
          Named leaders:
          {e.namedLeaders.map((l) => (
            <NamedLeader key={`${l.name}-${l.age}`} name={l.name} types={l.types} age={l.age} />
          ))}
        </div>
      ) : null}
      <div className="border-t border-neutral-800 pt-1">
        <div className="mb-0.5 text-amber-200">Ambitions · glory at Harvest</div>
        <Ambitions cats={e.glory} immediate={immediateAmbitions(c)} map={t.g.map} rows />
      </div>
      {e.specialText && (
        <div className="border-t border-neutral-800 pt-1">
          <span className="text-amber-200">Special: </span>
          <SpecialText card={c} on={Boolean(t.g.specials)} rules={specialsRules(t.g)} compact />
        </div>
      )}
      <ArtefactDetails id={c.artefact} className="border-t border-neutral-800 pt-1" />
      <div className="border-t border-neutral-800 pt-1">
        <div className="text-sky-300">
          Event: {c.event.name} <span className="text-neutral-500">({c.event.timing.map((x) => TIMING_LETTER[x] ?? x).join(' ')})</span>
        </div>
        {eventSummary(c) && <div className="font-medium text-neutral-100">{eventSummary(c)}</div>}
        <div className="whitespace-pre-line text-neutral-300">{c.event.text}</div>
        <div className="text-[11px] text-neutral-500">{c.event.hook ? 'The rules apply this event.' : 'Logged only in this version: apply it yourselves.'}</div>
      </div>
    </div>
  )
}
