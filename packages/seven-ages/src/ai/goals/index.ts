// The computer player's goals, and its judgement with them in it. What a goal
// is and how to define one: ./goal.ts.

import type { Ctx } from '../../engine/context.ts'
import { contextFor, type GameState } from '../../rules.ts'
import type { EmpireId, PlayerId } from '../../types.ts'
import { Evaluator } from '../evaluate.ts'
import type { Finding, Goal, Verdict } from './goal.ts'
import { prospectsOf, type Life } from './life.ts'
import { future } from './future.ts'
import { opportunities } from './opportunities.ts'
import { pressure } from './pressure.ts'
import { runaway } from './runaway.ts'
import { security } from './security.ts'
import { standing } from './standing.ts'

export type { Life } from './life.ts'
export type { Finding, Goal, Reason, ReasonPart, Verdict } from './goal.ts'

/** Every goal, in the order they were defined; what comes first is decided by what is at stake (`rankedGoals`). */
export const GOALS: Goal[] = [security, opportunities, runaway, pressure, future, standing]

/** Those that weigh on its moves. The others only tell what they find, so no decision spends time on them. */
const PLAYED = GOALS.filter((goal) => goal !== standing)

/** The judge of a decision: what positions are worth to the player, the goals counted. */
export function judge(ctx: Ctx, me: PlayerId, goals: Goal[] = PLAYED): Evaluator {
  const ev = new Evaluator(ctx, me)
  ev.goals = () => goals.map((goal) => ({ id: goal.id, ...goal.assess(ctx, me, ev) }))
  return ev
}

export interface RankedFinding extends Finding {
  goal: Goal
  answer: Verdict
}

/** How long each of the player's empires is likely to go on earning glory, the longest-lived and best placed first. */
export function livesOf(state: GameState, me: PlayerId): [EmpireId, Life][] {
  const ctx = contextFor(state, null)
  return [...prospectsOf(ctx, me, new Evaluator(ctx, me, true)).lives].sort(([, a], [, b]) => b.harvests - a.harvests || a.rank - b.rank)
}

/** What the computer player makes of its goals in this position: verdicts that call for something first, then by the glory at stake. */
export function rankedGoals(state: GameState, me: PlayerId, goals: Goal[] = GOALS): RankedFinding[] {
  const ctx = contextFor(state, null)
  const ev = new Evaluator(ctx, me, true)
  return goals
    .flatMap((goal) => goal.assess(ctx, me, ev).findings.map((f) => ({ ...f, goal, answer: goal.verdicts.find((v) => v.id === f.verdict)! })))
    .sort((a, b) => Number(b.answer.tone !== 'calm') - Number(a.answer.tone !== 'calm') || b.stake - a.stake)
}
