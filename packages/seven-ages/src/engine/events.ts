// Event cards (08.002-08.006). The sample events with a `hook` and, from
// rules version 7, the CE events in data/cards/ce/events.ts (effects in
// ./cardEvents.ts) do something; the rest are announced and discarded. An
// event may be played at the player's own moments only: the acting player's
// Civilise (08.001) or Destiny, and from version 7 their own Start empire
// set-up and Production. From version 11, in a hotseat room, the players
// involved in a CE event may cancel it before it takes effect
// (./reactions.ts). Other timings (∞ during another player's action, the
// other reactions) are not offered yet (RULES.md AMBIG-15).

import { CE_ID_BASE } from '../data/cards/ce/index.ts'
import { CE_EVENT_FAMILY, CE_EVENT_FAMILY_V12, CE_EVENT_FAMILY_V13, CE_EVENT_FAMILY_V9 } from '../data/cards/ce/events.ts'
import { cardById } from '../data/cards/index.ts'
import { findEventHook, registerCoreEvent } from '../expansions.ts'
import type { Empire, GameData, PlayedEvent, PlayerId, ReactionPlay } from '../types.ts'
import { CE_EVENT_EFFECTS, chosenSum, playedAt, type CeEventEffect, type EventChoice, type EventMoment } from './cardEvents.ts'
import { CE_EVENT_EFFECTS_V9, viziersLocked } from './cardEventsMore.ts'
import { CE_EVENT_EFFECTS_V12 } from './cardEventsReact.ts'
import { recordBattleCard } from './battleCards.ts'
import { chronicle, fail, playerName, say, type Ctx } from './context.ts'
import { censureEvent, mayBeCensured, refuseCensuredEvent } from './artefactChoices.ts'
import { openReaction, reactionPossible, tryOut } from './reactions.ts'
import { addMoney, areasOf, disorder, drawCheck, drawInto, inRangeOfEmpire, ix } from './query.ts'

registerCoreEvent('goldMine', (ctx, play) => {
  const e = ctx.g.empires[play.target ?? '']
  if (!e) fail('Gold mine needs a target empire.')
  const value = drawCheck(ctx)
  addMoney(e, value)
  say(ctx, `Gold mine: ${e.name} gain ${value} money.`)
})

registerCoreEvent('kismet', (ctx, play) => {
  const drawn = drawInto(ctx, play.player, 2)
  say(ctx, `Kismet! ${playerName(ctx, play.player)} draw ${drawn.length} cards.`)
})

registerCoreEvent('plague', (ctx, play) => {
  const target = play.target ?? ''
  const owner = Object.values(ctx.g.empires).find((e) => areasOf(ctx, e.id).includes(target))
  if (!owner || !ix(ctx).area.get(target)) fail('Plague needs an area of an empire as its target.')
  disorder(ctx, target, 'plague')
})

/** The player's own moment the current step is, if it is one (rules version 7 adds Production and Start empire). */
export function eventMoment(ctx: Ctx, player: PlayerId): { moment: EventMoment; acting: Empire | null; marker: string | null } | null {
  const g = ctx.g
  // A window other players are asked in (rules version 12, hotseat: ./windows.ts).
  if (g.window) return g.window.asked[0] === player ? { moment: g.window.moment, acting: g.window.empireId ? g.empires[g.window.empireId] ?? null : null, marker: g.window.marker } : null
  const step = g.step
  // Rules version 62 (hotseat): either side of a trade may play its trade cards until it has put its card up (RULES.md AMBIG-220).
  if (step.kind === 'trade' && g.tradeCardsOnTrade && g.moreReactions && step.trade.round === 1 && step.trade.waiting.includes(player)) return { moment: 'tradeBegun', acting: g.empires[step.trade.empireId] ?? null, marker: step.marker }
  if (!('player' in step) || step.player !== player) return null
  if (step.kind === 'civilise') return { moment: 'civilise', acting: step.empireId ? g.empires[step.empireId] ?? null : null, marker: step.marker }
  if (step.kind === 'destiny') {
    const marker = g.markers.find((m) => m.id === step.marker)
    return { moment: 'destiny', acting: marker?.empireId ? g.empires[marker.empireId] ?? null : null, marker: step.marker }
  }
  if (!g.cardEvents) return null
  if (step.kind === 'build' || step.kind === 'maintain') return { moment: 'production', acting: g.empires[step.empireId] ?? null, marker: step.marker }
  if (step.kind === 'setup' && step.stage === 'build') return { moment: 'setup', acting: g.empires[step.empireId] ?? null, marker: step.marker }
  if (step.kind === 'startEmpire') return { moment: 'startEmpire', acting: null, marker: step.marker }
  // Choosing whom to trade with still counts as the start of the Trade (rules version 12, hotseat): the trader may play its trade cards there too, with the partners in view (Lior, 2026-12-17).
  if (step.kind === 'tradePartner' && g.moreReactions && !step.again) return { moment: 'tradeStart', acting: g.empires[step.empireId] ?? null, marker: step.marker }
  // Planning the movement is still the start of the Manoeuvre until a unit has moved (rules version 32, hotseat; Lior, 2026-12-24).
  if (step.kind === 'move' && g.cardsInPlan && g.moreReactions && atManoeuvreStart(g, step)) return { moment: 'manoeuvreStart', acting: g.empires[step.empireId] ?? null, marker: step.marker }
  return null
}

/** A Manoeuvre action in its first movement, with nothing moved and no disorder removed yet. */
function atManoeuvreStart(g: GameData, step: Extract<GameData['step'], { kind: 'move' }>): boolean {
  return step.pass === 1 && !step.strategistOnly && step.specialLeft === 0 && !g.disorderRemovedThisPass && !Object.values(g.units).some((u) => u.empireId === step.empireId && (u.mp > 0 || u.landed))
}

/** The quick-guide letter (08.002) each moment counts as. */
export const MOMENT_TIMING: Record<EventMoment, string> = { civilise: 'civilise', destiny: 'destiny', production: 'production', setup: 'start', startEmpire: 'start', productionStart: 'production', manoeuvreStart: 'manoeuvre', tradeStart: 'trade', freeProgress: 'any', harvest: 'harvest', conflict: 'manoeuvre', turnStart: 'any', markersPlaced: 'any', destinyStart: 'destiny', startStart: 'start', startPicked: 'start', startChosen: 'start', actionEnd: 'any', discard: 'discard', retreat: 'manoeuvre', tradeBegun: 'trade', lastStand: 'manoeuvre' }
const MOMENT_LABEL: Record<EventMoment, string> = { civilise: 'Civilise', destiny: 'Destiny', production: 'Production', setup: 'Start empire', startEmpire: 'Start empire', productionStart: 'the start of Production', manoeuvreStart: 'the start of a Manoeuvre', tradeStart: 'the start of a Trade', freeProgress: 'Free progress', harvest: 'the start of Harvest glory', conflict: 'conflict resolution', turnStart: 'the start of the turn', markersPlaced: 'the end of marker placement', destinyStart: 'the start of a Destiny', startStart: 'the start of a Start empire', startPicked: 'Start empire, once the empire is chosen', startChosen: 'Start empire, once the empire is chosen', actionEnd: 'the end of an action', discard: 'Discard empire', retreat: 'a retreat', tradeBegun: 'a trade, once the partner is chosen', lastStand: 'the end of a conflict' }

/** The CE effect a card's event runs in this game, if any (rules version 7; the cards that needed more engine work from version 9). */
export function ceEventEffect(g: { cardEvents?: boolean; moreCardEvents?: boolean; moreReactions?: boolean; deepReactions?: boolean }, cardId: number): CeEventEffect | null {
  if (!g.cardEvents || cardId < CE_ID_BASE || cardId > CE_ID_BASE + 999) return null
  const no = cardId - CE_ID_BASE
  const family = CE_EVENT_FAMILY[no]
  if (family) return CE_EVENT_EFFECTS[family] ?? null
  const more = g.moreCardEvents ? CE_EVENT_FAMILY_V9[no] : undefined
  if (more) return CE_EVENT_EFFECTS_V9[more] ?? null
  const react = g.moreReactions ? (CE_EVENT_FAMILY_V12[no] ?? (g.deepReactions ? CE_EVENT_FAMILY_V13[no] : undefined)) : undefined
  return react ? (CE_EVENT_EFFECTS_V12[react] ?? null) : null
}

/** The ids a PLAY_EVENT's `choice` names: one, or several joined by `|` for an event that takes several (`CeEventEffect.pick`). */
export function choiceIds(choice: string | undefined): string[] {
  return choice ? choice.split('|') : []
}

/**
 * Whether playing the event draws from the deck, so a plan can't preview it:
 * the CE effects that pick a card or disorder an area (Just rule and
 * Confucianism may check a card), and every sample-set hook (Gold mine,
 * Kismet!, Plague). An event with no effect yet is just discarded.
 */
export function eventIsRandom(g: { cardEvents?: boolean; moreCardEvents?: boolean; reactions?: boolean; moreReactions?: boolean; deepReactions?: boolean; players: GameData['players']; printedArtefacts?: boolean; unitedNations?: string | null; empires?: GameData['empires'] }, cardId: number, player?: PlayerId): boolean {
  const effect = ceEventEffect(g, cardId)
  if (effect) return Boolean(effect.random || effect.sends || (player && (reactionPossible(g, player, cardId) || mayBeCensured(g, player, cardId))))
  return Boolean(cardById(cardId).event.hook)
}

/** The second choices the player has for an event on this target (empty = none to make). */
export function eventChoices(ctx: Ctx, player: PlayerId, cardId: number, target: string | undefined): EventChoice[] {
  const effect = ceEventEffect(ctx.g, cardId)
  const at = eventMoment(ctx, player)
  if (!effect?.choices || !at) return []
  return effect.choices(ctx, { player, cardId, target, moment: at.moment, acting: at.acting, marker: at.marker })
}

/** How an event refuses a moment that isn't its own, whatever its target (view/eventTargets.ts reads it). */
export const WRONG_MOMENT = 'can’t be played in'
/** How any event is refused when it isn't the player's moment at all (read there too). */
export const NOT_YOUR_MOMENT = 'You may play an event only'

export function playEvent(ctx: Ctx, player: PlayerId, cardId: number, target: string | undefined, choice?: string): void {
  const g = ctx.g
  const card = cardById(cardId)
  const timing = card.event.timing
  const at = eventMoment(ctx, player)
  if (!at) fail(g.cardEvents ? `${NOT_YOUR_MOMENT} at your own moment: your Civilise, Destiny, Start empire or Production.` : `${NOT_YOUR_MOMENT} in your own Civilise (or a Destiny event in your Destiny).`)
  if (!timing.includes(MOMENT_TIMING[at.moment] as never) && !timing.includes('any')) fail(`${card.event.name} ${WRONG_MOMENT} ${MOMENT_LABEL[at.moment]}.`)
  const effect = ceEventEffect(g, cardId)
  if (effect && !playedAt(g, effect, at.moment)) fail(`${card.event.name} ${WRONG_MOMENT} ${MOMENT_LABEL[at.moment]} yet (only its own moment is in this version).`)
  if (!g.players[player].hand.includes(cardId)) fail('That card is not in your hand.')
  const acting = at.moment === 'civilise' ? at.acting : null
  // Option 8 (08.009): events in Civilise only on empires within Range of the acting empire.
  if (ctx.opts.takeThat !== 'off' && acting && target && g.empires[target] && target !== acting.id && !inRangeOfEmpire(ctx, acting, target)) {
    fail('Take that!: the target empire is out of Range.')
  }
  const play = { player, cardId, target, choice, moment: at.moment, acting: at.acting, marker: at.marker }
  if (effect) {
    const options = effect.choices?.(ctx, play) ?? []
    if (effect.pick && options.length) {
      // Several at once: each one of the choices, none twice, at most `pick`.
      const ids = choiceIds(choice)
      if (!ids.length || ids.length > effect.pick || new Set(ids).size !== ids.length || ids.some((id) => !options.some((o) => o.id === id))) fail(`${card.event.name}: choose up to ${effect.pick} of ${options.map((o) => o.label).join(', ')}.`)
    } else if (options.length && !options.some((o) => o.id === choice || chosenSum(o, choice) !== null)) fail(`${card.event.name}: choose ${options.map((o) => o.label).join(' or ')}.`)
  }
  if (viziersLocked(ctx, player, cardId, at.marker)) fail(`${card.event.name} was picked up in this action: it can’t be played until a later one.`)
  refuseCensuredEvent(ctx, player, cardId, at.marker)
  const hand = g.players[player].hand
  hand.splice(hand.indexOf(cardId), 1)
  g.discard.push(cardId)
  const hook = effect ? null : card.event.hook ? findEventHook(ctx, card.event.hook) : null
  chronicle(ctx, {
    kind: 'event',
    text: `${playerName(ctx, player)} played ${card.event.name}${target ? ` on ${g.empires[target]?.name ?? ix(ctx).area.get(target)?.name ?? playerName(ctx, target)}` : ''}.`,
    players: [player],
    data: { cardId, event: card.event.name, target: target ?? null, ...(choice ? { choice } : {}), implemented: Boolean(hook || effect) },
  })
  recordBattleCard(ctx, play)
  const rec = recordPlay(ctx, { seq: g.chronicle[g.chronicle.length - 1].seq, turn: g.turn, player, cardId, ...(target ? { target } : {}), ...(at.marker ? { marker: at.marker } : {}) })
  const watch = watchEffect(ctx)
  if (effect) {
    const waiting: ReactionPlay = { player, cardId, target, ...(choice ? { choice } : {}), moment: at.moment, acting: at.acting?.id ?? null, marker: at.marker }
    // The United Nations may be asked about it first (rules version 46), once the rules would have it.
    if (ctx.g.printedArtefacts && ctx.g.unitedNations) {
      tryOut(ctx, (c) => runEventPlay(c, waiting, true, true))
      if (censureEvent(ctx, waiting)) {
        rec.waiting = true
        return
      }
    }
    if (openReaction(ctx, waiting, (c) => runEventPlay(c, waiting, true, true))) {
      rec.waiting = true
      return
    }
    effect.run(ctx, play)
  }
  else if (hook) hook(ctx, { player, cardId, target, acting })
  else say(ctx, `(${card.event.name} has no effect in this version: “${card.event.text}”.)`)
  watch(rec)
}

/** An event the United Nations were asked about goes on: without effect if its player took the censure, else as any event (others may still react to it). */
export function resumeCensuredEvent(ctx: Ctx, play: ReactionPlay, accepted: boolean): void {
  if (!accepted && openReaction(ctx, play, (c) => runEventPlay(c, play, true, true))) return
  runEventPlay(ctx, play, !accepted)
}

/** Run an event that waited for reactions, if it still stands (engine/reactions.ts). `trial`: only trying it on a copy as it is played, before anyone is asked. */
export function runEventPlay(ctx: Ctx, rp: ReactionPlay, stands: boolean, trial = false): void {
  const effect = ceEventEffect(ctx.g, rp.cardId)
  const rec = ctx.g.playedEvents?.findLast((r) => r.waiting && r.cardId === rp.cardId && r.player === rp.player)
  if (rec) delete rec.waiting
  if (!effect || !stands) {
    if (rec && !stands) rec.cancelled = true
    return
  }
  // An answer (Blowback) may have turned it on another target.
  if (rec) {
    if (rp.target) rec.target = rp.target
    else delete rec.target
  }
  const watch = watchEffect(ctx)
  effect.run(ctx, { ...rp, acting: rp.acting ? (ctx.g.empires[rp.acting] ?? null) : null, answered: !trial })
  if (rec) watch(rec)
}

/** Keep a record of an event played (PlayedEvent), dropping those from before last turn. */
function recordPlay(ctx: Ctx, rec: PlayedEvent): PlayedEvent {
  const g = ctx.g
  g.playedEvents = [...(g.playedEvents ?? []).filter((r) => r.turn >= g.turn - 1), rec]
  return rec
}

/** The state a card can leave behind it for the rest of the turn, or for one action. */
function lasting(g: GameData): { turn: string; action: string } {
  const tc = g.turnCards?.turn === g.turn ? g.turnCards : undefined
  return {
    turn: JSON.stringify([g.gloryMods?.turn === g.turn ? g.gloryMods : null, g.progressMods?.turn === g.turn ? g.progressMods : null, g.goldenAge?.turn === g.turn ? g.goldenAge : null, tc ? { ...tc, markerEffects: undefined } : null]),
    action: JSON.stringify([tc?.markerEffects ?? null, Object.values(g.empires).map((e) => e.eventEffects ?? null)]),
  }
}

/** Start watching an effect run: the returned function writes what it said, and whether it lasts, on the record. */
function watchEffect(ctx: Ctx): (rec: PlayedEvent) => void {
  const from = ctx.g.lastEvents.length
  const before = lasting(ctx.g)
  return (rec) => {
    const after = lasting(ctx.g)
    rec.did = ctx.g.lastEvents.slice(from)
    if (after.turn !== before.turn) rec.lasts = 'turn'
    else if (after.action !== before.action) rec.lasts = 'action'
  }
}
