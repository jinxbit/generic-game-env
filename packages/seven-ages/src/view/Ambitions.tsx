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
// wonder's or an Artist's +1 category (11.020, 11.009) included, and an unnamed religion icon reads
// as the empire's own religion.
//
// `hover` (the Empires dock) makes each chip a hover target: there it opens
// how the category stands now, every competitor ranked (table/AmbitionTip.tsx).
//
// `standings` (an empire on the map: engine/harvest.ts ambitionStandings)
// says how each ambition stands now, as if Harvest came now: the chip is
// red when it would score nothing, green when it would score, gold when it
// would score the most it can (1st place, the homeland held, every resource
// area that counts). Its dots are its places, filled for the glory it would
// take (a 2-icon category in 2nd place: ●○); a resource shows its count.
// Glory it would take only by a tie-breaker (11.005), level with another empire,
// shows as half-filled dots, glory it misses only by one as struck-through
// hollow dots; either way the chip has a Ph tag when Philosophers decide it and
// a flag tag when turn order does (Lior, 25 Dec 2026).
// Without standings (a card not on the map) the chip is grey, so it can't
// read as gold, and the dots are all hollow.
//
// An empire on the map also shows what was added to its card: `sources`
// (engine/harvest.ts gloryCategorySources) marks a category a wonder or an
// Artist made or raised, or Heimat's homeland, with a small ✚ and names it; `extras`
// (ambitionExtras) are the glory it would take beyond its categories — its
// religion's sites and temples, Hinduism's ±1 — as chips after them. Sites and
// temples have dots too, filled for the glory they'd pay now out of the most
// they could (every site of the religion on the map; 1st among the faithful).
// More than MAX_DOTS are counted instead: ●×2 ○×5.
//
// Glory it would lose is written out, never a dot or a ✚: a lost homeland and
// Hinduism at 7 or more read "−1". Hinduism has no ✚ at all, as one beside a
// glory it takes away read as a glory gained (Lior, 30 Dec 2026); it shows +1 or −1.

import { BoltIcon } from './icons.tsx'
import { LeaderTags } from './LeaderTags.tsx'
import { Fragment, type HTMLAttributes, type ReactNode } from 'react'
import type { AmbitionExtra, AmbitionStanding, TieGlory, TieOutcome } from '../engine/harvest.ts'
import type { Card, GloryCategory, ImmediateGlory, MapData, Religion } from '../types.ts'

const cap = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s)

export interface Ambition {
  /** "Most cities", "Hold its homeland", "Grain". */
  label: string
  /** How it pays: "1st +2 · 2nd +1", "+1 held, −1 lost". */
  pays: string
  /** Ranked places (the icon count) for a ranked category; 0 otherwise. */
  places: number
  /** Homeland: +1 held, −1 lost. */
  homeland?: boolean
}

function regionName(map: MapData | null, id: string | undefined): string {
  if (!id || id === 'world') return 'the world'
  return map?.regions.find((r) => r.id === id)?.name ?? cap(id)
}

function ranked(n: number): string {
  return Array.from({ length: n }, (_, i) => `${ordinal(i + 1)} +${n - i}`).join(' · ')
}

/** One glory category in words. `ownReligion`: the empire's religion, for an icon that names none. */
export function ambitionOf(cat: GloryCategory, map: MapData | null, ownReligion?: Religion): Ambition {
  const n = cat.n ?? 1
  const r = (label: string): Ambition => ({ label, pays: ranked(n), places: n })
  switch (cat.kind) {
    case 'homeland':
      return { label: 'Hold its homeland', pays: '+1 held, −1 lost', places: 0, homeland: true }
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

const STATUS_CHIP: Record<AmbitionStanding['status'], string> = {
  out: 'bg-rose-950/80 text-rose-100 ring-rose-600/80',
  scoring: 'bg-emerald-950/60 text-emerald-100 ring-emerald-700/60',
  maxed: 'bg-amber-700/50 text-amber-50 ring-amber-400/80',
}
const STATUS_HOVER: Record<AmbitionStanding['status'], string> = { out: 'hover:bg-rose-900/70', scoring: 'hover:bg-emerald-900/70', maxed: 'hover:bg-amber-600/60' }
const STATUS_TEXT: Record<AmbitionStanding['status'], string> = { out: 'text-rose-300', scoring: 'text-emerald-300', maxed: 'text-amber-300' }
const STATUS_WORD: Record<AmbitionStanding['status'], string> = { out: 'not scoring', scoring: 'scoring', maxed: 'scoring the most' }

const ordinal = (n: number) => (n === 1 ? '1st' : n === 2 ? '2nd' : n === 3 ? '3rd' : `${n}th`)

const signed = (n: number) => (n < 0 ? `−${-n}` : `+${n}`)

/** Glory written as a number, "−1" or "+1": what it loses, and Hinduism's either way. */
function SignedGlory({ glory }: { glory: number }) {
  return <span className={`ml-1 font-bold tabular-nums ${glory < 0 ? 'text-rose-300' : 'text-emerald-300'}`}>{signed(glory)}</span>
}

/** The status in words, for a screen reader: "loses 1 glory" where it would. */
const statusWord = (status: AmbitionStanding['status'], glory: number) => (glory < 0 ? `loses ${-glory} glory` : STATUS_WORD[status])

/** "Philosophers and turn order": the tie-breakers that part it from the empires it is level with. */
const breakers = (tie: TieGlory) => [...(tie.philosophers.length ? ['Philosophers'] : []), ...(tie.turnOrder.length ? ['turn order'] : [])].join(' and ')

/** After "Now 1st, +2": " (by turn order)", " (1 of it by Philosophers)" when only a part is, " (1 lost by turn order)" for glory it misses. */
function tieText({ glory, wonByTie, lostByTie }: { glory: number } & TieOutcome): string {
  const won = wonByTie && `${wonByTie.glory >= glory ? '' : `${wonByTie.glory} of it `}by ${breakers(wonByTie)}`
  const lost = lostByTie && `${lostByTie.glory} lost by ${breakers(lostByTie)}`
  return won || lost ? ` (${[won, lost].filter(Boolean).join('; ')})` : ''
}

/** Which tie-breakers decide its glory, as tags: the Philosopher's Ph, the First player's flag for turn order. */
function TieMarks({ s }: { s?: TieOutcome }) {
  const ties = [s?.wonByTie, s?.lostByTie]
  const philosophers = ties.some((x) => x?.philosophers.length)
  const turnOrder = ties.some((x) => x?.turnOrder.length)
  if (!philosophers && !turnOrder) return null
  return (
    <span className="ml-1 inline-flex gap-0.5 align-middle" aria-hidden data-tie>
      {philosophers && <LeaderTags types={['philosopher']} />}
      {turnOrder && <span className="rounded bg-neutral-100 px-1 text-[9px] leading-tight text-neutral-900">⚑</span>}
    </span>
  )
}

/** "Now 2nd, +1" — how the ambition stands, in words. */
export function standingText(s: AmbitionStanding, a: Ambition): string {
  const g = s.glory > 0 ? `+${s.glory}` : s.glory < 0 ? `−${-s.glory}` : 'nothing'
  if (a.places) return `Now ${s.rank ? ordinal(s.rank) : 'unplaced'}, ${g}${tieText(s)}`
  return `Now ${g}${s.most && !a.homeland ? ` of ${s.most}` : ''}`
}

/** More dots than this are written as a count. */
const MAX_DOTS = 5

/** A dot a tie-breaker decides, drawn (fonts make ◐ far smaller than ● and ○): half filled when won, a struck-through ring when lost. Solid lines: dashes blur at this size (Lior, 25 Dec 2026). */
function TieDot({ won }: { won: boolean }) {
  return (
    <svg data-dot={won ? 'won' : 'lost'} viewBox="0 0 12 12" className="mx-[0.06em] inline-block h-[0.85em] w-[0.85em] align-[-0.08em]" fill="none" stroke="currentColor" strokeWidth="1.5">
      <circle cx="6" cy="6" r="4.75" />
      {won ? <path d="M6 1.25a4.75 4.75 0 0 0 0 9.5z" fill="currentColor" stroke="none" /> : <path d="M2.7 9.3l6.6-6.6" />}
    </svg>
  )
}

/**
 * `most` dots, `glory` of them filled in the status's colour, the rest hollow;
 * of the filled ones `ties` turns those only a tie-breaker wins half filled,
 * of the hollow ones those only a tie-breaker loses struck through. Past MAX_DOTS, how
 * many of each: ●×2 ○×5.
 */
export function DotRow({ glory, most, status, ties }: { glory: number; most: number; ties?: TieOutcome; status?: AmbitionStanding['status'] }) {
  const filled = Math.max(0, Math.min(most, glory))
  const won = Math.min(filled, ties?.wonByTie?.glory ?? 0)
  const lost = Math.min(most - filled, ties?.lostByTie?.glory ?? 0)
  const many = most > MAX_DOTS
  const runs: { n: number; dot: ReactNode; tone: string }[] = [
    { n: filled - won, dot: '●', tone: status ? STATUS_TEXT[status] : '' },
    { n: won, dot: <TieDot won />, tone: status ? STATUS_TEXT[status] : '' },
    { n: lost, dot: <TieDot won={false} />, tone: 'text-neutral-100' },
    { n: most - filled - lost, dot: '○', tone: 'text-neutral-400/70' },
  ].filter((r) => r.n > 0)
  return (
    <span className={`ml-0.5 whitespace-nowrap ${many ? 'tabular-nums' : 'tracking-tighter'}`} aria-hidden>
      {runs.map((r, i) => (
        <Fragment key={i}>
          {many && i > 0 ? ' ' : ''}
          <span className={r.tone}>
            {many ? r.dot : Array.from({ length: r.n }, (_, k) => <Fragment key={k}>{r.dot}</Fragment>)}
            {many ? `×${r.n}` : ''}
          </span>
        </Fragment>
      ))}
    </span>
  )
}

/** The ambition's dots: one per place, filled for the glory it would take now; a resource's count. */
export function Dots({ a, s }: { a: Ambition; s?: AmbitionStanding }) {
  if (a.places) return <DotRow glory={s?.glory ?? 0} most={a.places} status={s?.status} ties={s} />
  if (!s) return null
  if (s.glory < 0) return <SignedGlory glory={s.glory} />
  if (a.homeland) return <span className={`ml-0.5 ${STATUS_TEXT[s.status]}`} aria-hidden>{s.glory > 0 ? '●' : '○'}</span>
  return <span className={`ml-0.5 tabular-nums ${STATUS_TEXT[s.status]}`} aria-hidden>×{s.glory}</span>
}

/** An extra's dots (its religion's sites, its temples): the glory it would take now, of the most it could. Hinduism has none: its +1 or −1 is written out. */
export function ExtraDots({ x }: { x: AmbitionExtra }) {
  return x.most ? <DotRow glory={x.glory} most={x.most} status={extraAmbitionOf(x).status} ties={x} /> : <SignedGlory glory={x.glory} />
}

/** One of `ambitionExtras` in words: "Religious sites (Buddhism)", how it pays, and how it stands now. */
export function extraAmbitionOf(x: AmbitionExtra): { label: string; pays: string; now: string; status: AmbitionStanding['status'] } {
  const g = x.glory > 0 ? `+${x.glory}` : x.glory < 0 ? `−${-x.glory}` : 'nothing'
  const status: AmbitionStanding['status'] = x.glory <= 0 ? 'out' : x.most && x.glory >= x.most ? 'maxed' : 'scoring'
  let m = /^religious sites of (\w+)$/.exec(x.what)
  if (m) return { label: `Religious sites (${cap(m[1])})`, pays: '+1 each', now: `Now ${g}`, status }
  m = /^temples of (\w+)$/.exec(x.what)
  if (m) return { label: `Temples of ${cap(m[1])}`, pays: 'by place among the faithful', now: `Now ${x.rank ? ordinal(x.rank) : 'unplaced'}, ${g}${tieText(x)}`, status }
  if (x.what === 'Hinduism') return { label: 'Hinduism', pays: '+1 at 1 glory or less, −1 at 7 or more', now: `Now ${g}`, status }
  return { label: cap(x.what), pays: '', now: `Now ${g}`, status }
}

/**
 * The ambitions as a list: label left, how it pays right (`rows`, for the
 * tooltips), or as one wrapped line of chips (the dock's narrow cards and the hand).
 */
export function Ambitions({ cats, immediate, map, ownReligion, rows, hover, standings, sources, extras, extraHover, lead }: { /** Shown before the chips (the dock: the empire's place by glory). */ lead?: ReactNode; cats: GloryCategory[]; immediate: string[]; map: MapData | null; ownReligion?: Religion; rows?: boolean; hover?: (cat: GloryCategory) => HTMLAttributes<HTMLElement>; standings?: AmbitionStanding[]; sources?: string[][]; extras?: AmbitionExtra[]; extraHover?: (what: string) => HTMLAttributes<HTMLElement> }) {
  const list = cats.map((c) => ambitionOf(c, map, ownReligion))
  const more = (extras ?? []).map((x) => ({ x, a: extraAmbitionOf(x) }))
  const added = (i: number) => (sources?.[i]?.length ? `added by ${sources[i].join(', ')}` : '')
  if (!list.length && !immediate.length && !more.length) return <span className="text-neutral-500">No glory icons</span>
  if (rows) {
    return (
      <ul className="flex flex-col gap-0.5" aria-label="Ambitions">
        {list.map((a, i) => (
          <li key={i} {...hover?.(cats[i])} className="flex justify-between gap-2" data-status={standings?.[i]?.status}>
            <span className={standings?.[i] ? STATUS_TEXT[standings[i].status] : undefined}>
              {a.label}
              <Dots a={a} s={standings?.[i]} />
              <TieMarks s={standings?.[i]} />
              {added(i) && <span className="ml-1 text-[10px] text-amber-300/90">✚ {added(i)}</span>}
            </span>
            <span className="text-right text-neutral-400">{standings?.[i] ? `${standingText(standings[i], a)} · ` : ''}{a.pays}</span>
          </li>
        ))}
        {more.map(({ x, a }) => (
          <li key={x.what} {...extraHover?.(x.what)} className="flex justify-between gap-2" data-status={a.status}>
            <span className={STATUS_TEXT[a.status]}>
              {a.label}
              <ExtraDots x={x} />
              <TieMarks s={x} />
              {x.what !== 'Hinduism' && <span className="ml-1 text-[10px] text-amber-300/90">✚</span>}
            </span>
            <span className="text-right text-neutral-400">
              {a.now}
              {a.pays ? ` · ${a.pays}` : ''}
            </span>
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
      {lead}
      {list.map((a, i) => (
        <span
          key={i}
          className={`rounded px-1 ring-1 ${standings?.[i] ? STATUS_CHIP[standings[i].status] : 'bg-neutral-800 text-neutral-100 ring-neutral-600/60'}${hover ? ` cursor-help ${standings?.[i] ? STATUS_HOVER[standings[i].status] : 'hover:bg-neutral-700'}` : ''}`}
          title={hover ? undefined : `${a.label}: ${a.pays}${standings?.[i] ? ` · ${standingText(standings[i], a)}` : ''}${added(i) ? ` · ${added(i)}` : ''}`}
          aria-label={standings?.[i] ? `${a.label}: ${statusWord(standings[i].status, standings[i].glory)}${tieText(standings[i])}${added(i) ? `, ${added(i)}` : ''}` : undefined}
          data-status={standings?.[i]?.status}
          {...hover?.(cats[i])}
        >
          {a.label}
          <Dots a={a} s={standings?.[i]} />
          <TieMarks s={standings?.[i]} />
          {added(i) && <span className="ml-0.5 text-[10px] text-amber-300" aria-hidden>✚</span>}
        </span>
      ))}
      {more.map(({ x, a }) => (
        <span
          key={x.what}
          className={`rounded px-1 ring-1 ${STATUS_CHIP[a.status]}${extraHover ? ` cursor-help ${STATUS_HOVER[a.status]}` : ''}`}
          title={extraHover ? undefined : `${a.label}: ${a.pays} · ${a.now}`}
          aria-label={`${a.label}: ${statusWord(a.status, x.glory)}${tieText(x)}`}
          data-status={a.status}
          {...extraHover?.(x.what)}
        >
          {a.label}
          <ExtraDots x={x} />
          <TieMarks s={x} />
          {x.what !== 'Hinduism' && <span className="ml-0.5 text-[10px] text-amber-300" aria-hidden>✚</span>}
        </span>
      ))}
      {immediate.map((x, i) => (
        <span key={`i${i}`} className="rounded bg-neutral-800 px-1 text-neutral-200" title="Immediate glory: scored as it happens, not at Harvest">
          <BoltIcon className="mr-0.5 inline-block h-2.5 w-2.5 align-[-1px] text-amber-300" />
          {x}
        </span>
      ))}
    </span>
  )
}
