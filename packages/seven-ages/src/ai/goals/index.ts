// The computer player's goals, and its judgement with them in it. What a goal
// is and how to define one: ./goal.ts.

import type { Ctx } from '../../engine/context.ts'
import { contextFor, type GameState } from '../../rules.ts'
import type { PlayerId } from '../../types.ts'
import { Evaluator } from '../evaluate.ts'
import type { Finding, Goal, Verdict } from './goal.ts'
import { security } from './security.ts'

export type { Finding, Goal, Reason, ReasonPart, Verdict } from './goal.ts'

/** Every goal, in the order they were defined; what comes first is decided by what is at stake (`rankedGoals`). */
export const GOALS: Goal[] = [security]

/** The judge of a decision: what positions are worth to the player, the goals counted. */
export function judge(ctx: Ctx, me: PlayerId, goals: Goal[] = GOALS): Evaluator {
  const ev = new Evaluator(ctx, me)
  // Each assessed before any of them counts.
  const assessed = goals.map((goal) => goal.assess(ctx, me, ev))
  ev.goals = assessed
  return ev
}

export interface RankedFinding extends Finding {
  goal: Goal
  answer: Verdict
}

/** What the computer player makes of its goals in this position: verdicts that call for something first, then by the glory at stake. */
export function rankedGoals(state: GameState, me: PlayerId, goals: Goal[] = GOALS): RankedFinding[] {
  const ctx = contextFor(state, null)
  const ev = new Evaluator(ctx, me)
  return goals
    .flatMap((goal) => goal.assess(ctx, me, ev).findings.map((f) => ({ ...f, goal, answer: goal.verdicts.find((v) => v.id === f.verdict)! })))
    .sort((a, b) => Number(b.answer.tone === 'alarm') - Number(a.answer.tone === 'alarm') || b.stake - a.stake)
}
