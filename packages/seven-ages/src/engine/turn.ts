// The turn sequence (01.001-02.013, 10.001-12.002):
//
//   (Option 5 marker draft) → everyone places action markers in secret →
//   (Option 9 cadence markers) → for each of the 7 actions, in order, each
//   player from the First player clockwise flips the markers they want for
//   that action and carries it out → Free progress → Harvest glory (buy,
//   score, Option 15 hocking) → game end check → pass the turn marker.
//
// Flipping is where a marker becomes an action: a Wild card names its action
// (01.005); Forum may turn it into a pass (02.011); Heresy into a Vote
// (02.013); "before action" powers run first (02.005-02.010).

import { ageOf, END_GLORY, GLORY_COST, GLORY_COST_RENAISSANCE, HOCK_PRICE, isDark, LAST_LEVEL } from '../data/progress.ts'
import type { ActionKind, ActionMarker, Empire, EmpireId, MarkerFace, PlayerId, Step, WindowMoment } from '../types.ts'
import { chronicle, fail, newId, nextPlayer, playerName, playerOrder, power, say, type Ctx } from './context.ts'
import { waitForAnswers } from './artefactChoices.ts'
import { beginCivilise } from './civilise.ts'
import { beginDestiny } from './destiny.ts'
import { harvestScoring } from './harvest.ts'
import { beginManoeuvre, holyWarIdlePenalty } from './manoeuvre.ts'
import { availablePreActions } from './powers.ts'
import { beginProduction } from './production.ts'
import { involvedInAction, openWindow } from './windows.ts'
import { addGlory, addMoney, cardOf, drawCheck, empireGlory, empiresOf, hasEffect, hasLeaderIn, leaderTypeCount, leadersOf, religionsOf, setLevel, tradeNumber, unitsIn, ix } from './query.ts'
import { withLateBorders } from './map.ts'
import { closePrompt, openPrompt } from './setup.ts'
import { beginStart, resumeChosenStart, resumeStartPicked } from './start.ts'
import { beginTrade, resumeTrade, takeTradeCardsBack } from './trade.ts'
import { adjacentDiscardGlory, discardEmpire, endOfAction, trimKingdoms } from './upkeep.ts'
import { marriageActionEnds } from './marriage.ts'

export const ACTIONS: ActionKind[] = ['start', 'production', 'trade', 'manoeuvre', 'destiny', 'civilise', 'discard']
export const MARKER_SET: MarkerFace[] = [...ACTIONS, 'wild']

export const ACTION_LABEL: Record<ActionKind, string> = {
  start: 'Start empire',
  production: 'Production',
  trade: 'Trade and progress',
  manoeuvre: 'Manoeuvre',
  destiny: 'Destiny',
  civilise: 'Civilise',
  discard: 'Discard empire',
}

/** Your maximum empires: the room's own cap if it set one, else empires in the game ÷ players, rounded up (01.002). */
export function maxEmpires(ctx: Ctx): number {
  if (ctx.opts.maxEmpires > 0) return ctx.opts.maxEmpires
  return Math.ceil((ctx.opts.colours * 3) / Math.max(1, ctx.seats.length))
}

function deluxe(ctx: Ctx): boolean {
  return ctx.opts.colours >= 7
}

/** Option 5: how many spare marker sets go round (0, 1 or 2), or 'double' when everyone plays with two full sets (01.006, rules issue #1). */
export function enhancedSets(ctx: Ctx): 0 | 1 | 2 | 'double' {
  if (!ctx.opts.enhancedPlay) return 0
  const n = ctx.seats.length
  if (deluxe(ctx)) return n === 6 ? 1 : n >= 4 && n <= 5 ? 2 : n < 4 ? 'double' : 0
  return n === 4 ? 1 : n === 3 ? 2 : n < 3 ? 'double' : 0
}

/** The marker faces a player has this turn. */
export function markerFaces(ctx: Ctx, player: PlayerId): MarkerFace[] {
  const sets = enhancedSets(ctx) === 'double' ? 2 : 1
  const faces: MarkerFace[] = []
  for (let i = 0; i < sets; i++) faces.push(...MARKER_SET)
  return [...faces, ...ctx.g.players[player].extraMarkers]
}

export function nonEmpireAllowance(ctx: Ctx, player: PlayerId): number {
  const empires = empiresOf(ctx, player).length
  const max = maxEmpires(ctx)
  // Vibrant Dynasty (c30, rules version 12): one more marker not in front of an empire this turn.
  const tc = ctx.g.turnCards
  const vibrant = tc?.turn === ctx.g.turn ? (tc.vibrant ?? []).filter((p) => p === player).length : 0
  if (ctx.opts.enhancedPlay && empires <= max - 2) return 2 + vibrant
  return (empires < max ? 1 : 0) + vibrant
}

// ---------------------------------------------------------------- turn start

export function beginTurn(ctx: Ctx): void {
  const g = ctx.g
  g.turn += 1
  // A room started before rules versions 16 and 18 can take on their Start empire timing from a turn on (option `startChoiceFromTurn`, Lior's game, 19 Dec 2026).
  if (ctx.opts.startChoiceFromTurn && g.turn >= ctx.opts.startChoiceFromTurn) {
    g.chosenStart = true
    g.starAfterChoice = true
  }
  // A room started before rules version 20 can take on the kingdom limit from a turn on (option `kingdomPoolFromTurn`, Lior's game, 20 Dec 2026).
  if (ctx.opts.kingdomPoolFromTurn && g.turn >= ctx.opts.kingdomPoolFromTurn && !g.kingdomPool) {
    g.kingdomPool = true
    trimKingdoms(ctx)
  }
  // A room started before rules version 22 can take on Crack Trader's timing from a turn on (option `crackTraderFromTurn`, Lior's game, 20 Dec 2026).
  if (ctx.opts.crackTraderFromTurn && g.turn >= ctx.opts.crackTraderFromTurn) g.crackTraderAtTrade = true
  // A room started before rules version 23 can take on committing a lone last unit automatically from a turn on (option `loneCommitFromTurn`, Lior's game, 21 Dec 2026).
  if (ctx.opts.loneCommitFromTurn && g.turn >= ctx.opts.loneCommitFromTurn) g.loneCommit = true
  // A room started before rules versions 15 and 24 can take on asking for cards only when they matter, and leaving nothing over, from a turn on (options `tighterAsksFromTurn` and `tidyEndsFromTurn`, Lior's game, 22 Dec 2026).
  if (ctx.opts.tighterAsksFromTurn && g.turn >= ctx.opts.tighterAsksFromTurn) g.tighterAsks = true
  if (ctx.opts.tidyEndsFromTurn && g.turn >= ctx.opts.tidyEndsFromTurn) g.tidyEnds = true
  // The same for a room started before rules version 25: battle cards counting in full in a quick conflict (option `exactCardsFromTurn`).
  if (ctx.opts.exactCardsFromTurn && g.turn >= ctx.opts.exactCardsFromTurn) g.exactCards = true
  // A room started before rules version 26 can take on the Pillars of Hercules–Western Mediterranean border from a turn on (option `westMedBorderFromTurn`, for Lior's game, 22 Dec 2026).
  if (ctx.opts.westMedBorderFromTurn && g.turn >= ctx.opts.westMedBorderFromTurn) g.map = withLateBorders(g.map, 26, 26)
  // A room started before rules version 27 can take on halving the front value in the conflict disorder bonus from a turn on (option `halvedDisorderFromTurn`, Lior's game, 23 Dec 2026).
  if (ctx.opts.halvedDisorderFromTurn && g.turn >= ctx.opts.halvedDisorderFromTurn) g.halvedDisorder = true
  g.markers = []
  g.cadence = null
  for (const p of Object.values(g.players)) p.extraMarkers = []
  chronicle(ctx, { kind: 'turn', when: 'turn', text: `Turn ${g.turn} begins; ${playerName(ctx, g.firstPlayer)} holds the turn marker.` })
  // Rules version 12 (hotseat): cards played at the start of a turn (Oy! It’s MY go!, Vibrant Dynasty), by any player (./windows.ts).
  if (openWindow(ctx, 'turnStart', null, null, playerOrder(ctx))) {
    // Meanwhile the turn stands at marker placement, nobody placing yet.
    g.step = { kind: 'markers', prompt: openPrompt(ctx), waiting: [] }
    return
  }
  markerPhase(ctx)
}

/** After the start of a turn: the draft (option 5) or marker placement. */
function markerPhase(ctx: Ctx): void {
  const g = ctx.g
  // After a turn-start window: placement was waiting on nobody.
  const held = g.step.kind === 'markers' && g.step.waiting.length === 0 ? g.step.prompt : null
  if (held !== null) closePrompt(ctx, held)
  const sets = enhancedSets(ctx)
  if (sets === 1 || sets === 2) {
    const pool: MarkerFace[] = []
    for (let i = 0; i < sets; i++) pool.push(...MARKER_SET)
    g.step = { kind: 'draft', player: g.firstPlayer, pool, rounds: sets }
    return
  }
  startMarkerPlacement(ctx)
}

/** Option 5 draft (01.006): each player secretly keeps one spare marker and passes the rest left. */
export function draftMarker(ctx: Ctx, player: PlayerId, face: MarkerFace): void {
  const g = ctx.g
  const step = g.step
  if (step.kind !== 'draft' || step.player !== player) fail('It is not your turn to draft a marker.')
  const i = step.pool.indexOf(face)
  if (i < 0) fail('That marker is not in the pool.')
  const pool = [...step.pool]
  pool.splice(i, 1)
  g.players[player].extraMarkers.push(face)
  const next = nextPlayer(ctx, player)
  const roundDone = next === g.firstPlayer
  const rounds = roundDone ? step.rounds - 1 : step.rounds
  if (rounds <= 0 || pool.length === 0) {
    startMarkerPlacement(ctx)
    return
  }
  g.step = { kind: 'draft', player: next, pool, rounds }
}

function startMarkerPlacement(ctx: Ctx): void {
  ctx.g.step = { kind: 'markers', prompt: openPrompt(ctx), waiting: [...ctx.seats] }
}

/** 01.001-01.007: one marker on each empire, plus the non-empire marker(s). Secret until flipped. */
export function placeMarkers(ctx: Ctx, player: PlayerId, prompt: number, placements: { empireId: EmpireId | null; face: MarkerFace; plan?: ActionKind }[]): void {
  const g = ctx.g
  const step = g.step
  if (step.kind !== 'markers' || !step.waiting.includes(player)) fail('You have no markers to place now.')
  if (prompt !== step.prompt) fail('Those markers were for an earlier turn.')
  const mine = empiresOf(ctx, player).map((e) => e.id)
  const onEmpires = placements.filter((p) => p.empireId !== null)
  const loose = placements.filter((p) => p.empireId === null)
  for (const id of mine) if (onEmpires.filter((p) => p.empireId === id).length !== 1) fail(`Place exactly one marker on ${g.empires[id].name}.`)
  if (onEmpires.some((p) => !mine.includes(p.empireId!))) fail('You may only place markers on your own empires.')
  if (loose.length > nonEmpireAllowance(ctx, player)) fail(nonEmpireAllowance(ctx, player) === 0 ? 'You already have your maximum number of empires: no marker in front of you (01.003).' : `You may place at most ${nonEmpireAllowance(ctx, player)} marker(s) in front of you.`)
  const left = [...markerFaces(ctx, player)]
  for (const p of placements) {
    const i = left.indexOf(p.face)
    if (i < 0) fail(`You don't have a spare ${p.face} marker.`)
    left.splice(i, 1)
    if (p.plan !== undefined && (p.face !== 'wild' || !ACTIONS.includes(p.plan))) fail('Only a Wild card can be set to an action.')
  }
  // Vibrant Dynasty (c30): its extra marker can't be Start empire beyond the maximum of empires.
  const base = nonEmpireAllowance(ctx, player) - (g.turnCards?.turn === g.turn ? (g.turnCards.vibrant ?? []).filter((p) => p === player).length : 0)
  if (loose.length > base && loose.filter((p) => p.face === 'start').length > base && empiresOf(ctx, player).length + loose.filter((p) => p.face === 'start').length > maxEmpires(ctx)) fail('Vibrant Dynasty’s extra marker can’t start an empire beyond your maximum.')
  // Bribed Minister (c131): placing again replaces the player's markers.
  g.markers = g.markers.filter((m) => m.owner !== player || m.flipped)
  for (const p of placements) {
    g.markers.push({ id: newId(ctx, 'm'), owner: player, face: p.face, empireId: p.empireId, flipped: false, usedAs: null, ...(p.plan ? { plan: p.plan } : {}) })
  }
  step.waiting = step.waiting.filter((p) => p !== player)
  if (step.waiting.length) return
  afterMarkers(ctx)
}

/**
 * Every marker is placed. Rules version 12 (hotseat): cards played once all
 * markers are down (Slept in, Time Wrinkle, Side Kick, Bribed Minister...)
 * are offered once a turn, to every player (./windows.ts).
 */
export function afterMarkers(ctx: Ctx): void {
  const g = ctx.g
  const tc = g.moreReactions ? (g.turnCards?.turn === g.turn ? g.turnCards : (g.turnCards = { turn: g.turn })) : null
  if (tc && !tc.offered) {
    tc.offered = true
    if (openWindow(ctx, 'markersPlaced', null, null, playerOrder(ctx))) return
  }
  // Bribed Minister (c131): the player places their markers again, having seen another player's.
  if (tc?.bribed && !tc.bribed.placed) {
    const player = tc.bribed.player
    tc.bribed.placed = true
    g.step = { kind: 'markers', prompt: (g.step as { prompt?: number }).prompt ?? openPrompt(ctx), waiting: [player] }
    return
  }
  // The prompt stays open (markers stay secret) until the turn ends.
  if (ctx.opts.cadencedProgress) {
    g.step = { kind: 'cadence', player: g.firstPlayer }
    return
  }
  startAction(ctx, 'start')
}

/** Option 9 (01.008): the First player puts 3 cadence markers face-down. */
export function placeCadence(ctx: Ctx, player: PlayerId, noProgress: MarkerFace, neg: MarkerFace, high: MarkerFace): void {
  const step = ctx.g.step
  if (step.kind !== 'cadence' || step.player !== player) fail('It is not your turn to place cadence markers.')
  const all = [noProgress, neg, high]
  if (new Set(all).size !== 3 || all.some((f) => !ACTIONS.includes(f as ActionKind))) fail('Place three different action cadence markers.')
  ctx.g.cadence = { noProgress, noProgressIfTradeNeg: neg, extraIfTradeHigh: high }
  startAction(ctx, 'start')
}

// ---------------------------------------------------------------- actions

function startAction(ctx: Ctx, action: ActionKind): void {
  ctx.g.step = { kind: 'flip', action, player: ctx.g.firstPlayer, passed: [] }
  advanceFlip(ctx)
}

/** Unflipped markers a player could flip now for `action` (a Wild card set to another action is not one). */
export function candidates(ctx: Ctx, player: PlayerId, action: ActionKind): ActionMarker[] {
  return ctx.g.markers.filter((m) => m.owner === player && !m.flipped && (m.face === action || (m.face === 'wild' && (!m.plan || m.plan === action))))
}

/**
 * Say what a face-down Wild card really is, or clear it (null: ask at every
 * action again). Any time it is face-down: a player whose go it is and who
 * now has nothing to flip moves on, as they would have been skipped.
 */
export function setWildPlan(ctx: Ctx, player: PlayerId, markerId: string, plan: ActionKind | null): void {
  const m = ctx.g.markers.find((x) => x.id === markerId)
  if (!m || m.owner !== player || m.flipped || m.face !== 'wild') fail('That is not one of your face-down Wild cards.')
  if (plan !== null && !ACTIONS.includes(plan)) fail('A Wild card can only be set to one of the actions.')
  if (plan) m.plan = plan
  else delete m.plan
  if (ctx.g.step.kind === 'flip') advanceFlip(ctx)
}

export function plusGoAvailable(ctx: Ctx, player: PlayerId): boolean {
  const last = ctx.g.lastActed
  if (!last || last.player !== player || last.turn !== ctx.g.turn) return false
  const e = ctx.g.empires[last.empireId]
  return Boolean(e && e.plusGo > 0 && e.plusGoUsedTurn !== ctx.g.turn && hasEffect(ctx, e.id, 'forum'))
}

/**
 * Settle whose go it is: skip players with nothing to flip for this action
 * (02.004) and move on to the next action when everyone is done. Only public
 * facts decide a skip: whether a player still holds a face-down marker of
 * this action — which the physical game shows too, as nobody flips one.
 * The one exception is the owner's own Wild plan (WILD_PLAN, `marker.plan`):
 * a Wild marker planned as another action is skipped here as if its owner
 * passed, which the others see as exactly that, a pass.
 */
export function advanceFlip(ctx: Ctx): void {
  const g = ctx.g
  for (let guard = 0; guard < 200; guard++) {
    const step = g.step
    if (step.kind !== 'flip') return
    const order = playerOrder(ctx)
    const remaining = order.filter((p) => !step.passed.includes(p))
    if (remaining.length === 0 && timeWrinkle(ctx, step.action)) {
      g.step = { kind: 'flip', action: step.action, player: g.firstPlayer, passed: [] }
      continue
    }
    if (remaining.length === 0) {
      const i = ACTIONS.indexOf(step.action)
      if (step.action === 'manoeuvre') holyWarIdlePenalty(ctx)
      if (i + 1 < ACTIONS.length) {
        g.step = { kind: 'flip', action: ACTIONS[i + 1], player: g.firstPlayer, passed: [] }
        continue
      }
      endOfTurn(ctx)
      return
    }
    if (step.passed.includes(step.player) || !remaining.includes(step.player)) {
      step.player = remaining.find((p) => order.indexOf(p) > order.indexOf(step.player)) ?? remaining[0]
    }
    if (candidates(ctx, step.player, step.action).length > 0 || plusGoAvailable(ctx, step.player)) return
    step.passed.push(step.player)
  }
}

/**
 * Time Wrinkle (c71, rules version 12): once every empire has done the
 * revealed marker's action, each empire whose marker it was may do it a
 * second time: a fresh marker of that action is put on it (on a Wild card,
 * the action that marker was used for). Returns whether any was.
 */
function timeWrinkle(ctx: Ctx, action: ActionKind): boolean {
  const g = ctx.g
  const tc = g.turnCards?.turn === g.turn ? g.turnCards : null
  let again = false
  for (const w of tc?.wrinkle ?? []) {
    if (w.done.includes(action)) continue
    const twice = g.markers.filter((m) => m.flipped && m.face === w.face && m.usedAs === action && !m.id.startsWith('wr'))
    if (!twice.length) continue
    w.done.push(action)
    for (const m of twice) g.markers.push({ id: `wr${newId(ctx, 'm')}`, owner: m.owner, face: action, empireId: m.empireId, flipped: false, usedAs: null })
    say(ctx, `Time Wrinkle: ${twice.length} marker${twice.length > 1 ? 's' : ''} may ${ACTION_LABEL[action]} a second time.`)
    again = true
  }
  return again
}

export function passAction(ctx: Ctx, player: PlayerId): void {
  const step = ctx.g.step
  if (step.kind !== 'flip' || step.player !== player) fail('It is not your turn.')
  step.passed.push(player)
  ctx.g.lastActed = null
  advanceFlip(ctx)
}

/** Flip a marker for the current action (02.002). */
export function flip(ctx: Ctx, player: PlayerId, markerId: string, as: ActionKind | undefined, forumPass: boolean): void {
  const g = ctx.g
  const step = g.step
  if (step.kind !== 'flip' || step.player !== player) fail('It is not your turn to flip a marker.')
  const marker = g.markers.find((m) => m.id === markerId)
  if (!marker || marker.owner !== player || marker.flipped) fail('That marker is not yours to flip.')
  const action = step.action
  if (marker.face !== action && marker.face !== 'wild') fail(`That marker is not a ${ACTION_LABEL[action]} marker.`)
  if (marker.face === 'wild' && as !== undefined && as !== action) fail(`A Wild card flipped now becomes ${ACTION_LABEL[action]}.`)
  if (marker.face === 'wild' && marker.plan && marker.plan !== action) fail(`That Wild card is set to ${ACTION_LABEL[marker.plan]}.`)
  marker.flipped = true
  marker.usedAs = action
  g.flipMemory = { action, passed: [...step.passed] }
  const e = marker.empireId ? g.empires[marker.empireId] : null
  if (marker.face === 'wild' && e) e.usedWildTurn = g.turn
  g.lastActed = null
  // Forum (02.011): turn the action into a pass and bank a '+1 go'.
  if (forumPass) {
    if (!e || !hasEffect(ctx, e.id, 'forum')) fail('Only an empire with a Forum may pass for a +1 go.')
    marker.usedAs = 'pass'
    e.plusGo += 1
    power(ctx, 'forum', { text: `The ${e.name} pass this action and bank a +1 go (Forum).`, players: [player], empires: [e.id], data: { use: 'bank' } })
    advanceFlip(ctx)
    return
  }
  if (e && heresyApplies(ctx, e)) {
    marker.usedAs = 'vote'
    startHeresyVote(ctx, marker, e)
    return
  }
  say(ctx, `${playerName(ctx, player)} flips ${ACTION_LABEL[action]}${e ? ` for ${e.name}` : ' (no empire)'}${marker.face === 'wild' ? ' (Wild card)' : ''}.`)
  // The chronicler narrates every empire's chosen action, quiet ones too (chronicleGuide.ts).
  if (e) chronicle(ctx, { kind: 'action', text: `The ${e.name} turn to ${ACTION_LABEL[action]}.`, players: [player], empires: [e.id], data: { action } })
  if (e) ctx.g.lastEvents.pop() // already said above
  beforeAction(ctx, marker, action)
}

/** Forum's '+1 go' (02.012): a second, different action straight after this one. */
export function takePlusGo(ctx: Ctx, player: PlayerId, as: ActionKind, empireId: EmpireId): void {
  const g = ctx.g
  const step = g.step
  if (step.kind !== 'flip' || step.player !== player || !plusGoAvailable(ctx, player)) fail('You have no +1 go to spend now.')
  const last = g.lastActed!
  if (last.empireId !== empireId) fail('Spend the +1 go on the empire that just acted.')
  if (as === last.action) fail('The second action must differ from the first.')
  const e = g.empires[empireId]
  g.flipMemory = { action: step.action, passed: [...step.passed] }
  e.plusGo -= 1
  e.plusGoUsedTurn = g.turn
  const marker: ActionMarker = { id: newId(ctx, 'go'), owner: player, face: as, empireId, flipped: true, usedAs: as }
  g.markers.push(marker)
  power(ctx, 'forum', { text: `The ${e.name} spend a +1 go (Forum) on ${ACTION_LABEL[as]}.`, players: [player], empires: [empireId], data: { use: 'spend', action: as } })
  beforeAction(ctx, marker, as)
}

/** "Before action" powers, then the action itself. */
export function beforeAction(ctx: Ctx, marker: ActionMarker, action: ActionKind): void {
  const e = marker.empireId ? ctx.g.empires[marker.empireId] : null
  if (e && hasEffect(ctx, e.id, 'marsLanding')) {
    empireGlory(ctx, e, 1, 'Mars landing')
    power(ctx, 'marsLanding', { text: `The Mars landing brings the ${e.name} 1 glory as they act.`, players: [e.owner], empires: [e.id] })
  }
  if (e && availablePreActions(ctx, e, []).length > 0) {
    ctx.g.step = { kind: 'preAction', marker: marker.id, action, player: marker.owner, used: [] }
    return
  }
  runAction(ctx, marker, action)
}

export function runAction(ctx: Ctx, marker: ActionMarker, action: ActionKind, windowDone = false): void {
  const g = ctx.g
  const e = marker.empireId ? g.empires[marker.empireId] ?? null : null
  // Rules version 12 (hotseat): the involved players may play a card at the start of a Production, Manoeuvre or Trade (./windows.ts).
  const moment = START_WINDOW[action]
  // Destiny and Start empire (rules version 12) too; a marker with no empire involves every player.
  // Rules version 28: the trader isn't asked before a Trade; they play their trade cards while choosing the partner (events.ts eventMoment, RULES.md AMBIG-40).
  // Rules version 32: nor is anyone before their own Production, Manoeuvre or Destiny (AMBIG-44).
  const planner = (g.tradeCardsAtPartner && action === 'trade') || (g.cardsInPlan && (action === 'production' || action === 'manoeuvre' || action === 'destiny')) ? marker.owner : null
  const involved = (e ? involvedInAction(ctx, e) : playerOrder(ctx)).filter((p) => p !== planner)
  if (!windowDone && moment && (e || action === 'start' || action === 'destiny') && openWindow(ctx, moment, marker, e, involved, planner)) return
  // A marker on an empire acts only for that empire (01.004); on a discarded empire only Destiny and Civilise's cards still do something (02.003).
  switch (action) {
    case 'start':
      if (marker.empireId !== null) {
        say(ctx, 'Start empire on an existing empire does nothing (01.004).')
        return finishMarker(ctx, marker)
      }
      return beginStart(ctx, marker)
    case 'production':
      return e ? beginProduction(ctx, marker, e) : finishMarker(ctx, marker)
    case 'trade':
      return e ? beginTrade(ctx, marker, e) : finishMarker(ctx, marker)
    case 'manoeuvre':
      return e ? beginManoeuvre(ctx, marker, e) : finishMarker(ctx, marker)
    case 'destiny':
      return beginDestiny(ctx, marker)
    case 'civilise':
      return beginCivilise(ctx, marker, e)
    case 'discard': {
      if (e) {
        adjacentDiscardGlory(ctx, e)
        discardEmpire(ctx, e, 'discarded by its player')
      }
      // Phoenix (c78, rules version 12): the owner may start another empire at once.
      const tc = g.turnCards?.turn === g.turn ? g.turnCards : null
      const phoenix = tc?.markerEffects?.find((x) => x.marker === marker.id && x.effect === 'phoenix')
      if (phoenix) {
        tc!.markerEffects = tc!.markerEffects!.filter((x) => x !== phoenix)
        return beginStart(ctx, marker)
      }
      return finishMarker(ctx, marker)
    }
  }
}

const START_WINDOW: Partial<Record<ActionKind, WindowMoment>> = { production: 'productionStart', manoeuvre: 'manoeuvreStart', trade: 'tradeStart', destiny: 'destinyStart', start: 'startStart', discard: 'discard' }

/** A window has closed (everyone passed): carry on with what it interrupted. */
export function resumeWindow(ctx: Ctx, w: NonNullable<Ctx['g']['window']>): void {
  if (w.moment === 'freeProgress') {
    freeProgress(ctx, ctx.g.cadenceBonus ?? {})
    return startHarvest(ctx)
  }
  if (w.moment === 'harvest') return startHarvest(ctx, true)
  if (w.moment === 'turnStart') return markerPhase(ctx)
  if (w.moment === 'tradeBegun') return resumeTrade(ctx)
  if (w.moment === 'markersPlaced') return afterMarkers(ctx)
  if (w.moment === 'startPicked') return resumeStartPicked(ctx)
  if (w.moment === 'startChosen') return resumeChosenStart(ctx, w.marker, w.empireId)
  if (w.moment === 'actionEnd') {
    const m = ctx.g.markers.find((x) => x.id === w.marker)
    if (m) return finishMarker(ctx, m, true)
    return
  }
  const marker = ctx.g.markers.find((m) => m.id === w.marker)
  if (!marker) return
  const action = (Object.keys(START_WINDOW) as ActionKind[]).find((a) => START_WINDOW[a] === w.moment)
  if (action) runAction(ctx, marker, action, true)
}

/** A marker's action is over: end-of-action checks, then back to flipping. */
export function finishMarker(ctx: Ctx, marker: ActionMarker, windowDone = false): void {
  const g = ctx.g
  // What an artefact asks in this action is answered before it ends (rules version 46).
  if (waitForAnswers(ctx, { kind: 'finish', marker: marker.id })) return
  // Rules version 12 (hotseat): cards played on an empire finishing its action (Rare Conjunction, Vitesse!).
  const acted = marker.empireId ? g.empires[marker.empireId] : null
  if (!windowDone && acted && ACTIONS.includes(marker.usedAs as ActionKind) && marker.usedAs !== 'discard' && openWindow(ctx, 'actionEnd', marker, acted, involvedInAction(ctx, acted))) return
  endOfAction(ctx)
  marriageActionEnds(ctx, marker.empireId, marker.id)
  if (g.ended && g.step.kind !== 'gameOver') return finishGame(ctx)
  const again = g.turnCards?.turn === g.turn ? g.turnCards.again : undefined
  if (again && again.marker === marker.id && acted && g.empires[acted.id]) {
    delete g.turnCards!.again
    const extra: ActionMarker = { id: newId(ctx, 'again'), owner: marker.owner, face: again.action, empireId: acted.id, flipped: true, usedAs: again.action }
    g.markers.push(extra)
    say(ctx, `The ${acted.name} act again: ${ACTION_LABEL[again.action]}.`)
    return beforeAction(ctx, extra, again.action)
  }
  const action = marker.usedAs as ActionKind
  if (marker.empireId && g.empires[marker.empireId] && ACTIONS.includes(action)) {
    g.lastActed = { player: marker.owner, empireId: marker.empireId, action, turn: g.turn }
  } else g.lastActed = null
  const memory = g.flipMemory ?? { action: 'start' as ActionKind, passed: [] }
  const step = { kind: 'flip' as const, action: memory.action, player: marker.owner, passed: [...memory.passed] }
  // Option 5 (06.078): in Manoeuvre, players take one marker each in turn.
  if (ctx.opts.enhancedPlay && step.action === 'manoeuvre') step.player = nextPlayer(ctx, marker.owner)
  g.step = step
  advanceFlip(ctx)
}

// ---------------------------------------------------------------- Heresy (option 16, 02.013)

export function heresyApplies(ctx: Ctx, e: Empire): boolean {
  if (!ctx.opts.artefactEffects) return false
  const religion = religionsOf(e)[0]
  if (!religion || hasEffect(ctx, e.id, 'socialism')) return false
  return Object.values(ctx.g.empires).some((x) => x.heresy && religionsOf(x)[0] === religion)
}

function startHeresyVote(ctx: Ctx, marker: ActionMarker, e: Empire): void {
  // The card is picked when the vote is called; the active empire then proposes how to share the losses.
  const pick = drawCheck(ctx)
  ctx.g.step = { kind: 'heresyVote', marker: marker.id, player: marker.owner, prompt: openPrompt(ctx), pick, proposal: null, votes: {}, waiting: [marker.owner] }
  const settled = pick === 0 && ctx.g.zeroHeresyPasses
  const toll = settled ? 'the card drawn is a 0, so it passes at once and nobody loses a level' : `the faithful of ${religionsOf(e)[0] ?? 'their faith'} must lose ${pick} level${pick === 1 ? '' : 's'} between them`
  chronicle(ctx, { kind: 'heresy', text: `Heresy! The ${e.name}’ action becomes a Vote; ${toll}.`, players: [marker.owner], empires: [e.id], data: { pick } })
  passZeroHeresy(ctx)
}

/** Rules version 30: a Heresy vote on a card of 0 has nothing to share out, so it passes without asking (RULES.md AMBIG-42). */
export function passZeroHeresy(ctx: Ctx): void {
  const step = ctx.g.step
  if (!ctx.g.zeroHeresyPasses || step.kind !== 'heresyVote' || step.pick !== 0) return
  const empireId = ctx.g.markers.find((m) => m.id === step.marker)!.empireId!
  step.proposal = { [empireId]: 0 }
  step.votes = { [step.player]: true }
  step.waiting = []
  countHeresyVotes(ctx, step)
}

export function heresyEmpires(ctx: Ctx, e: Empire): Empire[] {
  const religion = religionsOf(e)[0]
  return Object.values(ctx.g.empires).filter((x) => religionsOf(x)[0] === religion && !hasEffect(ctx, x.id, 'socialism'))
}

export function heresyPropose(ctx: Ctx, player: PlayerId, removeWithLeader: boolean, proposal: Record<EmpireId, number> | undefined): void {
  const g = ctx.g
  const step = g.step
  if (step.kind !== 'heresyVote' || step.player !== player || step.proposal) fail('There is no heresy vote for you to call.')
  const marker = g.markers.find((m) => m.id === step.marker)!
  const e = g.empires[marker.empireId!]
  const affected = heresyEmpires(ctx, e)
  if (removeWithLeader) {
    if (!leadersOf(ctx, e.id).some((l) => l.types.includes('religious'))) fail('Only an empire with a Religious leader may simply remove the Heresy.')
    clearHeresy(ctx, e)
    closePrompt(ctx, step.prompt)
    return finishMarker(ctx, marker)
  }
  const pick = step.pick
  const p = proposal ?? {}
  const total = Object.values(p).reduce((a, b) => a + b, 0)
  if (total !== pick) fail(`The card drawn is a ${pick}: propose exactly ${pick} level${pick === 1 ? '' : 's'} of losses.`)
  for (const id of Object.keys(p)) if (!affected.some((x) => x.id === id)) fail('Only empires of the heretical religion can lose levels.')
  step.proposal = p
  const voters = pick === 0 ? [player] : [...new Set(affected.filter((x) => (p[x.id] ?? 0) > 0).map((x) => x.owner))]
  step.waiting = voters
  step.votes = {}
  say(ctx, `${playerName(ctx, player)} proposes how the faithful should atone for ${pick} level${pick === 1 ? '' : 's'}.`)
}

export function heresyVote(ctx: Ctx, player: PlayerId, prompt: number, yes: boolean): void {
  const g = ctx.g
  const step = g.step
  if (step.kind !== 'heresyVote' || step.prompt !== prompt || !step.proposal || !step.waiting.includes(player)) fail('There is no vote for you now.')
  step.votes[player] = yes
  step.waiting = step.waiting.filter((p) => p !== player)
  if (step.waiting.length) return
  countHeresyVotes(ctx, step)
}

function countHeresyVotes(ctx: Ctx, step: Extract<Step, { kind: 'heresyVote' }>): void {
  const g = ctx.g
  const marker = g.markers.find((m) => m.id === step.marker)!
  const e = g.empires[marker.empireId!]
  // Each empire that would lose levels gets one vote per level (0 levels: only the active empire votes).
  let yesVotes = 0
  let allVotes = 0
  const proposal = step.proposal!
  const total = Object.values(proposal).reduce((a, b) => a + b, 0)
  if (total === 0) {
    allVotes = 1
    yesVotes = step.votes[marker.owner] ? 1 : 0
  } else {
    for (const [id, n] of Object.entries(proposal)) {
      const owner = g.empires[id]?.owner
      if (!owner || n <= 0) continue
      allVotes += n
      if (step.votes[owner]) yesVotes += n
    }
  }
  closePrompt(ctx, step.prompt)
  if (yesVotes * 2 > allVotes) {
    for (const [id, n] of Object.entries(proposal)) {
      const x = g.empires[id]
      if (x && n > 0) setLevel(ctx, x, x.level - n, 'atoning for heresy')
    }
    clearHeresy(ctx, e)
    for (const x of heresyEmpires(ctx, e)) if (x.religiousStrife) {
      x.religiousStrife = false
      x.cardArtefacts = x.cardArtefacts.filter((a) => a !== 'religiousStrife')
    }
    chronicle(ctx, { kind: 'heresyResolved', text: `The faithful of ${religionsOf(e)[0]} settle the heresy.`, empires: Object.keys(proposal) })
  } else {
    chronicle(ctx, { kind: 'heresyFails', text: `The vote fails; the heresy among the faithful of ${religionsOf(e)[0] ?? 'their faith'} festers.`, empires: [e.id] })
  }
  finishMarker(ctx, marker)
}

function clearHeresy(ctx: Ctx, e: Empire): void {
  const religion = religionsOf(e)[0]
  for (const x of Object.values(ctx.g.empires)) {
    if (x.heresy && religionsOf(x)[0] === religion) {
      x.heresy = false
      x.cardArtefacts = x.cardArtefacts.filter((a) => a !== 'heresy')
    }
  }
  say(ctx, 'The heresy is ended.')
}

// ---------------------------------------------------------------- end of turn

function endOfTurn(ctx: Ctx): void {
  const g = ctx.g
  // Markers are all face-up now.
  for (const prompt of [...g.openPrompts]) closePrompt(ctx, prompt)
  if (ctx.opts.cadencedProgress && g.cadence) {
    const owed = cadenceBonusOwed(ctx)
    if (owed.length) {
      g.step = { kind: 'cadenceChoice', player: owed[0] }
      return
    }
  }
  progressThenHarvest(ctx, {})
}

/** Free progress, then Harvest glory; from rules version 12 (hotseat) every player may first play a Free progress card (./windows.ts). */
function progressThenHarvest(ctx: Ctx, bonus: Record<PlayerId, EmpireId>): void {
  if (openWindow(ctx, 'freeProgress', null, null, playerOrder(ctx))) return
  freeProgress(ctx, bonus)
  startHarvest(ctx)
}

/** Option 9 (10.004 b): players whose discarded empire met (a) choose one empire for +1. */
function cadenceBonusOwed(ctx: Ctx): PlayerId[] {
  const g = ctx.g
  const owed: PlayerId[] = []
  for (const m of g.markers) {
    if (!m.empireId || g.empires[m.empireId]) continue
    const fallen = g.fallen.find((f) => f.id === m.empireId)
    if (!fallen || !g.cadence) continue
    const met = m.usedAs === g.cadence.extraIfTradeHigh && tradeNumber(ctx, fallen) >= 2
    if (met && empiresOf(ctx, m.owner).length && !owed.includes(m.owner)) owed.push(m.owner)
  }
  return owed.filter((p) => !(g.cadenceBonus ?? {})[p])
}

export function cadenceBonus(ctx: Ctx, player: PlayerId, empireId: EmpireId): void {
  const g = ctx.g
  if (g.step.kind !== 'cadenceChoice' || g.step.player !== player) fail('You have no cadence bonus to place.')
  if (g.empires[empireId]?.owner !== player) fail('Choose one of your own empires.')
  g.cadenceBonus = { ...(g.cadenceBonus ?? {}), [player]: empireId }
  const owed = cadenceBonusOwed(ctx)
  if (owed.length) {
    g.step = { kind: 'cadenceChoice', player: owed[0] }
    return
  }
  progressThenHarvest(ctx, g.cadenceBonus)
}

/** The marker of a Forum's +1 go (takePlusGo): not one the player placed, so Cadenced progress doesn't count it (rules version 46). */
function plusGoMarker(m: ActionMarker): boolean {
  return /^go\d/.test(m.id)
}

/** Free progress (10.001-10.005). */
function freeProgress(ctx: Ctx, bonus: Record<PlayerId, EmpireId>): void {
  const g = ctx.g
  if (ctx.opts.artefactEffects && g.worldWar !== null) {
    say(ctx, 'No free progress while the world war rages (10.005).')
    return
  }
  // Cards played on this Free progress (rules version 12): Rip Van Winkle, Enlightenment, Fundamentalism, Eureka!.
  const mods = g.progressMods?.turn === g.turn ? g.progressMods : null
  if (mods?.none) {
    say(ctx, 'No free progress this turn (Rip Van Winkle).')
    g.cadenceBonus = null
    return
  }
  for (const e of Object.values(g.empires)) {
    const eureka = Boolean(mods?.eureka?.includes(e.id))
    const scientist = leaderTypeCount(ctx, e.id, 'scientist') > 0 || eureka || Boolean(mods?.light)
    const admin = leadersOf(ctx, e.id).some((l) => l.types.includes('administrator')) || eureka
    const wildNoAdmin = e.usedWildTurn === g.turn && !admin
    // Fundamentalism: everyone is in a dark age (a Scientist, Enlightenment or Eureka! still lets it progress).
    const dark = isDark(e.level) || Boolean(mods?.dark)
    if (!ctx.opts.cadencedProgress || !g.cadence) {
      if (dark && !scientist) continue
      if (wildNoAdmin) continue
      setLevel(ctx, e, e.level + 1, 'free progress')
      continue
    }
    // Option 9 (10.004).
    const c = g.cadence
    const chose = g.markers.filter((m) => m.empireId === e.id && m.flipped && !(g.printedArtefacts && plusGoMarker(m))).map((m) => m.usedAs)
    const tn = tradeNumber(ctx, e)
    let n = 1
    if (tn >= 2 && chose.includes(c.extraIfTradeHigh as ActionKind)) n += 1
    if (bonus[e.owner] === e.id) n += 1
    if (chose.includes(c.noProgress as ActionKind)) n -= 1
    if (tn < 0 && chose.includes(c.noProgressIfTradeNeg as ActionKind)) n -= 1
    if (discardedPenalty(ctx, e.owner)) n -= 1
    if (wildNoAdmin) n -= 1
    if (n > 0 && dark && !scientist) n = 0
    // Nor through one (rules version 61): two or three levels stop in the first Dark age they would pass.
    if (g.printedStarts && !scientist) for (let k = 1; k < n; k++) if (isDark(e.level + k)) n = k
    if (n !== 0) setLevel(ctx, e, e.level + n, 'cadenced progress')
  }
  g.cadenceBonus = null
}

function discardedPenalty(ctx: Ctx, player: PlayerId): boolean {
  const g = ctx.g
  const c = g.cadence
  if (!c) return false
  return g.markers.some((m) => {
    if (m.owner !== player || !m.empireId || g.empires[m.empireId]) return false
    const fallen = g.fallen.find((f) => f.id === m.empireId)
    if (!fallen) return false
    return m.usedAs === c.noProgress || (m.usedAs === c.noProgressIfTradeNeg && tradeNumber(ctx, fallen) < 0)
  })
}

function startHarvest(ctx: Ctx, windowDone = false): void {
  // Rules version 12 (hotseat): every player may play a card at the start of Harvest glory (./windows.ts).
  if (!windowDone && openWindow(ctx, 'harvest', null, null, playerOrder(ctx))) return
  const first = nextBuyer(ctx, null)
  if (first) {
    ctx.g.step = { kind: 'buyGlory', player: first }
    return
  }
  scoreAndContinue(ctx)
}

export function gloryPrice(ctx: Ctx, e: Empire): number {
  const price = hasEffect(ctx, e.id, 'renaissance') ? GLORY_COST_RENAISSANCE : GLORY_COST
  // Bargain Glory (c127, rules version 12): half price this Harvest.
  const m = ctx.g.gloryMods
  return m?.turn === ctx.g.turn && m.bargain?.includes(e.id) ? Math.ceil(price / 2) : price
}

/** Players who could buy glory, in turn order after `after` (11.001). Money is public, so skipping is too. */
function nextBuyer(ctx: Ctx, after: PlayerId | null): PlayerId | null {
  const order = playerOrder(ctx)
  const start = after === null ? 0 : order.indexOf(after) + 1
  for (const p of order.slice(start)) if (empiresOf(ctx, p).some((e) => e.money >= gloryPrice(ctx, e))) return p
  return null
}

export function buyGlory(ctx: Ctx, player: PlayerId, purchases: Record<EmpireId, number>): void {
  const g = ctx.g
  if (g.step.kind !== 'buyGlory' || g.step.player !== player) fail('It is not your turn to buy glory.')
  for (const [id, n] of Object.entries(purchases)) {
    const e = g.empires[id]
    if (!e || e.owner !== player) fail('Buy glory only with your own empires.')
    if (!Number.isInteger(n) || n < 0) fail('Buy a whole number of glory.')
    const cost = n * gloryPrice(ctx, e)
    if (cost > e.money) fail(`${e.name} can't afford ${n} glory.`)
    if (n > 0) {
      addMoney(e, -cost)
      g.boughtGlory = { ...(g.boughtGlory ?? {}), [player]: ((g.boughtGlory ?? {})[player] ?? 0) + n }
      if (g.printedGlory) g.boughtBy = { ...g.boughtBy, [id]: (g.boughtBy?.[id] ?? 0) + n }
      chronicle(ctx, { kind: 'gloryBought', text: `The ${e.name} buy glory with their treasure (${n}).`, players: [player], empires: [e.id], data: { glory: n, cost } })
      say(ctx, `${e.name} buy ${n} glory for ${cost}.`)
    }
  }
  const next = nextBuyer(ctx, player)
  if (next) {
    g.step = { kind: 'buyGlory', player: next }
    return
  }
  scoreAndContinue(ctx)
}

function scoreAndContinue(ctx: Ctx): void {
  harvestScoring(ctx)
  ctx.g.boughtGlory = null
  delete ctx.g.boughtBy
  if (ctx.opts.hocking) {
    const first = nextHocker(ctx, null)
    if (first) {
      ctx.g.step = { kind: 'hocking', player: first }
      return
    }
  }
  turnEnd(ctx)
}

function undisorderedCities(ctx: Ctx, e: Empire): number {
  return Object.entries(ctx.g.areas).filter(([id, a]) => a.city > 0 && !a.disordered && unitsIn(ctx, id, e.id).length > 0 && ctx.g.areas[id].heldBy === e.id).length
}

function nextHocker(ctx: Ctx, after: PlayerId | null): PlayerId | null {
  const order = playerOrder(ctx)
  const start = after === null ? 0 : order.indexOf(after) + 1
  for (const p of order.slice(start)) if (ctx.g.players[p].glory > 0 && empiresOf(ctx, p).some((e) => undisorderedCities(ctx, e) > 0)) return p
  return null
}

/** Option 15 (11.019): sell glory for 5 money each, up to each empire's undisordered cities. */
export function hock(ctx: Ctx, player: PlayerId, sales: Record<EmpireId, number>): void {
  const g = ctx.g
  if (g.step.kind !== 'hocking' || g.step.player !== player) fail('It is not your turn to hock the crown jewels.')
  let total = 0
  for (const [id, n] of Object.entries(sales)) {
    const e = g.empires[id]
    if (!e || e.owner !== player) fail('Sell glory only for your own empires.')
    if (!Number.isInteger(n) || n < 0 || n > undisorderedCities(ctx, e)) fail(`${e.name} may sell at most ${undisorderedCities(ctx, e)} glory.`)
    total += n
  }
  if (total > g.players[player].glory) fail('You can’t sell more glory than you have.')
  for (const [id, n] of Object.entries(sales)) {
    if (n <= 0) continue
    const e = g.empires[id]
    addGlory(ctx, player, -n, 'hocking the crown jewels')
    addMoney(e, n * HOCK_PRICE)
  }
  const next = nextHocker(ctx, player)
  if (next) {
    g.step = { kind: 'hocking', player: next }
    return
  }
  turnEnd(ctx)
}

/** 12.001-12.002: the game ends after a turn in which an empire passed level 49 (or an agreed limit); else pass the turn marker. */
function turnEnd(ctx: Ctx): void {
  const g = ctx.g
  const passed = Object.values(g.empires).filter((e) => e.level > LAST_LEVEL && e.passed49At !== null)
  const newlyPassed = passed.filter((e) => !g.endGloryPaid?.includes(e.id))
  if (newlyPassed.length) {
    for (const e of newlyPassed) {
      empireGlory(ctx, e, END_GLORY, 'passing the last level of history')
      if (hasEffect(ctx, e.id, 'moonLanding')) empireGlory(ctx, e, 7, 'Moon landing ends the game')
    }
    g.endGloryPaid = [...(g.endGloryPaid ?? []), ...newlyPassed.map((e) => e.id)]
    g.ended = { reason: `${newlyPassed.map((e) => e.name).join(' and ')} passed level 49.` }
  }
  if (!g.ended && ctx.opts.endAfterTurn > 0 && g.turn >= ctx.opts.endAfterTurn) g.ended = { reason: `The agreed last turn (${ctx.opts.endAfterTurn}) is over.` }
  if (!g.ended && ctx.opts.endAtGlory > 0 && Object.values(g.players).some((p) => p.glory >= ctx.opts.endAtGlory)) g.ended = { reason: `A player reached ${ctx.opts.endAtGlory} glory.` }
  if (!g.ended && ctx.opts.endAtAge > 0 && Object.values(g.empires).some((e) => ageOf(e.level) >= ctx.opts.endAtAge)) g.ended = { reason: `An empire reached age ${ctx.opts.endAtAge}.` }
  if (g.ended) return finishGame(ctx)
  g.firstPlayer = nextPlayer(ctx, g.firstPlayer)
  beginTurn(ctx)
}

/** Winner (00.013): most glory; tie → most advanced empire (first past 49); else shared. */
export function finishGame(ctx: Ctx): void {
  const g = ctx.g
  for (const prompt of [...g.openPrompts]) closePrompt(ctx, prompt)
  g.step = { kind: 'gameOver' }
  chronicle(ctx, { kind: 'gameOver', when: 'end', text: `History ends: ${g.ended?.reason ?? 'the game is over'}` })
}

export function winners(ctx: Ctx): PlayerId[] {
  const g = ctx.g
  if (g.winnerOverride?.length) return g.winnerOverride
  const best = Math.max(...ctx.seats.map((p) => g.players[p].glory))
  let top = ctx.seats.filter((p) => g.players[p].glory === best)
  if (top.length > 1) {
    const score = (p: PlayerId) => {
      const es = empiresOf(ctx, p)
      const passed = es.filter((e) => e.passed49At !== null).map((e) => -e.passed49At!)
      const level = Math.max(0, ...es.map((e) => e.level))
      return passed.length ? 1000 + Math.max(...passed) : level
    }
    const bestScore = Math.max(...top.map(score))
    top = top.filter((p) => score(p) === bestScore)
  }
  return top
}

// ---------------------------------------------------------------- a player leaves

/** Whose place in the round a leaving player's goes to: the next seat, and the last one before them this round (null = they were first). */
export interface LeaverSeat {
  next: PlayerId
  previous: PlayerId | null
  wasFirst: boolean
}

/**
 * The action of a player who has left the game is broken off: the cards it
 * put on the table are discarded (another trader takes theirs back), and the
 * go passes to the next player.
 */
export function abandonAction(ctx: Ctx, next: PlayerId): void {
  const g = ctx.g
  const step = g.step
  delete g.window
  delete g.reaction
  delete g.plague
  delete g.nineLives
  delete g.choices
  delete g.choiceThen
  if (step.kind === 'trade') {
    takeTradeCardsBack(ctx, step.trade)
    closePrompt(ctx, step.trade.prompt)
  } else if (step.kind === 'conflicts' && step.conflict) closePrompt(ctx, step.conflict.prompt)
  else if (step.kind === 'heresyVote') closePrompt(ctx, step.prompt)
  g.discard.push(...g.table)
  g.table = []
  endOfAction(ctx)
  if (g.ended) return finishGame(ctx)
  g.lastActed = null
  const memory = g.flipMemory ?? { action: 'start' as ActionKind, passed: [] }
  g.step = { kind: 'flip', action: memory.action, player: next, passed: [...memory.passed] }
  advanceFlip(ctx)
}

/**
 * A player has left the game at a step of the turn outside anyone's action,
 * or in a vote of someone else's (engine/leave.ts): it goes on without them.
 */
export function leaveTurn(ctx: Ctx, player: PlayerId, seat: LeaverSeat): void {
  const g = ctx.g
  const step = g.step
  switch (step.kind) {
    case 'draft': {
      if (step.player !== player) return
      const rounds = seat.next === g.firstPlayer && !seat.wasFirst ? step.rounds - 1 : step.rounds
      if (rounds <= 0) startMarkerPlacement(ctx)
      else g.step = { ...step, player: seat.next, rounds }
      return
    }
    case 'markers':
      step.waiting = step.waiting.filter((p) => p !== player)
      // An open window (the start of a turn, all markers down) leaves the step waiting on nobody, and carries on itself.
      if (!step.waiting.length && !g.window) afterMarkers(ctx)
      return
    case 'cadence':
      if (step.player === player) step.player = g.firstPlayer
      return
    case 'flip':
      if (step.player !== player || g.window) return
      step.player = seat.next
      advanceFlip(ctx)
      return
    case 'heresyVote':
      delete step.votes[player]
      step.waiting = step.waiting.filter((p) => p !== player)
      if (step.proposal && !step.waiting.length) countHeresyVotes(ctx, step)
      return
    case 'cadenceChoice': {
      if (step.player !== player || g.window) return
      const owed = cadenceBonusOwed(ctx)
      if (owed.length) g.step = { kind: 'cadenceChoice', player: owed[0] }
      else progressThenHarvest(ctx, g.cadenceBonus ?? {})
      return
    }
    case 'buyGlory': {
      if (step.player !== player) return
      const next = nextBuyer(ctx, seat.previous)
      if (next) g.step = { kind: 'buyGlory', player: next }
      else scoreAndContinue(ctx)
      return
    }
    case 'hocking': {
      if (step.player !== player) return
      const next = nextHocker(ctx, seat.previous)
      if (next) g.step = { kind: 'hocking', player: next }
      else turnEnd(ctx)
    }
  }
}

export { hasLeaderIn, cardOf, ix }
