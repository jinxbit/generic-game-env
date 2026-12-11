// Which empires an empire is asked to rate (stances.ts, view/table/Stances.tsx):
// only those it could meet (Lior, 11 Dec 2026): within Range of each other
// either way (05.002, the engine's own count), or within one move of the
// fastest unit either empire has that can get there — land units over land
// only, ships over water and into coastal land, and across oceans only with
// Rutters or a Ship of the Line or better (canCountIntoOcean), aircraft
// anywhere. A unit's type the viewer can't see (another player's hidden
// counter) is skipped.
//
// The view's only; never read by the rules.

import { contextFor, type GameState } from './rules.ts'
import { landCost } from './engine/manoeuvre.ts'
import { isLand, isOcean } from './engine/map.ts'
import { areasOf, canCountIntoOcean, HIDDEN_UNIT, inRangeOfEmpire, ix, statsOf, UNIT_TYPE, unitsOf } from './engine/query.ts'
import type { Ctx } from './engine/context.ts'
import type { AreaId, Empire, EmpireId } from './types.ts'

/** The areas any of the empire's units could reach in one move (by full movement points). */
function unitReach(ctx: Ctx, e: Empire): Set<AreaId> {
  const m = ix(ctx)
  const oceans = canCountIntoOcean(ctx, e)
  const out = new Set<AreaId>()
  for (const u of unitsOf(ctx, e.id)) {
    if (u.type === HIDDEN_UNIT || !UNIT_TYPE[u.type]) continue
    const cls = UNIT_TYPE[u.type].cls
    const mp = statsOf(u).move
    // Cheapest cost to each area, from the unit's area.
    const best = new Map<AreaId, number>([[u.area, 0]])
    let frontier = [u.area]
    while (frontier.length) {
      const next: AreaId[] = []
      for (const a of frontier) {
        for (const n of m.neighbours.get(a) ?? []) {
          let cost: number
          if (cls === 'aircraft') cost = 1
          else if (cls === 'ship') {
            if (isLand(m, n) && !m.coastal.has(n)) continue
            if (isOcean(m, n) && !oceans) continue
            cost = 1
          } else {
            if (!isLand(m, n)) continue
            cost = landCost(ctx, e, n, false)
          }
          const total = best.get(a)! + cost
          if (total > mp || total >= (best.get(n) ?? Infinity)) continue
          best.set(n, total)
          // A ship stops at a coast: it can't sail on over land.
          if (!(cls === 'ship' && isLand(m, n))) next.push(n)
        }
      }
      frontier = next
    }
    for (const a of best.keys()) out.add(a)
  }
  return out
}

/** The empires `holder` could meet: by Range either way, or one move of either side's fastest unit that can get there. */
export function stanceReach(state: GameState, holder: EmpireId, candidates: EmpireId[]): EmpireId[] {
  const ctx = contextFor(state, null)
  const g = state.game
  const e = g.empires[holder]
  if (!e) return []
  const safe = <T>(f: () => T, fallback: T): T => {
    try {
      return f()
    } catch {
      return fallback
    }
  }
  const mine = safe(() => unitReach(ctx, e), new Set<AreaId>())
  const myAreas = new Set(safe(() => areasOf(ctx, holder), []))
  for (const u of unitsOf(ctx, holder)) myAreas.add(u.area)
  return candidates.filter((t) => {
    const other = g.empires[t]
    if (!other) return false
    if (safe(() => inRangeOfEmpire(ctx, e, t) || inRangeOfEmpire(ctx, other, holder), false)) return true
    const theirAreas = new Set(safe(() => areasOf(ctx, t), []))
    for (const u of unitsOf(ctx, t)) theirAreas.add(u.area)
    if ([...theirAreas].some((a) => mine.has(a))) return true
    const theirs = safe(() => unitReach(ctx, other), new Set<AreaId>())
    return [...myAreas].some((a) => theirs.has(a))
  })
}
