// What an empire's units are good for (Lior, 28 Dec 2026: "The value of units is
// dynamic. If the empire is on max glory and has no security issues, units are
// useless and can even be a liability, since they cost money to maintain. This
// means that there is no one number for the value of units"; "competition may
// force to buy more units, and security of the homeland may want to have units
// as well").
//
// The unit that holds an area is paid for by the area. One to spare is worth
// what it could still bring: the jobs below, best first, each taking some units.
// Past the last job a unit is only its upkeep. Their number comes from the
// position alone:
//
//   - areas that would raise one of the card's categories, further off than a
//     spare unit's next step (that step is counted by ./reach.ts) or held by a
//     rival it would take several to beat;
//   - the same against what rivals are likely to have in a few turns (./room.ts),
//     so that a place with a rival close behind asks for more, and a safe or a
//     hopeless one for nothing;
//   - free land for its income, which is little.
//
// What units guard is counted where the danger is (./goals/security.ts), the
// homeland and the capital also against rivals not yet strong enough.

import type { Ctx } from '../engine/context.ts'
import { countsAsArea, resourceCounts } from '../engine/harvest.ts'
import { inRegion } from '../engine/map.ts'
import { ix, statsOf } from '../engine/query.ts'
import type { AreaId, Empire, EmpireId, GloryCategory, PlayerId } from '../types.ts'
import type { Room } from './room.ts'

export interface Job {
  what: 'areas' | 'rivals' | 'keep' | 'land'
  /** Units it takes, and what each is worth, in glory, its chance counted. */
  units: number
  each: number
  areas: AreaId[]
  category?: GloryCategory
}

/** Turns ahead that rivals are taken to have grown. */
const SOON = 3
/** The chance that an area nobody holds is still to be had by the number of marches to it: in 56 of its own games (28 Dec 2026) half the plans one turn off worked, 30% at two, 14% at three. */
const STILL_FREE = [0, 0.7, 0.5, 0.3]
/** The chance that enough units to beat the defenders bring an area in: they may be reinforced, and the units are needed elsewhere. */
const FOUGHT = 0.4
/** The most units one job asks for. */
const MOST = 8

/** One area it could go for: how many units, how likely. */
interface Aim { area: AreaId; units: number; chance: number; rival?: EmpireId }

export interface Contest {
  category: GloryCategory
  value: number
  rivals: { empire: Empire; value: number }[]
}

/** What a value among rivals' in a category of so many places is worth. */
type Worth = (value: number, rivals: number[], places: number) => number

const UNIT_KINDS: GloryCategory['kind'][] = ['ships', 'cavalry', 'landUnits']

/** Whether an area counts in a category, were it the empire's and in order. */
export function counts(ctx: Ctx, e: Empire, c: GloryCategory, a: AreaId): boolean {
  const m = ix(ctx)
  if (c.kind === 'homeland') return a === e.homeland
  if (c.kind === 'resource') return resourceCounts(ctx, e, c.resource!, a)
  if (c.kind !== 'areas' && c.kind !== 'nonEuropean') return false
  const land = m.area.get(a)!.kind === 'land'
  if ((c.areaKind === 'land' && !land) || (c.areaKind === 'sea' && land) || !countsAsArea(ctx, e, a)) return false
  const { europe } = ctx.g.map
  return c.kind === 'nonEuropean' ? !(europe && inRegion(m, a, europe)) : inRegion(m, a, c.region ?? 'world')
}

/** The areas around an empire: free ones up to three marches off, and those of others at its border. `defence`: what holds an area. */
function aimsOf(ctx: Ctx, e: Empire, me: PlayerId, front: number, defence: (a: AreaId, who: EmpireId) => number): Aim[] {
  const m = ix(ctx)
  const land = (a: AreaId) => m.area.get(a)!.kind === 'land'
  const ships = Object.values(ctx.g.units).some((u) => u.empireId === e.id && m.area.get(u.area)?.kind !== 'land')
  const own = [...(ctx.unitsByArea ?? new Map())].filter(([, us]) => us.some((u: { empireId: string }) => u.empireId === e.id)).map(([a]) => a as AreaId)
  const seen = new Set(own)
  const aims: Aim[] = []
  let edge = own
  for (let step = 1; step <= 3; step++) {
    const next: AreaId[] = []
    for (const from of edge) {
      for (const a of m.neighbours.get(from) ?? []) {
        if (seen.has(a) || (!land(a) && !ships)) continue
        seen.add(a)
        const there = ctx.unitsByArea?.get(a) ?? []
        const holder = ctx.g.areas[a]?.heldBy ?? there[0]?.empireId
        if (!holder && !there.length) {
          aims.push({ area: a, units: 1, chance: STILL_FREE[step] })
          next.push(a)
        } else if (step === 1 && holder && holder !== 'kingdom' && ctx.g.empires[holder] && ctx.g.empires[holder].owner !== me) {
          const units = Math.max(1, Math.ceil((defence(a, holder) + 2) / Math.max(1, front)))
          if (units <= MOST) aims.push({ area: a, units, chance: FOUGHT, rival: holder })
        }
      }
    }
    edge = next
  }
  return aims
}

/**
 * What the player's empire could use units for, the best first. `contests`: its card's categories with everybody's values; `worth`: what a value among
 * rivals' is worth, as the moves are judged by, and `atHarvest` a glory at each Harvest. `next`: the free areas its spare units could already step into, which are counted by themselves.
 * `land`: what one more area of land is worth without scoring.
 */
export function jobsOf(ctx: Ctx, e: Empire, me: PlayerId, contests: Contest[], worth: Worth, atHarvest: number, room: Room, next: ReadonlySet<AreaId>, defence: (a: AreaId, who: EmpireId) => number, land: number): Job[] {
  const own = Object.values(ctx.g.units).filter((u) => u.empireId === e.id)
  const front = own.length ? own.reduce((n, u) => n + (statsOf(u).front + statsOf(u).support) / 2, 0) / own.length : 1
  const aims = aimsOf(ctx, e, me, front, defence).filter((x) => !next.has(x.area))
  const jobs: Job[] = []
  const grown = (c: Contest) => c.rivals.map((r) => r.value + (r.value > 0 ? room.growth(r.empire, c.category, SOON) : 0))
  for (const c of contests) {
    const { category, value } = c
    const places = category.n ?? 1
    const now = c.rivals.map((r) => r.value)
    const soon = grown(c)
    if (UNIT_KINDS.includes(category.kind)) {
      // More of them count by themselves; what isn't seen yet is that the others go on building.
      let best = { units: 0, each: 0 }
      for (let k = 1; k <= MOST; k++) {
        const more = worth(value + k, soon, places) - worth(value, soon, places) - (worth(value + k, now, places) - worth(value, now, places))
        if (more / k > best.each) best = { units: k, each: more / k }
      }
      if (best.units) jobs.push({ what: 'keep', ...best, areas: [], category })
      continue
    }
    const wanted = aims.filter((x) => counts(ctx, e, category, x.area)).sort((a, b) => b.chance / b.units - a.chance / a.units)
    let best: Job | null = null
    let [units, chance] = [0, 0]
    wanted.slice(0, MOST).forEach((x, i) => {
      units += x.units
      chance += x.chance
      const k = i + 1
      const gain = category.kind === 'homeland' ? 2 * atHarvest : category.kind === 'resource' ? k * atHarvest : worth(value + k, soon, places) - worth(value, soon, places)
      const each = (gain * chance) / k / units
      if (units <= MOST && each > (best?.each ?? 0)) best = { what: wanted.slice(0, k).some((y) => y.rival) ? 'rivals' : 'areas', units, each, areas: wanted.slice(0, k).map((y) => y.area), category }
    })
    if (best) jobs.push(best)
  }
  // The same areas may serve two categories: one march, both paid.
  const merged: Job[] = []
  for (const job of jobs.sort((a, b) => b.each - a.each)) {
    const same = job.areas.length ? merged.find((x) => x.areas.length && job.areas.every((a) => x.areas.includes(a))) : undefined
    if (same) same.each += (job.each * job.units) / same.units
    else merged.push({ ...job })
  }
  const used = new Set(merged.flatMap((x) => x.areas))
  const free = aims.filter((x) => !x.rival && !used.has(x.area) && ix(ctx).area.get(x.area)!.kind === 'land')
  if (free.length) merged.push({ what: 'land', units: Math.min(MOST, free.length), each: land, areas: free.slice(0, MOST).map((x) => x.area) })
  return merged.sort((a, b) => b.each - a.each)
}

/** Units that only hold an area, and are paid for by it: one in each. */
export const holders = (ctx: Ctx, id: EmpireId): number => new Set(Object.values(ctx.g.units).filter((u) => u.empireId === id).map((u) => u.area)).size

/** What `spare` units are worth, each doing the best job left. */
export function worthOf(jobs: readonly Job[], spare: number): number {
  let [n, left] = [0, spare]
  for (const job of jobs) {
    if (left <= 0) break
    const here = Math.min(left, job.units)
    n += here * job.each
    left -= here
  }
  return n
}

