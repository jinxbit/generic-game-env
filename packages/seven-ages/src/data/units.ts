// Units: types, their stats, and the counter mixes of the 21 counter sets.
//
// Transcribed from the 7 Ages CE VASSAL module (v1.0.8, buildFile.xml and
// the counter images): the counter values are printed as front+support,
// and the mix is the number of counters of each kind per counter set.
//   - 7 colours x 3 shades (light, striped, dark) = 21 counter sets, one
//     empire per set at a time (03.002). A player's dedicated colour gives
//     them all three shades (00.011).
//   - Stats depend on the unit type and the SHADE, and repeat across
//     colours: a dark rifle is the same in every colour. So stats are one
//     table, `STATS[type][shade]`. Dark counters are the strongest, striped
//     ones have +1 support (or +1 front for missile units) over dark, light
//     ones are 1 weaker than dark.
//   - Colours differ in their MIX: "some have more units while others have
//     better quality units" (03.007). That's `COUNTER_MIX[shade]`: the CE
//     counter manifest has the same mix for every colour. Two sets were
//     transcribed one counter short (`COLOUR_MIX_OVERRIDES`), which counts
//     only before rules version 37 (RULES.md AMBIG-47).
//   - Each counter is double-sided (rules, Modernising): spear/rifle,
//     sword/motorised, archer/cannon, catapult/artillery, chariot/knight,
//     lt horse/tank, hs archer/horse artillery, galley/cruiser,
//     ship-of-the-line/battleship, fighter/bomber. `line` names the counter;
//     the pool is counted per line, and a unit modernises (or downgrades) to
//     the other side of its counter.
//   - Siege units (06.037): artillery, battleship, bomber, cannon, catapult.
//
// Data gap: the module's elephants come in several strengths (2+1, 3+1,
// 3+2, 4+2, 5+2, some named after their area); the engine has one elephant
// type at 3+2 until area-specific elephants are modelled.
//
// To add a unit type: add it to UNIT_TYPES, give it a row in STATS and (if
// it is a new counter) a count in COUNTER_MIX. A fan expansion can add
// types and stats the same way through its `units` field (expansions.ts).

import type { Shade, UnitStats, UnitType } from '../types.ts'

export const COLOURS = ['red', 'orange', 'brown', 'blue', 'green', 'grey', 'purple'] as const
export const SHADES: Shade[] = ['light', 'striped', 'dark']

/** Display colours for the view (the module's counter colours: e.g. red = Red / Red-Pink / Pink). `striped` only stands for the stripes, which the view draws in light and dark (view/counterStripes.tsx). */
export const COLOUR_HEX: Record<string, Record<Shade, string>> = {
  red: { light: '#f9a8d4', striped: '#e11d48', dark: '#b91c1c' },
  orange: { light: '#fde047', striped: '#f59e0b', dark: '#ea580c' },
  brown: { light: '#d6b48c', striped: '#a16207', dark: '#78350f' },
  blue: { light: '#93c5fd', striped: '#3b82f6', dark: '#1e3a8a' },
  green: { light: '#86efac', striped: '#22c55e', dark: '#14532d' },
  grey: { light: '#d1d5db', striped: '#9ca3af', dark: '#4b5563' },
  purple: { light: '#d8b4fe', striped: '#a855f7', dark: '#581c87' },
  kingdom: { light: '#111827', striped: '#111827', dark: '#111827' },
}

export function counterSetId(colour: string, shade: Shade): string {
  return `${colour}-${shade}`
}

/** The same few sets are asked about for every unit counted, so each is read once. */
const PARSED = new Map<string, Readonly<{ colour: string; shade: Shade }>>()

export function parseCounterSet(set: string): Readonly<{ colour: string; shade: Shade }> {
  let known = PARSED.get(set)
  if (!known) {
    const [colour, shade] = set.split('-')
    PARSED.set(set, (known = { colour, shade: (SHADES as string[]).includes(shade) ? (shade as Shade) : 'striped' }))
  }
  return known
}

export const UNIT_TYPES: UnitType[] = [
  // infantry
  { id: 'spear', name: 'Spear', cls: 'infantry', line: 'spear', level: 1 },
  { id: 'rifle', name: 'Rifle', cls: 'infantry', line: 'spear', level: 28 },
  { id: 'sword', name: 'Sword', cls: 'infantry', line: 'sword', level: 12 },
  { id: 'motorised', name: 'Motorised infantry', cls: 'infantry', line: 'sword', level: 40 },
  // missile
  { id: 'archer', name: 'Archer', cls: 'missile', line: 'archer', level: 1 },
  { id: 'cannon', name: 'Cannon', cls: 'missile', line: 'archer', level: 25, siege: true },
  { id: 'catapult', name: 'Catapult', cls: 'missile', line: 'catapult', level: 11, siege: true },
  { id: 'artillery', name: 'Artillery', cls: 'missile', line: 'catapult', level: 31, siege: true },
  // cavalry
  { id: 'chariot', name: 'Chariot', cls: 'cavalry', line: 'chariot', level: 3 },
  { id: 'knight', name: 'Knight', cls: 'cavalry', line: 'chariot', level: 17 },
  { id: 'ltHorse', name: 'Lt. horse', cls: 'cavalry', line: 'ltHorse', level: 6 },
  { id: 'tank', name: 'Tank', cls: 'cavalry', line: 'ltHorse', level: 43, tank: true },
  { id: 'hsArcher', name: 'Hs. archer', cls: 'cavalry', line: 'hsArcher', level: 8 },
  { id: 'horseArtillery', name: 'Horse artillery', cls: 'cavalry', line: 'hsArcher', level: 34 },
  // ships
  { id: 'galley', name: 'Galley', cls: 'ship', line: 'galley', level: 4, galley: true },
  { id: 'cruiser', name: 'Cruiser', cls: 'ship', line: 'galley', level: 36 },
  { id: 'shipOfTheLine', name: 'Ship-of-the-line', cls: 'ship', line: 'shipOfTheLine', level: 23, shipOfTheLine: true },
  { id: 'battleship', name: 'Battleship', cls: 'ship', line: 'shipOfTheLine', level: 39, siege: true },
  // aircraft
  { id: 'fighter', name: 'Fighter', cls: 'aircraft', line: 'fighter', level: 44 },
  { id: 'bomber', name: 'Bomber', cls: 'aircraft', line: 'fighter', level: 46, siege: true },
  // common units (04.031-04.033): black counters
  { id: 'elephant', name: 'Elephant', cls: 'elephant', line: 'elephant', level: 10 },
  { id: 'nuke', name: 'Nuke', cls: 'nuke', line: 'nuke', level: 47 },
  { id: 'starwars', name: 'Star Wars', cls: 'starwars', line: 'starwars', level: 49 },
]

type Row = [front: number, support: number, move: number]

/** [light, striped, dark] per unit type, front+support as printed on the counters; move from the counters too. */
const STAT_ROWS: Record<string, [Row, Row, Row]> = {
  spear: [[1, 2, 2], [2, 3, 2], [2, 2, 2]],
  sword: [[3, 1, 2], [4, 2, 2], [4, 1, 2]],
  rifle: [[5, 3, 2], [6, 4, 2], [6, 3, 2]],
  motorised: [[6, 4, 3], [7, 5, 3], [7, 4, 3]],
  archer: [[0, 3, 2], [1, 4, 2], [0, 4, 2]],
  catapult: [[1, 4, 2], [2, 5, 2], [1, 5, 2]],
  cannon: [[2, 5, 2], [3, 6, 2], [2, 6, 2]],
  artillery: [[3, 7, 2], [4, 8, 2], [3, 8, 2]],
  chariot: [[2, 1, 3], [3, 2, 3], [3, 1, 3]],
  ltHorse: [[3, 2, 3], [4, 3, 3], [4, 2, 3]],
  hsArcher: [[2, 4, 3], [3, 5, 3], [2, 5, 3]],
  knight: [[5, 4, 3], [6, 5, 3], [6, 4, 3]],
  horseArtillery: [[4, 6, 3], [5, 7, 3], [4, 7, 3]],
  tank: [[7, 5, 4], [8, 6, 4], [8, 5, 4]],
  galley: [[2, 1, 3], [3, 2, 3], [3, 1, 3]],
  shipOfTheLine: [[4, 2, 4], [5, 3, 4], [5, 2, 4]],
  cruiser: [[6, 5, 5], [7, 6, 5], [7, 5, 5]],
  battleship: [[8, 6, 6], [9, 7, 6], [9, 6, 6]],
  fighter: [[8, 5, 5], [9, 6, 5], [9, 5, 5]],
  bomber: [[6, 8, 7], [7, 9, 7], [6, 9, 7]],
  elephant: [[3, 2, 2], [3, 2, 2], [3, 2, 2]],
  // Nuke: front "U" (unlimited: it destroys, see conflict.ts), -7 glory to its owner.
  nuke: [[0, 0, 9], [0, 0, 9], [0, 0, 9]],
  // Star Wars: move "U" (unlimited).
  starwars: [[9, 9, 99], [9, 9, 99], [9, 9, 99]],
}

export const STATS: Record<string, Record<Shade, UnitStats>> = Object.fromEntries(
  Object.entries(STAT_ROWS).map(([type, rows]) => [
    type,
    Object.fromEntries(SHADES.map((shade, i) => [shade, { front: rows[i][0], support: rows[i][1], move: rows[i][2] }])) as Record<Shade, UnitStats>,
  ]),
)

/** How many counters of each line a counter set has (from the module's counter trays). */
export const COUNTER_MIX: Record<Shade, Record<string, number>> = {
  light: { spear: 6, sword: 5, archer: 3, catapult: 3, chariot: 3, ltHorse: 3, hsArcher: 2, galley: 4, shipOfTheLine: 4, fighter: 4 },
  striped: { spear: 5, sword: 4, archer: 2, catapult: 2, chariot: 3, ltHorse: 2, hsArcher: 2, galley: 5, shipOfTheLine: 4, fighter: 3 },
  dark: { spear: 5, sword: 5, archer: 3, catapult: 2, chariot: 3, ltHorse: 3, hsArcher: 3, galley: 4, shipOfTheLine: 3, fighter: 3 },
}

/** Two counter sets (colour-shade) that were a counter short before rules version 37 (`GameData.manifestUnits`). */
export const COLOUR_MIX_OVERRIDES: Record<string, Partial<Record<string, number>>> = {
  'red-light': { spear: 5 },
  'brown-light': { ltHorse: 2 },
}

/**
 * Common units in the common pool (black counters, 04.031). Countersheet 8 of
 * the CE counter manifest has 14 common counters: every one an elephant, 7 of
 * them nukes and 7 Star Wars on the back (elephants leave the game at age 7,
 * long before either can be built). The count once read 13 elephants (Lior
 * 2026-12-20: "the missing common unit" is a bug). Raising a limit replays
 * every old log unchanged, so it needs no rules version.
 */
export const COMMON_POOL = { elephant: 14, nuke: 7, starwars: 7 }

/**
 * Kingdom units available for Neutral Kingdoms (Option 10) per line: the
 * black countersheet 8, "Ancient & King.", of the CE counter manifest (Lior
 * 2026-12-20). From rules version 20 they are the limit (RULES.md AMBIG-32).
 */
export const KINGDOM_MIX: Record<string, number> = { spear: 16, sword: 12, archer: 8, catapult: 8, chariot: 8, ltHorse: 7, hsArcher: 7, galley: 9, shipOfTheLine: 8, fighter: 7 }
