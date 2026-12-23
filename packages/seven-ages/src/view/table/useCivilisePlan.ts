// A Civilise being planned on the table. Like a manoeuvre, it's a plan until
// it is sent: the player adds parts (an artefact, a promotion, an adoption,
// a city…) in any order they like, drops any of them again, and sends the
// whole plan as one CIVILISE action. The parts are kept in the rulebook's
// order (Civilise only goes forward through its parts), and every part offered
// is tried by the rules on the game as the plan so far leaves it — so the
// panel only offers what would be accepted, and the map shows the result.
//
// Drawing a leader from the cup is random, so it can't be previewed: the
// "Draw a leader" button sends the plan so far with the draw at its end, and
// the player keeps (or returns) the leader they drew before planning on. An
// event (08.001, with the cards, first) joins the plan like any part, unless a
// card pick decides it (Volcano, Earthquake…): then, like a draw, it is sent
// with the plan so far. So is an artefact that ends the game (General AI, Internet).
//
// Until it is sent, the plan is kept in this browser (../planStore.ts), so a
// reload or a closed tab opens it again.

import { createRandom } from '@game-platform/sdk'
import { useMemo, useState } from 'react'
import { gameDefinition, type GameState } from '../../rules.ts'
import { cardById } from '../../data/cards/index.ts'
import { artefactEndsGame, STAGES } from '../../engine/civilise.ts'
import { undone } from '../undone.ts'
import { loadPlan, planKey, planStamp, savePlan } from '../planStore.ts'
import type { CivilisePart, GameAction, PlayerId } from '../../types.ts'

/** Which Civilise part (STAGES index) each kind of plan part belongs to. */
export const PART_STAGE: Record<CivilisePart['type'], number> = {
  PLAY_EVENT: 0,
  PLAY_ARTEFACT: 0,
  REFORM: 0,
  REMOVE_LEADER: 1,
  PROMOTE_NAMED: 1,
  DRAW_LEADER: 1,
  KEEP_LEADER: 1,
  ADOPT: 2,
  FOUND_RELIGION: 2,
  PLACE_HOLY_WAR: 2,
  DISCARD_FAITH: 3,
  VOTE_DEFENDER: 3,
  MODERNISE: 4,
  PAY_DISORDER: 5,
  FREE_DISORDER: 5,
  URBANISE: 6,
  BUILDER: 6,
  BUILD_TEMPLE: 7,
  DESTROY_TEMPLE: 7,
  SET_HOMELAND: 8,
}

export interface CivilisePlan {
  parts: CivilisePart[]
  /** The plan is the one an Undo just took back (nothing changed since). */
  restored: boolean
  /** The game as the plan leaves it (the map shows this), or the live game when the plan is refused. */
  preview: GameState
  /** Why the rules refuse the plan as it stands (a part dropped made a later one illegal), or null. */
  error: string | null
  /** Null when the rules would accept this part after the plan; else why not. */
  check: (part: CivilisePart) => string | null
  /** The game this part would leave, added to the plan (for its outcome: a city's new value…), or null when the rules refuse it. */
  outcome: (part: CivilisePart) => GameState | null
  /** The game a whole other plan would leave (a swap, like one Urbanise area for two), or null when the rules refuse it. */
  outcomeOf: (parts: CivilisePart[]) => GameState | null
  add: (part: CivilisePart) => void
  remove: (index: number) => void
  /** Put `to` where `from` is in the plan (one Urbanise area becoming two). */
  swap: (from: CivilisePart, to: CivilisePart) => void
  clear: () => void
  /** The action that sends the plan (and ends Civilise unless `end` is false). */
  action: (end: boolean, extra?: CivilisePart) => GameAction
}

function stageOf(p: CivilisePart): number {
  return PART_STAGE[p.type] ?? STAGES.length
}

function run(state: GameState, me: PlayerId, parts: CivilisePart[]): { state: GameState | null; error: string | null } {
  if (!parts.length) return { state, error: null }
  try {
    const r = gameDefinition.applyAction(state, { type: 'CIVILISE', playerId: me, parts, end: false }, createRandom('civilise-plan', state.actionHistory.length))
    return r.ok ? { state: r.state, error: null } : { state: null, error: r.error }
  } catch (e) {
    return { state: null, error: (e as Error).message }
  }
}

export function useCivilisePlan(state: GameState, me: PlayerId | null): CivilisePlan | null {
  const s = state.game.step
  const active = Boolean(me) && state.status === 'active' && s.kind === 'civilise' && s.player === me && !s.drawnLeader
  const at = state.actionHistory.length
  // An event played meanwhile (08.001: at any point of Civilise) keeps the plan so far.
  const last = state.actionHistory[at - 1]?.action
  const afterEvent = last?.type === 'PLAY_EVENT' && last.playerId === me
  // The plan saved in this browser on this game (or just before an event of its own: ../planStore.ts), else, after an Undo of this Civilise's plan, what was undone — as much as the rules still take; never a random draw.
  const key = active && me ? planKey(state, me, s.kind === 'civilise' ? s.empireId : null, 'civilise') : null
  const { seed, saved } = useMemo(() => {
    const kept = key ? loadPlan<CivilisePart[]>(key, afterEvent ? [planStamp(state), planStamp(state, at - 1)] : [planStamp(state)]) : null
    const parts = active && me ? (kept ?? undone(state, me, 'CIVILISE')?.parts ?? []).filter((p) => p.type !== 'DRAW_LEADER' && p.type !== 'KEEP_LEADER' && !(p.type === 'PLAY_ARTEFACT' && artefactEndsGame({ g: state.game, opts: state.options }, cardById(p.cardId).artefact))) : []
    while (parts.length && run(state, me!, parts).error) parts.pop()
    return { seed: parts, saved: Boolean(kept) }
  }, [active, state, me, key, afterEvent, at])
  const [raw, setRaw] = useState<{ at: number; parts: CivilisePart[] }>({ at, parts: seed })
  const parts = raw.at === at ? raw.parts : raw.at === at - 1 && afterEvent ? raw.parts : seed
  const result = useMemo(() => (active && me ? run(state, me, parts) : null), [active, me, state, parts])
  // A fresh cache for each result: its answers hold for one plan only.
  // oxlint-disable-next-line react-hooks/exhaustive-deps
  const cache = useMemo(() => new Map<string, { state: GameState | null; error: string | null }>(), [result])
  if (!active || !me || !result) return null
  const preview = result.state ?? state
  const set = (next: CivilisePart[]) => {
    setRaw({ at, parts: next })
    if (key) savePlan(key, planStamp(state), next)
  }
  const probe = (part: CivilisePart) => {
    const key = JSON.stringify(part)
    if (cache.has(key)) return cache.get(key)!
    // A part from an earlier stage would go before the parts already planned: try it in its place.
    const next = [...parts.filter((p) => stageOf(p) <= stageOf(part)), part, ...parts.filter((p) => stageOf(p) > stageOf(part))]
    const base = stageOf(part) >= Math.max(-1, ...parts.map(stageOf)) && result.state ? run(result.state, me, [part]) : run(state, me, next)
    cache.set(key, base)
    return base
  }
  return {
    parts,
    restored: !saved && seed.length > 0 && parts === seed,
    preview,
    error: result.error,
    check: (part) => probe(part).error,
    outcome: (part) => probe(part).state,
    outcomeOf: (next) => {
      const key = `plan:${JSON.stringify(next)}`
      if (!cache.has(key)) cache.set(key, run(state, me, next))
      return cache.get(key)!.state
    },
    add: (part) => set([...parts.filter((p) => stageOf(p) <= stageOf(part)), part, ...parts.filter((p) => stageOf(p) > stageOf(part))]),
    remove: (i) => set(parts.filter((_, j) => j !== i)),
    swap: (from, to) => set(parts.map((p) => (p === from ? to : p))),
    clear: () => set([]),
    // An extra part (a leader draw, a random event) goes in its own place among the parts, like `add`.
    action: (end, extra) => ({ type: 'CIVILISE', playerId: me, parts: extra ? [...parts.filter((p) => stageOf(p) <= stageOf(extra)), extra, ...parts.filter((p) => stageOf(p) > stageOf(extra))] : parts, end }),
  }
}
