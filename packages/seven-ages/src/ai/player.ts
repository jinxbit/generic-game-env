// The computer player of 7 Ages: an early, simple one, written to be replaced.
//
// It plays by rules of thumb and arithmetic only: no language model, no
// network, nothing learned. Whenever its player may act, `chooseMove` gives an
// action the rules accept. It looks one action ahead, for whatever is worth
// most in glory (./evaluate.ts), its goals counted (./goals), working out what an action would bring by
// carrying it out on a copy with the rules themselves (./plans.ts, and
// ./events.ts for the event cards).
//
// Everything about it is in this folder, behind this one function: replacing
// it means giving another `chooseMove` (the package's `ai` entry point).
// Nothing in the rules knows it exists.
//
// What it plays fair with: it is given the whole state, but never looks at
// other players' hands, face-down markers, or what they commit to a battle,
// counts the units under another player's top counter as if they were like it
// (stackStrength), and guesses at draws with random numbers of its own.
//
// What it leaves out for now: deals between players, assassinations, cards about
// other players' markers, and settling its leaders where they'd earn most.
//
// Same state and seed, same move: nothing here reads a clock or rolls a die.

import { cardById } from '../data/cards/index.ts'
import { candidateMoves } from '../bots.ts'
import { plagueOptions } from '../engine/cardEventsMore.ts'
import { commitChoices } from '../engine/conflict.ts'
import { actionEffect, empiresOf, empire, leadersOf, landAreasOf, unitsIn } from '../engine/query.ts'
import { levelsIfWon, rankedTradePartners, tradeValue } from '../engine/trade.ts'
import { gloryPrice, markerFaces, maxEmpires, nonEmpireAllowance } from '../engine/turn.ts'
import { contextFor, pendingOf, readingContext, type GameState } from '../rules.ts'
import type { ActionKind, ActionMarker, Empire, EmpireId, GameAction, MarkerFace, PlayerId, TradeState } from '../types.ts'
import { WEIGHTS, winChance, type Evaluator } from './evaluate.ts'
import { bestEvent, bestReaction } from './events.ts'
import { judge } from './goals/index.ts'
import { after, cardWorth, pastWindows, planBuilds, planCivilise, planMoves, promising, rankStarts, startChance, unwanted } from './plans.ts'

/**
 * The next action for `playerId`, who must be one of `pendingPlayerIds`.
 * Throws only if nothing at all is accepted, which would be a bug.
 */
export function chooseMove(state: GameState, playerId: PlayerId, seed = 0): GameAction {
  for (const action of ideas(state, playerId, seed)) if (action && after(state, action)) return action
  throw new Error(`The computer player found no move at ${state.game.step.kind}.`)
}

/** What it would like to do, best first; then anything the plain bot can think of (../bots.ts), so that it never gets stuck. */
function* ideas(state: GameState, me: PlayerId, seed: number): Generator<GameAction | null> {
  const g = state.game
  if (!g.nineLives && !g.choices?.length) {
    try {
      if (g.plague) {
        const ctx = contextFor(state, null)
        yield* best(state, judge(ctx, me), plagueOptions(ctx, g.plague.last, g.plague.chosen).map((area) => ({ type: 'PLAGUE_AREA', playerId: me, area })))
      } else if (g.reaction) yield bestReaction(state, me, judge(contextFor(state, null), me))
      else if (g.window) yield playEvent(state, me, judge(contextFor(state, null), me))
      else yield* wishes(state, me)
    } catch (error) {
      // A position it can't think about is still one it can move in.
      if (!(error instanceof Error)) throw error
    }
  }
  yield* candidateMoves(state, me, seed)
}

function* wishes(state: GameState, me: PlayerId): Generator<GameAction | null> {
  const ctx = contextFor(state, null)
  const g = ctx.g
  const s = g.step
  const hand = g.players[me].hand
  const ev = judge(ctx, me)
  const worst = () => [...hand].sort((a, b) => cardWorth(state, me, a) - cardWorth(state, me, b))
  // A card worth playing is played by itself, and the action planned again with what it brought.
  yield playEvent(state, me, ev)
  switch (s.kind) {
    case 'markers':
      yield placeMarkers(state, me, ev)
      return
    case 'flip': {
      for (const m of g.markers) if (m.owner === me && !m.flipped && (m.face === s.action || (m.face === 'wild' && m.plan === s.action))) yield { type: 'FLIP', playerId: me, markerId: m.id, ...(m.face === 'wild' ? { as: s.action } : {}) }
      yield { type: 'PASS_ACTION', playerId: me }
      return
    }
    case 'startEmpire': {
      const [best] = rankStarts(state, me, ev)
      if (best && best.value > ev.value(ctx)) yield best.action
      yield { type: 'END_ACTION', playerId: me }
      return
    }
    case 'setup':
      if (s.stage === 'build') {
        const { parts } = planBuilds(state, me, ev)
        yield { type: 'BUILD_PLAN', playerId: me, parts, end: true }
        for (const part of parts) yield { ...part, playerId: me } as GameAction
      } else if (s.stage === 'capital') {
        yield* best(state, ev, landAreasOf(ctx, s.empireId).map((area) => ({ type: 'SETUP_CAPITAL', playerId: me, area })))
      }
      return
    case 'maintain':
    case 'build': {
      const { parts } = planBuilds(state, me, ev)
      yield { type: 'BUILD_PLAN', playerId: me, parts, end: true }
      for (const part of parts) yield { ...part, playerId: me } as GameAction
      return
    }
    case 'tradePartner': {
      const e = empire(ctx, s.empireId)
      const partner = rankedTradePartners(ctx, e)
        .map((id) => ({ id, gain: tradeGain(state, me, ev, e.id, id) }))
        .sort((a, b) => b.gain - a.gain)[0]
      if (s.again && (!partner || partner.gain < 0)) yield { type: 'END_ACTION', playerId: me }
      if (partner) yield { type: 'TRADE_WITH', playerId: me, partner: partner.id }
      yield { type: 'TRADE_WITH', playerId: me, partner: 'deck' }
      return
    }
    case 'trade':
      if (s.trade.waiting.includes(me)) {
        if (s.trade.round === 3) yield { type: 'TRADE_CARD', playerId: me, prompt: s.trade.prompt, cardId: 'none' }
        for (const cardId of tradeCards(state, me, s.trade)) yield { type: 'TRADE_CARD', playerId: me, prompt: s.trade.prompt, cardId }
      } else {
        const keep = [...(s.trade.scientistDraw ?? [])].sort((a, b) => cardWorth(state, me, b) - cardWorth(state, me, a))[0]
        yield { type: 'TRADE_SETTLE', playerId: me, gift: 0, ...(keep !== undefined ? { keep } : {}) }
      }
      return
    case 'move': {
      const { moves } = planMoves(state, me, ev)
      if (moves.length) yield { type: 'MOVES', playerId: me, moves }
      if (moves.length) yield { type: 'MOVE', playerId: me, ...moves[0] }
      // Bringing order costs units and ends the movement: only where it pays.
      const areas = landAreasOf(ctx, s.empireId).filter((a) => g.areas[a].disordered)
      yield* best(state, ev, [{ type: 'END_MOVEMENT', playerId: me }, ...areas.map((area): GameAction => ({ type: 'REMOVE_DISORDER', playerId: me, area }))])
      return
    }
    case 'conflicts':
      yield* battle(state, me)
      return
    case 'destiny':
      if (!s.kismet) yield { type: 'DESTINY', playerId: me, discard: unwanted(state, me, ev) }
      return
    case 'destinyDiscard':
      yield { type: 'DESTINY_DISCARD', playerId: me, discard: worst().slice(0, hand.length - s.limit) }
      return
    case 'civilise': {
      if (s.lateral || s.assassination) return
      if (s.drawnLeader) {
        const areas = s.empireId ? landAreasOf(ctx, s.empireId).sort((a, b) => g.areas[b].city - g.areas[a].city) : []
        yield* best(state, ev, areas.slice(0, 6).map((area) => ({ type: 'KEEP_LEADER', playerId: me, keep: true, area })), s.empireId)
        yield { type: 'KEEP_LEADER', playerId: me, keep: false }
        return
      }
      const { parts, draw } = planCivilise(state, me, ev)
      if (parts.length) yield { type: 'CIVILISE', playerId: me, parts, end: !draw }
      yield { type: 'END_ACTION', playerId: me }
      return
    }
    case 'buyGlory': {
      const purchases: Record<EmpireId, number> = {}
      for (const e of empiresOf(ctx, me)) {
        const price = gloryPrice(ctx, e)
        const most = Math.floor(e.money / price)
        let value = ev.value(ctx)
        for (let n = 1; n <= most; n++) {
          e.money -= price
          g.players[me].glory += 1
          const next = ev.value(ctx)
          if (next <= value) {
            e.money += price
            g.players[me].glory -= 1
            break
          }
          value = next
          purchases[e.id] = n
        }
      }
      yield { type: 'BUY_GLORY', playerId: me, purchases }
      return
    }
    case 'bid':
      // The card played decides who goes first; it isn't worth a good one.
      for (const cardId of worst()) yield { type: 'BID', playerId: me, prompt: s.prompt, cardId }
      return
    case 'enhancedDiscard':
      yield { type: 'DISCARD_TO_LIMIT', playerId: me, discard: worst().slice(0, Math.max(0, hand.length - 6)) }
      return
  }
}

/** The event worth playing now, if any (./events.ts). */
function playEvent(state: GameState, me: PlayerId, ev: Evaluator): GameAction | null {
  return eventNow(state, me, ev)?.play ?? null
}

function eventNow(state: GameState, me: PlayerId, ev: Evaluator, tied = false): ReturnType<typeof bestEvent> {
  return bestEvent(state, me, ev, {
    outlook: (s, empireId, action) => outlook(s, me, ev, empireId, action),
    trade: (s) => {
      const ctx = readingContext(s)
      if (s.game.step.kind === 'trade') return tradeOutlook(s, me, ev, s.game.step.trade)
      if (s.game.step.kind !== 'tradePartner') return 0
      const e = empire(ctx, s.game.step.empireId)
      return Math.max(0, ...rankedTradePartners(ctx, e).map((id) => tradeGain(s, me, ev, e.id, id)))
    },
  }, tied)
}

/** The actions the rules accept, by what they lead to, most glory first. */
function best(state: GameState, ev: Evaluator, actions: GameAction[], fresh?: EmpireId | null): GameAction[] {
  return actions
    .map((action) => ({ action, next: after(state, action) }))
    .filter((x) => x.next)
    .map(({ action, next }) => ({ action, value: ev.value(readingContext(next!), new Set(fresh ? [fresh] : [])) }))
    .sort((a, b) => b.value - a.value)
    .map((x) => x.action)
}

// ---------------------------------------------------------------- trade

const AVERAGE_CARD = 3

/** Glory a trade with an empire promises: the levels it may win and the money the cards bring, against what they give the other side. */
function tradeGain(state: GameState, me: PlayerId, ev: Evaluator, empireId: EmpireId, partnerId: EmpireId): number {
  const ctx = contextFor(state, null)
  const [e, x] = [ctx.g.empires[empireId], ctx.g.empires[partnerId]]
  const card = Math.max(0, ...ctx.g.players[me].hand.map((c) => cardById(c).value))
  const lead = tradeValue(ctx, e).total + card * (actionEffect(ctx, e, 'gazumped') ? 2 : 1) - tradeValue(ctx, x).total - AVERAGE_CARD
  const win = 1 / (1 + Math.exp(-lead / 1.5))
  const now = ev.value(ctx)
  // One level for winning, one for having chosen to trade, one more from a more advanced partner (05.009).
  // Crack Trader doubles what the winner makes, Joint Venture adds one to less than three.
  const plain = 2 + (x.level > e.level ? 1 : 0)
  const levels = plain * (actionEffect(ctx, e, 'crackTrader') ? 2 : 1) + (plain < 3 && actionEffect(ctx, e, 'jointVenture') ? 1 : 0)
  e.level += levels
  const won = ev.value(ctx) - now
  e.level -= levels
  x.level += 1 + (e.level > x.level ? 1 : 0)
  const lost = ev.value(ctx) - now
  return win * won + (1 - win) * (lost + 0.03 * AVERAGE_CARD)
}

/** Glory the trade being made promises this side, the cards played on it counted (rules version 62: they are played once the partner is known). */
function tradeOutlook(state: GameState, me: PlayerId, ev: Evaluator, trade: TradeState): number {
  const ctx = contextFor(state, null)
  const g = ctx.g
  const starts = g.empires[trade.empireId].owner === me
  const e = g.empires[starts ? trade.empireId : trade.partner]
  if (!e || e.owner !== me) return 0
  const other = starts ? trade.partner : trade.empireId
  const x = other === 'deck' ? null : g.empires[other]
  const card = Math.max(0, ...g.players[me].hand.map((c) => cardById(c).value))
  const side = (y: Empire, c: number) => tradeValue(ctx, y).total + c * (actionEffect(ctx, y, 'gazumped') ? 2 : 1)
  const win = 1 / (1 + Math.exp(-(side(e, card) - (x ? side(x, AVERAGE_CARD) : AVERAGE_CARD)) / 1.5))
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
  return win * worth(mine, consolation) + (1 - win) * (worth(consolation, theirs) + 0.03 * AVERAGE_CARD)
}

/** The cards to offer, best first: the least valuable that should still win, else the lowest, since the other side is paid its value. */
function tradeCards(state: GameState, me: PlayerId, trade: { empireId: EmpireId; partner: EmpireId | 'deck' }): number[] {
  const ctx = readingContext(state)
  const hand = [...ctx.g.players[me].hand].sort((a, b) => cardById(a).value - cardById(b).value || cardWorth(state, me, a) - cardWorth(state, me, b))
  const mine = ctx.g.empires[trade.empireId].owner === me ? trade.empireId : trade.partner
  const other = mine === trade.empireId ? trade.partner : trade.empireId
  if (mine === 'deck') return hand
  const lead = tradeValue(ctx, ctx.g.empires[mine]).total - (other === 'deck' ? 0 : tradeValue(ctx, ctx.g.empires[other]).total)
  // Beating a card of 5 wins most trades. Gazumped! doubles the card.
  const times = actionEffect(ctx, ctx.g.empires[mine], 'gazumped') ? 2 : 1
  const enough = hand.filter((c) => lead + times * cardById(c).value > 5)
  if (enough.length) return [...enough, ...hand]
  const top = cardById(hand[hand.length - 1] ?? 0)?.value ?? 0
  return lead + times * top >= AVERAGE_CARD ? [...hand].reverse() : hand
}

// ---------------------------------------------------------------- battles

function* battle(state: GameState, me: PlayerId): Generator<GameAction> {
  const ctx = readingContext(state)
  const s = ctx.g.step
  if (s.kind !== 'conflicts') return
  const c = s.conflict
  if (!c) {
    // The surest first: what it wins may help with the next.
    const odds = (area: string) => {
      const enemy = [...new Set(unitsIn(ctx, area).map((u) => u.empireId))].find((x) => x !== s.empireId)
      return enemy ? winChance(ctx, area, s.empireId, enemy, me) : 1
    }
    for (const area of [...s.areas].sort((a, b) => odds(b) - odds(a))) yield { type: 'RESOLVE_CONFLICT', playerId: me, area }
    return
  }
  const attacking = c.active.player === me && c.active.empireId !== 'kingdom'
  if (c.sub === 'retreat' && !c.bribe && c.active.empireId !== 'kingdom') {
    const win = winChance(ctx, c.area, c.active.empireId, c.defender.empireId, me)
    // Better a retreat than a lost army, on either side.
    yield { type: 'RETREAT', playerId: me, retreat: (attacking ? win : 1 - win) < 0.2 }
    yield { type: 'RETREAT', playerId: me, retreat: false }
    return
  }
  if (c.sub === 'redraw') {
    const card = (attacking ? c.active : c.defender).card ?? 0
    yield { type: 'REDRAW', playerId: me, redraw: card <= AVERAGE_CARD }
    return
  }
  if (c.sub !== 'commit') return
  const side = c.active.player === me && !c.active.ready ? c.active : c.defender
  const units = unitsIn(ctx, c.area, side.empireId).filter((u) => !side.setAside.includes(u.id)).map((u) => u.id)
  // Everything at once: units held back only help in a second round that may never come.
  if (commitChoices(ctx, me)?.tactician) yield { type: 'COMMIT', playerId: me, prompt: c.prompt, unitIds: units, tactician: true }
  yield { type: 'COMMIT', playerId: me, prompt: c.prompt, unitIds: units, tactician: false }
}

// ---------------------------------------------------------------- action markers

/** The actions an empire's marker is chosen among. Destiny is the player's, whichever empire does it. */
const CHOICES: ActionKind[] = ['production', 'trade', 'manoeuvre', 'destiny', 'civilise', 'discard']

/**
 * One marker for each empire and one in front of the player if there is room
 * for another empire: every action is tried for every empire, and the markers
 * are shared out for the most glory in all, as there is only one of each
 * (01.003) and a Wild card.
 */
function placeMarkers(state: GameState, me: PlayerId, ev: Evaluator): GameAction | null {
  const step = state.game.step
  if (step.kind !== 'markers') return null
  const ctx = readingContext(state)
  const faces = markerFaces(ctx, me)
  const seats: (EmpireId | null)[] = [...empiresOf(ctx, me).map((e) => e.id), ...Array<null>(nonEmpireAllowance(ctx, me)).fill(null)]
  const worth = seats.map((empireId, i) => {
    // Two loose markers would be judged alike.
    const kinds: ActionKind[] = empireId ? CHOICES : seats.indexOf(null) === i ? ['start', 'destiny'] : ['destiny']
    return new Map(kinds.map((action) => [action, outlook(state, me, ev, empireId, action)]))
  })
  let best: { total: number; picks: { face: MarkerFace; plan?: ActionKind }[] } = { total: -Infinity, picks: [] }
  const share = (i: number, left: MarkerFace[], picks: { face: MarkerFace; plan?: ActionKind }[], total: number): void => {
    if (i === seats.length) {
      if (total > best.total) best = { total, picks }
      return
    }
    for (const face of new Set(left)) {
      const rest = [...left]
      rest.splice(rest.indexOf(face), 1)
      if (face === 'wild') {
        for (const [plan, n] of worth[i]) share(i + 1, rest, [...picks, { face, plan }], total + n - WILD_COST)
        // A marker that does nothing costs nothing either.
      } else share(i + 1, rest, [...picks, { face }], total + (worth[i].get(face as ActionKind) ?? 0))
    }
  }
  share(0, faces, [], 0)
  return { type: 'PLACE_MARKERS', playerId: me, prompt: step.prompt, placements: seats.map((empireId, i) => ({ empireId, ...best.picks[i] })) }
}

/** A Wild card on an empire without an Administrator costs it the turn's free progress. */
const WILD_COST = 0.25

/** What a Destiny would bring: fuller hands, and with none in hand worth starting, the chance of drawing an empire. */
function destinyWorth(state: GameState, me: PlayerId, ev: Evaluator): number {
  const step = state.game.step
  if (step.kind !== 'destiny') return 0
  const ctx = readingContext(state)
  const { hand } = ctx.g.players[me]
  const drawn = Math.max(0, step.limit - hand.length) + step.extra
  const early = ev.early()
  const cards = WEIGHTS.card * early * drawn
  if (empiresOf(ctx, me).length >= maxEmpires(ctx) || promising(state, me, ev).size) return cards
  const found = 1 - (1 - startChance(state, me)) ** (drawn + unwanted(state, me, ev).length)
  return cards + WEIGHTS.newEmpire * early * found
}

/** What an action would bring, in glory: the position after it, played out as the player would, less the one now. */
function outlook(state: GameState, me: PlayerId, ev: Evaluator, empireId: EmpireId | null, action: ActionKind): number {
  const ctx = readingContext(state)
  const now = ev.value(ctx)
  const marker = (id: string, face: MarkerFace, on: EmpireId | null): ActionMarker => ({ id, owner: me, face, empireId: on, flipped: false, usedAs: null })
  if (action === 'discard') {
    if (!empireId) return 0
    const without = contextFor(state, null)
    const { g } = without
    for (const u of Object.values(g.units)) if (u.empireId === empireId) delete g.units[u.id]
    for (const l of leadersOf(without, empireId)) delete g.leaders[l.id]
    delete g.empires[empireId]
    const alone = ev.value(without)
    // An empire is only a means to glory: with no room for another, one that has had its day is worth giving
    // up for a better one next turn, though the start has to wait that long.
    if (empiresOf(ctx, me).length < maxEmpires(without)) return alone - now
    const next: GameState = { ...state, pendingPlayerIds: [me], game: { ...g, markers: [marker('ai-now', 'start', null)], step: { kind: 'startEmpire', marker: 'ai-now', player: me } } }
    const [heir] = rankStarts(next, me, ev, true)
    return alone - now + (heir ? 0.7 * Math.max(0, heir.value - alone) : 0)
  }
  // Only this marker is on the table, and one for later that keeps the turn from ending.
  const trial: GameState = {
    ...state,
    pendingPlayerIds: [me],
    game: { ...ctx.g, markers: [marker('ai-now', action, empireId), marker('ai-later', 'discard', null)], step: { kind: 'flip', action, player: me, passed: ctx.seats.filter((p) => p !== me) } },
  }
  const begun = pastWindows(after(trial, { type: 'FLIP', playerId: me, markerId: 'ai-now' }))
  if (!begun || !pendingOf(begun.game).includes(me)) return 0
  const s = begun.game.step
  const gain = (next: GameState | null, fresh: EmpireId | null = null) => (next ? ev.value(readingContext(next), new Set(fresh ? [fresh] : [])) - now : 0)
  // The best card that needs this action counts towards it.
  const card = s.kind === 'startEmpire' || s.kind === 'tradePartner' ? 0 : (eventNow(begun, me, ev, true)?.gain ?? 0)
  switch (s.kind) {
    case 'startEmpire': {
      const [idea] = rankStarts(begun, me, ev, true)
      return idea ? Math.max(0, idea.value - now) : 0
    }
    case 'maintain':
    case 'build':
      return gain(planBuilds(begun, me, ev).state) + card
    case 'move':
      return gain(planMoves(begun, me, ev, true).state) + card
    case 'civilise': {
      const plan = planCivilise(begun, me, ev, true)
      // The quick plan leaves out what needs the hand or the cup.
      const leader = empireId && leadersOf(ctx, empireId).length === 0 ? 0.25 : 0.1
      return gain(plan.state, empireId) + leader + card
    }
    case 'destiny':
      return destinyWorth(begun, me, ev) + card
    case 'tradePartner': {
      const partners = empireId ? rankedTradePartners(readingContext(begun), begun.game.empires[empireId]) : []
      if (!empireId || !partners.length) return 0.1
      return Math.max(...partners.map((id) => tradeGain(begun, me, ev, empireId, id)))
    }
    default:
      return 0
  }
}
