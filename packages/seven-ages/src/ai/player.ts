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

import { ARTEFACT_BY_ID } from '../data/artefacts.ts'
import { cardById } from '../data/cards/index.ts'
import { candidateMoves } from '../bots.ts'
import { HAND_LIMIT } from '../engine/destiny.ts'
import { leaderOutlook } from '../engine/civilise.ts'
import { plagueOptions } from '../engine/cardEventsMore.ts'
import { commitChoices, marchToll, pendingRedrawSide, pendingRetreatSide } from '../engine/conflict.ts'
import { APPEND_ONLY, sorted, type Ctx } from '../engine/context.ts'
import { gloryCategoriesOf } from '../engine/harvest.ts'
import { inRegion, isOcean } from '../engine/map.ts'
import { buildOptions } from '../view/buildOptions.ts'
import { movableUnits } from '../view/movePlanner.ts'
import { actionEffect, areasOf, empire, empiresOf, gameAge, governmentOf, inRangeOfEmpire, ix, landAreasOf, leadersOf, mostAdvancedLevel, religionsOf, unitsIn, unitsOf, unitType, statsOf } from '../engine/query.ts'
import { availablePreActions, christianityTargets, oracleTargets, type PrePower } from '../engine/powers.ts'
import { areaIncome, productionOutlook, unitCost } from '../engine/production.ts'
import { ageOf, firstLevelOf, LAST_LEVEL } from '../data/progress.ts'
import { rankedTradePartners, tradeValue } from '../engine/trade.ts'
import { gloryPrice, heresyEmpires, markerFaces, maxEmpires, nonEmpireAllowance } from '../engine/turn.ts'
import { contextFor, pendingOf, readingContext, type GameState } from '../rules.ts'
import { CIVILISE_PARTS, type ActionKind, type ActionMarker, type AreaId, type BuildPlanPart, type CivilisePart, type EmpireId, type GameAction, type GameData, type MarkerFace, type PlayerId, type Religion, type Step, type Unit, type UnitId } from '../types.ts'
import { matchingColour } from './colours.ts'
import { unitsToCalm } from '../engine/manoeuvre.ts'
import { FIRST, planAhead, type Outcome } from './ahead.ts'
import { onceFor } from './memo.ts'
import { type Part, soloMoves, soloPlans, soloTogether, type Table } from './solo.ts'
import { conquestPrice, governmentPays, MEASURED } from './analysis/governments.ts'
import { countsFor, FAR_OFF, type Aim, foothold, footing, forecast, goesByRecord, homeless, MODEL, type Potential, potentialOf, SETTLES, sharesOf } from './analysis/potential.ts'
import { firstMarch, type Host, hostsOf, setOut, strengthBy } from './analysis/campaign.ts'
import { type Mark, marksOf, prepared } from './analysis/prepare.ts'
import { type Attack, attackOn, dearTo, falls, oceanGoing, tooOpen, urgency, weakest } from './analysis/falls.ts'
import { leaves, sendIn, wantsAnother } from './combat/index.ts'
import { turnsLeft, winChance, winOdds, type Evaluator } from './evaluate.ts'
import { bound, wayIn } from './goals/strike.ts'
import { bestEvent, bestReaction } from './events.ts'
import { doneForText } from './goals/future.ts'
import { judge } from './goals/index.ts'
import { lasting, prospectsOf } from './goals/life.ts'
import { Trial } from './goals/prize.ts'
import { artefactsGlory, faithGlory, gloryNow, moneyGlory } from './goals/sources.ts'
import { standingsOf } from './goals/standing.ts'
import { alsoPlacing, armyInWait, contenders, guess, rehearsals, rehearse, type Guess, type MarkerPlan, type Rehearsal } from './rehearse.ts'
import { deckOdds, offers, progressAhead, tradeOdds, tradeOutlook, tradeUnderWay } from './trades.ts'
import { after, cardWithEvent, cardWorth, drawsFor, freePlaces, holds, marchText, pastWindows, planBuilds, planCivilise, planMoves, type PlanMove, promising, rankStarts, searchesEmpire, startable, startChance, unwanted, without } from './plans.ts'
import { changeOf, compared, listening, noted, options, overheard, quietly, said, tell, type Change, type Idea, type Thought } from './thoughts.ts'
import { tally } from './tally.ts'
import { tuned, WEIGHTS, type Weights } from './weights.ts'

export { tally } from './tally.ts'
export { type Change, type Choice, type Option, type Thought } from './thoughts.ts'
export { tuned, WEIGHT_INFO, WEIGHTS, type WeightId, type Weights } from './weights.ts'

/**
 * The next action for `playerId`, who must be one of `pendingPlayerIds`.
 * Throws only if nothing at all is accepted, which would be a bug.
 */
export function chooseMove(state: GameState, playerId: PlayerId, seed = 0): GameAction {
  return firstHeld(state, playerId, seed)
}

function firstHeld(state: GameState, playerId: PlayerId, seed: number, looks?: Looks): GameAction {
  for (const action of ideas(state, playerId, seed, null, looks)) if (action && holds(state, action)) return action
  throw new Error(`The computer player found no move at ${state.game.step.kind}.`)
}

/**
 * The same, and with WEIGHTS.rehearse or WEIGHTS.plans it plays the turn out for its best plans before placing its
 * markers: what the site plays with, its long thoughts spread over the cores (`thinking`). Everything else (its training, its tests, the turn it plays out) goes by `chooseMove`.
 */
export function chooseWithCare(state: GameState, playerId: PlayerId, seed = 0): GameAction {
  const thoughts = thinking(state, playerId, seed)
  let x = thoughts.next([])
  while (!x.done) x = thoughts.next(x.value.map((piece) => thinkPiece(state, playerId, piece, seed)))
  return x.value
}

/** Whether the game is sure to end with this turn (12.001). */
function lastTurn({ g, opts }: Ctx): boolean {
  const empires = Object.values(g.empires)
  return Boolean(g.ended) || (opts.endAfterTurn > 0 && g.turn >= opts.endAfterTurn) || (opts.endAtGlory > 0 && Object.values(g.players).some((p) => p.glory >= opts.endAtGlory))
    || empires.some((e) => (e.level > LAST_LEVEL && e.passed49At !== null) || (opts.endAtAge > 0 && ageOf(e.level) >= opts.endAtAge))
}

/** A part of its thinking that needs nothing of the other parts. `after`: the plan starts from where this action leads, such as with a leader or without. */
export type Piece = Rehearsal | Guess | Look | { kind: 'solo'; empireId: EmpireId; step: boolean } | { kind: 'together'; parts: Part[] } | { kind: 'plan'; empireId: EmpireId; first: ActionKind; after?: GameAction }

/** One action tried for one empire, or for a marker in front of the player, before the markers are shared out. */
interface Look { kind: 'look'; empireId: EmpireId | null; action: ActionKind }
/** What it is worth and the game it leads to, if any: without its map, and each log only from where the game asked about ends, as a long game's are large. */
interface Looked { worth: number; then: GameData | null }
type Looks = ReadonlyMap<string, Looked>
const lookKey = (empireId: EmpireId | null, action: ActionKind) => `${empireId} ${action}`

/** The actions that take long to try, the longest first so that no core is left with one at the end. The others take a few hundredths of a second. */
const LONG_LOOKS: ActionKind[] = ['manoeuvre', 'production', 'civilise', 'start', 'discard']

/** The looks its markers are chosen by, or none where it has something else to do first. */
function looksNeeded(state: GameState, me: PlayerId): Look[] {
  const g = state.game
  if (g.step.kind !== 'markers' || g.nineLives || g.choices?.length || g.plague || g.reaction || g.window) return []
  const event = quietly(() => playEvent(state, me, judge(contextFor(state, null), me)))
  if (event && holds(state, event)) return []
  const seats = markerSeats(readingContext(state), me)
  return LONG_LOOKS.flatMap((action) => seats.flatMap((empireId, i): Look[] => (kindsFor(seats, i).includes(action) ? [{ kind: 'look', empireId, action }] : [])))
}

/** The judge of the position whose looks are worked out, as each of them starts from what it found out for the others. */
let judging: { state: GameState; me: PlayerId; ev: Evaluator } | null = null

/** Null where it can't be thought about: the markers are then chosen as they are when the same happens there. */
function look(state: GameState, me: PlayerId, { empireId, action }: Look): Looked | null {
  try {
    if (judging?.state !== state || judging.me !== me) judging = { state, me, ev: judge(contextFor(state, null), me) }
    let then: GameData | null = null
    const worth = quietly(() => outlook(state, me, judging!.ev, empireId, action, ({ g }) => { then = packed(g, state.game) }))
    return { worth, then }
  } catch (error) {
    if (!(error instanceof Error)) throw error
    return null
  }
}

/** The game of a look to be sent, `from` being the one asked about: entries of the logs are only ever added. A log that doesn't begin like it goes whole. */
function packed(g: GameData, from: GameData): GameData {
  const out: Record<string, unknown> = { ...g, map: null }
  for (const k of APPEND_ONLY) {
    const [log, first] = [g[k] as unknown[] | undefined, from[k] as unknown[] | undefined]
    if (log && first) out[k] = first.every((x, i) => x === log[i]) ? { more: log.slice(first.length) } : log
  }
  return out as unknown as GameData
}

function unpacked(g: GameData, from: GameData): GameData {
  const out: Record<string, unknown> = { ...g, map: from.map }
  for (const k of APPEND_ONLY) {
    const log = out[k] as { more?: unknown[] } | undefined
    if (log?.more) out[k] = [...(from[k] as unknown[]), ...log.more]
  }
  return out as unknown as GameData
}

/**
 * How `chooseWithCare` thinks, a round of pieces at a time: whoever runs it works each piece out with `thinkPiece`, wherever and in whatever
 * order, and gives the results back in the order asked. So the site can spread them over the cores there are and always comes to the same move.
 */
export function* thinking(state: GameState, playerId: PlayerId, seed = 0): Generator<Piece[], GameAction, unknown[]> {
  const wanted = looksNeeded(state, playerId)
  const found = wanted.length ? ((yield wanted) as (Looked | null)[]) : []
  const looks = new Map(wanted.flatMap(({ empireId, action }, i) => (found[i] ? [[lookKey(empireId, action), found[i]] as const] : [])))
  const { step } = state.game
  if (WEIGHTS.marches && WEIGHTS.greedy && WEIGHTS.beside && step.kind === 'move' && step.empireId && armyInWait(state, playerId)) {
    // The march was chosen with who stays at home: no more go after it.
    if (step.moved?.length) {
      const next = firstHeld(state, playerId, seed, looks)
      return next.type === 'MOVES' || next.type === 'MOVE' ? { type: 'END_MOVEMENT', playerId } : next
    }
    const tried: Marched[] = []
    marched = tried
    let first: GameAction
    try {
      first = firstHeld(state, playerId, seed, looks)
    } finally {
      marched = null
    }
    const plans = marchPlans(state, playerId, step.empireId, tried)
    return plans.length < 2 ? first : yield* rehearsals(plans, [], WEIGHTS.marches, true)
  }
  if (WEIGHTS.solo && (step.kind === 'move' ? !step.moved?.length : step.kind === 'maintain' || step.kind === 'build') && 'empireId' in step && step.empireId) {
    const [ways] = (yield [{ kind: 'solo', empireId: step.empireId, step: true }]) as ReturnType<typeof soloMoves>[]
    const found = ways.find(({ move }) => holds(state, move))
    if (found) return found.move
  }
  const first = firstHeld(state, playerId, seed, looks)
  if (WEIGHTS.plans && state.game.step.kind === 'civilise') return yield* leaderByPlans(state, playerId, first)
  const playsOut = WEIGHTS.rehearse > 0 && state.game.turn <= WEIGHTS.until
  if (first.type !== 'PLACE_MARKERS' || (!playsOut && !WEIGHTS.plans && !WEIGHTS.solo)) return first
  const ahead = new Map<EmpireId, Outcome[]>()
  if (WEIGHTS.plans) {
    const instead = WEIGHTS.replace && couldReplace(state, playerId)
    const pieces = needPlans(state, playerId).flatMap((empireId) => [...FIRST, ...(instead ? (['discard'] as const) : [])].map((action) => ({ kind: 'plan' as const, empireId, first: action })))
    const outcomes = pieces.length ? ((yield pieces) as Outcome[]) : []
    pieces.forEach(({ empireId }, i) => ahead.set(empireId, [...(ahead.get(empireId) ?? []), outcomes[i]]))
  }
  if (WEIGHTS.solo) {
    const pieces = empiresOf(readingContext(state), playerId).map(({ id }) => ({ kind: 'solo' as const, empireId: id, step: false }))
    const outcomes = pieces.length ? ((yield pieces) as ReturnType<typeof soloPlans>[]) : []
    const beside = WEIGHTS.jointly && pieces.length > 1 ? yield* sideBySide(pieces.map(({ empireId }) => empireId), outcomes) : outcomes
    pieces.forEach(({ empireId }, i) => ahead.set(empireId, beside[i]))
  }
  const plans = markerPlans(state, playerId, ahead)
  if (playsOut) return plans.length < 2 ? first : yield* rehearsals(plans, alsoPlacing(state, playerId))
  return plans.find(({ action }) => holds(state, action))?.action ?? first
}

/** So many of an empire's first actions are tried beside the plans of the player's other empires. */
const BESIDE = 2

/**
 * The plans of all of a player's empires, each found as if the others stood still, judged beside each other (Lior, 2 Jan 2027: each owner plans all of
 * their own empires together). First the best set of them there are markers for, then each empire's next best plans in its place. What isn't tried
 * moves along with its empire's plan in that set.
 */
function* sideBySide(ids: EmpireId[], plans: ReturnType<typeof soloPlans>[]): Generator<Piece[], ReturnType<typeof soloPlans>[], unknown[]> {
  let best = { total: -Infinity, picks: [] as number[] }
  const deal = (i: number, picks: number[], faces: ActionKind[], wild: boolean, total: number): void => {
    if (i === ids.length) return void (total > best.total && (best = { total, picks }))
    plans[i].forEach((x, k) => {
      const twice = faces.includes(x.actions[0])
      if (!twice || wild) deal(i + 1, [...picks, k], [...faces, x.actions[0]], wild && !twice, total + x.total)
    })
  }
  deal(0, [], [], true, 0)
  if (!best.picks.length) return plans
  const parts = (picks: number[]): Part[] => picks.map((k, i) => ({ empireId: ids[i], steps: plans[i][k].steps }))
  const others = ids.flatMap((_, i) => plans[i].map((_, k) => ({ i, k })).filter(({ k }) => k !== best.picks[i]).slice(0, BESIDE - 1))
  const [all, ...found] = (yield [best.picks, ...others.map(({ i, k }) => best.picks.map((x, j) => (j === i ? k : x)))].map((picks) => ({ kind: 'together' as const, parts: parts(picks) }))) as number[]
  return plans.map((of, i) => of.map((x, k) => {
    const n = others.findIndex((o) => o.i === i && o.k === k)
    return n < 0 ? x : { ...x, total: of[best.picks[i]].total + found[n] - all }
  }).sort((a, b) => b.total - a.total))
}

/** The marches looked at for the one to be made, for `thinking` to play the turn out after some of them. */
interface Marched { moves: PlanMove[]; state: GameState; worth: number; made: boolean }
let marched: Marched[] | null = null
/**
 * The marches worth playing out: the best for each number of units that stay in the capital, or where most of the empire stands, and staying put. A few units
 * more or less elsewhere say little, but what stays there is what a rival looks at first. It used to leave one unit with the
 * capital to take four areas at once, as the danger was told by who stands next door.
 */
function marchPlans(state: GameState, me: PlayerId, id: EmpireId, tried: Marched[]): MarkerPlan[] {
  const { units, empires } = state.game
  const own = Object.values(units).filter((u) => u.empireId === id && u.area)
  const many = (a: AreaId) => own.filter((u) => u.area === a).length
  const home = empires[id].capital ?? [...new Set(own.map((u) => u.area))].sort((a, b) => many(b) - many(a))[0]
  if (!home) return []
  const stay = (x: Marched) => Object.values(x.state.game.units).filter((u) => u.empireId === id && u.area === home).length
  const best = new Map<number, Marched>()
  const inTurn = [...tried].sort((a, b) => Number(b.made) - Number(a.made) || b.worth - a.worth)
  for (const x of inTurn) if (x.worth > -Infinity && !best.has(stay(x))) best.set(stay(x), x)
  const some = [...best.values()].slice(0, MARCHES)
  const idle = inTurn.find((x) => !x.moves.length)
  if (idle && !some.includes(idle)) some.push(idle)
  return some.flatMap(({ moves, worth }) => {
    const action: GameAction = moves.length ? { type: 'MOVES', playerId: me, moves } : { type: 'END_MOVEMENT', playerId: me }
    return holds(state, action) ? [{ total: worth, action }] : []
  })
}
/** So many of them, and staying put. */
const MARCHES = 4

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
  if (piece.kind === 'look') return look(state, playerId, piece)
  if (piece.kind === 'solo') return quietly(() => (piece.step ? soloMoves : soloPlans)(state, playerId, piece.empireId, SOLO, seed))
  if (piece.kind === 'together') return quietly(() => soloTogether(state, playerId, piece.parts, SOLO, seed))
  if (piece.kind === 'guess') return guess(state, playerId, piece, chooseMove, seed)
  return piece.kind === 'plan' ? quietly(() => planAhead(piece.after ? (after(state, piece.after) ?? state) : state, playerId, piece.empireId, piece.first, { choose: chooseMove })) : rehearse(state, playerId, piece, chooseMove, outcome, seed)
}

/** Why it makes its move in this position, or, given one it `made`, why it made it (./thoughts.ts). */
export function explain(state: GameState, playerId: PlayerId, made: GameAction | null = null, seed = 0): Thought {
  return noted(() => {
    for (const action of ideas(state, playerId, seed, made)) if (action && after(state, action)) return { action }
    throw new Error(`The computer player found no move at ${state.game.step.kind}.`)
  }, made)
}

/** What it would like to do, best first; then anything the plain bot can think of (../bots.ts), so that it never gets stuck. */
function* ideas(state: GameState, me: PlayerId, seed: number, made: GameAction | null = null, looks?: Looks): Generator<GameAction | null> {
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
      else yield* wishes(state, me, seed, made, looks)
    } catch (error) {
      // A position it can't think about is still one it can move in.
      if (!(error instanceof Error)) throw error
    }
  }
  yield* candidateMoves(state, me, seed)
}

function* wishes(state: GameState, me: PlayerId, seed: number, made: GameAction | null, looks?: Looks): Generator<GameAction | null> {
  const ctx = contextFor(state, null)
  const g = ctx.g
  const s = g.step
  const hand = g.players[me].hand
  const ev = judge(ctx, me)
  const worst = () => [...hand].sort((a, b) => cardWithEvent(state, me, a) - cardWithEvent(state, me, b))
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
      yield placeMarkers(state, me, ev, made, undefined, undefined, looks)
      return
    case 'preAction':
      yield powerFirst(state, me, ev)
      return
    case 'heresyVote':
      if (!s.proposal) yield atonement(state, me, ev)
      return
    case 'flip': {
      for (const m of g.markers) if (m.owner === me && !m.flipped && (m.face === s.action || (m.face === 'wild' && m.plan === s.action)) && !(s.action === 'production' && wasted(state, me, ev, m))) yield { type: 'FLIP', playerId: me, markerId: m.id, ...(m.face === 'wild' ? { as: s.action } : {}) }
      if (g.markers.some((m) => m.owner === me && !m.flipped && m.face === s.action)) said(() => 'It leaves its marker face down: upkeep is only paid in a Production, and this one would cost units it could not replace.')
      yield { type: 'PASS_ACTION', playerId: me }
      return
    }
    case 'startEmpire': {
      if (WEIGHTS.greedy) {
        const first = bestStart(state, me, ev, ev.turns)
        if (first && !first.weak) yield first.action
        yield { type: 'END_ACTION', playerId: me }
        return
      }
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
      const { parts } = bestWay(ctx, me, ev, s.empireId, 'production', (by) => planBuilds(state, me, by), (x) => regeared(state, me, x))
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
        const keep = [...(s.trade.scientistDraw ?? [])].sort((a, b) => cardWithEvent(state, me, b) - cardWithEvent(state, me, a))[0]
        yield { type: 'TRADE_SETTLE', playerId: me, gift: 0, ...(keep !== undefined ? { keep } : {}) }
      }
      return
    case 'move': {
      const { moves } = bestWay(ctx, me, ev, s.empireId, 'manoeuvre', (by) => planMoves(state, me, by), (x) => regrouped(state, me, x), (x) => x.moves.map((y) => marchText(state, y)).join('; ') || 'Stay put')
      if (moves.length) yield { type: 'MOVES', playerId: me, moves }
      if (moves.length) yield { type: 'MOVE', playerId: me, ...moves[0] }
      // Bringing order costs units and ends the movement: only where it pays.
      if (WEIGHTS.policing && WEIGHTS.greedy && !moves.length) {
        const [area] = calmed(state, me, ev, s.empireId)
        yield area ? { type: 'REMOVE_DISORDER', playerId: me, area } : { type: 'END_MOVEMENT', playerId: me }
      }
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
      const { parts, draw } = bestWay(ctx, me, ev, s.empireId, 'civilise', (by) => faithful(state, me, s.empireId, planCivilise(state, me, by)), (x) => [...secular(state, me, s.empireId, x), ...ruled(state, me, s.empireId, x)])
      if (parts.length) yield { type: 'CIVILISE', playerId: me, parts, end: !draw }
      yield { type: 'END_ACTION', playerId: me }
      return
    }
    case 'buyGlory': {
      const purchases: Record<EmpireId, number> = {}
      for (const e of empiresOf(ctx, me)) {
        const price = gloryPrice(ctx, e)
        const most = Math.floor(e.money / price)
        // Money is worth nothing after the last Harvest.
        if (most && WEIGHTS.sense && lastTurn(ctx)) {
          purchases[e.id] = most
          continue
        }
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
    waiting: (s, cardId) => waiting(s, me, ev, cardId),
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
  if (WEIGHTS.handed && other !== 'deck' && state.game.step.kind === 'trade') return offers(ctx, turnsLeft(ctx), state.game.step.trade, mine, hand, (player, c) => cardWithEvent(state, player, c))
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

/** Where its markers go: on each empire, and in front of the player for each more it may start. */
const markerSeats = (ctx: Ctx, me: PlayerId): (EmpireId | null)[] => [...empiresOf(ctx, me).map((e) => e.id), ...Array<null>(nonEmpireAllowance(ctx, me)).fill(null)]
/** The actions tried for a marker. Two loose ones would be judged alike. */
const kindsFor = (seats: (EmpireId | null)[], i: number): ActionKind[] => (seats[i] ? CHOICES : seats.indexOf(null) === i ? ['start', 'destiny'] : ['destiny'])

/** What each action of an empire costs it, as far as its plan is behind the best one; and what giving it up for another is worth, where a plan tells. */
export function chargedBy(worth: ReadonlyMap<ActionKind, number>, plans: Outcome[]): { cost: Map<ActionKind, number>; discard: number | null } {
  const cost = new Map<ActionKind, number>()
  if (!plans.length) return { cost, discard: null }
  const most = Math.max(...plans.map((x) => x.total))
  for (const { actions, total } of plans) if (actions[0] !== 'discard') cost.set(actions[0], WEIGHTS.planned * (most - total))
  const going = [...worth].filter(([x]) => x !== 'discard' && x !== 'start')
  const best = Math.max(...going.map(([x, n]) => n - (cost.get(x) ?? 0)))
  // Giving the empire up, and a marker that can do nothing there, have no plan: they stay as far behind the best way to go on as they were. At the cost of a
  // Destiny, giving up won wherever the plans and the first judgement disagreed, and empires of 8 to 14 areas went (2 Jan 2027, 2.2 a game late in it against 0.2).
  // Nor do they pass any action that beat them: where another empire takes the best marker, the next ones pay all they are behind (13 wasted turns in two games).
  const lost = Math.max(...going.map(([, n]) => n)) - best
  const kept = (own: number) => Math.max(lost, ...going.filter(([, n]) => n >= own).map(([x, n]) => own - n + (cost.get(x) ?? 0)))
  const [useless, given] = [kept(worth.get('start') ?? USELESS), kept(worth.get('discard') ?? USELESS)]
  cost.set('start', useless)
  const instead = plans.find((x) => x.actions[0] === 'discard')
  if (!instead) return { cost: cost.set('discard', given), discard: null }
  // Another empire in its place has nothing on the map yet to be judged by, so it goes by the glory alone: as much better or worse than the best way to go on.
  return { cost, discard: best + instead.total - Math.max(...plans.filter((x) => x !== instead).map((x) => x.total)) }
}

/**
 * One marker for each empire and one in front of the player if there is room
 * for another empire: every action is tried for every empire, and the markers
 * are shared out for the most glory in all, as there is only one of each
 * (01.003) and a Wild card.
 */
function placeMarkers(state: GameState, me: PlayerId, ev: Evaluator, made: GameAction | null = null, tell?: (plans: MarkerPlan[]) => void, ahead?: ReadonlyMap<EmpireId, Outcome[]>, looks?: Looks): GameAction | null {
  const step = state.game.step
  if (step.kind !== 'markers') return null
  const ctx = readingContext(state)
  const faces = markerFaces(ctx, me)
  const seats = markerSeats(ctx, me)
  /** What each action would change, noted only when somebody asks why. */
  const changes = seats.map(() => new Map<ActionKind, Change[]>())
  const asked = listening()
  /** Where each action would lead. */
  const thens = seats.map(() => new Map<ActionKind, Ctx>())
  const worth = seats.map((empireId, i) => {
    // One that is done for only gets what no other empire has a use for: "not worth wasting any action on them in this state except of destiny" (Lior, 28 Dec 2026).
    const share = (action: ActionKind) => (empireId && action !== 'destiny' && action !== 'discard' && ev.doneFor(empireId) ? LEFTOVER : 1)
    const tried = (action: ActionKind) => {
      const known = asked ? undefined : looks?.get(lookKey(empireId, action))
      if (known?.then) thens[i].set(action, readingContext({ ...state, game: unpacked(known.then, state.game) }))
      return known ? known.worth : quietly(() => outlook(state, me, ev, empireId, action, (then, fresh) => {
        thens[i].set(action, then)
        if (asked) changes[i].set(action, changeOf(ev, ctx, then, fresh))
      }))
    }
    return new Map(kindsFor(seats, i).map((action) => [action, share(action) * tried(action)]))
  })
  if (WEIGHTS.foresee || WEIGHTS.greedy) {
    // The poorest first: who could follow it tells enough of who could follow the others.
    const own = seats.flatMap((empireId, i) => (empireId ? [{ empireId, i, value: ev.potentialOf(empireId).value }] : [])).sort((a, b) => a.value - b.value)
    let heir: number | null = null
    for (const { empireId, i } of own) heir = byPotential(state, me, ev, empireId, worth[i], thens[i], heir) ?? heir
  }
  // One card can only take one place: of several empires worth giving up for it, the one that gains most.
  if (WEIGHTS.greedy) {
    const gain = worth.map((of, i) => (seats[i] ? (of.get('discard') ?? 0) - Math.max(...[...of].filter(([act]) => act !== 'discard').map(([, n]) => n)) : -Infinity))
    const first = gain.indexOf(Math.max(...gain))
    worth.forEach((of, i) => { if (seats[i] && i !== first && gain[i] > 0) of.set('discard', losing(ctx, ev, seats[i]) || USELESS) })
  }
  // An empire goes by what its plans would bring in the turns to come (./solo.ts, ./ahead.ts). Counted apart: what comes before only lets part of an action's worth
  // count, and next to nothing of a Destiny's, so that a march worth 100 glory in three turns lost to waiting (2 Jan 2027).
  const behind = seats.map((empireId, i) => {
    const { cost, discard } = chargedBy(worth[i], (empireId && ahead?.get(empireId)) || [])
    if (discard !== null) worth[i].set('discard', discard)
    return cost
  })
  /** What is left of an action's worth after those before it: a second Destiny looks for an empire only if the first finds none, and with `draws` is worth nothing, as the first has filled the hand. */
  const again = (picks: Picks, action: ActionKind) => (WEIGHTS.doneFor && action === 'destiny' && picks.some((x) => (x.plan ?? x.face) === 'destiny') ? (WEIGHTS.draws ? 0 : 1 - ev.found) : 1)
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
        for (const [plan, n] of worth[i]) if (plan !== 'start' || !seats[i]) deal(i + 1, rest, [...picks, { face, plan }], total + again(picks, plan) * n - (behind[i].get(plan) ?? 0) - WEIGHTS.wild)
        // A marker that does nothing costs nothing either.
      } else deal(i + 1, rest, [...picks, { face }], total + again(picks, face as ActionKind) * (worth[i].get(face as ActionKind) ?? USELESS) - (behind[i].get(face as ActionKind) ?? 0))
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
      const ideas = [...worth[i]].map(([kind, n]): Idea => ({ text: ACTION_NAMES[kind], worth: n - (behind[i].get(kind) ?? 0), because: changes[i].get(kind) }))
      const mine: Idea = { text: ACTION_NAMES[action] ?? face, worth: (worth[i].get(action) ?? 0) - (behind[i].get(action) ?? 0) }
      const because = (mine.worth > 0 && changes[i].get(action)) || []
      compared(() => ({ about: 'Its action this turn', ...(empireId ? { empireId } : {}), options: options([face === 'wild' ? { ...mine, text: `${mine.text}, with its Wild marker`, key: mine.text } : mine], ideas, 6), because, action, secret: true }))
    })
    if (WEIGHTS.greedy) said(() => raceText(ctx, me, ev))
    if (WEIGHTS.greedy) for (const id of seats) if (id) said(() => aimsText(empire(ctx, id).name, ev.potentialOf(id)))
    for (const id of seats) if (id && ev.doneFor(id)) said(() => doneForText(empire(ctx, id)))
    if (seats.length > 1) said(() => 'There is one marker of each action and a Wild one, so it shares them out for the most glory in all, not the best for each empire.')
  }
  return placing(best.picks)
}

/** What a player would do there. The same start is tried with several seeds, and until its first battle nothing in it is up to chance. */
const chosen = (s: GameState, who: PlayerId): GameAction => onceFor(readingContext(s), ['chosen', who, s.pendingPlayerIds, s.actionHistory.length], () => chooseMove(s, who))

/** An empire started, with its units on the map, its capital chosen and the battles for its land fought, everybody choosing as at the table. */
export function setUp(starting: GameState, start: GameAction, seed = 1): GameState | null {
  let s = after(starting, start, seed)
  for (let i = 0; s && i < 40; i++) {
    const g: GameState['game'] = s.game
    const who = pendingOf(g)[0]
    if (!who || (!g.window && !g.reaction && !g.choices?.length && !['startEmpire', 'setup', 'conflicts'].includes(g.step.kind)) || (g.step.kind === 'startEmpire' && !g.window && i > 0)) break
    const idle: GameAction = g.reaction ? { type: 'REACT', playerId: who } : g.window ? { type: 'PASS_WINDOW', playerId: who } : chosen(s, who)
    s = after(s, idle, seed)
  }
  return s
}

/** A position with the battles of a march fought: won or lost all together, by their odds, since each more would double the positions to look at; with WEIGHTS.sense all but the least certain. */
function fought(then: Ctx, me: PlayerId, id: EmpireId): { ctx: Ctx; chance: number; price: number }[] {
  const at = sorted(then)
  const mine = [...at.unitsByArea!].filter(([, here]) => here.some((u) => u.empireId === id))
  const battles = mine.flatMap(([area, here]) => {
    const foe = here.find((u) => u.empireId !== id && ctxOwner(at, u.empireId) !== me)?.empireId
    return foe ? [{ area, win: winChance(at, area, id, foe, me), price: WEIGHTS.govern && ix(at).area.get(area)!.kind === 'land' ? conquestPrice(at, at.g.empires[id], foe) : 0 }] : []
  })
  // An event in play takes its units whether it won them their area or not.
  const toll = at.g.empires[id] ? marchToll(at, at.g.empires[id]) : []
  const world = (won: (area: AreaId) => boolean): Ctx => {
    const { ctx } = new Trial(at)
    const { units, areas } = ctx.g
    for (const [a] of mine) {
      const battle = battles.find((x) => x.area === a)
      if (battle) for (const u of at.unitsByArea!.get(a)!) if ((u.empireId === id) !== won(a)) delete units[u.id]
      if (areas[a] && (!battle || won(a))) areas[a].heldBy = id
    }
    for (const u of toll) delete units[u.id]
    // Where nobody of the empire's is left, it holds nothing.
    for (const a of Object.keys(areas)) if (areas[a].heldBy === id && !Object.values(units).some((u) => u.area === a && u.empireId === id)) areas[a].heldBy = null
    return ctx
  }
  /** What a Democracy pays in glory for the areas won. */
  const price = (won: (area: AreaId) => boolean) => battles.reduce((n, x) => n + (won(x.area) ? x.price : 0), 0)
  if (!battles.length) return [{ ctx: world(() => true), chance: 1, price: 0 }]
  const mean = (list: typeof battles) => list.reduce((n, x) => n + x.win, 0) / list.length
  if (WEIGHTS.sense && battles.length > 1) {
    // The least certain by itself: taken together, a stack split over two battles looked as good as one that wins the first for sure.
    const [first, ...rest] = [...battles].sort((a, b) => Math.abs(a.win - 0.5) - Math.abs(b.win - 0.5))
    return [true, false].flatMap((one) => [true, false].map((others) => {
      const won = (a: AreaId) => (a === first.area ? one : others)
      return { ctx: world(won), chance: (one ? first.win : 1 - first.win) * (others ? mean(rest) : 1 - mean(rest)), price: price(won) }
    }))
  }
  const chance = mean(battles)
  return [{ ctx: world(() => true), chance, price: price(() => true) }, { ctx: world(() => false), chance: 1 - chance, price: 0 }]
}
const ctxOwner = (ctx: Ctx, id: EmpireId | 'kingdom'): PlayerId | null => (id === 'kingdom' ? null : (ctx.g.empires[id]?.owner ?? null))

/**
 * What an empire loses in artefacts at one Harvest it has mostly back a few later: against those that kept their place, of one glory 0.64 was still gone at the
 * next, 0.31 and 0.11 after that, 2.8 in all over 14 Harvests and 4.3 for one gained (93 cases in 18 games of the computer player with itself, 31 Dec 2026).
 * Land taken lasts 5 to 8, about what `lasting` says.
 */
const ARTEFACTS_FADE = 0.7
const fading = (n: number, by: number) => (1 - by ** n) / (1 - by)
/**
 * Glory at a Harvest that rivals lose from one position to another, each player's by what it counts for (./analysis/potential.ts `sharesOf`). It is counted
 * over the `turns` left, but a place in Money taken from them lasts one Harvest: an empire that saves to hold it builds nothing (the Celts of the review).
 */
function weapon(ctx: Ctx, me: PlayerId, turns: number): (then: Ctx) => number {
  const shares = sharesOf(ctx, me)
  const brief = WEIGHTS.sense * (1 - 1 / Math.max(1, lasting(turns)))
  // What a religion hands them lasts, as the forecast has it for the empire's own part: counted for less here, an adoption that feeds the leader more than itself passed.
  const lasts = WEIGHTS.sense * Math.max(0, (SETTLES * turns) / Math.max(1, lasting(turns)) - 1)
  // A place in artefacts is soon won back by the next one: a government taken up for that alone cost its own empire far more.
  const passing = WEIGHTS.govern ? 1 - fading(turns, ARTEFACTS_FADE) / Math.max(1, lasting(turns)) : 0
  const paid = (at: Ctx) => {
    const by = new Map<PlayerId, number>()
    for (const e of Object.values(at.g.empires)) if (shares.has(e.owner)) by.set(e.owner, (by.get(e.owner) ?? 0) + gloryNow(at, e) - brief * moneyGlory(at, e) - (passing ? passing * artefactsGlory(at, e) : 0) + (lasts ? lasts * faithGlory(at, e) : 0))
    return by
  }
  const now = paid(sorted(ctx))
  return (then) => {
    const at = sorted(then)
    const by = paid(at)
    // By who is ahead then as well: what lifts a rival to the top counts as given to the first.
    const later = WEIGHTS.sense ? sharesOf(at, me) : shares
    return [...shares].reduce((n, [p, share]) => n + Math.max(share, later.get(p) ?? 0) * ((now.get(p) ?? 0) - (by.get(p) ?? 0)), 0)
  }
}

/**
 * What the player's other empires stand to lose where one of its own settles in their homeland: it doesn't attack its own, so they can't have it back.
 * They'd often have lost it for good anyway, so half of it counts. With WEIGHTS.sense also what they earn less from now on.
 */
function kin(ctx: Ctx, me: PlayerId, id: EmpireId, turns: number): (then: Ctx) => number {
  // What its own action takes from them, like the most areas somewhere, or a place in a religion, which lasts: the forecast of the empire that acts doesn't see
  // it any more once it is done.
  const [brief, long] = [lasting(turns), Math.max(lasting(turns), SETTLES * turns)]
  const rate = (at: Ctx) => empiresOf(at, me).reduce((n, e) => {
    if (e.id === id) return n
    const faith = faithGlory(at, e)
    return n + long * faith + brief * (gloryNow(at, e) - moneyGlory(at, e) - faith)
  }, 0)
  const counted = WEIGHTS.sense * WEIGHTS.kinship
  const had = counted ? rate(sorted(ctx)) : 0
  const homes = !WEIGHTS.apart ? [] : empiresOf(ctx, me).flatMap((e) => (e.id !== id && e.homeland ? [e.homeland] : []))
  const ours = (at: Ctx) => homes.filter((a) => at.g.areas[a]?.heldBy === id).length
  const now = ours(ctx)
  return (then) => (homes.length ? -turns * (ours(then) - now) : 0) + (counted ? counted * (rate(sorted(then)) - had) : 0)
}

/**
 * What a position at the start of a turn is worth to a player, for turns played out in its head (./rehearse.ts): the glory it has and what its empires could earn
 * from there, less what the rivals have and earn, each by how much it counts (./analysis/potential.ts `sharesOf`).
 */
function outcome(ctx: Ctx, me: PlayerId, from: Ctx): number {
  const at = sorted(ctx)
  const turns = turnsLeft(at)
  const own = at.g.players[me].glory + empiresOf(at, me).reduce((n, e) => n + left(at, e.id, turns), 0)
  return [...sharesOf(from, me)].reduce((n, [p, share]) => n - share * (at.g.players[p].glory + lasting(turns) * empiresOf(at, p).reduce((m, e) => m + gloryNow(at, e), 0)), own)
}

/** The goal an empire goes for, and the next best, in a sentence. */
export function aimsText(name: string, { aims: [first, next], now }: Potential): string {
  const tenth = (x: number) => String(Math.round(10 * x) / 10 || 0)
  const told = (x: Aim) => `${x.label} (+${tenth(x.gain)} glory at a Harvest within ${x.by === 1 ? 'a turn' : `${x.by} turns`})`
  if (!first) return `${name}: nothing in sight would raise the ${tenth(now)} glory it earns at a Harvest.`
  return `${name}: it goes for ${told(first)}${next ? `; next best ${told(next)}` : ''}.`
}

/** Where the player and the one in front are heading: a rate of 4 is poor beside a leader's 8 (Lior, 28 Dec 2026). */
function raceText(ctx: Ctx, me: PlayerId, ev: Evaluator): string {
  const ends = ctx.seats.map((p) => [p, ctx.g.players[p].glory + empiresOf(ctx, p).reduce((n, e) => n + forecast(ctx, e.id, (p === me ? ev.potentialOf(e.id) : potentialOf(ctx, e.id, ev.turns, false)).value, ev.turns, ctx.g.turn - e.startedTurn < 3), 0)] as const)
  const mine = Math.round(ends.find(([p]) => p === me)![1])
  const [, most] = ends.filter(([p]) => p !== me).sort((a, b) => b[1] - a[1])[0]
  return `With the empires on the map it is heading for about ${mine} glory at the end, the best of its rivals for about ${Math.round(most)}.`
}

/** The land of rivals an empire's army is judged by (./analysis/prepare.ts). */
const marksFor = (ctx: Ctx, me: PlayerId, id: EmpireId, turns: number): Mark[] => onceFor(sorted(ctx), ['marks', me, id, turns], () => marksOf(sorted(ctx), me, id, weapon(ctx, me, turns)))

/** What a position is worth to one of the player's empires, by the glory alone: see `gloryAhead`. */
/** With `looked` only about the most it can be, with so many of the areas in danger looked at (`leftBeside`). */
type Judged = (then: Ctx, act: ActionKind, looked?: number) => number

/**
 * The glory a position leads to (Lior, 28 Dec 2026, on the basic goal: "greedily increase glory", and "Maybe the greed should choose a goal"): what the
 * empire could earn over all the turns left if it went for its best goal from there (./analysis/potential.ts), with the glory just won, what rivals lose
 * against the position the decision starts from, and what is left open to them (./goals/security.ts).
 */
function gloryAhead(ctx: Ctx, me: PlayerId, ev: Evaluator, id: EmpireId): Judged {
  const known = JUDGED.get(ev) ?? new Map<EmpireId, Judged>()
  JUDGED.set(ev, known)
  let judged = known.get(id)
  if (!judged) {
    const hurt = weapon(ctx, me, ev.turns)
    const family = kin(ctx, me, id, ev.turns)
    const security = ev.goals.find((x) => x.id === 'security')
    const losses = noLosses()
    const marks = WEIGHTS.prepare ? marksFor(ctx, me, id, ev.turns) : []
    /** What there is to a position beside `left`, which is asked for again and again. */
    const told = new Map<ActionKind, WeakMap<Ctx, { safe: number; ends: { ctx: Ctx; chance: number; held: number; family: number }[] }>>()
    const tell = (then: Ctx, act: ActionKind) => {
      const safe = (then.g.players[me]?.glory ?? 0) - (ctx.g.players[me]?.glory ?? 0) + (WEIGHTS.beside ? 0 : (security?.worth(then, ev.harvest(then)) ?? 0))
      const ends = act === 'manoeuvre' ? fought(then, me, id) : [{ ctx: then, chance: 1, price: 0 }]
      return { safe, ends: ends.map((x) => ({ ...x, held: -x.price + lasting(ev.turns) * hurt(x.ctx) * keeps(ctx, x.ctx, id, ev.turns) - (act === 'manoeuvre' ? givenUp(ctx, x.ctx, id, ev.turns, hurt) : 0) + (marks.length ? WEIGHTS.prepare * prepared(x.ctx, id, marks, ev.turns) : 0), family: family(x.ctx) })) }
    }
    judged = (then, act, looked) => {
      const of = told.get(act) ?? new WeakMap()
      told.set(act, of)
      let known = of.get(then)
      if (!known) {
        tally.positions++
        of.set(then, (known = tell(then, act)))
      }
      return known.safe + known.ends.reduce((n, x) => n + x.chance * (left(x.ctx, id, ev.turns, losses, looked, WEIGHTS.takers ? (at) => WEIGHTS.takers * lasting(ev.turns) * hurt(at) : undefined) + x.held + x.family), 0)
    }
    known.set(id, judged)
  }
  return judged
}
/**
 * What it costs that an empire marches out of areas altogether: free land with its city and temple, and somebody next door to walk in. An area that is left
 * can't fall any more, so without this leaving a rich one looked safer than holding it with one unit. It is taken at least as often as with one of those who
 * left still there, and then rivals earn by it, and it isn't free land to come back to.
 */
function givenUp(before: Ctx, then: Ctx, id: EmpireId, turns: number, hurt: (at: Ctx) => number): number {
  if (!WEIGHTS.takers || !WEIGHTS.beside) return 0
  const at = sorted(then)
  const left = areasOf(before, id).filter((a) => ix(before).area.get(a)!.kind === 'land' && !at.unitsByArea!.get(a)?.length)
  if (!left.length) return 0
  return left.reduce((n, area) => {
    const by = attackOn(at, area, id)
    if (!by.rival) return n
    const stayed = Object.values(before.g.units).find((u) => u.empireId === id && u.area === area && at.g.units[u.id])
    const { ctx: held } = new Trial(at)
    if (stayed) held.g.units[stayed.id] = stayed
    held.g.areas[area].heldBy = id
    const guarded = stayed ? (weakest(sorted(held), id, turns, Infinity).find((x) => x.area === area)?.chance ?? 0) : 0
    const { ctx: trial } = new Trial(at)
    for (const u of by.units) trial.g.units[u.id] = u
    trial.g.areas[area].heldBy = by.rival
    const lost = Math.max(0, future(at, id, turns) - future(sorted(trial), id, turns)) + lasting(turns) * Math.max(0, hurt(at) - hurt(trial))
    // Only units next door were counted: whoever has to come from further off is as slow as against a guard.
    const beside = by.units.some((u) => ix(at).neighbours.get(area)?.includes(at.g.units[u.id]?.area))
    const { city, temple } = before.g.areas[area]
    const walkedInto = beside ? VACANT[city || temple || at.g.empires[by.rival].homeland === area ? 'prize' : 'plain'] * Math.min(1, turns / 3) : falls(by.odds, areasOf(at, id).length, turns)
    return n + WEIGHTS.takers * Math.max(guarded, Math.min(0.95, urgency(at, id, by.rival) * walkedInto)) * lost
  }, 0)
}
/**
 * How often somebody has walked into empty land within three turns with a unit to spare next door: 8,425 cases in 70 games of the computer player with itself
 * (30 Dec 2026), and 59 with a city, a temple or the homeland of one of those neighbours, two thirds of which went the very next turn. With nobody beside it 7 of 100 were taken.
 */
const VACANT = { plain: 0.53, prize: 0.83 }
const JUDGED = new WeakMap<Evaluator, Map<EmpireId, Judged>>()
/** The chance that the land an empire has won stays won: rivals who take it back lose nothing by it for long. */
function keeps(before: Ctx, then: Ctx, id: EmpireId, turns: number): number {
  if (!WEIGHTS.beside) return 1
  const won = new Set(areasOf(then, id).filter((a) => before.g.areas[a]?.heldBy !== id && before.g.areas[a]?.heldBy))
  if (!won.size) return 1
  return 1 - WEIGHTS.beside * Math.max(0, ...dangers(sorted(then), id, turns).filter((x) => won.has(x.area)).map((x) => x.chance))
}
/** What the positions of a decision looked at so far have told of an empire: the least that each area would cost it if it fell, and what was found for each position. */
interface Losses {
  least: Map<AreaId, number>
  /** A position is asked about up to four times, and to tell that it is the same one by its content takes about as long as a small forecast. */
  known: WeakMap<Ctx, { ctx: Ctx; own: Unit[]; all: number; governed: number; danger: ReturnType<typeof weakest>; lost: number[] }>
}
const noLosses = (): Losses => ({ least: new Map(), known: new WeakMap() })
/** What an empire could earn from a position it can't act in any more this turn. */
const left = (ctx: Ctx, id: EmpireId, turns: number, losses: Losses = noLosses(), looked = inDanger(), hurt?: (at: Ctx) => number): number => (WEIGHTS.beside ? leftBeside(ctx, id, turns, losses, looked, hurt) : leftAlone(ctx, id, turns))
const leftAlone = (ctx: Ctx, id: EmpireId, turns: number): number =>
  Object.values(ctx.g.units).some((u) => u.empireId === id) ? foothold(ctx, id, turns) * SETTLES * potentialOf(ctx, id, turns, true, 'wait').value - (WEIGHTS.guarded ? WEIGHTS.guarded * homeless(ctx, id, turns) : 0) + (ctx.g.turn - empire(ctx, id).startedTurn < YOUNG ? 1 : WEIGHTS.army) * footing(ctx, id, turns) : 0
/**
 * The areas most in danger are looked at one by one: what the empire could earn without each, by the chance that it falls (./analysis/falls.ts).
 *
 * That takes a whole forecast each, half the time of a late turn (29 Dec 2026). With `looked` only so many are looked at, and what comes out is about the
 * most the position can be worth, for a plan to be passed over that is worth less than the best even so: what an area costs hardly differs between the plans
 * of a decision, so for the others it goes by the least it was so far (`losses`). One not looked at yet may even be a burden, as when it upsets the empire's religion.
 */
function leftBeside(position: Ctx, id: EmpireId, turns: number, losses: Losses, looked: number, hurt?: (at: Ctx) => number): number {
  let known = losses.known.get(position)
  if (!known) {
    const ctx = sorted(position)
    const own = Object.values(ctx.g.units).filter((u) => u.empireId === id)
    // As the empire stands, whatever falls: a halved income costs less with every area gone, and with four in danger, each looked at by itself, that made the most of
    // Autocracy's price disappear for the Shang, who earned 60 (30 Dec 2026).
    const governed = WEIGHTS.govern && own.length ? governmentPays(ctx, id, turns, Math.min(FAR_OFF, turns)) : 0
    known = { ctx, own, all: own.length ? future(ctx, id, turns) : 0, governed, danger: own.length ? dangers(ctx, id, turns) : [], lost: [] }
    losses.known.set(position, known)
  }
  const { ctx, own, all, governed, danger, lost } = known
  if (!own.length) return 0
  /** The area taken, with those who took it standing there: it isn't free land to walk back into. */
  const taken = (area: AreaId, by: Attack): number => {
    if (!own.some((u) => u.area !== area)) return 0
    const { ctx: trial } = new Trial(ctx)
    for (const u of own) if (u.area === area) delete trial.g.units[u.id]
    for (const u of by.units) trial.g.units[u.id] = u
    trial.g.areas[area].heldBy = by.rival ?? null
    // With the capital goes the treasury. In 124 games (29 Dec 2026) an empire that lost its capital fell from 2.5 glory a Harvest to 0.4 at once and had 1.1
    // over the three turns after, against 2.9 where it stood.
    if (WEIGHTS.capitals && trial.g.empires[id].capital === area) Object.assign(trial.g.empires[id], { capital: null, money: 0 })
    // What is left of an empire that would only cost glory is given up. Who takes the area earns by it from then on: without this
    // an empire that earned as much without a rich area saw no loss in leaving it to the rival next door.
    const gift = hurt ? Math.max(0, hurt(position) - hurt(trial)) : 0
    return Math.max(Math.min(0, all), future(sorted(trial), id, turns)) - gift
  }
  return all + governed - WEIGHTS.beside * danger.reduce((n, { area, chance, by }, i) => {
    // With what a taker gains counted an area can cost 32 in one plan and nothing in the next: by the least so far the plan that kept Mesopotamia was passed over
    // for one worth 2 less (30 Dec 2026). No loss is below nothing there, so that is what one not looked at yet counts for.
    if (i >= looked) return WEIGHTS.takers ? n : n + chance * ((losses.least.get(area) ?? 0) - SLACK)
    // Nobody is better off for losing one: where the forecast says so, by an area in disorder that keeps a religion away, order can be brought as well.
    const loss = (lost[i] ??= WEIGHTS.takers ? Math.max(0, all - taken(area, by)) : all - taken(area, by))
    losses.least.set(area, Math.min(loss, losses.least.get(area) ?? Infinity))
    return n + chance * loss
  }, 0)
}
/** By how much less an area may cost in one plan than in all looked at before: in two late turns this changed no move, only what was told of one it didn't make. */
const SLACK = 1
/**
 * The chance that an empire with a single area lives through the next turns. One battle ends it, so it is what stands next door that counts, not what befell
 * such empires on average (`foothold`): the Crusaders came to Palestine beside eight Assyrian units, 96% against them, the turn after the Phoenicians had
 * died in Syria, and were gone the same turn.
 */
function survives(ctx: Ctx, id: EmpireId, turns: number): number {
  if (!WEIGHTS.beside || areasOf(ctx, id).length > 1) return 1
  return 1 - WEIGHTS.beside * Math.max(0, weakest(sorted(ctx), id, turns, 1)[0]?.chance ?? 0)
}
/** The areas most in danger, for `keeps` and `left` alike. */
const dangers = (ctx: Ctx, id: EmpireId, turns: number) => onceFor(ctx, ['danger', id, turns], () => weakest(ctx, id, turns, inDanger()))
/** How many areas in danger are looked at. With three a march to a fourth area pushed the capital off the list, and looked safer than it was. */
const inDanger = () => (WEIGHTS.takers ? 4 : 3)
/** What an empire could earn if nothing of it falls, beside what its government brings (`leftBeside`). */
const future = (ctx: Ctx, id: EmpireId, turns: number): number => onceFor(ctx, ['future', id, turns], () =>
  SETTLES * potentialOf(ctx, id, turns, true, 'wait').value + (ctx.g.turn - empire(ctx, id).startedTurn < YOUNG ? 1 : WEIGHTS.army) * footing(ctx, id, turns))
/**
 * Turns in which an empire's units and income count for all they usually lead to, beyond the goals in sight: its first units decide how far it can spread.
 * The same empire in the same deal earned 4 glory more where its second action was a Production, and 6 less without one in its first five (150 games of the
 * computer player with itself, 29 Dec 2026). Later on, counting them so only made armies with nothing to win.
 */
const YOUNG = 4

/** A Civilise planned for the temples of the religion it goes for. */
const DEVOUT: Partial<Weights> = { devout: 2 }

/** A Civilise planned to bring back order: an empire with an area in disorder can't adopt a religion (08.031), and by its income alone order is seldom worth its price. */
const ORDER: Partial<Weights> = { disorder: 5 }

/** A march planned as an attack on the player in front: the usual way seldom thinks of it, though it often wins glory for itself as well. */
const STRIKE: Partial<Weights> = { pressure: 0, rivals: 2, front: 2, threat: 0.5 }

/**
 * Other ways to carry out an action, each with some judgements changed: the usual one weighs units, land and danger by general prices, whatever the empire is
 * after. Which way serves its goal best is told by the glory each leads to.
 */
const WAYS: Partial<Record<ActionKind, Partial<Weights>[]>> = {
  // To spread for glory rather than to stand at a strong empire's border; and further ahead.
  manoeuvre: [{ pressure: 0 }, { pressure: 0, horizon: 6, alike: 1 }, STRIKE],
  // To build only what has work to do; an army for what is further off; or to save.
  production: [{ useful: 1 }, { unit: 2.5, money: 0 }, { unit: 0 }],
  // For the religion it goes for; to stay out of religion, or leave one that mostly feeds the others; and to grow cities, which temples count by.
  civilise: [DEVOUT, ORDER, { fed: 0 }, { temples: 0.5 }, { rivals: 2, front: 2 }, { city: 0.6 }],
}
/** By how much another way has to be better: the glory ahead is judged roughly. */
const CLEARLY = 0.15

/** A plan with what it leads to: its worth, what it leaves without enough of a guard, and what it is worth once that is lost. */
interface Weighed<T> {
  x: T
  /** What it is worth, worked out once somebody asks, or about the most it can be (`Judged`). */
  worth: (looked?: number) => number
  open: Map<AreaId, Attack>
  /** What it is worth with some areas lost, or about the most it can be. */
  lost: (areas: AreaId[]) => (looked?: number) => number
}

/**
 * The guard comes first: whoever leaves the capital, the homeland or a paying temple open, though another plan would hold it, is judged as if it were lost
 * already. As a price alone the danger lost against any hope that was big enough: 37 of the 137 mistakes found in the games of 29 Dec 2026 were such areas
 * left to one unit. Where no plan can hold one, all are judged as before.
 *
 * As lost in full it made the player timid: over five deals (29 Dec 2026) seats with it ended 14 glory behind those without, mostly for land not taken in
 * the first turns. An open capital fell within three turns in 12 to 35 cases of 100, so WEIGHTS.guard is the share of the loss that counts, on top of the
 * price it has anyway: other people go for a weak capital more often than the computer player does.
 */
function guards(now: Ctx, me: PlayerId, id: EmpireId, judged: Judged) {
  const on = WEIGHTS.guard > 0 && WEIGHTS.greedy > 0
  const dear = on ? dearTo(sorted(now), id) : []
  /** What an action leaves open, a march by how its battles may end: the odds of the attack to fear most in each case, by how likely that is. */
  const open = (then: Ctx, act: ActionKind): Map<AreaId, Attack> => {
    const out = new Map<AreaId, Attack>()
    const cases = dear.length ? (act === 'manoeuvre' ? fought(then, me, id) : [{ ctx: then, chance: 1 }]).map((x) => ({ ...x, ctx: sorted(x.ctx) })) : []
    for (const area of dear) {
      let [odds, by] = [0, null as Attack | null]
      for (const x of cases) {
        const attack = x.ctx.g.areas[area].heldBy === id ? attackOn(x.ctx, area, id) : { odds: 1, units: [] }
        odds += x.chance * attack.odds
        if (!by || attack.odds > by.odds) by = attack
      }
      if (by && tooOpen(odds)) out.set(area, by)
    }
    return out
  }
  const lost = (then: Ctx, act: ActionKind, areas: AreaId[], by: Map<AreaId, Attack>): ((looked?: number) => number) => {
    const after = fallen(then, id, areas.map((area) => ({ area, by: by.get(area)! })))
    return (looked) => judged(after, act, looked)
  }
  return {
    open,
    lost,
    /** The best of the plans, `best` unless another is better by `clearly`. */
    pick<T>(all: Weighed<T>[], best: Weighed<T>, clearly: number): Weighed<T> {
      if (all.length === 1) return best
      const held = dear.filter((a) => all.some((x) => !x.open.has(a)))
      /** What it is worth; null if that can't be `least` or more. What it leaves open can only make it worth less. */
      const worth = (x: Weighed<T>, least: number): number | null => {
        if (!canBe(x.worth, least)) return null
        const gone = held.filter((a) => x.open.has(a))
        if (!gone.length || x.worth() === -Infinity) return x.worth()
        const by = (then: number) => x.worth() + WEIGHTS.guard * Math.min(0, then - x.worth())
        const lost = x.lost(gone)
        return canBe((looked) => by(lost(looked)), least) ? by(lost()) : null
      }
      if (!clearly) {
        // The most hopeful first: once one is worth as much as the next only hopes for, the rest needn't be looked at. Of equals `best`, then the earlier one.
        const before = (x: Weighed<T>, y: Weighed<T>) => x === best || (y !== best && all.indexOf(x) < all.indexOf(y))
        let first: { x: Weighed<T>; n: number } | null = null
        const hopes = new Map(all.map((x) => [x, x.worth(0)]))
        for (const x of [...all].sort((a, b) => (hopes.get(a) === hopes.get(b) ? 0 : hopes.get(b)! - hopes.get(a)!))) {
          const n = worth(x, first?.n ?? -Infinity)
          if (n === null) continue
          if (!first || n > first.n || (n === first.n && before(x, first.x))) first = { x, n }
        }
        return first!.x
      }
      let [most, top] = [best, worth(best, -Infinity)!]
      for (const x of all) {
        const n = x === best ? null : worth(x, top + clearly)
        if (n !== null && n > top + clearly) [most, top] = [x, n]
      }
      return most
    },
  }
}

/** Whether something can be worth `least`, with one more of the areas in danger looked at as long as it seems so. */
function canBe(worth: (looked?: number) => number, least: number): boolean {
  if (least === -Infinity) return true
  for (let looked = 0; looked < inDanger(); looked++) if (worth(looked) < least) return false
  return worth() >= least
}

/** The position with some of an empire's areas taken, by those who came for them; with its capital goes the treasury. */
function fallen(then: Ctx, id: EmpireId, areas: { area: AreaId; by: Attack }[]): Ctx {
  const { ctx: trial } = new Trial(then)
  for (const { area, by } of areas) {
    for (const u of Object.values(trial.g.units)) if (u.empireId === id && u.area === area) delete trial.g.units[u.id]
    for (const u of by.units) if (trial.g.units[u.id]) trial.g.units[u.id] = { ...u, area }
    trial.g.areas[area].heldBy = by.rival ?? null
    if (trial.g.empires[id].capital === area) Object.assign(trial.g.empires[id], { capital: null, money: 0 })
  }
  return trial
}

/** The plan for an action that leads to the most glory: the usual one, or one of `WAYS`. */
function bestWay<T extends { state: GameState }>(now: Ctx, me: PlayerId, ev: Evaluator, id: EmpireId | null, act: ActionKind, plan: (ev: Evaluator) => T, others?: (x: T) => T[], name?: (x: T) => string): T {
  if (!WEIGHTS.greedy || !id) return plan(ev)
  // Which of them is played is only known in the end, so each keeps its own notes till then.
  const { x: usual, notes: usually } = overheard(() => plan(ev))
  const heard = new Map([[usual, usually]])
  const judged = gloryAhead(now, me, ev, id)
  const seen = new Set<string>()
  const print = (x: T) => JSON.stringify([x.state.game.units, x.state.game.areas, x.state.game.empires[id]])
  const worthOf = (then: Ctx, looked?: number) => judged(then, act, looked) + (act === 'production' ? marchTo(then, id, judged, looked) : 0)
  const guard = guards(now, me, id, judged)
  const tried: Weighed<T>[] = []
  const weigh = (x: T, more = 0): Weighed<T> => {
    const then = readingContext(x.state)
    const never = act === 'civilise' && feedsOthers(now, then, id, founded(x)).length > 0
    let known: number | null = never ? -Infinity : null
    const open = guard.open(then, act)
    const one = { x, worth: (looked?: number) => known ?? (looked === undefined ? (known = worthOf(then) + more) : worthOf(then, looked) + more), open, lost: (areas: AreaId[]) => guard.lost(then, act, areas, open) }
    tried.push(one)
    return one
  }
  const first = weigh(usual, CLEARLY)
  let best = first
  seen.add(print(usual))
  for (const change of WAYS[act] ?? []) {
    if ((change === STRIKE && !WEIGHTS.strike) || (change === DEVOUT && !WEIGHTS.devout) || (change === ORDER && !(WEIGHTS.sense && areasOf(now, id).some((a) => now.g.areas[a].disordered)))) continue
    const { x, notes } = overheard(() => tuned(change, () => plan(judge(ev.start, me))))
    heard.set(x, notes)
    const key = print(x)
    if (seen.has(key)) continue
    seen.add(key)
    weigh(x)
  }
  best = guard.pick(tried, best, 0)
  // And the best of them changed a little, as long as that makes it better.
  for (let tries = 0; others && WEIGHTS.beside && tries < WEIGHTS.reworks; tries++) {
    const had = best
    for (const x of others(had.x)) {
      const key = print(x)
      if (seen.has(key)) continue
      seen.add(key)
      heard.set(x, heard.get(had.x) ?? null)
      weigh(x)
    }
    best = guard.pick(tried, had, CLEARLY)
    if (best === had) break
  }
  // Only the march to be made has a name here, and its plans are lists of moves.
  if (marched && name) for (const y of tried) marched.push({ ...(y.x as unknown as { moves: PlanMove[]; state: GameState }), worth: y.worth() - (y === first ? CLEARLY : 0), made: y === best })
  if (!name) tell(heard.get(best.x))
  else compared(() => {
    // Against staying as it is, with nothing given up in the end either.
    const idle = judged(now, act)
    const idea = (y: Weighed<T>): Idea => ({ text: name(y.x), worth: y.worth() - (y === first ? CLEARLY : 0) - idle })
    return { about: 'Which march leads to the most glory', empireId: id, options: options([idea(best)], tried.filter((y) => y !== best).map(idea)), because: changeOf(ev, now, readingContext(best.x.state)) }
  })
  if (name && listening() && tried.some((y) => y.worth() > best.worth())) said(() => 'The march with the most glory isn’t always the one it makes: it also counts what each leaves with too few guards, and changes its first plan only for one clearly better.')
  return best.x
}
/**
 * The religions of an empire that bring its player nothing: it holds no temple to it, and the player's empires together earn no more by it than a rival does. Or it
 * has temples, but its player earns nothing by it while a rival does, and this very Civilise builds no other: a temple hoped for that can't be built now has
 * no date (the Aryans, Romans and Amazons of the review kept such a religion for turns, for +2.7 a Harvest that never came).
 * In three games of the review (29 Dec 2026) 59 followings with a temple brought their players 516 glory and the others 7, but 18 without one 33 and 66:
 * the forecast counted on temples that were then built to another religion, or never.
 */
function feedsOthers(now: Ctx, then: Ctx, id: EmpireId, founds: readonly string[]): Religion[] {
  const e = then.g.empires[id]
  if (!WEIGHTS.sense || !WEIGHTS.godless || !e) return []
  const temples = (ctx: Ctx, r: Religion) => Object.values(ctx.g.areas).filter((a) => a.heldBy === id && a.temple?.religion === r).length
  const idle = religionsOf(e).filter((r) => !temples(then, r) || temples(then, r) <= temples(now, r))
  if (!idle.length) return []
  const at = sorted(then)
  const earned = (ctx: Ctx, player: PlayerId) => empiresOf(ctx, player).reduce((n, x) => n + faithGlory(ctx, x), 0)
  return idle.filter((r) => {
    const without = { ...at, g: { ...at.g, empires: { ...at.g.empires, [id]: { ...e, cardArtefacts: e.cardArtefacts.filter((x) => x !== r) } } } }
    const gain = (player: PlayerId) => earned(at, player) - earned(without, player)
    const rival = Math.max(0, ...Object.keys(at.g.players).filter((p) => p !== e.owner).map(gain))
    // Without a temple as much for a rival as for itself is a last paying place, which the next temple anywhere takes away.
    // Founding one pays at once, so as much is enough there.
    if (temples(then, r)) return gain(e.owner) <= 0 && rival > 0
    return founds.includes(r) ? gain(e.owner) < rival : gain(e.owner) <= rival
  })
}

/** The religions a Civilise founds. */
const founded = (x: object): string[] => ('parts' in x ? (x.parts as CivilisePart[]).flatMap((p) => (p.type === 'FOUND_RELIGION' ? [p.artefact] : [])) : [])

type CivilPlan = ReturnType<typeof planCivilise>
/** A Civilise with a religion given up where the card allows it, before the money is spent: at the end the rules refused it behind every city and temple. */
function leaving(parts: CivilisePart[], artefact: string): CivilisePart[] {
  const step = (type: CivilisePart['type']) => CIVILISE_PARTS.indexOf(type)
  const later = parts.findIndex((p) => step(p.type) > step('DISCARD_FAITH'))
  const part: CivilisePart = { type: 'DISCARD_FAITH', artefact }
  return later < 0 ? [...parts, part] : [...parts.slice(0, later), part, ...parts.slice(later)]
}
/**
 * A Civilise as planned, with a religion that only feeds the others given up on the way where it was followed before. Else no plan would do but one that builds a
 * temple to it: the Hittites, who earned by Judaism and also followed Pantheism, could only choose a temple to Pantheism, which put their other one in disorder.
 */
function faithful(start: GameState, me: PlayerId, id: EmpireId | null, x: CivilPlan): CivilPlan {
  if (!WEIGHTS.whole || !WEIGHTS.creed || !id || !x.state.game.empires[id]) return x
  const old = feedsOthers(readingContext(start), readingContext(x.state), id, founded(x)).filter((r) => religionsOf(start.game.empires[id]).includes(r))
  if (!old.length) return x
  const parts = old.reduce(leaving, x.parts)
  const state = after(start, { type: 'CIVILISE', playerId: me, parts, end: false })
  return state ? { ...x, parts, state } : x
}
/** Places for one more temple that are tried, for each religion. */
const SITES = 5
/** A Civilise without one of the religions it takes up, with it given up at once (the glory for taking it up is paid, and nobody is fed), with one given up that it follows for others, or with its new temple where it puts none of its own areas in disorder. */
function secular(start: GameState, me: PlayerId, id: EmpireId | null, x: CivilPlan): CivilPlan[] {
  if (!WEIGHTS.sense || !id || !x.state.game.empires[id]) return []
  const leave = (artefact: string) => (WEIGHTS.whole && WEIGHTS.creed ? leaving(x.parts, artefact) : [...x.parts, { type: 'DISCARD_FAITH', artefact } as CivilisePart])
  const ways = x.parts.flatMap((part) => (part.type !== 'ADOPT' && part.type !== 'FOUND_RELIGION' ? [] : [
    x.parts.filter((p) => p !== part && !(p.type === 'BUILD_TEMPLE' && p.religion === part.artefact)),
    leave(part.artefact),
  ]))
  for (const r of feedsOthers(readingContext(start), readingContext(x.state), id, founded(x))) if (religionsOf(start.game.empires[id]).includes(r)) ways.push(leave(r))
  // A new temple that puts its own areas in disorder (those with a temple of another religion next door): the same money elsewhere, or for another religion it follows.
  const unrest = (at: GameState) => Object.entries(at.game.areas).filter(([, a]) => a.heldBy === id && a.disordered).map(([area]) => area)
  const before = unrest(start)
  if (unrest(x.state).some((a) => !before.includes(a))) {
    const bare = landAreasOf(readingContext(x.state), id).filter((a) => !x.state.game.areas[a].temple)
    for (const part of x.parts) {
      if (part.type !== 'BUILD_TEMPLE') continue
      for (const religion of religionsOf(x.state.game.empires[id])) for (const area of [part.area, ...bare]) if (area !== part.area || religion !== part.religion) ways.push(x.parts.map((p) => (p === part ? { ...part, area, religion } : p)))
    }
  }
  // Or a temple it hasn't thought of, for a religion it follows by then: the usual plan finds none where it has just taken the religion up, or sees one put its own in disorder.
  if (!x.parts.some((p) => p.type === 'BUILD_TEMPLE')) {
    const ctx = sorted(readingContext(x.state))
    const e = empire(ctx, id)
    const sites = landAreasOf(ctx, id).filter((a) => !ctx.g.areas[a].temple && !ctx.g.areas[a].disordered).sort((a, b) => areaIncome(ctx, e, b) - areaIncome(ctx, e, a)).slice(0, SITES)
    for (const religion of religionsOf(e)) for (const area of sites) ways.push([...x.parts, { type: 'BUILD_TEMPLE', area, religion }])
  }
  return retold(start, me, x, ways)
}

/**
 * A Civilise with each government the empire could have by it, with none, or with its own given up, for each to be judged by the turns ahead it would play
 * under it (./analysis/governments.ts). By the general prices a government is worth the same to every empire, so the usual plan takes the first at hand.
 */
function ruled(start: GameState, me: PlayerId, id: EmpireId | null, x: CivilPlan): CivilPlan[] {
  const e = id && x.state.game.empires[id]
  if (!WEIGHTS.govern || !e) return []
  const governs = (artefact: string) => ARTEFACT_BY_ID[artefact]?.kind === 'government'
  const has = governmentOf(start.game.empires[id])
  const at = (type: CivilisePart['type']) => CIVILISE_PARTS.indexOf(type)
  /** The plan with one part more in its place, instead of the one of its kind there. */
  const withPart = (part: CivilisePart, rest: CivilisePart[]) => {
    const kept = rest.filter((p) => p.type !== part.type)
    const later = kept.findIndex((p) => at(p.type) > at(part.type))
    return later < 0 ? [...kept, part] : [...kept.slice(0, later), part, ...kept.slice(later)]
  }
  if (has) return retold(start, me, x, [withPart({ type: 'DISCARD_FAITH', artefact: has }, x.parts)])
  const { hand } = start.game.players[me]
  const bare = x.parts.filter((p) => !((p.type === 'ADOPT' && governs(p.artefact)) || (p.type === 'PLAY_ARTEFACT' && governs(cardById(p.cardId).artefact))))
  const ways = bare.length < x.parts.length ? [bare] : []
  const offered = new Set<string>()
  for (const cardId of hand) {
    const { artefact } = cardById(cardId)
    if (!governs(artefact) || offered.has(artefact)) continue
    offered.add(artefact)
    ways.push(withPart({ type: 'PLAY_ARTEFACT', cardId, empireId: id }, bare))
  }
  for (const from of Object.values(start.game.empires)) {
    const artefact = governmentOf(from)
    if (from.id === id || !artefact || offered.has(`adopt ${artefact}`) || !inRangeOfEmpire(readingContext(start), start.game.empires[id], from.id)) continue
    offered.add(`adopt ${artefact}`)
    ways.push(withPart({ type: 'ADOPT', artefact, fromEmpireId: from.id }, bare))
  }
  return retold(start, me, x, ways)
}
/** The same Civilise with other parts, as far as the rules allow it. */
const retold = (start: GameState, me: PlayerId, x: CivilPlan, ways: CivilisePart[][]): CivilPlan[] => ways.flatMap((parts) => {
  const state = parts.length ? after(start, { type: 'CIVILISE', playerId: me, parts, end: false }) : start
  return state ? [{ ...x, parts, state }] : []
})

/**
 * Whether an action leaves an empire with less army and with less in all, its units counted at what they cost beside its money: a Production that can't pay
 * the upkeep and has nothing left to build with. Upkeep is only paid in a Production, so doing nothing keeps it all, and nobody has to turn a marker over.
 */
function drains(before: Ctx, after: Ctx, id: EmpireId): boolean {
  if (!WEIGHTS.sense) return false
  if (!after.g.empires[id]) return true
  const army = (at: Ctx) => unitsOf(at, id).reduce((n, u) => n + unitCost(before, before.g.empires[id], unitType(u.type), u.area), 0)
  const [had, has] = [army(before), army(after)]
  return has < had && has + after.g.empires[id].money < had + before.g.empires[id].money
}

/** Whether an empire is better off without the Production its marker stands for: only looked at where the upkeep can't be paid in full. */
function wasted(state: GameState, me: PlayerId, ev: Evaluator, m: ActionMarker): boolean {
  const ctx = readingContext(state)
  const e = m.empireId && ctx.g.empires[m.empireId]
  if (!e || productionOutlook(ctx, e).remaining >= 0) return false
  let begun = pastWindows(after(state, { type: 'FLIP', playerId: me, markerId: m.id, ...(m.face === 'wild' ? { as: 'production' } : {}) }))
  if (begun?.game.step.kind === 'preAction') begun = pastWindows(after(begun, { type: 'PRE_ACTION', playerId: me, power: 'none' }))
  const flipped = begun
  if (!flipped || !['maintain', 'build'].includes(flipped.game.step.kind)) return false
  return drains(ctx, readingContext(bestWay(ctx, me, ev, e.id, 'production', (by) => planBuilds(flipped, me, by), (x) => regeared(flipped, me, x)).state), e.id)
}

/** Turns ahead by which the areas in danger are picked: any number tells them apart alike. */
const WATCHED = 3
/** How many units a march leaves behind, one by one, for the guard of a place. */
const KEPT = 6

/**
 * A Production with some units more: ships, up to three at once, and guards for the areas most in danger; also in place of what else it would build. The
 * usual plan adds one unit after the other by its own worth, and a first ship alone often wins nothing: the Pirate State, scored for seas only, sat on
 * $17 and later $42 with one Galley (29 Dec 2026).
 */
function regeared(start: GameState, me: PlayerId, { parts }: { parts: BuildPlanPart[] }): { parts: BuildPlanPart[]; state: GameState }[] {
  if (!WEIGHTS.sense) return []
  const { step } = start.game
  const empireId = step.kind === 'maintain' || step.kind === 'build' ? step.empireId : null
  if (!empireId) return []
  const upkeep = parts.filter((x) => x.type !== 'BUILD' && x.type !== 'BUILD_FORT' && x.type !== 'BUILD_ELITE')
  const run = (list: BuildPlanPart[]) => (list.length ? after(start, { type: 'BUILD_PLAN', playerId: me, parts: list }) : start)
  const base = run(upkeep)
  const options = base && buildOptions(base, me)
  if (!options) return []
  const ctx = sorted(readingContext(base))
  const danger = weakest(ctx, empireId, WATCHED, inDanger()).map((x) => x.area)
  const scoresShips = gloryCategoriesOf(ctx, empire(ctx, empireId)).some((c) => c.kind === 'ships' || (c.kind === 'areas' && c.areaKind !== 'land'))
  const more: BuildPlanPart[][] = []
  const some = (unitType: string, area: AreaId, n: number) => more.push(Array.from({ length: n }, () => ({ type: 'BUILD', unitType, area }) as BuildPlanPart))
  const harbours: { type: string; area: AreaId }[] = []
  // One each to march on with, in the areas beside free land its card scores.
  const settlers: { type: string; area: AreaId }[] = []
  const wanted = freeLand(ctx, empireId)
  const gathering = new Set(WEIGHTS.prepare ? musters(ctx, empireId, marksFor(ctx, me, empireId, turnsLeft(ctx))) : [])
  for (const { id, choices } of options.areas) {
    const units = choices.filter((c) => c.kind === 'unit' && unitType(c.id).cls !== 'nuke').sort((a, b) => a.cost - b.cost)
    const ship = units.find((c) => unitType(c.id).cls === 'ship')
    if (ship && scoresShips && harbours.length < HARBOURS && harbours.push({ type: ship.id, area: id })) for (const n of [1, 2, 3]) some(ship.id, id, n)
    const guard = units.find((c) => unitType(c.id).cls !== 'ship')
    if (guard && settlers.length < SETTLERS && wanted(id).length) settlers.push({ type: guard.id, area: id })
    if (gathering.has(id)) {
      const strongest = (type: string) => { const { front, support } = statsOf({ id: '', empireId, type, area: id, set: empire(ctx, empireId).counterSet, mp: 0 } as Unit); return front + support }
      const foot = units.filter((c) => unitType(c.id).cls !== 'ship')
      const best = [...foot].sort((a, b) => strongest(b.id) - strongest(a.id))[0]
      for (const c of new Set([best, foot[0]])) if (c) for (const n of [1, 2, 4]) some(c.id, id, n)
    }
    if (guard && danger.includes(id)) for (const n of [1, 2, 4, 6]) some(guard.id, id, n)
  }
  // An area may only take so many: one in each as well.
  for (let n = 2; n <= harbours.length; n++) more.push(harbours.slice(0, n).map((x) => ({ type: 'BUILD', unitType: x.type, area: x.area }) as BuildPlanPart))
  for (let n = 1; n <= settlers.length; n++) more.push(settlers.slice(-n).map((x) => ({ type: 'BUILD', unitType: x.type, area: x.area }) as BuildPlanPart))
  return more.flatMap((add) => [parts, upkeep].flatMap((had) => {
    const list = [...had, ...add]
    const state = run(list)
    return state ? [{ parts: list, state }] : []
  }))
}
/** The areas an army for a rival's best land would set out from: for each the nearest of its own. */
function musters(ctx: Ctx, id: EmpireId, marks: Mark[]): AreaId[] {
  const m = ix(ctx)
  const own = new Set(landAreasOf(ctx, id))
  return [...new Set(marks.flatMap(({ area }) => {
    const seen = new Set([area])
    for (let [border, n] = [[area], 0]; border.length && n < MARCHED_OFF; n++) {
      border = border.flatMap((a) => (m.neighbours.get(a) ?? []).filter((b) => m.area.get(b)!.kind === 'land' && !seen.has(b) && seen.add(b)))
      const near = border.filter((a) => own.has(a))
      if (near.length) return near.slice(0, 2)
    }
    return []
  }))].slice(0, HARBOURS)
}
const MARCHED_OFF = 4

/** Places to build ships, and units to march on with, that are tried. */
const HARBOURS = 3
const SETTLERS = 4

/** The free land beside an area that an empire's card scores, best first. */
function freeLand(ctx: Ctx, id: EmpireId): (area: AreaId) => AreaId[] {
  const m = ix(ctx)
  const scored = gloryCategoriesOf(ctx, empire(ctx, id)).filter((c) => c.kind === 'areas' || c.kind === 'nonEuropean' || c.kind === 'resource')
  const good = (a: AreaId) => scored.filter((c) => countsFor(ctx, empire(ctx, id), c, a)).length
  return (area) => (m.neighbours.get(area) ?? []).filter((a) => m.area.get(a)!.kind === 'land' && !ctx.g.areas[a]?.heldBy && !(ctx.unitsByArea!.get(a) ?? []).length && good(a)).sort((a, b) => good(b) - good(a))
}

/**
 * A march with one unit more or one less on each of its ways, with everybody who stands where it sets out, or with nobody. How many go and how many stay
 * decides what falls to the neighbours: five Spears together where two and two would each have been too few (Lior's game, 29 Dec 2026).
 */
function regrouped(start: GameState, me: PlayerId, { moves }: { moves: PlanMove[] }): { moves: PlanMove[]; state: GameState }[] {
  const from = (id: UnitId) => start.game.units[id]?.area
  const tried: PlanMove[][] = moves.length ? [[]] : []
  const going = new Set(moves.flatMap((x) => x.unitIds))
  // Units with nothing to do where they stand come to the areas most in danger.
  const { step } = start.game
  if (step.kind === 'move' && step.empireId) {
    const ctx = sorted(readingContext(start))
    for (const { area } of weakest(ctx, step.empireId, WATCHED, inDanger())) {
      for (const near of ix(ctx).neighbours.get(area) ?? []) {
        const there = (ctx.unitsByArea!.get(near) ?? []).filter((u) => u.empireId === step.empireId).length
        const spare = movableUnits(start.game, near).filter((u) => u.empireId === step.empireId && !going.has(u.id)).slice(0, there - 1).map((u) => u.id)
        for (const n of new Set([1, spare.length])) if (n <= spare.length && n > 0) tried.push([...moves, { unitIds: spare.slice(0, n), path: [area] }])
        // Or they come instead of marching off.
        const all = movableUnits(start.game, near).filter((u) => u.empireId === step.empireId).slice(0, there - 1).map((u) => u.id)
        if (all.length > spare.length) tried.push([...moves.filter((x) => !x.unitIds.some((id) => all.includes(id))), { unitIds: all, path: [area] }])
      }
    }
  }
  if (WEIGHTS.sense && step.kind === 'move' && step.empireId) {
    const to = spreading(sorted(readingContext(start)), step.empireId, moves, (area) => movableUnits(start.game, area))
    for (const n of new Set([to.length, Math.ceil(to.length / 2), 1])) if (n && n <= to.length) tried.push([...moves, ...to.slice(0, n).flat()])
    // By land and by sea for themselves too: one step the rules forbid spoils a whole plan.
    const afloat = (x: PlanMove[]) => unitType(start.game.units[x[0].unitIds[0]].type).cls === 'ship'
    const [bySea, byLand] = [to.filter(afloat), to.filter((x) => !afloat(x))]
    if (bySea.length) tried.push([...moves, ...bySea.flat()], ...bySea.map((x) => [...moves, ...x]), ...(byLand.length ? [[...moves, ...byLand.flat()]] : []))
    if (WEIGHTS.storms) for (const x of storming(start, step.empireId, moves)) tried.push([...moves, x])
  }
  if ((WEIGHTS.campaign || WEIGHTS.homes || WEIGHTS.prepare) && step.kind === 'move' && step.empireId) for (const x of campaigns(start, step.empireId)) tried.push(x, [...moves.filter((y) => !y.unitIds.some((id) => x.some((z) => z.unitIds.includes(id)))), ...x])
  // Free land needs one unit, the rest stay at home: the Etruscans sent three to empty Gaul, and the Romans took the capital from the two left.
  const empty = (x: PlanMove) => x.unitIds.length > 1 && !Object.values(start.game.units).some((u) => u.area === x.path[x.path.length - 1])
  if (WEIGHTS.sense && moves.some(empty)) tried.push(moves.map((x) => (empty(x) ? { ...x, unitIds: x.unitIds.slice(0, 1) } : x)))
  moves.forEach((x, i) => {
    const area = from(x.unitIds[0])
    if (!area) return
    const staying = movableUnits(start.game, area).filter((u) => u.empireId === start.game.units[x.unitIds[0]].empireId && !going.has(u.id)).map((u) => u.id)
    const instead = (unitIds: UnitId[]) => tried.push(moves.flatMap((y, k) => (k !== i ? [y] : unitIds.length ? [{ ...x, unitIds }] : [])))
    if (staying.length) instead([...x.unitIds, staying[0]])
    if (staying.length > 1) instead([...x.unitIds, ...staying])
    instead(x.unitIds.slice(0, -1))
    // Everybody from there on this one way.
    const beside = moves.filter((y, k) => k !== i && from(y.unitIds[0]) === area)
    if (beside.length) tried.push([...moves.filter((y) => y !== x && !beside.includes(y)), { ...x, unitIds: [...x.unitIds, ...beside.flatMap((y) => y.unitIds), ...staying] }])
  })
  // Fewer and fewer of those who would leave what is guarded first, until only the ones it can spare go.
  if (WEIGHTS.guard && step.kind === 'move' && step.empireId) for (const area of dearTo(sorted(readingContext(start)), step.empireId)) {
    const leaving = moves.filter((x) => from(x.unitIds[0]) === area).flatMap((x) => x.unitIds)
    for (let n = 1; n <= Math.min(KEPT, leaving.length); n++) for (const stay of [leaving.slice(-n), leaving.slice(0, n)]) {
      tried.push(moves.flatMap((x) => { const unitIds = x.unitIds.filter((u) => !stay.includes(u)); return unitIds.length ? [{ ...x, unitIds }] : [] }))
    }
  }
  const upset = WEIGHTS.policing && step.kind === 'move' && step.empireId ? landAreasOf(readingContext(start), step.empireId).filter((a) => start.game.areas[a].disordered) : []
  for (const area of upset) tried.push(...policed(sorted(readingContext(start)), step.kind === 'move' ? step.empireId! : '', area, moves, (a) => movableUnits(start.game, a)))
  return tried.flatMap((list) => {
    const state = list.length ? after(start, { type: 'MOVES', playerId: me, moves: list }) : start
    if (!state) return []
    // The same march with order brought wherever it leaves enough units to do so.
    const calm = upset.reduce((n, area) => after(n, { type: 'REMOVE_DISORDER', playerId: me, area }) ?? n, state)
    return calm === state ? [{ moves: list, state }] : [{ moves: list, state }, { moves: list, state: calm }]
  })
}

/** The planned march itself, one with enough units staying in an area of the empire's to bring order there, and ones with the units still missing sent in from next door. */
function policed(ctx: Ctx, id: EmpireId, area: AreaId, moves: PlanMove[], able: (area: AreaId) => Unit[]): PlanMove[][] {
  const need = unitsToCalm(ctx, empire(ctx, id), area, [], [])
  const here = (ctx.unitsByArea!.get(area) ?? []).filter((u) => u.empireId === id).map((u) => u.id)
  const coming = moves.filter((x) => x.path[x.path.length - 1] === area).flatMap((x) => x.unitIds)
  const without = (kept: ReadonlySet<UnitId>) => moves.flatMap((x) => { const unitIds = x.unitIds.filter((u) => !kept.has(u)); return unitIds.length ? [{ ...x, unitIds }] : [] })
  const leaving = here.filter((u) => moves.some((x) => x.unitIds.includes(u)))
  const missing = need - (here.length - leaving.length) - coming.length
  if (missing <= 0) return [moves]
  const stay = without(new Set(leaving.slice(0, missing)))
  if (leaving.length >= missing) return [moves, stay]
  const short = missing - leaving.length
  return [moves, ...(ix(ctx).neighbours.get(area) ?? []).flatMap((near) => {
    // One stays behind to hold the area they come from.
    const spare = able(near).filter((u) => u.empireId === id && unitType(u.type).cls !== 'ship').map((u) => u.id)
    const all = (ctx.unitsByArea!.get(near) ?? []).filter((u) => u.empireId === id).length
    if (spare.length < short || all - short < 1) return []
    const sent = spare.slice(0, short)
    return [[...without(new Set([...leaving, ...sent])), { unitIds: sent, path: [area] }]]
  })]
}

/**
 * Units that aren't needed to hold their area, each to free land of its own next door, land its card scores first. The usual plan adds one march after
 * the other by its own worth, and a step that alone wins no first place looks like nothing: the Shang of the review stood three turns beside ten free areas,
 * and the Norte Chico eight with two spare Archers one area behind the edge of their land.
 */
function spreading(ctx: Ctx, id: EmpireId, moves: PlanMove[], able: (area: AreaId) => Unit[]): PlanMove[][] {
  const m = ix(ctx)
  const going = new Set(moves.flatMap((x) => x.unitIds))
  const taken = new Set(moves.map((x) => x.path[x.path.length - 1]))
  const land = freeLand(ctx, id)
  const out: PlanMove[][] = []
  const free = (area: AreaId) => land(area).filter((a) => !taken.has(a))
  const mover = (area: AreaId) => able(area).find((u) => u.empireId === id && !going.has(u.id) && unitType(u.type).cls !== 'ship')
  /** The way through its own land, from the nearest area with free land beside it back to this one. */
  const wayOut = (area: AreaId): AreaId[] | null => {
    const back = new Map<AreaId, AreaId | null>([[area, null]])
    let rim = [area]
    for (let steps = 0; steps < HANDED_ON && rim.length; steps++) {
      rim = rim.flatMap((a) => (m.neighbours.get(a) ?? []).filter((b) => {
        if (back.has(b) || ctx.g.areas[b]?.heldBy !== id || m.area.get(b)!.kind !== 'land' || !mover(b)) return false
        back.set(b, a)
        return true
      }))
      const end = rim.find((a) => free(a).length)
      if (!end) continue
      const way = [end]
      for (let a = back.get(end); a; a = back.get(a)) way.push(a)
      return way
    }
    return null
  }
  for (const area of areasOf(ctx, id)) {
    const here = (ctx.unitsByArea!.get(area) ?? []).filter((u) => u.empireId === id && !going.has(u.id))
    const spare = able(area).filter((u) => u.empireId === id && !going.has(u.id) && unitType(u.type).cls !== 'ship').slice(0, here.length - 1)
    for (const u of spare) {
      const [near] = free(area)
      if (near) {
        taken.add(near)
        going.add(u.id)
        out.push([{ unitIds: [u.id], path: [near] }])
        continue
      }
      // Nothing free beside it: it takes the next area over from the unit there, which marches on, and so forth to the edge.
      const way = wayOut(area)
      if (!way) break
      const chain: PlanMove[] = []
      let who = u.id
      for (const to of way.slice(0, -1).reverse()) {
        chain.push({ unitIds: [who], path: [to] })
        going.add(who)
        who = mover(to)!.id
      }
      const [land] = free(way[0])
      chain.push({ unitIds: [who], path: [land] })
      going.add(who)
      taken.add(land)
      out.push(chain)
    }
  }
  if (WEIGHTS.farther) sail(ctx, id, going, taken, able, out)
  return out
}

/**
 * The same with ships, to free seas the card scores: a card that pays 2 for the most seas needs two or three more at once, and one alone wins nothing, so the
 * Minoans kept five Galleys in two places for three turns (31 Dec 2026).
 */
function sail(ctx: Ctx, id: EmpireId, going: Set<UnitId>, taken: Set<AreaId>, able: (area: AreaId) => Unit[], out: PlanMove[][]): void {
  const m = ix(ctx)
  const e = empire(ctx, id)
  const scored = gloryCategoriesOf(ctx, e).filter((c) => c.kind === 'areas' || c.kind === 'nonEuropean')
  const good = (a: AreaId) => m.area.get(a)!.kind !== 'land' && !taken.has(a) && !ctx.g.areas[a]?.heldBy && !(ctx.unitsByArea!.get(a) ?? []).length && scored.some((c) => countsFor(ctx, e, c, a))
  if (!scored.length) return
  for (const area of areasOf(ctx, id)) {
    const here = (ctx.unitsByArea!.get(area) ?? []).filter((u) => u.empireId === id && !going.has(u.id))
    const ships = able(area).filter((u) => u.empireId === id && !going.has(u.id) && unitType(u.type).cls === 'ship').slice(0, here.length - 1)
    for (const u of ships) {
      const back = new Map<AreaId, AreaId | null>([[area, null]])
      let rim = [area]
      let to: AreaId | undefined
      for (let n = 0; n < statsOf(u).move && rim.length && !to; n++) {
        rim = rim.flatMap((a) => (m.neighbours.get(a) ?? []).filter((b) => {
          if (back.has(b) || m.area.get(b)!.kind === 'land' || (isOcean(m, b) && !oceanGoing(ctx, e, u))) return false
          back.set(b, a)
          return true
        }))
        to = rim.find(good)
        // Past nobody else's ships.
        rim = rim.filter((a) => !(ctx.unitsByArea!.get(a) ?? []).some((x) => x.empireId !== id))
      }
      if (!to) break
      const path: AreaId[] = []
      for (let a: AreaId | null = to; a && a !== area; a = back.get(a) ?? null) path.unshift(a)
      taken.add(to)
      going.add(u.id)
      out.push([{ unitIds: [u.id], path }])
    }
  }
}

/** Through how many of its own areas a unit's place is handed on. */
const HANDED_ON = 3

/**
 * What the next Manoeuvre could add to a position by taking the free land in reach, a turn away. An empire with one unit in every area can't march at all,
 * so units and a march after them look like nothing each: the Norte Chico stood five turns that way beside eight free areas.
 */
function marchTo(then: Ctx, id: EmpireId, judged: Judged, looked?: number): number {
  const known = MARCHED.get(judged) ?? new WeakMap<Ctx, Ctx | null>()
  MARCHED.set(judged, known)
  let on = known.get(then)
  if (on === undefined) known.set(then, (on = marchedOn(then, id)))
  return on ? MODEL.each * Math.max(0, judged(on, 'production', looked) - judged(then, 'production', looked)) : 0
}
const MARCHED = new WeakMap<Judged, WeakMap<Ctx, Ctx | null>>()
function marchedOn(then: Ctx, id: EmpireId): Ctx | null {
  if (!WEIGHTS.sense || !WEIGHTS.marching || !then.g.empires[id]) return null
  const ctx = sorted(then)
  const steps = spreading(ctx, id, [], (area) => (ctx.unitsByArea!.get(area) ?? []).filter((u) => u.empireId === id))
  if (!steps.length) return null
  const { ctx: trial } = new Trial(ctx)
  for (const { unitIds, path } of steps.flat()) {
    const to = path[path.length - 1]
    for (const u of unitIds) trial.g.units[u] = { ...trial.g.units[u], area: to }
    if (!trial.g.areas[to].heldBy) trial.g.areas[to].heldBy = id
  }
  return sorted(trial)
}

/**
 * The first march of every stack that could come to an area worth fighting for: to its lost homeland, to land its card scores, or to the capital of the
 * player in front. Those who are there already wait for the others unless they can win alone. No single unit's move told of such a way, so none was thought of.
 * With WEIGHTS.homes alone only the homeland: going for the others as well cost more temples than the areas were worth.
 */
function campaigns(start: GameState, id: EmpireId): PlanMove[][] {
  const ctx = sorted(readingContext(start))
  const e = empire(ctx, id)
  const hosts = hostsOf(ctx, e)
  if (!hosts.length) return []
  const scored = gloryCategoriesOf(ctx, e).filter((c) => c.kind === 'areas' || c.kind === 'nonEuropean' || c.kind === 'resource')
  const shares = sharesOf(ctx, e.owner)
  const hearts = new Map(Object.values(ctx.g.empires).filter((x) => x.owner !== e.owner && x.capital).map((x) => [x.capital!, shares.get(x.owner) ?? 0]))
  const paying = new Map((WEIGHTS.prepare ? marksFor(ctx, e.owner, id, turnsLeft(ctx)) : []).map((x) => [x.area, x.worth]))
  const goals: { area: AreaId; by: number; worth: number }[] = []
  for (const area of new Set(hosts.flatMap((h) => [...h.way.keys()]))) {
    const holder = ctx.g.areas[area]?.heldBy ?? ctx.unitsByArea!.get(area)?.[0]?.empireId
    if (!holder || holder === id || (!WEIGHTS.campaign && !(WEIGHTS.homes && area === e.homeland) && !paying.has(area)) || (holder !== 'kingdom' && (ctx.g.empires[holder].owner === e.owner || bound(ctx, id, holder)))) continue
    const worth = (area === e.homeland ? 2 : 0) + 0.3 * scored.filter((c) => countsFor(ctx, e, c, area)).length + (WEIGHTS.prepare ? (paying.get(area) ?? 0) : (hearts.get(area) ?? 0))
    if (!worth) continue
    const by = strengthBy(ctx, e, hosts, area, holder).findIndex((x) => x.units && winOdds(x.lead) >= LIKELY) + 1
    if (by) goals.push({ area, by, worth: worth * MODEL.each ** by })
  }
  return goals.sort((a, b) => b.worth - a.worth).slice(0, CAMPAIGNS).flatMap(({ area, by }) => {
    const march = (h: Host): PlanMove[] => {
      const steps = h.way.get(area)?.steps ?? Infinity
      if (Math.ceil(steps / 2) > by) return []
      // Whoever could be there before the others stops next to it.
      const path = firstMarch(h, area)
      const way = by > 1 && path[path.length - 1] === area ? path.slice(0, -1) : path
      const able = new Set(movableUnits(start.game, h.from).map((u) => u.id))
      const unitIds = h.units.filter((u) => able.has(u.id)).map((u) => u.id)
      return setOut(ctx, id, unitIds, way)
    }
    const all = hosts.flatMap(march)
    return all.length ? [all, ...(all.length > 1 ? [hosts.flatMap(march).sort((a, b) => b.unitIds.length - a.unitIds.length).slice(0, 1)] : [])] : []
  })
}
/** How many such goals are thought through. */
const CAMPAIGNS = 4

/**
 * Marches from one area into one next door that others hold: with everybody but a guard, and with as few as should win. The usual plan weighs units by
 * general prices and seldom thinks of such a march: seven units of the Elamites stood eleven turns beside the leader's capital with three units in it.
 */
function storming(start: GameState, id: EmpireId, moves: PlanMove[]): PlanMove[] {
  const ctx = sorted(readingContext(start))
  const m = ix(ctx)
  const me = empire(ctx, id)
  const going = new Set(moves.flatMap((x) => x.unitIds))
  const heading = new Set(moves.map((x) => x.path[x.path.length - 1]))
  const found: { move: PlanMove; win: number }[] = []
  for (const area of areasOf(ctx, id)) {
    const here = (ctx.unitsByArea!.get(area) ?? []).filter((u) => u.empireId === id && !going.has(u.id))
    const spare = movableUnits(start.game, area).filter((u) => u.empireId === id && !going.has(u.id) && unitType(u.type).cls !== 'ship').slice(0, here.length - 1)
    for (const to of spare.length ? (m.neighbours.get(area) ?? []) : []) {
      const foes = ctx.unitsByArea!.get(to) ?? []
      const foe = foes[0]?.empireId
      if (!foe || heading.has(to) || m.area.get(to)!.kind !== 'land' || foes.some((u) => u.empireId !== foe)) continue
      if (foe !== 'kingdom' && (ctx.g.empires[foe].owner === me.owner || bound(ctx, id, foe))) continue
      const crossed = ['river', 'arrow'].includes(wayIn(ctx, area, to)) ? [to] : []
      const g = { ...ctx.g, step: { ...ctx.g.step, invaded: [], crossed } as unknown as Step }
      const wins = (n: number) => winChance({ ...ctx, g, unitsByArea: new Map([...ctx.unitsByArea!, [to, [...foes, ...spare.slice(0, n).map((u) => ({ ...u, area: to }))]]]) }, to, id, foe, me.owner)
      const all = wins(spare.length)
      if (all < LIKELY) continue
      const n = spare.findIndex((_, i) => wins(i + 1) >= SURELY) + 1
      for (const k of new Set([spare.length, n])) if (k) found.push({ move: { unitIds: spare.slice(0, k).map((u) => u.id), path: [to] }, win: all })
    }
  }
  return found.sort((a, b) => b.win - a.win).slice(0, STORMED).map((x) => x.move)
}
/** The chance to win from which such a march is thought through, and what is surely enough. */
const LIKELY = 0.5
const SURELY = 0.85
/** How many of them are tried. */
const STORMED = 4

/** Glory the progress of its best trade is worth over the turns ahead, played with its best card. */
function outOfTheDark(ctx: Ctx, ev: Evaluator, empireId: EmpireId): number {
  const card = Math.max(0, ...ctx.g.players[empire(ctx, empireId).owner!].hand.map((c) => cardById(c).value))
  const partners = rankedTradePartners(ctx, empire(ctx, empireId))
  // The Zhou stood 18 turns on level 7 with nobody in Range and a hand of good cards: a trade with the deck brings the same two levels.
  const gains = !partners.length ? [progressAhead(ctx, ev.turns, empireId, 'deck', deckOdds(ctx, empireId, card))] : partners.map((id) => progressAhead(ctx, ev.turns, empireId, id, tradeOdds(ctx, empireId, id, card)))
  // A part is in the older judgement of the trade already, which counts for `means`.
  return (1 - WEIGHTS.means) * Math.max(0, ...gains) - INSTEAD * Math.min(ev.turns, 5)
}
/**
 * What an empire goes without at each of the next five Harvests when it trades, for the units, areas and followers it doesn't get: the traders of 124 games
 * (29 Dec 2026, 255 trades) fell that far behind empires with the same land, units, level and pay. So a trade needs time to pay, eight turns or so on level 7.
 */
const INSTEAD = 0.33

/**
 * What an empire's actions are worth by the glory they lead to. With WEIGHTS.greedy that is all, but for Destiny and Trade, which bring means of later
 * glory only; with WEIGHTS.foresee it is added to what the action looks worth by the older judgement. Giving the empire up is judged by the best one its player could start next
 * turn, which by then has one Harvest less: a poor empire makes way while there is time.
 *
 * `follower`: what the one after another of the player's empires could earn, if that is known; it answers with the same where it worked it out.
 */
function byPotential(state: GameState, me: PlayerId, ev: Evaluator, empireId: EmpireId, worth: Map<ActionKind, number>, thens: ReadonlyMap<ActionKind, Ctx>, follower: number | null = null): number | null {
  const ctx = readingContext(state)
  const potential = ev.potentialOf(empireId)
  const wait = potential.first.find((x) => x.act === 'wait')!.value
  const share = WEIGHTS.greedy ? 1 : WEIGHTS.foresee
  const trade = potential.first.find((x) => x.act === 'trade')
  if (trade) worth.set('trade', (WEIGHTS.greedy ? WEIGHTS.means : 1) * (worth.get('trade') ?? 0) + share * SETTLES * (trade.value - wait))
  if (WEIGHTS.greedy && WEIGHTS.sense && WEIGHTS.darkness && worth.has('trade')) worth.set('trade', worth.get('trade')! + outOfTheDark(ctx, ev, empireId))
  const judged = gloryAhead(ctx, me, ev, empireId)
  const idle = WEIGHTS.greedy ? judged(ctx, 'destiny') : 0
  for (const act of ['manoeuvre', 'production', 'civilise'] as const) {
    const then = thens.get(act)
    if (!then) continue
    // The forecast may count on something the rules or the money don't allow now: the Kush played Civilise three times for a religion they couldn't adopt.
    const step = WEIGHTS.sense && sameEmpire(ctx, then, empireId) ? 0 : (potential.first.find((x) => x.act === act)?.value ?? wait) - wait
    const ahead = act === 'production' && WEIGHTS.greedy ? marchTo(then, empireId, judged) - marchTo(ctx, empireId, judged) : 0
    if (WEIGHTS.greedy) worth.set(act, judged(then, act) + ahead - idle + (act === 'civilise' && leadersOf(ctx, empireId).length === 0 ? A_LEADER : 0) + WEIGHTS.towards * SETTLES * step + WEIGHTS.means * (worth.get(act) ?? 0))
    else worth.set(act, (worth.get(act) ?? 0) + share * SETTLES * ((potential.first.find((x) => x.act === act)?.value ?? wait) - wait))
  }
  // What it goes without is no more than its best other action brings: Teotihuacán stood seven turns on level 7, where nothing rises by itself, and played Destiny (31 Dec 2026).
  if (WEIGHTS.thrift && WEIGHTS.greedy && WEIGHTS.sense && WEIGHTS.darkness && worth.has('trade')) {
    const charge = INSTEAD * Math.min(ev.turns, 5)
    const other = Math.max(0, ...(['manoeuvre', 'production', 'civilise'] as const).map((act) => worth.get(act) ?? 0))
    worth.set('trade', worth.get('trade')! + charge - Math.min(charge, other))
  }
  // The guard first here as well: an action that leaves open what another one would hold is judged with that lost.
  if (WEIGHTS.guard && WEIGHTS.greedy) {
    const guard = guards(ctx, me, empireId, judged)
    const acts = [...worth.keys()].filter((act) => act !== 'discard' && act !== 'start').map((act) => {
      const then = thens.get(act) ?? ctx
      const by: ActionKind = thens.has(act) ? act : 'destiny'
      return { act, then, by, open: guard.open(then, by) }
    })
    for (const { act, then, by, open } of acts) {
      const gone = [...open.keys()].filter((a) => acts.some((x) => !x.open.has(a)))
      const cost = gone.length ? WEIGHTS.guard * Math.min(0, guard.lost(then, by, gone, open)() - judged(then, by)) : 0
      worth.set(act, worth.get(act)! + cost)
      // A marker that does nothing leaves it as open as a Destiny does: the Chams sat a turn out with their capital open, as every action but that one was judged with it lost.
      if (act === 'destiny') worth.set('start', USELESS + cost)
    }
  }
  // Cards are a means too, but where they are to find an empire: for one more, or in place of one that is done for.
  if (WEIGHTS.greedy && !ev.doneFor(empireId) && empiresOf(ctx, me).length >= maxEmpires(ctx)) {
    const cards = WEIGHTS.draws ? fuller(ev, Math.max(0, HAND_LIMIT - ctx.g.players[me].hand.length)) : 0
    worth.set('destiny', cards + WEIGHTS.means * Math.max(0, (worth.get('destiny') ?? 0) - cards))
  }
  // Hopes for a long time ahead come true about half: for the Andronovo of the long game with 3 glory a Harvest, 4.5 a Harvest were expected of
  // whoever came after them, for 37 turns, and empires started late in that game earned 2.8.
  const long = Boolean(WEIGHTS.whole) && ctx.opts.endAfterTurn <= 0
  const sober = (hoped: number, turns: number, age = 0) => {
    const usual = newcomer(turns, age)
    // The forecast is the same for each turn, but an empire starts small: what it promises comes later as well.
    return long ? (hoped * (WEIGHTS.earned ? usual / (GROWN_UP * Math.max(1, turns)) : 1) + usual) / 2 : hoped
  }
  const patience = WEIGHTS.patience * (WEIGHTS.whole && ev.turns <= MEASURED && ctx.g.turn - empire(ctx, empireId).startedTurn >= SETTLING ? SURE : 1)
  const goesOn = () => {
    const hoped = survives(ctx, empireId, ev.turns) * forecast(ctx, empireId, potential.first[0].value, ev.turns, ctx.g.turn - empire(ctx, empireId).startedTurn < 3)
    return goesByRecord(ctx, empireId) ? hoped : sober(hoped, ev.turns, ctx.g.turn - empire(ctx, empireId).startedTurn)
  }
  // With nobody to take its place it still earns what it does, or costs it: Saudi Arabia, old and without its homeland, lost 1 glory at each of its last Harvests and
  // stayed for them all, as giving it up counted as if it earned nothing (31 Dec 2026).
  if (WEIGHTS.greedy) {
    const loss = losing(ctx, ev, empireId)
    worth.set('discard', loss || Math.min(worth.get('discard') ?? 0, USELESS - Math.max(0, gloryNow(sorted(ctx), empire(ctx, empireId)))))
  }
  if (empiresOf(ctx, me).length < maxEmpires(ctx) || ev.turns < NEWCOMER_NEEDS) return null
  if (!ctx.g.players[me].hand.some((id) => startable(ctx, id))) {
    // An old empire that earns little has to justify its place: with nobody in the hand to follow it, its action may go into looking for one.
    // So does the poorest of the player's in any game: the Early Finns earned nothing for ten turns.
    const poorest = Boolean(WEIGHTS.whole) && empiresOf(ctx, me).every((e) => e.id === empireId || ev.potentialOf(e.id).first[0].value > potential.first[0].value)
    if (WEIGHTS.greedy && (goesByRecord(ctx, empireId) || poorest)) {
      const found = 1 - (1 - startChance(state, me)) ** ctx.g.players[me].hand.length
      worth.set('destiny', Math.max(worth.get('destiny') ?? 0, found * ((long ? newcomer(Math.min(TRIED, ev.turns - 2)) : NEWCOMERS_SHORT * Math.min(TRIED, ev.turns - 2)) - goesOn() * Math.min(1, TRIED / ev.turns) - patience)))
    }
    return null
  }
  /** Giving the empire up for one that would bring this much. */
  const instead = (glory: number) => share * (sober(glory, ev.turns - 1) - goesOn() - patience * doubt(ctx, ev, empireId))
  const most = Math.max(...[...worth].filter(([act]) => act !== 'discard').map(([, n]) => n))
  // Where a sister takes the marker for its best action, that is put off, not lost: the Zhou, two marches from winning their homeland back, were given up
  // because two sisters marched that turn, as if they could never march again. Played on, keeping them brought 24 more (31 Dec 2026).
  // So does a trade that makes for the end of the game: with that marker gone, the empire on level 49 isn't to go.
  const others = Math.max(...[...worth].filter(([act]) => act !== 'discard' && act !== 'trade').map(([, n]) => n))
  const kept = WEIGHTS.finish && empire(ctx, empireId).level > LAST_LEVEL - 7 ? Math.min(most, Math.max(0, others)) : most
  const best = WEIGHTS.putOff ? Math.min(kept, Math.max(0, potential.first[0].value - wait)) : kept
  // A good empire stays whoever could follow it, and to work that out took up to five seconds for each (29 Dec 2026): who could follow another of the
  // player's is mostly the same one, for about as much.
  if (follower !== null && instead(MUCH_BETTER * Math.max(0, follower) + SETTLED_BY) < -SETTLED_BY) {
    worth.set('discard', best + instead(follower))
    return null
  }
  const { g } = without(state, empireId)
  const marker: ActionMarker = { id: 'ai-now', owner: me, face: 'start', empireId: null, flipped: false, usedAs: null }
  const starting: GameState = { ...state, pendingPlayerIds: [me], game: { ...g, markers: [marker, { ...marker, id: 'ai-later', face: 'discard' }], step: { kind: 'startEmpire', marker: 'ai-now', player: me } } }
  const first = quietly(() => bestStart(starting, me, ev, ev.turns - 1, true))
  // Weak is weak beside others: the Andronovo waited in the hand for four turns, refused as poor, while the Early Finns they could have followed earned nothing.
  if (!first || (first.weak && !WEIGHTS.whole)) return null
  worth.set('discard', best + instead(first.glory))
  return first.glory
}

/** What an old empire is likely to lose by staying, which giving it up saves with nobody to take its place too: 0 for one that earns anything. */
function losing(ctx: Ctx, ev: Evaluator, id: EmpireId): number {
  if (!WEIGHTS.lasts || !goesByRecord(ctx, id)) return 0
  return Math.max(0, -survives(ctx, id, ev.turns) * forecast(ctx, id, ev.potentialOf(id).first[0].value, ev.turns, false))
}

/** How much more than another's an empire's follower might bring, and the glory by which staying has to be better even so: of 17 cases it was 1.6 times as much at most. */
const MUCH_BETTER = 1.5
const SETTLED_BY = 10

/** Glory a Harvest that empires started from turn 15 on earned over their first ten (one game of 55 turns, 29 Dec 2026). */
const NEWCOMERS = 2.8
/**
 * What an empire of so many turns usually earns over the turns ahead, a new one if nothing is said. With `earned` by what 213 empires started on turns 6 to 20 of
 * 21 full games earned a Harvest, two by two (1 Jan 2027). With few turns left a new one is no way to better an old one that earns 1 or 2: that takes 10 to 15.
 */
function newcomer(turns: number, age = 0): number {
  if (!WEIGHTS.earned) return NEWCOMERS * turns
  let sum = 0
  for (let t = age; t < age + turns; t++) sum += FIRST_HARVESTS[t >> 1] ?? GROWN_UP
  return sum
}
const FIRST_HARVESTS = [1.4, 1.6, 2.2, 2.4, 3]
/** What one earns a Harvest from then on (8 full games). A forecast stands for this size: 2.6 a Harvest was promised of 181 followers, and over their first ten turns 1.9 came. */
const GROWN_UP = 3.3
const TRIED = 10
/** The same over the first six in games of 14 turns (1,250 starts in 77 games). */
const NEWCOMERS_SHORT = 2.4
/**
 * What is left of the patience with an empire now that the forecasts are true for old and new ones alike: 0.65 said for the poorest, 0.54 came, 1.77 and
 * 1.74, 2.29 and 2.29; for new ones 2.34 and 2.38 (2,300 and 365 cases, 29 Dec 2026). It was six glory when they were not,
 * and is so where more turns are left than those games had.
 */
const SURE = 0.25
/**
 * Turns before an empire is given up that easily. Of 129 given up in 38 deals (iPad, 29 Dec 2026) those of four turns and more made way for 13.3 glory where
 * 7.4 were expected of them, as was said; those started the turn before for 15.6, no more than the 16 expected of them, where 23 were said: two starts for
 * one empire, seven times for a card that had been in the hand all along.
 */
const SETTLING = 3

/** How far the forecasts of an empire and of the one to follow may be wrong. Where the empire's own record speaks, only the new one's is a guess. */
function doubt(ctx: Ctx, ev: Evaluator, id: EmpireId): number {
  if (!WEIGHTS.sense || goesByRecord(ctx, id)) return 1
  const idle = ctx.g.turn - empire(ctx, id).startedTurn >= SETTLED && gloryNow(sorted(ctx), empire(ctx, id)) <= 0
  return Math.max(1, ev.turns / USUAL) * (idle ? HAD_ITS_TIME : 1)
}

/** Whether an action left an empire as it was, but for its money. */
function sameEmpire(before: Ctx, then: Ctx, id: EmpireId): boolean {
  const print = ({ g }: Ctx) => JSON.stringify([
    Object.values(g.units).flatMap((u) => (u.empireId === id ? [`${u.id} ${u.type} ${u.area}`] : [])).sort(),
    Object.entries(g.areas).flatMap(([a, st]) => (st.heldBy === id ? [[a, st.city, st.temple, st.fort, st.disordered, st.capitalOf, st.artefacts]] : [])),
    Object.values(g.leaders).filter((l) => l.empireId === id).length,
    g.empires[id]?.cardArtefacts, g.empires[id]?.level,
  ])
  return print(before) === print(then)
}

/** What a start spoils for each empire still in the hand that wants the same land, by what it could earn itself: about a third, a rough guess, as that one may never be started. */
const SPOILT = 0.3
/** Whether the empire on a card can come in the present age or the next. */
const comingSoon = (ctx: Ctx, card: number): boolean => cardById(card).empire.ages.some((x) => x === gameAge(ctx) || x === gameAge(ctx) + 1)
/** Whether any of these areas is where the empire on a card starts, or in the part of the world it is scored for. */
function wantsLand(ctx: Ctx, card: number, lands: ReadonlySet<AreaId>): boolean {
  const { starts, glory } = cardById(card).empire
  const m = ix(ctx)
  const parts = glory.flatMap((c) => (c.kind === 'areas' && c.areaKind !== 'sea' && c.region && !WIDE.has(c.region) ? [c.region] : []))
  return [...lands].some((a) => starts.includes(a) || parts.some((r) => inRegion(m, a, r)))
}
/** Parts of the world with room for more than one empire. */
const WIDE = new Set(['world', 'asia', 'europe', 'africa', 'americas'])

/**
 * The empire to start: the one from the hand that could earn the most over the turns left, with its units on the map and its battles fought. `weak`: even
 * that one would earn next to nothing, so that drawing other cards is better while there is time.
 */
function bestStart(state: GameState, me: PlayerId, ev: Evaluator, turns: number, quick = false): { action: GameAction; glory: number; weak: boolean } | null {
  const now = readingContext(state)
  const hurt = weapon(now, me, turns)
  // Two empires that want the same land "take space from each other" (Lior, 28 Dec 2026): what the player's others could still earn counts as well.
  const others = quick || !WEIGHTS.apart ? [] : empiresOf(now, me).map((e) => ({ id: e.id, before: potentialOf(now, e.id, turns).value }))
  // With two places free a modest empire keeps no better one out, and one of its empires can draw the next: in a full game the Andronovo waited in the hand
  // for three turns while the Minoans earned 1 glory a Harvest alone.
  const picky = !WEIGHTS.sense || empiresOf(now, me).length + 1 >= maxEmpires(now)
  const found = rankStarts(state, me, ev, quick).flatMap(({ action, id, built }) => {
    if (!id) return []
    // A start that has to fight for its land is as good as the average of a few battles, not as one of them happened to go.
    const units = Object.values(built.game.units)
    const lands = new Set(units.filter((u) => u.empireId === id).map((u) => u.area))
    const fights = units.some((u) => u.empireId !== id && lands.has(u.area))
    const ends = Array.from({ length: fights ? BATTLES : 1 }, (_, i) => quietly(() => onceFor(now, ['setUp', action, i + 1, state.actionHistory.length], () => setUp(state, action, i + 1)))).filter((x) => x !== null)
    if (!ends.length) return []
    // Of places about as good, not the one beside where another empire from the hand is to start: it would find its land taken by the player's own.
    const beside = !WEIGHTS.apart ? 0 : now.g.players[me].hand.filter((c) => c !== action.cardId && cardById(c).empire.starts.some((a) => lands.has(a) || (ix(now).neighbours.get(a) ?? []).some((b) => lands.has(b)))).length
    // Nor in the land that an empire from the hand is to be scored for soon: the player's own Pirates had filled India the turn before its Mauryans came.
    const spoilt = WEIGHTS.sense * now.g.players[me].hand.filter((c) => c !== action.cardId && comingSoon(now, c) && wantsLand(now, c, lands)).length
    // One that no battle leaves on the map isn't started, however many places are free.
    const stands = ends.some((end) => end.game.empires[id])
    let [glory, value, real] = [-beside * ends.length, 0, 0]
    for (const end of ends) {
      const then = readingContext(end)
      const lives = end.game.empires[id] ? survives(then, id, turns) : 1
      glory += lives * lasting(turns) * hurt(then) + SETTLES * others.reduce((n, x) => n + (end.game.empires[x.id] ? potentialOf(then, x.id, turns).value : 0) - x.before, 0)
      if (!end.game.empires[id]) continue
      const promise = onceFor(then, ['promise', id, turns], () => potentialOf(then, id, turns).value)
      value += promise
      const earned = (promised: number) => lives * forecast(then, id, promised, turns, true) - Math.min(1, SPOILT * spoilt) * promised
      glory += earned(promise)
      // Where to start goes by the marches the terrain allows. The forecast lets each reach two areas further, whatever lies between, so that West Siberia looked as
      // near to India as Oxiana, and a little danger there sent the Aryans north in 28 of 35 games, for 35 glory instead of 41 (iPad games, 29 Dec 2026).
      if (WEIGHTS.whole && !WEIGHTS.paces) real += earned(tuned({ paces: 1 }, () => onceFor(then, ['promise', id, turns], () => potentialOf(then, id, turns).value))) - earned(promise)
    }
    return [{ action, glory: glory / ends.length, place: (glory + real) / ends.length, weak: !stands || (picky && turns >= NEWCOMER_NEEDS && value / ends.length < POOR * (WEIGHTS.sense ? Math.min(turns, MEASURED) : turns)) }]
  })
  // A strong blow that earns nothing of its own is no reason to refuse the good starts beside it: the Thracians in Thracia kept the Numidians in the hand.
  return found.sort((a, b) => WEIGHTS.sense * (Number(a.weak) - Number(b.weak)) || b.place - a.place)[0] ?? null
}
/** How often the battles of a start are tried. */
const BATTLES = 5
/** Glory at a Harvest that a start has to promise. */
const POOR = 0.7

/** Turns left in the middle of the games that `patience` was found in. With more, both forecasts and their errors grow alike: the Vietnamese of a full game were given up the turn after their start, six units unmoved, for 9 glory in 40. */
const USUAL = 7
/**
 * An empire that has been in play this long and earns nothing has had its time. Over their next six Harvests such empires earned 6 glory, those just started
 * 10 to 13 (124 games, 29 Dec 2026, 9,900 cases): the forecast errs by about as much for both, so what is left to be patient for is the turn it takes.
 */
const SETTLED = 4
const HAD_ITS_TIME = 0.3

/** What a Civilise's chance of a first leader is worth, whoever it is. */
const A_LEADER = 0.5

/** What ./solo.ts goes by: the usual choice of each step, the rivals' best land, and the glory a position brings its player and costs the others. */
export const SOLO: Table = {
  choose: chooseMove,
  marks: marksFor,
  gain: (from, me, turns) => {
    const hurt = weapon(from, me, turns)
    const own = (at: Ctx) => Object.values(at.g.empires).reduce((n, e) => n + (e.owner === me ? gloryNow(at, e) : 0), 0)
    const now = own(from)
    return (then) => own(then) - now + hurt(then)
  },
}

/** An empire's best plan for each action it could take now, played some turns ahead, the best first. */
export const plansOf = (state: GameState, me: PlayerId, empireId: EmpireId, seed = 0): Outcome[] =>
  [...FIRST, ...(WEIGHTS.replace && couldReplace(state, me) ? (['discard'] as const) : [])].map((first) => planAhead(state, me, empireId, first, { choose: chooseMove }, seed)).sort((a, b) => b.total - a.total)

/** Whether giving an empire up now would let it start one from its hand next turn, early enough for that to earn something. */
function couldReplace(state: GameState, me: PlayerId): boolean {
  const ctx = readingContext(state)
  return turnsLeft(ctx) >= NEWCOMER_NEEDS && empiresOf(ctx, me).length >= maxEmpires(ctx) && ctx.g.players[me].hand.some((id) => startable(ctx, id))
}
/** Turns a new empire takes to earn more than its start costs, the one spent giving up the old one counted. */
const NEWCOMER_NEEDS = 4

/**
 * Turns that a free place stays free, and how often it is so later than that: of one free place 89 of 100 were taken by the next turn where the hand could fill
 * it and 73 to 85 two turns on, of two within three turns, of three within five, of four in no case within six (358 cases in games of two, 31 Dec 2026).
 */
const PLACE_LASTS = 1.5
const STILL_FREE = 0.1
/** Turns until the next age comes, for each level the most advanced empire has to go: with 2 players and with 5 (240 and 120 turns of games of 31 Dec 2026). */
const TURNS_A_LEVEL = [1, 0.75]

/**
 * Glory lost with a card whose empire can't start yet but could in the next age, with a place free for it: what it would bring in the turns left by then, less
 * what the best other card of the hand would bring in that place. Alice played the Romans for a small event on turn 4, and on turn 7, when age 2 came, started
 * the Inuits for want of a better card: 8 glory in 8 Harvests. It only matters with several places free (`PLACE_LASTS`), so in games of two or three.
 */
function waiting(state: GameState, me: PlayerId, ev: Evaluator, cardId: number): number {
  const ctx = readingContext(state)
  const age = gameAge(ctx)
  const free = freePlaces(ctx, me)
  const top = Object.values(ctx.g.empires).find((e) => e.level === mostAdvancedLevel(ctx))
  if (!WEIGHTS.thrift || !WEIGHTS.greedy || !top || free < 1 || startable(ctx, cardId) || !cardById(cardId).empire.ages.includes(age + 1)) return 0
  const level = firstLevelOf(age + 1)
  const wait = (level - top.level) * TURNS_A_LEVEL[Object.keys(ctx.g.players).length > 2 ? 1 : 0]
  const left = Math.floor(ev.turns - wait)
  if (left < NEWCOMER_NEEDS) return 0
  const { hand } = ctx.g.players[me]
  const marker: ActionMarker = { id: 'ai-now', owner: me, face: 'start', empireId: null, flipped: false, usedAs: null }
  const { window: _, reaction: __, ...g } = ctx.g
  const brings = (card: number): number => {
    const then: GameState = { ...state, pendingPlayerIds: [me], game: { ...g, empires: { ...g.empires, [top.id]: { ...top, level } }, players: { ...g.players, [me]: { ...g.players[me], hand: [card] } }, markers: [marker, { ...marker, id: 'ai-later', face: 'discard' }], step: { kind: 'startEmpire', marker: 'ai-now', player: me } } }
    return Math.max(0, onceFor(ctx, ['waiting', card, left], () => quietly(() => bestStart(then, me, ev, left, true)))?.glory ?? 0)
  }
  const mine = brings(cardId)
  if (!mine) return 0
  const others = [...new Set(hand)].filter((c) => c !== cardId && comingSoon(ctx, c)).map(brings).sort((a, b) => b - a)
  return (wait < PLACE_LASTS * free ? 1 : STILL_FREE) * Math.max(0, mine - (others[free - 1] ?? 0))
}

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

/**
 * Glory a player earns by the cards drawn: each card in the hand went with 0.9 more over the next six Harvests, among players with the same forecast and the same
 * room for empires (3,900 turns in 100 games, 29 Dec 2026), as artefacts, religions, events and good trades come out of it. With hardly a card left a Destiny did
 * better than the other actions, with four or more it did worse. A player who never drew went fourteen turns without an artefact.
 */
const fuller = (ev: Evaluator, drawn: number): number => WEIGHTS.draws * drawn * Math.min(1, Math.max(0, ev.turns - 1) / CARDS_OVER)
const CARDS_OVER = 6

/** What a Destiny would bring: fuller hands, and with none in hand worth starting, the chance of drawing an empire. */
function destinyWorth(state: GameState, me: PlayerId, ev: Evaluator): number {
  const step = state.game.step
  if (step.kind !== 'destiny') return 0
  const ctx = readingContext(state)
  const { hand } = ctx.g.players[me]
  const drawn = Math.max(0, step.limit - hand.length) + step.extra
  const early = ev.early()
  const cards = WEIGHTS.draws ? fuller(ev, drawn) : WEIGHTS.card * early * drawn
  if (!searchesEmpire(state, me, ev)) return cards
  const found = (ev.found = 1 - (1 - startChance(state, me)) ** (drawn + unwanted(state, me, ev).length))
  return cards + WEIGHTS.newEmpire * early * found * (1 + ev.urgency)
}

/**
 * The areas a Manoeuvre had best bring order to before it ends, the best first, by the glory they lead to: an area in disorder brings no income and doesn't
 * count for its card, a temple in it for nobody, while policing costs one unit. The older judgement hardly saw it: in 80 games (30 Dec 2026) only
 * 48 of 547 Manoeuvres of an empire with such an area brought order, and in 72 others 97 of 171 areas upset by a battle stayed so to the end.
 */
function calmed(state: GameState, me: PlayerId, ev: Evaluator, id: EmpireId): AreaId[] {
  const now = readingContext(state)
  const judged = gloryAhead(now, me, ev, id)
  let [done, worth] = [state, null as number | null]
  const found: AreaId[] = []
  for (const area of landAreasOf(now, id)) {
    if (!state.game.areas[area].disordered) continue
    const next = after(done, { type: 'REMOVE_DISORDER', playerId: me, area })
    if (!next) continue
    const then = judged(readingContext(next), 'manoeuvre')
    worth ??= judged(readingContext(done), 'manoeuvre')
    if (then <= worth) continue
    ;[done, worth] = [next, then]
    found.push(area)
  }
  return found
}

/** The position once a Manoeuvre has also brought order where that pays, area by area. */
function inOrder(state: GameState, me: PlayerId, ev: Evaluator): GameState {
  const { step, areas } = state.game
  if (step.kind !== 'move') return state
  if (WEIGHTS.policing && WEIGHTS.greedy) return calmed(state, me, ev, step.empireId).reduce((n, area) => after(n, { type: 'REMOVE_DISORDER', playerId: me, area }) ?? n, state)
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
      if (WEIGHTS.greedy) {
        const first = bestStart(begun, me, ev, ev.turns, true)
        return first && !first.weak ? Math.max(0, first.glory) : 0
      }
      const [idea] = rankStarts(begun, me, ev, true)
      return idea ? Math.max(0, idea.value - now) * (1 + ev.urgency) : 0
    }
    case 'maintain':
    case 'build': {
      const { state: then } = bestWay(ctx, me, ev, empireId, action, (by) => planBuilds(begun, me, by), (x) => regeared(begun, me, x))
      // It would sooner leave such a marker face down (`wasted`), which brings nothing.
      return empireId && drains(ctx, readingContext(then), empireId) ? 0 : gain(then) + card
    }
    case 'move':
      return (1 + WEIGHTS.bold) * gain(inOrder(bestWay(ctx, me, ev, empireId, action, (by) => planMoves(begun, me, by, true), (x) => regrouped(begun, me, x)).state, me, ev)) + card
    case 'civilise': {
      const plan = bestWay(ctx, me, ev, empireId, action, (by) => faithful(begun, me, empireId, planCivilise(begun, me, by, true)), (x) => [...secular(begun, me, empireId, x), ...ruled(begun, me, empireId, x)])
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
