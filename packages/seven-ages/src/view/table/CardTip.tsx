// The card tooltip: a whole card under the cursor, wherever a card shows —
// the hand tray, the Orders panel's card buttons and event picker, cards
// face up on the trade table. Like the empire tooltip (./EmpireTip.tsx) an
// element spreads `cardHover(t, id)` on itself and MapTable shows this card
// at the pointer (../tooltip.tsx: near the cursor, hidden while Shift is
// held). Only cards the viewer can see get one: a hidden card is a null in
// the redacted hand, and has nothing to hover.
//
// The card: its empire face (ages, value, its start conditions with the age and
// level it would start at now or why it can't (../StartConditions.tsx), trade
// number, leaders (named ones with their types),
// whether it is Barbarian and what it can't build (../Limits.tsx), its
// ambitions (glory categories, ../Ambitions.tsx), the special with what the engine runs), its artefact and its event (when it
// may be played, its text, and whether this version runs it). A card in your
// hand that can react ends with when you are asked about it (./ReactionAsk.tsx),
// kept in sight at the foot of a pop-up taller than the screen.

import { useState, type MouseEvent } from 'react'
import { cardById, hasCard } from '../../data/cards/index.ts'
import { AgeBadge } from '../HandCard.tsx'
import { StartConditions } from '../StartConditions.tsx'
import { SpecialText, specialsRules } from '../SpecialText.tsx'
import { Ambitions, immediateAmbitions } from '../Ambitions.tsx'
import { LimitsLine, cardLimits } from '../Limits.tsx'
import { ArtefactDetails } from '../ArtefactBadge.tsx'
import { NamedLeader } from '../LeaderTags.tsx'
import { TIMING_LETTER, type Table } from './context.ts'
import { touchPlacementNow } from '../tooltip.tsx'
import { ReactionAsk } from './ReactionAsk.tsx'
import { eventSummary } from '../eventSummaries.ts'
import { eventRulesNote } from '../eventTargets.ts'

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
  // Opened by a long press: it can be tapped.
  const [held] = useState(() => touchPlacementNow() !== null)
  const e = c.empire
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
      <StartConditions g={t.g} card={c} now={t.ctx} />
      <div className="text-neutral-400">
        Trade {e.trade} · {e.leaders} leader{e.leaders === 1 ? '' : 's'}
      </div>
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
      <ArtefactDetails id={c.artefact} ctx={t.ctx} className="border-t border-neutral-800 pt-1" />
      <div className="border-t border-neutral-800 pt-1">
        <div className="text-sky-300">
          Event: {c.event.name} <span className="text-neutral-500">({c.event.timing.map((x) => TIMING_LETTER[x] ?? x).join(' ')})</span>
        </div>
        {eventSummary(c) && <div className="font-medium text-neutral-100">{eventSummary(c)}</div>}
        <div className="whitespace-pre-line text-neutral-300">{c.event.text}</div>
        <div className="text-[11px] text-neutral-500">{eventRulesNote(t.g, c.id)}</div>
      </div>
      <ReactionAsk t={t} card={c.id} readOnly={!held} className="sticky bottom-0 -mx-2 -mb-2 rounded-b-lg border-t border-neutral-800 bg-neutral-950 p-2" />
    </div>
  )
}
