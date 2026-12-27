// What a trade is likely to bring one of the player's empires: used to pick a
// partner (./player.ts) and to tell what progress is to be had
// (./goals/opportunities.ts).

import type { Ctx } from '../engine/context.ts'
import { actionEffect } from '../engine/query.ts'
import { tradeValue } from '../engine/trade.ts'
import type { EmpireId } from '../types.ts'
import type { Evaluator } from './evaluate.ts'

/** What a card of another player's is taken to be worth. */
export const AVERAGE_CARD = 3

export interface TradeOutlook {
  /** The chance to win it, and with how much against what: trade values, each with a card. */
  win: number
  mine: number
  theirs: number
  /** Levels for winning it. */
  levels: number
  /** Glory it promises: the levels it may win and the money the cards bring, against what they give the other side. */
  gain: number
  /** Glory if won. */
  won: number
}

/** `ctx` is changed while it is asked, and put back. `card`: the value of the card the player would offer. */
export function tradeOutlook(ctx: Ctx, ev: Evaluator, empireId: EmpireId, partnerId: EmpireId, card: number): TradeOutlook {
  const [e, x] = [ctx.g.empires[empireId], ctx.g.empires[partnerId]]
  const mine = tradeValue(ctx, e).total + card * (actionEffect(ctx, e, 'gazumped') ? 2 : 1)
  const theirs = tradeValue(ctx, x).total + AVERAGE_CARD
  const win = 1 / (1 + Math.exp(-(mine - theirs) / 1.5))
  const now = ev.value(ctx)
  // One level for winning, one for having chosen to trade, one more from a more advanced partner (05.009).
  // Crack Trader doubles what the winner makes, Joint Venture adds one to less than three.
  const plain = 2 + (x.level > e.level ? 1 : 0)
  const levels = plain * (actionEffect(ctx, e, 'crackTrader') ? 2 : 1) + (plain < 3 && actionEffect(ctx, e, 'jointVenture') ? 1 : 0)
  e.level += levels
  const won = ev.value(ctx) - now
  e.level -= levels
  const more = 1 + (e.level > x.level ? 1 : 0)
  x.level += more
  const lost = ev.value(ctx) - now
  x.level -= more
  return { win, mine, theirs, levels, won, gain: win * won + (1 - win) * (lost + 0.03 * AVERAGE_CARD) }
}
