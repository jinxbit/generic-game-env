// What an empire picked as a trade partner brings to the trade beyond its
// trade value (Lior, 25 Dec 2026: "show if the target empire has renaissance,
// or other trade enhancing abilities not reflected in the trade number"):
// artefacts, Scientists, its card's special and immediate glory, and the trade
// events played on it. What is already in the number (Printing's +1, Great
// Universities, Sweet Deal…; engine/query.ts tradeNumberParts) is left out.
// Each line is a rule of engine/trade.ts, read from public facts only: hand
// sizes, never the cards. What counts only for the side that starts the trade
// (Autocracy, trading twice) is left out too: a partner never does.

import type { Ctx } from '../engine/context.ts'
import { actionEffect, gloryCardOf, hasEffect, leaderTypeCount, specialsOf, UNIT_TYPE } from '../engine/query.ts'
import type { Empire, ImmediateGlory } from '../types.ts'

export interface TradePerk {
  /** Where it comes from: the artefact, leader, event, or "Special". */
  name: string
  /** A few words, for the partner's button. */
  short: string
  /** The whole rule, for the empire tooltip. */
  text: string
}

/** The abilities `partner` would have in a trade that `trader` starts with it. */
export function tradePerks(ctx: Ctx, partner: Empire, trader: Empire): TradePerk[] {
  const out: TradePerk[] = []
  const add = (name: string, short: string, text: string) => void out.push({ name, short, text })
  const has = (id: string) => hasEffect(ctx, partner.id, id)
  const hand = ctx.g.players[partner.owner]?.hand.length ?? 0
  const special = specialsOf(ctx, partner)

  // The cards it plays.
  if (has('renaissance')) {
    // The first card leaves the hand, unless Computing takes it from the deck.
    const second = hand >= (has('computing') ? 1 : 2)
    add('Renaissance', second ? '2 cards' : 'no card for a 2nd', `May play a second card from hand, added to its total. ${second ? '' : 'Not now: '}${hand} card${hand === 1 ? '' : 's'} in hand.`)
  }
  if (has('computing')) add('Computing', 'may use the deck', 'May trade with the top card of the deck instead of one from hand.')
  if (actionEffect(ctx, partner, 'gazumped')) add('Gazumped!', 'first card doubled', 'The first card it trades counts double.')
  if (actionEffect(ctx, partner, 'grifter')) add('Grifter', 'may change its card', 'May change its card for another from hand once the cards are shown.')
  if (actionEffect(ctx, partner, 'multilateralism')) add('Multilateralism', 'draws a card', 'Draws a card once the cards are shown and may trade that one instead. 1 glory if it wins.')
  if (actionEffect(ctx, partner, 'rareCommodity')) add('Rare Commodity', 'may keep its cards', 'Decides whether the cards change hands.')

  // What it gains.
  if (has('printing')) add('Printing', '+1 level if won by 7+', 'If it wins by 7 or more, it may advance 1 level more.')
  const scientists = leaderTypeCount(ctx, partner.id, 'scientist')
  if (scientists) add(scientists === 1 ? 'Scientist' : `Scientists ×${scientists}`, 'card if it wins', `If it wins, it draws ${scientists === 1 ? 'a card and keeps it' : `${scientists} cards and keeps one`}.`)
  if (has('capitalism')) add('Capitalism', 'glory if it wins, more money if not', 'Winning gives it 1 glory. Otherwise, if it earns money, your lowest card pays it twice.')
  if (has('universalSuffrage')) add('Universal suffrage', 'paid for both sides’ cards', 'If it gains no level, it earns the value of both sides’ cards, not only yours.')
  if (has('democracy') && hasEffect(ctx, trader.id, 'democracy')) add('Democracy', '$1 a card for both', 'Both sides are Democracies: each gets 1 money per card traded.')
  if (special.winTradeIncome === 'difference') add('Special', 'money if it wins', 'If it wins, it earns the difference between the two totals.')
  if (special.winTradeIncome === 'partnerCards') add('Special', 'money if it wins', 'If it wins, it earns the value of your cards.')
  if (special.keepTradedCardsOnLoss) add('Special', 'keeps all cards if it loses', 'If it loses, it keeps the cards of both sides.')
  const swap = special.cavalrySwap
  if (swap && trader.capital) {
    const cavalry = Object.values(ctx.g.units).filter((u) => u.empireId === partner.id && UNIT_TYPE[u.type].cls === 'cavalry').length
    if (cavalry >= swap.units) add('Special', 'may send you cavalry', `May send ${swap.units} of its cavalry to your capital, as your units, for ${swap.glory} glory.`)
  }
  for (const [on, when] of GLORY) {
    // The boxes beyond the original ones score from rules version 8 (engine/query.ts immediateGlory).
    if ((on === 'winTradeAdvanced' || on === 'tradeProgress') && !ctx.g.moreSpecials) continue
    if (on === 'winTradeAdvanced' && trader.level <= partner.level) continue
    const glory = (gloryCardOf(ctx, partner).empire.immediateGlory ?? []).filter((x) => x.on === on).reduce((n, x) => n + x.glory, 0)
    if (glory) add('Immediate glory', `+${glory} ${when}`, `Scores ${glory} glory ${when}.`)
  }
  return out
}

const GLORY: [ImmediateGlory['on'], string][] = [
  ['winTrade', 'if it wins'],
  ['winTradeAdvanced', 'if it beats you, more advanced'],
  ['tieTrade', 'on a tie'],
  ['tradeProgress', 'per level gained'],
]
