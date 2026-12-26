// Who moves with whom and past whom (rules version 58, `GameData.printedMovement`,
// RULES.md AMBIG-140): the land units aboard ships, leaders, and areas where
// other empires stand. ./manoeuvre.ts checks a move with these and `move`
// remembers what they need on the step: the units that have moved in this
// movement (`moved`), the units each leader has gone with all the way (`rode`)
// and the empires whose fleets were sailed past (`passed`). A Strategist's or a
// World war's further movement starts afresh, like a new Manoeuvre (AMBIG-26).

import type { AreaId, Empire, EmpireId, Leader, Step, Unit, UnitId } from '../types.ts'
import { fail, whose, type Ctx } from './context.ts'
import { isLand } from './map.ts'
import { allied, blitzkrieg, controller, ix, presentIn, statsOf, unitsIn, UNIT_TYPE } from './query.ts'

type MoveStep = Extract<Step, { kind: 'move' }>

const cls = (u: Unit) => UNIT_TYPE[u.type].cls
/** Nukes and Star Wars are aircraft (the cost chart). */
export const flies = (u: Unit) => cls(u) === 'aircraft' || cls(u) === 'nuke' || cls(u) === 'starwars'
const ignoresAll = (u: Unit) => cls(u) === 'nuke' || cls(u) === 'starwars'

/** Whether a unit hasn't moved yet in this movement. */
export const unmoved = (step: MoveStep, u: Unit) => u.mp === 0 && !step.moved?.includes(u.id)

/**
 * The units of the stack a leader has gone with, or can go with, all the way:
 * "Leaders may only move by accompanying one unit for its entire move". Nobody
 * goes with a Nuke or Star Wars.
 */
export function companions(step: MoveStep, leader: Leader, units: Unit[]): UnitId[] {
  const rode = step.rode?.[leader.id]
  return units.filter((u) => !ignoresAll(u) && (rode ? rode.includes(u.id) : unmoved(step, u))).map((u) => u.id)
}

/** Whether a unit has one of these leaders with it for its whole move. */
export const ledBy = (step: MoveStep, u: Unit, leaders: Leader[], units: Unit[]) => leaders.some((l) => companions(step, l, units).includes(u.id))

/** The leaders each go with a unit all the way; in the Strategist's movement every unit goes with a Strategist. */
export function checkLeaders(ctx: Ctx, step: MoveStep, leaders: Leader[], units: Unit[]): void {
  for (const l of leaders) if (!companions(step, l, units).length) fail(`${l.name} may only go with one unit for its whole move, and these have already moved without them (06.008).`)
  if (!step.strategistOnly) return
  const strategists = leaders.filter((l) => l.types.includes('strategist') || blitzkrieg(ctx, step.empireId))
  if (units.some((u) => !ledBy(step, u, strategists, units))) fail('Only units stacked with a Strategist may move again, and only together with them all the way (06.074).')
}

/**
 * The ship that carries each unit going by sea. One ship carries one land unit
 * or aircraft (`perShip` more by a special); both start the action in the same
 * area and move together. An aircraft flies by itself and is carried only when
 * it couldn't get there on its own (`short`).
 */
export function loadShips(step: MoveStep, ships: Unit[], cargo: Unit[], short: Unit[], perShip: number): Map<UnitId, UnitId> {
  const on = new Map<UnitId, UnitId>()
  const load = new Map(ships.map((s) => [s.id, 0]))
  const board = (u: Unit, s: UnitId) => {
    on.set(u.id, s)
    load.set(s, load.get(s)! + 1)
  }
  for (const u of cargo) if (u.aboard && load.has(u.aboard)) board(u, u.aboard)
  for (const u of [...cargo.filter((x) => !on.has(x.id)), ...short]) {
    const free = ships.filter((s) => load.get(s.id)! < perShip)
    if (!free.length) {
      if (short.includes(u)) continue
      fail(perShip > 1 ? `Each ship carries ${perShip} land units (special).` : 'Each ship carries one land unit (06.010).')
    }
    const ship = free.find((s) => unmoved(step, s))
    if (!unmoved(step, u) || !ship) {
      if (short.includes(u)) continue
      fail(`A ship and what it carries start the action in the same area and move together (06.010): ${unmoved(step, u) ? 'this ship has' : `the ${UNIT_TYPE[u.type].name} has`} already moved.`)
    }
    board(u, ship.id)
  }
  return on
}

/**
 * A stack goes on from an area where other empires have units (06.017-06.019).
 * Over land it needs twice as many units of its own already there as each of
 * them, not counting itself. At sea it needs twice as many ships and aircraft
 * (aircraft alone only meet aircraft); without them it slips past, and those
 * empires are returned: then none of its units may end in an area of theirs.
 * Nukes and Star Wars ignore everybody.
 */
export function passThrough(ctx: Ctx, e: Empire, area: AreaId, units: Unit[], may: { stopped: boolean; breakthrough: boolean; inTheNight: boolean }): (EmpireId | 'kingdom')[] {
  const going = units.filter((u) => !ignoresAll(u))
  if (!going.length) return []
  const others = presentIn(ctx, area).filter((x) => x !== e.id && !allied(ctx, e.id, x))
  if (!others.length) return []
  const m = ix(ctx)
  const stay = unitsIn(ctx, area, e.id).filter((u) => !units.some((x) => x.id === u.id))
  if (isLand(m, area)) {
    if (may.breakthrough && stay.length) return []
    for (const x of others) {
      if (stay.length >= 2 * unitsIn(ctx, area, x).length) continue
      const name = m.area.get(area)!.name
      if (may.stopped) fail(`These units moved into ${name}, where ${whose(ctx, x)} stand: they stay to fight (they could go on only if twice as many units as theirs stayed there, 06.017).`)
      fail(`You need twice as many units already in ${name} as ${whose(ctx, x)} to move through it (06.017).`)
    }
    return []
  }
  const air = going.every(flies)
  if (may.inTheNight && !going.some(flies)) return []
  const counts = (u: Unit) => flies(u) || (!air && cls(u) === 'ship')
  const mine = stay.filter(counts).length
  return others.filter((x) => mine < 2 * unitsIn(ctx, area, x).filter(counts).length)
}

/** Past these empires' fleets no unit may end in an area of theirs: neither this stack in `to`, nor one that is there already. `to` is null for a stack still on its way. */
export function checkPassed(ctx: Ctx, e: Empire, step: MoveStep, slipped: { area: AreaId; empire: EmpireId | 'kingdom' }[], to: AreaId | null): void {
  const m = ix(ctx)
  const held = to && controller(ctx, to)
  const past = held ? slipped.find((s) => s.empire === held) : undefined
  const inTheirs = (x: string) => Object.values(ctx.g.units).find((u) => u.empireId === e.id && controller(ctx, u.area) === x)?.area
  const why = 'With fewer than twice their ships and aircraft there you may only pass if none of your units end in an area of theirs this action (06.018).'
  if (past) fail(`${whose(ctx, past.empire).replace(/^./, (c) => c.toUpperCase())} block ${m.area.get(past.area)!.name}. ${why}`)
  if (to && held && step.passed?.includes(held)) fail(`Your units went past ${whose(ctx, held)} at sea, so none may end in ${m.area.get(to)!.name}. ${why}`)
  for (const s of slipped) {
    const there = inTheirs(s.empire)
    if (there) fail(`${whose(ctx, s.empire).replace(/^./, (c) => c.toUpperCase())} block ${m.area.get(s.area)!.name}: you have units in ${m.area.get(there)!.name}. ${why}`)
  }
}

/** What the step remembers after a move. */
export function rememberMove(step: MoveStep, units: Unit[], leaders: Leader[], slipped: (EmpireId | 'kingdom')[]): void {
  const rode = Object.fromEntries(leaders.map((l) => [l.id, companions(step, l, units)]))
  step.rode = { ...step.rode, ...rode }
  step.moved = [...new Set([...(step.moved ?? []), ...units.map((u) => u.id)])]
  if (slipped.length) step.passed = [...new Set([...(step.passed ?? []), ...slipped])]
}

/** Aircraft of the stack that can't fly this many areas themselves. */
export const tooFar = (units: Unit[], cost: number, bonus: (u: Unit) => number) => units.filter((u) => cls(u) === 'aircraft' && u.mp + cost > statsOf(u).move + bonus(u))
