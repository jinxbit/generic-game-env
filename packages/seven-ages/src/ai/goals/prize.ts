// What an empire would have if it took an area, or changed something else: tried
// on a copy of the position, asked, and put back. What a rival would gain by an
// attack (./desire.ts) and what the player's own empires could gain
// (./opportunities.ts) are both read from it.

import { areasToTry, type Ctx } from '../../engine/context.ts'
import { areaIncome, waterIncome } from '../../engine/production.ts'
import { ix } from '../../engine/query.ts'
import type { AreaId, AreaState, Empire, EmpireId, Unit, UnitId } from '../../types.ts'

export class Trial {
  /** The position being tried; the game itself is never touched. */
  readonly ctx: Ctx
  /** The units by area, sorted once somebody asks: most trials are only read. */
  private sorted: Map<AreaId, Unit[]> | null = null
  private readonly units: Record<UnitId, Unit>

  /** `units`: them as whoever is judging sees them. */
  constructor(ctx: Ctx, units: Record<UnitId, Unit> = ctx.g.units) {
    const { g } = ctx
    const empires = Object.fromEntries(Object.entries(g.empires).map(([id, e]) => [id, { ...e }]))
    this.ctx = { ...ctx, unitsByArea: undefined, g: { ...g, units: { ...units }, areas: areasToTry(g.areas), empires } }
    this.units = units
  }

  private get at(): Map<AreaId, Unit[]> {
    if (!this.sorted) {
      this.sorted = new Map()
      for (const u of Object.values(this.units)) this.sorted.set(u.area, [...(this.sorted.get(u.area) ?? []), u])
    }
    return this.sorted
  }

  /** What `read` says with a unit of the empire's, from `from`, alone in the area. */
  taking<T>(id: EmpireId, area: AreaId, from: AreaId, read: () => T): T {
    const { units, areas } = this.ctx.g
    const gone = this.at.get(area) ?? []
    const raider = this.at.get(from)!.find((u) => u.empireId === id)!
    const { heldBy } = areas[area]
    for (const u of gone) delete units[u.id]
    units[raider.id] = { ...raider, area }
    areas[area].heldBy = id
    const said = read()
    areas[area].heldBy = heldBy
    units[raider.id] = raider
    for (const u of gone) units[u.id] = u
    return said
  }

  /** What `read` says with nobody in the area. */
  without<T>(area: AreaId, read: () => T): T {
    const { units, areas } = this.ctx.g
    const gone = this.at.get(area) ?? []
    const { heldBy } = areas[area]
    for (const u of gone) delete units[u.id]
    areas[area].heldBy = null
    const said = read()
    areas[area].heldBy = heldBy
    for (const u of gone) units[u.id] = u
    return said
  }

  /** What `read` says with a land area as it could be. */
  changed<T>(area: AreaId, change: Partial<AreaState>, read: () => T): T {
    const st = this.ctx.g.areas[area]
    const before = { ...st }
    Object.assign(st, change)
    const said = read()
    Object.assign(st, before)
    return said
  }

  /** What an area yields an empire as it stands in the trial. */
  income(e: Empire, area: AreaId): number {
    if (this.ctx.g.areas[area].disordered) return 0
    return ix(this.ctx).area.get(area)!.kind === 'land' ? areaIncome(this.ctx, e, area) : waterIncome(this.ctx, e, area)
  }
}
