// The state of a Manoeuvre being planned on the map (see ./movePlanner.ts).
// It's a planning screen: nothing is final until Submit, which sends every
// planned move as one MOVES action. The map shows the game as it will be after
// the plan, with an arrow for each move.
//
// On the map table the destination comes first (`tapArea`; Lior, 23 Dec 2026):
// a press anywhere on the map makes that area the `target`, another press
// there closes it. With a target open, a press on an area whose units can get
// there adds it to `origins` (again takes it out, and its units with it), and
// ./table/MoveTo.tsx shows each origin with its units: a click sends one more
// (./movePlanner.ts sendOneMore), so the plan is always what is on screen.
// Closing a target keeps the moves to it; opening it again brings back every
// area units are moving from, to change them. A press on an area with none of
// the empire's units makes that the target instead.
//
// `clickArea` is the older units-first way, for Christianity's conversion and
// the plain board (./GameView.tsx): clicking an area picks it, its units
// (where they'll be under the plan) are offered, and a click on an outlined
// area plans the picked ones there, measured from where they actually stand,
// so picking units already planned somewhere redirects them. "Send back" drops
// picked units from the plan.
//
// Everything resets when the game moves on (a new action in the history).
// Until then, a Manoeuvre's moves are kept in this browser (./planStore.ts),
// so a reload or a closed tab opens the plan again.
//
// `starts` lists every area movement can still start from (each unit the rules
// would let move, ../movePlanner.ts canMove), for the Orders panel's buttons
// and a faint ring on the map that stays while units are picked.
//
// On the map table an arrow can be clicked (pickMove: its destination opens
// again) or its head dragged onto another area (retarget); each arrow is red
// when the move ends where another empire stands, and `narration` is what
// the rules say the plan will do — the Orders panel's consequences box.
// The moves already sent in this pass keep their arrows (`sentArrows`; Lior, 26
// Dec 2026: after an Undo of the step after them the map showed none); they
// can't be changed, so a click opens where they went.
//
// Which areas each unit can reach is worked out ahead, while the player thinks,
// so a press on an area finds its answer ready (./movePlanner.ts ReachAhead).
//
// Cards join the plan too (rules version 32; Lior, 24 Dec 2026): `events` are
// played before the first move, so everything here — who reaches what, the
// preview, the conflicts — is worked out on the game as those cards leave it
// (`base`). A card another player could answer is sent on its own instead,
// and the moves planned so far stay (./planStore.ts planStamps).
//
// The same planner serves a second source of moves: Christianity's
// conversion before an action (source 'christianity', ./christianityPlan.ts).
// Then only the units the power may send can be picked, only to the neutral
// areas it allows, and the plan is a single move sent as one PRE_ACTION.

import { createRandom } from '@game-platform/sdk'
import { useEffect, useMemo, useState } from 'react'
import { gameDefinition, type GameState } from '../rules.ts'
import type { AreaId, GameAction, GameData, LeaderId, PlayerId, UnitId } from '../types.ts'
import { coastOf } from '../engine/coasts.ts'
import type { PlannedArrow } from './Board.tsx'
import { convertMoves, convertPreview } from './christianityPlan.ts'
import { applyPlan, canMove, destinations, movesLeft, planBesides, ReachAhead, routes, sentTo, setSent, without, type Leg, type PlannedMove, type Reacher } from './movePlanner.ts'
import type { EventPlay } from './eventTargets.ts'
import { problem } from './probe.ts'
import { sentMoves } from './sentMoves.ts'
import { undone } from './undone.ts'
import { loadPlan, planKey, planStamp, planStamps, savePlan } from './planStore.ts'

interface Draft {
  at: number
  /** Cards played before the moves. */
  events: EventPlay[]
  plan: PlannedMove[]
  origin: AreaId | null
  target: AreaId | null
  /** Destination first: the areas units are sent to `target` from, in the order they were added. */
  origins: AreaId[]
  units: UnitId[]
  leaders: LeaderId[]
  /** Why the last press did nothing, or less than asked. Gone with the next one. */
  note: string | null
}

/** The plan as kept in the browser; a list alone is one saved before cards could join it. */
type Kept = { events: EventPlay[]; moves: PlannedMove[] }
const EMPTY: Kept = { events: [], moves: [] }

/** The game after the planned cards, or the first one the rules refuse (with why). */
function playEvents(state: GameState, me: PlayerId | null, events: EventPlay[]): { state: GameState; error: string | null } {
  let at = state
  for (const x of events) {
    const r = me ? gameDefinition.applyAction(at, { ...x, playerId: me } as GameAction, createRandom('move-plan', state.actionHistory.length)) : null
    if (!r?.ok) return { state: at, error: r?.error ?? 'That card can’t be played now.' }
    at = r.state
  }
  return { state: at, error: null }
}

/** How long one piece of working out ahead may hold the page: short, so a press or a scroll meanwhile isn't held up. */
const AHEAD_MS = 6

const NOTHING = { origin: null, target: null, origins: [], units: [], leaders: [], note: null }

/** What the planner plans: a Manoeuvre's movement, or Christianity's conversion move. */
export type MoveSource = 'manoeuvre' | 'christianity'

export interface MovePlan {
  source: MoveSource
  /** The empire whose units move. */
  empireId: string
  /** The only units that may be picked, when the source limits them (Christianity: those it may send). */
  movable: Set<UnitId> | null
  /** The game after the planned moves — what the map shows. */
  preview: GameData
  /** The plan is the one an Undo just took back (nothing changed since). */
  restored: boolean
  plan: PlannedMove[]
  /** The cards played before the first move, in order. */
  events: EventPlay[]
  /** The game with those cards played and nothing moved: what the next card is tried on. */
  base: GameState
  /** Why the rules refuse this card after those already planned, or null. */
  checkEvent: (play: EventPlay) => string | null
  /** Whether playing it now would stop for another player's answer, so it can't be planned past. */
  answered: (play: EventPlay) => boolean
  addEvent: (play: EventPlay) => void
  removeEvent: (index: number) => void
  /** The MOVES that sends the plan. */
  action: () => Extract<GameAction, { type: 'MOVES' }>
  error: string | null
  origin: AreaId | null
  /** Destination first: where units are being sent. */
  target: AreaId | null
  setTarget: (area: AreaId | null) => void
  /** The areas they are sent from, each with its own units (./movePlanner.ts sentTo). */
  origins: AreaId[]
  /** Add an area to the origins, on top of the others, or take it out again with the units it sends. */
  toggleOrigin: (area: AreaId) => void
  /** Who can reach the target, by the plan without the moves to it, so sending units there doesn't change the list. */
  reaching: Reacher[]
  /** Every area some unit can reach under the plan (worked out when asked: the panel's list of destinations). */
  reachable: () => Map<AreaId, Reacher[]>
  note: string | null
  /** A press on the map table: the target, then its origins (see the top of this file). */
  tapArea: (area: AreaId) => void
  units: UnitId[]
  leaders: LeaderId[]
  /** Where the picked units can go (each start area's path to it — its first stack's, when they split). */
  targets: Map<AreaId, Map<AreaId, AreaId[]>>
  /**
   * The moves sending them there: one per start area, or more when the
   * picked units can only get there split up — land units overland and ships
   * by sea, or a ship carrying one land unit (../movePlanner.ts `routes`).
   */
  legs: Map<AreaId, Leg[]>
  /** Areas to outline on the map. */
  highlight: AreaId[]
  /**
   * Every area movement can still start from, with how many units there may
   * move (the map's view, after the plan): units already planned count where
   * they'll stand, since picking them there redirects them.
   */
  starts: { area: AreaId; count: number }[]
  /** Arrows for the map; `danger` = the move ends where another empire stands (a conflict). */
  arrows: PlannedArrow[]
  /** The same for the moves this pass has already sent (./sentMoves.ts), drawn after `arrows` on the map (`mapArrows`). */
  sentArrows: PlannedArrow[]
  /** What the plan will do, in the rules' own words (the consequences box). */
  narration: string[]
  /** Picked units that are already part of a planned move. */
  pickedPlanned: boolean
  clickArea: (area: AreaId) => void
  setUnits: (ids: UnitId[]) => void
  setLeaders: (ids: LeaderId[]) => void
  sendBack: () => void
  removeMove: (index: number) => void
  /** Open a planned move again (clicking its arrow, by its place in `mapArrows`): its destination with every area units go there from; Christianity's, its unit, to send elsewhere. One already sent: its destination. */
  pickMove: (index: number) => void
  /** Send a planned move somewhere else (its arrow head dropped on an area); false if they can't go there. */
  retarget: (index: number, area: AreaId) => boolean
  cancel: () => void
  clear: () => void
  /** Put a changed plan in place, the target and its origins staying open (`origins`: these instead). */
  replacePlan: (plan: PlannedMove[], note?: string | null, origins?: AreaId[]) => void
}

/** Every arrow the map shows: the plan's, then those of the moves already sent. */
export const mapArrows = (p: MovePlan): PlannedArrow[] => [...p.arrows, ...p.sentArrows]

export function useMovePlan(live: GameState, me: PlayerId | null, source: MoveSource = 'manoeuvre'): MovePlan | null {
  const s = live.game.step
  const convert = useMemo(() => (source === 'christianity' ? convertMoves(live, me) : null), [source, live, me])
  const manoeuvring = source === 'manoeuvre' && Boolean(me) && live.status === 'active' && s.kind === 'move' && s.player === me && !live.game.disorderRemovedThisPass && live.pendingPlayerIds.includes(me!)
  const active = manoeuvring || Boolean(convert)
  const at = live.actionHistory.length
  // The plan saved in this browser on this very game (./planStore.ts: a reload, or a card played meanwhile), if the rules still take it; else, after an Undo of this manoeuvre's MOVES, what was undone.
  const key = manoeuvring && me && s.kind === 'move' ? planKey(live, me, s.empireId, `move:${s.pass}`) : null
  const { seed, saved } = useMemo((): { seed: Kept; saved: boolean } => {
    const stored = key ? loadPlan<Kept | PlannedMove[]>(key, planStamps(live)) : null
    const kept = Array.isArray(stored) ? { events: [], moves: stored } : stored
    if (kept && me) {
      const after = playEvents(live, me, kept.events)
      if (!after.error && !applyPlan(after.state, me, kept.moves).error) return { seed: kept, saved: true }
    }
    const back = manoeuvring ? undone(live, me, 'MOVES') : null
    if (!back) return { seed: EMPTY, saved: false }
    return { seed: { events: (back.events ?? []).map((x) => ({ type: 'PLAY_EVENT', ...x })), moves: back.moves.map((mv) => ({ unitIds: mv.unitIds, leaderIds: mv.leaderIds ?? [], path: mv.path, from: live.game.units[mv.unitIds[0]]?.area })) }, saved: false }
  }, [manoeuvring, live, me, key])
  const [raw, setRaw] = useState<Draft>({ at, events: seed.events, plan: seed.moves, ...NOTHING })
  const draft: Draft = raw.at === at ? raw : { at, events: seed.events, plan: seed.moves, ...NOTHING }
  const update = (patch: Partial<Draft>) => {
    const next = { ...draft, note: null, ...patch }
    setRaw(next)
    if (key && (next.plan !== draft.plan || next.events !== draft.events)) savePlan<Kept>(key, planStamp(live), { events: next.events, moves: next.plan })
  }
  // Everything below plans on the game as the planned cards leave it.
  const { state, error: eventError } = useMemo(() => (manoeuvring ? playEvents(live, me, draft.events) : { state: live, error: null }), [manoeuvring, live, me, draft.events])
  const g = state.game
  const applied = useMemo(() => {
    if (!active || !me) return null
    if (convert) {
      const mv = draft.plan[0]
      const { g: preview, narration } = convertPreview(state, convert.empireId, mv?.unitIds[0] ?? null, mv?.path[mv.path.length - 1] ?? null)
      return { g: preview, error: null, narration }
    }
    return applyPlan(state, me, draft.plan)
  }, [active, convert, me, state, draft.plan])
  // Destinations of the picked units, from where they actually stand, with the rest of the plan in place — split into stacks where they can only go apart.
  const legs = useMemo(() => {
    const out = new Map<AreaId, Leg[]>()
    if (!active || !me || !draft.units.length) return out
    if (convert) {
      // Christianity sends one unit, into one of the areas the power allows.
      const [id] = draft.units
      if (draft.units.length === 1 && !draft.leaders.length) for (const to of convert.byUnit.get(id) ?? []) out.set(to, [{ unitIds: [id], leaderIds: [], path: [to], from: g.units[id].area, how: null }])
      return out
    }
    const base = without(draft.plan, draft.units, draft.leaders)
    const starts = [...new Set(draft.units.map((id) => g.units[id]?.area).filter(Boolean))]
    const per = starts.map((start) => routes(state, me, base, draft.units.filter((id) => g.units[id].area === start), draft.leaders.filter((id) => g.leaders[id]?.area === start)))
    // Everywhere every group can reach.
    for (const [to] of per[0]) if (per.every((d) => d.has(to))) out.set(to, per.flatMap((d) => d.get(to)!))
    return out
  }, [active, convert, me, state, g, draft.plan, draft.units, draft.leaders])
  const targets = useMemo(() => {
    const out = new Map<AreaId, Map<AreaId, AreaId[]>>()
    for (const [to, ls] of legs) {
      const paths = new Map<AreaId, AreaId[]>()
      for (const l of ls) if (!paths.has(l.from!)) paths.set(l.from!, l.path)
      out.set(to, paths)
    }
    return out
  }, [legs])
  // Where movement can start: each unit the rules would still let move, alone or with a ship or leader from its area (../movePlanner.ts).
  const starts = useMemo(() => {
    const counts = new Map<AreaId, number>()
    if (convert) {
      for (const id of convert.byUnit.keys()) counts.set(g.units[id].area, (counts.get(g.units[id].area) ?? 0) + 1)
      return [...counts].map(([area, count]) => ({ area, count })).sort((a, b) => b.count - a.count || a.area.localeCompare(b.area))
    }
    if (!active || !me || !applied || s.kind !== 'move') return []
    const planned = new Set(draft.plan.flatMap((mv) => mv.unitIds))
    const known = new Map<string, boolean>()
    for (const u of Object.values(g.units)) {
      if (u.empireId !== s.empireId || u.landed || movesLeft(u) <= 0) continue
      const now = applied.g.units[u.id]
      if (!now) continue
      let ok = planned.has(u.id)
      if (!ok) {
        // Units alike in one area move alike: ask the rules once.
        const key = `${now.area}|${now.type}|${now.mp}|${now.aboard ? 1 : 0}|${now.coast?.sea ?? ''}`
        if (!known.has(key)) known.set(key, canMove(state, applied.g, me, u.id))
        ok = known.get(key)!
      }
      if (ok) counts.set(now.area, (counts.get(now.area) ?? 0) + 1)
    }
    return [...counts].map(([area, count]) => ({ area, count })).sort((a, b) => b.count - a.count || a.area.localeCompare(b.area))
  }, [active, convert, me, applied, s, g, state, draft.plan])
  // Who can reach what, kept per plan and worked out ahead in short pieces between frames, while the player thinks (./movePlanner.ts ReachAhead).
  const ahead = useMemo(() => (manoeuvring && me ? new ReachAhead(state, me) : null), [manoeuvring, state, me])
  useEffect(() => {
    if (!ahead) return
    // The plan as it is (any area nobody is sent to yet), then the areas it already sends units to.
    const plans = [draft.plan, ...[...new Set(draft.plan.map((mv) => mv.path[mv.path.length - 1]))].map((to) => planBesides(draft.plan, to))]
    let timer = setTimeout(function piece() {
      const until = performance.now() + AHEAD_MS
      let more = true
      while (more && performance.now() < until) more = ahead.work(plans)
      if (more) timer = setTimeout(piece, 0)
    }, 0)
    return () => clearTimeout(timer)
  }, [ahead, draft.plan])
  // With the plan's moves to the target left out, so sending units there doesn't change the list.
  const reaching = useMemo(() => (ahead && draft.target ? (ahead.get(planBesides(draft.plan, draft.target)).get(draft.target) ?? []) : []), [ahead, draft.plan, draft.target])
  const sent = useMemo(() => (manoeuvring ? sentMoves(live, me).moves : []), [manoeuvring, live, me])
  const reachable = () => ahead?.get(draft.plan) ?? new Map<AreaId, Reacher[]>()
  if (!active || !me || !applied) return null
  const preview = applied.g
  const empireId = convert ? convert.empireId : s.kind === 'move' ? s.empireId : ''
  const withUnits = starts.map((x) => x.area)
  const planned = new Set(draft.plan.flatMap((mv) => mv.unitIds))
  // Christianity's one move starts over from the area pressed; units all alike there leave nothing to choose, so one is picked at once.
  const convertFrom = (area: AreaId) => {
    const there = [...(convert?.byUnit.keys() ?? [])].filter((id) => g.units[id].area === area)
    const alike = there.every((id) => g.units[id].type === g.units[there[0]].type && g.units[id].set === g.units[there[0]].set)
    update({ ...NOTHING, plan: [], origin: area, units: alike ? there.slice(0, 1) : [] })
  }
  const setTarget = (target: AreaId | null) => update({ ...NOTHING, target, origins: target ? [...sentTo(state, draft.plan, target).keys()].reverse() : [] })
  const toggleOrigin = (area: AreaId) => {
    if (!draft.target) return
    if (!draft.origins.includes(area)) return update({ origins: [area, ...draft.origins] })
    const { plan, error } = setSent(state, me, draft.plan, draft.target, { start: area, unitIds: [], leaderIds: [] })
    if (error) update({ note: error })
    else update({ plan, origins: draft.origins.filter((a) => a !== area) })
  }
  const contested = (area: AreaId) => Object.values(preview.units).some((u) => u.area === area && !u.aboard && u.empireId !== empireId)
  const sentArrows = sent.flatMap((mv): PlannedArrow[] => {
    if (!mv.from) return []
    const end = mv.path[mv.path.length - 1]
    // Only those still there: the plan, or a later move, may have taken some on.
    const units = mv.unitIds.filter((id) => preview.units[id]?.area === end).map((id) => ({ type: preview.units[id].type, to: coastOf(preview.units[id], end) }))
    return [{ from: mv.from, path: mv.path, count: mv.unitIds.length, danger: contested(end), empireId, units, sent: true }]
  })
  const areaName = (a: AreaId) => g.map.areas.find((x) => x.id === a)?.name ?? a
  return {
    source: convert ? 'christianity' : 'manoeuvre',
    empireId,
    movable: convert ? new Set(convert.byUnit.keys()) : null,
    preview,
    restored: !saved && seed.moves.length + seed.events.length > 0 && draft.plan === seed.moves && draft.events === seed.events,
    plan: draft.plan,
    events: draft.events,
    base: state,
    checkEvent: (play) => eventError ?? problem(state, { ...play, playerId: me } as GameAction),
    answered: (play) => {
      const after = playEvents(state, me, [play]).state.game
      return Boolean(after.reaction || after.plague || after.nineLives || after.choices?.length)
    },
    addEvent: (play) => update({ events: [...draft.events, play] }),
    removeEvent: (i) => update({ events: draft.events.filter((_, j) => j !== i) }),
    action: () => ({
      type: 'MOVES',
      playerId: me,
      moves: draft.plan.map(({ unitIds, leaderIds, path }) => ({ unitIds, leaderIds, path })),
      ...(draft.events.length ? { events: draft.events.map(({ cardId, target, choice }) => ({ cardId, ...(target ? { target } : {}), ...(choice ? { choice } : {}) })) } : {}),
    }),
    error: eventError ?? applied.error,
    origin: draft.origin,
    target: draft.target,
    setTarget,
    origins: draft.origins,
    toggleOrigin,
    reaching,
    reachable,
    note: draft.note,
    tapArea: (area) => {
      if (!draft.target) setTarget(area)
      else if (area === draft.target) setTarget(null)
      else if (draft.origins.includes(area) || reaching.some((r) => r.start === area)) toggleOrigin(area)
      else if (Object.values(g.units).some((u) => u.area === area && u.empireId === empireId)) update({ note: `No unit in ${areaName(area)} can get to ${areaName(draft.target)}.` })
      else setTarget(area)
    },
    units: draft.units,
    leaders: draft.leaders,
    targets,
    legs,
    // A planned conversion is complete: nothing is left to pick, so nothing is outlined (its start areas still answer a press).
    highlight: draft.units.length ? [...targets.keys()] : draft.origin || (convert && draft.plan.length) ? [] : withUnits,
    starts,
    arrows: draft.plan.map((mv) => {
      const end = mv.path[mv.path.length - 1]
      const danger = contested(end)
      const from = mv.from ?? g.units[mv.unitIds[0]]?.area
      const units = mv.unitIds.filter((id) => g.units[id]).map((id) => ({ type: preview.units[id]?.type ?? g.units[id].type, from: coastOf(g.units[id], from), to: preview.units[id] && coastOf(preview.units[id], end) }))
      return { from, path: mv.path, count: mv.unitIds.length, danger, empireId, units }
    }),
    sentArrows,
    narration: applied.narration,
    pickedPlanned: draft.units.some((id) => planned.has(id)),
    clickArea: (area) => {
      const sent = legs.get(area)
      if (draft.units.length && sent) {
        const moves: PlannedMove[] = sent.map(({ unitIds, leaderIds, path, from }) => ({ unitIds, leaderIds, path, from }))
        // Christianity's plan is its one move; a Manoeuvre's grows, and the radial menu stays open on the area for sending the rest elsewhere.
        if (convert) update({ plan: moves, ...NOTHING })
        else update({ plan: [...without(draft.plan, draft.units, draft.leaders), ...moves], target: null, origins: [], units: [], leaders: [] })
      } else if (draft.units.length && Object.values(g.units).some((u) => draft.units.includes(u.id) && u.area === area)) {
        // Back where they started: the same as sending them back.
        update({ plan: without(draft.plan, draft.units, draft.leaders), target: null, origins: [], units: [], leaders: [] })
      } else if (convert && area !== draft.origin && withUnits.includes(area)) convertFrom(area)
      else if (area !== draft.origin && withUnits.includes(area)) update({ origin: area, target: null, origins: [], units: [], leaders: [] })
      else update({ ...NOTHING })
    },
    setUnits: (units) => update({ units }),
    setLeaders: (leaders) => update({ leaders }),
    sendBack: () => update({ plan: without(draft.plan, draft.units, draft.leaders), ...NOTHING }),
    removeMove: (i) => update({ plan: draft.plan.filter((_, j) => j !== i), origin: null, units: [], leaders: [] }),
    pickMove: (i) => {
      const mv = draft.plan[i]
      if (mv && !convert) setTarget(mv.path[mv.path.length - 1])
      else if (mv) update({ ...NOTHING, plan: [], origin: g.units[mv.unitIds[0]].area, units: mv.unitIds })
      else if (sentArrows[i - draft.plan.length]) setTarget(sentArrows[i - draft.plan.length].path.at(-1)!)
    },
    retarget: (i, area) => {
      const mv = draft.plan[i]
      if (!mv || !me) return false
      const start = mv.from ?? g.units[mv.unitIds[0]]?.area
      const rest = draft.plan.filter((_, j) => j !== i)
      if (convert) {
        if (area === start) update({ plan: [], ...NOTHING })
        else if (convert.byUnit.get(mv.unitIds[0])?.includes(area)) update({ plan: [{ ...mv, path: [area] }], ...NOTHING })
        else return false
        return true
      }
      const path = destinations(state, applyPlan(state, me, rest).g, me, mv.unitIds, mv.leaderIds).get(area)
      if (!path) return false
      if (area === start) update({ plan: rest, ...NOTHING })
      else update({ plan: [...rest.slice(0, i), { ...mv, path }, ...rest.slice(i)], ...NOTHING })
      return true
    },
    cancel: () => update({ ...NOTHING }),
    clear: () => update({ events: [], plan: [], ...NOTHING }),
    replacePlan: (plan, note = null, origins = draft.origins) => update({ plan, note, origins }),
  }
}
