// The Progress track and the charts printed under it on the map: ages, Dark
// ages, maximum city values and unit costs. The real map wasn't supplied, so
// the dark spaces and costs here are PLACEHOLDERS (RULES.md AMBIG-1) — edit
// them to match the printed track. Nothing else in the engine hard-codes
// these numbers.

import type { UnitClass } from '../types.ts'

/** Levels per age; 7 ages of 7 levels (Terms of play: Age). */
export const LEVELS_PER_AGE = 7
export const LAST_LEVEL = 49
/** A marker beyond level 49 sits here: still age 7, never goes back (05.014). */
export const BEYOND = 50

/** The age a progress level is in (1-7). */
export function ageOf(level: number): number {
  if (level >= LAST_LEVEL) return 7
  return Math.max(1, Math.ceil(level / LEVELS_PER_AGE))
}

/** Left-most level of an age (03.006). */
export function firstLevelOf(age: number): number {
  return (age - 1) * LEVELS_PER_AGE + 1
}

/**
 * Dark age spaces (10.002) — PLACEHOLDER. Age 4 has none (rules index issue
 * #15 reasons from that).
 */
export const DARK_LEVELS: number[] = [6, 7, 12, 13, 14, 19, 20, 33, 34]

export function isDark(level: number): boolean {
  return DARK_LEVELS.includes(level)
}

/** Maximum city value an empire may build to in an age (08.044) — also the capital set-up value (03.016). */
export function maxCityValue(age: number): number {
  if (age >= 7) return 7
  if (age >= 4) return 5
  if (age >= 2) return 3
  return 1
}

/** City steps: 1 → 3 → 5 → 7 (08.043). */
export function nextCityValue(value: number): number {
  if (value <= 0) return 1
  if (value === 1) return 3
  if (value === 3) return 5
  return 7
}

export function previousCityValue(value: number): number {
  if (value >= 7) return 5
  if (value >= 5) return 3
  if (value >= 3) return 1
  return 0
}

/** Unit costs printed under the Progress track (04.024) — PLACEHOLDER values. */
export const UNIT_COST: Record<UnitClass, number> = {
  infantry: 2,
  cavalry: 3,
  missile: 3,
  ship: 4,
  aircraft: 6,
  elephant: 4,
  nuke: 10,
  starwars: 10,
}

export const FORT_COST = 5
export const GLORY_COST = 50
export const GLORY_COST_RENAISSANCE = 30
export const MONEY_CAP = 199
export const DISORDER_MIN_COST = 5
export const HOCK_PRICE = 5
/** Glory for being the first to pass level 49 (12.001). */
export const END_GLORY = 7
/** Ship-of-the-line level (06.014 / Rutters, 04.040). */
export const SHIP_OF_THE_LINE_LEVEL = 23
