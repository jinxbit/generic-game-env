// 3. Trade and progress (05.001-05.033).
//
//   TRADE_WITH (an empire of another player in Range, or the deck when none
//   is; TRADE_BACK returns to that choice while no card is played) → both
//   sides play a card in secret (TRADE_CARD; Computing may use the
//   deck; Renaissance a second card) → reveal and work out the result →
//   both sides settle (TRADE_SETTLE: levels to take, which Scientist card to
//   keep, gifts) → the cards change hands.

import { cardById } from '../data/cards/index.ts'
import { ARTEFACT_BY_ID } from '../data/artefacts.ts'
import { MONEY_CAP } from '../data/progress.ts'
import type { ActionMarker, Empire, EmpireId, LevelPart, PlayerId, TradeState, UnitId } from '../types.ts'
import { chronicle, fail, laterDid, list, newId, playerName, power, say, type Ctx } from './context.ts'
import { closePrompt, openPrompt } from './setup.ts'
import {
  actionEffect,
  actionEffectArg,
  commonElephants,
  drawCheck,
  elephantsOver,
  hasElephantArea,
  eventLeaders,
  addMoney,
  areasOf,
  arrived,
  poolLeft,
  removeUnit,
  UNIT_TYPE,
  drawCard,
  empiresInRange,
  empireGlory,
  hasEffect,
  immediateGlory,
  inRangeOfEmpire,
  leaderTypeCount,
  setLevel,
  specialsOf,
  takeFromHand,
  tradeNumberParts,
  type NumberPart,
} from './query.ts'
import { finishMarker } from './turn.ts'
import { involvedInAction, openWindow } from './windows.ts'

/** Empires of other players this empire may trade with (05.001-05.003), preferring ones that haven't traded this turn. */
export function tradePartners(ctx: Ctx, e: Empire): EmpireId[] {
  const inRange = empiresInRange(ctx, e, Object.values(ctx.g.empires).filter((x) => x.owner !== e.owner))
  const fresh = inRange.filter((x) => x.tradedTurn !== ctx.g.turn)
  return (fresh.length ? fresh : inRange).map((x) => x.id)
}

export function beginTrade(ctx: Ctx, marker: ActionMarker, e: Empire): void {
  ctx.g.step = { kind: 'tradePartner', marker: marker.id, player: marker.owner, empireId: e.id }
}

function choseTrade(ctx: Ctx, empireId: EmpireId): boolean {
  return ctx.g.markers.some((m) => m.empireId === empireId && (m.face === 'trade' || m.usedAs === 'trade'))
}

export function tradeWith(ctx: Ctx, player: PlayerId, partner: EmpireId | 'deck'): void {
  const g = ctx.g
  const step = g.step
  if (step.kind !== 'tradePartner' || step.player !== player) fail('You are not choosing a trade partner.')
  const e = g.empires[step.empireId]
  const options = tradePartners(ctx, e)
  if (partner === 'deck') {
    if (options.length) fail('An empire is within Range: you must trade with an empire (05.001).')
  } else if (!options.includes(partner)) {
    fail('Choose an empire of another player within Range (one that hasn’t traded this turn, if possible).')
  }
  let partnerChoseTrade = false
  let flipped: string | undefined
  if (partner !== 'deck') {
    partnerChoseTrade = choseTrade(ctx, partner)
    // 05.005: a partner that chose Trade flips its marker now; this trade completes both actions.
    const theirs = g.markers.find((m) => m.empireId === partner && m.face === 'trade' && !m.flipped)
    if (theirs) {
      theirs.flipped = true
      theirs.usedAs = 'trade'
      flipped = theirs.id
      say(ctx, `${g.empires[partner].name} had chosen to trade too; this trade completes both actions.`)
    }
  }
  const waiting = [player]
  if (partner !== 'deck') waiting.push(g.empires[partner].owner)
  const trade: TradeState = {
    empireId: e.id,
    partner,
    partnerChoseTrade,
    prompt: openPrompt(ctx),
    cards: {},
    waiting: [...new Set(waiting)],
    round: 1,
    scientistDraw: null,
    result: null,
    settling: [],
    computingDeck: {},
    ...(step.again ? { second: true } : {}),
    ...(flipped ? { flippedMarker: flipped } : {}),
  }
  g.step = { kind: 'trade', marker: step.marker, player, trade }
  say(ctx, `${e.name} trade with ${partner === 'deck' ? 'the deck' : g.empires[partner].name}.`)
  // Rules version 22 (hotseat): Crack Trader is played now that the partner is known, before any card is put up (RULES.md AMBIG-34).
  const marker = g.markers.find((m) => m.id === step.marker) ?? null
  if (g.crackTraderAtTrade && openWindow(ctx, 'tradeBegun', marker, e, involvedInAction(ctx, e))) return
  autoPlayEmptyHands(ctx)
}

/** Rules version 62: a side that played its last card as an event on the trade trades with the top of the deck (05.006). */
export function tradeAfterEvents(ctx: Ctx): void {
  const g = ctx.g
  if (g.tradeCardsOnTrade && g.step.kind === 'trade' && g.step.trade.round === 1 && g.step.trade.waiting.some((p) => !g.players[p].hand.length)) autoPlayEmptyHands(ctx)
}

/** The 'tradeBegun' window has closed: the trade goes on to its cards. */
export function resumeTrade(ctx: Ctx): void {
  if (ctx.g.step.kind === 'trade') autoPlayEmptyHands(ctx)
}

/**
 * Back to "Trade with whom?" (Lior, 20 Dec 2026): the trader may change their
 * mind about the partner without an Undo, but only while nothing is on the
 * table yet: first round, no card played by either side (an empty hand's
 * automatic deck card counts). Whatever choosing the partner did is put back:
 * the partner's own Trade marker is unflipped and the card prompt closed.
 */
export function tradeBack(ctx: Ctx, player: PlayerId): void {
  const g = ctx.g
  const step = g.step
  if (step.kind !== 'trade' || step.player !== player) fail('You are not trading now.')
  const t = step.trade
  if (t.eventPlayed) fail('A card was played on this trade: the partner can no longer be changed.')
  if (t.round !== 1 || Object.values(t.cards).some((c) => c.length) || !t.waiting.includes(player) || t.result) fail('A card is already on the table: the partner can no longer be changed.')
  if (t.flippedMarker) {
    const theirs = g.markers.find((m) => m.id === t.flippedMarker)
    if (theirs) {
      theirs.flipped = false
      theirs.usedAs = null
    }
  }
  closePrompt(ctx, t.prompt)
  g.step = { kind: 'tradePartner', marker: step.marker, player, empireId: t.empireId, ...(t.second ? { again: true } : {}) }
  say(ctx, `${g.empires[t.empireId]?.name ?? 'The empire'} look for another trade partner.`)
}

/** The effects of cards played on a single trade (rules version 62, ./cardEventsReact.ts onTradeCard). */
const ON_TRADE = ['jointVenture', 'grifter', 'multilateralism', 'rareCommodity', 'gazumped']

/** The trade is off: each player still in the game takes back the cards they put up; the rest are discarded. */
export function takeTradeCardsBack(ctx: Ctx, t: TradeState): void {
  const g = ctx.g
  for (const [who, put] of Object.entries(t.cards)) {
    // A completed trade still names its cards, but they have changed hands.
    const cards = put.filter((c) => g.table.includes(c))
    g.table = g.table.filter((c) => !cards.includes(c))
    if (ctx.seats.includes(who)) g.players[who].hand.push(...cards)
    else g.discard.push(...cards)
  }
  t.cards = {}
}

/** The partner of a trade not yet decided has left the game (engine/leave.ts): the trader looks for another. */
export function leaveTrade(ctx: Ctx): void {
  const g = ctx.g
  const step = g.step
  if (step.kind !== 'trade' || step.trade.result || step.trade.partner === 'deck' || g.empires[step.trade.partner]) return
  const t = step.trade
  takeTradeCardsBack(ctx, t)
  closePrompt(ctx, t.prompt)
  if (g.window?.moment === 'tradeBegun') delete g.window
  g.step = { kind: 'tradePartner', marker: step.marker, player: step.player, empireId: t.empireId, ...(t.second ? { again: true } : {}) }
}

function sideEmpire(ctx: Ctx, t: TradeState, player: PlayerId): Empire {
  const g = ctx.g
  const e = g.empires[t.empireId]
  if (e.owner === player) return e
  return g.empires[t.partner as EmpireId]
}

/** Empty hand: play the top card of the deck (05.006). */
function autoPlayEmptyHands(ctx: Ctx): void {
  const step = ctx.g.step
  if (step.kind !== 'trade') return
  const t = step.trade
  for (const p of [...t.waiting]) {
    if (ctx.g.players[p].hand.length > 0) continue
    if (t.round === 2) {
      t.waiting = t.waiting.filter((x) => x !== p)
      continue
    }
    const c = drawCard(ctx)
    if (c !== null) {
      ctx.g.table.push(c)
      t.cards[p] = [...(t.cards[p] ?? []), c]
    }
    t.waiting = t.waiting.filter((x) => x !== p)
  }
  if (t.waiting.length === 0) afterCardRound(ctx)
}

export function tradeCard(ctx: Ctx, player: PlayerId, prompt: number, cardId: number | 'deck' | 'none'): void {
  const g = ctx.g
  const step = g.step
  if (step.kind !== 'trade' || !step.trade.waiting.includes(player)) fail('You have no trade card to play now.')
  const t = step.trade
  if (prompt !== t.prompt) fail('That card was for another trade.')
  const e = sideEmpire(ctx, t, player)
  if (t.round === 3) {
    // Grifter / Multilateralism (rules version 12): change the traded card, or keep it ('none').
    if (cardId === 'deck') fail('Change your card for one in your hand, or keep it.')
    if (cardId !== 'none') {
      const allowed = t.swapFrom?.[player]
      if (allowed && !allowed.includes(cardId)) fail('You may change it only for the card you drew (Multilateralism).')
      const old = t.cards[player]?.[0]
      takeFromHand(ctx, player, cardId)
      g.table.push(cardId)
      if (old !== undefined) {
        g.table = g.table.filter((c) => c !== old)
        g.players[player].hand.push(old)
      }
      t.cards[player] = [cardId, ...(t.cards[player] ?? []).slice(1)]
      // The card taken back was shown at the reveal; the new one stays hidden until every side has chosen, so the trade's own event names it.
      chronicle(ctx, { kind: 'tradeTerms', text: `The ${e.name} take back ${old !== undefined ? cardWords(old) : 'their offer'} and put up another.`, players: [player], empires: [e.id], data: { withdrawn: old !== undefined ? cardData(old) : null } })
      say(ctx, `${e.name} change their trade card.`)
    }
    t.waiting = t.waiting.filter((p) => p !== player)
    if (t.waiting.length === 0) reveal(ctx)
    return
  }
  if (cardId === 'none') {
    if (t.round !== 2) fail('Play a card to trade.')
  } else if (cardId === 'deck') {
    if (t.round !== 1 || !hasEffect(ctx, e.id, 'computing')) fail('Only an empire with Computing may trade with a card from the deck (05.021).')
    const c = drawCard(ctx)
    if (c !== null) {
      g.table.push(c)
      t.cards[player] = [...(t.cards[player] ?? []), c]
    }
  } else {
    takeFromHand(ctx, player, cardId)
    g.table.push(cardId)
    t.cards[player] = [...(t.cards[player] ?? []), cardId]
  }
  t.waiting = t.waiting.filter((p) => p !== player)
  if (t.waiting.length === 0) afterCardRound(ctx)
}

function afterCardRound(ctx: Ctx): void {
  const g = ctx.g
  const step = g.step
  if (step.kind !== 'trade') return
  const t = step.trade
  if (t.round === 1) {
    // Renaissance (05.027): a second card from hand.
    const sides = sidesOf(ctx, t)
    const second = sides.filter((s) => s.empire && hasEffect(ctx, s.empire.id, 'renaissance') && g.players[s.player].hand.length > 0).map((s) => s.player)
    if (second.length) {
      t.round = 2
      t.waiting = second
      return
    }
  }
  if (changeCards(ctx, t)) return
  reveal(ctx)
}

/**
 * Grifter (c36) and Multilateralism (c125), rules version 12: before the
 * result, a side with Grifter may change its trade card for any in its hand
 * (the cards shown); with Multilateralism it draws a card into its hand and
 * may change for that one. Returns whether anyone is asked.
 */
function changeCards(ctx: Ctx, t: TradeState): boolean {
  if (t.round === 3) return false
  const swapFrom: Record<PlayerId, number[] | null> = {}
  for (const s of sidesOf(ctx, t)) {
    if (!s.empire || !t.cards[s.player]?.length) continue
    const grifter = actionEffect(ctx, s.empire, 'grifter')
    const multi = actionEffect(ctx, s.empire, 'multilateralism')
    if (!grifter && !multi) continue
    let drawn: number | null = null
    if (multi) {
      drawn = drawCard(ctx)
      if (drawn !== null) ctx.g.players[s.player].hand.push(drawn)
    }
    if (grifter && ctx.g.players[s.player].hand.length) swapFrom[s.player] = null
    else if (drawn !== null) swapFrom[s.player] = [drawn]
  }
  const players = Object.keys(swapFrom)
  if (!players.length) return false
  t.round = 3
  t.swapFrom = swapFrom
  t.waiting = players
  say(ctx, 'The trade cards are shown: a side may change its card before the result.')
  return true
}

interface Side {
  player: PlayerId
  empire: Empire | null
}

/**
 * An empire's value in a Trade before the cards it plays: its trade number
 * (query.ts tradeNumberParts), +1 per Scientist, −1 per disordered area it
 * holds. The reveal adds the played cards' values to this (the deck has only
 * its card), so this is all of a side's value that is public before then.
 */
export function tradeValue(ctx: Ctx, e: Empire): { total: number; parts: NumberPart[] } {
  const parts = tradeNumberParts(ctx, e)
  const scientists = leaderTypeCount(ctx, e.id, 'scientist')
  if (scientists) parts.push({ label: `Scientist${scientists === 1 ? '' : `s ×${scientists}`}`, amount: scientists })
  const disordered = areasOf(ctx, e.id).filter((a) => ctx.g.areas[a].disordered).length
  if (disordered) parts.push({ label: `Disordered area${disordered === 1 ? '' : `s ×${disordered}`}`, amount: -disordered })
  return { total: parts.reduce((n, p) => n + p.amount, 0), parts }
}

/**
 * The partners as a list for `e` to choose from, best first (Lior, 25 Dec
 * 2026): by the lead its trade value has over theirs, then the most advanced
 * empire. The view's order only; the rules never read it.
 */
export function rankedTradePartners(ctx: Ctx, e: Empire): EmpireId[] {
  const g = ctx.g
  const value = new Map(tradePartners(ctx, e).map((id) => [id, tradeValue(ctx, g.empires[id]).total]))
  return [...value.keys()].sort((a, b) => value.get(a)! - value.get(b)! || g.empires[b].level - g.empires[a].level)
}

function sidesOf(ctx: Ctx, t: TradeState): Side[] {
  const g = ctx.g
  const e = g.empires[t.empireId]
  const sides: Side[] = [{ player: e.owner, empire: e }]
  if (t.partner !== 'deck') sides.push({ player: g.empires[t.partner].owner, empire: g.empires[t.partner] })
  return sides
}

const sumOf = (parts: LevelPart[]) => parts.reduce((n, p) => n + p.n, 0)
const crackTraderPart = (levels: number): LevelPart => ({ n: Math.min(3, levels), why: 'Crack Trader doubles it (3 more at most)' })
const JOINT_VENTURE: LevelPart = { n: 1, why: 'Joint Venture' }

/** The levels side `x` gains for winning trade `t` by `margin`, part by part, before Crack Trader and Joint Venture. */
function wonParts(ctx: Ctx, t: TradeState, x: Empire, other: Empire | null, margin: number): LevelPart[] {
  const initiator = x.id === t.empireId
  const parts: LevelPart[] = [{ n: 1, why: 'won the trade' }]
  if (initiator || t.partnerChoseTrade) parts.push({ n: 1, why: initiator ? 'started the trade' : 'had chosen to trade too' })
  if (other && other.level > x.level) parts.push({ n: 1, why: `${other.name} are more advanced` })
  if (hasEffect(ctx, x.id, 'printing') && margin >= 7) parts.push({ n: 1, why: 'Printing: won by 7 or more' })
  if (initiator && hasEffect(ctx, x.id, 'autocracy')) parts.push({ n: -1, why: 'Autocracy: a trade it starts gains 1 less' })
  const n = sumOf(parts)
  if (ctx.opts.artefactEffects && ctx.g.worldWar !== null && n > 1) parts.push({ n: 1 - n, why: 'World War: 1 level at most' })
  return parts
}

/**
 * What side `x` of a trade not yet revealed would advance by winning it, part
 * by part, for the trade window (Lior, 27 Dec 2026). The same parts as the
 * reveal's, without what hangs on the margin (Printing's 7 or more).
 */
export function levelsIfWon(ctx: Ctx, t: TradeState, x: Empire): { total: number; parts: LevelPart[] } {
  const e = ctx.g.empires[t.empireId]
  const other = t.partner === 'deck' ? null : ctx.g.empires[x.id === t.empireId ? t.partner : t.empireId]
  const parts = wonParts(ctx, t, x, other, 0)
  if (sumOf(parts) > 0 && actionEffect(ctx, e, 'crackTrader')) parts.push(crackTraderPart(sumOf(parts)))
  if (sumOf(parts) < 3 && actionEffect(ctx, e, 'jointVenture')) parts.push(JOINT_VENTURE)
  return { total: Math.max(0, sumOf(parts)), parts }
}

function reveal(ctx: Ctx): void {
  const g = ctx.g
  const step = g.step
  if (step.kind !== 'trade') return
  const t = step.trade
  const e = g.empires[t.empireId]
  const partner = t.partner === 'deck' ? null : g.empires[t.partner]
  const deckCard = partner ? null : drawCard(ctx)
  if (deckCard !== null) {
    g.table.push(deckCard)
    t.cards.deck = [deckCard]
  }
  const sum = (cards: number[] | undefined) => (cards ?? []).reduce((a, c) => a + cardById(c).value, 0)
  // Gazumped! (c132, rules version 12): the first card it trades counts double.
  const gazumped = (x: Empire, cards: number[] | undefined) => (actionEffect(ctx, x, 'gazumped') && cards?.length ? cardById(cards[0]).value : 0)
  const valueOf = (x: Empire, cards: number[] | undefined) => sum(cards) + gazumped(x, cards) + tradeValue(ctx, x).total
  // When one player owns both sides, keep the cards apart by empire (can't happen: partners belong to other players).
  const mine = t.cards[e.owner]
  const theirs = partner ? t.cards[partner.owner] : deckCard !== null ? [deckCard] : []
  const values: Record<string, number> = { [e.id]: valueOf(e, mine) }
  const partnerKey = partner ? partner.id : 'deck'
  values[partnerKey] = partner ? valueOf(partner, theirs) : sum(theirs)
  closePrompt(ctx, t.prompt)
  let winner: EmpireId | 'deck' | null = null
  if (values[e.id] > values[partnerKey]) winner = e.id
  else if (values[partnerKey] > values[e.id]) winner = partnerKey
  const advanced: Record<string, number> = {}
  // Why each side gains its levels, part by part (shown in the trade window, Lior 20 Dec 2026).
  const why: Record<string, LevelPart[]> = {}
  const max = (x: Empire, other: Empire | null, margin: number) => {
    why[x.id] = wonParts(ctx, t, x, other, margin)
    return Math.max(0, sumOf(why[x.id]))
  }
  if (winner === e.id) advanced[e.id] = max(e, partner, values[e.id] - values[partnerKey])
  else if (winner && partner && winner === partner.id) advanced[partner.id] = max(partner, e, values[partner.id] - values[e.id])
  else if (winner === null) {
    // Tie (05.010).
    if (partner && t.partnerChoseTrade) {
      const tie = (x: Empire) => {
        advanced[x.id] = 1
        why[x.id] = [{ n: 1, why: 'a tie: the less advanced side gains' }]
      }
      if (e.level < partner.level) tie(e)
      else if (partner.level < e.level) tie(partner)
    } else {
      advanced[e.id] = 1
      why[e.id] = [{ n: 1, why: 'a tie: the trader gains' }]
    }
  }
  // Crack Trader (c98, rules version 12): the winner doubles its progress (+3 at most).
  if (winner && winner !== 'deck' && advanced[winner] && actionEffect(ctx, e, 'crackTrader')) {
    const part = crackTraderPart(advanced[winner])
    const more = part.n
    advanced[winner] += more
    why[winner] = [...(why[winner] ?? []), part]
    laterDid(ctx, 'Crack Trader:', [`The ${g.empires[winner].name} win the trade and advance ${more} more level${more === 1 ? '' : 's'}.`])
  }
  // Rules version 22: played on one trade, so a second trade (Venetians, Minoans) doesn't double too.
  if (g.crackTraderAtTrade && e.eventEffects) e.eventEffects = e.eventEffects.filter((x) => x.effect !== 'crackTrader')
  // Joint Venture (c85): each empire progressing less than 3 levels progresses 1 more.
  if (actionEffect(ctx, e, 'jointVenture'))
    for (const x of [e, partner])
      if (x && (advanced[x.id] ?? 0) < 3) {
        advanced[x.id] = (advanced[x.id] ?? 0) + 1
        why[x.id] = [...(why[x.id] ?? []), JOINT_VENTURE]
        laterDid(ctx, 'Joint Venture:', [`The ${x.name} advance 1 more level.`])
      }
  const income: Record<string, number> = {}
  const lowest = (cards: number[]) => (cards.length ? Math.min(...cards.map((c) => cardById(c).value)) : 0)
  for (const [x, own, other] of [[e, mine ?? [], theirs ?? []], ...(partner ? [[partner, theirs ?? [], mine ?? []]] : [])] as [Empire, number[], number[]][]) {
    if (advanced[x.id]) continue
    let inc = sum(other)
    if (hasEffect(ctx, x.id, 'capitalism') && winner !== x.id) inc += lowest(other)
    if (hasEffect(ctx, x.id, 'universalSuffrage')) inc = sum(other) + sum(own) + (hasEffect(ctx, x.id, 'capitalism') && winner !== x.id ? lowest(other) : 0)
    income[x.id] = inc
  }
  t.result = { values, winner, advanced, income, why }
  say(ctx, `Trade revealed: ${e.name} ${values[e.id]} vs ${partner ? partner.name : 'the deck'} ${values[partnerKey]}${winner ? ` — ${winner === 'deck' ? 'the deck' : g.empires[winner].name} win` : ' — a tie'}.`)
  // Scientists draw for the winner (05.009).
  if (winner && winner !== 'deck') {
    const w = g.empires[winner]
    const n = leaderTypeCount(ctx, w.id, 'scientist')
    if (n > 0) {
      const drawn: number[] = []
      for (let i = 0; i < n; i++) {
        const c = drawCard(ctx)
        if (c !== null) {
          drawn.push(c)
          g.table.push(c)
        }
      }
      t.scientistDraw = drawn
    }
  }
  t.settling = sidesOf(ctx, t).map((s) => s.player)
}

/** The most a side may gift: what it has and, from rules version 60, what this trade pays it (05.013: the gift comes last). */
export function giftLimit(ctx: Ctx, me: Empire, t: TradeState, noSwap = t.noSwap): number {
  const paid = ctx.g.printedProduction && !noSwap ? t.result?.income[me.id] ?? 0 : 0
  return Math.min(MONEY_CAP, me.money + paid)
}

/** Each side: levels to take (if it won), the Scientist card to keep, and any gift (05.008-05.013). */
export function tradeSettle(ctx: Ctx, player: PlayerId, gift: number, keep: number | undefined, advance: number | undefined, cavalrySwap?: UnitId[], noSwap?: boolean): void {
  const g = ctx.g
  const step = g.step
  if (step.kind !== 'trade' || !step.trade.result || !step.trade.settling.includes(player)) fail('You have no trade to settle.')
  const t = step.trade
  const r = t.result!
  const me = sideEmpire(ctx, t, player)
  const other = t.partner === 'deck' ? null : me.id === t.empireId ? g.empires[t.partner] : g.empires[t.empireId]
  const most = giftLimit(ctx, me, t, noSwap)
  if (!Number.isInteger(gift) || gift < 0 || gift > most) fail(`Gift between 0 and ${most}.`)
  if (gift > 0 && !other) fail('There is no one to gift money to.')
  if (r.advanced[me.id] !== undefined && advance !== undefined) {
    if (!Number.isInteger(advance) || advance < 1 || advance > r.advanced[me.id]) fail(`Advance between 1 and ${r.advanced[me.id]} levels.`)
    r.advanced[me.id] = advance
  }
  if (t.scientistDraw && r.winner === me.id) {
    const choice = keep ?? t.scientistDraw[0]
    if (!t.scientistDraw.includes(choice)) fail('Keep one of the cards your Scientists drew.')
    g.players[player].hand.push(choice)
    g.table = g.table.filter((c) => !t.scientistDraw!.includes(c))
    g.discard.push(...t.scientistDraw.filter((c) => c !== choice))
    t.scientistDraw = null
  }
  if (cavalrySwap?.length) swapCavalry(ctx, me, other, cavalrySwap)
  // Rare Commodity (c42, rules version 12): this side decides the cards stay where they are.
  if (noSwap) {
    if (!actionEffect(ctx, me, 'rareCommodity')) fail('Only an empire with Rare Commodity decides that.')
    t.noSwap = true
    r.income = {}
    say(ctx, `${me.name} keep the cards where they are: no cards change hands in this trade.`)
  }
  if (gift > 0 && other && g.printedProduction) t.gifts = { ...t.gifts, [me.id]: gift }
  else if (gift > 0 && other) {
    addMoney(me, -gift)
    addMoney(other, gift)
    say(ctx, `${me.name} gift ${gift} money to the ${other.name}.`)
  }
  t.settling = t.settling.filter((p) => p !== player)
  if (t.settling.length) return
  completeTrade(ctx)
}

/**
 * Numidians (c114, rules version 10): each time they trade with an empire, they
 * may take 2 of their cavalry off the map and put the same unit types, from
 * the partner's own unit pool, in the partner's capital — 1 glory if they do.
 * A type the partner's pool has run out of isn't placed (AMBIG-17).
 */
function swapCavalry(ctx: Ctx, me: Empire, other: Empire | null, ids: UnitId[]): void {
  const sp = specialsOf(ctx, me).cavalrySwap
  if (!sp) fail(`The ${me.name} have no cavalry swap.`)
  if (!other) fail('Swap cavalry only with an empire.')
  if (!other.capital) fail(`The ${other.name} have no capital to receive the cavalry.`)
  if (ids.length !== sp.units || new Set(ids).size !== ids.length) fail(`Pick ${sp.units} of your cavalry.`)
  const units = ids.map((id) => ctx.g.units[id])
  if (units.some((u) => !u || u.empireId !== me.id || UNIT_TYPE[u.type].cls !== 'cavalry')) fail('Pick your own cavalry on the map.')
  const placed: string[] = []
  for (const u of units) {
    removeUnit(ctx, u.id)
    if (poolLeft(ctx, other, UNIT_TYPE[u.type].line) <= 0) continue
    const id = newId(ctx, 'u')
    ctx.g.units[id] = { id, empireId: other.id, type: u.type, set: other.counterSet, area: other.capital, mp: 0 }
    arrived(ctx.g, id)
    placed.push(UNIT_TYPE[u.type].name)
  }
  empireGlory(ctx, me, sp.glory, 'the cavalry swap')
  power(ctx, 'cavalrySwap', { text: `The ${me.name} send ${ids.length} of their horsemen to the ${other.name}${placed.length ? `, who field ${placed.join(' and ')} in their capital` : ''}.`, empires: [me.id, other.id], areas: [other.capital], data: { placed: placed.length } })
}

function completeTrade(ctx: Ctx): void {
  const g = ctx.g
  const step = g.step
  if (step.kind !== 'trade') return
  const t = step.trade
  const r = t.result!
  const e = g.empires[t.empireId]
  const partner = t.partner === 'deck' ? null : g.empires[t.partner]
  const mine = t.cards[e.owner] ?? []
  const theirs = partner ? t.cards[partner.owner] ?? [] : t.cards.deck ?? []
  // Swap cards (05.012); with the deck, discard yours and keep the deck's.
  // Special (Srivijayans, Amazons: c27, c97): a side that loses (not ties) keeps all the traded cards.
  g.table = g.table.filter((c) => !mine.includes(c) && !theirs.includes(c))
  if (t.noSwap && partner) {
    g.players[e.owner].hand.push(...mine)
    g.players[partner.owner].hand.push(...theirs)
  } else if (partner) {
    const iKeep = r.winner === partner.id && specialsOf(ctx, e).keepTradedCardsOnLoss
    const theyKeep = r.winner === e.id && specialsOf(ctx, partner).keepTradedCardsOnLoss
    g.players[e.owner].hand.push(...theirs, ...(iKeep ? mine : []))
    g.players[partner.owner].hand.push(...(iKeep ? [] : mine), ...(theyKeep ? theirs : []))
    if (theyKeep) g.players[e.owner].hand = g.players[e.owner].hand.filter((c) => !theirs.includes(c))
    if (iKeep || theyKeep) say(ctx, `${iKeep ? e.name : partner.name} keep all the traded cards.`)
  } else {
    g.discard.push(...mine)
    g.players[e.owner].hand.push(...theirs)
  }
  // Levels before the trade's progress: "a more advanced empire" is judged as the trade is made (AMBIG-17).
  const levelsBefore = new Map([e, partner].filter((x): x is Empire => Boolean(x)).map((x) => [x.id, x.level]))
  // Blind Alley (c17, rules version 12): the winner picks a card; above its leaders it goes back a level; 4 or more above both empires' leaders, the one chosen goes back another.
  if (r.winner && r.winner !== 'deck') {
    const w = g.empires[r.winner]
    const how = actionEffectArg(ctx, w, 'blindAlley')
    if (how) {
      const pick = drawCheck(ctx)
      const mineL = eventLeaders(ctx, w.id)
      const both = mineL + (partner ? eventLeaders(ctx, (w.id === e.id ? partner : e).id) : 0)
      const costs: string[] = []
      const goBack = (x: Empire) => {
        r.advanced[x.id] = (r.advanced[x.id] ?? 0) - 1
        costs.push(`the ${x.name} 1 level`)
      }
      if (pick > mineL) goBack(w)
      if (pick >= both + 4) {
        goBack(how === 'partner' && partner ? (w.id === e.id ? partner : e) : w)
      }
      const line = `Blind Alley: picked ${pick} against ${mineL} leader${mineL === 1 ? '' : 's'}.`
      say(ctx, line)
      laterDid(ctx, 'Blind Alley:', [line, costs.length ? `It costs ${list(costs)}, taken off what the trade brings.` : 'It costs no progress.'])
    }
  }
  for (const [id, n] of Object.entries(r.advanced)) {
    const x = g.empires[id]
    if (x && n < 0) setLevel(ctx, x, Math.max(1, x.level + n), 'Blind Alley')
    if (x && n > 0) {
      setLevel(ctx, x, x.level + n, 'trade')
      // Benin (c67, rules version 8): 1 glory per progress gained during trade.
      immediateGlory(ctx, x, 'tradeProgress', n)
    }
  }
  // Progressing in a trade with an empire that controls an elephant area brings one from the common pool (04.031, rules version 60).
  if (g.printedProduction && ctx.opts.kingdomsUnits && partner && !elephantsOver(ctx)) {
    for (const [x, other] of [[e, partner], [partner, e]]) {
      if (!((r.advanced[x.id] ?? 0) > 0) || x.level < 10 || !hasElephantArea(ctx, other) || commonElephants(ctx) < 1) continue
      x.elephants = (x.elephants ?? 0) + 1
      say(ctx, `${x.name} gain an Elephant for their Unit pool from the trade with the ${other.name}.`)
    }
  }
  for (const [id, inc] of Object.entries(r.income)) {
    const x = g.empires[id]
    if (x && inc > 0) {
      addMoney(x, inc)
      say(ctx, `${x.name} earn ${inc} from the trade.`)
    }
  }
  // Specials: the winner earns the margin (Hausa States, Chams: c82, c85) or its partner's card values (Carthaginians, c92).
  if (r.winner && r.winner !== 'deck') {
    const w = g.empires[r.winner]
    const loserKey = r.winner === e.id ? (partner ? partner.id : 'deck') : e.id
    const loserCards = r.winner === e.id ? theirs : mine
    const how = w ? specialsOf(ctx, w).winTradeIncome : undefined
    const bonus = how === 'difference' ? r.values[w.id] - r.values[loserKey] : how === 'partnerCards' ? loserCards.reduce((a, c) => a + cardById(c).value, 0) : 0
    if (w && bonus > 0) {
      addMoney(w, bonus)
      power(ctx, 'winTradeIncome', { text: `The ${w.name} earn ${bonus} money from winning the trade.`, empires: [w.id], data: { money: bonus, how } })
    }
  }
  // Special (Pirate State, c98): +1 money for each trade within its Range that it isn't part of.
  for (const p of Object.values(g.empires)) {
    const n = p.id === e.id || p.id === partner?.id ? 0 : specialsOf(ctx, p).moneyFromOthersTrades ?? 0
    if (n > 0 && (inRangeOfEmpire(ctx, p, e.id) || (partner && inRangeOfEmpire(ctx, p, partner.id)))) {
      addMoney(p, n)
      power(ctx, 'moneyFromOthersTrades', { text: `The ${p.name} take ${n} money from the ${e.name}’ trade nearby.`, empires: [p.id, e.id], data: { money: n } })
    }
  }
  for (const x of [e, partner]) {
    if (!x) continue
    x.tradedTurn = g.turn
    if (r.winner === x.id) {
      immediateGlory(ctx, x, 'winTrade')
      // Multilateralism (c125, rules version 12): 1 glory for winning.
      if (actionEffect(ctx, x, 'multilateralism')) empireGlory(ctx, x, 1, 'Multilateralism')
      // Ghana, Mali (c31, rules version 8): 1 glory per trade won with a more advanced empire.
      const other = x === e ? partner : e
      if (other && (levelsBefore.get(other.id) ?? 0) > (levelsBefore.get(x.id) ?? 0)) immediateGlory(ctx, x, 'winTradeAdvanced')
      if (hasEffect(ctx, x.id, 'capitalism')) empireGlory(ctx, x, 1, 'Capitalism wins a trade')
    }
    if (r.winner === null) immediateGlory(ctx, x, 'tieTrade')
  }
  // Trading with an unrestricted empire lifts no-cavalry / no-ships (05.016).
  if (partner) {
    if (e.noCavalry && !partner.noCavalry) e.noCavalry = false
    if (e.noShips && !partner.noShips) e.noShips = false
    if (partner.noCavalry && !e.noCavalry) partner.noCavalry = false
    if (partner.noShips && !e.noShips) partner.noShips = false
    // Democracies trading (05.023): +1 money per card traded by both.
    if (hasEffect(ctx, e.id, 'democracy') && hasEffect(ctx, partner.id, 'democracy')) {
      const n = mine.length + theirs.length
      addMoney(e, n)
      addMoney(partner, n)
    }
  }
  // Last of all the gifts (rules version 60), never more than the giver now has.
  for (const [from, to] of partner ? [[e, partner], [partner, e]] : []) {
    const gift = Math.min(t.gifts?.[from.id] ?? 0, from.money)
    if (gift <= 0) continue
    addMoney(from, -gift)
    addMoney(to, gift)
    say(ctx, `${from.name} gift ${gift} money to the ${to.name}.`)
  }
  // Cyberthief (c10, rules version 12): its player steals the best card that empire took in this trade.
  for (const x of [e, partner]) {
    if (!x) continue
    const thief = actionEffectArg(ctx, x, 'cyberthief')
    if (!thief || !g.players[thief] || thief === x.owner) continue
    const got = t.noSwap ? (x === e ? mine : theirs) : x === e ? theirs : mine
    const best = [...got].filter((c) => g.players[x.owner].hand.includes(c)).sort((a, b) => cardById(b).value - cardById(a).value)[0]
    if (best !== undefined) {
      g.players[x.owner].hand = g.players[x.owner].hand.filter((c) => c !== best)
      g.players[thief].hand.push(best)
      const line = `Cyberthief: ${playerName(ctx, thief)} steals a traded card from the ${x.name}.`
      say(ctx, line)
      laterDid(ctx, 'Cyberthief:', [line])
    }
  }
  // The cards each side put up (face up since the reveal): an empire, an event or an artefact that may matter later (Lior, 11 Dec 2026).
  const offered = (cards: number[] | undefined) => (cards ?? []).map(cardWords).join(' and ')
  const mineOffered = offered(t.cards[e.owner])
  const theirsOffered = offered(partner ? t.cards[partner.owner] : t.cards.deck)
  chronicle(ctx, {
    kind: 'trade',
    text: `${e.name} trade with ${partner ? `the ${partner.name} of ${playerName(ctx, partner.owner)}` : 'distant lands'}${r.winner ? `; the ${r.winner === 'deck' ? 'foreigners' : g.empires[r.winner].name} gain the most` : '; neither side gains the upper hand'}.${mineOffered ? ` The ${e.name} offer ${mineOffered}` : ''}${theirsOffered ? `${mineOffered ? '; ' : ' '}${partner ? `the ${partner.name}` : 'the foreigners'} offer ${theirsOffered}` : ''}${mineOffered || theirsOffered ? '.' : ''}`,
    players: partner ? [e.owner, partner.owner] : [e.owner],
    empires: partner ? [e.id, partner.id] : [e.id],
    data: { values: r.values, winner: r.winner, advanced: r.advanced, cards: { [e.id]: (t.cards[e.owner] ?? []).map(cardData), [partner ? partner.id : 'deck']: ((partner ? t.cards[partner.owner] : t.cards.deck) ?? []).map(cardData) } },
  })
  // Special (Venetians, Minoans: c43, c62): may trade a second time this action.
  if (!t.second && specialsOf(ctx, e).tradeTwice && g.empires[e.id]) {
    // Rules version 62: a card played on one trade doesn't count in the second.
    if (g.tradeCardsOnTrade && e.eventEffects) e.eventEffects = e.eventEffects.filter((x) => !ON_TRADE.includes(x.effect))
    g.step = { kind: 'tradePartner', marker: step.marker, player: e.owner, empireId: e.id, again: true }
    say(ctx, `${e.name} may trade a second time (or end the action).`)
    return
  }
  finishMarker(ctx, g.markers.find((m) => m.id === step.marker)!)
}

/** A traded card as the chronicle names it: its empire, its event and its artefact. */
function cardData(id: number): { id: number; value: number; empire: string; event: string; artefact: string } {
  const c = cardById(id)
  return { id, value: c.value, empire: c.empire.name, event: c.event.name, artefact: ARTEFACT_BY_ID[c.artefact]?.name ?? c.artefact }
}

function cardWords(id: number): string {
  const c = cardData(id)
  return `the ${c.empire} card (the event ${c.event}, the artefact ${c.artefact})`
}
