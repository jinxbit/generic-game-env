// How long an empire will go on earning glory, and what a change is worth to it
// over that time: the measure every threat and opportunity is weighed by. It is
// the empire's point of view, not its player's (Lior, 27 Dec 2026: "Let's start
// with the empire centric", "the overall metric is glory earned during the life
// time of the empire").
//
// "The end of an empire is when its glory income ranking is low, without ability
// to come back" (Lior, same day), whatever ages its card names. So all empires
// are ranked by the glory they earn at a Harvest, and this one again by what it
// would earn once its opportunities (./chances.ts) are taken and its threats
// (./dangers.ts) have struck, each by its chance:
//
//   - low now and low then: finished, if it is too far behind to make up for it
//     in the turns left as empires usually do (WEIGHTS.comeback, ../weights.ts); else behind;
//   - low then, but not yet: slipping, with a few Harvests left;
//   - higher then: rising; else holding.
//
// All but the slipping and the finished last till the game ends.
//
// Income and progress count by the glory they lead to later, so they weigh more
// in an empire with a long life ahead.

import type { Ctx } from '../../engine/context.ts'
import { gloryPrice } from '../../engine/turn.ts'
import type { Empire, EmpireId, PlayerId } from '../../types.ts'
import type { Evaluator } from '../evaluate.ts'
import { chancesOf, type Chance } from './chances.ts'
import { dangersOf, nearness, type Danger } from './dangers.ts'
import { WEIGHTS } from '../weights.ts'


/** What something changes for an empire. Glory and income are for each turn to come. */
export interface Change {
  glory?: number
  /** Glory it keeps rivals from, as much of it as counts for the player (../evaluate.ts `rivalry`), and the empire that loses most. */
  block?: number
  blocked?: EmpireId
  income?: number
  levels?: number
  /** Money, once. */
  money?: number
  /** What else it is worth or costs, already in glory. */
  means?: number
}

export type Course = 'rising' | 'holding' | 'behind' | 'slipping' | 'finished'

export interface Life {
  course: Course
  /** It can win nothing any more (./future.ts), which `finished` alone, being too far behind, doesn't say. */
  doneFor: boolean
  /** Glory at a Harvest now, and once its opportunities and threats are counted. */
  rate: number
  hopes: number
  fears: number
  /** Its place among all empires by glory at a Harvest: now, and then. */
  rank: number
  soon: number
  empires: number
  /** How many more Harvests it is likely to earn at. */
  harvests: number
  /** What a change is worth to it over that time, in glory. */
  worth(change: Change): number
}

export interface Prospects {
  lives: Map<EmpireId, Life>
  /** The weightiest first. */
  dangers: Danger[]
  /** Those that only marching away would call up (`Danger.ifLeft`), the weightiest first. */
  exposed: Danger[]
  chances: Chance[]
}

/** The lowest rank that isn't low: the bottom third of the empires is. With one or two there is no ranking to speak of. */
export const lastGoodRank = (empires: number): number => (empires < 3 ? empires : Math.ceil((2 * empires) / 3))

const rankOf = (rate: number, others: number[]) => 1 + others.filter((r) => r > rate + 1e-9).length

/** What `n` Harvests are worth against one: an advantage fades as others answer it. */
export const lasting = (n: number) => (WEIGHTS.lasting === 1 ? n : (1 - WEIGHTS.lasting ** n) / (1 - WEIGHTS.lasting))

function lifeOf(ctx: Ctx, e: Empire, rates: ReadonlyMap<EmpireId, number>, chances: Chance[], dangers: Danger[], turns: number, doneFor: boolean): Life {
  const rate = rates.get(e.id) ?? 0
  const others = [...rates].filter(([id]) => id !== e.id).map(([, r]) => r)
  const hopes = chances
    .map((c) => c.chance * Math.max(0, c.change.glory ?? 0))
    .sort((a, b) => b - a)
    .slice(0, WEIGHTS.soon)
    .reduce((a, b) => a + b, 0)
  // An area is lost once, whoever takes it.
  const byArea = new Map<string, number>()
  for (const d of dangers) byArea.set(d.area, Math.max(byArea.get(d.area) ?? 0, d.capacity * d.desire.value * Math.max(0, -(d.change.glory ?? 0))))
  const fears = [...byArea.values()].sort((a, b) => b - a).slice(0, WEIGHTS.soon).reduce((a, b) => a + b, 0)
  const empires = others.length + 1
  const [rank, soon] = [rankOf(rate, others), rankOf(rate + hopes - fears, others)]
  const last = lastGoodRank(empires)
  const best = rate + hopes - fears + WEIGHTS.comeback * Math.min(WEIGHTS.comebackTurns, turns - 1)
  const course: Course = doneFor ? 'finished' : soon > last ? (rank <= last ? 'slipping' : rankOf(best, others) > last ? 'finished' : 'behind') : soon < rank ? 'rising' : 'holding'
  const harvests = Math.max(1, Math.min(turns, course === 'finished' ? 1 : course === 'slipping' ? WEIGHTS.slipping : Infinity))
  const span = lasting(harvests)
  const price = gloryPrice(ctx, e)
  return {
    course, doneFor, rate, hopes, fears, rank, soon, empires, harvests,
    worth: ({ glory = 0, block = 0, income = 0, levels = 0, money = 0, means = 0 }) => span * (glory + block + income / price + WEIGHTS.progress * levels) + money / price + means,
  }
}

const known = new WeakMap<Evaluator, Prospects>()

/** What lies ahead of each of the player's empires, worked out once for each judge of a decision. */
export function prospectsOf(ctx: Ctx, me: PlayerId, ev: Evaluator): Prospects {
  let found = known.get(ev)
  if (found) return found
  const rates = ev.harvest(ctx)
  const [all, chances] = [dangersOf(ctx, me, ev, rates), chancesOf(ctx, me, ev, rates)]
  const [dangers, exposed] = [all.filter((d) => !d.ifLeft), all.filter((d) => d.ifLeft)]
  const lives = new Map(
    Object.values(ctx.g.empires)
      .filter((e) => e.owner === me)
      .map((e) => [e.id, lifeOf(ctx, e, rates, chances.filter((c) => c.empireId === e.id), dangers.filter((d) => d.empireId === e.id), ev.turns, ev.doneFor(e.id))]),
  )
  for (const d of all) d.loss = Math.max(0, -lives.get(d.empireId)!.worth(d.change)) * (d.ifLeft ? WEIGHTS.exposed : 1) * (ev.doneFor(d.empireId) ? 0 : 1)
  for (const c of chances) c.worth = Math.max(0, lives.get(c.empireId)!.worth(c.change))
  dangers.sort((a, b) => nearness(b) - nearness(a))
  exposed.sort((a, b) => nearness(b) - nearness(a))
  chances.sort((a, b) => b.chance * b.worth - a.chance * a.worth)
  known.set(ev, (found = { lives, dangers, exposed, chances }))
  return found
}
