// An empire that has had its day. A player may only have so many empires, and
// one that earns nothing keeps a better one from being started: in 114 games
// of 14 turns the computer player kept two a game that took nothing at three
// Harvests or more running, some for thirteen.
//
// What an empire goes on to earn shows in what it took last. In those games
// (5 players, up to 3 empires each) one that took nothing at its last three
// Harvests earned about 1.25 at each one after, one that took 1 about 2.4,
// 2 about 3, 3 about 3.5; a new one 2.4 at each Harvest once it stood. So one
// is given up when a new one would earn more in the turns that are left, the
// two Harvests lost by changing over counted in.

import type { Ctx } from '../engine/context.ts'
import { empiresOf } from '../engine/query.ts'
import { startAge } from '../engine/start.ts'
import { maxEmpires } from '../engine/turn.ts'
import { cardById } from '../data/cards/index.ts'
import type { EmpireId, PlayerId } from '../types.ts'

const HARVESTS = 3
/** Glory at each Harvest to come: of an empire that took nothing lately, more for each it took, and of a new one. */
const LATER = 1.25
const LATER_EACH = 0.9
const NEW = 2.4
/** Harvests without either while one is given up and the next one started. */
const BETWEEN = 2
/** Further ahead than the games these numbers come from, everything is a guess. */
const MOST_TURNS = 12

/** What it took at each of its last Harvests on average; null for one that hasn't seen three. */
export function lately(ctx: Ctx, id: EmpireId): number | null {
  let [seen, took] = [0, 0]
  const { chronicle } = ctx.g
  for (let i = chronicle.length - 1; i >= 0 && seen < HARVESTS; i--) {
    const event = chronicle[i]
    if (event.kind !== 'harvest') continue
    const { lines = [], owners = {} } = (event.data ?? {}) as { lines?: { empireId: string; glory: number }[]; owners?: Record<string, string> }
    if (!(id in owners)) return null
    took += lines.reduce((n, l) => n + (l.empireId === id ? l.glory : 0), 0)
    seen++
  }
  return seen < HARVESTS ? null : took / HARVESTS
}

/** The player's empire best given up for a new one, and the glory that would bring; null where none is, there is room for another anyway, or no card in hand could take its place (yet: `anyCard`). */
export function outlived(ctx: Ctx, me: PlayerId, turns: number, anyCard = false): { id: EmpireId; gain: number } | null {
  const mine = empiresOf(ctx, me)
  if (mine.length < maxEmpires(ctx)) return null
  const left = Math.min(turns, MOST_TURNS)
  let worst: { id: EmpireId; gain: number } | null = null
  for (const e of mine) {
    const took = lately(ctx, e.id)
    if (took === null) continue
    const gain = NEW * (left - BETWEEN) - left * (LATER + LATER_EACH * Math.max(0, took))
    if (gain > 0 && gain > (worst?.gain ?? 0)) worst = { id: e.id, gain }
  }
  return worst && (anyCard || ctx.g.players[me].hand.some((c) => startable(ctx, c))) ? worst : null
}

function startable(ctx: Ctx, cardId: number): boolean {
  try {
    return !('problem' in startAge(ctx, cardById(cardId)))
  } catch {
    // A start the engine can't work out isn't one to count on.
    return false
  }
}
