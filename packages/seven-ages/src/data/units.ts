// Units: types, their stats, and the counter mixes of the 21 counter sets.
//
// The counter sheets weren't supplied, so every number here is INVENTED
// (RULES.md AMBIG-2) — edit freely. How the data is shaped follows what the
// rules say about counters:
//   - 7 colours x 3 shades (light, striped, dark) = 21 counter sets, one
//     empire per set at a time (03.002). A player's dedicated colour gives
//     them all three shades (00.011).
//   - Stats depend on the unit type and the SHADE, and repeat across
//     colours: a dark rifle is the same in every colour. So stats are one
//     table, `STATS[type][shade]`.
//   - Colours differ in their MIX: "some have more units while others have
//     better quality units" (03.007). That's `COUNTER_MIX[shade]`, with
//     per-colour overrides in `COLOUR_MIX_OVERRIDES`.
//   - Each counter is double-sided along an upgrade line, so a unit
//     modernises to any type of its line its empire has reached (08.038).
//
// To add a unit type: add it to UNIT_TYPES, give it a row in STATS and (if
// it starts a new line) a count in COUNTER_MIX. A fan expansion can add
// types and stats the same way through its `units` field (expansions.ts).

import type { Shade, UnitStats, UnitType } from '../types.ts'

export const COLOURS = ['red', 'blue', 'green', 'yellow', 'purple', 'brown', 'white'] as const
export const SHADES: Shade[] = ['light', 'striped', 'dark']

/** Display colours for the view. */
export const COLOUR_HEX: Record<string, Record<Shade, string>> = {
  red: { light: '#fca5a5', striped: '#ef4444', dark: '#991b1b' },
  blue: { light: '#93c5fd', striped: '#3b82f6', dark: '#1e3a8a' },
  green: { light: '#86efac', striped: '#22c55e', dark: '#14532d' },
  yellow: { light: '#fef08a', striped: '#eab308', dark: '#854d0e' },
  purple: { light: '#d8b4fe', striped: '#a855f7', dark: '#581c87' },
  brown: { light: '#d6b48c', striped: '#a16207', dark: '#5c3a12' },
  white: { light: '#f8fafc', striped: '#cbd5e1', dark: '#64748b' },
  kingdom: { light: '#9ca3af', striped: '#9ca3af', dark: '#9ca3af' },
}

export function counterSetId(colour: string, shade: Shade): string {
  return `${colour}-${shade}`
}

export function parseCounterSet(set: string): { colour: string; shade: Shade } {
  const [colour, shade] = set.split('-')
  return { colour, shade: (SHADES as string[]).includes(shade) ? (shade as Shade) : 'striped' }
}

export const UNIT_TYPES: UnitType[] = [
  // infantry
  { id: 'spear', name: 'Spear', cls: 'infantry', line: 'spear', level: 1 },
  { id: 'pike', name: 'Pike', cls: 'infantry', line: 'spear', level: 15 },
  { id: 'musket', name: 'Musket', cls: 'infantry', line: 'spear', level: 24 },
  { id: 'rifle', name: 'Rifle', cls: 'infantry', line: 'spear', level: 32 },
  { id: 'sword', name: 'Sword', cls: 'infantry', line: 'sword', level: 5 },
  { id: 'legion', name: 'Legion', cls: 'infantry', line: 'sword', level: 12 },
  { id: 'motorised', name: 'Motorised infantry', cls: 'infantry', line: 'sword', level: 40 },
  // missile
  { id: 'archer', name: 'Archer', cls: 'missile', line: 'archer', level: 1 },
  { id: 'crossbow', name: 'Crossbow', cls: 'missile', line: 'archer', level: 16 },
  { id: 'missile', name: 'Missile', cls: 'missile', line: 'archer', level: 44 },
  { id: 'catapult', name: 'Catapult', cls: 'missile', line: 'siege', level: 8, siege: true },
  { id: 'cannon', name: 'Cannon', cls: 'missile', line: 'siege', level: 22, siege: true },
  { id: 'artillery', name: 'Artillery', cls: 'missile', line: 'siege', level: 31, siege: true },
  // cavalry
  { id: 'chariot', name: 'Chariot', cls: 'cavalry', line: 'chariot', level: 3 },
  { id: 'knight', name: 'Knight', cls: 'cavalry', line: 'chariot', level: 17 },
  { id: 'tank', name: 'Tank', cls: 'cavalry', line: 'chariot', level: 41, tank: true },
  { id: 'ltHorse', name: 'Lt. horse', cls: 'cavalry', line: 'horse', level: 6 },
  { id: 'hsArcher', name: 'Hs. archer', cls: 'cavalry', line: 'horse', level: 10 },
  { id: 'horseArtillery', name: 'Horse artillery', cls: 'cavalry', line: 'horse', level: 30 },
  // ships
  { id: 'galley', name: 'Galley', cls: 'ship', line: 'galley', level: 1, galley: true },
  { id: 'cruiser', name: 'Cruiser', cls: 'ship', line: 'galley', level: 38 },
  { id: 'shipOfTheLine', name: 'Ship-of-the-line', cls: 'ship', line: 'line', level: 23, shipOfTheLine: true },
  { id: 'battleship', name: 'Battleship', cls: 'ship', line: 'line', level: 39, siege: true },
  // aircraft
  { id: 'fighter', name: 'Fighter', cls: 'aircraft', line: 'air', level: 42 },
  { id: 'bomber', name: 'Bomber', cls: 'aircraft', line: 'air', level: 43, siege: true },
  // common units (Kingdoms expansion, 04.031-04.033)
  { id: 'elephant', name: 'Elephant', cls: 'elephant', line: 'elephant', level: 10 },
  { id: 'nuke', name: 'Nuke', cls: 'nuke', line: 'nuke', level: 46 },
  { id: 'starwars', name: 'Star Wars', cls: 'starwars', line: 'starwars', level: 48 },
]

type Row = [front: number, support: number, move: number]

/** [light, striped, dark] per unit type. Invented; light = regular, dark = veteran (06.036 example). */
const STAT_ROWS: Record<string, [Row, Row, Row]> = {
  spear: [[2, 1, 2], [2, 2, 2], [3, 2, 2]],
  pike: [[3, 2, 2], [3, 3, 2], [4, 3, 2]],
  musket: [[4, 3, 2], [4, 4, 2], [5, 4, 2]],
  rifle: [[5, 4, 3], [5, 5, 3], [6, 5, 3]],
  sword: [[3, 1, 2], [3, 2, 2], [4, 2, 2]],
  legion: [[4, 2, 2], [4, 3, 2], [5, 3, 2]],
  motorised: [[6, 5, 5], [7, 5, 5], [8, 6, 5]],
  archer: [[1, 2, 2], [1, 3, 2], [2, 3, 2]],
  crossbow: [[2, 3, 2], [2, 4, 2], [3, 4, 2]],
  missile: [[7, 6, 4], [8, 6, 4], [9, 7, 4]],
  catapult: [[2, 3, 1], [3, 3, 1], [3, 4, 1]],
  cannon: [[5, 4, 2], [5, 5, 2], [6, 5, 2]],
  artillery: [[7, 6, 2], [8, 6, 3], [8, 7, 3]],
  chariot: [[3, 1, 3], [3, 2, 3], [4, 2, 3]],
  knight: [[4, 2, 4], [5, 3, 4], [6, 3, 4]],
  tank: [[8, 5, 5], [9, 6, 5], [10, 6, 5]],
  ltHorse: [[2, 2, 4], [3, 2, 4], [3, 3, 4]],
  hsArcher: [[3, 2, 4], [3, 3, 4], [4, 3, 4]],
  horseArtillery: [[6, 4, 4], [6, 5, 4], [7, 5, 4]],
  galley: [[2, 1, 3], [2, 2, 3], [3, 2, 3]],
  cruiser: [[6, 4, 6], [7, 5, 6], [8, 5, 6]],
  shipOfTheLine: [[4, 3, 5], [5, 3, 5], [5, 4, 5]],
  battleship: [[8, 6, 6], [9, 6, 6], [10, 7, 6]],
  fighter: [[7, 5, 8], [8, 5, 8], [9, 6, 8]],
  bomber: [[8, 4, 8], [9, 4, 8], [10, 5, 8]],
  elephant: [[5, 3, 2], [5, 3, 2], [5, 3, 2]],
  nuke: [[0, 0, 10], [0, 0, 10], [0, 0, 10]],
  starwars: [[10, 10, 99], [10, 10, 99], [10, 10, 99]],
}

export const STATS: Record<string, Record<Shade, UnitStats>> = Object.fromEntries(
  Object.entries(STAT_ROWS).map(([type, rows]) => [
    type,
    Object.fromEntries(SHADES.map((shade, i) => [shade, { front: rows[i][0], support: rows[i][1], move: rows[i][2] }])) as Record<Shade, UnitStats>,
  ]),
)

/** How many counters of each upgrade line a counter set has. Light: more units; dark: fewer, better (03.007). */
export const COUNTER_MIX: Record<Shade, Record<string, number>> = {
  light: { spear: 8, sword: 5, archer: 4, siege: 2, chariot: 3, horse: 4, galley: 4, line: 2, air: 2 },
  striped: { spear: 6, sword: 5, archer: 3, siege: 3, chariot: 3, horse: 3, galley: 3, line: 3, air: 2 },
  dark: { spear: 5, sword: 4, archer: 3, siege: 3, chariot: 3, horse: 3, galley: 3, line: 3, air: 3 },
}

/** Per-colour tweaks to the mix, so colours differ (e.g. a horse-heavy colour). */
export const COLOUR_MIX_OVERRIDES: Record<string, Partial<Record<string, number>>> = {
  yellow: { horse: 5, galley: 2 },
  blue: { galley: 5, line: 4, horse: 2 },
  brown: { spear: 9, siege: 1 },
  purple: { siege: 4, archer: 2 },
}

/** Common units in the common pool (Kingdoms expansion): 14 counters, elephants backed by nukes or Star Wars (04.031). */
export const COMMON_POOL = { elephant: 14, nuke: 7, starwars: 7 }

/** Kingdom units available for Neutral Kingdoms (Option 10) per line. */
export const KINGDOM_MIX: Record<string, number> = { spear: 20, sword: 15, archer: 12, siege: 8, chariot: 8, horse: 10, galley: 6, line: 6, air: 5 }
