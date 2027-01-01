// How the computer player fights a battle: whom to send in, whether with its
// Tactician, whether to take another card, when to leave (Lior, 29 Dec 2026:
// "combat is more fitting for weights fitting + some randomness", "searching
// during combat is also reasonable").
//
// It does both. Every round it searches: each way of sending units in against
// each the other side has, with every card the other may hold, until neither
// side would rather have done something else (./solve.ts). What the rest of the
// battle is then worth it goes by the weights it learned (./worth.ts). Looking
// a round further ahead won it no more in a thousand battles, so it doesn't.
//
// Whether it is after the area, the enemy's units or getting its own away hangs
// on the situation on the map (./stake.ts, the weight `purpose`). Where the area
// is as good as lost the enemy's units count for still more (the weight `pain`),
// also against leaving in time. In 16,600 battles from positions of its own
// games the two together changed 6% of them: the best way to fight a round is
// mostly the same whatever it fights for, and few battles let it leave. Both are
// off: 99 whole games showed no gain, and one round of them a loss.
//
// Where the best is a mix of ways it draws one, so that it can't be read. The
// draw hangs on its own card, which nobody else knows, and on the moment in the
// game: the same position still gives the same move.

import { createRandom } from '@game-platform/sdk'
import { cardById } from '../../data/cards/index.ts'
import { commitChoices } from '../../engine/conflict.ts'
import type { Ctx } from '../../engine/context.ts'
import type { PlayerId, UnitId } from '../../types.ts'
import { commitments, ENEMY, leaving, mayLeave, utility, worthOf, type Commitment, type Outcome, type Pair, type Side } from './model.ts'
import { readBattle, unitsOf, type Read } from './read.ts'
import { solveRound, withRetreats, type Solution } from './solve.ts'
import type { Evaluator } from '../evaluate.ts'
import { aimsOf, plainAims, pricesOf, USUAL, worthLost, type Prices } from './stake.ts'
import { WEIGHTS } from '../weights.ts'
import { expected } from './worth.ts'

/** Ways it would go less often than this are left out: they are what the search hasn't quite ruled out yet. */
const SELDOM = 0.05

/** Below this chance to hold the area it is as good as lost; up to twice this, partly. */
export const HOPELESS = 0.1
/** What an enemy's unit counts for at the most beside one of its own, whatever comes together. */
const MOST_PAIN = 4

/** The battle as `me` sees it, and the round thought through. */
function look(ctx: Ctx, me: PlayerId, side: Side, known?: Prices): { read: Read; solution: Solution; hopeless: boolean } | null {
  const c = ctx.g.step.kind === 'conflicts' ? ctx.g.step.conflict : null
  if (!c) return null
  const prices = known ?? pricesOf(ctx, c, me)
  const plain = prices ? plainAims(prices) : { stake: USUAL, pain: ENEMY }
  // What the other side is after is not for it to know: it takes the area to be worth as much to them.
  const read = readBattle(ctx, me, [plain.stake, plain.stake])
  if (!read) return null
  const own = read.battle.sides[side]
  const solution = solveRound(read.battle, read.at, expected)
  const hold = solution.outcome[side]
  const aims = prices && WEIGHTS.purpose ? aimsOf(prices, hold) : plain
  // "In battles where the ai can't win, perhaps it should prioritize inflicting pain" (Lior, 29 Dec 2026).
  aims.pain = Math.min(MOST_PAIN, aims.pain * (1 + (WEIGHTS.pain / ENEMY - 1) * Math.min(1, Math.max(0, 2 - hold / HOPELESS))))
  if (aims.stake === own.stake && aims.pain === ENEMY) return { read, solution, hopeless: false }
  Object.assign(own, aims)
  return { read, solution: solveRound(read.battle, read.at, expected), hopeless: hold < HOPELESS && WEIGHTS.pain > ENEMY }
}

export interface Fight {
  unitIds: UnitId[]
  tactician: boolean
  /** How often it would go this way with this card, and the chance to hold the area at the round's start. */
  often: number
  hold: number
  /** The area is as good as lost, so it goes for the enemy's units. */
  hopeless: boolean
}

/** Whom to send in this round, with the card it has picked. Null where the battle is beyond the model (./read.ts). */
export function sendIn(ctx: Ctx, me: PlayerId, side: Side, seed: number): Fight | null {
  const c = ctx.g.step.kind === 'conflicts' ? ctx.g.step.conflict : null
  const seen = look(ctx, me, side)
  if (!c || !seen) return null
  const { read } = seen
  const own = side === 0 ? c.active : c.defender
  if (own.card === null) return null
  const choices = commitChoices(ctx, me)
  const only: Pair<Commitment[] | null> = [null, null]
  // Named by the other side's Sun of Austerlitz.
  if (choices?.mustCommit.length) only[side] = commitments(read.battle, read.at, side).filter((w) => choices.mustCommit.every((id) => unitsOf(read, side, w).includes(id)))
  // A Spy has shown it the other side's card.
  if (choices?.spyCard != null) read.battle.sides[1 - side].cards = read.battle.sides[1 - side].cards.map((_, v) => (v === cardById(choices.spyCard!).value ? 1 : 0))
  if (only[side]?.length === 0) return null
  const solution = only[side] || choices?.spyCard != null ? solveRound(read.battle, read.at, expected, only) : seen.solution
  const value = cardById(own.card).value
  const mix = Array.from(solution.mix[side][value], (p) => (p < SELDOM ? 0 : p))
  const all = mix.reduce((n, p) => n + p, 0)
  const random = createRandom('seven-ages-battle', seed, ctx.g.turn, c.area, c.round, own.card, c.prompt)
  let t = (random.next()) * all
  let pick = mix.indexOf(Math.max(...mix))
  for (let i = 0; i < mix.length; i++) if (mix[i] && (t -= mix[i]) < 0) {
    pick = i
    break
  }
  const way = solution.ways[side][pick]
  return { unitIds: unitsOf(read, side, way), tactician: way.tactician, often: mix[pick] / all, hold: solution.outcome[side], hopeless: seen.hopeless }
}

/** The battle from the start of a round, if both fight on now. The other side may still leave after the attacker has chosen to stay. */
function fightingOn(read: Read, side: Side, solution: Solution): Outcome {
  let { outcome } = solution
  if (side === 0 && mayLeave(read.battle, read.at, 1)) {
    const away = leaving(read.battle, read.at, 1)
    if (utility(read.battle, 1, away) > utility(read.battle, 1, outcome)) outcome = away
  }
  return outcome
}

/** Whether to leave the battle now, and the chance to hold the area by staying. */
export function leaves(ctx: Ctx, me: PlayerId, side: Side): { leave: boolean; hold: number } | null {
  const seen = look(ctx, me, side)
  if (!seen) return null
  const { read } = seen
  const outcome = fightingOn(read, side, seen.solution)
  return { leave: read.battle.sides[side].escape && utility(read.battle, side, leaving(read.battle, read.at, side)) > utility(read.battle, side, outcome), hold: outcome[side] }
}

/**
 * What the battle is worth from the start of a round, in the judge's glory,
 * with either side leaving where it would: the map as if all were lost, and on
 * top the chance to hold the area and the units that live. An event card is
 * weighed by it (../events.ts), so that none is spent on a battle it would leave
 * the next moment (Lior, 30 Dec 2026: "why did the ai play cards in this losing
 * fight?"). Null where the battle is beyond the model.
 */
export function foreseen(ctx: Ctx, me: PlayerId, ev: Evaluator): number | null {
  const c = ctx.g.step.kind === 'conflicts' ? ctx.g.step.conflict : null
  if (!c) return null
  const side: Side = c.active.player === me && c.active.empireId !== 'kingdom' ? 0 : 1
  const prices = pricesOf(ctx, c, me, ev)
  const seen = prices && look(ctx, me, side, prices)
  if (!seen) return null
  const { battle, at } = seen.read
  const o = withRetreats(battle, at, () => seen.solution.outcome)
  const own = worthOf(battle.sides[side], at.free[side]) + worthOf(battle.sides[side], at.set[side])
  return worthLost(ctx, c, me, ev) + o[side] * (prices.area - prices.single * prices.held) + prices.held * (own - o[2 + side] + ENEMY * o[3 - side])
}

/** Whether another card is likely to be better than the one it has (06.033). */
export function wantsAnother(ctx: Ctx, me: PlayerId, side: Side, card: number): boolean | null {
  const seen = look(ctx, me, side)
  if (!seen) return null
  // The others can't tell whether it has a new card already, so its next one is any of those left.
  const { byCard } = seen.solution
  const next = seen.read.unseen.reduce((n, p, v) => n + p * byCard[side][v], 0)
  return next > byCard[side][card]
}
