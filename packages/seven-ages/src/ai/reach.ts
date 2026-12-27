// The free areas an empire could step into with the units it can spare: what
// makes a ship in port worth more than its strength to an empire whose card
// scores sea zones (Lior, 27 Dec 2026: "if an empire wants sea zones, will that
// prioritize ships?"), and a second unit beside a free area of the right region.
//
// Only areas nobody is in, at most two steps away; an area to be fought for is
// an opportunity (./goals/chances.ts). The rules say what a unit may enter, so
// a ship that can't leave the coast is not taken for one that can.

import type { Ctx } from '../engine/context.ts'
import { checkMove } from '../engine/manoeuvre.ts'
import { ix, statsOf, unitType } from '../engine/query.ts'
import type { AreaId, Empire, Unit } from '../types.ts'

export class Reach {
  /** Where a unit of a type could go from an area, by empire: asked of the rules once for the decision. */
  private readonly known = new Map<string, AreaId[]>()

  /**
   * The free areas an empire could take with one Manoeuvre, a unit for each and one staying behind wherever it stands.
   * `wants`: what an area counts for, the most wanted being taken first; 0 leaves it out. The context must have its units sorted by area.
   */
  within(ctx: Ctx, e: Empire, held: Iterable<AreaId>, wants: (a: AreaId) => number): AreaId[] {
    const spare: { unit: Unit; to: AreaId[] }[] = []
    const worth = new Map<AreaId, number>()
    for (const from of held) {
      const here = ctx.unitsByArea?.get(from)?.filter((u) => u.empireId === e.id && !u.aboard) ?? []
      if (here.length < 2) continue
      const able = here.map((unit) => ({ unit, to: this.from(ctx, e, unit).filter((a) => {
        if (ctx.unitsByArea!.get(a)?.length) return false
        let n = worth.get(a)
        if (n === undefined) worth.set(a, (n = wants(a)))
        return n > 0
      }) })).filter((x) => x.to.length)
      // The one that has nowhere to go stays; else the one with the fewest places.
      if (able.length === here.length) able.splice(able.indexOf(able.reduce((a, b) => (b.to.length < a.to.length ? b : a))), 1)
      spare.push(...able)
    }
    const taken: AreaId[] = []
    // Those with the least choice choose first.
    spare.sort((a, b) => a.to.length - b.to.length)
    for (const { to } of spare) {
      const left = to.filter((a) => !taken.includes(a))
      if (left.length) taken.push(left.reduce((a, b) => (worth.get(b)! > worth.get(a)! ? b : a)))
    }
    return taken
  }

  private from(ctx: Ctx, e: Empire, unit: Unit): AreaId[] {
    const key = `${e.id}|${unit.area}|${unit.type}`
    let to = this.known.get(key)
    if (!to) this.known.set(key, (to = stepsOf(ctx, e, unit)))
    return to
  }
}

function stepsOf(ctx: Ctx, e: Empire, unit: Unit): AreaId[] {
  const m = ix(ctx)
  const ship = unitType(unit.type).cls === 'ship'
  const rested: Unit = { ...unit, mp: 0, landed: undefined }
  const at: Ctx = {
    ...ctx,
    unitsByArea: undefined,
    g: {
      ...ctx.g,
      units: { ...ctx.g.units, [unit.id]: rested },
      disorderRemovedThisPass: false,
      step: { kind: 'move', marker: 'ai-now', player: e.owner, empireId: e.id, pass: 1, strategistOnly: false, specialLeft: 0, startControl: [unit.area], invaded: [], crossed: [], censured: false },
    },
  }
  const may = (path: AreaId[]) => {
    try {
      checkMove(at, e.owner, [unit.id], [], path)
      return true
    } catch {
      return false
    }
  }
  const free = (a: AreaId) => !ctx.g.areas[a]?.heldBy && !ctx.unitsByArea?.get(a)?.length && (m.area.get(a)!.kind !== 'land') === ship
  const near = (m.neighbours.get(unit.area) ?? []).filter((a) => free(a) && may([a]))
  if (statsOf(unit).move < 2) return near
  const far = new Set<AreaId>()
  for (const via of near) for (const a of m.neighbours.get(via) ?? []) if (a !== unit.area && !near.includes(a) && !far.has(a) && free(a) && may([via, a])) far.add(a)
  return [...near, ...far]
}
