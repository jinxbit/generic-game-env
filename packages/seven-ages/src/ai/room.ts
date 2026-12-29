// How much room the others still have to grow in a glory category (Lior, 28 Dec
// 2026: "the capacity to build additional temples can be easily checked for each
// empire", and "Yes" to asking the same for areas and the other categories).
//
// It is read off the board: free areas its spare units could step into, cities
// it could build up, areas without a temple, income to spare. In 60 of its own
// games of five players (28 Dec 2026) that told far more than an average: an
// empire with nowhere to build a temple gained 0.02 of them a turn and one with
// a place 0.46, however many it had; one with no free area in reach gained 0.5
// areas in three turns, one with six 4.4. The numbers below are from there.

import type { Ctx } from '../engine/context.ts'
import { improvedValue } from '../engine/civilise.ts'
import { countsAsArea } from '../engine/harvest.ts'
import { inRegion } from '../engine/map.ts'
import { areaIncome, productionOutlook } from '../engine/production.ts'
import { areasOf, ix, landAreasOf } from '../engine/query.ts'
import type { AreaId, Empire, GloryCategory } from '../types.ts'
import { Reach } from './reach.ts'

/** What everybody could grow by in one position; it is asked once for each. The context must have its units sorted by area. */
export class Room {
  private readonly ctx: Ctx
  private readonly reach = new Reach()
  private readonly known = new Map<string, number>()

  constructor(ctx: Ctx) {
    this.ctx = ctx
  }

  private once(key: string, find: () => number): number {
    let n = this.known.get(key)
    if (n === undefined) this.known.set(key, (n = find()))
    return n
  }

  /** What an empire is likely to add to its value in a category in this many turns. */
  growth(e: Empire, c: GloryCategory, turns: number): number {
    if (turns <= 0) return 0
    switch (c.kind) {
      case 'areas':
      case 'nonEuropean':
        // Most of what is free next to it is taken in the first turns.
        return 0.1 * turns + 0.65 * (1 - 0.4 ** turns) * this.once(`${e.id}|${c.kind}|${c.areaKind ?? ''}|${c.region ?? ''}`, () => this.freeAreas(e, c))
      case 'cities':
        return 0.1 * turns + Math.min(0.35 * turns, this.once(`${e.id}|cities`, () => landAreasOf(this.ctx, e.id).filter((a) => !this.ctx.g.areas[a].disordered && improvedValue(this.ctx, e, this.ctx.g.areas[a].city, false, a) > this.ctx.g.areas[a].city).length))
      case 'landUnits':
        return turns * (0.1 + 0.04 * this.spare(e))
      case 'money':
        return turns * 0.11 * this.spare(e)
      case 'ships':
      case 'cavalry':
      case 'artefacts':
        return 0.15 * turns
      default:
        // Progress moves on by itself, and holy sites don't.
        return 0
    }
  }

  private readonly sites = new Map<string, number[]>()

  /** The same for what its temples count for: the best of its areas without one come first. */
  temples(e: Empire, turns: number): number {
    let worth = this.sites.get(e.id)
    if (!worth) {
      const sites = landAreasOf(this.ctx, e.id).filter((a) => !this.ctx.g.areas[a].temple && !this.ctx.g.areas[a].disordered)
      // A temple halves the income it then counts by.
      this.sites.set(e.id, (worth = sites.map((a) => areaIncome(this.ctx, e, a) / 2).sort((a, b) => b - a)))
    }
    let [n, left] = [0, 0.46 * turns]
    for (const income of worth) {
      if (left <= 0) break
      n += income * Math.min(1, left--)
    }
    return n
  }

  private spare(e: Empire): number {
    return this.once(`${e.id}|spare`, () => {
      const { income, upkeep } = productionOutlook(this.ctx, e)
      return Math.max(0, income.total - upkeep)
    })
  }

  private freeAreas(e: Empire, c: GloryCategory): number {
    const m = ix(this.ctx)
    const { europe } = this.ctx.g.map
    const counts = (a: AreaId): boolean => {
      const land = m.area.get(a)!.kind === 'land'
      if ((c.areaKind === 'land' && !land) || (c.areaKind === 'sea' && land) || !countsAsArea(this.ctx, e, a)) return false
      return c.kind === 'nonEuropean' ? !(europe && inRegion(m, a, europe)) : inRegion(m, a, c.region ?? 'world')
    }
    return this.reach.within(this.ctx, e, areasOf(this.ctx, e.id), (a) => (counts(a) ? 1 : 0)).length
  }
}
