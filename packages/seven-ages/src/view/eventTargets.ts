// What an event card can be played on, asked of the rules rather than guessed
// from its text: each candidate (no target, every empire, every land area,
// every player) is dry-run as a PLAY_EVENT through ./probe.ts, and only the
// ones the rules accept are offered. An event that needs no target (one that
// has no effect yet, or Kismet!) is just played; one that needs a target
// (Gold mine: an empire; Plague: an area of an empire) gets exactly the
// targets its hook — and Take that!'s Range (08.009) — allow.
//
// Each try copies the game, and the world map has 341 areas, so a target is
// not tried when an earlier answer already rules it out (`trier`): trying
// every one took over a second each time the Civilise panel opened.
//
// Used by the Destiny panel and the Civilise planner (./table/EventPicker.tsx).

import { cardById } from '../data/cards/index.ts'
import { CE_ID_BASE } from '../data/cards/ce/index.ts'
import { chosenSum, WRONG_TARGET, type EventChoice } from '../engine/cardEvents.ts'
import { TOO_LATE_FOR_CARDS } from '../engine/civilise.ts'
import type { Ctx } from '../engine/context.ts'
import { infiltrable } from '../engine/cardEventsReact.ts'
import { ceEventEffect, eventChoices as engineChoices, eventIsRandom, eventMoment, NOT_YOUR_MOMENT, WRONG_MOMENT } from '../engine/events.ts'
import { CE_EVENT_EFFECTS_V9 } from '../engine/cardEventsMore.ts'
import { controller } from '../engine/query.ts'
import { reactionParts } from '../engine/reactions.ts'
import { contextFor, type GameState } from '../rules.ts'
import type { ActionKind, AreaId, EmpireId, GameAction, PlayerId } from '../types.ts'
import { problem } from './probe.ts'

/** Every event rule on: what a card's event does in the fullest game (hotseat, newest rules). */
const ALL_EVENT_RULES = { cardEvents: true, moreCardEvents: true, reactions: true, moreReactions: true, deepReactions: true }

/**
 * Whether the event is never played by itself: it only answers another card
 * (Bad Augury, Strange Omen, Blowback, Intervention, asked for by
 * engine/reactions.ts), or no version of the rules gives it an effect
 * (Proactive Panic, Decisive? Not sure). The rules would take it at any
 * moment (∞) and discard it for nothing, so it is not offered (Lior,
 * 2026-12-24).
 */
export function neverAlone(cardId: number): boolean {
  return cardId >= CE_ID_BASE && !cardById(cardId).event.hook && !ceEventEffect(ALL_EVENT_RULES, cardId)?.at.length
}

/** The hand cards whose event may be played in this kind of step (08.002; 'any' = ∞), without those never played by themselves. */
export function eventCards(state: GameState, me: PlayerId, timing: ActionKind | 'harvest' | 'any'): number[] {
  return (state.game.players[me]?.hand ?? []).filter((id): id is number => id != null && !neverAlone(id) && (cardById(id).event.timing.includes(timing) || cardById(id).event.timing.includes('any')))
}

export interface EventTargets {
  /** The rules accept it with no target: just play it. */
  free: boolean
  empires: EmpireId[]
  areas: AreaId[]
  players: PlayerId[]
  /** Why it can't be played at all (no target, and none accepted), else null. */
  why: string | null
}

/** A PLAY_EVENT without its player: a plan part, or an action to send. */
export type EventPlay = { type: 'PLAY_EVENT'; cardId: number; target?: string; choice?: string }

/**
 * Whether the rules take this event play: null if so, else why not. By
 * default it is tried on its own on the live game; a plan (the Civilise or
 * build plan) passes its own check, which tries it in its place in the plan.
 */
export type EventProbe = (play: EventPlay) => string | null

const body = (cardId: number, target?: string, choice?: string): EventPlay => ({ type: 'PLAY_EVENT', cardId, ...(target ? { target } : {}), ...(choice ? { choice } : {}) })
const alone = (state: GameState, me: PlayerId): EventProbe => (b) => problem(state, { ...b, playerId: me } as GameAction)

/** Whether the event does something in this game (a sample hook, or a CE effect under rules version 7). */
export function eventImplemented(state: GameState, cardId: number): boolean {
  return Boolean(ceEventEffect(state.game, cardId) || cardById(cardId).event.hook)
}

/**
 * What the rules do with a card's event in this game, for the card's text:
 * its effect depends on the game's rules version and on hotseat (the
 * reactions are asked for there only). A cancel card (Bad Augury, Strange
 * Omen) has no effect of its own: it answers another card (engine/reactions.ts).
 */
export function eventRulesNote(g: GameState['game'], cardId: number): string {
  if (cardId === CE_ID_BASE + LA_BELLE_ALLIANCE && ceEventEffect(g, cardId)) return 'The rules apply this event in part: the two empires pass through each other’s areas, but don’t move or fight as one.'
  if (ceEventEffect(g, cardId) || cardById(cardId).event.hook) return 'The rules apply this event.'
  if (cancelRuns(g, cardId)) return cancelsOnly(cardId) ? 'The rules apply this event.' : 'The rules apply only this event’s cancel part.'
  const inHotseat = { ...g, ...ALL_EVENT_RULES }
  if (!g.reactions && (ceEventEffect(inHotseat, cardId) || cancelRuns(inHotseat, cardId))) return 'No effect in this game: it is played on another player’s move, which only hotseat games on newer rules ask for.'
  return 'No effect in this game.'
}

/** La Belle Alliance (c77) runs in part (RULES.md AMBIG-23). */
const LA_BELLE_ALLIANCE = 77

/** Whether the event cancels cards in this game: events with hotseat reactions, artefacts (Strange Omen) from rules version 12. */
function cancelRuns(g: { reactions?: boolean; moreReactions?: boolean }, cardId: number): boolean {
  return Boolean(g.reactions && reactionParts(cardId).includes('cancel') && (cardById(cardId).event.name !== 'Strange Omen' || g.moreReactions))
}

/** Whether cancelling is all the event does. */
function cancelsOnly(cardId: number): boolean {
  return ['Bad Augury', 'Strange Omen'].includes(cardById(cardId).event.name)
}

/**
 * The card a Vizier (c92, c143) would take if played now: the top of the
 * discard pile, which the Vizier then lies on (engine/cardEventsMore.ts).
 * Undefined for any other event (or a Vizier with no effect in this rules
 * version), null when the pile is empty. The pile is not hidden information
 * (rules.ts `redact` leaves it whole), and only the Vizier's holder sees the
 * picker that shows this.
 */
export function vizierTakes(state: GameState, cardId: number): number | null | undefined {
  if (ceEventEffect(state.game, cardId) !== CE_EVENT_EFFECTS_V9.vizier) return undefined
  return state.game.discard.at(-1) ?? null
}

/** Whether the event's effect is random (or, in a hotseat room from rules version 11, another player could cancel it), so a plan sends it rather than previewing past it (engine/events.ts). */
export function eventRandom(state: GameState, cardId: number, me?: PlayerId): boolean {
  return eventIsRandom(state.game, cardId, me)
}

/** The second choices for an event on a target (Land Reforms: which artefact or the disorder; Freikorps: the unit type), each one the rules accept. */
export function eventChoices(state: GameState, me: PlayerId, cardId: number, target?: string, ctx?: Ctx, probe: EventProbe = alone(state, me)): EventChoice[] {
  if (!ceEventEffect(state.game, cardId)?.choices) return []
  return engineChoices(ctx ?? contextFor(state, null), me, cardId, target).filter((c) => !probe(body(cardId, target, c.id)))
}

/** How many of the choices the player may take at once (New World: up to 4 areas); 1 for an event that takes one. */
export function eventPickCount(state: GameState, cardId: number): number {
  return ceEventEffect(state.game, cardId)?.pick ?? 1
}

/** Whether the rules take this play (null) or why not: for checking a set of several choices together. */
export function eventPlayProblem(state: GameState, me: PlayerId, play: EventPlay, probe: EventProbe = alone(state, me)): string | null {
  return probe(play)
}

/** A planned event's choice in words, from the engine's labels where it still offers them (several joined), else the id. */
export function eventChoiceLabel(state: GameState, me: PlayerId, cardId: number, target: string | undefined, choice: string): string {
  let offered: EventChoice[] = []
  try {
    offered = engineChoices(contextFor(state, null), me, cardId, target)
  } catch {
    offered = []
  }
  for (const o of offered) {
    const n = chosenSum(o, choice)
    if (n !== null) return n ? `take $${n} from the ${state.game.empires[o.sum!.empire].name}, who keep $${n}` : `take nothing, the ${state.game.empires[o.sum!.empire].name} lose all their money`
  }
  return choice.split('|').map((id) => offered.find((o) => o.id === id)?.label ?? id).join(', ')
}

/** Refused whatever its target: the wrong moment for the card, or a Civilise past its cards. */
const refusedAnywhere = (why: string) => why.startsWith(TOO_LATE_FOR_CARDS) || why.startsWith(NOT_YOUR_MOMENT) || why.includes(WRONG_MOMENT)

/**
 * Whether the rules take the event on each target, asked in turn. An answer
 * that holds for a whole kind of target (WRONG_TARGET: "on an empire", said
 * of an area or a player) is not asked for again, nor is "on an area an
 * empire controls" for another area nobody controls.
 */
function trier(state: GameState, me: PlayerId, cardId: number, probe: EventProbe): Record<'empire' | 'area' | 'player', (target: string) => boolean> {
  // One working copy for every target's choices and controllers (only read).
  let ctx: Ctx | undefined
  const read = () => (ctx ??= contextFor(state, null))
  const choices = Boolean(ceEventEffect(state.game, cardId)?.choices)
  const never = { empire: false, area: false, player: false }
  let heldOnly = false
  const unheld = (area: string) => {
    const c = controller(read(), area)
    return c === null || c === 'kingdom'
  }
  const ask = (kind: 'empire' | 'area' | 'player') => (target: string) => {
    if (never[kind] || (heldOnly && kind === 'area' && unheld(target))) return false
    const why = probe(body(cardId, target))
    if (!why) return true
    if (choices) {
      const refusals = engineChoices(read(), me, cardId, target).map((c) => probe(body(cardId, target, c.id)))
      if (refusals.includes(null)) return true
      // Infiltration of a card that isn't played at this moment: no target helps.
      if (refusals.length && refusals.every((x) => x && refusedAnywhere(x))) never.empire = never.area = never.player = true
    }
    if (kind !== 'empire' && why === WRONG_TARGET.empire) never[kind] = true
    if (kind !== 'player' && why === WRONG_TARGET.player) never[kind] = true
    if (kind !== 'area' && why === WRONG_TARGET.area) never[kind] = true
    if (kind === 'area' && why === WRONG_TARGET.heldArea) heldOnly = true
    return false
  }
  return { empire: ask('empire'), area: ask('area'), player: ask('player') }
}

export function eventTargets(state: GameState, me: PlayerId, cardId: number, probe: EventProbe = alone(state, me)): EventTargets {
  const g = state.game
  const bare = probe(body(cardId))
  if (!bare) return { free: true, empires: [], areas: [], players: [], why: null }
  if (refusedAnywhere(bare)) return { free: false, empires: [], areas: [], players: [], why: bare }
  const takes = trier(state, me, cardId, probe)
  const empires = Object.keys(g.empires).filter(takes.empire)
  // Sea and ocean areas too: Tsunami and Hurricane are played on them.
  const areas = g.map.areas.map((a) => a.id).filter(takes.area)
  const players = Object.keys(g.players).filter(takes.player)
  return { free: false, empires, areas, players, why: empires.length || areas.length || players.length ? null : bare }
}

/**
 * The hand's events for this moment that the rules would take now (by the
 * probe: alone, or in their place in a plan) — with no target, on some
 * target, or on a target with some second choice. Only these are offered, so
 * a card with nothing to aim at doesn't show at all.
 */
export function playableEventCards(state: GameState, me: PlayerId, timing: ActionKind | 'harvest' | 'any', probe: EventProbe = alone(state, me)): number[] {
  return eventCards(state, me, timing).filter((cardId) => playable(state, me, cardId, probe))
}

/** Whether the rules take the event at all: with no target, or on some target. */
function playable(state: GameState, me: PlayerId, cardId: number, probe: EventProbe): boolean {
  const g = state.game
  const bare = probe(body(cardId))
  if (!bare) return true
  if (refusedAnywhere(bare)) return false
  const takes = trier(state, me, cardId, probe)
  // One is enough, and most events go on an area somebody holds: ask about those first.
  const areas = g.map.areas.map((a) => a.id)
  return Object.keys(g.empires).some(takes.empire) || areas.filter((a) => g.areas[a].heldBy).some(takes.area) || areas.filter((a) => !g.areas[a].heldBy).some(takes.area) || Object.keys(g.players).some(takes.player)
}

/** Whether the event plays another empire's (Infiltration, c104), so which one is asked before its target. */
export function playsAnother(cardId: number): boolean {
  return cardById(cardId).event.name === 'Infiltration'
}

/** An Infiltration as the play of the event on this empire's card: that event's own choice follows the empire (engine/cardEventsReact.ts `infiltrationParts`). */
export function infiltrating(cardId: number, empire: EmpireId, play: Pick<EventPlay, 'target' | 'choice'>): EventPlay {
  return body(cardId, play.target, play.choice ? `${empire}>${play.choice}` : empire)
}

/** The check of an event played through Infiltration: asked as that card's own play, answered as the Infiltration. */
export const infiltratingProbe = (cardId: number, empire: EmpireId, probe: EventProbe): EventProbe => (play) => probe(infiltrating(cardId, empire, play))

/** The empires whose card's event Infiltration could play now, on some target: what its picker lists first (Lior, 30 Dec 2026). */
export function infiltrated(state: GameState, me: PlayerId, cardId: number, probe: EventProbe = alone(state, me)): EmpireId[] {
  const ctx = contextFor(state, null)
  const at = eventMoment(ctx, me)
  if (!at) return []
  return infiltrable(ctx, at.moment).filter((e) => playable(state, me, e.cardId, infiltratingProbe(cardId, e.id, probe))).map((e) => e.id)
}
