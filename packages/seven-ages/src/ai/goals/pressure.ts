// The fourth goal (Lior, 28 Dec 2026: "Just having strong presence near a run
// away leader by moving troops to its borders is a good idea. Especially if done
// by several empires. This has the effect of putting pressure without the need to
// cooperate", "Perhaps the concept of 'putting pressure' should be introduced").
//
// Pressure on an area of a runaway empire (./runaway.ts): all who stand next to it
// and could march in, whoever they belong to, against its defence. Nobody has to
// agree on anything: the troops of the others are counted as they stand, and what
// one more stack adds to them is worth something, even where it couldn't win alone.
//
// Why it is worth something: an empire that feels threatened from several sides
// keeps its troops at home (./security.ts adds the dangers of all its rivals up),
// one attack softens it for the next, and whoever stands there can use the first
// weakness. It is worth less than an attack that is likely to work, which
// ./runaway.ts counts.

import type { Ctx } from '../../engine/context.ts'
import { ageOfEmpire, ix, unitType } from '../../engine/query.ts'
import type { AreaId, Empire, EmpireId, PlayerId, Unit } from '../../types.ts'
import { defences, hindered, sorted, stackStrength, strengthOf, winChance, type Evaluator } from '../evaluate.ts'
import { WEIGHTS } from '../weights.ts'
import type { Finding, Goal, Reason } from './goal.ts'
import { overTime, runawaysOf, type Runaway, type Way } from './runaway.ts'
import { best, bound } from './strike.ts'

/** How many areas are told of. */
const TOLD = 3
/** From this chance to win on, an attack presses with all its strength. */
const FAIR = 0.4

const tenth = (x: number) => String(Math.round(10 * x) / 10)

/** An area of a runaway empire that others could press on. */
interface Front {
  runaway: Runaway
  area: AreaId
  /** Glory at each Harvest the runaway would miss without it. */
  loss: number
  /** How the player's own troops could come: from beside it, over a sea beside it, or from up to three areas away. */
  ways: Way[]
  /** Strength of the other players' troops at its border, by empire. */
  others: Map<EmpireId, number>
}

/**
 * What an empire's troops could march into an area with, one staying behind in each area they come from, by empire. Only those `who` lets in.
 * Troops further off than the border count for less with each area in between: a march towards it is a beginning.
 */
function troops(ctx: Ctx, area: AreaId, ways: Way[], runaway: EmpireId, me: PlayerId, who: (e: Empire) => boolean): Map<EmpireId, number> {
  const { g, unitsByArea } = ctx
  const out = new Map<EmpireId, number>()
  for (const way of ways) {
    const stacks = new Map<EmpireId, Unit[]>()
    for (const u of unitsByArea!.get(way.from) ?? []) {
      if (u.empireId === 'kingdom' || u.aboard || unitType(u.type).cls === 'ship' || !who(g.empires[u.empireId])) continue
      stacks.set(u.empireId, [...(stacks.get(u.empireId) ?? []), u])
    }
    for (const [id, stack] of stacks) {
      const ships = way.over === 'sea' ? (unitsByArea!.get(way.via)?.filter((u) => u.empireId === id).length ?? 0) : Infinity
      const units = Math.min(stack.length - 1, ships)
      if (units <= 0 || bound(ctx, id, runaway)) continue
      const strength = g.empires[id].owner === me ? strengthOf(best(stack, units), hindered(ctx, area, id)) : (stackStrength(ctx, way.from, id, me) * units) / stack.length
      out.set(id, (out.get(id) ?? 0) + strength * WEIGHTS.nearing ** (way.areas - 1))
    }
  }
  return out
}

const atBorder = (ways: Way[]) => ways.filter((w) => w.areas === 1)

const total = (by: ReadonlyMap<EmpireId, number>) => [...by.values()].reduce((a, b) => a + b, 0)

const defenceOf = (ctx: Ctx, f: Front, me: PlayerId) => stackStrength(ctx, f.area, f.runaway.empire.id, me) + defences(ctx, f.area, f.runaway.empire.id, ageOfEmpire(ctx.g.empires[f.runaway.empire.id]))

/** From 0, nobody there, to 1: as strong together as the defence. */
const pressing = (strength: number, defence: number) => Math.min(1, strength / Math.max(1, defence))

function frontsOf(position: Ctx, me: PlayerId, ev: Evaluator): Front[] {
  const ctx = sorted(position)
  return runawaysOf(ctx, me, ev).flatMap((runaway) =>
    runaway.targets.map(({ area, loss, ways }) => {
      const round = (ix(ctx).neighbours.get(area) ?? []).filter((a) => ix(ctx).area.get(a)!.kind === 'land').map((a): Way => ({ from: a, via: a, areas: 1, held: 0, over: 'land' }))
      return { runaway, area, loss, ways, others: troops(ctx, area, round, runaway.empire.id, me, (e) => e.owner !== me && e.owner !== runaway.empire.owner) }
    }),
  )
}

/** How hard an area is pressed in a position some moves on, the others standing where they stood. */
function pressureOn(ctx: Ctx, f: Front, me: PlayerId): number {
  const { g, unitsByArea } = ctx
  const id = f.runaway.empire.id
  // Taken from it: nothing presses harder.
  if (!g.empires[id] || g.areas[f.area]?.heldBy !== id) return 1
  const outside = total(f.others) + total(troops(ctx, f.area, f.ways, id, me, (e) => e.owner === me))
  const defence = defenceOf(ctx, f, me)
  const inside = (unitsByArea!.get(f.area) ?? []).filter((u) => u.empireId !== 'kingdom' && g.empires[u.empireId]?.owner === me)
  if (!inside.length) return pressing(outside, defence)
  // Those who marched in press as hard as they did from outside while they may well win: an attack must not look worse
  // than standing by. A hopeless one is worth little: one Spear once sailed against five in Egypt to "press" on it.
  const hope = WEIGHTS.fray ? Math.min(1, winChance(ctx, f.area, inside[0].empireId, id, me) / FAIR) : 1
  return pressing(outside + hope * strengthOf(inside, hindered(ctx, f.area, inside[0].empireId)), defence)
}

/** What an area fully pressed on is worth to the player, in glory. */
const stakeOf = (f: Front, ev: Evaluator) => WEIGHTS.pressure * f.loss * overTime(f.runaway, ev)

function findingOf(position: Ctx, me: PlayerId, ev: Evaluator, fronts: Front[]): Finding {
  const ctx = sorted(position)
  const { empire } = fronts[0].runaway
  const name = (a: AreaId) => ix(ctx).area.get(a)!.name
  const seen = fronts.map((f) => {
    const mine = troops(ctx, f.area, atBorder(f.ways), empire.id, me, (e) => e.owner === me)
    return { f, mine, by: new Map([...f.others, ...mine]), defence: defenceOf(ctx, f, me) }
  })
  const reasons = seen.slice(0, TOLD).map(({ f, mine, by, defence }): Reason => {
    const n = by.size
    const all = [...by].sort(([, a], [, b]) => b - a).map(([id, x]) => `${ctx.g.empires[id].name} ${tenth(x)}`)
    return {
      text: n ? `${name(f.area)}: ${n === 1 ? 'one empire stands' : `${n} empires stand`} at its border.` : `${name(f.area)}: nobody stands at its border.`,
      parts: [
        { label: 'Pressure', value: pressing(total(by), defence), sum: `strength ${tenth(total(by))}${n ? ` (${all.join(', ')})` : ''} against defence ${tenth(defence)}` },
        { label: 'This player’s', value: total(by) ? total(mine) / total(by) : 0, sum: 'of that strength' },
        { label: 'Rests on it', value: Math.min(1, f.loss / f.runaway.rate), shown: tenth(f.loss), sum: 'glory a Harvest' },
      ],
      areas: [f.area, ...(ix(ctx).neighbours.get(f.area) ?? []).filter((a) => ctx.unitsByArea!.get(a)?.some((u) => u.empireId !== 'kingdom' && by.has(u.empireId)))],
      rival: empire.id,
    }
  })
  return {
    empireId: empire.id,
    verdict: seen.some(({ by, defence }) => pressing(total(by), defence) >= 1) ? 'pressed' : 'loose',
    stake: seen.reduce((n, { f, by, defence }) => n + stakeOf(f, ev) * (1 - pressing(total(by), defence)), 0),
    reasons,
  }
}

export const pressure: Goal = {
  id: 'pressure',
  name: 'Pressure',
  question: 'Do the empires around a runaway empire together have troops enough at its borders?',
  stake: 'glory still to hold back',
  verdicts: [
    { id: 'loose', label: 'Add pressure', tone: 'alarm', means: 'All the troops beside each of its best areas are weaker together than the defence: more of them there would keep it at home.' },
    { id: 'pressed', label: 'Under pressure', tone: 'chance', means: 'At one of its best areas at least, the troops beside it are together as strong as the defence.' },
  ],
  assess(ctx, me, ev) {
    const fronts = WEIGHTS.pressure ? frontsOf(ctx, me, ev) : []
    const runaways = [...new Set(fronts.map((f) => f.runaway))]
    return {
      findings: runaways.map((r) => findingOf(ctx, me, ev, fronts.filter((f) => f.runaway === r))),
      towards: new Set(fronts.flatMap((f) => f.ways.map((w) => w.from))),
      worth(position) {
        if (!fronts.length) return 0
        const next = sorted(position)
        return fronts.reduce((n, f) => n + stakeOf(f, ev) * pressureOn(next, f, me), 0)
      },
    }
  },
}
