// What a goal of the computer player is (Lior, 27 Dec 2026: "I want the ai to
// assess goals", "to see how goals were assessed and prioritized", "different
// goals can be definable").
//
// A goal asks one question of each of the player's empires ("Is it safe?") and
// answers with one of a few verdicts of its own ("Threat", "No threat"), what
// is at stake in glory over the empire's life (./life.ts), and the reasons. The answers do two things, and only
// from this one assessment, so that what is shown is what is played by:
//
//   - they are shown, the most at stake first (../../view/table/GoalsPanel.tsx);
//   - they weigh on every choice (`Assessment.worth`, added to what a position
//     is worth, ../evaluate.ts): a move that takes away a threat is worth what
//     was at stake.
//
// To define another: write its file beside ./security.ts and add it to GOALS
// (./index.ts). The panel shows whatever a goal says, without knowing it.

import type { Ctx } from '../../engine/context.ts'
import type { AreaId, EmpireId, PlayerId } from '../../types.ts'
import type { Evaluator } from '../evaluate.ts'

/** An answer a goal can give. `alarm`: it calls for doing something against it; `chance`: for making use of it; `calm`: for nothing. */
export interface Verdict {
  id: string
  label: string
  tone: 'alarm' | 'chance' | 'calm'
  /** What it means, in a sentence. */
  means: string
}

/** One thing a verdict rests on, from none (0) to full (1), and how it was worked out. */
export interface ReasonPart {
  label: string
  value: number
  /** The figure to show for it, where that isn't `value` as a percentage. */
  shown?: string
  sum: string
}

/** One reason for a verdict, the weightiest first. */
export interface Reason {
  text: string
  /** What the verdict is made of, each part judged by itself. */
  parts: ReasonPart[]
  areas: AreaId[]
  /** The other empire it is about. */
  rival?: EmpireId
}

/** What a goal found for one of the player's empires, or about another player's. */
export interface Finding {
  empireId: EmpireId
  /** One of the goal's `verdicts`, by id. */
  verdict: string
  /** Glory at stake over the empire's life, weighed by how likely it is: what the findings of all goals are ranked by. */
  stake: number
  reasons: Reason[]
}

/** `& {}` keeps the known names in an editor's list, while any goal's id will do. */
export type GoalId = string & {}

export interface Assessment {
  /** The goal's. */
  id: GoalId
  findings: Finding[]
  /** What the goal adds to (or, below 0, takes from) the worth of a position a move or a few away from the one assessed, in glory. Called thousands of times a turn. `rates`: the glory each empire would take at a Harvest there. */
  worth: (ctx: Ctx, rates: ReadonlyMap<EmpireId, number>) => number
  /** How much more than otherwise another empire of the player's own is wanted: 0.5 is half as much again. */
  urgency?: number
  /** Areas on the way to something it wants, worth marching through even in the player's own land. */
  towards?: ReadonlySet<AreaId>
}

export interface Goal {
  id: string
  name: string
  /** The question it asks of an empire. */
  question: string
  /** What its `stake` is called: 'glory at stake'. */
  stake: string
  verdicts: Verdict[]
  /** `ev` judges positions without any goal's say. It may look only at what the player may know (../player.ts). */
  assess: (ctx: Ctx, me: PlayerId, ev: Evaluator) => Omit<Assessment, 'id'>
}
