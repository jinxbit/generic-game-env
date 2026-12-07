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
import type { GameState } from '../rules.ts'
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

const play = (me: PlayerId, cardId: number, target?: string): GameAction => ({ type: 'PLAY_EVENT', playerId: me, cardId, ...(target ? { target } : {}) }) as GameAction

export function eventTargets(state: GameState, me: PlayerId, cardId: number): EventTargets {
  const g = state.game
  const bare = problem(state, play(me, cardId))
  if (!bare) return { free: true, empires: [], areas: [], players: [], why: null }
  const ok = (target: string) => !problem(state, play(me, cardId, target))
  const empires = Object.keys(g.empires).filter(ok)
  const areas = g.map.areas.filter((a) => a.kind === 'land').map((a) => a.id).filter(ok)
  const players = Object.keys(g.players).filter(ok)
  return { free: false, empires, areas, players, why: empires.length || areas.length || players.length ? null : bare }
}
