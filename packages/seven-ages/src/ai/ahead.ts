// Trying plans out some turns ahead, for an empire that earns too little (Lior,
// 28 Dec 2026, on leading questions for each glory category: "I don't know if
// the naive approach … is the right approach", and "Yes, let's try" to this).
//
// A plan is an order of actions, one a turn. What the empire builds, where it
// marches and what it adopts on the way is chosen as at the table, by the rules
// themselves on a copy of the game, and the plan is worth what the empire is
// paid at the Harvests. So nobody writes down what a category takes or what
// gets in the way of what: temples that cost the Production an expansion needed
// show in what is paid.
//
// Only the empire itself plays. The others stand still on the board, and their
// standing in each category grows as it usually does (`GROWTH`), so that a place
// that takes five turns to reach is judged by what it will take then. With
// everybody playing, each plan would take some twenty times as long.
//
// Of the orders of actions the most promising are played on from turn to turn,
// one for each first action, since that is what has to be decided now. They are
// played once more with other draws, or the plan that was lucky would win.

import { createRandom } from '@game-platform/sdk'
import type { Ctx } from '../engine/context.ts'
import { ambitionContest, ambitionExtras, ambitionStanding, gloryCategoriesOf } from '../engine/harvest.ts'
import { contextFor, gameDefinition, pendingOf, type GameState } from '../rules.ts'
import { templeGlory } from '../data/artefacts.ts'
import type { ActionKind, ActionMarker, Empire, EmpireId, GameAction, GloryCategory, PlayerId } from '../types.ts'
import { Evaluator, turnsLeft } from './evaluate.ts'
import { glance } from './events.ts'
import { lasting } from './goals/life.ts'
import { placed } from './goals/sources.ts'
import { imagined } from './rehearse.ts'
import { WEIGHTS } from './weights.ts'

/** What the best empires of a category add to it in a turn, as a share of what they have: 60 of its own games of five players, 28 Dec 2026. Progress grows on the copy itself. */
const GROWTH: Partial<Record<GloryCategory['kind'], number>> = { areas: 0.11, nonEuropean: 0.11, cities: 0.18, landUnits: 0.06, cavalry: 0.12, ships: 0.1, artefacts: 0.1, money: 0.13, religion: 0.15 }
/** Harvests counted beyond the last turn played, at what it earns then. */
const BEYOND = 4
/** Moves a turn of one empire never needs. */
const MOST_MOVES = 60

/** How everybody at the table chooses: given by ./player.ts, which goes by this file. */
export interface Player {
  choose: (state: GameState, player: PlayerId, seed: number) => GameAction
}

export interface Outcome {
  actions: ActionKind[]
  /** Glory at each Harvest played, and in all with those beyond. */
  paid: number[]
  total: number
}

/** What an empire would be paid `turns` from now, the others having grown meanwhile. */
export function paidThen(ctx: Ctx, e: Empire, turns: number): number {
  let n = 0
  for (const c of gloryCategoriesOf(ctx, e)) {
    const { line, rows } = c.kind === 'homeland' || c.kind === 'resource' || c.kind === 'religion' ? { line: null, rows: [] } : ambitionContest(ctx, e, c)
    if (!line) {
      n += ambitionStanding(ctx, e, c).glory
      continue
    }
    const grown = (1 + (GROWTH[c.kind] ?? 0)) ** turns
    n += placed(rows.find((r) => r.empireId === e.id)?.value ?? 0, rows.filter((r) => r.empireId !== e.id).map((r) => r.value * grown), c.n ?? 1)
  }
  for (const x of ambitionExtras(ctx, e)) {
    const own = x.rows.find((r) => r.empireId === e.id)?.value ?? 0
    if (!x.what.startsWith('temples of ') || !own) n += x.glory
    else {
      const grown = (1 + GROWTH.religion!) ** turns
      const ahead = x.rows.filter((r) => r.empireId !== e.id && r.value * grown >= own).length
      n += templeGlory(x.rows.length, ahead)
    }
  }
  return n
}

/** A plan played so far. */
interface Line {
  state: GameState
  out: Outcome
  /** What tells lines apart before they have paid: what the position is worth in all. */
  promise: number
}

/** One more turn of a line, the empire taking this action. */
function played(line: Line, me: PlayerId, empireId: EmpireId, action: ActionKind, player: Player, seed: number, left: number): Line {
  const i = line.out.paid.length + 1
  // Its own draws, the same for every plan at the same turn.
  const random = createRandom('seven-ages-ahead', seed + i)
  const step = (s: GameState, move: GameAction): GameState | null => {
    try {
      const r = gameDefinition.applyAction(s, move, random)
      return r.ok ? (r.state as GameState) : null
    } catch {
      return null
    }
  }
  return glance(true, () => {
    const { turn } = line.state.game
    let s = alone(line.state, me, empireId, action)
    for (let k = 0; k < MOST_MOVES && s.status === 'active' && s.game.turn === turn; k++) {
      const g = s.game
      const who = pendingOf(g)[0]
      if (!who) break
      // The others only do what they are asked, and play no cards.
      const idle: GameAction | null = g.reaction ? { type: 'REACT', playerId: who } : g.window ? { type: 'PASS_WINDOW', playerId: who } : g.step.kind === 'buyGlory' ? { type: 'BUY_GLORY', playerId: who, purchases: {} } : null
      const next = step(s, idle ?? player.choose(s, who, seed + k))
      if (!next) break
      s = next
    }
    const ctx = contextFor(s, null)
    const e = ctx.g.empires[empireId]
    const paid = [...line.out.paid, e ? paidThen(ctx, e, i) : 0]
    const total = paid.reduce((a, b) => a + b, 0) + paid[paid.length - 1] * lasting(Math.max(0, Math.min(BEYOND, left - i)))
    return { state: s, out: { paid, total, actions: [...line.out.actions, action] }, promise: e ? new Evaluator(ctx, me).value(ctx) : 0 }
  })
}

/** The position with nothing on the table but one marker of the empire's. */
function alone(state: GameState, me: PlayerId, empireId: EmpireId, action: ActionKind): GameState {
  const g = state.game
  const marker: ActionMarker = { id: 'ai-now', owner: me, face: action, empireId, flipped: false, usedAs: null }
  const empires = Object.fromEntries(Object.entries(g.empires).map(([id, e]) => [id, e.heresy ? { ...e, heresy: false } : e]))
  return { ...state, pendingPlayerIds: [me], game: { ...g, empires, window: undefined, markers: [marker], step: { kind: 'flip', action, player: me, passed: Object.keys(g.players).filter((p) => p !== me) } } }
}

/** What a position's worth beyond the glory paid counts for in which lines are played on. */
const PROMISE = 0.3
/** Destiny leaves the empire as it is: as a first action it tells what waiting a turn costs. */
const FIRST: ActionKind[] = ['production', 'trade', 'manoeuvre', 'civilise', 'destiny']
const THEN: ActionKind[] = ['production', 'trade', 'manoeuvre', 'civilise']

/** The best plan found for each action an empire could take now, the best first. */
export function plansAhead(state: GameState, me: PlayerId, empireId: EmpireId, player: Player, seed = 0): Outcome[] {
  const left = turnsLeft(contextFor(state, null))
  const start = (deal: number): Line => ({ state: imagined(state, me, deal), out: { paid: [], total: 0, actions: [] }, promise: 0 })
  const better = (a: Line, b: Line) => (b.out.total + PROMISE * b.promise > a.out.total + PROMISE * a.promise ? b : a)
  const next = (line: Line, action: ActionKind, deal: number) => played(line, me, empireId, action, player, deal, left)
  const own = seed * 7919 + state.actionHistory.length * 31
  let lines = FIRST.map((action) => next(start(own), action, own))
  for (let i = 1; i < Math.min(WEIGHTS.plans, left); i++) lines = lines.map((line) => THEN.map((action) => next(line, action, own)).reduce(better))
  return lines
    .map(({ out }) => {
      const again = out.actions.reduce((line, action) => next(line, action, own + 17), start(own + 17)).out
      return { ...out, paid: out.paid.map((n, i) => (n + again.paid[i]) / 2), total: (out.total + again.total) / 2 }
    })
    .sort((a, b) => b.total - a.total)
}
