// Playing the turn out before placing markers: each of the computer player's
// best few plans is played to the start of the next turn, everybody at the
// table thinking as it does, and the plan that leaves it best off is taken.
// In self-play this brought 5.6 more glory a seat, give or take 3.5 (105 games
// of five players, 28 Dec 2026), for some ten seconds of thought a turn; Lior
// chose that ("Yes, build it into the game"). On 30 Dec 2026 Lior asked for it
// again for the player that goes by the glory ahead ("I think this can make a
// huge improvement"), with the action each other empire will get predicted too:
// it is, as everybody chooses their markers anew in every deal.
//
// It knows no more than a player does. The cards in other hands and in the
// deck are dealt anew each time, and markers others have already put down are
// taken up and chosen again. Every plan meets the same deals and the same
// draws, so what tells them apart is the plan.

import { createRandom } from '@game-platform/sdk'
import { deck } from '../engine/query.ts'
import type { Ctx } from '../engine/context.ts'
import { contextFor, gameDefinition, pendingOf, type GameState } from '../rules.ts'
import type { GameAction, PlayerId } from '../types.ts'
import { Evaluator } from './evaluate.ts'
import { glance } from './events.ts'
import { WEIGHTS } from './weights.ts'

/** Ways to place its markers, the best at first judgement first, each with the glory it is judged to bring. */
export interface MarkerPlan {
  total: number
  action: GameAction
}

/** The plans worth playing out: one that looks this much worse (glory) at first was never the better one in the end. */
const CLOSE = 2
const MOST = 4
/**
 * The same with `greedy`, whose first judgement is the glory of all the turns left: 2 of some 40 left but one plan in six choices of nine (30 Dec 2026). So more
 * are played out, and since a few deals tell only so much, half of what the first judgement said still counts.
 */
const CLOSE_GLORY = 5
const FIRST_COUNTS = 0.5
/** Dropped after a deal when it lies this far behind (glory). */
const BEHIND = 3
/** More moves than a turn ever took: one that doesn't end is judged where it stands. */
const MOST_MOVES = 3000

export const contenders = (plans: MarkerPlan[]): MarkerPlan[] => plans.filter((x) => x.total > plans[0].total - (WEIGHTS.greedy ? CLOSE_GLORY : CLOSE)).slice(0, MOST)

/** The position as this player could imagine it: what it can't see is dealt anew. */
export function imagined(state: GameState, me: PlayerId, seed: number): GameState {
  const g = structuredClone(state.game)
  const others = Object.keys(g.players).filter((p) => p !== me)
  // In order before the shuffle, so that who holds what makes no difference.
  const unseen = [...others.flatMap((p) => g.players[p].hand), ...deck(contextFor(state, null))].sort((a, b) => a - b)
  const pool = createRandom('seven-ages-deal', seed).shuffle(unseen)
  for (const p of others) g.players[p].hand = pool.splice(0, g.players[p].hand.length)
  if (g.step.kind === 'markers') {
    const placed = new Set(g.markers.filter((m) => m.owner !== me && !m.flipped).map((m) => m.owner))
    g.markers = g.markers.filter((m) => m.flipped || !placed.has(m.owner))
    g.step = { ...g.step, waiting: [...new Set([...g.step.waiting, ...placed])] }
  }
  return { ...state, game: g, pendingPlayerIds: pendingOf(g) }
}

/** One plan to be played out in one deal of the hidden cards. */
export interface Rehearsal {
  kind: 'rehearsal'
  action: GameAction
  deal: number
}

/** The best of a few plans, once each has been played out. Asks for the plays of one deal at a time, each of which is worked out by itself (`rehearse`), and is given what they came to. */
export function* rehearsals(plans: MarkerPlan[]): Generator<Rehearsal[], GameAction, unknown[]> {
  const close = contenders(plans)
  const sums = close.map((x) => (WEIGHTS.greedy ? WEIGHTS.rehearse * FIRST_COUNTS * x.total : 0))
  for (let deal = 0; deal < WEIGHTS.rehearse; deal++) {
    const best = Math.max(...sums)
    for (const i of sums.keys()) if (sums[i] < best - BEHIND) sums[i] = -Infinity
    if (sums.filter((x) => x > -Infinity).length < 2) break
    const live = [...sums.keys()].filter((i) => sums[i] > -Infinity)
    const worth = (yield live.map((i): Rehearsal => ({ kind: 'rehearsal', action: close[i].action, deal }))) as number[]
    live.forEach((i, k) => (sums[i] += worth[k]))
  }
  return close[sums.indexOf(Math.max(...sums))].action
}

type Choose = (state: GameState, player: PlayerId, seed: number) => GameAction
/**
 * The others choose their actions and moves without the glory ahead: that takes a fifth of the time (one turn of five players 1 s on turn 2 and 2 to 3 on turn 6,
 * against 3 and 15 to 25; 30 Dec 2026).
 */
function quicker<T>(work: () => T): T {
  const { greedy } = WEIGHTS
  WEIGHTS.greedy = 0
  try {
    return work()
  } finally {
    WEIGHTS.greedy = greedy
  }
}

/** What one play of a plan comes to. `choose` is how everybody plays meanwhile. */
export function rehearse(state: GameState, me: PlayerId, { action, deal }: Rehearsal, choose: Choose, worth?: (ctx: Ctx, me: PlayerId, from: Ctx) => number, seed = 0): number {
  const own = seed * 7919 + state.actionHistory.length * 31 + deal
  return playedOut(imagined(state, me, own), me, action, own, choose, worth)
}

/** What the position is worth to the player at the start of the next turn (or as many turns ahead as `ahead` says), or the end of the game; -Infinity if the plan can't be carried out. */
function playedOut(from: GameState, me: PlayerId, plan: GameAction, seed: number, choose: Choose, worth?: (ctx: Ctx, me: PlayerId, from: Ctx) => number): number {
  // One stream for the whole turn: its own, never the game's.
  const random = createRandom('seven-ages-rehearsal', seed)
  const step = (s: GameState, action: GameAction): GameState | null => {
    const r = gameDefinition.applyAction(s, action, random)
    return r.ok ? (r.state as GameState) : null
  }
  let s = step(from, plan)
  if (!s) return -Infinity
  glance(true, () => {
    for (let i = 0; i < MOST_MOVES * WEIGHTS.ahead && s!.status === 'active' && !(s!.game.turn >= from.game.turn + WEIGHTS.ahead && s!.game.step.kind === 'markers'); i++) {
      const who = pendingOf(s!.game)[0]
      const next = who && step(s!, who === me ? choose(s!, who, seed + i) : quicker(() => choose(s!, who, seed + i)))
      if (!next) break
      s = next
    }
  })
  const ctx = contextFor(s, null)
  if (WEIGHTS.greedy && worth) return worth(ctx, me, contextFor(from, null))
  return new Evaluator(ctx, me).value(ctx)
}
