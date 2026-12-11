// An empire's ambitions: what it scores glory for. Every Harvest each empire
// scores the glory icons on its card against every other empire on the map
// (engine/harvest.ts) — those icons are what the empire wants, so the empire
// tooltip, the Empires dock's cards, the card tooltip and the hand all show
// them, in words, the same way.
//
// A ranked category (most cities, most land areas in Africa…) pays its places
// from the top: with 2 icons the 1st scores +2 and the 2nd +1. Homeland is +1
// held / −1 lost, a resource +1 per area with it. Immediate glory (13.001) is
// glory the empire earns the moment something happens, not at Harvest; it is
// listed after the categories.
//
// For a card the categories are as printed. For an empire on the map they are
// what the engine scores (`gloryCategoriesOf`): Heimat's homeland and a
// wonder's +1 category (11.020) included, and an unnamed religion icon reads
// as the empire's own religion.
//
// `hover` (the Empires dock) makes each chip a hover target: there it opens
// the category's standings at the last Harvest (table/AmbitionTip.tsx).

import type { HTMLAttributes } from 'react'
import type { Card, GloryCategory, ImmediateGlory, MapData, Religion } from '../types.ts'

const cap = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s)

export interface Ambition {
  /** "Most cities", "Hold its homeland", "Grain". */
  label: string
  /** How it pays: "1st +2 · 2nd +1", "+1 held, −1 lost". */
  pays: string
  /** Ranked places (the icon count) for a ranked category; 0 otherwise. */
  places: number
}

function regionName(map: MapData | null, id: string | undefined): string {
  if (!id || id === 'world') return 'the world'
  return map?.regions.find((r) => r.id === id)?.name ?? cap(id)
}

const ORD = ['1st', '2nd', '3rd']

function ranked(n: number): string {
  return Array.from({ length: n }, (_, i) => `${ORD[i]} +${n - i}`).join(' · ')
}

/** One glory category in words. `ownReligion`: the empire's religion, for an icon that names none. */
export function ambitionOf(cat: GloryCategory, map: MapData | null, ownReligion?: Religion): Ambition {
  const n = cat.n ?? 1
  const r = (label: string): Ambition => ({ label, pays: ranked(n), places: n })
  switch (cat.kind) {
    case 'homeland':
      return { label: 'Hold its homeland', pays: '+1 held, −1 lost', places: 0 }
    case 'resource':
      return { label: `${cap(cat.resource ?? 'resource')} areas`, pays: '+1 each', places: 0 }
    case 'religion': {
      const rel = cat.religion ?? ownReligion
      return r(rel ? `Most ${cap(rel)} (religion)` : 'Most of its religion')
    }
    case 'areas': {
      const kind = cat.areaKind === 'sea' ? 'sea areas' : cat.areaKind === 'land' ? 'land areas' : 'areas'
      return r(`Most ${kind} in ${regionName(map, cat.region)}`)
    }
    case 'nonEuropean': {
      const kind = cat.areaKind === 'sea' ? 'sea areas' : cat.areaKind === 'land' ? 'land areas' : 'areas'
      return r(`Most ${kind} outside Europe`)
    }
    case 'landUnits':
      return r('Most land units')
    case 'progress':
      return r('Highest progress')
    case 'money':
      return r('Most money')
    default:
      return r(`Most ${cat.kind}`)
  }
}

const IMMEDIATE: Record<ImmediateGlory['on'], string> = {
  progress: 'per progress level gained',
  winTrade: 'per trade won',
  tieTrade: 'per trade tied',
  liberateCity: 'per city liberated',
  takeArea: 'per area taken',
  buildCity: 'per city built',
  artefact: 'per artefact played',
  liberateLandAdvanced: 'per land liberated from a more advanced empire',
  liberateLandAdvancedOther: 'per land liberated from a more advanced empire of another player',
  liberateCityAdvancedOther: 'per city liberated from a more advanced empire of another player',
  liberateLastArea: 'each time you liberate the last area of another player’s empire',
  landConflictWon: 'per land conflict won against another player',
  seaConflictWon: 'per conflict won in a sea or ocean area',
  winTradeAdvanced: 'per trade won with a more advanced empire',
  tradeProgress: 'per progress gained during trade',
  liberateCityValue: '× the value of each city liberated from another player (doubled if it drops their age)',
  adjacentDiscard: 'per adjacent empire another player discards',
  assassinate: 'per leader you assassinate',
}

/** Immediate glory (13.001): the engine's vocabulary, plus a CE card's printed text where the engine has none. */
export function immediateAmbitions(card: Card): string[] {
  const out = (card.empire.immediateGlory ?? []).map((x) => `+${x.glory} ${IMMEDIATE[x.on]}`)
  const printed = /Immediate glory: (.*?)\.(?:\s|$)/.exec(card.empire.specialText ?? '')?.[1]
  if (printed) out.push(printed)
  return out
}

/** "●●" — one dot per scoring place. */
function Places({ n }: { n: number }) {
  if (!n) return null
  return <span className="ml-0.5 tracking-tighter text-amber-400/80">{'●'.repeat(n)}</span>
}

/**
 * The ambitions as a list: label left, how it pays right (`rows`, for the
 * tooltips), or as one wrapped line of chips (the dock's narrow cards and the hand).
 */
export function Ambitions({ cats, immediate, map, ownReligion, rows, hover }: { cats: GloryCategory[]; immediate: string[]; map: MapData | null; ownReligion?: Religion; rows?: boolean; hover?: (cat: GloryCategory) => HTMLAttributes<HTMLElement> }) {
  const list = cats.map((c) => ambitionOf(c, map, ownReligion))
  if (!list.length && !immediate.length) return <span className="text-neutral-500">No glory icons</span>
  if (rows) {
    return (
      <ul className="flex flex-col gap-0.5" aria-label="Ambitions">
        {list.map((a, i) => (
          <li key={i} className="flex justify-between gap-2">
            <span>{a.label}</span>
            <span className="shrink-0 text-neutral-400">{a.pays}</span>
          </li>
        ))}
        {immediate.map((x, i) => (
          <li key={`i${i}`} className="text-neutral-300">
            <span className="text-amber-200">Immediate:</span> {x}
          </li>
        ))}
      </ul>
    )
  }
  return (
    <span className="flex flex-wrap gap-1" aria-label="Ambitions">
      {list.map((a, i) => (
        <span key={i} className={`rounded bg-amber-950/60 px-1 text-amber-100 ring-1 ring-amber-800/50${hover ? ' cursor-help hover:bg-amber-900/70' : ''}`} title={hover ? undefined : `${a.label}: ${a.pays}`} {...hover?.(cats[i])}>
          {a.label}
          <Places n={a.places} />
        </span>
      ))}
      {immediate.map((x, i) => (
        <span key={`i${i}`} className="rounded bg-neutral-800 px-1 text-neutral-200" title="Immediate glory: scored as it happens, not at Harvest">
          ⚡ {x}
        </span>
      ))}
    </span>
  )
}
