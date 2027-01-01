// Preparing to play and Who goes first (00.001-00.012), with options 1-4.
//
//   genesis ── (Option 2 sub-deck draft) ── deal 7 (Option 1: 2 gold empires
//   first; Option 4: 10) ── (Option 3 redemption) ── bid for First player
//   (ties re-bid) ── choose colours in bid order ── (Option 4 discard to 6)
//   ── turn 1.
//
// A room with GameOptions.firstPlayerStarts skips the bid: the first seated
// player is First and colours go in seat order from them. Each hand is dealt
// one card short instead, so every player holds what they would after
// spending a bid card.

import { cardById } from '../data/cards/index.ts'
import { COLOURS } from '../data/units.ts'
import type { PlayerId, Step } from '../types.ts'
import { chronicle, fail, nextPlayer, playerName, playerOrder, say, type Ctx } from './context.ts'
import { deck, drawInto, takeFromHand } from './query.ts'
import { beginTurn } from './turn.ts'

export function handSizeAtStart(ctx: Ctx): number {
  const dealt = ctx.opts.enhancedStart ? 10 : 7
  // No bid spends a card, so deal one fewer (GameOptions.firstPlayerStarts).
  return ctx.opts.firstPlayerStarts ? dealt - 1 : dealt
}

/** Called once from `setup` after the empty game is built. */
export function beginSetup(ctx: Ctx): void {
  if (ctx.opts.notFullDeck && ctx.opts.subDeckSize >= 2) {
    const g = ctx.g
    g.subdecks = {}
    for (const p of ctx.seats) {
      const pool = deck(ctx)
      const picked: number[] = []
      for (let i = 0; i < ctx.opts.subDeckSize && pool.length; i++) {
        const c = ctx.rng.pick(pool.filter((x) => !picked.includes(x)))
        picked.push(c)
        if (picked.length >= pool.length) break
      }
      g.subdecks[p] = picked
      // Sub-decks are out of the deck while the draft runs.
      g.table.push(...picked)
    }
    g.step = { kind: 'subdeck', prompt: openPrompt(ctx), round: 1, waiting: [...ctx.seats] }
    return
  }
  deal(ctx)
}

export function openPrompt(ctx: Ctx): number {
  ctx.g.promptSeq += 1
  ctx.g.openPrompts.push(ctx.g.promptSeq)
  return ctx.g.promptSeq
}

export function closePrompt(ctx: Ctx, prompt: number): void {
  ctx.g.openPrompts = ctx.g.openPrompts.filter((p) => p !== prompt)
  delete ctx.g.secrets[String(prompt)]
}

/** Option 2 (00.004): keep 1 in the middle, discard 1 out of the game, pass the rest left; until most are happy. */
export function subdeckPick(ctx: Ctx, player: PlayerId, middle: number, discard: number, happy: boolean): void {
  const g = ctx.g
  const step = g.step
  if (step.kind !== 'subdeck' || !step.waiting.includes(player)) fail('You have nothing to pick now.')
  const mine = g.subdecks![player]
  if (middle === discard || !mine.includes(middle) || !mine.includes(discard)) fail('Pick two different cards from your sub-deck.')
  const key = String(step.prompt)
  g.secrets[key] = { ...(g.secrets[key] ?? {}), [player]: { middle, discard, happy } }
  step.waiting = step.waiting.filter((p) => p !== player)
  if (step.waiting.length) return
  endSubdeckRound(ctx, step)
}

/** Everyone has picked: carry the picks out and pass the sub-decks on, or stop when most are happy. */
function endSubdeckRound(ctx: Ctx, step: Extract<Step, { kind: 'subdeck' }>): void {
  const g = ctx.g
  const picks = g.secrets[String(step.prompt)] as Record<PlayerId, { middle: number; discard: number; happy: boolean }>
  let happyCount = 0
  const next: Record<PlayerId, number[]> = {}
  for (const p of ctx.seats) {
    const pick = picks[p]
    if (pick.happy) happyCount++
    g.removed.push(pick.discard)
    g.table = g.table.filter((c) => c !== pick.middle && c !== pick.discard)
    next[nextPlayer(ctx, p)] = g.subdecks![p].filter((c) => c !== pick.middle && c !== pick.discard)
  }
  closePrompt(ctx, step.prompt)
  g.subdecks = next
  say(ctx, `Sub-deck round ${step.round}: ${happyCount} of ${ctx.seats.length} players are happy.`)
  const done = happyCount * 2 > ctx.seats.length || Object.values(next).some((d) => d.length < 2)
  if (done) {
    for (const d of Object.values(next)) g.table = g.table.filter((c) => !d.includes(c))
    g.subdecks = null
    chronicle(ctx, { kind: 'deckChosen', when: 'setup', text: `The players shape the deck of history: ${g.removed.length} cards are set aside unseen.` })
    deal(ctx)
    return
  }
  g.step = { kind: 'subdeck', prompt: openPrompt(ctx), round: step.round + 1, waiting: [...ctx.seats] }
}

/**
 * The empires Option 1 deals first: "all unconditional age 1 empire cards"
 * (00.003). The Pirate, Free and Successor States start in any age, but only
 * where a kingdom or another empire already is, so from rules version 64 they
 * stay in the deck (RULES.md AMBIG-260): two of them left a player with no
 * empire to begin the game with.
 */
function dealtAsGold(ctx: Ctx, id: number): boolean {
  const { gold, ages, startRule: rule } = cardById(id).empire
  if (!gold || !ages.includes(1)) return false
  return !(ctx.g.unconditionalGold && rule && (rule.neutral || rule.leaderless || rule.pick === 'disorderedOfLeaderlessEmpire'))
}

/**
 * Draw cards of an opening hand. With Total history a hand that holds two age 1
 * cards gets no more of them, from rules version 67 (RULES.md AMBIG-320).
 */
function drawOpening(ctx: Ctx, player: PlayerId, count: number): void {
  const isAge1 = (id: number) => cardById(id).empire.ages.includes(1)
  const { hand } = ctx.g.players[player]
  const capped = ctx.opts.totalHistory && ctx.g.twoAge1Cards
  for (let i = 0; i < count; i++) {
    const full = capped && hand.filter(isAge1).length >= 2
    drawInto(ctx, player, 1, full ? (id) => !isAge1(id) : undefined)
  }
}

/** Deal hands (00.002), with Option 1's gold empires first (00.003). */
function deal(ctx: Ctx): void {
  const g = ctx.g
  const size = handSizeAtStart(ctx)
  if (ctx.opts.totalHistory) {
    for (const p of ctx.seats) {
      for (let i = 0; i < 2; i++) {
        const gold = deck(ctx).filter((c) => dealtAsGold(ctx, c))
        if (!gold.length) break
        g.players[p].hand.push(ctx.rng.pick(gold))
      }
    }
  }
  for (const p of ctx.seats) drawOpening(ctx, p, size - g.players[p].hand.length)
  if (ctx.opts.redemption) {
    g.step = { kind: 'redemption', player: ctx.seats[0] }
    return
  }
  startBidding(ctx)
}

/** Option 3 (00.005): discard any cards and refill to 6 (8 with Enhanced start). */
export function redeem(ctx: Ctx, player: PlayerId, discard: number[]): void {
  const step = ctx.g.step
  if (step.kind !== 'redemption' || step.player !== player) fail('It is not your turn to redeem cards.')
  for (const c of discard) takeFromHand(ctx, player, c)
  ctx.g.discard.push(...discard)
  const target = ctx.opts.enhancedStart ? 8 : 6
  const hand = ctx.g.players[player].hand
  if (discard.length > 0) drawOpening(ctx, player, Math.max(0, target - hand.length))
  if (discard.length) chronicle(ctx, { kind: 'redeemed', text: `${playerName(ctx, player)} redeems ${discard.length} card${discard.length === 1 ? '' : 's'}.`, players: [player], data: { count: discard.length } })
  say(ctx, `${playerName(ctx, player)} redeems ${discard.length} card${discard.length === 1 ? '' : 's'}.`)
  const i = ctx.seats.indexOf(player)
  if (i + 1 < ctx.seats.length) ctx.g.step = { kind: 'redemption', player: ctx.seats[i + 1] }
  else startBidding(ctx)
}

function startBidding(ctx: Ctx): void {
  if (ctx.opts.firstPlayerStarts) {
    seatFirstPlayer(ctx)
    return
  }
  ctx.g.step = { kind: 'bid', prompt: openPrompt(ctx), waiting: [...ctx.seats], contenders: [...ctx.seats] }
}

/** Who goes first (00.008-00.010). Bids are secret until everyone has bid. */
export function bid(ctx: Ctx, player: PlayerId, cardId: number): void {
  const g = ctx.g
  const step = g.step
  if (step.kind !== 'bid' || !step.waiting.includes(player)) fail('You have no bid to make now.')
  takeFromHand(ctx, player, cardId)
  const key = String(step.prompt)
  g.secrets[key] = { ...(g.secrets[key] ?? {}), [player]: cardId }
  step.waiting = step.waiting.filter((p) => p !== player)
  autoBidEmptyHands(ctx)
  if (step.waiting.length) return
  revealBids(ctx)
}

/** A contender with no cards bids the top card of the deck (00.009). */
function autoBidEmptyHands(ctx: Ctx): void {
  const step = ctx.g.step
  if (step.kind !== 'bid') return
  for (const p of [...step.waiting]) {
    if (ctx.g.players[p].hand.length > 0) continue
    const [c] = drawInto(ctx, p, 1)
    if (c === undefined) fail('There are no cards left to bid with.')
    takeFromHand(ctx, p, c)
    const key = String(step.prompt)
    ctx.g.secrets[key] = { ...(ctx.g.secrets[key] ?? {}), [p]: c }
    step.waiting = step.waiting.filter((x) => x !== p)
  }
}

function revealBids(ctx: Ctx): void {
  const g = ctx.g
  const step = g.step
  if (step.kind !== 'bid') return
  const bids = g.secrets[String(step.prompt)] as Record<PlayerId, number>
  closePrompt(ctx, step.prompt)
  const values: Record<PlayerId, number> = {}
  for (const p of step.contenders) {
    const c = bids[p]
    g.discard.push(c)
    g.players[p].bids.push(cardById(c).value)
    values[p] = cardById(c).value
  }
  say(ctx, `Bids revealed: ${step.contenders.map((p) => `${playerName(ctx, p)} ${values[p]}`).join(', ')}.`)
  const best = Math.max(...Object.values(values))
  const top = step.contenders.filter((p) => values[p] === best)
  if (top.length > 1) {
    g.step = { kind: 'bid', prompt: openPrompt(ctx), waiting: [...top], contenders: top }
    autoBidEmptyHands(ctx)
    if (g.step.kind === 'bid' && g.step.waiting.length === 0) revealBids(ctx)
    return
  }
  winBid(ctx, top[0])
}

/** The winner of the bid is First player; colours follow. */
function winBid(ctx: Ctx, winner: PlayerId): void {
  const g = ctx.g
  g.firstPlayer = winner
  // Colour order (00.011): highest first bid first; equal bids → nearest to the winner's left first.
  const order = playerOrder(ctx, winner)
  const firstBid = (p: PlayerId) => g.players[p].bids[0] ?? -1
  g.colourOrder = [winner, ...order.slice(1).sort((a, b) => firstBid(b) - firstBid(a) || order.indexOf(a) - order.indexOf(b))]
  chronicle(ctx, { kind: 'firstPlayer', when: 'setup', text: `${playerName(ctx, winner)} wins the right to move first.`, players: [winner] })
  g.step = { kind: 'colour', player: g.colourOrder[0], order: g.colourOrder }
}

/** GameOptions.firstPlayerStarts: no bid; the first seated player is First, colours in seat order from them. */
function seatFirstPlayer(ctx: Ctx): void {
  const g = ctx.g
  const first = ctx.seats[0]
  g.firstPlayer = first
  g.colourOrder = playerOrder(ctx, first)
  chronicle(ctx, { kind: 'firstPlayer', when: 'setup', text: `${playerName(ctx, first)} takes the first move.`, players: [first] })
  g.step = { kind: 'colour', player: g.colourOrder[0], order: g.colourOrder }
}

export function availableColours(ctx: Ctx): string[] {
  const taken = new Set(Object.values(ctx.g.players).map((p) => p.colour))
  return COLOURS.slice(0, ctx.opts.colours).filter((c) => !taken.has(c))
}

export function chooseColour(ctx: Ctx, player: PlayerId, colour: string): void {
  const g = ctx.g
  const step = g.step
  if (step.kind !== 'colour' || step.player !== player) fail('It is not your turn to choose a colour.')
  if (!availableColours(ctx).includes(colour)) fail('That colour is not available.')
  g.players[player].colour = colour
  chronicle(ctx, { kind: 'colour', when: 'setup', text: `${playerName(ctx, player)} takes up the ${colour} banners.`, players: [player] })
  const i = step.order.indexOf(player)
  if (i + 1 < step.order.length) {
    g.step = { kind: 'colour', player: step.order[i + 1], order: step.order }
    return
  }
  afterColours(ctx)
}

function afterColours(ctx: Ctx): void {
  if (ctx.opts.enhancedStart) {
    const first = playerOrder(ctx).find((p) => ctx.g.players[p].hand.length > 6)
    if (first) {
      ctx.g.step = { kind: 'enhancedDiscard', player: first }
      return
    }
  }
  beginTurn(ctx)
}

/** Option 4 (00.006): discard down to 6 in turn order. */
export function discardToLimit(ctx: Ctx, player: PlayerId, discard: number[]): void {
  const step = ctx.g.step
  if (step.kind !== 'enhancedDiscard' || step.player !== player) fail('You have nothing to discard now.')
  const hand = ctx.g.players[player].hand
  if (hand.length - discard.length !== 6) fail(`Discard exactly ${hand.length - 6} card${hand.length - 6 === 1 ? '' : 's'}.`)
  for (const c of discard) takeFromHand(ctx, player, c)
  ctx.g.discard.push(...discard)
  const order = playerOrder(ctx)
  const next = order.slice(order.indexOf(player) + 1).find((p) => ctx.g.players[p].hand.length > 6)
  if (next) ctx.g.step = { kind: 'enhancedDiscard', player: next }
  else beginTurn(ctx)
}

/**
 * A player has left the game during the set-up (engine/leave.ts): what the
 * game was waiting for goes on without them. `before` is the seating with
 * them still in it.
 */
export function leaveSetup(ctx: Ctx, player: PlayerId, before: PlayerId[]): void {
  const g = ctx.g
  const step = g.step
  g.colourOrder = g.colourOrder.filter((p) => p !== player)
  switch (step.kind) {
    case 'subdeck': {
      // Their sub-deck goes back into the deck.
      const theirs = g.subdecks?.[player] ?? []
      g.table = g.table.filter((c) => !theirs.includes(c))
      delete g.subdecks?.[player]
      delete g.secrets[String(step.prompt)]?.[player]
      step.waiting = step.waiting.filter((p) => p !== player)
      if (!step.waiting.length) endSubdeckRound(ctx, step)
      return
    }
    case 'redemption': {
      if (step.player !== player) return
      const next = ctx.seats.find((p) => before.indexOf(p) > before.indexOf(player))
      if (next) g.step = { kind: 'redemption', player: next }
      else startBidding(ctx)
      return
    }
    case 'bid': {
      const bids = g.secrets[String(step.prompt)]
      if (typeof bids?.[player] === 'number') g.discard.push(bids[player])
      delete bids?.[player]
      step.waiting = step.waiting.filter((p) => p !== player)
      step.contenders = step.contenders.filter((p) => p !== player)
      if (step.contenders.length > 1) {
        if (!step.waiting.length) revealBids(ctx)
        return
      }
      // A tie with nobody left to break it.
      const [winner] = step.contenders
      if (typeof bids?.[winner] === 'number') g.discard.push(bids[winner])
      closePrompt(ctx, step.prompt)
      winBid(ctx, winner)
      return
    }
    case 'colour': {
      const at = step.order.indexOf(player)
      const order = step.order.filter((p) => p !== player)
      if (step.player !== player) step.order = order
      else if (at < order.length) g.step = { kind: 'colour', player: order[at], order }
      else afterColours(ctx)
      return
    }
    case 'enhancedDiscard':
      // Those before them hold 6 already, so this finds the next one.
      if (step.player === player) afterColours(ctx)
  }
}
