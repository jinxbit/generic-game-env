// The third goal (Lior, 27 Dec 2026: "the AI can see that an empire is gaining a
// lot of glory from turn to turn. So they should prioritize to counter that -
// even if the plan doesn't succeed. I would like to see an identification of the
// situation, and an assessment how to react (attack, play cards against,
// prioritize starting new empires)").
//
// Which empire: one that earns far more at each Harvest than the others do, and
// the more so the better its player stands; and the best empire of whoever leads. What that rests on: the glory it
// would miss without each of its areas.
//
// How to react, all of it by one measure, the glory it would still earn in the
// Harvests to come (as much of it as a rival's counts for the player):
//
//   - an attack, now or after some marches: what the area is worth to it, by the
//     chance to take it, less for each Manoeuvre it takes. So a first march
//     towards it counts, and units built where they could join;
//   - a card: whatever makes it earn less counts, for the whole time and not just
//     for the next Harvest or two;
//   - an empire more for the player, sooner: `urgency`.
//
// Each player answers for the share it has in holding the runaway back, whoever
// else could do it too: none of them leaves it to the others, and none pays more
// for it than it is worth to itself. A plan needn't be sure to work: it counts by its chance.
//
// The hand stays out of what is shown (./opportunities.ts says why).

import type { Ctx } from '../../engine/context.ts'
import { empiresOf, ix, statsOf } from '../../engine/query.ts'
import { maxEmpires } from '../../engine/turn.ts'
import type { AreaId, Empire, EmpireId, PlayerId, Unit } from '../../types.ts'
import { edge, sorted, winOdds, type Evaluator } from '../evaluate.ts'
import { WEIGHTS } from '../weights.ts'
import type { Finding, Goal, Reason } from './goal.ts'
import { lasting } from './life.ts'
import { Trial } from './prize.ts'
import { best, bestStrike, bound, defenceAgainst, forceOf, surprise, wayIn, type Party } from './strike.ts'

/** How many runaway empires, and areas of each, a decision keeps in view, and how many Manoeuvres ahead. */
const [WATCHED, TARGETS, FAR] = [2, 3, 3]
/** How many answers and areas are told of. */
const TOLD = 3

const tenth = (x: number) => String(Math.round(10 * x) / 10)
const within = (x: number, low: number, high: number) => Math.min(high, Math.max(low, x))

/** Where units could set out from towards an area: how many areas away, and how they'd come in. */
export interface Way {
  from: AreaId
  /** The last area before it. */
  via: AreaId
  areas: number
  /** Of the areas in between, how many the runaway holds: each stops the march for a battle. */
  held: number
  over: Party['over']
}

interface Target {
  area: AreaId
  /** Glory at each Harvest the runaway would miss without it. */
  loss: number
  ways: Way[]
}

export interface Runaway {
  empire: Empire
  /** Glory at a Harvest: its own, and the average of all others. */
  rate: number
  usual: number
  /** From 0, no concern, to 1.5: how far ahead it is, and how well its player stands. */
  concern: number
  /** The best empire of the player heading for the most glory. */
  foremost: boolean
  targets: Target[]
}

/** An attack on it, now or later. */
interface Plan {
  empireId: EmpireId
  target: Target
  way: Way
  units: number
  attack: number
  defence: number
  chance: number
  /** How many Manoeuvres it takes, the last being the attack. */
  marches: number
  /** Glory at a Harvest it takes from the runaway, by its chance and how soon it can come. */
  promise: number
}

/** The ways to an area over land that is free, the player's or the runaway's own; and over a sea beside it, for as many as there are ships. */
function waysTo(ctx: Ctx, me: PlayerId, target: AreaId, runaway: EmpireId): Way[] {
  const m = ix(ctx)
  const land = (a: AreaId) => m.area.get(a)!.kind === 'land'
  const open = (a: AreaId) => {
    const holder = ctx.g.areas[a]?.heldBy
    return !holder || holder === runaway || (holder !== 'kingdom' && ctx.g.empires[holder]?.owner === me)
  }
  const ways: Way[] = []
  const seen = new Set([target])
  let reached: { a: AreaId; via: AreaId; held: number }[] = [{ a: target, via: target, held: 0 }]
  for (let areas = 1; areas <= FAR; areas++) {
    const next: typeof reached = []
    for (const { a, via, held } of reached) {
      for (const b of m.neighbours.get(a) ?? []) {
        if (seen.has(b) || !land(b) || !open(b)) continue
        seen.add(b)
        const last = areas === 1 ? b : via
        ways.push({ from: b, via: last, areas, held, over: wayIn(ctx, last, target) })
        next.push({ a: b, via: last, held: held + (ctx.g.areas[b]?.heldBy === runaway ? 1 : 0) })
      }
    }
    reached = next
  }
  for (const sea of m.neighbours.get(target) ?? []) {
    if (land(sea)) continue
    for (const b of m.neighbours.get(sea) ?? []) if (land(b) && b !== target && !ways.some((w) => w.from === b && w.areas === 1)) ways.push({ from: b, via: sea, areas: 1, held: 0, over: 'sea' })
  }
  return ways
}

/** The empires of other players that earn far more than is usual, and the best one of the player in front, the most worrying first. */
export function runawaysOf(ctx: Ctx, me: PlayerId, ev: Evaluator): Runaway[] {
  const { g } = ctx
  const rates = ev.harvest(ctx)
  const all = Object.values(g.empires)
  if (all.length < 3 || ev.turns < 2) return []
  // What each player is heading for.
  const heading = new Map(ctx.seats.map((p) => [p, (g.players[p]?.glory ?? 0) + ev.turns * empiresOf(ctx, p).reduce((n, e) => n + (rates.get(e.id) ?? 0), 0)]))
  const usualEnd = Math.max(1, [...heading.values()].reduce((a, b) => a + b, 0) / heading.size)
  // The best empire of whoever leads, though it may be no runaway: what it loses, that player loses for the rest of the game
  // (Lior, 28 Dec 2026, of an attack on theirs: "my 1st ranked empire is now severely degraded and most likely won't be able to come back").
  const [leader] = [...heading].sort(([, a], [, b]) => b - a)[0]
  const prime = leader === me ? undefined : [...empiresOf(ctx, leader)].sort((a, b) => (rates.get(b.id) ?? 0) - (rates.get(a.id) ?? 0))[0]
  const found = all.flatMap((empire): Omit<Runaway, 'targets'>[] => {
    if (empire.owner === me) return []
    const rate = rates.get(empire.id) ?? 0
    const usual = all.reduce((n, e) => n + (e === empire ? 0 : (rates.get(e.id) ?? 0)), 0) / (all.length - 1)
    const foremost = empire.id === prime?.id
    // Fully one at once more the usual than what makes it one.
    const ahead = Math.max(within(rate / Math.max(1, usual) - WEIGHTS.runawayFrom, 0, 1), foremost && rate >= 1 ? WEIGHTS.foremost : 0)
    const concern = ahead * within((heading.get(empire.owner) ?? 0) / usualEnd, 0.5, 1.5)
    return concern > 0 ? [{ empire, rate, usual, concern, foremost }] : []
  })
  const trial = new Trial(ctx)
  return found
    .sort((a, b) => b.concern * b.rate - a.concern * a.rate)
    .slice(0, WATCHED)
    .map((r) => {
      const areas = Object.keys(g.areas).filter((a) => g.areas[a].heldBy === r.empire.id && ix(ctx).area.get(a)?.kind === 'land')
      const targets = areas
        .map((area) => ({ area, loss: r.rate - (trial.without(area, () => ev.harvest(trial.ctx)).get(r.empire.id) ?? 0) }))
        .filter((t) => t.loss > 0.05)
        .sort((a, b) => b.loss - a.loss)
        .slice(0, TARGETS)
        .map((t) => ({ ...t, ways: waysTo(ctx, me, t.area, r.empire.id) }))
      return { ...r, targets }
    })
}

/** The best attack on a runaway each of the player's empires could make or work towards, the most promising first. */
export function plansAgainst(position: Ctx, me: PlayerId, r: Runaway): Plan[] {
  const ctx = sorted(position)
  const { g, unitsByArea } = ctx
  const runaway = g.empires[r.empire.id]
  if (!runaway) return []
  const plans = new Map<EmpireId, Plan>()
  for (const target of r.targets) {
    if (g.areas[target.area]?.heldBy !== runaway.id) continue
    const here = unitsByArea!.get(target.area) ?? []
    // Being fought for already: the battle's own chance counts (../evaluate.ts).
    if (here.some((u) => u.empireId !== 'kingdom' && g.empires[u.empireId]?.owner === me)) continue
    for (const way of target.ways) {
      const stacks = new Map<EmpireId, Unit[]>()
      for (const u of unitsByArea!.get(way.from) ?? []) {
        if (u.empireId === 'kingdom' || u.aboard || g.empires[u.empireId]?.owner !== me || statsOf(u).front <= 0) continue
        stacks.set(u.empireId, [...(stacks.get(u.empireId) ?? []), u])
      }
      for (const [id, stack] of stacks) {
        const e = g.empires[id]
        const ships = way.over === 'sea' ? (unitsByArea!.get(way.via)?.filter((u) => u.empireId === id).length ?? 0) : Infinity
        const units = Math.min(stack.length - 1, ships)
        if (units <= 0 || bound(ctx, id, runaway.id)) continue
        const sent = best(stack, units)
        const strike = bestStrike(ctx, [{ from: way.from, via: way.via, units, over: way.over, ...forceOf(ctx, target.area, sent) }], e, runaway)
        const attack = strike.attack + edge(e, runaway)
        const defence = defenceAgainst(ctx, target.area, runaway.id, strike, e, me) + surprise(ctx, runaway)
        const chance = winOdds(attack - defence)
        const marches = way.held + Math.ceil((way.areas - way.held) / Math.max(1, Math.min(...sent.map((u) => statsOf(u).move))))
        const promise = target.loss * chance * WEIGHTS.later ** marches
        if (promise > (plans.get(id)?.promise ?? 0)) plans.set(id, { empireId: id, target, way, units, attack, defence, chance, marches, promise })
      }
    }
  }
  return [...plans.values()].sort((a, b) => b.promise - a.promise)
}

/** The best plan against each area, each next one counting for half: one may fail, or another be needed. */
function promiseOf(plans: Plan[]): number {
  const taken = new Set<AreaId>()
  return plans.filter((p) => !taken.has(p.target.area) && taken.add(p.target.area)).reduce((n, p, i) => n + p.promise * WEIGHTS.nextChance ** i, 0)
}

/** Glory at a Harvest of a runaway's in glory of the player's, over the Harvests that ../evaluate.ts doesn't count. */
export const overTime = (r: Runaway, ev: Evaluator) => r.concern * ev.rivalry * Math.max(0, lasting(ev.turns) - Math.min(ev.turns, WEIGHTS.horizon))
const weightOf = (r: Runaway, ev: Evaluator) => WEIGHTS.counter * overTime(r, ev)

function findingOf(ctx: Ctx, me: PlayerId, ev: Evaluator, r: Runaway): Finding {
  const m = ix(ctx)
  const name = (a: AreaId) => m.area.get(a)!.name
  const plans = plansAgainst(ctx, me, r)
  const worth = (rate: number) => rate * weightOf(r, ev)
  const room = WEIGHTS.hurry ? maxEmpires(ctx) - empiresOf(ctx, me).length : 0
  const most = r.targets.slice(0, TOLD)
  const situation: Reason = {
    text: `${r.empire.name}: ${tenth(r.rate)} glory a Harvest, ${tenth(r.rate / Math.max(1, r.usual))} times as much as is usual.${r.foremost ? ' It is the best empire of the player heading for the most glory.' : ''}`,
    parts: most.map((t) => ({ label: name(t.area), value: within(t.loss / r.rate, 0, 1), shown: `-${tenth(t.loss)}`, sum: 'a Harvest, if it lost this area' })),
    areas: most.map((t) => t.area),
    rival: r.empire.id,
  }
  const attacks = plans.slice(0, TOLD).map((p): Reason => {
    const from = `${p.units} unit${p.units === 1 ? '' : 's'} from ${name(p.way.from)} (${ctx.g.empires[p.empireId].name})`
    return {
      text: `Attack ${name(p.target.area)} with ${from}${p.way.via !== p.way.from ? `, by way of ${name(p.way.via)}` : ''}.`,
      parts: [
        { label: 'Chance', value: p.chance, sum: `attack ${tenth(p.attack)} against defence ${tenth(p.defence)}` },
        { label: 'Manoeuvres', value: 1 / p.marches, shown: String(p.marches), sum: p.marches === 1 ? 'it could strike with its next' : 'the last being the attack' },
        { label: 'Worth', value: Math.min(1, worth(p.promise) / 5), shown: tenth(worth(p.promise)), sum: 'glory to this player, by its chance and how soon' },
      ],
      areas: [p.target.area, p.way.from],
      rival: r.empire.id,
    }
  })
  const start: Reason[] = room > 0 ? [{ text: `Start an empire sooner: there is room for ${room} more.`, parts: [{ label: 'Urgency', value: within(WEIGHTS.hurry * r.concern, 0, 1), shown: `+${Math.round(100 * WEIGHTS.hurry * r.concern)}%`, sum: 'what a new empire counts for' }], areas: [] }] : []
  const act = plans.some((p) => p.chance >= 0.5)
  return {
    empireId: r.empire.id,
    verdict: act || room > 0 ? 'answer' : 'watch',
    stake: worth(r.rate),
    reasons: [situation, ...attacks, ...start],
  }
}

export const runaway: Goal = {
  id: 'runaway',
  name: 'Runaway empire',
  question: 'Does another player’s empire earn far more glory than the others, or carry the player in front, and what could be done about it?',
  stake: 'glory to hold back',
  verdicts: [
    { id: 'answer', label: 'Runaway: act', tone: 'alarm', means: 'It earns far more at each Harvest than is usual or is the best empire of the player in front, and there is an answer: an attack more likely to work than not, now or after some marches, or room to start another empire.' },
    { id: 'watch', label: 'Runaway', tone: 'alarm', means: 'It earns far more at each Harvest than is usual or is the best empire of the player in front, but no attack in reach is likely to work: it builds up for one, and plays a card against it if it gets one.' },
  ],
  assess(ctx, me, ev) {
    const found = WEIGHTS.counter || WEIGHTS.hurry ? runawaysOf(ctx, me, ev) : []
    return {
      findings: found.map((r) => findingOf(ctx, me, ev, r)),
      urgency: Math.max(0, ...found.map((r) => r.concern)) * WEIGHTS.hurry,
      towards: new Set(found.flatMap((r) => r.targets.flatMap((t) => t.ways.map((w) => w.from)))),
      worth(next, rates) {
        return found.reduce((n, r) => {
          const left = rates.get(r.empire.id) ?? 0
          return n - weightOf(r, ev) * Math.max(0, left - (left ? promiseOf(plansAgainst(next, me, r)) : 0))
        }, 0)
      },
    }
  },
}
