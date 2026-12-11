// The CE empire specials, clause by clause: which family each clause belongs
// to, and whether the engine runs it (rules version 2) or it stays text.
//
// A clause is one sentence of the printed special box. Families are found by
// pattern; a few sentences hold two families ('Chariots cost 3 and may be
// built from pl 1'), so a clause can be in several. Whether the engine runs a
// clause comes from the hand-kept lists below, not from the patterns: a
// clause is in force unless its card lists it in TEXT_ONLY (nothing of it
// runs) or PARTIAL (part runs; the note says which part doesn't); a clause
// in FROM_V8 / FROM_V10 runs only in games under rules version 8 / 10 or later.
//
// Used by the view (each empire card marks its special's clauses), by
// scripts/listSpecials.ts (counts per family) and by a test that checks this
// file and the table in ./specials.ts agree.

import { PRINTED_CARDS } from './printed.ts'

export type SpecialFamily =
  | 'unitCost'
  | 'buildFrom'
  | 'elites'
  | 'freeManoeuvres'
  | 'freeForts'
  | 'range'
  | 'terrainIncome'
  | 'harvestTerrain'
  | 'combat'
  | 'convert'
  | 'vacate'
  | 'fertile'
  | 'movement'
  | 'galleysInOcean'
  | 'capital'
  | 'liberation'
  | 'trade'
  | 'income'
  | 'startsWith'
  | 'conflict'
  | 'unique'

export const FAMILY_LABEL: Record<SpecialFamily, string> = {
  unitCost: 'Unit costs',
  buildFrom: 'Units buildable earlier',
  elites: 'Elite markers',
  freeManoeuvres: 'Free Manoeuvres after set-up',
  freeForts: 'Free forts',
  range: 'Range',
  terrainIncome: 'Income from desert, tundra, mountain',
  harvestTerrain: 'Desert / tundra count for glory',
  combat: 'Front and support values',
  convert: 'Convert units in start areas',
  vacate: 'May vacate areas',
  fertile: 'Terrain treated as fertile',
  movement: 'Movement',
  galleysInOcean: 'Galleys in oceans',
  capital: 'Capital one level higher',
  liberation: 'Liberation effects',
  trade: 'Trade',
  income: 'Other income',
  startsWith: 'Starts with an artefact',
  conflict: 'Conflict',
  unique: 'Unique',
}

const PATTERNS: [SpecialFamily, RegExp][] = [
  ['unitCost', /\bcosts? \d|\bNo initial\b/i],
  ['buildFrom', /\b(?:build|built)\b.*\bfrom (?:pl|progress level)\b/i],
  ['elites', /\belite marker/i],
  ['freeManoeuvres', /\bfree manoeuvres?\b/i],
  ['freeForts', /\bfree fort/i],
  ['range', /\bRange \+\d/i],
  ['terrainIncome', /\b(?:income|money) per (?:desert|mountain)\b|\bearns 2 income\b/i],
  ['harvestTerrain', /\bHarvest glory\b/i],
  ['combat', /\b(?:front|support) value|\bsupport value\b/i],
  ['convert', /^Convert\b/i],
  ['vacate', /\bvacate\b/i],
  ['fertile', /\bfertile\b/i],
  ['movement', /\bmovement point|\btransported per ship|\baccompany\b/i],
  ['galleysInOcean', /\bGalleys (?:may|can) enter oceans\b/i],
  ['capital', /\bCapital may be set/i],
  ['liberation', /\bliberat/i],
  ['trade', /\btrade\b|\btrading\b/i],
  ['income', /\bincome\b|\bmoney\b/i],
  ['startsWith', /\b[Ss]tarts? with\b|\badopt a religion\b/i],
  ['conflict', /\bconflict\b|\bretreat\b/i],
]

/** Clauses (by their first words) that stay text: the engine doesn't run them. Card number → clause starts. */
export const TEXT_ONLY: Record<number, string[]> = {
  109: ['May attempt assassination'],
  140: ['Ocean income is 3'],
}

/** Clauses (by their first words) in force from rules version 8 (`GameData.moreSpecials`); text before it. */
export const FROM_V8: Record<number, string[]> = {
  5: ['Age 2: may start with democracy'],
  9: ['If you give an empire 1 money'],
  14: ['Each manoeuvre one spear or archer', 'This ends their move'],
  98: ['Each conflict you win in a sea or ocean area'],
  99: ['Initial leader promotion', 'Apart from initial benefits'],
  159: ['May start with democracy'],
  162: ['Except for initial benefits', 'If the start area empire is discarded'],
}

/** Clauses in force from rules version 10 (`GameData.lateSpecials`); text before it (a PARTIAL entry is partial before it). */
export const FROM_V10: Record<number, string[]> = {
  23: ['In age 2: ships cost 3'],
  89: ['Il Papa may be promoted'],
  114: ['Each time you trade with an empire', 'If you do, you get 1 glory'],
  148: ['The Dalai Lama may be promoted'],
  84: ['When defending during Manoeuvre'],
  125: ['If Alaric is in a sea or ocean area'],
  46: ['During each of your actions you may place your marriage marker', 'It loses 3 glory'],
  151: ['Disorder 1 adjacent non-neutral area'],
  152: ['Disorder 1 adjacent non-neutral area'],
  154: ['After set-up, may adopt a religion'],
}

/** Clauses only part of which runs: card number → clause start → what stays text. */
export const PARTIAL: Record<number, Record<string, string>> = {
  23: { 'In age 2: ships cost 3': 'carrying 2 land units per ship runs from rules version 10' },
}

export type ClauseStatus = 'active' | 'partial' | 'text'

export interface SpecialClause {
  text: string
  families: SpecialFamily[]
  status: ClauseStatus
  /** For a partial clause: the part that stays text. */
  note?: string
}

/** The special box's sentences. */
export function splitSpecial(special: string): string[] {
  // Abbreviations ('Lt. Horse', 'Nth. America', 'e.g.') don't end a sentence.
  const DOT = '\u2024'
  const kept = special.replace(/\b(?:Lt|Hs|Nth|Sth|opt|incl|e\.g|i\.e)\./g, (m) => m.replace(/\./g, DOT))
  return kept
    .split(/(?<=\.)\s+(?=[A-Z0-9+])/)
    .map((s) => s.replaceAll(DOT, '.').trim())
    .filter(Boolean)
}

export function familiesOf(clause: string): SpecialFamily[] {
  const out = PATTERNS.filter(([, re]) => re.test(clause)).map(([f]) => f)
  // 'Lower … progress' clauses are liberation effects, not trade or income.
  if (out.includes('liberation')) return out.filter((f) => f !== 'trade' && f !== 'income')
  if (out.includes('terrainIncome')) return out.filter((f) => f !== 'income')
  if (out.includes('combat')) return out.filter((f) => f !== 'conflict')
  return out.length ? out : ['unique']
}

/** A CE card's special, clause by clause (card number as printed), as a game under rules version `rules` plays it. */
export function specialClauses(cardNo: number, special: string, rules = Infinity): SpecialClause[] {
  const later = rules >= 10 ? (FROM_V10[cardNo] ?? []) : []
  const textOnly = [...(TEXT_ONLY[cardNo] ?? []), ...(rules >= 8 ? [] : (FROM_V8[cardNo] ?? [])), ...(rules >= 10 ? [] : (FROM_V10[cardNo] ?? []).filter((x) => !PARTIAL[cardNo]?.[x]))]
  const partial = Object.fromEntries(Object.entries(PARTIAL[cardNo] ?? {}).filter(([start]) => !later.includes(start)))
  return splitSpecial(special).map((text) => {
    const families = familiesOf(text)
    if (textOnly.some((start) => text.startsWith(start))) return { text, families, status: 'text' as const }
    const part = Object.entries(partial).find(([start]) => text.startsWith(start))
    if (part) return { text, families, status: 'partial' as const, note: part[1] }
    return { text, families, status: 'active' as const }
  })
}

/** Every CE card with a special, clause by clause. */
export function allSpecialClauses(): { no: number; name: string; clauses: SpecialClause[] }[] {
  return PRINTED_CARDS.filter((p) => p.special && p.special !== 'None').map((p) => ({ no: p.no, name: p.name, clauses: specialClauses(p.no, p.special!) }))
}

const BY_ID = new Map(PRINTED_CARDS.map((p) => [1000 + p.no, p]))

/** A card's special, clause by clause, by engine card id (CE cards only; null for other sets or no special). */
export function cardSpecialClauses(cardId: number, rules = Infinity): { special: string; clauses: SpecialClause[] } | null {
  const p = BY_ID.get(cardId)
  if (!p?.special || p.special === 'None') return null
  return { special: p.special, clauses: specialClauses(p.no, p.special, rules) }
}
