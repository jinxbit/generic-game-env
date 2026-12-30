// The computer player of 7 Ages: an early, simple one, written to be replaced.
//
// It plays by rules of thumb and arithmetic only: no language model, no
// network, nothing learned. Whenever its player may act, `chooseMove` gives an
// action the rules accept. It looks one action ahead, for whatever is worth
// most in glory (./evaluate.ts), its goals counted (./goals), working out what an action would bring by
// carrying it out on a copy with the rules themselves (./plans.ts, and
// ./events.ts for the event cards). Before it places its markers,
// `chooseWithCare` also plays the turn out in its head (./rehearse.ts).
//
// Everything about it is in this folder, behind this one function: replacing
// it means giving another `chooseWithCare` (the package's `ai` entry point).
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
import { leaderOutlook } from '../engine/civilise.ts'
import { plagueOptions } from '../engine/cardEventsMore.ts'
import { commitChoices, pendingRedrawSide, pendingRetreatSide } from '../engine/conflict.ts'
import type { Ctx } from '../engine/context.ts'
import { actionEffect, empiresOf, empire, ix, leadersOf, landAreasOf, unitsIn } from '../engine/query.ts'
import { availablePreActions, christianityTargets, oracleTargets, type PrePower } from '../engine/powers.ts'
import { rankedTradePartners, tradeValue } from '../engine/trade.ts'
import { gloryPrice, heresyEmpires, markerFaces, maxEmpires, nonEmpireAllowance } from '../engine/turn.ts'
import { contextFor, pendingOf, readingContext, type GameState } from '../rules.ts'
import type { ActionKind, ActionMarker, AreaId, EmpireId, GameAction, MarkerFace, PlayerId, UnitId } from '../types.ts'
import { matchingColour } from './colours.ts'
import { FIRST, planAhead, type Outcome } from './ahead.ts'
import { leaves, sendIn, wantsAnother } from './combat/index.ts'
import { winChance, type Evaluator } from './evaluate.ts'
import { bestEvent, bestReaction } from './events.ts'
import { doneForText } from './goals/future.ts'
import { judge } from './goals/index.ts'
import { prospectsOf } from './goals/life.ts'
import { standingsOf } from './goals/standing.ts'
import { contenders, rehearsals, rehearse, type MarkerPlan, type Rehearsal } from './rehearse.ts'
import { tradeOutlook, tradeUnderWay } from './trades.ts'
import { after, cardWorth, drawsFor, holds, pastWindows, planBuilds, planCivilise, planMoves, promising, rankStarts, searchesEmpire, startChance, unwanted, without } from './plans.ts'
import { changeOf, compared, listening, noted, options, quietly, said, type Change, type Idea, type Thought } from './thoughts.ts'
import { WEIGHTS } from './weights.ts'

export { type Change, type Choice, type Option, type Thought } from './thoughts.ts'
export { tuned, WEIGHT_INFO, WEIGHTS, type WeightId, type Weights } from './weights.ts'

/**
 * The next action for `playerId`, who must be one of `pendingPlayerIds`.
 * Throws only if nothing at all is accepted, which would be a bug.
 */
export function chooseMove(state: GameState, playerId: PlayerId, seed = 0): GameAction {
  for (const action of ideas(state, playerId, seed)) if (action && holds(state, action)) return action
  throw new Error(`The computer player found no move at ${state.game.step.kind}.`)
}

/**
 * The same, and before placing its markers it plays the turn out for each of its best plans, which takes a few
 * seconds: what the site plays with. Everything else (its training, its tests, the turn it plays out) goes by `chooseMove`.
 */
export function chooseWithCare(state: GameState, playerId: PlayerId, seed = 0): GameAction {
  const thoughts = thinking(state, playerId, seed)
  let x = thoughts.next([])
  while (!x.done) x = thoughts.next(x.value.map((piece) => thinkPiece(state, playerId, piece, seed)))
  return x.value
}

/** A part of its thinking that needs nothing of the other parts. */
/** `after`: the plan starts from where this action leads, such as with a leader or without. */
export type Piece = Rehearsal | { kind: 'plan'; empireId: EmpireId; first: ActionKind; after?: GameAction }

/**
 * How `chooseWithCare` thinks, a round of pieces at a time: whoever runs it works each piece out with `thinkPiece`, wherever and in whatever
 * order, and gives the results back in the order asked. So the site can spread them over the cores there are and always comes to the same move.
 */
export function* thinking(state: GameState, playerId: PlayerId, seed = 0): Generator<Piece[], GameAction, unknown[]> {
  const first = chooseMove(state, playerId, seed)
  if (WEIGHTS.plans && state.game.step.kind === 'civilise') return yield* leaderByPlans(state, playerId, first)
  if (first.type !== 'PLACE_MARKERS' || (!WEIGHTS.rehearse && !WEIGHTS.plans)) return first
  const ahead = new Map<EmpireId, Outcome[]>()
  if (WEIGHTS.plans) {
    const pieces = needPlans(state, playerId).flatMap((empireId) => FIRST.map((action) => ({ kind: 'plan' as const, empireId, first: action })))
    const outcomes = pieces.length ? ((yield pieces) as Outcome[]) : []
    pieces.forEach(({ empireId }, i) => ahead.set(empireId, [...(ahead.get(empireId) ?? []), outcomes[i]]))
  }
  const plans = markerPlans(state, playerId, ahead)
  if (WEIGHTS.rehearse) return plans.length < 2 ? first : yield* rehearsals(plans)
  return plans.find(({ action }) => holds(state, action))?.action ?? first
}

/**
 * What a drawn leader has to add to an empire's best plan to be kept while it may draw again. The average of all types is about 1 (16 empires of
 * finished games: from nothing for a Builder to 5.5 for a Religious one), but one draw in four finds nobody, and what a leader is good for when
 * rivals attack doesn't show in the plans.
 */
const ANOTHER_DRAW = 0.5

/**
 * Which leader an empire gets, by its best plan with each (Lior, 28 Dec 2026: "a big contributor to an empire’s direction is the leaders it has
 * access to"). A drawn one goes back while it may still draw and another would likely bring more; of several by name it takes the best. Any other
 * part of a Civilise is as `chosen`.
 */
function* leaderByPlans(state: GameState, me: PlayerId, chosen: GameAction): Generator<Piece[], GameAction, unknown[]> {
  const step = state.game.step
  if (step.kind !== 'civilise' || !step.empireId) return chosen
  const { empireId } = step
  /** What the best plan comes to after each of these. */
  function* best(ways: GameAction[]): Generator<Piece[], number[], unknown[]> {
    const outcomes = (yield ways.flatMap((way) => FIRST.map((first): Piece => ({ kind: 'plan', empireId, first, after: way })))) as Outcome[]
    return ways.map((_, i) => Math.max(...outcomes.slice(i * FIRST.length, (i + 1) * FIRST.length).map((x) => x.total)))
  }
  if (chosen.type === 'KEEP_LEADER' && chosen.keep) {
    const back: GameAction = { type: 'KEEP_LEADER', playerId: me, keep: false }
    const next = after(state, back)
    if (!next || !holds(next, { type: 'DRAW_LEADER', playerId: me })) return chosen
    const [kept, returned] = yield* best([chosen, back])
    return kept - returned < ANOTHER_DRAW ? back : chosen
  }
  const [part] = chosen.type === 'CIVILISE' ? chosen.parts : []
  if (chosen.type !== 'CIVILISE' || part?.type !== 'PROMOTE_NAMED') return chosen
  const ctx = readingContext(state)
  const ways = leaderOutlook(ctx, empire(ctx, empireId)).named
    .map(({ name }): GameAction => ({ type: 'CIVILISE', playerId: me, parts: [{ ...part, name }] }))
    .filter((way) => holds(state, way))
  if (ways.length < 2) return chosen
  const totals = yield* best(ways)
  const way = ways[totals.indexOf(Math.max(...totals))]
  // The rest of the Civilise is thought through again with the leader there.
  return way.type === 'CIVILISE' && JSON.stringify(way.parts[0]) === JSON.stringify(part) ? chosen : way
}

export function thinkPiece(state: GameState, playerId: PlayerId, piece: Piece, seed = 0): unknown {
  return piece.kind === 'plan' ? quietly(() => planAhead(piece.after ? (after(state, piece.after) ?? state) : state, playerId, piece.empireId, piece.first, { choose: chooseMove })) : rehearse(state, playerId, piece, chooseMove, seed)
}

/** Why it makes its move in this position, or, given one it `made`, why it made it (./thoughts.ts). */
export function explain(state: GameState, playerId: PlayerId, made: GameAction | null = null, seed = 0): Thought {
  return noted(() => {
    for (const action of ideas(state, playerId, seed, made)) if (action && after(state, action)) return { action }
    throw new Error(`The computer player found no move at ${state.game.step.kind}.`)
  }, made)
}

/** What it would like to do, best first; then anything the plain bot can think of (../bots.ts), so that it never gets stuck. */
function* ideas(state: GameState, me: PlayerId, seed: number, made: GameAction | null = null): Generator<GameAction | null> {
  const g = state.game
  if (!g.nineLives && !g.choices?.length) {
    try {
      if (g.plague) {
        const ctx = contextFor(state, null)
        yield* best(state, judge(ctx, me), plagueOptions(ctx, g.plague.last, g.plague.chosen).map((area) => ({ type: 'PLAGUE_AREA', playerId: me, area })))
      } else if (g.reaction) {
        const answer = quietly(() => bestReaction(state, me, judge(contextFor(state, null), me)))
        if (answer) said(() => 'It answers the event because letting it stand would cost it more glory than the card is worth.')
        yield answer
      }
      else if (g.window) yield playEvent(state, me, judge(contextFor(state, null), me))
      else yield* wishes(state, me, seed, made)
    } catch (error) {
      // A position it can't think about is still one it can move in.
      if (!(error instanceof Error)) throw error
    }
  }
  yield* candidateMoves(state, me, seed)
}

function* wishes(state: GameState, me: PlayerId, seed: number, made: GameAction | null): Generator<GameAction | null> {
  const ctx = contextFor(state, null)
  const g = ctx.g
  const s = g.step
  const hand = g.players[me].hand
  const ev = judge(ctx, me)
  const worst = () => [...hand].sort((a, b) => cardWorth(state, me, a) - cardWorth(state, me, b))
  // A card worth playing is played by itself, and the action planned again with what it brought.
  yield playEvent(state, me, ev)
  switch (s.kind) {
    case 'colour': {
      const colour = matchingColour(state, me)
      said(() => 'It takes the counters nearest its own player colour, leaving the others what suits them better.')
      if (colour) yield { type: 'CHOOSE_COLOUR', playerId: me, colour }
      return
    }
    case 'markers':
      yield placeMarkers(state, me, ev, made)
      return
    case 'preAction':
      yield powerFirst(state, me, ev)
      return
    case 'heresyVote':
      if (!s.proposal) yield atonement(state, me, ev)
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
      compared(() => {
        const ideas = rankedTradePartners(ctx, e).map((id): Idea => {
          const x = outlookOf(state, me, ev, e.id, id)
          return { text: `${ctx.g.empires[id].name}, ${Math.round(100 * x.win)}% to win`, worth: x.gain }
        }).sort((a, b) => b.worth - a.worth)
        return { about: 'Whom to trade with', empireId: e.id, options: options(ideas.slice(0, 1), ideas.slice(1)), because: [] }
      })
      if (s.again && (!partner || partner.gain < 0)) yield { type: 'END_ACTION', playerId: me }
      if (partner) yield { type: 'TRADE_WITH', playerId: me, partner: partner.id }
      yield { type: 'TRADE_WITH', playerId: me, partner: 'deck' }
      return
    }
    case 'trade':
      if (s.trade.waiting.includes(me)) {
        if (s.trade.round === 3) yield { type: 'TRADE_CARD', playerId: me, prompt: s.trade.prompt, cardId: 'none' }
        said(() => 'It offers the lowest card that should still win the trade, or its lowest where none would: the other side is paid the card’s value.')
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
      yield* battle(state, me, seed)
      return
    case 'destiny':
      said(() => 'It gives up the cards worth least to it: those of little value in a trade, with no empire it could start soon.')
      if (!s.kismet) yield { type: 'DESTINY', playerId: me, discard: unwanted(state, me, ev) }
      return
    case 'destinyDiscard':
      said(() => 'It keeps the cards worth most to it.')
      yield { type: 'DESTINY_DISCARD', playerId: me, discard: worst().slice(0, hand.length - s.limit) }
      return
    case 'civilise': {
      if (s.lateral || s.assassination) return
      if (s.drawnLeader) {
        // Where it stands changes little else, so the safest come first and win a tie.
        const { dangers } = prospectsOf(ctx, me, ev)
        const risk = (a: AreaId) => (WEIGHTS.shelter ? Math.max(0, ...dangers.filter((d) => d.area === a).map((d) => d.capacity * d.desire.value)) : 0)
        const areas = s.empireId ? landAreasOf(ctx, s.empireId).sort((a, b) => risk(a) - risk(b) || g.areas[b].city - g.areas[a].city) : []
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
      said(() => (Object.keys(purchases).length ? 'It buys glory with the money its empires have less use for.' : 'Its money is worth more to it in its next Production than as glory.'))
      yield { type: 'BUY_GLORY', playerId: me, purchases }
      return
    }
    case 'bid':
      // The card played decides who goes first; it isn't worth a good one.
      said(() => 'The card played decides who goes first, which isn’t worth a good one to it.')
      for (const cardId of worst()) yield { type: 'BID', playerId: me, prompt: s.prompt, cardId }
      return
    case 'enhancedDiscard':
      yield { type: 'DISCARD_TO_LIMIT', playerId: me, discard: worst().slice(0, Math.max(0, hand.length - 6)) }
      return
  }
}

/** The event worth playing now, if any (./events.ts). */
function playEvent(state: GameState, me: PlayerId, ev: Evaluator): GameAction | null {
  const best = quietly(() => eventNow(state, me, ev))
  if (!best) return null
  compared(() => {
    const card = cardById(best.play.cardId)
    const on = best.play.target ? state.game.empires[best.play.target]?.name : null
    return { about: 'Whether to play an event', options: [{ text: `Play ${card.event.name}${on ? ` on the ${on}` : ''}`, worth: best.gain, chosen: true }, { text: 'Keep the card', worth: 0, chosen: false }], because: [] }
  })
  return best.play
}

function eventNow(state: GameState, me: PlayerId, ev: Evaluator, tied = false): ReturnType<typeof bestEvent> {
  return bestEvent(state, me, ev, {
    outlook: (s, empireId, action) => outlook(s, me, ev, empireId, action),
    trade: (s) => {
      const ctx = readingContext(s)
      if (s.game.step.kind === 'trade') return tradeUnderWay(contextFor(s, null), me, ev, s.game.step.trade)
      if (s.game.step.kind !== 'tradePartner') return 0
      const e = empire(ctx, s.game.step.empireId)
      return Math.max(0, ...rankedTradePartners(ctx, e).map((id) => tradeGain(s, me, ev, e.id, id)))
    },
  }, tied)
}

/** What its religion or an artefact lets an empire do right before it acts (engine/powers.ts), if that brings anything: a neutral area converted, a rival's put into disorder, order restored, a look at a hand. */
function powerFirst(state: GameState, me: PlayerId, ev: Evaluator): GameAction | null {
  const step = state.game.step
  if (step.kind !== 'preAction') return null
  const ctx = readingContext(state)
  const e = ctx.g.empires[ctx.g.markers.find((m) => m.id === step.marker)?.empireId ?? '']
  if (!e) return null
  const powers = availablePreActions(ctx, e, step.used)
  const using = (power: PrePower, more: { area?: AreaId; unitId?: UnitId; target?: PlayerId } = {}): GameAction => ({ type: 'PRE_ACTION', playerId: me, power, ...more })
  const calm = (power: PrePower) => (powers.includes(power) ? landAreasOf(ctx, e.id).filter((a) => ctx.g.areas[a].disordered).map((area) => using(power, { area })) : [])
  const faith = powers.some((p) => p.startsWith('christianity')) ? christianityTargets(ctx, e) : null
  const ideas = [
    ...calm('buddhismCalm'),
    ...calm('populistCalm'),
    ...(faith?.convert ?? []).flatMap(({ area, units }) => [...new Map(units.map((id) => [`${ctx.g.units[id].area}|${ctx.g.units[id].type}`, id])).values()].map((unitId) => using('christianityConvert', { area, unitId }))),
    ...(faith?.disorder ?? []).map((area) => using('christianityDisorder', { area })),
  ]
  const now = ev.value(ctx)
  let best: { action: GameAction; gain: number } | null = null
  for (const action of ideas) {
    // A kingdom may resist: what it brings on average.
    const ends = (drawsFor(state, action) ? DRAWS : [1]).flatMap((seed) => after(state, action, seed) ?? [])
    if (!ends.length) continue
    const gain = ends.reduce((n, next) => n + ev.value(readingContext(next)), 0) / ends.length - now
    if (gain > 0.02 && gain > (best?.gain ?? 0)) best = { action, gain }
  }
  // The Oracle costs nothing, and may bring a card.
  if (!best && powers.includes('oracle')) return using('oracle', { target: oracleTargets(ctx, e)[0] })
  return best?.action ?? null
}

/** How the cards could fall, where a power depends on one drawn. */
const DRAWS = [1, 2, 3, 4, 5]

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

/** Glory a trade with an empire promises. */
const tradeGain = (...asked: Parameters<typeof outlookOf>): number => outlookOf(...asked).gain

const outlookOf = (state: GameState, me: PlayerId, ev: Evaluator, empireId: EmpireId, partnerId: EmpireId) =>
  tradeOutlook(contextFor(state, null), ev, empireId, partnerId, Math.max(0, ...state.game.players[me].hand.map((c) => cardById(c).value)))

/** The cards to offer, best first: the least valuable that should still win, else the lowest, since the other side is paid its value. */
function tradeCards(state: GameState, me: PlayerId, trade: { empireId: EmpireId; partner: EmpireId | 'deck' }): number[] {
  const ctx = readingContext(state)
  const hand = [...ctx.g.players[me].hand].sort((a, b) => cardById(a).value - cardById(b).value || cardWorth(state, me, a) - cardWorth(state, me, b))
  const mine = ctx.g.empires[trade.empireId].owner === me ? trade.empireId : trade.partner
  const other = mine === trade.empireId ? trade.partner : trade.empireId
  if (mine === 'deck') return hand
  const lead = tradeValue(ctx, ctx.g.empires[mine]).total - (other === 'deck' ? 0 : tradeValue(ctx, ctx.g.empires[other]).total)
  // Beating a card somewhat better than the average wins most trades. Gazumped! doubles the card.
  const times = actionEffect(ctx, ctx.g.empires[mine], 'gazumped') ? 2 : 1
  // The levels at stake are worth far more than the money a card pays, so it counts on the best card there is.
  const beaten = WEIGHTS.wholeHand && other !== 'deck' ? 7 : WEIGHTS.averageCard + 2
  const enough = hand.filter((c) => lead + times * cardById(c).value > beaten)
  if (enough.length) return [...enough, ...hand]
  const top = cardById(hand[hand.length - 1] ?? 0)?.value ?? 0
  return lead + times * top >= (WEIGHTS.wholeHand ? 1 : WEIGHTS.averageCard) ? [...hand].reverse() : hand
}

// ---------------------------------------------------------------- battles

function* battle(state: GameState, me: PlayerId, seed: number): Generator<GameAction> {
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
    if (s.areas.length > 1) said(() => `It fights the surest battle first, since what it wins may help with the next: ${[...s.areas].sort((a, b) => odds(b) - odds(a)).map((a) => `${ix(ctx).area.get(a)!.name} ${Math.round(100 * odds(a))}%`).join(', ')}.`)
    for (const area of [...s.areas].sort((a, b) => odds(b) - odds(a))) yield { type: 'RESOLVE_CONFLICT', playerId: me, area }
    return
  }
  const attacking = c.active.player === me && c.active.empireId !== 'kingdom'
  if (c.sub === 'retreat' && !c.bribe && c.active.empireId !== 'kingdom') {
    const which = pendingRetreatSide(c)
    const thought = WEIGHTS.tactics && which ? leaves(ctx, me, which === 'active' ? 0 : 1) : null
    if (thought) {
      said(() => `It thinks the battle through as both sides could go on with it: staying, it would hold the area in ${Math.round(100 * thought.hold)}% of cases${thought.leave ? ', which is not worth the units it would cost, so it leaves' : ''}.`)
      yield { type: 'RETREAT', playerId: me, retreat: thought.leave }
      yield { type: 'RETREAT', playerId: me, retreat: false }
      return
    }
    const win = winChance(ctx, c.area, c.active.empireId, c.defender.empireId, me)
    // Better a retreat than a lost army, on either side.
    const chance = attacking ? win : 1 - win
    said(() => `It sees a ${Math.round(100 * chance)}% chance to win this battle, and retreats below ${Math.round(100 * WEIGHTS.retreat)}%.`)
    yield { type: 'RETREAT', playerId: me, retreat: chance < WEIGHTS.retreat }
    yield { type: 'RETREAT', playerId: me, retreat: false }
    return
  }
  if (c.sub === 'redraw') {
    const which = pendingRedrawSide(c)
    const drawn = which && c[which].card
    const another = WEIGHTS.tactics && which && drawn !== null ? wantsAnother(ctx, me, which === 'active' ? 0 : 1, cardById(drawn as number).value) : null
    const card = (attacking ? c.active : c.defender).card ?? 0
    yield { type: 'REDRAW', playerId: me, redraw: another ?? card <= WEIGHTS.averageCard }
    return
  }
  if (c.sub !== 'commit') return
  const side = c.active.player === me && !c.active.ready ? c.active : c.defender
  const units = unitsIn(ctx, c.area, side.empireId).filter((u) => !side.setAside.includes(u.id)).map((u) => u.id)
  const plan = WEIGHTS.tactics && units.length > 0 ? sendIn(ctx, me, side === c.active ? 0 : 1, seed) : null
  if (plan) {
    const kept = units.length - plan.unitIds.length
    if (plan.hopeless) said(() => 'It has next to no chance to hold the area, so it fights to cost the enemy units.')
    if (units.length > 1) said(() => `It sends in ${plan.unitIds.length} of ${units.length} units${kept ? ` and keeps ${kept} back: whoever loses a round loses all it sent in, and whoever has sent in everything fights on in disorder` : ': here that is worth the risk'}. ${plan.often > 0.95 ? 'With this card it always would.' : `With this card it would do so in ${Math.round(100 * plan.often)}% of cases, so that nobody can count on it.`}`)
    yield { type: 'COMMIT', playerId: me, prompt: c.prompt, unitIds: plan.unitIds, tactician: plan.tactician }
  }
  // Everything at once: units held back only help in a second round that may never come.
  if (units.length > 1) said(() => 'It sends in everything at once: units held back only help in a second round that may never come.')
  if (commitChoices(ctx, me)?.tactician) yield { type: 'COMMIT', playerId: me, prompt: c.prompt, unitIds: units, tactician: true }
  yield { type: 'COMMIT', playerId: me, prompt: c.prompt, unitIds: units, tactician: false }
}

// ---------------------------------------------------------------- action markers

const ACTION_NAMES: Record<ActionKind, string> = { start: 'Start an empire', production: 'Production', trade: 'Trade and progress', manoeuvre: 'Manoeuvre', destiny: 'Destiny', civilise: 'Civilise', discard: 'Discard the empire' }

/** What a marker counts for that can do nothing where it lies, such as Start an empire on an empire: any action that at least does no harm is better. */
const USELESS = -0.01

/** What an action of an empire that is done for counts for: enough to pick the best where a marker is left over. */
const LEFTOVER = 0.1

/** The actions an empire's marker is chosen among. Destiny is the player's, whichever empire does it. */
const CHOICES: ActionKind[] = ['production', 'trade', 'manoeuvre', 'destiny', 'civilise', 'discard']

/**
 * One marker for each empire and one in front of the player if there is room
 * for another empire: every action is tried for every empire, and the markers
 * are shared out for the most glory in all, as there is only one of each
 * (01.003) and a Wild card.
 */
function placeMarkers(state: GameState, me: PlayerId, ev: Evaluator, made: GameAction | null = null, tell?: (plans: MarkerPlan[]) => void, ahead?: ReadonlyMap<EmpireId, Outcome[]>): GameAction | null {
  const step = state.game.step
  if (step.kind !== 'markers') return null
  const ctx = readingContext(state)
  const faces = markerFaces(ctx, me)
  const seats: (EmpireId | null)[] = [...empiresOf(ctx, me).map((e) => e.id), ...Array<null>(nonEmpireAllowance(ctx, me)).fill(null)]
  /** What each action would change, noted only when somebody asks why. */
  const changes = seats.map(() => new Map<ActionKind, Change[]>())
  const asked = listening()
  const worth = seats.map((empireId, i) => {
    // Two loose markers would be judged alike.
    const kinds: ActionKind[] = empireId ? CHOICES : seats.indexOf(null) === i ? ['start', 'destiny'] : ['destiny']
    // One that is done for only gets what no other empire has a use for: "not worth wasting any action on them in this state except of destiny" (Lior, 28 Dec 2026).
    const share = (action: ActionKind) => (empireId && action !== 'destiny' && action !== 'discard' && ev.doneFor(empireId) ? LEFTOVER : 1)
    return new Map(kinds.map((action) => [action, share(action) * quietly(() => outlook(state, me, ev, empireId, action, asked ? (then, fresh) => changes[i].set(action, changeOf(ev, ctx, then, fresh)) : undefined))]))
  })
  // An empire that earns too little goes by what its plans would bring in the turns to come (./ahead.ts).
  seats.forEach((empireId, i) => {
    const plans = (empireId && ahead?.get(empireId)) || []
    const most = Math.max(...plans.map((x) => x.total))
    for (const plan of plans) worth[i].set(plan.actions[0], (worth[i].get(plan.actions[0]) ?? 0) - WEIGHTS.planned * (most - plan.total))
  })
  /** What is left of an action's worth after those before it: a second Destiny looks for an empire only if the first finds none. */
  const again = (picks: Picks, action: ActionKind) => (WEIGHTS.doneFor && action === 'destiny' && picks.some((x) => (x.plan ?? x.face) === 'destiny') ? 1 - ev.found : 1)
  type Picks = { face: MarkerFace; plan?: ActionKind }[]
  let best: { total: number; picks: Picks } = { total: -Infinity, picks: [] }
  /** The best way to come to each set of actions. */
  const ways = new Map<string, { total: number; picks: Picks }>()
  const deal = (i: number, left: MarkerFace[], picks: { face: MarkerFace; plan?: ActionKind }[], total: number): void => {
    if (i === seats.length) {
      if (total > best.total) best = { total, picks }
      const key = picks.map((x) => x.plan ?? x.face).join()
      if (total > (ways.get(key)?.total ?? -Infinity)) ways.set(key, { total, picks })
      return
    }
    for (const face of new Set(left)) {
      const rest = [...left]
      rest.splice(rest.indexOf(face), 1)
      if (face === 'wild') {
        for (const [plan, n] of worth[i]) deal(i + 1, rest, [...picks, { face, plan }], total + again(picks, plan) * n - WEIGHTS.wild)
        // A marker that does nothing costs nothing either.
      } else deal(i + 1, rest, [...picks, { face }], total + again(picks, face as ActionKind) * (worth[i].get(face as ActionKind) ?? USELESS))
    }
  }
  deal(0, faces, [], 0)
  const placing = (picks: Picks): GameAction => ({ type: 'PLACE_MARKERS', playerId: me, prompt: step.prompt, placements: seats.map((empireId, i) => ({ empireId, ...picks[i] })) })
  const plans = (): MarkerPlan[] => [...ways.values()].sort((a, b) => b.total - a.total).map(({ total, picks }) => ({ total, action: placing(picks) }))
  tell?.(plans())
  /** The placement its reasons are about: the one it made, also where it would choose another now. */
  let told = best.picks
  // Asked why it placed other markers than it would at first judgement: having played the turn out, if they were among the ones it plays out.
  if (made?.type === 'PLACE_MARKERS') {
    const placed = (x: GameAction) => (x.type === 'PLACE_MARKERS' ? x.placements.map((m) => `${m.empireId}:${m.face}:${m.plan ?? ''}`).join() : '')
    const same = contenders(plans()).findIndex((x) => placed(x.action) === placed(made))
    if (same > 0) {
      best = [...ways.values()].sort((a, b) => b.total - a.total)[same]
      said(() => 'At first judgement another choice looked a little better. It then played the turn out in its head for its best few, and this one left it best off.')
    }
    told = best.picks
    const loose = made.placements.filter((m) => !m.empireId)
    const theirs = seats.map((id) => (id ? made.placements.find((m) => m.empireId === id) : loose.shift()))
    if (theirs.every((x) => x !== undefined)) told = theirs.map(({ face, plan }) => ({ face, ...(plan ? { plan } : {}) }))
  }
  if (asked) {
    seats.forEach((empireId, i) => {
      const { face, plan } = told[i]
      const action = plan ?? (face as ActionKind)
      const ideas = [...worth[i]].map(([kind, n]): Idea => ({ text: ACTION_NAMES[kind], worth: n, because: changes[i].get(kind) }))
      const mine: Idea = { text: ACTION_NAMES[action] ?? face, worth: worth[i].get(action) ?? 0 }
      const because = (mine.worth > 0 && changes[i].get(action)) || []
      compared(() => ({ about: 'Its action this turn', ...(empireId ? { empireId } : {}), options: options([face === 'wild' ? { ...mine, text: `${mine.text}, with its Wild marker`, key: mine.text } : mine], ideas, 6), because, action, secret: true }))
    })
    for (const id of seats) if (id && ev.doneFor(id)) said(() => doneForText(empire(ctx, id)))
    if (seats.length > 1) said(() => 'There is one marker of each action and a Wild one, so it shares them out for the most glory in all, not the best for each empire.')
  }
  return placing(best.picks)
}

/** An empire's best plan for each action it could take now, played some turns ahead, the best first. */
export const plansOf = (state: GameState, me: PlayerId, empireId: EmpireId, seed = 0): Outcome[] =>
  FIRST.map((first) => planAhead(state, me, empireId, first, { choose: chooseMove }, seed)).sort((a, b) => b.total - a.total)

/** The player's empires that earn too little, whose plans are worth playing ahead. */
function needPlans(state: GameState, me: PlayerId): EmpireId[] {
  const ctx = readingContext(state)
  const standings = quietly(() => standingsOf(ctx, me, judge(contextFor(state, null), me)))
  return empiresOf(ctx, me).map((e) => e.id).filter((id) => !['good', 'young'].includes(standings.get(id)?.verdict ?? 'good'))
}

/** Its best ways to place its markers, each with other actions than the rest, the best first. `ahead`: the plans its empires have for the next turns, which then count too (WEIGHTS.plans). */
export function markerPlans(state: GameState, me: PlayerId, ahead?: ReadonlyMap<EmpireId, Outcome[]>): MarkerPlan[] {
  let found: MarkerPlan[] = []
  quietly(() => placeMarkers(state, me, judge(contextFor(state, null), me), null, (plans) => (found = plans), ahead))
  return found
}


/**
 * How to settle a Heresy: whoever loses levels votes with them, so its own empires take just over half, which
 * carries the vote whatever the others want, and a rival's the rest. Null with nothing better than the plain bot.
 */
function atonement(state: GameState, me: PlayerId, ev: Evaluator): GameAction | null {
  const ctx = contextFor(state, null)
  const { step, markers } = ctx.g
  if (step.kind !== 'heresyVote' || !step.pick) return null
  const empireId = markers.find((m) => m.id === step.marker)?.empireId
  if (!empireId) return null
  const faithful = heresyEmpires(ctx, empire(ctx, empireId))
  const mine = faithful.filter((e) => e.owner === me)
  const others = faithful.filter((e) => e.owner !== me)
  const most = Math.floor(step.pick / 2) + 1
  const ways: GameAction[] = [{ type: 'HERESY_PROPOSE', playerId: me, removeWithLeader: true }]
  for (const own of mine) {
    if (!others.length || most === step.pick) ways.push({ type: 'HERESY_PROPOSE', playerId: me, removeWithLeader: false, proposal: { [own.id]: step.pick } })
    else for (const rival of others) ways.push({ type: 'HERESY_PROPOSE', playerId: me, removeWithLeader: false, proposal: { [own.id]: most, [rival.id]: step.pick - most } })
  }
  let top: { way: GameAction; value: number } | null = null
  for (const way of ways) {
    let then = after(state, way)
    for (let i = 0; then && then.game.step.kind === 'heresyVote' && i < 8; i++) then = after(then, { type: 'HERESY_VOTE', playerId: pendingOf(then.game)[0], prompt: step.prompt, yes: true })
    if (!then) continue
    const value = ev.value(readingContext(then))
    if (!top || value > top.value) top = { way, value }
  }
  return top?.way ?? null
}

/** What a Destiny would bring: fuller hands, and with none in hand worth starting, the chance of drawing an empire. */
function destinyWorth(state: GameState, me: PlayerId, ev: Evaluator): number {
  const step = state.game.step
  if (step.kind !== 'destiny') return 0
  const ctx = readingContext(state)
  const { hand } = ctx.g.players[me]
  const drawn = Math.max(0, step.limit - hand.length) + step.extra
  const early = ev.early()
  const cards = WEIGHTS.card * early * drawn
  if (!searchesEmpire(state, me, ev)) return cards
  const found = (ev.found = 1 - (1 - startChance(state, me)) ** (drawn + unwanted(state, me, ev).length))
  return cards + WEIGHTS.newEmpire * early * found * (1 + ev.urgency)
}

/** The position once a Manoeuvre has also brought order where that pays, area by area. */
function inOrder(state: GameState, me: PlayerId, ev: Evaluator): GameState {
  const { step, areas } = state.game
  if (step.kind !== 'move') return state
  let done = state
  for (const area of landAreasOf(readingContext(state), step.empireId)) {
    if (!areas[area].disordered) continue
    const next = after(done, { type: 'REMOVE_DISORDER', playerId: me, area })
    if (next && ev.value(readingContext(next)) > ev.value(readingContext(done))) done = next
  }
  return done
}

/** What an action would bring, in glory: the position after it, played out as the player would, less the one now. */
function outlook(state: GameState, me: PlayerId, ev: Evaluator, empireId: EmpireId | null, action: ActionKind, seen: (then: Ctx, fresh: ReadonlySet<EmpireId>) => void = () => {}): number {
  const ctx = readingContext(state)
  const now = ev.value(ctx)
  const marker = (id: string, face: MarkerFace, on: EmpireId | null): ActionMarker => ({ id, owner: me, face, empireId: on, flipped: false, usedAs: null })
  if (action === 'discard') {
    if (!empireId) return 0
    const left = without(state, empireId)
    const { g } = left
    seen(left, new Set())
    const alone = ev.value(left)
    // One that is done for still brings a Destiny each turn, so it stays until there is a card to start another with, and a next turn to start it in.
    if (ev.doneFor(empireId) && (ev.turns <= 1 || empiresOf(ctx, me).length < maxEmpires(ctx) || !promising(state, me, ev).size)) return USELESS
    // An empire is only a means to glory: with no room for another, one that has had its day is worth giving
    // up for a better one next turn, though the start has to wait that long.
    if (empiresOf(ctx, me).length < maxEmpires(left)) return alone - now
    const next: GameState = { ...state, pendingPlayerIds: [me], game: { ...g, markers: [marker('ai-now', 'start', null)], step: { kind: 'startEmpire', marker: 'ai-now', player: me } } }
    const [heir] = rankStarts(next, me, ev, true)
    return alone - now + (heir ? 0.7 * Math.max(0, heir.value - alone) : 0)
  }
  // A Heresy costs only the first of its faithful to act this turn their action, whichever that is (02.013). Left
  // in, the look ahead would stop at the vote and find every action of all of them worth nothing.
  const empires = Object.fromEntries(Object.entries(ctx.g.empires).map(([id, e]) => [id, e.heresy ? { ...e, heresy: false } : e]))
  // Only this marker is on the table, and one for later that keeps the turn from ending.
  const trial: GameState = {
    ...state,
    pendingPlayerIds: [me],
    game: { ...ctx.g, empires, markers: [marker('ai-now', action, empireId), marker('ai-later', 'discard', null)], step: { kind: 'flip', action, player: me, passed: ctx.seats.filter((p) => p !== me) } },
  }
  let begun = pastWindows(after(trial, { type: 'FLIP', playerId: me, markerId: 'ai-now' }))
  // What its religion or an artefact lets it do first comes with every action, so it makes none better than another.
  if (begun?.game.step.kind === 'preAction') begun = pastWindows(after(begun, { type: 'PRE_ACTION', playerId: me, power: 'none' }))
  if (!begun || !pendingOf(begun.game).includes(me)) return 0
  const s = begun.game.step
  const gain = (next: GameState | null, only: EmpireId | null = null) => {
    if (!next) return 0
    const [then, fresh] = [readingContext(next), new Set(only ? [only] : [])]
    seen(then, fresh)
    return ev.value(then, fresh) - now
  }
  // The best card that needs this action counts towards it.
  const card = s.kind === 'startEmpire' || s.kind === 'tradePartner' ? 0 : (eventNow(begun, me, ev, true)?.gain ?? 0)
  switch (s.kind) {
    case 'startEmpire': {
      const [idea] = rankStarts(begun, me, ev, true)
      return idea ? Math.max(0, idea.value - now) * (1 + ev.urgency) : 0
    }
    case 'maintain':
    case 'build':
      return gain(planBuilds(begun, me, ev).state) + card
    case 'move':
      return (1 + WEIGHTS.bold) * gain(inOrder(planMoves(begun, me, ev, true).state, me, ev)) + card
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
