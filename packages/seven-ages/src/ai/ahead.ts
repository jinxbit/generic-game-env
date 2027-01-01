// Trying plans out some turns ahead, for an empire that earns too little (Lior,
// 28 Dec 2026, on leading questions for each glory category: "I don't know if
// the naive approach … is the right approach", and "Yes, let's try" to this).
//
// A plan is an order of actions, one a turn. What the empire builds, where it
// marches and what it adopts on the way is chosen as at the table, by the rules
// themselves on a copy of the game, and the plan is worth what the empire is
// paid at the Harvests, and what it brings or costs everybody else there: a religion
// followed without leading only feeds the others. So nobody writes down what a category takes or what
// gets in the way of what: temples that cost the Production an expansion needed
// show in what is paid.
//
// Only the empire itself plays. The others stand still on the board, and their
// standing in each category grows as far as they have room to (./room.ts), so that
// a place that takes five turns to reach is judged by what it will take then. With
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
import type { ActionKind, ActionMarker, Empire, EmpireId, GameAction, PlayerId } from '../types.ts'
import { Evaluator, sorted, turnsLeft } from './evaluate.ts'
import { glance } from './events.ts'
import { lasting } from './goals/life.ts'
import { placed } from './goals/sources.ts'
import { imagined } from './rehearse.ts'
import { Room } from './room.ts'
import { WEIGHTS } from './weights.ts'

/** Harvests counted beyond the last turn played, at what it would earn halfway through them. */
const BEYOND = 4
/**
 * What a new empire earns more at the Harvests to come than at its second: 1.8 then, 2.3 on average over the four after it, those that didn't last
 * counted as nothing (1,043 empires started in turns 4 to 7 of its own games, 28 Dec 2026).
 */
const RISE = 0.4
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
  /** What changes for all the other empires at each: the player's own in full, less the rivals' share. */
  others: number[]
  total: number
}

/** What an empire would be paid at a Harvest `turns` from now, if it stood still while the others grew as they have room to (./room.ts). */
export function paidThen(position: Ctx, e: Empire, turns: number, room = new Room(sorted(position))): number {
  const ctx = sorted(position)
  const { empires } = ctx.g
  let n = 0
  for (const c of gloryCategoriesOf(ctx, e)) {
    const { line, rows } = c.kind === 'homeland' || c.kind === 'resource' || c.kind === 'religion' ? { line: null, rows: [] } : ambitionContest(ctx, e, c)
    if (!line) {
      n += ambitionStanding(ctx, e, c).glory
      continue
    }
    n += placed(rows.find((r) => r.empireId === e.id)?.value ?? 0, rows.filter((r) => r.empireId !== e.id).map((r) => r.value + room.growth(empires[r.empireId], c, turns)), c.n ?? 1)
  }
  return n + faithThen(ctx, e, turns, room)
}

/** What its religions would pay an empire `turns` from now, if it built no more temples while the others who follow them did as they have room to. */
export function faithThen(ctx: Ctx, e: Empire, turns: number, room: Room): number {
  let n = 0
  for (const x of ambitionExtras(ctx, e)) {
    const own = x.rows.find((r) => r.empireId === e.id)?.value ?? 0
    if (!x.what.startsWith('temples of ') || !own) n += x.glory
    else n += templeGlory(x.rows.length, x.rows.filter((r) => r.empireId !== e.id && r.value + room.temples(ctx.g.empires[r.empireId], turns) >= own).length)
  }
  return n
}

/** A plan played so far. */
interface Line {
  state: GameState
  /** The empire it is about; null once that is given up, until another is started. */
  empireId: EmpireId | null
  /** Whether that took another's place. */
  newcomer: boolean
  out: Outcome
  /** What tells lines apart before they have paid: what the position is worth in all. */
  promise: number
}

/** One more turn of a line, the empire taking this action. */
function played(line: Line, me: PlayerId, empireId: EmpireId | null, action: ActionKind, player: Player, seed: number, left: number, elsewhere: number): Line {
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
    const { turn, empires: before } = line.state.game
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
    // A new empire is followed from the turn it starts in.
    const e = Object.values(ctx.g.empires).find((x) => (empireId ? x.id === empireId : x.owner === me && !before[x.id]))
    const room = new Room(sorted(ctx))
    const paid = [...line.out.paid, e ? paidThen(ctx, e, i, room) : 0]
    const ev = new Evaluator(ctx, me)
    const others = [...line.out.others, ev.elsewhere(ctx, e?.id ?? empireId) - elsewhere]
    const more = Math.max(0, Math.min(BEYOND, left - i))
    const young = e && line.newcomer
    const later = !e ? 0 : young ? paid[i - 1] + RISE : paidThen(ctx, e, i + more / 2, room)
    const beyond = more ? lasting(more) * (later + others[i - 1]) : 0
    const total = [...paid, ...others].reduce((a, b) => a + b, 0) + beyond
    return { state: s, empireId: e?.id ?? null, newcomer: line.newcomer || !empireId, out: { paid, others, total, actions: [...line.out.actions, action] }, promise: e ? ev.value(ctx) : 0 }
  })
}

/** The position with nothing on the table but one marker of the empire's. */
export function alone(state: GameState, me: PlayerId, empireId: EmpireId | null, action: ActionKind): GameState {
  const g = state.game
  const marker: ActionMarker = { id: 'ai-now', owner: me, face: action, empireId, flipped: false, usedAs: null }
  const empires = Object.fromEntries(Object.entries(g.empires).map(([id, e]) => [id, e.heresy ? { ...e, heresy: false } : e]))
  return { ...state, pendingPlayerIds: [me], game: { ...g, empires, window: undefined, markers: [marker], step: { kind: 'flip', action, player: me, passed: Object.keys(g.players).filter((p) => p !== me) } } }
}

/** What a position's worth beyond the glory paid counts for in which lines are played on. */
const PROMISE = 0.3
/** Destiny leaves the empire as it is: as a first action it tells what waiting a turn costs. */
export const FIRST: ActionKind[] = ['production', 'trade', 'manoeuvre', 'civilise', 'destiny']
const THEN: ActionKind[] = ['production', 'trade', 'manoeuvre', 'civilise']

/** After the second turn a line goes on with the best this many of the actions tried there: a quarter less to play, and in 26 empires the best first action changed twice, for 0.6 glory. */
const AGAIN = 2

/** The best plan found that starts with this action. Each is worked out by itself, so that several cores can share them (`thinking` in ./player.ts). */
export function planAhead(state: GameState, me: PlayerId, empireId: EmpireId, first: ActionKind, player: Player, seed = 0): Outcome {
  const now = contextFor(state, null)
  const left = turnsLeft(now)
  const elsewhere = new Evaluator(now, me).elsewhere(now, empireId)
  const start = (deal: number): Line => ({ state: imagined(state, me, deal), empireId, newcomer: false, out: { paid: [], others: [], total: 0, actions: [] }, promise: 0 })
  const worth = (line: Line) => line.out.total + PROMISE * line.promise
  const next = (line: Line, action: ActionKind, deal: number) => played(line, me, line.empireId, action, player, deal, left, elsewhere)
  const own = seed * 7919 + state.actionHistory.length * 31
  let line = next(start(own), first, own)
  // Giving it up makes room for another, which starts in the next turn.
  let tries: ActionKind[] = first === 'discard' ? ['start'] : THEN
  for (let i = 1; i < Math.min(WEIGHTS.plans, left); i++) {
    const ways = tries.map((action) => next(line, action, own)).sort((a, b) => worth(b) - worth(a))
    tries = tries[0] === 'start' ? THEN : ways.slice(0, AGAIN).map(({ out }) => out.actions[i])
    line = ways[0]
  }
  const { out } = line
  const again = out.actions.reduce((so, action) => next(so, action, own + 17), start(own + 17)).out
  const both = (a: number[], b: number[]) => a.map((n, i) => (n + b[i]) / 2)
  return { ...out, paid: both(out.paid, again.paid), others: both(out.others, again.others), total: (out.total + again.total) / 2 }
}
