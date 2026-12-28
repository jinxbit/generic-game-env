// Playing the turn out before placing markers: each of the computer player's
// best few plans is played to the start of the next turn, everybody at the
// table thinking as it does, and the plan that leaves it best off is taken.
// In self-play this brought 5.6 more glory a seat, give or take 3.5 (105 games
// of five players, 28 Dec 2026), for some ten seconds of thought a turn; Lior
// chose that ("Yes, build it into the game").
//
// It knows no more than a player does. The cards in other hands and in the
// deck are dealt anew each time, and markers others have already put down are
// taken up and chosen again. Every plan meets the same deals and the same
// draws, so what tells them apart is the plan.

import { createRandom } from '@game-platform/sdk'
import { deck } from '../engine/query.ts'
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
/** Dropped after a deal when it lies this far behind (glory). */
const BEHIND = 3
/** More moves than a turn ever took: one that doesn't end is judged where it stands. */
const MOST_MOVES = 3000

export const contenders = (plans: MarkerPlan[]): MarkerPlan[] => plans.filter((x) => x.total > plans[0].total - CLOSE).slice(0, MOST)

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
  const sums = close.map(() => 0)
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

/** What one play of a plan comes to. `choose` is how everybody plays meanwhile. */
export function rehearse(state: GameState, me: PlayerId, { action, deal }: Rehearsal, choose: (state: GameState, player: PlayerId, seed: number) => GameAction, seed = 0): number {
  const own = seed * 7919 + state.actionHistory.length * 31 + deal
  return playedOut(imagined(state, me, own), me, action, own, choose)
}

/** What the position is worth to the player at the start of the next turn (or as many turns ahead as `ahead` says), or the end of the game; -Infinity if the plan can't be carried out. */
function playedOut(from: GameState, me: PlayerId, plan: GameAction, seed: number, choose: (state: GameState, player: PlayerId, seed: number) => GameAction): number {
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
      const next = who && step(s!, choose(s!, who, seed + i))
      if (!next) break
      s = next
    }
  })
  const ctx = contextFor(s, null)
  return new Evaluator(ctx, me).value(ctx)
}
