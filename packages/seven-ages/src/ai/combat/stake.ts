// What a battle is for: to win the area, to hurt the enemy, or to get away with
// as many units as it can (Lior, 29 Dec 2026: "the ai needs to decide, based
// also on situation outside of the combat, whether they want to win, inflict
// damage or try to retreat with as many units alive as possible - it a
// combination of all of these"). It doesn't pick one of the three: each gets a
// price from the situation on the map, and the search (./solve.ts) weighs them.
//
//   - The area: the same judge as for every other choice (../evaluate.ts) is
//     asked for the map with the area won and with it lost.
//   - Its own units: what the judge gives for them alive, where the area is
//     held, and next door, where it is lost. Many units more than its land can
//     use are cheap, the last ones that hold a capital dear. The judge sees no
//     use next door for half of those that get away, though they can guard land
//     or march again on a later turn, so they never count for less than a usual
//     unit.
//   - The enemy's units: the judge hardly sees them, as they are nobody's
//     glory. So they go by who the enemy is and what it stands next to.

import { retreatOptions } from '../../engine/conflict.ts'
import { ix, statsOf, unitsIn } from '../../engine/query.ts'
import type { Ctx } from '../../engine/context.ts'
import type { AreaId, Conflict, EmpireId, PlayerId, Unit } from '../../types.ts'
import { Evaluator } from '../evaluate.ts'
import { WEIGHTS } from '../weights.ts'
import { ENEMY } from './model.ts'
import { worthOfUnit } from './read.ts'

/** Where the judge can't tell, such as for a kingdom's side. */
export const USUAL = 3
const [LEAST, MOST] = [0.5, 12]
/** Glory a unit counts for at the least, also on the last turns. */
const FLOOR = 0.15
/** Bounds for what an enemy's unit counts for beside one of its own. */
const [MILD, HARSH] = [0.1, 3]

/** What the battle is about for one side, in glory. */
export interface Prices {
  /** The area with a single unit in it, against losing it. */
  area: number
  /** The worth of that single unit, in ordinary units. */
  single: number
  /** One ordinary unit of its own, alive in the area it holds and in the one it retreats to. */
  held: number
  saved: number
  /** One ordinary unit of the enemy. */
  enemy: number
}

/** What a side goes by in the battle: the area and the enemy's units, in ordinary units of its own. */
export interface Aims {
  stake: number
  pain: number
}

/** Null for a side the judge can't speak for, and once a side has nobody left. The judge is one without the goals: they change little here, and asking them takes thirty times as long. */
export function pricesOf(ctx: Ctx, c: Conflict, me: PlayerId, ev = new Evaluator(ctx, me)): Prices | null {
  const side = c.active.player === me && c.active.empireId !== 'kingdom' ? c.active : c.defender
  const other = side === c.active ? c.defender : c.active
  if (side.empireId === 'kingdom' || ctx.g.empires[side.empireId]?.owner !== me) return null
  const [own, theirs] = [unitsIn(ctx, c.area, side.empireId), unitsIn(ctx, c.area, other.empireId)]
  // A side whose last unit was a nuke just destroyed.
  if (!own.length || !theirs.length) return null
  /** The map with these units of the battle left, its own perhaps gone next door. */
  const value = (left: Unit[], holder: EmpireId | 'kingdom', to?: Map<Unit, AreaId>) => {
    const units = { ...ctx.g.units }
    for (const u of [...own, ...theirs]) delete units[u.id]
    for (const u of left) units[u.id] = to?.has(u) ? { ...u, area: to.get(u)! } : u
    return ev.value({ ...ctx, unitsByArea: undefined, g: { ...ctx.g, units, areas: { ...ctx.g.areas, [c.area]: { ...ctx.g.areas[c.area], heldBy: holder } } } })
  }
  const worth = (units: Unit[]) => units.reduce((n, u) => n + worthOfUnit(statsOf(u)), 0)
  // With a single unit of the winner's there it is the area that counts; the units are weighed by themselves (./model.ts).
  const [first, ...rest] = own
  const alone = value([first], side.empireId)
  const lost = value([theirs[0]], other.empireId)
  const usual = WEIGHTS.unit * ev.early()
  // What the rest add shows what a unit is worth to it, all together: one more or less can tip a place in a glory category, or nothing at all.
  const held = rest.length ? (value(own, side.empireId) - alone) / worth(rest) : usual
  const ways = new Map<Unit, AreaId>()
  for (const u of own) {
    const [to] = retreatOptions(ctx, c.area, u)
    if (to) ways.set(u, to)
  }
  const away = [...ways.keys()]
  const saved = away.length ? (value([...away, theirs[0]], other.empireId, ways) - lost) / worth(away) : 0
  return { area: alone - lost, single: worth([first]), held: Math.max(FLOOR, held), saved: Math.max(FLOOR, saved, away.length ? usual : 0), enemy: Math.max(FLOOR, usual) * grudge(ctx, c.area, me, other.empireId) }
}

/** The map's worth with this side's army gone and the area the other's: what a battle can't do worse than. */
export function worthLost(ctx: Ctx, c: Conflict, me: PlayerId, ev: Evaluator): number {
  const [side, other] = c.active.player === me && c.active.empireId !== 'kingdom' ? [c.active, c.defender] : [c.defender, c.active]
  const units = { ...ctx.g.units }
  for (const u of unitsIn(ctx, c.area, side.empireId)) delete units[u.id]
  return ev.value({ ...ctx, unitsByArea: undefined, g: { ...ctx.g, units, areas: { ...ctx.g.areas, [c.area]: { ...ctx.g.areas[c.area], heldBy: other.empireId } } } })
}

/** How much a player minds this enemy's units: more those of a player in front, and those that stand next to its own land once the battle is over. */
function grudge(ctx: Ctx, area: AreaId, me: PlayerId, enemy: EmpireId | 'kingdom'): number {
  if (enemy === 'kingdom') return 0.3
  const { empires, players, areas } = ctx.g
  const owner = empires[enemy].owner
  if (owner === me) return 0
  const all = ctx.seats.map((p) => players[p]?.glory ?? 0)
  const mean = all.reduce((a, b) => a + b, 0) / Math.max(1, all.length)
  const front = Math.exp(0.5 * Math.tanh(((players[owner]?.glory ?? 0) - mean) / (5 + 0.3 * mean)))
  const mine = Object.values(empires).filter((e) => e.owner === me)
  const beside = (ix(ctx).neighbours.get(area) ?? []).filter((a) => mine.some((e) => areas[a]?.heldBy === e.id))
  const threat = beside.some((a) => mine.some((e) => e.capital === a)) ? 1.5 : beside.length ? 1.1 : 0.7
  return front * threat
}

const within = (x: number, [least, most]: readonly [number, number]) => Math.min(most, Math.max(least, x))

/** The prices as they were before the situation outside counted: the area in units of its own, any enemy's unit the same. */
export const plainAims = (p: Prices): Aims => ({ stake: within(p.area / p.held - p.single, [LEAST, MOST]), pain: ENEMY })

/** What it goes by with this chance to hold the area: its units are worth what they are in the area it holds, or saved where it doesn't. */
export function aimsOf(p: Prices, hold: number): Aims {
  const own = hold * p.held + (1 - hold) * p.saved
  return { stake: within(p.area / own - p.single, [LEAST, MOST]), pain: within((ENEMY * p.enemy) / own, [MILD, HARSH]) }
}
