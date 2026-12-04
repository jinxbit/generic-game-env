// The Leader cup: unnamed leaders and 'no leader' markers (00.001, 08.027).
// Named leaders come from empire cards (EmpireSide.namedLeaders).
// The real counter mix wasn't supplied; this is an invented one (RULES.md AMBIG-2).

import type { LeaderCounter, LeaderType } from '../types.ts'

function many(prefix: string, name: string, types: LeaderType[], count: number): LeaderCounter[] {
  return Array.from({ length: count }, (_, i) => ({ id: `${prefix}${i + 1}`, name, types, named: false }))
}

export const LEADER_CUP: LeaderCounter[] = [
  ...many('ad', 'Administrator', ['administrator'], 4),
  ...many('ar', 'Artist', ['artist'], 3),
  ...many('bu', 'Builder', ['builder'], 3),
  ...many('ex', 'Explorer', ['explorer'], 3),
  ...many('ph', 'Philosopher', ['philosopher'], 3),
  ...many('po', 'Populist', ['populist'], 3),
  ...many('re', 'Religious leader', ['religious'], 3),
  ...many('sc', 'Scientist', ['scientist'], 3),
  ...many('st', 'Strategist', ['strategist'], 3),
  ...many('ta', 'Tactician', ['tactician'], 4),
  ...many('ts', 'Tactician-Strategist', ['tactician', 'strategist'], 1),
  ...many('no', 'No leader', [], 6),
]

export const LEADER_TYPE_LABEL: Record<LeaderType, string> = {
  administrator: 'Administrator (Ad)',
  artist: 'Artist (Ar)',
  builder: 'Builder (Bu)',
  explorer: 'Explorer (Ex)',
  philosopher: 'Philosopher (Ph)',
  populist: 'Populist (Po)',
  religious: 'Religious (Re)',
  scientist: 'Scientist (Sc)',
  strategist: 'Strategist (St)',
  tactician: 'Tactician (Ta)',
}
