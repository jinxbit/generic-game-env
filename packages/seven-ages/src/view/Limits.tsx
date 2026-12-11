// An empire's limits: whether it is Barbarian and which kinds of unit it
// can't build — the two things about an empire that most change how it plays
// and that the printed card shows only as small icons. The Empires dock's
// cards, the empire tooltip and the card tooltip all show them the same way:
// a "Barbarian" badge and one short "Can't build" line.
//
// Barbarian (13.009): no upkeep, no cities, forts or capital. A card's 'no
// cities' icon makes it Barbarian before an age; with no age on the icon it is
// Barbarian in every age from rules version 3 (`GameData.barbarianIcons`). For
// an empire on the map it is what the engine plays (`isBarbarian`), a Free /
// Successor State's inheritance included.
//
// Can't build: the 'no cavalry' / 'no ships' icons (lifted when the empire
// trades with an empire that may build them, 04.028 — so an empire on the map
// reads its own flags, which a trade clears) and a special's 'not in its
// starting age' (`EmpireSpecials.noInitial`). For a card it is what the card
// says; for an empire, only what still holds now.

import type { Ctx } from '../engine/context.ts'
import { cardOf, inheritedCard, inStartingAge, isBarbarian, specialsOf, specialsOfCard } from '../engine/query.ts'
import type { Card, Empire, GameData, UnitClass } from '../types.ts'

export interface Limits {
  /** Barbarian: null if not; otherwise when, in words: 'every age' or 'until age 3' (the icon's ages always run from 1). */
  barbarian: string | null
  /** What it can't build ("cavalry", "cavalry in its starting age"), each with why (shown on hover). */
  cantBuild: { what: string; why: string }[]
}

const untilTrade = (what: string) => ({ what, why: `No ${what} until it trades with an empire that may build them (04.028).` })

const plural = (cls: UnitClass) => (cls === 'cavalry' ? 'cavalry' : cls.endsWith('s') ? cls : `${cls}s`)
const initial = (cls: UnitClass) => ({ what: `${plural(cls)} in its starting age`, why: `No ${plural(cls)} while in its starting age (its special).` })

/** What a card says, under this game's rules version. */
export function cardLimits(g: GameData, card: Card): Limits {
  const e = card.empire
  const barbarian = e.barbarianThroughout && g.barbarianIcons ? 'every age' : e.barbarianAges?.length ? `until age ${Math.max(...e.barbarianAges) + 1}` : null
  const cantBuild = [...(e.noCavalry ? [untilTrade('cavalry')] : []), ...(e.noShips ? [untilTrade('ships')] : []), ...(specialsOfCard(g, card).noInitial ?? []).map(initial)]
  return { barbarian, cantBuild }
}

/** What holds for an empire on the map now. */
export function empireLimits(ctx: Ctx, e: Empire): Limits {
  let barbarian: string | null = null
  if (isBarbarian(ctx, e)) {
    // The icon's ages run from 1 (the card's 'no cities before age N'), so they end where it stops.
    const card = inheritedCard(ctx, e) ?? cardOf(e)
    const ages = card.empire.barbarianThroughout ? [] : (card.empire.barbarianAges ?? [])
    barbarian = ages.length ? `until age ${Math.max(...ages) + 1}` : 'every age'
  }
  const noInitial = inStartingAge(e) ? (specialsOf(ctx, e).noInitial ?? []) : []
  const cantBuild = [...(e.noCavalry ? [untilTrade('cavalry')] : []), ...(e.noShips ? [untilTrade('ships')] : []), ...noInitial.map(initial)]
  return { barbarian, cantBuild }
}

export const BARBARIAN_RULE = 'Barbarian (13.009): no upkeep, and no cities, forts or capital.'

/** The badge and the line. Renders nothing when the empire has no limits. */
export function LimitsLine({ limits, className = '' }: { limits: Limits; className?: string }) {
  const { barbarian, cantBuild } = limits
  if (!barbarian && !cantBuild.length) return null
  return (
    <div className={`flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5 ${className}`} aria-label="Limits">
      {barbarian && (
        <span className="cursor-help rounded bg-rose-900/70 px-1 text-[10px] font-semibold text-rose-100 uppercase" title={BARBARIAN_RULE}>
          Barbarian{barbarian === 'every age' ? '' : ` · ${barbarian}`}
        </span>
      )}
      {cantBuild.length > 0 && (
        <span className="text-rose-300">
          Can’t build{' '}
          {cantBuild.map((c, i) => (
            <span key={c.what} className="cursor-help" title={c.why}>
              {i ? ', ' : ''}
              {c.what}
            </span>
          ))}
        </span>
      )}
    </div>
  )
}
