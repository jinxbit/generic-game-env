// What an empire picked as a trade partner brings to the trade beyond its
// trade value (Lior, 25 Dec 2026: "show if the target empire has renaissance,
// or other trade enhancing abilities not reflected in the trade number"):
// artefacts, Scientists, its card's special and immediate glory, and the trade
// events played on it. What is already in the number (Printing's +1, Great
// Universities, Sweet Deal…; engine/query.ts tradeNumberParts) is left out.
// Each line is a rule of engine/trade.ts, read from public facts only: hand
// sizes, never the cards.
//
// The empire that starts the trade gets the same list for itself, shown above
// the partners (Lior, 25 Dec 2026: "Indicate which effects the playing empire
// has"), with what counts only for that side: Autocracy, trading twice, the
// events played on its own Trade.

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

/** The abilities `partner` would have in a trade that `trader` starts with it. "You" is the trader. */
export const tradePerks = (ctx: Ctx, partner: Empire, trader: Empire): TradePerk[] => perksOf(ctx, partner, trader)

/** The abilities `trader` has in a trade it starts, whoever the partner turns out to be. */
export const ownTradePerks = (ctx: Ctx, trader: Empire): TradePerk[] => perksOf(ctx, trader, null)

/** `x`'s abilities against `trader`, or, with none, as the side that starts the trade. */
function perksOf(ctx: Ctx, x: Empire, trader: Empire | null): TradePerk[] {
  const out: TradePerk[] = []
  const add = (name: string, short: string, text: string) => void out.push({ name, short, text })
  const has = (id: string) => hasEffect(ctx, x.id, id)
  const hand = ctx.g.players[x.owner]?.hand.length ?? 0
  const special = specialsOf(ctx, x)
  const other = trader ? 'your' : 'the partner’s'

  // The cards it plays.
  if (has('renaissance')) {
    // The first card leaves the hand, unless Computing takes it from the deck.
    const second = hand >= (has('computing') ? 1 : 2)
    add('Renaissance', second ? '2 cards' : 'no card for a 2nd', `May play a second card from hand, added to its total. ${second ? '' : 'Not now: '}${hand} card${hand === 1 ? '' : 's'} in hand.`)
  }
  if (has('computing')) add('Computing', 'may use the deck', 'May trade with the top card of the deck instead of one from hand.')
  if (actionEffect(ctx, x, 'gazumped')) add('Gazumped!', 'first card doubled', 'The first card it trades counts double.')
  if (actionEffect(ctx, x, 'grifter')) add('Grifter', 'may change its card', 'May change its card for another from hand once the cards are shown.')
  if (actionEffect(ctx, x, 'multilateralism')) add('Multilateralism', 'draws a card', 'Draws a card once the cards are shown and may trade that one instead. 1 glory if it wins.')
  if (actionEffect(ctx, x, 'rareCommodity')) add('Rare Commodity', 'may keep its cards', 'Decides whether the cards change hands.')

  // What only the side that starts the trade has.
  if (!trader) {
    if (special.tradeTwice) add('Special', 'may trade twice', 'May trade a second time in the same action.')
    if (has('autocracy')) add('Autocracy', '1 level less if it wins', 'A trade it starts and wins gains 1 level less.')
    if (actionEffect(ctx, x, 'crackTrader')) add('Crack Trader', 'winner’s levels doubled', 'Whoever wins the trade doubles its progress, 3 levels more at most.')
    if (actionEffect(ctx, x, 'jointVenture')) add('Joint Venture', '+1 level for both sides', 'Each side that progresses less than 3 levels progresses 1 more.')
  }

  // What it gains.
  if (has('printing')) add('Printing', '+1 level if won by 7+', 'If it wins by 7 or more, it may advance 1 level more.')
  const scientists = leaderTypeCount(ctx, x.id, 'scientist')
  if (scientists) add(scientists === 1 ? 'Scientist' : `Scientists ×${scientists}`, 'card if it wins', `If it wins, it draws ${scientists === 1 ? 'a card and keeps it' : `${scientists} cards and keeps one`}.`)
  if (has('capitalism')) add('Capitalism', 'glory if it wins, more money if not', `Winning gives it 1 glory. Otherwise, if it earns money, ${other} lowest card pays it twice.`)
  if (has('universalSuffrage')) add('Universal suffrage', 'paid for both sides’ cards', 'If it gains no level, it earns the value of both sides’ cards, not only the other side’s.')
  if (has('democracy') && !trader) add('Democracy', '$1 a card with another', 'If the partner is a Democracy too, each side gets 1 money per card traded.')
  if (has('democracy') && trader && hasEffect(ctx, trader.id, 'democracy')) add('Democracy', '$1 a card for both', 'Both sides are Democracies: each gets 1 money per card traded.')
  if (special.winTradeIncome === 'difference') add('Special', 'money if it wins', 'If it wins, it earns the difference between the two totals.')
  if (special.winTradeIncome === 'partnerCards') add('Special', 'money if it wins', `If it wins, it earns the value of ${other} cards.`)
  if (special.keepTradedCardsOnLoss) add('Special', 'keeps all cards if it loses', 'If it loses, it keeps the cards of both sides.')
  const swap = special.cavalrySwap
  if (swap && (!trader || trader.capital)) {
    const cavalry = Object.values(ctx.g.units).filter((u) => u.empireId === x.id && UNIT_TYPE[u.type].cls === 'cavalry').length
    if (cavalry >= swap.units) add('Special', trader ? 'may send you cavalry' : 'may send cavalry', `May send ${swap.units} of its cavalry to ${other} capital, as ${other} units, for ${swap.glory} glory.`)
  }
  for (const [on, words] of GLORY) {
    // The boxes beyond the original ones score from rules version 8 (engine/query.ts immediateGlory).
    if ((on === 'winTradeAdvanced' || on === 'tradeProgress') && !ctx.g.moreSpecials) continue
    if (on === 'winTradeAdvanced' && trader && trader.level <= x.level) continue
    const glory = (gloryCardOf(ctx, x).empire.immediateGlory ?? []).filter((x) => x.on === on).reduce((n, x) => n + x.glory, 0)
    const when = on === 'winTradeAdvanced' && !trader ? 'if it beats a more advanced empire' : words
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
