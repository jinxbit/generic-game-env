// A card's artefact, the same way wherever a card shows.
//
// Every card is an empire, an artefact and an event (../types.ts `Card`), and
// players weigh a card by all three — so every place that shows a card (the
// hand, the hand tray and the phone's Hand tab, the card tooltip, the Orders
// panel's card choices, event chips and reaction prompts, the trade table,
// the combat board and log, empire cards) shows its artefact with this:
// a diamond in the artefact's colour (the colour of its marker on the map,
// ./MapPieces.tsx), its name and the ages it may be played in. Hovering gives the details as a native
// title; where there's room for them (an opened hand card, the tray's focused
// card, the card tooltip) `ArtefactDetails` prints them. There is no effect
// text: the Players' guide's effects run in the engine (RULES.md "Option 16"),
// and the data keeps only what the card prints.

import { ARTEFACT_BY_ID } from '../data/artefacts.ts'
import { cardById, hasCard } from '../data/cards/index.ts'
import type { ArtefactDef, GloryKind } from '../types.ts'
import { agesText } from './agesText.ts'

/** The marker colours, as on the map (./MapPieces.tsx). */
export const ARTEFACT_COLOUR: Record<string, string> = { green: '#34d399', blue: '#60a5fa', red: '#f87171', black: '#111827' }

const GLORY_NAME: Partial<Record<GloryKind, string>> = { ships: 'ships', artefacts: 'artefacts', progress: 'progress', money: 'money', cities: 'cities' }

/** The details of an artefact, as lines: colour and kind, ages, where it goes, what it needs, its glory bonus. */
export function artefactLines(a: ArtefactDef): string[] {
  const out = [`${a.colour[0].toUpperCase()}${a.colour.slice(1)} artefact${a.kind ? ` · ${a.kind}` : ''}`]
  out.push(a.ages ? `Ages ${agesText(a.ages)}` : 'Any age')
  out.push(a.placement === 'map' ? 'Placed in one of the empire’s areas' : 'Placed on the empire card')
  if (a.condition) out.push(a.condition)
  if (a.requires?.length) out.push(`Needs ${a.requires.map((r) => ARTEFACT_BY_ID[r]?.name ?? r).join(' and ')} first`)
  if (a.gloryBonus) out.push(`+1 ${GLORY_NAME[a.gloryBonus] ?? a.gloryBonus} glory icon for its empire (option 16)`)
  out.push(`${a.markers} marker${a.markers === 1 ? '' : 's'}`)
  return out
}

/** The ages an artefact may be played in, short: "any age", "age 7", "ages 2–7". */
export function artefactAgesText(a: ArtefactDef | undefined): string | null {
  if (!a) return null
  if (!a.ages || agesText(a.ages) === 'any') return 'any age'
  return `age${a.ages.length === 1 ? '' : 's'} ${agesText(a.ages)}`
}

/** The hover text of an artefact: its name and details, one per line. */
export function artefactTitle(id: string): string {
  const a = ARTEFACT_BY_ID[id]
  return a ? [`Artefact: ${a.name}`, ...artefactLines(a)].join('\n') : `Artefact: ${id}`
}

/** The artefact's diamond, in its marker colour. */
export function ArtefactIcon({ id, className = '' }: { id: string; className?: string }) {
  const colour = ARTEFACT_COLOUR[ARTEFACT_BY_ID[id]?.colour ?? 'green'] ?? ARTEFACT_COLOUR.green
  return (
    <svg viewBox="0 0 10 10" className={`inline-block h-[0.8em] w-[0.8em] shrink-0 align-[-0.05em] ${className}`} aria-hidden="true">
      <path d="M5 0.6 L9.4 5 L5 9.4 L0.6 5 Z" fill={colour} stroke="#0b0f17" strokeWidth={0.9} />
    </svg>
  )
}

/**
 * A card's artefact: its diamond, name and ages, details on hover. Give `card` (a
 * card id; a hidden or unknown card shows nothing) or `id` (an artefact id).
 * `iconOnly` keeps just the diamond, for a card face too small for a name.
 */
export function ArtefactBadge({ card, id, iconOnly, className = '' }: { card?: number | null; id?: string; iconOnly?: boolean; className?: string }) {
  const artefact = id ?? (card && hasCard(card) ? cardById(card).artefact : null)
  if (!artefact) return null
  const name = ARTEFACT_BY_ID[artefact]?.name ?? artefact
  const ages = artefactAgesText(ARTEFACT_BY_ID[artefact])
  return (
    <span className={`inline-flex min-w-0 items-center gap-1 text-emerald-300 ${className}`} title={artefactTitle(artefact)} data-artefact={artefact}>
      <ArtefactIcon id={artefact} />
      {iconOnly ? (
        <span className="sr-only">
          artefact {name}
          {ages ? `, ${ages}` : ''}
        </span>
      ) : (
        <>
          <span className="truncate">{name}</span>
          {ages && <span className="shrink-0 font-normal whitespace-nowrap text-neutral-400">{ages}</span>}
        </>
      )}
    </span>
  )
}

/** The artefact with its details written out, for a card opened in full. */
export function ArtefactDetails({ id, className = '' }: { id: string; className?: string }) {
  const a = ARTEFACT_BY_ID[id]
  return (
    <div className={className}>
      <div className="flex items-center gap-1 font-semibold text-emerald-300">
        <ArtefactIcon id={id} />
        Artefact: {a?.name ?? id}
      </div>
      {a && <div className="text-neutral-300">{artefactLines(a).join(' · ')}</div>}
    </div>
  )
}
