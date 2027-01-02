// What an empire could bring against an area somebody holds, and by which march
// (rule 2 of the design of 29 Dec 2026: a plan starts from the place an empire
// could win and works backwards: who can bring it, and in which turn).
//
// The forecast (./potential.ts) counted every unit to spare anywhere as if it
// stood beside the area. So the Zhou, whose army was four turns from the
// homeland they had lost to one Knight, were promised it with their next march,
// and a march that only brought the army nearer was worth 0.00: they stood
// still for 20 turns. Here each stack has its own way and its own days on it.

import type { Ctx } from '../../engine/context.ts'
import { ageOfEmpire, ix, statsOf, unitType } from '../../engine/query.ts'
import type { AreaId, Empire, EmpireId, Unit, UnitId } from '../../types.ts'
import { defences, edge, hindered, stackStrength, strengthOf } from '../evaluate.ts'
import { paces } from './paces.ts'

/** Marches ahead that are looked at. */
export const MARCHES = 4

/** Units that can set out from an area together, all but its guard, and how they get about: for each area the march that enters it, and the area before it. */
export interface Host { from: AreaId; units: Unit[]; way: Map<AreaId, { steps: number; via: AreaId }> }

const holderOf = (ctx: Ctx, a: AreaId): EmpireId | 'kingdom' | null => ctx.g.areas[a]?.heldBy ?? ctx.unitsByArea?.get(a)?.[0]?.empireId ?? null

/** The land units an empire can spare, by where they stand. The strongest go: the weakest one stays as the guard. */
export function hostsOf(ctx: Ctx, e: Empire): Host[] {
  const m = ix(ctx)
  const land = (a: AreaId) => m.area.get(a)!.kind === 'land'
  const stacks = new Map<AreaId, Unit[]>()
  for (const u of Object.values(ctx.g.units)) if (u.empireId === e.id && unitType(u.type).cls !== 'ship' && land(u.area)) stacks.set(u.area, [...(stacks.get(u.area) ?? []), u])
  const through = (a: AreaId) => { const h = holderOf(ctx, a); return !h || h === e.id }
  // Catapults take twice as long as horses: whoever is equally fast has the same way.
  return [...stacks].filter(([, units]) => units.length > 1).flatMap(([from, all]) => {
    const spare = [...all].sort((a, b) => statsOf(b).front + statsOf(b).support - statsOf(a).front - statsOf(a).support).slice(0, -1)
    return [...new Set(spare.map((u) => statsOf(u).move))].map((move) => ({ from, units: spare.filter((u) => statsOf(u).move === move), way: paces(ctx, e, [from], through, land, move) }))
  })
}

/** By how much an empire's army would be stronger than who holds an area, once it has had 1, 2, … marches to come there, and how many units that is. */
export function strengthBy(ctx: Ctx, e: Empire, hosts: Host[], area: AreaId, holder: EmpireId | 'kingdom'): { lead: number; units: number }[] {
  const other = holder === 'kingdom' ? undefined : ctx.g.empires[holder]
  const against = stackStrength(ctx, area, holder, e.owner) + defences(ctx, area, holder, ageOfEmpire(other ?? e)) - (other ? edge(e, other) : 0)
  const rough = hindered(ctx, area, e.id)
  return Array.from({ length: MARCHES }, (_, i) => {
    const there = hosts.flatMap((h) => { const x = h.way.get(area); return x && Math.ceil(x.steps / 2) <= i + 1 ? h.units : [] })
    const siege = there.some((u) => unitType(u.type).siege) ? (ctx.g.areas[area]?.city ?? 0) : 0
    return { lead: strengthOf(there, rough) + siege - against, units: there.length }
  })
}

/** The first march of a stack on its way to an area: as far as one Manoeuvre brings it. */
export function firstMarch(h: Host, to: AreaId): AreaId[] {
  const path: AreaId[] = []
  for (let a = to; a !== h.from; ) {
    const x = h.way.get(a)
    if (!x) return []
    if (x.steps <= 2) path.unshift(a)
    a = x.via
  }
  return path
}

/**
 * The moves that take these units along a march, the strongest first. Nobody may pass through an area and leave it empty (06.021), so the last of them goes
 * ahead and stays in one that isn't held yet: in one move the whole march was refused by the rules, and no army ever crossed empty land on its way.
 */
export function setOut(ctx: Ctx, id: EmpireId, unitIds: UnitId[], path: AreaId[]): { unitIds: UnitId[]; path: AreaId[] }[] {
  if (!path.length || !unitIds.length) return []
  const empty = path.slice(0, -1).filter((a) => !(ctx.unitsByArea!.get(a) ?? []).some((u) => u.empireId === id))
  if (!empty.length) return [{ unitIds, path }]
  if (unitIds.length === 1) return [{ unitIds, path: path.slice(0, path.indexOf(empty[0]) + 1) }]
  return [{ unitIds: unitIds.slice(-1), path: path.slice(0, path.indexOf(empty[0]) + 1) }, { unitIds: unitIds.slice(0, -1), path }]
}
