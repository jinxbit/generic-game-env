// The free areas an empire could step into with the units it can spare: what
// makes a ship in port worth more than its strength to an empire whose card
// scores sea zones (Lior, 27 Dec 2026: "if an empire wants sea zones, will that
// prioritize ships?"), and a second unit beside a free area of the right region.
//
// Only areas nobody is in, at most two steps away; an area to be fought for is
// an opportunity (./goals/chances.ts). The rules say what a unit may enter, so
// a ship that can't leave the coast is not taken for one that can.
//
// And the religion an empire's card scores, where a Civilise could bring it: so
// that it doesn't take another in its place, or stay in a disorder that keeps
// it from adopting any.

import type { Ctx } from '../engine/context.ts'
import { ARTEFACT_BY_ID } from '../data/artefacts.ts'
import { artefactProblem } from '../engine/civilise.ts'
import { checkMove } from '../engine/manoeuvre.ts'
import { inRangeOfEmpire, ix, religionsOf, statsOf, unitType } from '../engine/query.ts'
import type { AreaId, Empire, Religion, Unit } from '../types.ts'
import { WEIGHTS } from './weights.ts'

export class Reach {
  /** Where a unit of a type could go from an area, by empire: asked of the rules once for the decision. */
  private readonly known = new Map<string, AreaId[]>()

  /**
   * The free areas an empire could take with one Manoeuvre, a unit for each and one staying behind wherever it stands.
   * `wants`: what an area counts for, the most wanted being taken first; 0 leaves it out. The context must have its units sorted by area.
   */
  within(ctx: Ctx, e: Empire, held: Iterable<AreaId>, wants: (a: AreaId) => number): AreaId[] {
    interface Stack { left: number; infantry: Unit[]; used: Set<Unit> }
    const spare: { unit: Unit; to: AreaId[]; over: AreaId[]; stack: Stack }[] = []
    const worth = new Map<AreaId, number>()
    const wanted = (a: AreaId) => {
      if (ctx.unitsByArea!.get(a)?.length) return false
      let n = worth.get(a)
      if (n === undefined) worth.set(a, (n = wants(a)))
      return n > 0
    }
    for (const from of held) {
      const here = ctx.unitsByArea?.get(from)?.filter((u) => u.empireId === e.id && !u.aboard) ?? []
      if (here.length < 2) continue
      const infantry = here.filter((u) => unitType(u.type).cls === 'infantry')
      const stack: Stack = { left: here.length - 1, infantry, used: new Set() }
      // A ship can also take a unit over with it, while another stays (06.010).
      const rider = WEIGHTS.ferry >= 2 && here.length > 2 ? infantry[0] : undefined
      const able = here.map((unit) => ({
        unit,
        to: this.from(ctx, e, unit).filter(wanted),
        over: rider && unitType(unit.type).cls === 'ship' ? this.from(ctx, e, unit, rider).filter(wanted) : [],
        stack,
      })).filter((x) => x.to.length || x.over.length)
      // The one that has nowhere to go stays; else the one with the fewest places.
      if (able.length === here.length) able.splice(able.indexOf(able.reduce((a, b) => (choices(b) < choices(a) ? b : a))), 1)
      spare.push(...able)
    }
    const taken: AreaId[] = []
    // Those with the least choice choose first.
    spare.sort((a, b) => choices(a) - choices(b))
    for (const { unit, to, over, stack } of spare) {
      if (stack.used.has(unit) || stack.left < 1) continue
      // One that marches off by itself, or crossed already, can't be taken over too.
      const rider = stack.left > 1 ? stack.infantry.findLast((u) => !stack.used.has(u)) : undefined
      const left = [...to, ...(rider ? over : [])].filter((a) => !taken.includes(a))
      if (!left.length) continue
      const goal = left.reduce((a, b) => (worth.get(b)! > worth.get(a)! ? b : a))
      const gone = to.includes(goal) ? [unit] : [unit, rider!]
      for (const u of gone) stack.used.add(u)
      stack.left -= gone.length
      taken.push(goal)
    }
    return taken
  }

  private readonly faiths = new Map<string, boolean>()

  /** How near an empire is to a religion: 1 if it follows it, half if it could adopt it with a Civilise, from one in Range that does and with none of its own areas in disorder; else 0. A card in its player's hand that would bring it stays out: what the opportunities say of a position is for the whole table to see. */
  faith(ctx: Ctx, e: Empire, religion: Religion, disordered: boolean): number {
    const own = religionsOf(e)
    if (own.includes(religion)) return 1
    const key = `${e.id}|${religion}|${disordered}|${own.join()}`
    let could = this.faiths.get(key)
    if (could === undefined) this.faiths.set(key, (could = couldFollow(ctx, e, religion, disordered)))
    return could ? 0.5 : 0
  }

  /** Where a unit could go by itself; with a `rider`, the lands a ship could take it to that it can't march to. */
  private from(ctx: Ctx, e: Empire, unit: Unit, rider?: Unit): AreaId[] {
    const key = `${e.id}|${unit.area}|${unit.type}|${rider?.type ?? ''}`
    let to = this.known.get(key)
    if (!to) {
      to = stepsOf(ctx, e, unit, rider)
      if (rider) {
        const marching = this.from(ctx, e, rider)
        to = to.filter((a) => !marching.includes(a))
      }
      this.known.set(key, to)
    }
    return to
  }
}

const choices = (x: { to: AreaId[]; over: AreaId[] }) => x.to.length + x.over.length

function couldFollow(ctx: Ctx, e: Empire, religion: Religion, disordered: boolean): boolean {
  const def = Object.values(ARTEFACT_BY_ID).find((x) => x.kind === 'religion' && x.religion === religion)
  if (!def || disordered || artefactProblem(ctx, def, e, { adopting: true })) return false
  return Object.values(ctx.g.empires).some((x) => x.id !== e.id && religionsOf(x).includes(religion) && inRangeOfEmpire(ctx, e, x.id))
}

/** The free areas a unit could step into; with a `rider`, the lands a ship could take it to. */
function stepsOf(ctx: Ctx, e: Empire, unit: Unit, rider?: Unit): AreaId[] {
  const m = ix(ctx)
  const ship = unitType(unit.type).cls === 'ship'
  // A galley with no coast of its empire's beside it sinks before it could score (06.014).
  const afloat = (a: AreaId) => !WEIGHTS.sinking || !unitType(unit.type).galley || (m.neighbours.get(a) ?? []).some((n) => m.area.get(n)!.kind === 'land' && ctx.g.areas[n]?.heldBy === e.id)
  const free = (a: AreaId) => !ctx.g.areas[a]?.heldBy && !ctx.unitsByArea?.get(a)?.length && (m.area.get(a)!.kind !== 'land') === ship && (!ship || afloat(a))
  // Most have nowhere free to go, and nothing needs to be asked of the rules then.
  if (!rider && !(m.neighbours.get(unit.area) ?? []).some(free)) return []
  // Asked as if it hadn't moved yet; one that hasn't is asked about as it is.
  const moving = rider ? [unit, rider] : [unit]
  const tired = moving.some((u) => u.mp !== 0 || u.landed !== undefined)
  const rested = new Map(moving.map((u) => [u.id, tired ? { ...u, mp: 0, landed: undefined } : u]))
  const at: Ctx = {
    ...ctx,
    unitsByArea: tired && ctx.unitsByArea ? new Map(ctx.unitsByArea).set(unit.area, ctx.unitsByArea.get(unit.area)!.map((u) => rested.get(u.id) ?? u)) : ctx.unitsByArea,
    known: undefined,
    g: {
      ...ctx.g,
      units: tired ? { ...ctx.g.units, ...Object.fromEntries(rested) } : ctx.g.units,
      disorderRemovedThisPass: false,
      step: { kind: 'move', marker: 'ai-now', player: e.owner, empireId: e.id, pass: 1, strategistOnly: false, specialLeft: 0, startControl: [unit.area], invaded: [], crossed: [], censured: false },
    },
  }
  const may = (path: AreaId[]) => {
    try {
      checkMove(at, e.owner, moving.map((u) => u.id), [], path)
      return true
    } catch {
      return false
    }
  }
  if (rider) {
    const [land, sea] = [(a: AreaId) => m.area.get(a)!.kind === 'land', new Set<AreaId>()]
    for (const via of m.neighbours.get(unit.area) ?? []) if (!land(via)) for (const a of m.neighbours.get(via) ?? []) if (a !== unit.area && land(a) && !sea.has(a) && !ctx.g.areas[a]?.heldBy && !ctx.unitsByArea?.get(a)?.length && may([via, a])) sea.add(a)
    return [...sea]
  }
  const near = (m.neighbours.get(unit.area) ?? []).filter((a) => free(a) && may([a]))
  if (statsOf(unit).move < 2) return near
  const far = new Set<AreaId>()
  for (const via of near) for (const a of m.neighbours.get(via) ?? []) if (a !== unit.area && !near.includes(a) && !far.has(a) && free(a) && may([via, a])) far.add(a)
  return [...near, ...far]
}
