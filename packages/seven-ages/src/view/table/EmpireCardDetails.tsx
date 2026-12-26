// The rest of an empire's card, at the foot of its Empires dock card
// (./EmpiresPanel.tsx) and of its empire tooltip (./EmpireTip.tsx): what the
// printed card says that those don't already show live (Lior, 20 Dec 2026,
// "Empire panel and pop up should display additional card details in the
// end"). The card's number and value, the ages it is printed for (and the
// conditional ones, ../startConditionsText.ts), its starting money, trade
// number, leaders and set-up, its start areas, its named leaders, and its
// event (when it may be played, its text, and whether this version runs it).
// Both ask for the card's artefact in full (the dock card no longer shows it
// above: Lior, 21 Dec 2026); the tooltip, which shows it nowhere else, also
// asks for the special — the dock card shows that above.
//
// The card tooltip (./CardTip.tsx) shows the same printed lines for a card in
// hand.
//
// On the dock card it is `collapsible`: folded by default under its first line
// ("Card · name #id · value"), a click opens it (Lior, 20 Dec 2026, "show the
// card detail collapsible by default"). The tooltip shows it open.

import { cardById, hasCard } from '../../data/cards/index.ts'
import { ArtefactDetails } from '../ArtefactBadge.tsx'
import { agesText } from '../agesText.ts'
import { eventSummary } from '../eventSummaries.ts'
import { eventRulesNote } from '../eventTargets.ts'
import { NamedLeader } from '../LeaderTags.tsx'
import { SpecialText, specialsRules } from '../SpecialText.tsx'
import { conditionalStarts, onlyIfText, hasSetup, setupText, startAreasText, startMoneyText } from '../startConditionsText.ts'
import { TIMING_LETTER, type Table } from './context.ts'

export function EmpireCardDetails({ t, cardId, special = false, artefact = false, collapsible = false, unfolded = false, className = '' }: { t: Table; cardId: number | null | undefined; special?: boolean; artefact?: boolean; collapsible?: boolean; /** A collapsible one starts open. */ unfolded?: boolean; className?: string }) {
  if (!cardId || !hasCard(cardId)) return null
  const c = cardById(cardId)
  const e = c.empire
  const nameOf = (a: string) => {
    const grid = t.g.map.areas.find((x) => x.id === a)?.grid
    return grid ? `${t.areaName(a)} (${grid})` : t.areaName(a)
  }
  const also = conditionalStarts(e, nameOf)
  const onlyIf = onlyIfText(e, nameOf)
  const starts = startAreasText(e, t.areaName)
  const head = (
    <>
      Card · {e.name} #{c.id} · value {c.value}
    </>
  )
  const body = (
    <>
      <div className="text-neutral-400">
        Age{e.ages.length === 1 ? '' : 's'} {agesText(e.ages)}
        {onlyIf ? `, ${onlyIf}` : ''}
        {also.map((x, i) => (
          <span key={i} className="text-amber-200/80">
            {' · '}also age{x.ages.length === 1 ? '' : 's'} {agesText(x.ages)} {x.when}
          </span>
        ))}
      </div>
      <div className="text-neutral-400">
        Starts with {startMoneyText(e)} · trade {e.trade} · {e.leaders} leader{e.leaders === 1 ? '' : 's'}
        {hasSetup(e) ? ` · set-up ${setupText(e)}` : ''}
      </div>
      {starts && <div className="text-neutral-400">Start areas: {starts}</div>}
      {e.namedLeaders?.length ? (
        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-neutral-400">
          Named leaders:
          {e.namedLeaders.map((l) => (
            <NamedLeader key={`${l.name}-${l.age}`} name={l.name} types={l.types} age={l.age} />
          ))}
        </div>
      ) : null}
      {special && e.specialText && (
        <div className="leading-snug">
          <span className="text-amber-200">Special: </span>
          <SpecialText card={c} on={Boolean(t.g.specials)} rules={specialsRules(t.g)} compact />
        </div>
      )}
      {artefact && <ArtefactDetails id={c.artefact} />}
      <div className="text-sky-300">
        Event: {c.event.name} <span className="text-neutral-500">({c.event.timing.map((x) => TIMING_LETTER[x] ?? x).join(' ')})</span>
      </div>
      {eventSummary(c) && <div className="font-medium text-neutral-100">{eventSummary(c)}</div>}
      <div className="whitespace-pre-line text-neutral-300">{c.event.text}</div>
      <div className="text-neutral-500">{eventRulesNote(t.g, c.id)}</div>
    </>
  )
  if (collapsible)
    return (
      <details open={unfolded} className={`group ${className}`} data-empire-card-details={c.id}>
        <summary className="cursor-pointer list-none font-semibold text-amber-200 select-none hover:text-amber-100">
          <span className="mr-1 inline-block text-neutral-500 transition-transform group-open:rotate-90">▸</span>
          {head}
        </summary>
        <div className="mt-0.5 flex flex-col gap-0.5">{body}</div>
      </details>
    )
  return (
    <div className={`flex flex-col gap-0.5 ${className}`} data-empire-card-details={c.id}>
      <div className="font-semibold text-amber-200">{head}</div>
      {body}
    </div>
  )
}
