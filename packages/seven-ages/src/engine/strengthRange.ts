// How strong the counters under another player's top counter could be: the
// range the move plan shows for a defender with hidden units (Lior, 24 Dec
// 2026; `previewConflict` in ./conflict.ts). Worked out only from what any
// player at the table may know — the empire's progress level, artefacts and
// card, the terrain, how many counters each kind has, and the top counters on
// the map. The hidden units themselves are never read, whatever the state holds.
//
// The two ends are exact for those kinds: a side's units are worth the front
// of half of them (rounded up) plus the support of the rest, in its best line
// (06.036), so the weakest and the strongest stack are found over every mix.

import { COMMON_POOL, UNIT_TYPES } from '../data/units.ts'
import type { AreaId, Empire, UnitType } from '../types.ts'
import type { Ctx } from './context.ts'
import { isLand } from './map.ts'
import { ageOfEmpire, areasOf, inStartingAge, ix, poolSize, specialsOf, stackOf, typeProblems } from './query.ts'

export interface Worth {
  front: number
  support: number
}

/** A kind of unit that could be hidden: what it is worth here, and the counters (its `line`) it is taken from. */
export interface Candidate extends Worth {
  line: string
}

const isCommon = (t: UnitType) => t.cls === 'elephant' || t.cls === 'starwars' || t.cls === 'nuke'

/**
 * The kinds an empire could have hidden in an area: those its progress lets it
 * build now, the older ones included, that can stand there. Nukes are left
 * out — they have no strength, they end the battle (06.045). What it may once
 * have built at a higher level, or been given, isn't known and isn't counted.
 */
export function hiddenKinds(ctx: Ctx, e: Empire, area: AreaId): UnitType[] {
  const m = ix(ctx)
  const land = isLand(m, area)
  return UNIT_TYPES.filter((t) => {
    if (t.cls === 'nuke') return false
    if (t.cls === 'ship' ? land && !m.coastal.has(area) : !land && t.cls !== 'aircraft' && t.cls !== 'starwars') return false
    if (isCommon(t)) {
      if (!ctx.opts.kingdomsUnits || e.level < t.level) return false
      return t.cls !== 'elephant' || (!Object.values(ctx.g.empires).some((x) => ageOfEmpire(x) >= 7) && areasOf(ctx, e.id).some((a) => m.area.get(a)!.resources?.includes('elephant')))
    }
    if ((t.cls === 'cavalry' && e.noCavalry) || (t.cls === 'ship' && e.noShips)) return false
    if (specialsOf(ctx, e).noInitial?.includes(t.cls) && inStartingAge(e)) return false
    return typeProblems(ctx, e, t).never === null
  })
}

/** How many counters of each line could still be hidden: the counter set's, less those showing on top of the empire's stacks. */
export function hiddenCounters(ctx: Ctx, e: Empire): (line: string) => number {
  const shown: Record<string, number> = {}
  for (const area of new Set(Object.values(ctx.g.units).filter((u) => u.empireId === e.id).map((u) => u.area))) {
    const top = stackOf(ctx.g, area, e.id)[0]
    const line = top && UNIT_TYPES.find((t) => t.id === top.type)?.line
    if (line) shown[line] = (shown[line] ?? 0) + 1
  }
  return (line) => Math.max(0, ((COMMON_POOL as Record<string, number>)[line] ?? poolSize(ctx.g, e.counterSet, line)) - (shown[line] ?? 0))
}

/**
 * The least and the most a stack can be worth in its best line: `known` units
 * and `n` more taken from `kinds`. At full front: whether foot units meet only
 * cavalry and aircraft can't be certain with units hidden, so that is a
 * reminder beside the range (`previewConflict`).
 */
export function strengthRange(known: Candidate[], kinds: Candidate[], left: (line: string) => number, n: number): { low: number; high: number } | null {
  // Counter limits that can't hold the stack are wrong about it (units it was given): leave them out.
  const room = [...new Set(kinds.map((k) => k.line))].reduce((sum, l) => sum + left(l), 0)
  return kinds.length ? ends(known, kinds, room >= n ? left : () => n, n) : null
}

function ends(known: Candidate[], kinds: Candidate[], cap: (line: string) => number, n: number): { low: number; high: number } | null {
  const lines = [...new Set(kinds.map((k) => k.line))].map((line) => ({ of: kinds.filter((k) => k.line === line), max: Math.min(n, cap(line)) }))
  if (lines.reduce((sum, l) => sum + l.max, 0) < n) return null
  const total = known.length + n
  const fronts = Math.ceil(total / 2)
  // The best line is worth every support plus the `fronts` biggest gains (front − support), which is the least, over a
  // threshold t, of fronts × t plus each unit's support + max(0, gain − t): for one t, the cheapest units are the weakest stack.
  let low = Infinity
  for (const t of [...known, ...kinds].map((u) => u.front - u.support)) {
    const cost = (u: Worth) => u.support + Math.max(0, u.front - u.support - t)
    const cheap = lines.flatMap((l) => Array<number>(l.max).fill(Math.min(...l.of.map(cost)))).sort((a, b) => a - b).slice(0, n)
    low = Math.min(low, fronts * t + known.reduce((sum, u) => sum + cost(u), 0) + cheap.reduce((sum, x) => sum + x, 0))
  }
  // The strongest: the best way to fill the front line and the support, line of counters by line of counters.
  const width = total - fronts
  let best = new Map<string, number>([['0,0', 0]])
  const fill = (front: number, support: number, least: number, most: number) => {
    const next = new Map<string, number>()
    for (const [key, value] of best) {
      const [f, s] = key.split(',').map(Number)
      for (let a = 0; a <= most && f + a <= fronts; a++)
        for (let b = Math.max(0, least - a); a + b <= most && s + b <= width; b++) {
          const k = `${f + a},${s + b}`
          next.set(k, Math.max(next.get(k) ?? -Infinity, value + a * front + b * support))
        }
    }
    best = next
  }
  for (const u of known) fill(u.front, u.support, 1, 1)
  for (const l of lines) fill(Math.max(...l.of.map((u) => u.front)), Math.max(...l.of.map((u) => u.support)), 0, l.max)
  return { low, high: best.get(`${fronts},${width}`)! }
}
