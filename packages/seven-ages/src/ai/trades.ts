// What a trade is likely to bring one of the player's empires: used to pick a
// partner (./player.ts) and to tell what progress is to be had
// (./goals/opportunities.ts).

import type { Ctx } from '../engine/context.ts'
import { ALL_CARDS, cardById } from '../data/cards/index.ts'
import { END_GLORY, isDark, LAST_LEVEL } from '../data/progress.ts'
import { actionEffect, hasEffect, leaderTypeCount } from '../engine/query.ts'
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

/** How many cards of the deck are worth less than a value, and how many at most as much. */
const shareUpTo = (most: number, less: boolean): number => ALL_CARDS.filter((c) => (less ? c.value < most : c.value <= most)).length / ALL_CARDS.length

/**
 * The chance to win with this lead over the other side before its card. It picks from its whole hand, whose size everybody
 * sees, and will play the card that wins if it has one: a lead over an average card is worth little against six cards
 * (Claude's reading of its games, 27 Dec 2026: 3 of 26 trades taken for 79% were won). A tie counts half.
 */
export function chanceToWin(lead: number, cards: number): number {
  if (!WEIGHTS.wholeHand) return 1 / (1 + Math.exp(-(lead - WEIGHTS.averageCard) / WEIGHTS.tradeDoubt))
  const n = Math.max(1, cards)
  return (shareUpTo(lead, true) ** n + shareUpTo(lead, false) ** n) / 2
}

/** How likely a trade is to be won, and what winning makes. `card`: the value of the card the player would offer. */
export function tradeOdds(ctx: Ctx, empireId: EmpireId, partnerId: EmpireId, card: number): TradeOdds {
  const [e, x] = [ctx.g.empires[empireId], ctx.g.empires[partnerId]]
  const mine = tradeValue(ctx, e).total + card * (actionEffect(ctx, e, 'gazumped') ? 2 : 1)
  const theirs = tradeValue(ctx, x).total + WEIGHTS.averageCard
  const win = chanceToWin(mine - tradeValue(ctx, x).total, ctx.g.players[x.owner]?.hand.length ?? 1)
  // One level for winning, one for having chosen to trade, one more from a more advanced partner (05.009).
  // Crack Trader doubles what the winner makes, Joint Venture adds one to less than three.
  // An Autocracy makes one less of a trade it starts.
  const plain = 2 + (x.level > e.level ? 1 : 0) - (WEIGHTS.govern && hasEffect(ctx, e.id, 'autocracy') ? 1 : 0)
  const levels = warStops(ctx) ? 1 : plain * (actionEffect(ctx, e, 'crackTrader') ? 2 : 1) + (plain < 3 && actionEffect(ctx, e, 'jointVenture') ? 1 : 0)
  return { win, mine, theirs, levels }
}

/**
 * Glory a Harvest that goes with each level of progress, among empires with as many units and areas, as old, and paid as much
 * lately (13,136 empire turns of 124 games, 29 Dec 2026: 0.09 over the next three Harvests, 0.095 over five, 0.077 over eight).
 */
const A_LEVEL = 0.09
/** Turns ahead that was seen over: the test games end after 14. */
const SEEN = 13
/** Of what a rival gains, how much is lost to one player: there are about four to share it. */
const A_RIVAL = 0.25
/** The same by the players there are: between two, all of it is lost to the other. */
const aRival = (ctx: Ctx): number => (WEIGHTS.handed ? 1 / Math.max(1, Object.keys(ctx.g.players).length - 1) : A_RIVAL)

/**
 * Whether a World war keeps everybody where they are: nobody rises by itself (10.005), and a trade brings one level. One began on turn 51 of a test game, and on
 * turn 94 nobody had reached the end: the highest had risen by one (31 Dec 2026).
 */
export const warStops = (ctx: Ctx): boolean => Boolean(WEIGHTS.lasts) && Boolean(ctx.opts.artefactEffects) && ctx.g.worldWar !== null

/** What it counts for to win the game, beside the glory: about what lies between first and last after a full game. */
const VICTORY = 50
/** By how much the lead of the first player over the second changes in a turn; it goes with the root of the turns: 17, 22 and 28 over three, five and eight (13, 21 and 29 in 24 games of five, turns 22 to 30, 31 Dec 2026). */
const SWING = 10
/** Won trades away from the end from which one is made for it. */
const IN_SIGHT = 4
/**
 * What levels that lead past the last one are worth to an empire's player: the glory for it (12.001), and the game won or lost as it stands, against the
 * chance of winning it if it goes on. The leader wants it over, the others don't. One further off is a part of the way. Without this games stood on level 49, a
 * Dark age that only a trade leads out of, for up to 14 turns: a won trade there counted for nothing (31 Dec 2026).
 */
function finishing(ctx: Ctx, turns: number, y: Empire, up: number): number {
  if (y.level > LAST_LEVEL || up <= 0) return 0
  const trades = Math.ceil((LAST_LEVEL + 1 - y.level) / up)
  if (trades > IN_SIGHT) return 0
  const { players } = ctx.g
  const lead = (players[y.owner]?.glory ?? 0) - Math.max(0, ...Object.keys(players).filter((p) => p !== y.owner).map((p) => players[p].glory))
  const paid = END_GLORY * (hasEffect(ctx, y.id, 'moonLanding') ? 2 : 1)
  const stays = 1 / (1 + Math.exp((-1.7 * lead) / (SWING * Math.sqrt(Math.max(1, turns)))))
  const worth = paid + VICTORY * ((lead + paid > 0 ? 1 : 0) - stays)
  return trades === 1 ? worth : Math.max(0, worth) / trades
}

/** Glory a level more brings an empire over the turns ahead, one after another. */
const more = (ctx: Ctx, turns: number, y: Empire, up: number): number => {
  const scientist = leaderTypeCount(ctx, y.id, 'scientist') > 0
  const still = warStops(ctx)
  const on = A_LEVEL * (climb(Math.min(LAST_LEVEL, y.level + (still ? Math.min(1, up) : up)), turns, scientist, still) - climb(y.level, turns, scientist, still))
  return on + (WEIGHTS.finish ? finishing(ctx, turns, y, still ? Math.min(1, up) : up) : 0)
}

/** The levels an empire stands on in the turns ahead, added up. One comes by itself each turn, but in a Dark age, unless a Scientist sees through it (10.002), or while a World war lasts (10.005). */
function climb(level: number, turns: number, scientist: boolean, still: boolean): number {
  let sum = 0
  for (let t = 0, at = level; t < Math.min(turns, SEEN); t++) {
    sum += at
    if (!still && at < LAST_LEVEL && (scientist || !isDark(at))) at++
  }
  return sum
}

/**
 * Glory over the turns ahead from the levels a trade may bring. What it brings at once is the smaller part: an empire in a Dark age
 * stands still until it trades, and then goes on by itself to the next. In those games a trade on level 7 led to 4 levels more after
 * three turns and to 6 after five, the empires that did something else made 0.6 and 1.4. Judged by its levels alone, a full game
 * spent 161 of its first 300 empire turns in Dark ages.
 */
export function progressAhead(ctx: Ctx, turns: number, empireId: EmpireId, partnerId: EmpireId | 'deck', { win, levels }: TradeOdds): number {
  const e = ctx.g.empires[empireId]
  if (partnerId === 'deck') return win * more(ctx, turns, e, levels)
  const x = ctx.g.empires[partnerId]
  const theirs = more(ctx, turns, x, 1 + (e.level > x.level ? 1 : 0))
  return win * more(ctx, turns, e, levels) - (1 - win) * (x.owner === e.owner ? -theirs : aRival(ctx) * theirs)
}

/** The same against the deck, which is all an empire with nobody in Range can trade with (05.001): one card is drawn, whatever it is worth. */
export function deckOdds(ctx: Ctx, empireId: EmpireId, card: number): TradeOdds {
  const mine = tradeValue(ctx, ctx.g.empires[empireId]).total + card
  return { win: (shareUpTo(mine, true) + shareUpTo(mine, false)) / 2, mine, theirs: WEIGHTS.averageCard, levels: 2 }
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
  return { ...odds, won, gain: win * won + (1 - win) * (lost + 0.03 * WEIGHTS.averageCard) + (WEIGHTS.sense ? progressAhead(ctx, ev.turns, empireId, partnerId, odds) : 0) }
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
  const win = chanceToWin(side(e, card) - (x ? side(x, WEIGHTS.averageCard) - WEIGHTS.averageCard : 0), x ? g.players[x.owner].hand.length : 1)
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

/**
 * What each card offered in the trade being made is worth: the glory it wins or keeps the other side from, by the chance that it wins, less what is given away
 * with it. The cards change hands, so a rival may start the empire on it the next turn: of 221 cards the computer player handed over in 48 games of two
 * (30 Dec 2026) 49 were used against it, while it only looked for the cheapest that would surely win. `worth`: what a card is worth to a player.
 */
export function offers(ctx: Ctx, turns: number, trade: TradeState, mine: EmpireId, cards: readonly number[], worth: (player: PlayerId, cardId: number) => number): number[] {
  const { empires, players } = ctx.g
  const e = empires[mine]
  const x = empires[mine === trade.empireId ? trade.partner : trade.empireId]
  const lead = tradeValue(ctx, e).total - tradeValue(ctx, x).total
  const times = actionEffect(ctx, e, 'gazumped') ? 2 : 1
  const kin = x.owner === e.owner
  const stake = more(ctx, turns, e, levelsIfWon(ctx, trade, e).total) + (kin ? -1 : aRival(ctx)) * more(ctx, turns, x, levelsIfWon(ctx, trade, x).total)
  const hand = players[x.owner]?.hand.length ?? 1
  const price = (c: number) => (kin ? 0 : A_CARD * ((e.owner ? worth(e.owner, c) : 0) + (x.owner ? aRival(ctx) * worth(x.owner, c) : 0)))
  const told = new Map(cards.map((c) => [c, chanceToWin(lead + times * cardById(c).value, hand) * stake - price(c)]))
  return [...cards].sort((a, b) => told.get(b)! - told.get(a)!)
}
/** Glory that goes with a card in the hand, for each point it is worth keeping: 0.9 over six Harvests for one of 0.6 on average (3,900 turns in 100 games, 29 Dec 2026). */
export const A_CARD = 1.5
