// What a trade is likely to bring one of the player's empires: used to pick a
// partner (./player.ts) and to tell what progress is to be had
// (./goals/opportunities.ts).

import type { Ctx } from '../engine/context.ts'
import { cardById } from '../data/cards/index.ts'
import { actionEffect } from '../engine/query.ts'
import { levelsIfWon, tradeValue } from '../engine/trade.ts'
import type { Empire, EmpireId, PlayerId, TradeState } from '../types.ts'
import type { Evaluator } from './evaluate.ts'
import { WEIGHTS } from './weights.ts'

export interface TradeOdds {
  /** The chance to win it, and with how much against what: trade values, each with a card. */
  win: number
  mine: number
  theirs: number
  /** Levels for winning it. */
  levels: number
}

export interface TradeOutlook extends TradeOdds {
  /** Glory it promises: the levels it may win and the money the cards bring, against what they give the other side. */
  gain: number
  /** Glory if won. */
  won: number
}

/** How likely a trade is to be won, and what winning makes. `card`: the value of the card the player would offer. */
export function tradeOdds(ctx: Ctx, empireId: EmpireId, partnerId: EmpireId, card: number): TradeOdds {
  const [e, x] = [ctx.g.empires[empireId], ctx.g.empires[partnerId]]
  const mine = tradeValue(ctx, e).total + card * (actionEffect(ctx, e, 'gazumped') ? 2 : 1)
  const theirs = tradeValue(ctx, x).total + WEIGHTS.averageCard
  const win = 1 / (1 + Math.exp(-(mine - theirs) / WEIGHTS.tradeDoubt))
  // One level for winning, one for having chosen to trade, one more from a more advanced partner (05.009).
  // Crack Trader doubles what the winner makes, Joint Venture adds one to less than three.
  const plain = 2 + (x.level > e.level ? 1 : 0)
  const levels = plain * (actionEffect(ctx, e, 'crackTrader') ? 2 : 1) + (plain < 3 && actionEffect(ctx, e, 'jointVenture') ? 1 : 0)
  return { win, mine, theirs, levels }
}

/** The same with the glory it promises. `ctx` is changed while it is asked, and put back. */
export function tradeOutlook(ctx: Ctx, ev: Evaluator, empireId: EmpireId, partnerId: EmpireId, card: number): TradeOutlook {
  const [e, x] = [ctx.g.empires[empireId], ctx.g.empires[partnerId]]
  const odds = tradeOdds(ctx, empireId, partnerId, card)
  const { win, levels } = odds
  const now = ev.value(ctx)
  e.level += levels
  const won = ev.value(ctx) - now
  e.level -= levels
  const more = 1 + (e.level > x.level ? 1 : 0)
  x.level += more
  const lost = ev.value(ctx) - now
  x.level -= more
  return { ...odds, won, gain: win * won + (1 - win) * (lost + 0.03 * WEIGHTS.averageCard) }
}

/** Glory the trade being made promises this side, the cards played on it counted (rules version 62: they are played once the partner is known). `ctx` is changed while it is asked, and put back. */
export function tradeUnderWay(ctx: Ctx, me: PlayerId, ev: Evaluator, trade: TradeState): number {
  const g = ctx.g
  const starts = g.empires[trade.empireId].owner === me
  const e = g.empires[starts ? trade.empireId : trade.partner]
  if (!e || e.owner !== me) return 0
  const other = starts ? trade.partner : trade.empireId
  const x = other === 'deck' ? null : g.empires[other]
  const card = Math.max(0, ...g.players[me].hand.map((c) => cardById(c).value))
  const side = (y: Empire, c: number) => tradeValue(ctx, y).total + c * (actionEffect(ctx, y, 'gazumped') ? 2 : 1)
  const win = 1 / (1 + Math.exp(-(side(e, card) - (x ? side(x, WEIGHTS.averageCard) : WEIGHTS.averageCard)) / WEIGHTS.tradeDoubt))
  const now = ev.value(ctx)
  // Joint Venture brings the side that doesn't win a level too.
  const consolation = actionEffect(ctx, g.empires[trade.empireId], 'jointVenture') ? 1 : 0
  const mine = levelsIfWon(ctx, trade, e).total
  const theirs = x ? levelsIfWon(ctx, trade, x).total : 0
  const worth = (up: number, them: number) => {
    e.level += up
    if (x) x.level += them
    const value = ev.value(ctx) - now
    e.level -= up
    if (x) x.level -= them
    return value
  }
  return win * worth(mine, consolation) + (1 - win) * (worth(consolation, theirs) + 0.03 * WEIGHTS.averageCard)
}
