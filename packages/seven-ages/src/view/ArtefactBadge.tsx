// A card's artefact, the same way wherever a card shows.
//
// Every card is an empire, an artefact and an event (../types.ts `Card`), and
// players weigh a card by all three — so every place that shows a card (the
// hand, the hand tray and the phone's Hand tab, the card tooltip, the Orders
// panel's card choices, event chips and reaction prompts, the trade table,
// the combat board and log, empire cards) shows its artefact with this:
// a diamond in the artefact's colour (the colour of its marker on the map,
// ./MapPieces.tsx), its name and the ages it may be played in. Hovering (a
// long press on a phone) gives what it does and the details as a title; card
// faces with a line to spare (the hand, the hand tray and phone Hand tab,
// card choices, start and Kismet picks, the Civilise pick, empire cards) print
// what it does under the badge with `ArtefactEffect` (Lior, 13 Dec 2026: "To
// artefacts on cards or in the map, add the text of what they do"); where
// there's room for everything (an opened hand card, the tray's focused card,
// the card tooltip) `ArtefactDetails` prints it all. The map's area card
// (./table/HoverCard.tsx) lists each artefact in the area with what it does.
// The effect text is `ArtefactDef.effect` (../data/artefacts.ts): what the
// engine runs with option 16, in a sentence or two.

import { ARTEFACT_BY_ID } from '../data/artefacts.ts'
import { cardById, hasCard } from '../data/cards/index.ts'
import type { ArtefactDef, GloryKind } from '../types.ts'
import { agesText } from './agesText.ts'

/** The marker colours, as on the map (./MapPieces.tsx). */
export const ARTEFACT_COLOUR: Record<string, string> = { green: '#34d399', blue: '#60a5fa', red: '#f87171', black: '#111827' }

const GLORY_NAME: Partial<Record<GloryKind, string>> = { ships: 'ships', artefacts: 'artefacts', progress: 'progress', money: 'money', cities: 'cities' }

/** What an artefact does, in a sentence or two: its `effect`, else its glory bonus; null when it does nothing more. */
export function artefactEffect(a: ArtefactDef | undefined): string | null {
  if (!a) return null
  if (a.effect) return a.effect
  if (a.gloryBonus) return `Counts as one more ${GLORY_NAME[a.gloryBonus] ?? a.gloryBonus} glory icon for its empire at Harvest.`
  return null
}

/** The details of an artefact, as lines: colour and kind, ages, where it goes, what it needs, its glory bonus. */
export function artefactLines(a: ArtefactDef): string[] {
  const out = [`${a.colour[0].toUpperCase()}${a.colour.slice(1)} artefact${a.kind ? ` · ${a.kind}` : ''}`]
  out.push(a.ages ? `Ages ${agesText(a.ages)}` : 'Any age')
  out.push(a.placement === 'map' ? 'Placed in one of the empire’s areas' : 'Placed on the empire card')
  if (a.condition) out.push(a.condition)
  if (a.requires?.length) out.push(`Needs ${a.requires.map((r) => ARTEFACT_BY_ID[r]?.name ?? r).join(' and ')} first`)
  if (a.gloryBonus) out.push(`+1 ${GLORY_NAME[a.gloryBonus] ?? a.gloryBonus} glory icon for its empire (option 16)`)
  if (a.colour === 'red') out.push('−1 glory for its empire when played')
  out.push(`${a.markers} marker${a.markers === 1 ? '' : 's'}`)
  return out
}

/** The ages an artefact may be played in, short: "any age", "age 7", "ages 2–7". */
export function artefactAgesText(a: ArtefactDef | undefined): string | null {
  if (!a) return null
  if (!a.ages || agesText(a.ages) === 'any') return 'any age'
  return `age${a.ages.length === 1 ? '' : 's'} ${agesText(a.ages)}`
}

/** The hover text of an artefact: its name, what it does, then its details, one per line. */
export function artefactTitle(id: string): string {
  const a = ARTEFACT_BY_ID[id]
  const effect = artefactEffect(a)
  return a ? [`Artefact: ${a.name}`, ...(effect ? [effect] : []), ...artefactLines(a)].join('\n') : `Artefact: ${id}`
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
 * `iconOnly` keeps just the diamond, for a card face too small for a name;
 * `ages={false}` leaves out the ages, for an artefact already in play.
 */
export function ArtefactBadge({ card, id, iconOnly, ages: showAges = true, className = '' }: { card?: number | null; id?: string; iconOnly?: boolean; ages?: boolean; className?: string }) {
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
          {showAges && ages && <span className="shrink-0 font-normal whitespace-nowrap text-neutral-400">{ages}</span>}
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
      {artefactEffect(a) && <div className="text-neutral-100">{artefactEffect(a)}</div>}
      {a && <div className="text-neutral-400">{artefactLines(a).join(' · ')}</div>}
    </div>
  )
}

/**
 * What a card's artefact does, as a small line of text under its badge. Give
 * `card` (a card id; a hidden or unknown card shows nothing) or `id`. `lines`
 * clamps it to that many lines (the whole text stays on hover); 0 shows it all.
 */
export function ArtefactEffect({ card, id, lines = 2, className = '' }: { card?: number | null; id?: string | null; lines?: 0 | 1 | 2 | 3; className?: string }) {
  const artefact = id ?? (card && hasCard(card) ? cardById(card).artefact : null)
  const text = artefact ? artefactEffect(ARTEFACT_BY_ID[artefact]) : null
  if (!text) return null
  const clamp = lines === 1 ? 'block truncate' : lines === 2 ? 'line-clamp-2' : lines === 3 ? 'line-clamp-3' : 'block'
  return (
    <span className={`text-[10px] leading-snug text-emerald-100/70 ${clamp} ${className}`} title={text} data-artefact-effect={artefact}>
      {text}
    </span>
  )
}
