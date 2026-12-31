// CE events played at other players' moments (rules version 12, hotseat
// rooms: GameData.moreReactions), at the windows of ./windows.ts, plus a few
// own-moment ones that needed the same engine work. Readings: RULES.md
// AMBIG-22. Card numbers are the printed ones.

import type { AreaId, Conflict, Empire, GameData, ReactionPlay, StartPick } from '../types.ts'
import { defenderCanRetreat, reservesForward, scorchedEarth, treachery } from './conflict.ts'
import { battleCardText } from './battleCards.ts'
import { addActionEffect, barredByJustRule, beforeBuilding, chosenSum, onlyHelpsMover, ownActing, playedAt, targetEmpire, WRONG_TARGET, type CeEventEffect, type CeEventPlay, type EventChoice } from './cardEvents.ts'
import { chronicle, fail, laterDid, list, playerName, RuleError, say, type Ctx } from './context.ts'
import { addMoney, arrived, controller as controllerOf, drawCard, inRangeOfEmpire, ix, startsOf, unitsIn } from './query.ts'
import { nativesAreas } from './start.ts'
import type { Leader, PlayerId } from '../types.ts'
import { startUprising } from './assassination.ts'
import { ARTEFACT_BY_ID } from '../data/artefacts.ts'
import { cardById } from '../data/cards/index.ts'
import { tradePartners } from './trade.ts'
import { isLand } from './map.ts'
import { incomeOf, isWaterArea } from './production.ts'
import { ceEventEffect, MOMENT_TIMING } from './events.ts'
import type { EventMoment } from './cardEvents.ts'

/** The empire whose action the window is at: an event "played on an empire during Production" names that one. */
function actingTarget(ctx: Ctx, play: CeEventPlay): Empire {
  const e = targetEmpire(ctx, play)
  if (!play.acting || play.acting.id !== e.id) fail(`Play this on the ${play.acting?.name ?? 'acting empire'}, whose action it is.`)
  return e
}

/** This turn's glory card effects (GameData.gloryMods), started fresh each turn. */
function gloryMods(ctx: Ctx): NonNullable<Ctx['g']['gloryMods']> {
  const g = ctx.g
  if (g.gloryMods?.turn !== g.turn) g.gloryMods = { turn: g.turn }
  return g.gloryMods
}

/** This turn's Free progress card effects (GameData.progressMods). */
function progressMods(ctx: Ctx): NonNullable<Ctx['g']['progressMods']> {
  const g = ctx.g
  if (g.progressMods?.turn !== g.turn) g.progressMods = { turn: g.turn }
  return g.progressMods
}

function announce(ctx: Ctx, text: string, e?: Empire): void {
  battleCardText(ctx, text)
  chronicle(ctx, { kind: 'event', text, ...(e ? { players: [e.owner], empires: [e.id] } : {}) })
}

/** A glory or progress card played on everyone: no target. */
function untargeted(play: CeEventPlay, name: string): void {
  if (play.target) fail(`${name} is played on everyone: no target.`)
}

/** An empire event at Harvest or Free progress: any empire in play. */
function anyEmpire(ctx: Ctx, play: CeEventPlay): Empire {
  return targetEmpire(ctx, play)
}

/** The conflict being resolved, for a card played at its window. */
function conflictNow(ctx: Ctx): Conflict {
  const st = ctx.g.step
  if (st.kind !== 'conflicts' || !st.conflict) fail('Play this during conflict resolution.')
  return st.conflict
}

/** The conflict being resolved, if any. */
function conflictOrNull(ctx: Ctx): Conflict | null {
  const st = ctx.g.step
  return st.kind === 'conflicts' ? st.conflict ?? null : null
}

/** A card "played on one side resolving conflict": the target is that side's empire. */
function onSide(ctx: Ctx, play: CeEventPlay): 'active' | 'defender' {
  const c = conflictNow(ctx)
  if (play.target && play.target === c.active.empireId) return 'active'
  if (play.target && play.target === c.defender.empireId) return 'defender'
  fail('Play this on one of the two sides in this conflict.')
}

/** A card "played on an area during conflict resolution": the area being fought over. */
function onConflictArea(ctx: Ctx, play: CeEventPlay): Conflict {
  const c = conflictNow(ctx)
  if (play.target !== c.area) fail('Play this on the area being fought over.')
  return c
}

function conflictEffect(c: Conflict, effect: string, side?: 'active' | 'defender'): void {
  if (c.cards?.some((x) => x.effect === effect && x.side === side)) fail('That card is already in play in this conflict.')
  c.cards = [...(c.cards ?? []), { effect, ...(side ? { side } : {}) }]
}

/** A side card for the rest of the conflict. */
function sideCard(effect: string, name: string, what: string): CeEventEffect {
  return {
    at: ['conflict'],
    run(ctx, play) {
      const key = onSide(ctx, play)
      const c = conflictNow(ctx)
      conflictEffect(c, effect, key)
      announce(ctx, `${name}: ${what} of the ${ctx.g.empires[c[key].empireId as string]?.name ?? 'kingdom'} for the rest of this conflict.`)
    },
  }
}

/** An area card for the rest of the conflict. */
function areaCard(effect: string, name: string, what: string): CeEventEffect {
  return {
    at: ['conflict'],
    run(ctx, play) {
      conflictEffect(onConflictArea(ctx, play), effect)
      announce(ctx, `${name}: ${what} for the rest of this conflict.`)
    },
  }
}

/** The empire a trade card is played on: the one trading, or (not for the whole-trade cards) any empire in its Range that it may trade with. */
function tradingEmpire(ctx: Ctx, play: CeEventPlay, actingOnly = false): Empire {
  const e = targetEmpire(ctx, play)
  if (!play.acting) fail('Play this at the start of a Trade.')
  if (e.id === play.acting.id) return e
  // The partner is known: only the two sides are trading.
  const step = ctx.g.step
  if (play.moment === 'tradeBegun' && !actingOnly && step.kind === 'trade') {
    if (step.trade.partner !== e.id) fail(`Play this on one of the two empires trading.`)
    return e
  }
  if (actingOnly || !tradePartners(ctx, play.acting).includes(e.id)) fail(`Play this on the ${play.acting.name}${actingOnly ? '' : ' or an empire it may trade with'}.`)
  return e
}

/** A trade card for the rest of the Trade action. Whole-trade cards (`acting`) go on the trading empire. */
function tradeCard(effect: string, name: string, what: string, acting = false): CeEventEffect {
  return {
    at: ['tradeStart'],
    run(ctx, play) {
      const e = tradingEmpire(ctx, play, acting)
      addActionEffect(e, effect, play.marker)
      announce(ctx, `${name}: ${what}${acting ? ' in this Trade' : ` for the ${e.name} if they trade now`}.`, e)
    },
  }
}

/**
 * A trade card printed "before the cards are revealed" (Gazumped!, Grifter…).
 * Rules version 62: played on the trade, once its partner is known (RULES.md
 * AMBIG-220); before, with the other trade cards at the start of the action.
 */
function onTradeCard(effect: string, name: string, what: string, acting = false): CeEventEffect {
  const plain = tradeCard(effect, name, what, acting)
  return {
    at: ['tradeStart', 'tradeBegun'],
    onTrade: true,
    can: (ctx, _player, moment) => (moment === 'tradeBegun') === Boolean(ctx.g.tradeCardsOnTrade),
    run(ctx, play) {
      const late = Boolean(ctx.g.tradeCardsOnTrade)
      // One that waited for an answer counts even if the rules changed meanwhile.
      if (!play.answered && (play.moment === 'tradeBegun') !== late) fail(late ? `${name} can’t be played in a Trade before its partner is chosen.` : `${name} can’t be played in a Trade once its partner is chosen.`)
      if (play.moment !== 'tradeBegun') return plain.run(ctx, play)
      const e = tradingEmpire(ctx, play, acting)
      if (ctx.g.step.kind === 'trade') ctx.g.step.trade.eventPlayed = true
      addActionEffect(e, effect, play.marker)
      announce(ctx, `${name}: ${what}${acting ? '' : ` for the ${e.name}`} in this trade.`, e)
    },
  }
}

function turnCards(ctx: Ctx): NonNullable<Ctx['g']['turnCards']> {
  const g = ctx.g
  if (g.turnCards?.turn !== g.turn) g.turnCards = { turn: g.turn }
  return g.turnCards
}

function targetPlayer(ctx: Ctx, play: CeEventPlay): string {
  if (!play.target || !ctx.g.players[play.target]) fail(WRONG_TARGET.player)
  return play.target
}

const FACE_NAMES: Record<string, string> = { start: 'Start empire', civilise: 'Civilise', destiny: 'Destiny', production: 'Production', trade: 'Trade', manoeuvre: 'Manoeuvre', wild: 'a Wild card' }
function faceName(face: string): string {
  return FACE_NAMES[face] ?? face
}

/** The face-down markers a card may name: an empire's, or a player's loose ones. */
function markerChoices(ctx: Ctx, play: CeEventPlay): { id: string; label: string }[] {
  const t = play.target
  if (!t) return []
  const g = ctx.g
  if (g.empires[t]) return g.markers.filter((m) => !m.flipped && m.empireId === t).map((m, i, all) => ({ id: m.id, label: all.length > 1 ? `the ${g.empires[t].name}’ marker ${i + 1}` : `the ${g.empires[t].name}’ marker` }))
  if (g.players[t]) return g.markers.filter((m) => !m.flipped && m.owner === t && !m.empireId).map((m, i) => ({ id: m.id, label: `${playerName(ctx, t)}’s loose marker ${i + 1}` }))
  return []
}

function chosenMarker(ctx: Ctx, play: CeEventPlay): NonNullable<Ctx['g']['markers']>[number] {
  const m = ctx.g.markers.find((x) => x.id === play.choice && !x.flipped)
  if (!m || !markerChoices(ctx, play).some((c) => c.id === m.id)) fail('Choose a face-down marker of that empire or player.')
  return m
}

/** The second empire for Side Kick or Partner in Crime (another player's, for Partner in Crime). */
function otherEmpires(ctx: Ctx, play: CeEventPlay, otherPlayer: boolean): { id: string; label: string }[] {
  const a = play.target ? ctx.g.empires[play.target] : null
  if (!a) return []
  return Object.values(ctx.g.empires).filter((b) => b.id !== a.id && (!otherPlayer || b.owner !== a.owner)).map((b) => ({ id: b.id, label: `with the ${b.name}` }))
}

function twoEmpires(ctx: Ctx, play: CeEventPlay, otherPlayer: boolean): [Empire, Empire] {
  const a = targetEmpire(ctx, play)
  const b = play.choice ? ctx.g.empires[play.choice] : null
  if (!b || b.id === a.id || (otherPlayer && b.owner === a.owner)) fail(otherPlayer ? 'Choose another player’s empire.' : 'Choose a second empire.')
  return [a, b]
}

/** The owner of the marker whose action is starting (Destiny, Start empire). */
function markerOwnerTarget(ctx: Ctx, play: CeEventPlay, name: string): string {
  const p = targetPlayer(ctx, play)
  const m = ctx.g.markers.find((x) => x.id === play.marker)
  if (!m || m.owner !== p) fail(`Play ${name} on the player whose action it is.`)
  return p
}

function markerEffect(ctx: Ctx, play: CeEventPlay, effect: string): void {
  if (!play.marker) fail('Play this at the start of an action.')
  const tc = turnCards(ctx)
  tc.markerEffects = [...(tc.markerEffects ?? []), { marker: play.marker, effect }]
}

function uprisingCard(picks: number): CeEventEffect {
  return {
    at: ['civilise'],
    run(ctx, play) {
      const st = ctx.g.step
      if (st.kind !== 'civilise' || st.player !== play.player || !st.empireId) fail('Play Uprising in your own empire’s Civilise.')
      const e = targetEmpire(ctx, play)
      const mine = ctx.g.empires[st.empireId]
      if (e.owner === play.player || !inRangeOfEmpire(ctx, mine, e.id)) fail('Play Uprising on another player’s empire within Range.')
      barredByJustRule(ctx, e, 'Uprising')
      announce(ctx, `Uprising: unrest is stirred up in the lands of the ${e.name}.`, e)
      startUprising(ctx, play.player, e, picks)
    },
  }
}

/** KEEP_CARDS (Lateral Thought, c124): the cards kept go to the hand, the rest to the discard pile. */
export function keepLateral(ctx: Ctx, player: string, cardIds: number[]): void {
  const st = ctx.g.step
  if (st.kind !== 'civilise' || st.player !== player || !st.lateral) fail('You have no cards to keep now.')
  const l = st.lateral
  if (new Set(cardIds).size !== cardIds.length || cardIds.length !== l.keep || cardIds.some((c) => !l.cards.includes(c))) fail(`Keep ${l.keep} of the cards you drew.`)
  ctx.g.players[player].hand.push(...cardIds)
  ctx.g.discard.push(...l.cards.filter((c) => !cardIds.includes(c)))
  delete st.lateral
}

/** An assassination card: in the player's own Civilise, its empire may attempt assassinations (engine/assassination.ts). */
function assassinCard(name: string, picks: number, attempts: number): CeEventEffect {
  return {
    at: ['civilise'],
    run(ctx, play) {
      const st = ctx.g.step
      if (st.kind !== 'civilise' || st.player !== play.player || !st.empireId) fail(`Play ${name} in your own empire’s Civilise.`)
      if (play.target && play.target !== play.player) fail(`Play ${name} on yourself: the assassination is your Civilise’s.`)
      st.assassins = { picks, left: (st.assassins?.left ?? 0) + attempts }
      announce(ctx, `${name}: an assassin is hired (${picks} picks${attempts > 1 ? `, against two leaders` : ''}).`)
    },
  }
}

/** A card on the empire starting its Manoeuvre, for the rest of that action. `forMover`: it can only help that empire. */
function manoeuvreCard(effect: string, name: string, what: string, forMover = false): CeEventEffect {
  return {
    at: ['manoeuvreStart'],
    forMover,
    run(ctx, play) {
      const e = actingTarget(ctx, play)
      addActionEffect(e, effect, play.marker)
      announce(ctx, `${name}: this Manoeuvre ${what} for the ${e.name}.`, e)
    },
  }
}

function neighboursOf(ctx: Ctx, area: string): string[] {
  return ix(ctx).neighbours.get(area) ?? []
}

function isLandArea(ctx: Ctx, area: string): boolean {
  return isLand(ix(ctx), area)
}

function areaLabel(ctx: Ctx, area: string): string {
  return ix(ctx).area.get(area)?.name ?? area
}


// ---- Infiltration (c104): another empire's card event, played as if it were in hand.

/** The empire being started, once chosen (rules version 16: the set-up step the 'startChosen' window stops). */
function chosenEmpire(ctx: Ctx): Empire | null {
  const st = ctx.g.step
  return st.kind === 'setup' ? (ctx.g.empires[st.empireId] ?? null) : null
}

/** The empire chosen to start, waiting while the cards played on it are (rules version 18: window 'startPicked'). */
function pickedStart(ctx: Ctx): StartPick | null {
  const st = ctx.g.step
  return st.kind === 'startEmpire' && ctx.g.starAfterChoice ? (st.picked ?? null) : null
}

/** Friendly Natives once the empire is chosen: its start areas with units to win over, not already welcoming it. */
function nativesChoices(ctx: Ctx): AreaId[] {
  const e = chosenEmpire(ctx)
  if (!e || !ctx.g.chosenStart) return []
  return nativesAreas(ctx, startsOf(e), e.id).map((x) => x.area)
}

/** Loyal Satrap once the empire is chosen: its start areas with someone else's units in them. */
function satrapChoices(ctx: Ctx): AreaId[] {
  const e = chosenEmpire(ctx)
  if (!e || !ctx.g.chosenStart) return []
  return startsOf(e).filter((a) => unitsIn(ctx, a).some((u) => u.empireId !== e.id))
}

const ALL_MOMENTS: EventMoment[] = ['civilise', 'destiny', 'production', 'setup', 'startEmpire', 'productionStart', 'manoeuvreStart', 'tradeStart', 'freeProgress', 'harvest', 'conflict', 'turnStart', 'markersPlaced', 'destinyStart', 'startStart', 'startPicked', 'startChosen', 'actionEnd', 'discard', 'retreat', 'tradeBegun', 'lastStand']

/** The empires in play whose card's event could be played at this moment (Infiltration, Lateral moves aside): the event has an effect for it and its timing allows it. `asking`: only those worth asking this player about. */
export function infiltrable(ctx: Ctx, moment: EventMoment, asking?: { player: PlayerId; acting: Empire | null }): Empire[] {
  return Object.values(ctx.g.empires).filter((e) => {
    const card = cardById(e.cardId)
    if (card.event.name === 'Infiltration') return false
    const effect = ceEventEffect(ctx.g, e.cardId)
    if (!effect || effect.pick || !playedAt(ctx.g, effect, moment)) return false
    if (asking && onlyHelpsMover(ctx, effect, asking.player, moment, asking.acting)) return false
    // A Start empire card moved to once the empire is chosen (rules versions 16, 18) isn't played early through Infiltration either.
    // From rules version 25 no card is offered here that couldn't be played from the hand now, such as Crack Trader before the partner is chosen (RULES.md AMBIG-37).
    const asks = ctx.g.exactCards || moment === 'startStart' || moment === 'startPicked' || moment === 'startChosen'
    if (asks && effect.can && !effect.can(ctx, e.owner, moment)) return false
    return card.event.timing.includes(MOMENT_TIMING[moment] as never) || card.event.timing.includes('any')
  })
}

/** An Infiltration choice: the empire whose card it plays, and that event's own choice after a '>'. */
function infiltrationParts(choice: string | undefined): [string, string | undefined] {
  const [empire, ...rest] = (choice ?? '').split('>')
  return [empire, rest.length ? rest.join('>') : undefined]
}

/** Events whose choices name the cards in a player's hand: never told to the others. */
const HAND_CHOICES = ['Counterspy', 'Eavesdropper']

/** The choice made with an event that waits for answers, as its option is worded (Treachery: "Etruscans win"; through Infiltration, that of the event it plays): what the others need to decide on an answer. Null if it has none, or none that may be told. */
export function playedChoice(ctx: Ctx, play: ReactionPlay): string | null {
  const source = infiltratedEmpire(ctx.g, play)
  const cardId = source?.cardId ?? play.cardId
  const choice = source ? infiltrationParts(play.choice)[1] : play.choice
  if (!choice || play.artefact || HAND_CHOICES.includes(cardById(cardId).event.name)) return null
  let offered: EventChoice[]
  try {
    offered = ceEventEffect(ctx.g, cardId)?.choices?.(ctx, { ...play, cardId, choice, played: play.cardId, acting: play.acting ? (ctx.g.empires[play.acting] ?? null) : null }) ?? []
  } catch (err) {
    if (!(err instanceof RuleError)) throw err
    return null
  }
  const words = choiceWords(ctx.g, offered, choice)
  return words === choice ? null : words
}

/** A choice in words, from the options offered (several joined); one no longer among them is its id. */
export function choiceWords(g: Pick<GameData, 'empires'>, offered: EventChoice[], choice: string): string {
  for (const o of offered) {
    const n = chosenSum(o, choice)
    if (n !== null) return n ? `take $${n} from the ${g.empires[o.sum!.empire].name}, who keep $${n}` : `take nothing, the ${g.empires[o.sum!.empire].name} lose all their money`
  }
  return choice.split('|').map((id) => offered.find((o) => o.id === id)?.label ?? id).join(', ')
}

/** The empire whose card's event a played Infiltration plays, so the others are told which one it is; null for any other card. */
export function infiltratedEmpire(g: Pick<GameData, 'empires'>, play: { cardId: number; choice?: string }): Empire | null {
  if (cardById(play.cardId).event.name !== 'Infiltration') return null
  return g.empires[infiltrationParts(play.choice)[0]] ?? null
}


// ---- Nine Lives (c43): the last card a player drew this turn, thrown back for another.

/** The card Nine Lives could send back for this player: the last one they drew into their hand this turn, if they still hold it. */
function nineLivesCard(ctx: Ctx, player: PlayerId): number | null {
  const d = ctx.g.drawn
  if (!d || d.player !== player || d.turn !== ctx.g.turn || !ctx.g.players[player]?.hand.includes(d.cardId)) return null
  return d.cardId
}

function redraw(ctx: Ctx, player: PlayerId, cardId: number): void {
  const hand = ctx.g.players[player].hand
  hand.splice(hand.indexOf(cardId), 1)
  ctx.g.discard.push(cardId)
  const next = drawCard(ctx)
  if (next !== null) {
    hand.push(next)
    ctx.g.drawn = { player, cardId: next, turn: ctx.g.turn }
  }
  chronicle(ctx, { kind: 'event', text: `Nine Lives: ${playerName(ctx, player)} throw back a card and draw another.`, players: [player] })
}

/** NINE_LIVES: the player Nine Lives was played on keeps their card, or throws it back for another. */
export function answerNineLives(ctx: Ctx, player: PlayerId, again: boolean): void {
  const n = ctx.g.nineLives
  if (!n) fail('Nothing to answer.')
  if (n.player !== player) fail(`Waiting for ${playerName(ctx, n.player)}.`)
  delete ctx.g.nineLives
  const from = ctx.g.lastEvents.length
  if (again && ctx.g.players[player].hand.includes(n.cardId)) redraw(ctx, player, n.cardId)
  else announce(ctx, `${playerName(ctx, player)} keep the card they drew.`)
  laterDid(ctx, 'Nine Lives:', ctx.g.lastEvents.slice(from))
}


// ---- Miracle Cure (c87), its other part: a leader removed this turn stays on the map.

/** Where a leader removed this turn may stay: its own area if its empire still has units there, else any area holding that empire's units. */
function cureAreas(ctx: Ctx, l: Leader): string[] {
  const units = Object.values(ctx.g.units).filter((u) => u.empireId === l.empireId)
  if (units.some((u) => u.area === l.area)) return [l.area]
  return [...new Set(units.map((u) => u.area))].sort()
}

function curable(ctx: Ctx, empireId?: string): NonNullable<Ctx['g']['lostLeaders']> {
  return (ctx.g.lostLeaders ?? []).filter((x) => x.turn === ctx.g.turn && !ctx.g.leaders[x.leader.id] && ctx.g.empires[x.leader.empireId] && (!empireId || x.leader.empireId === empireId) && cureAreas(ctx, x.leader).length > 0)
}


// ---- Secret Mobilisation (c79): units built kept in reserve, placed in one area during any Manoeuvre.

/** The players with units in reserve (rules version 13): asked at the start of every Manoeuvre, whoever's it is. */
export function reserveHolders(ctx: Ctx): PlayerId[] {
  return [...new Set(Object.values(ctx.g.empires).filter((e) => e.reserve?.length).map((e) => e.owner))]
}

/** Where an empire may put its reserve now, or why it can't (empty list + reason). */
export function reserveAreas(ctx: Ctx, player: PlayerId, empireId: string): { areas: string[]; why: string | null } {
  const g = ctx.g
  const e = g.empires[empireId]
  if (!e || e.owner !== player) return { areas: [], why: 'Not your empire.' }
  if (!e.reserve?.length) return { areas: [], why: `The ${e.name} have no units in reserve.` }
  const st = g.step
  const ownMove = !g.window && st.kind === 'move' && st.player === player
  const atStart = g.window?.moment === 'manoeuvreStart' && g.window.asked[0] === player
  if (!ownMove && !atStart) return { areas: [], why: 'Reserves are placed during a Manoeuvre: at its start, or in your own movement.' }
  const areas = Object.keys(g.areas).filter((a) => g.areas[a].heldBy === e.id && controllerOf(ctx, a) === e.id).sort()
  return { areas, why: areas.length ? null : `The ${e.name} control no area.` }
}

/** PLACE_RESERVE: all of the empire's reserve units go into one area it controls (they may still move if it is its own movement). */
export function placeReserve(ctx: Ctx, player: PlayerId, empireId: string, area: string): void {
  const { areas, why } = reserveAreas(ctx, player, empireId)
  if (why) fail(why)
  if (!areas.includes(area)) fail('Place the reserve in an area this empire controls.')
  const e = ctx.g.empires[empireId]
  const units = e.reserve ?? []
  delete e.reserve
  for (const u of units) {
    ctx.g.units[u.id] = { ...u, area, mp: 0 }
    arrived(ctx.g, u.id)
  }
  chronicle(ctx, { kind: 'event', text: `Secret Mobilisation: ${units.length} ${units.length === 1 ? 'unit appears' : 'units appear'} for the ${e.name} in ${areaLabel(ctx, area)}.`, players: [e.owner], empires: [e.id], areas: [area] })
}

export const CE_EVENT_EFFECTS_V12: Record<string, CeEventEffect> = {
  // ---- Conflict (rules version 12): played before a round, by either side's player.
  cataphracts: sideCard('cataphracts', 'Cataphracts', '+1 front and support for the cavalry'),
  darkeningTheSun: sideCard('darkeningTheSun', 'Darkening the sun', '+1 front and support for the missile units'),
  crossingTheT: sideCard('crossingTheT', 'Crossing the T', '+2 front and +1 support for the ships'),
  trainedBands: sideCard('trainedBands', 'Trained Bands', '+1 front and support for the infantry'),
  backbone: sideCard('backbone', 'Backbone', '+1 front for every unit'),
  sauveQuiPeut: sideCard('sauveQuiPeut', 'Sauve Qui Peut!', 'free retreat at any time, with no further loss'),
  // c48 Rout: up to version 14 armed before a round, on a side that may retreat; from version 15 (`GameData.tighterAsks`) played as a side retreats, on it.
  rout: {
    at: ['conflict', 'retreat'],
    can: (ctx, _player, moment) => (moment === 'retreat' ? Boolean(ctx.g.tighterAsks && ctx.g.step.kind === 'conflicts' && ctx.g.step.conflict?.pendingRetreat) : !ctx.g.tighterAsks),
    run(ctx, play) {
      const key = onSide(ctx, play)
      const c = conflictNow(ctx)
      if (ctx.g.tighterAsks && !play.answered) {
        if (play.moment !== 'retreat' || !c.pendingRetreat) fail('Play Rout when a side retreats.')
        if (c.pendingRetreat.side !== key) fail('Play Rout on the side retreating.')
      }
      conflictEffect(c, 'rout', key)
      announce(ctx, `Rout: a card pick of extra losses ${ctx.g.tighterAsks ? 'as they retreat' : 'if they retreat'} for the ${ctx.g.empires[c[key].empireId as string]?.name ?? 'kingdom'}${ctx.g.tighterAsks ? '' : ' for the rest of this conflict'}.`)
    },
  },
  outflank: sideCard('outflank', 'Outflank', 'uncommitted units may go round the flank each round'),
  austerlitz: sideCard('austerlitz', 'Sun of Austerlitz', 'they name 1-3 enemy units that must be committed each round'),
  deserter: sideCard('deserter', 'Deserter', 'the committed units are shown before the other side commits'),
  spy: sideCard('spy', 'I Spy!', 'they see the other side’s conflict card before committing'),
  reinforcements: sideCard('reinforcements', 'Reinforcements', 'units may join from one adjacent area each round after the first'),
  treason: sideCard('treason', 'Treason!', 'each round won adds a unit like one the enemy lost'),
  kamikaze: sideCard('kamikaze', 'Kamikaze', 'committed units may fight doubled and be lost'),
  // c20 Reserves Forward!: on a side that lost units last round; they are committed rather than lost. From rules version 55 (`GameData.printedEvents`) also when they were its last ones, before the conflict ends (RULES.md AMBIG-80).
  reservesForward: {
    at: ['conflict', 'lastStand'],
    // Version 15: asked only when a side lost units in the last round.
    can(ctx) {
      const c = conflictOrNull(ctx)
      return !ctx.g.tighterAsks || Boolean(c?.lastLost && (['active', 'defender'] as const).some((k) => c[k].empireId !== 'kingdom' && c.lastLost![k].length > 0))
    },
    run(ctx, play) {
      const key = onSide(ctx, play)
      const n = reservesForward(ctx, key)
      announce(ctx, `Reserves Forward!: ${n} unit${n === 1 ? '' : 's'} the ${ctx.g.empires[conflictNow(ctx)[key].empireId as string]?.name ?? 'kingdom'} lost last round stand${n === 1 ? 's' : ''} again.`)
    },
  },
  // c160 Scorched Earth: on the defender, if it can retreat; it burns the area and retreats instead of fighting.
  scorchedEarth: {
    at: ['conflict'],
    // Version 15: asked only when the defender could retreat.
    can(ctx) {
      const c = conflictOrNull(ctx)
      return !ctx.g.tighterAsks || Boolean(c && defenderCanRetreat(ctx, c))
    },
    run(ctx, play) {
      const c = conflictNow(ctx)
      if (play.target !== c.defender.empireId) fail('Play Scorched Earth on the defending empire.')
      if (!defenderCanRetreat(ctx, c)) fail('The defender can’t retreat from there.')
      const st = ctx.g.areas[c.area]
      const burned = [...(st.city > 0 ? [`the city (level ${st.city})`] : []), ...(st.fort ? ['the fort'] : []), ...st.artefacts.map((mk) => ARTEFACT_BY_ID[mk.id]?.name ?? mk.id)]
      announce(ctx, 'Scorched Earth: the defenders burn what they leave behind and fall back.')
      if (burned.length) say(ctx, `Destroyed in ${areaLabel(ctx, c.area)}: ${list(burned)}.`)
      scorchedEarth(ctx)
    },
  },
  amphibiousTraining: areaCard('amphibiousTraining', 'Amphibious Training', 'no river, crossing or invasion defence'),
  sappers: areaCard('sappers', 'Sappers', 'any city and fort there are ignored'),
  wrongHill: areaCard('wrongHill', 'Wrong Hill!', 'the terrain’s defence is doubled'),
  stoutWalls: areaCard('stoutWalls', 'Stout Walls', 'the defence of any city and fort there is doubled'),
  totalerKrieg: areaCard('totalerKrieg', 'Totaler Krieg', 'a round won by 1 is a tie, and a winner by 2 loses a unit'),
  // c114 Second Wind: remove all that side's conflict disorder markers now.
  secondWind: {
    at: ['conflict'],
    // Version 15: asked only when a side has conflict disorder.
    can(ctx) {
      const c = conflictOrNull(ctx)
      return !ctx.g.tighterAsks || Boolean(c && (c.active.conflictDisorder || c.defender.conflictDisorder))
    },
    run(ctx, play) {
      const key = onSide(ctx, play)
      const side = conflictNow(ctx)[key]
      if (!side.conflictDisorder) fail('That side has no conflict disorder to remove.')
      const had = side.conflictDisorder
      side.conflictDisorder = 0
      announce(ctx, `Second Wind: the conflict disorder of the ${ctx.g.empires[side.empireId as string]?.name ?? 'kingdom'} is gone (it was ${had}).`)
    },
  },
  // c128 Secret Valley: on the manoeuvring empire; mountain, forest and jungle give no defence for the rest of its Manoeuvre.
  secretValley: {
    at: ['conflict'],
    run(ctx, play) {
      const c = conflictNow(ctx)
      const e = targetEmpire(ctx, play)
      if (e.id !== c.active.empireId) fail('Play Secret Valley on the empire manoeuvring.')
      addActionEffect(e, 'secretValley', (ctx.g.step as { marker?: string }).marker ?? null)
      announce(ctx, `Secret Valley: mountains, forests and jungles give no defence against the ${e.name} for the rest of this Manoeuvre.`, e)
    },
  },
  // c62 Treachery: on the area; choose the side that wins; the other retreats at once (units lost if it can't).
  treachery: {
    at: ['conflict'],
    choices(ctx, play) {
      const st = ctx.g.step
      if (st.kind !== 'conflicts' || !st.conflict || play.target !== st.conflict.area) return []
      const c = st.conflict
      const name = (s: typeof c.active) => (s.empireId === 'kingdom' ? 'the kingdom' : ctx.g.empires[s.empireId]?.name ?? s.empireId)
      return [{ id: 'active', label: `${name(c.active)} win` }, { id: 'defender', label: `${name(c.defender)} win` }]
    },
    run(ctx, play) {
      onConflictArea(ctx, play)
      const key = play.choice === 'defender' ? 'defender' : 'active'
      const winner = conflictNow(ctx)[key].empireId
      announce(ctx, `Treachery! ${winner === 'kingdom' ? 'The kingdom wins' : `The ${ctx.g.empires[winner]?.name ?? winner} win`} the conflict in ${areaLabel(ctx, play.target!)}.`)
      treachery(ctx, key)
    },
  },

  // ---- Harvest glory (rules version 12): played at the start of Harvest glory, by any player.
  // c12 Glory? Humbug!: no empire gets glory this action.
  gloryHumbug: { at: ['harvest'], run(ctx, play) { untargeted(play, 'Glory? Humbug!'); gloryMods(ctx).humbug = true; announce(ctx, 'Glory? Humbug!: no empire gets glory this Harvest.') } },
  // c29 Glorious Glory!: double all empires' glory (positive and negative) this action.
  gloriousGlory: { at: ['harvest'], run(ctx, play) { untargeted(play, 'Glorious Glory!'); gloryMods(ctx).glorious = true; announce(ctx, 'Glorious Glory!: every empire’s glory is doubled this Harvest.') } },
  // c32 La Gloire pour moi!: double one empire's glory (×3 with Glorious Glory).
  gloirePourMoi: {
    at: ['harvest'],
    run(ctx, play) {
      const e = anyEmpire(ctx, play)
      const m = gloryMods(ctx)
      m.gloire = [...(m.gloire ?? []).filter((x) => x !== e.id), e.id]
      announce(ctx, `La Gloire pour moi!: the ${e.name}’s glory is doubled this Harvest.`, e)
    },
  },
  // c33 Glory Plus: +1 to every numbered glory category this action.
  gloryPlus: { at: ['harvest'], run(ctx, play) { untargeted(play, 'Glory Plus'); const m = gloryMods(ctx); m.plus = (m.plus ?? 0) + 1; announce(ctx, 'Glory Plus: every numbered glory category scores one more place this Harvest.') } },
  // c134 Glory Wilt: −1 from every numbered category (min. 0).
  gloryWilt: { at: ['harvest'], run(ctx, play) { untargeted(play, 'Glory Wilt'); const m = gloryMods(ctx); m.plus = (m.plus ?? 0) - 1; announce(ctx, 'Glory Wilt: every numbered glory category scores one place fewer this Harvest.') } },
  // c105 Glory?: halve all players' glory this action.
  gloryHalved: { at: ['harvest'], run(ctx, play) { untargeted(play, 'Glory?'); gloryMods(ctx).halve = true; announce(ctx, 'Glory?: every empire’s glory is halved this Harvest.') } },
  // c127 Bargain Glory: half the cost to buy glory for one empire.
  bargainGlory: {
    at: ['harvest'],
    run(ctx, play) {
      const e = anyEmpire(ctx, play)
      const m = gloryMods(ctx)
      m.bargain = [...(m.bargain ?? []).filter((x) => x !== e.id), e.id]
      announce(ctx, `Bargain Glory: the ${e.name} buy glory at half price this Harvest.`, e)
    },
  },
  // c135 Ride to Glory (∞): until the end of the turn every glory category (immediate too) is doubled. Offered at the windows (AMBIG-22).
  rideToGlory: { at: ['harvest', 'productionStart', 'manoeuvreStart', 'tradeStart'], inPlan: true, run(ctx, play) { untargeted(play, 'Ride to Glory'); gloryMods(ctx).ride = true; announce(ctx, 'Ride to Glory: all glory is doubled until the end of the turn.') } },
  // c136 Glory Now! (∞): until the end of the turn an empire's immediate glory is doubled (×3 with Ride to Glory).
  gloryNow: {
    at: ['productionStart', 'manoeuvreStart', 'tradeStart'],
    inPlan: true,
    run(ctx, play) {
      const e = anyEmpire(ctx, play)
      const m = gloryMods(ctx)
      m.now = [...(m.now ?? []).filter((x) => x !== e.id), e.id]
      announce(ctx, `Glory Now!: the ${e.name}’s immediate glory is doubled until the end of the turn.`, e)
    },
  },

  // ---- Free progress (rules version 12): played at the start of Free progress, by any player.
  // c54 Rip Van Winkle: there isn't any this turn.
  ripVanWinkle: { at: ['freeProgress'], run(ctx, play) { untargeted(play, 'Rip Van Winkle'); progressMods(ctx).none = true; announce(ctx, 'Rip Van Winkle: there is no free progress this turn.') } },
  // c139 Enlightenment: all empires ignore dark ages this turn.
  enlightenment: { at: ['freeProgress'], run(ctx, play) { untargeted(play, 'Enlightenment'); progressMods(ctx).light = true; announce(ctx, 'Enlightenment: every empire ignores dark ages this turn.') } },
  // c142 Fundamentalism: all empires are in a dark age this turn.
  fundamentalism: { at: ['freeProgress'], run(ctx, play) { untargeted(play, 'Fundamentalism'); progressMods(ctx).dark = true; announce(ctx, 'Fundamentalism: every empire is in a dark age this turn.') } },
  // c51 Eureka!: an empire ignores dark ages and wild cards this turn.
  eureka: {
    at: ['freeProgress'],
    run(ctx, play) {
      const e = anyEmpire(ctx, play)
      const m = progressMods(ctx)
      m.eureka = [...(m.eureka ?? []).filter((x) => x !== e.id), e.id]
      announce(ctx, `Eureka!: the ${e.name} ignore dark ages and wild cards this turn.`, e)
    },
  },

  // ---- Manoeuvre (rules version 12): played at the start of the empire's Manoeuvre, on it (AMBIG-22).
  breakthrough: {
    at: ['manoeuvreStart'],
    forMover: true,
    choices(ctx, play) {
      const e = play.acting
      if (!e || play.target !== e.id) return []
      return Object.values(ctx.g.empires).filter((x) => x.id !== e.id && Object.values(ctx.g.areas).some((a) => a.heldBy === x.id)).map((x) => ({ id: x.id, label: `through the ${x.name}` }))
    },
    run(ctx, play) {
      const e = actingTarget(ctx, play)
      const other = play.choice ? ctx.g.empires[play.choice] : null
      if (!other || other.id === e.id) fail('Choose the empire whose areas it breaks through.')
      addActionEffect(e, `breakthrough:${other.id}`, play.marker)
      announce(ctx, `Breakthrough!: the ${e.name} may move through the ${other.name}’s areas, leaving a unit in each, this Manoeuvre.`, e)
    },
  },
  blitzkrieg: manoeuvreCard('blitzkrieg', 'Blitzkrieg', 'every leader is a Tactician and a Strategist', true),
  shortcut: manoeuvreCard('shortcut', 'Shortcut', 'every area costs 1 movement point', true),
  forcedMarch: manoeuvreCard('forcedMarch', 'Forced March', '+2 movement for cavalry, ships and aircraft and +1 for the rest', true),
  massMigration: manoeuvreCard('massMigration', 'Mass Migration', 'its units and leaders may leave any area empty', true),
  godWillProtect: manoeuvreCard('godWillProtect', 'God will protect', 'the areas of empires of its religion are closed to it'),
  lost: manoeuvreCard('lost', 'Lost!', 'every area costs +1 movement point to enter'),
  veniVidiVici: manoeuvreCard('veniVidiVici', 'Veni! Vidi! Vici!', 'the cities it liberates are neither reduced nor disordered', true),
  guerillas: {
    at: ['manoeuvreStart'],
    run(ctx, play) {
      const e = actingTarget(ctx, play)
      addActionEffect(e, 'guerillas', play.marker)
      announce(ctx, `Guerillas: in this Manoeuvre the ${e.name} lose one unit in each area they ${ctx.g.guerillasEverywhere ? 'gain, empty land included' : 'take from another empire'}.`, e)
    },
  },
  shipsInTheNight: manoeuvreCard('shipsInTheNight', 'Ships in the Night', 'its ships and their cargo slip through seas held by others', true),
  // c129 Stolen March: on an area of the holder's own empire; its units (bar the last) move to an adjacent area of either empire. Moving units there stay put this Manoeuvre.
  stolenMarch: {
    at: ['manoeuvreStart'],
    choices(ctx, play) {
      const e = play.acting
      const area = play.target
      if (!e || !area || !ctx.g.areas[area]) return []
      const own = ctx.g.areas[area].heldBy
      if (!own || own === e.id || ctx.g.empires[own]?.owner !== play.player) return []
      if (Object.values(ctx.g.units).filter((u) => u.area === area && u.empireId === own).length < 2) return []
      return (neighboursOf(ctx, area)).filter((a) => isLandArea(ctx, a) && (ctx.g.areas[a]?.heldBy === own || ctx.g.areas[a]?.heldBy === e.id)).map((a) => ({ id: a, label: `to ${areaLabel(ctx, a)}` }))
    },
    run(ctx, play) {
      const e = play.acting
      const area = play.target
      if (!e || !area || !ctx.g.areas[area]) fail('Play Stolen March on an area of yours, at the start of another empire’s Manoeuvre.')
      const holder = ctx.g.areas[area].heldBy
      const mine = holder ? ctx.g.empires[holder] : null
      if (!mine || mine.id === e.id || mine.owner !== play.player) fail('Play Stolen March on an area held by your own empire.')
      const dest = play.choice
      if (!dest || !(neighboursOf(ctx, area)).includes(dest) || !isLandArea(ctx, dest) || ![mine.id, e.id].includes(ctx.g.areas[dest]?.heldBy ?? '')) fail('Choose an adjacent land area of either empire.')
      const units = Object.values(ctx.g.units).filter((u) => u.area === area && u.empireId === mine.id)
      if (units.length < 2) fail('Only units beyond the last one may march.')
      for (const u of units.slice(1)) u.area = dest
      if (Object.values(ctx.g.units).some((u) => u.area === dest && u.empireId === e.id)) addActionEffect(e, `stolenMarch:${dest}`, play.marker)
      announce(ctx, `Stolen March: the ${mine.name} march ${units.length - 1} unit${units.length > 2 ? 's' : ''} from ${areaLabel(ctx, area)} to ${areaLabel(ctx, dest)}.`, mine)
    },
  },

  // ---- Trade (rules version 12): played at the start of the Trade, for the whole action (AMBIG-22).
  sweetDeal: tradeCard('sweetDeal', 'Sweet Deal', 'trade number and Range +1', true),
  // c98 Crack Trader: "play at the start of a trade". Rules version 22: once the partner is chosen, before cards are put up (RULES.md AMBIG-34); before, with the other trade cards.
  crackTrader: {
    at: ['tradeStart', 'tradeBegun'],
    can: (ctx, _player, moment) => (moment === 'tradeBegun') === Boolean(ctx.g.crackTraderAtTrade),
    run(ctx, play) {
      if (!play.answered && (play.moment === 'tradeBegun') !== Boolean(ctx.g.crackTraderAtTrade)) fail(ctx.g.crackTraderAtTrade ? 'Crack Trader can’t be played in a Trade before its partner is chosen.' : 'Crack Trader can’t be played in a Trade once its partner is chosen.')
      tradeCard('crackTrader', 'Crack Trader', 'the winner doubles its progress (+3 at most)', true).run(ctx, play)
    },
  },
  // Rules version 62: these five once the partner is chosen too, until the cards are revealed (AMBIG-220).
  jointVenture: onTradeCard('jointVenture', 'Joint Venture', 'each empire progressing less than 3 levels progresses 1 more', true),
  grifter: onTradeCard('grifter', 'Grifter', 'it may change its card once the cards are shown'),
  multilateralism: onTradeCard('multilateralism', 'Multilateralism', 'it draws a card it may trade instead (1 glory if it wins)'),
  rareCommodity: onTradeCard('rareCommodity', 'Rare Commodity', 'it decides whether the cards change hands'),
  gazumped: onTradeCard('gazumped', 'Gazumped!', 'its first trade card counts double'),
  // c17 Blind Alley: on an empire that may win; the player chooses who goes back the extra level.
  blindAlley: {
    at: ['tradeStart'],
    choices: () => [{ id: 'winner', label: 'the winner goes back the extra level' }, { id: 'partner', label: 'its partner goes back the extra level' }],
    run(ctx, play) {
      const e = tradingEmpire(ctx, play)
      const how = play.choice === 'partner' ? 'partner' : 'winner'
      addActionEffect(e, `blindAlley:${how}`, play.marker)
      announce(ctx, `Blind Alley: if the ${e.name} win this trade, they may go back a level.`, e)
    },
  },
  // c10 Cyberthief: on an empire trading; its player steals the best card that empire takes in the trade.
  cyberthief: {
    at: ['tradeStart'],
    run(ctx, play) {
      const e = tradingEmpire(ctx, play)
      if (e.owner === play.player) fail('Steal from another player’s empire.')
      addActionEffect(e, `cyberthief:${play.player}`, play.marker)
      announce(ctx, `Cyberthief: someone is after the ${e.name}’s trade.`, e)
    },
  },

  // ---- Around marker placement (rules version 12): at the start of the turn, or once all markers are placed, by any player (AMBIG-22).
  // c99 Oy! It's MY go!: you take the turn marker.
  oyMyGo: {
    at: ['turnStart'],
    run(ctx, play) {
      untargeted(play, 'Oy! It’s MY go!')
      ctx.g.firstPlayer = play.player
      announce(ctx, `Oy! It’s MY go!: ${playerName(ctx, play.player)} takes the turn marker.`)
    },
  },
  // c30 Vibrant Dynasty: on a player; one more marker not in front of an empire this turn.
  vibrantDynasty: {
    at: ['turnStart'],
    run(ctx, play) {
      const p = targetPlayer(ctx, play)
      const tc = turnCards(ctx)
      tc.vibrant = [...(tc.vibrant ?? []), p]
      announce(ctx, `Vibrant Dynasty: ${playerName(ctx, p)} may place one more marker this turn.`)
    },
  },
  // c39 Slept in: reveal a marker; every marker of that action (every Wild card, on one) is a pass this turn.
  sleptIn: {
    at: ['markersPlaced'],
    choices: (ctx, play) => markerChoices(ctx, play),
    run(ctx, play) {
      const m = chosenMarker(ctx, play)
      const hit = ctx.g.markers.filter((x) => !x.flipped && x.face === m.face)
      for (const x of hit) {
        x.flipped = true
        x.usedAs = 'pass'
      }
      announce(ctx, `Slept in: the marker shows ${faceName(m.face)}; ${hit.length} marker${hit.length > 1 ? 's' : ''} of that kind pass this turn.`)
      say(ctx, `Passing: ${list(hit.map((x) => (x.empireId ? `the ${ctx.g.empires[x.empireId]?.name ?? x.empireId}` : playerName(ctx, x.owner))))}.`)
    },
  },
  // c71 Time Wrinkle: reveal a marker; every empire with that marker may do the action again once all have done it.
  timeWrinkle: {
    at: ['markersPlaced'],
    choices: (ctx, play) => markerChoices(ctx, play),
    run(ctx, play) {
      const m = chosenMarker(ctx, play)
      const tc = turnCards(ctx)
      tc.wrinkle = [...(tc.wrinkle ?? []), { face: m.face, done: [] }]
      announce(ctx, `Time Wrinkle: the marker shows ${faceName(m.face)}; every empire with that marker may do it twice this turn.`)
    },
  },
  // c5 Bless the meek: on a player; at Harvest, every empire scoring more than their best gives them 1 glory.
  blessTheMeek: {
    at: ['markersPlaced'],
    run(ctx, play) {
      const p = targetPlayer(ctx, play)
      const gm = gloryMods(ctx)
      gm.meek = [...(gm.meek ?? []), p]
      announce(ctx, `Bless the meek: the empires that outscore ${playerName(ctx, p)}’s best this Harvest each give them 1 glory.`)
    },
  },
  // c49 Side Kick: two empires score each other's Harvest glory.
  sideKick: {
    at: ['markersPlaced'],
    choices: (ctx, play) => otherEmpires(ctx, play, false),
    run(ctx, play) {
      const [a, b] = twoEmpires(ctx, play, false)
      const gm = gloryMods(ctx)
      gm.sideKick = [...(gm.sideKick ?? []), [a.id, b.id]]
      announce(ctx, `Side Kick: the ${a.name} and the ${b.name} score each other’s glory this Harvest.`)
    },
  },
  // c121 Partner in Crime: an empire and another player's empire each add half the other's Harvest glory.
  partnerInCrime: {
    at: ['markersPlaced'],
    choices: (ctx, play) => otherEmpires(ctx, play, true),
    run(ctx, play) {
      const [a, b] = twoEmpires(ctx, play, true)
      const gm = gloryMods(ctx)
      gm.partners = [...(gm.partners ?? []), [a.id, b.id]]
      announce(ctx, `Partner in Crime: the ${a.name} and the ${b.name} each add half the other’s glory this Harvest.`)
    },
  },
  // c131 Bribed Minister: on a player; they see another player's markers and place theirs again.
  bribedMinister: {
    at: ['markersPlaced'],
    choices(ctx, play) {
      if (!play.target || !ctx.g.players[play.target]) return []
      return Object.keys(ctx.g.players).filter((p) => p !== play.target).map((p) => ({ id: p, label: `see ${playerName(ctx, p)}’s markers` }))
    },
    run(ctx, play) {
      const p = targetPlayer(ctx, play)
      const peek = play.choice
      if (!peek || peek === p || !ctx.g.players[peek]) fail('Choose another player whose markers they see.')
      turnCards(ctx).bribed = { player: p, peek }
      announce(ctx, `Bribed Minister: ${playerName(ctx, p)} sees ${playerName(ctx, peek)}’s markers and may change theirs.`)
    },
  },

  // ---- Destiny, Start empire and the end of an action (rules version 12).
  // c72 Corrupt Administration: before a player draws in Destiny, 3 fewer cards.
  corruptAdministration: {
    at: ['destinyStart'],
    run(ctx, play) {
      const p = markerOwnerTarget(ctx, play, 'Corrupt Administration')
      const corrupt = ctx.g.empires[ctx.g.markers.find((mk) => mk.id === play.marker)?.empireId ?? '']
      if (corrupt) barredByJustRule(ctx, corrupt, 'Corrupt Administration')
      markerEffect(ctx, play, 'corrupt')
      announce(ctx, `Corrupt Administration: ${playerName(ctx, p)} draws 3 fewer cards this Destiny.`)
    },
  },
  // c37 Shooting Star: on a player starting an empire; a card pick above its leader number and it doesn't start.
  // From rules version 18 (`GameData.starAfterChoice`) it is played once the empire is chosen, before it sets up.
  shootingStar: {
    at: ['startStart', 'startPicked'],
    can: (ctx, _player, moment) => (moment === 'startPicked' ? Boolean(pickedStart(ctx)) : !ctx.g.starAfterChoice),
    run(ctx, play) {
      const p = markerOwnerTarget(ctx, play, 'Shooting Star')
      markerEffect(ctx, play, 'shootingStar')
      const picked = play.moment === 'startPicked' ? pickedStart(ctx) : null
      announce(ctx, picked ? `Shooting Star: an omen hangs over the ${cardById(picked.cardId).empire.name} (leader number ${cardById(picked.cardId).empire.leaders}).` : `Shooting Star: an omen hangs over the empire ${playerName(ctx, p)} would start.`)
    },
  },
  // c13 Rare Conjunction: on an empire finishing its action; it may carry it out again.
  rareConjunction: {
    at: ['actionEnd'],
    run(ctx, play) {
      const e = actingTarget(ctx, play)
      const m = ctx.g.markers.find((x) => x.id === play.marker)
      const action = m?.usedAs
      if (!m || !action || action === 'pass' || action === 'vote') fail('Play this as an empire finishes its action.')
      turnCards(ctx).again = { marker: m.id, action }
      announce(ctx, `Rare Conjunction: the ${e.name} may act again.`, e)
    },
  },
  // c50 Vitesse!: on an empire at the end of its action; it may carry out any other action at once.
  vitesse: {
    at: ['actionEnd'],
    choices(ctx, play) {
      const m = ctx.g.markers.find((x) => x.id === play.marker)
      if (!m || !play.acting || play.target !== play.acting.id) return []
      return (['production', 'trade', 'manoeuvre', 'destiny', 'civilise'] as const).filter((a) => a !== m.usedAs).map((a) => ({ id: a, label: a[0].toUpperCase() + a.slice(1) }))
    },
    run(ctx, play) {
      const e = actingTarget(ctx, play)
      const m = ctx.g.markers.find((x) => x.id === play.marker)
      const action = play.choice as 'production' | 'trade' | 'manoeuvre' | 'destiny' | 'civilise' | undefined
      if (!m || !action || !['production', 'trade', 'manoeuvre', 'destiny', 'civilise'].includes(action) || action === m.usedAs) fail('Choose another action for it.')
      turnCards(ctx).again = { marker: m.id, action }
      announce(ctx, `Vitesse!: the ${e.name} go straight on to ${action}.`, e)
    },
  },
  // c46 Conservator: played at the start of the empire's Manoeuvre; areas it liberates keep their fort and artefacts, now its own.
  conservator: manoeuvreCard('conservator', 'Conservator', 'the areas it liberates keep their fort and artefacts', true),
  // c9, c19, c116: an assassination attempt in the player's own Civilise, with 4, 3 or 3 picks (c116: against two leaders, one after the other).
  accidentProne: assassinCard('I’m very accident prone Officer', 4, 1),
  openWindow: assassinCard('Open window?', 3, 1),
  thisKnife: assassinCard('What, this knife?', 3, 2),
  // c45, c65 Uprising: in your Civilise, on an empire in Range; picks against its leader number (engine/assassination.ts).
  uprising4: uprisingCard(4),
  uprising3: uprisingCard(3),
  // c124 Lateral Thought: on a player (yourself, in your Civilise): draw 5 keep 1, draw 4 keep 2, or draw 3 keep 3.
  lateralThought: {
    at: ['civilise'],
    choices: () => [{ id: '5', label: 'draw 5, keep 1' }, { id: '4', label: 'draw 4, keep 2' }, { id: '3', label: 'draw 3, keep all 3' }],
    run(ctx, play) {
      const st = ctx.g.step
      if (st.kind !== 'civilise' || st.player !== play.player) fail('Play Lateral Thought in your own Civilise.')
      if (play.target && play.target !== play.player) fail('Play Lateral Thought on yourself.')
      const n = Number(play.choice)
      if (![3, 4, 5].includes(n)) fail('Choose how many cards to draw.')
      const cards: number[] = []
      for (let i = 0; i < n; i++) {
        const c = drawCard(ctx)
        if (c !== null) cards.push(c)
      }
      const keep = Math.min(cards.length, 6 - n)
      if (keep === cards.length) ctx.g.players[play.player].hand.push(...cards)
      else st.lateral = { cards, keep }
      announce(ctx, `Lateral Thought: ${playerName(ctx, play.player)} draws ${cards.length} and keeps ${keep}.`)
    },
  },
  // c7 Kismet: on the player drawing in Destiny; one card at a time, up to 3 thrown back (engine/destiny.ts).
  kismet: {
    at: ['destinyStart'],
    inPlan: true,
    run(ctx, play) {
      const p = markerOwnerTarget(ctx, play, 'Kismet')
      markerEffect(ctx, play, 'kismet')
      announce(ctx, `Kismet: ${playerName(ctx, p)} draws one card at a time this Destiny.`)
    },
  },
  // c78 Phoenix: on an empire being discarded; its owner may start another empire at once.
  phoenix: {
    at: ['discard'],
    run(ctx, play) {
      const e = actingTarget(ctx, play)
      markerEffect(ctx, play, 'phoenix')
      announce(ctx, `Phoenix: from the ashes of the ${e.name}, a new empire may rise.`, e)
    },
  },
  // c161 Golden Age: on a land area of an empire with no disorder; an artist, builder, philosopher and scientist there this turn.
  goldenAge: {
    at: ['civilise', 'destiny', 'production', 'productionStart', 'manoeuvreStart', 'tradeStart', 'destinyStart', 'actionEnd', 'freeProgress', 'harvest', 'turnStart', 'markersPlaced'],
    helpsHolder: true,
    run(ctx, play) {
      const area = play.target
      if (!area || !ctx.g.areas[area] || !isLandArea(ctx, area)) fail('Put the Golden Age marker on a land area.')
      const holder = ctx.g.areas[area].heldBy
      const e = holder ? ctx.g.empires[holder] : null
      if (!e) fail('Put it in an empire’s area.')
      if (Object.values(ctx.g.areas).some((a) => a.heldBy === e.id && a.disordered)) fail(`The ${e.name} have disorder: no Golden Age for them.`)
      if (ctx.g.goldenAge?.turn === ctx.g.turn && controllerOf(ctx, ctx.g.goldenAge.area) === ctx.g.goldenAge.empireId) fail('The Golden Age marker is already on the map.')
      ctx.g.goldenAge = { area, empireId: e.id, turn: ctx.g.turn }
      announce(ctx, `A Golden Age dawns in ${areaLabel(ctx, area)} for the ${e.name}.`, e)
    },
  },
  // c164 Eavesdropper: on an empire; its player sees that empire's units and its owner's cards (in the choices).
  eavesdropper: {
    at: ['civilise', 'destiny', 'production', 'productionStart', 'manoeuvreStart', 'tradeStart', 'destinyStart', 'actionEnd', 'freeProgress', 'harvest', 'turnStart', 'markersPlaced', 'conflict'],
    choices(ctx, play) {
      const e = play.target ? ctx.g.empires[play.target] : null
      if (!e || e.owner === play.player) return []
      const hand = ctx.g.players[e.owner].hand.map((c) => `${cardById(c).empire.name} (${cardById(c).value})`)
      return [{ id: 'seen', label: `their cards: ${hand.join(', ') || 'none'}` }]
    },
    run(ctx, play) {
      const e = targetEmpire(ctx, play)
      if (e.owner === play.player) fail('Listen in on another player’s empire.')
      announce(ctx, `Eavesdropper: ${playerName(ctx, play.player)} listens in on the ${e.name}.`)
    },
  },
  // c141 Friendly Natives: on a leaderless non-capital area at the start of a Start empire; if it is a start area, its units all convert.
  // From rules version 16 (`GameData.chosenStart`) it is played once the empire is chosen, on one of its start areas with units to win over.
  friendlyNatives: {
    at: ['startStart', 'startChosen'],
    can: (ctx, _player, moment) => (moment === 'startChosen' ? nativesChoices(ctx).length > 0 : !ctx.g.chosenStart),
    run(ctx, play) {
      const area = play.target
      if (!area || !ctx.g.areas[area] || !isLandArea(ctx, area)) fail('Play Friendly Natives on a land area.')
      if (ctx.g.areas[area].capitalOf || Object.values(ctx.g.leaders).some((l) => l.area === area)) fail('Play Friendly Natives on a leaderless area that is no capital.')
      if (play.moment === 'startChosen') {
        const e = play.acting
        if (!e || !startsOf(e).includes(area)) fail(`Play Friendly Natives on a start area of the ${e?.name ?? 'new empire'}.`)
        if (!nativesAreas(ctx, [area], e.id).length) fail(`No units in ${areaLabel(ctx, area)} to win over.`)
      }
      markerEffect(ctx, play, `friendlyNatives:${area}`)
      announce(ctx, `Friendly Natives: the people of ${areaLabel(ctx, area)} will welcome ${play.acting ? `the ${play.acting.name}` : 'a new empire'}.`)
    },
  },
  // c140 Loyal Satrap: on an area during Start empire; its units can't be converted this action.
  // From rules version 16 it is played once the empire is chosen, on one of its start areas with other units in it.
  loyalSatrap: {
    at: ['startStart', 'startChosen'],
    can: (ctx, _player, moment) => (moment === 'startChosen' ? satrapChoices(ctx).length > 0 : !ctx.g.chosenStart),
    run(ctx, play) {
      const area = play.target
      if (!area || !ctx.g.areas[area]) fail('Play Loyal Satrap on an area.')
      if (play.moment === 'startChosen') {
        const e = play.acting
        if (!e || !startsOf(e).includes(area)) fail(`Play Loyal Satrap on a start area of the ${e?.name ?? 'new empire'}.`)
        if (!unitsIn(ctx, area).some((u) => u.empireId !== e.id)) fail(`No units in ${areaLabel(ctx, area)} to keep loyal.`)
      }
      markerEffect(ctx, play, `loyalSatrap:${area}`)
      announce(ctx, `Loyal Satrap: ${areaLabel(ctx, area)} stays loyal.`)
    },
  },
  // c22 Counterspy: in your Civilise, on another player; you see their hand and take a card.
  counterspy: {
    at: ['civilise'],
    choices(ctx, play) {
      const t = play.target
      if (!t || t === play.player || !ctx.g.players[t]) return []
      return ctx.g.players[t].hand.filter((c) => c !== play.cardId).map((c) => ({ id: String(c), label: `take ${cardById(c).empire.name} (${cardById(c).value})` }))
    },
    run(ctx, play) {
      const t = targetPlayer(ctx, play)
      if (t === play.player) fail('Play Counterspy on another player.')
      const c = Number(play.choice)
      const hand = ctx.g.players[t].hand
      if (!hand.includes(c)) fail('Take one of their cards.')
      ctx.g.players[t].hand = hand.filter((x) => x !== c)
      ctx.g.players[play.player].hand.push(c)
      announce(ctx, `Counterspy: ${playerName(ctx, play.player)} looks through ${playerName(ctx, t)}’s cards and takes one.`)
    },
  },

  // c100 Drought (P): halve all its income from land areas (cities included) this action. Played before its income (AMBIG-22).
  drought: {
    at: ['productionStart'],
    run(ctx, play) {
      const e = actingTarget(ctx, play)
      addActionEffect(e, 'drought', play.marker)
      chronicle(ctx, { kind: 'event', text: `Drought: the ${e.name}’s land yields half this Production.`, players: [e.owner], empires: [e.id] })
    },
  },

  // c25 Something's Fishy (P): at the start of Production, sea and ocean areas (oil there too) earn half this action.
  somethingsFishy: {
    at: ['productionStart'],
    run(ctx, play) {
      const e = play.acting
      if (!e) fail('Something’s Fishy is played at the start of an empire’s Production.')
      if (!ctx.g.lateSpecials) fail('Sea and ocean areas earn no income in this game.')
      addActionEffect(e, 'somethingsFishy', play.marker)
      chronicle(ctx, { kind: 'event', text: `Something’s fishy: the ${e.name}’s seas yield half this Production.`, players: [e.owner], empires: [e.id] })
    },
  },

  // c158 Fruits de Mer (P): on an empire during Production, double its income from sea and ocean areas (oil included). Own moment, after the income: the extra is paid.
  fruitsDeMer: {
    at: ['production'],
    run(ctx, play) {
      const e = targetEmpire(ctx, play)
      ownActing(play, e)
      const income = incomeOf(ctx, e)
      const sea = income.areas.filter((a) => isWaterArea(ctx, a.area)).reduce((n, a) => n + a.value, 0)
      const extra = Math.floor(sea / 2 ** income.halvings.length + 0.5)
      if (extra <= 0) fail(`${e.name} earn nothing from the sea this Production.`)
      addMoney(e, extra)
      chronicle(ctx, { kind: 'eventMoney', text: `${e.name} gain ${extra} money: fruits de mer.`, players: [e.owner], empires: [e.id], data: { amount: extra, why: 'fruits de mer' } })
    },
  },
  // c104 Infiltration: any time, the event on an empire's card in play, if it could be played now; the card stays.
  infiltration: {
    at: ALL_MOMENTS,
    can: (ctx, player, moment, acting = null) => infiltrable(ctx, moment, { player, acting }).length > 0,
    choices(ctx, play) {
      const out: EventChoice[] = []
      for (const e of infiltrable(ctx, play.moment)) {
        const name = `${cardById(e.cardId).event.name} (the ${e.name}’ card)`
        const inner = ceEventEffect(ctx.g, e.cardId)!
        let own: EventChoice[] = []
        try {
          own = inner.choices?.(ctx, { ...play, cardId: e.cardId }) ?? []
        } catch (err) {
          if (!(err instanceof RuleError)) throw err
          continue
        }
        if (own.length) for (const o of own) out.push({ id: `${e.id}>${o.id}`, label: `${name}: ${o.label}`, ...(o.sum ? { sum: { ...o.sum, prefix: `${e.id}>${o.sum.prefix}` } } : {}) })
        else out.push({ id: e.id, label: name })
      }
      return out
    },
    run(ctx, play) {
      const [empireId, choice] = infiltrationParts(play.choice)
      const e = ctx.g.empires[empireId]
      if (!e || !(play.answered || infiltrable(ctx, play.moment).some((x) => x.id === e.id))) fail('Infiltration: choose an empire whose card’s event could be played now.')
      const inner = ceEventEffect(ctx.g, e.cardId)!
      const name = cardById(e.cardId).event.name
      announce(ctx, `Infiltration: ${playerName(ctx, play.player)} play ${name} from the ${e.name}’ card.`, e)
      inner.run(ctx, { ...play, cardId: e.cardId, played: play.cardId, ...(choice ? { choice } : { choice: undefined }) })
    },
  },
  // c28 Blowback, c138 Intervention: played only in answer to another event being played (engine/reactions.ts).
  blowback: {
    at: [],
    run: () => fail('Blowback is played when another player plays an event: in answer to it.'),
  },
  intervention: {
    at: [],
    run: () => fail('Intervention is played when an event is played that picks a card from the deck: in answer to it.'),
  },
  // c43 Nine Lives: on a player who drew a card into their hand this turn; they may throw it back and draw another.
  nineLives: {
    at: ['actionEnd', 'destiny', 'civilise', 'production'],
    can: (ctx) => Object.keys(ctx.g.players).some((p) => nineLivesCard(ctx, p) !== null),
    run(ctx, play) {
      const p = targetPlayer(ctx, play)
      const c = nineLivesCard(ctx, p)
      if (c === null) fail(`${playerName(ctx, p)} hold no card drawn this turn.`)
      if (p === play.player) redraw(ctx, p, c)
      else {
        ctx.g.nineLives = { player: p, cardId: c }
        announce(ctx, `Nine Lives: ${playerName(ctx, p)} may throw back the card they drew and draw another.`)
      }
    },
  },
  // c87 Miracle Cure (its alternative to cancelling Plague): a leader removed this turn stays on the map, with its empire's units.
  miracleCure: {
    at: ['conflict', 'actionEnd', 'civilise', 'destiny', 'production', 'harvest'],
    can: (ctx) => curable(ctx).length > 0,
    choices(ctx, play) {
      return curable(ctx, play.target).flatMap((x) => cureAreas(ctx, x.leader).map((a) => ({ id: `${x.leader.id}@${a}`, label: `${x.leader.name} in ${areaLabel(ctx, a)}` })))
    },
    run(ctx, play) {
      const e = targetEmpire(ctx, play)
      const [id, area] = (play.choice ?? '').split('@')
      const x = curable(ctx, e.id).find((c) => c.leader.id === id)
      if (!x || !cureAreas(ctx, x.leader).includes(area)) fail('Miracle Cure: choose a leader of this empire removed this turn, and where it stays.')
      ctx.g.leaders[id] = { ...x.leader, area }
      if (x.elite) e.elites += 1
      ctx.g.lostLeaders = (ctx.g.lostLeaders ?? []).filter((c) => c !== x)
      announce(ctx, `Miracle Cure: ${x.leader.name} of the ${e.name} lives, in ${areaLabel(ctx, area)}.`, e)
      if (x.elite) say(ctx, `${e.name} also get back the elite marker lost with ${x.leader.name}.`)
    },
  },
  // c79 Secret Mobilisation: on an empire starting Production; what it builds this action is kept in reserve on its card.
  secretMobilisation: {
    at: ['productionStart'],
    inPlan: true,
    run(ctx, play) {
      beforeBuilding(ctx)
      const e = actingTarget(ctx, play)
      addActionEffect(e, 'secretMobilisation', play.marker)
      announce(ctx, `Secret Mobilisation: the ${e.name} build in secret this Production.`, e)
    },
  },
  // c77 La Belle Alliance: on 2 empires at the start of a Manoeuvre; their markers shown, and this turn they pass through each other's areas but don't stop in them.
  laBelleAlliance: {
    at: ['manoeuvreStart'],
    choices: (ctx, play) => otherEmpires(ctx, play, false),
    run(ctx, play) {
      const [a, b] = twoEmpires(ctx, play, false)
      const tc = turnCards(ctx)
      if (tc.alliances?.some(([x, y]) => [x, y].includes(a.id) && [x, y].includes(b.id))) fail('They are already allied this turn.')
      tc.alliances = [...(tc.alliances ?? []), [a.id, b.id]]
      const faces = ctx.g.markers.filter((m) => !m.flipped && (m.empireId === a.id || m.empireId === b.id)).map((m) => `${ctx.g.empires[m.empireId!].name}: ${faceName(m.face)}`)
      announce(ctx, `La Belle Alliance: the ${a.name} and the ${b.name} are allied this turn.${faces.length ? ` Their markers are turned face-up (${faces.join(', ')}).` : ''}`, a)
    },
  },
}
