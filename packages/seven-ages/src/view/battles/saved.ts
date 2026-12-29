// What the practice page remembers in this browser: the battle being fought,
// what was asked for, and how the battles so far ended. A phone reloads a page
// left for another app, and the battle must still be there.

import type { LoggedAction } from '@game-platform/sdk'
import { ERAS, type Era, type Recipe, type Side } from '../../battles/make.ts'

/** What the next battle should be. */
export interface Wanted {
  side: Side | 'either'
  era: Era
}

export interface Tally {
  won: number
  lost: number
  /** Both armies destroyed. */
  nobody: number
}

export interface Saved {
  wanted: Wanted
  tally: Tally
  battle: { recipe: Recipe; moves: LoggedAction[]; /** Fought before: it doesn't count again. */ again: boolean } | null
}

export const NOTHING_YET: Saved = { wanted: { side: 'either', era: 'any' }, tally: { won: 0, lost: 0, nobody: 0 }, battle: null }
export const SAVED_KEY = 'seven-ages:battles'

export function load(): Saved {
  try {
    const x = JSON.parse(localStorage.getItem(SAVED_KEY) ?? 'null') as Partial<Saved> | null
    if (!x) return NOTHING_YET
    const wanted = { ...NOTHING_YET.wanted, ...x.wanted }
    return { wanted: Object.hasOwn(ERAS, wanted.era) ? wanted : NOTHING_YET.wanted, tally: { ...NOTHING_YET.tally, ...x.tally }, battle: x.battle ?? null }
  } catch {
    return NOTHING_YET
  }
}

export function save(x: Saved): void {
  try {
    localStorage.setItem(SAVED_KEY, JSON.stringify(x))
  } catch {
    // Storage blocked or full: the battle lasts as long as the page.
  }
}
