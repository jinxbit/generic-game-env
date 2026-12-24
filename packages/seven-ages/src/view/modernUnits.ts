// Which units a build offers when both sides of a counter are within reach
// (Lior, 24 Dec 2026: "suggest only the modern of each counter type").
//
// Counters are double-sided (data/units.ts `line`): spear/rifle,
// archer/cannon, galley/cruiser… Once the modern side can be built, the older
// one is left out of the build panel and the Production card. It stays when it
// is still worth choosing:
//   - it is stronger in some printed value (the fighter's front beats the
//     bomber's, so both stay);
//   - it costs less (an empire's special can price chariots under knights);
//   - it can be built now and the modern side can't.
// Only what is offered: the rules still take the older side.

import { STATS } from '../data/units.ts'
import { isDowngrade, UNIT_TYPE } from '../engine/query.ts'

/** Whether `modern` is the newer side of `old`'s counter and at least as good in every printed value (each shade shifts both sides alike, so one shade settles it). */
export function outdates(modern: string, old: string): boolean {
  if (UNIT_TYPE[modern]?.line !== UNIT_TYPE[old]?.line || !isDowngrade(modern, old)) return false
  const [m, o] = [STATS[modern]?.dark, STATS[old]?.dark]
  return Boolean(m && o) && m.front >= o.front && m.support >= o.support && m.move >= o.move
}

/** `builds` without the older units a modern one in the same list replaces; `can` says whether one can be built now. */
export function modernOnly<T extends { id: string; cost: number }>(builds: T[], can: (b: T) => boolean): T[] {
  return builds.filter((old) => !builds.some((b) => outdates(b.id, old.id) && b.cost <= old.cost && (can(b) || !can(old))))
}
