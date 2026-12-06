// A leader's abilities as small tags (Ad, Ta, Re…), each with its full name
// on hover — wherever a leader is named: the Civilise promote buttons and
// plan, the empire cards, the hover card and the map's stack fan-out.

import { LEADER_TYPE_LABEL } from '../data/leaders.ts'
import type { LeaderType } from '../types.ts'

/** 'Ta' for a tactician: the counter's own letters. */
export function leaderAbbr(type: LeaderType): string {
  return /\((\w+)\)/.exec(LEADER_TYPE_LABEL[type])?.[1] ?? type.slice(0, 2)
}

/** 'Tactician, Strategist' — for titles and plain text. */
export function leaderTypesText(types: LeaderType[]): string {
  return types.length ? types.map((x) => LEADER_TYPE_LABEL[x].replace(/ \(\w+\)$/, '')).join(', ') : 'no ability'
}

const TONE: Record<LeaderType, string> = {
  administrator: 'bg-slate-600',
  artist: 'bg-fuchsia-700',
  builder: 'bg-amber-700',
  explorer: 'bg-teal-700',
  philosopher: 'bg-indigo-700',
  populist: 'bg-orange-700',
  religious: 'bg-violet-700',
  scientist: 'bg-sky-700',
  strategist: 'bg-emerald-700',
  tactician: 'bg-rose-700',
}

export function LeaderTags({ types }: { types: LeaderType[] }) {
  return (
    <span className="inline-flex gap-0.5 align-middle">
      {types.map((x) => (
        <span key={x} title={LEADER_TYPE_LABEL[x]} className={`rounded px-1 text-[9px] leading-tight font-semibold text-white ${TONE[x]}`}>
          {leaderAbbr(x)}
        </span>
      ))}
    </span>
  )
}

/**
 * A leader counter in the panels (the map draws its own, ../MapPieces.tsx):
 * grey for one from the cup, blue when named, its abilities' letters on it.
 */
export function LeaderChip({ named, types, name, big = false }: { named: boolean; types: LeaderType[]; name?: string; big?: boolean }) {
  return (
    <span
      title={`${named && name ? name : 'Leader'} — ${leaderTypesText(types)}`}
      className={`inline-flex shrink-0 flex-col items-center justify-center rounded-[3px] border border-black/60 align-middle font-bold leading-[1.05] ${named ? 'bg-blue-600 text-white' : 'bg-neutral-400 text-neutral-900'} ${big ? 'h-7 w-7 text-[9px]' : 'h-5 w-5 text-[7px]'}`}
    >
      {types.length ? types.slice(0, 3).map((x) => <span key={x}>{leaderAbbr(x)}</span>) : <span>—</span>}
    </span>
  )
}
