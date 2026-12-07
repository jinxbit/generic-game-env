// What an event card can be played on, asked of the rules rather than guessed
// from its text: each candidate (no target, every empire, every land area,
// every player) is dry-run as a PLAY_EVENT through ./probe.ts, and only the
// ones the rules accept are offered. An event that needs no target (one that
// has no effect yet, or Kismet!) is just played; one that needs a target
// (Gold mine: an empire; Plague: an area of an empire) gets exactly the
// targets its hook — and Take that!'s Range (08.009) — allow.
//
// Used by the Destiny panel and the Civilise planner (./table/EventPicker.tsx).

import { cardById } from '../data/cards/index.ts'
import type { EventChoice } from '../engine/cardEvents.ts'
import type { Ctx } from '../engine/context.ts'
import { ceEventEffect, eventChoices as engineChoices } from '../engine/events.ts'
import { contextFor, type GameState } from '../rules.ts'
import type { ActionKind, AreaId, EmpireId, GameAction, PlayerId } from '../types.ts'
import { problem } from './probe.ts'

/** The hand cards whose event may be played in this kind of step (08.002; 'any' = ∞). */
export function eventCards(state: GameState, me: PlayerId, timing: ActionKind): number[] {
  return (state.game.players[me]?.hand ?? []).filter((id): id is number => id != null && (cardById(id).event.timing.includes(timing) || cardById(id).event.timing.includes('any')))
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

const play = (me: PlayerId, cardId: number, target?: string, choice?: string): GameAction => ({ type: 'PLAY_EVENT', playerId: me, cardId, ...(target ? { target } : {}), ...(choice ? { choice } : {}) }) as GameAction

/** Whether the event does something in this game (a sample hook, or a CE effect under rules version 5). */
export function eventImplemented(state: GameState, cardId: number): boolean {
  return Boolean(ceEventEffect(state.game, cardId) || cardById(cardId).event.hook)
}

/** The second choices for an event on a target (Land Reforms: which artefact or the disorder; Freikorps: the unit type), each one the rules accept. */
export function eventChoices(state: GameState, me: PlayerId, cardId: number, target?: string, ctx?: Ctx): EventChoice[] {
  if (!ceEventEffect(state.game, cardId)?.choices) return []
  return engineChoices(ctx ?? contextFor(state, null), me, cardId, target).filter((c) => !problem(state, play(me, cardId, target, c.id)))
}

export function eventTargets(state: GameState, me: PlayerId, cardId: number): EventTargets {
  const g = state.game
  const bare = problem(state, play(me, cardId))
  if (!bare) return { free: true, empires: [], areas: [], players: [], why: null }
  // One working copy for every target's choices (the engine only reads it).
  let ctx: Ctx | undefined
  const withChoices = (target: string) => Boolean(ceEventEffect(g, cardId)?.choices) && eventChoices(state, me, cardId, target, (ctx ??= contextFor(state, null))).length > 0
  const ok = (target: string) => !problem(state, play(me, cardId, target)) || withChoices(target)
  const empires = Object.keys(g.empires).filter(ok)
  // Sea and ocean areas too: Tsunami and Hurricane are played on them.
  const areas = g.map.areas.map((a) => a.id).filter(ok)
  const players = Object.keys(g.players).filter(ok)
  return { free: false, empires, areas, players, why: empires.length || areas.length || players.length ? null : bare }
}
