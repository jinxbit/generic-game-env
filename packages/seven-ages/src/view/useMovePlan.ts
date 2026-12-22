// The state of a Manoeuvre being planned on the map (see ./movePlanner.ts).
// It's a planning screen: nothing is final until Submit, which sends every
// planned move as one MOVES action. The map shows the game as it will be after
// the plan, with an arrow for each move.
//
// Clicking an area picks it: its units (where they'll be under the plan) are
// offered in the bottom bar. Picked units and a click on an outlined area plan
// them there (the menu stays open on the area for the rest) — measured from where they actually stand, so picking units
// already planned somewhere and sending them elsewhere redirects them (their
// old move is replaced, not chained). "Send back" drops picked units from
// the plan. Everything resets when the game moves on (a new action in the
// history). Until then, a Manoeuvre's moves are kept in this browser
// (./planStore.ts), so a reload or a closed tab opens the plan again.
//
// Planning where first ("To an area", ./table/MoveTo.tsx) keeps its chosen
// destination here as `target`, so the map can pick it: clicking an area the
// moving empire doesn't hold, with no units picked, makes it the target when
// any unit can reach it (Lior, 13 Dec 2026) — kept with the open start area
// if that area's units can reach it, otherwise for every start area. The
// empire's own areas open their units, as before.
//
// `starts` lists every area movement can still start from (each unit the rules
// would let move, ../movePlanner.ts canMove), for the Orders panel's buttons
// and a faint ring on the map that stays while units are picked.
//
// On the map table an arrow can be clicked (pickMove: its units are picked
// again) or its head dragged onto another area (retarget); each arrow is red
// when the move ends where another empire stands, and `narration` is what
// the rules say the plan will do — the Orders panel's consequences box.
//
// The same planner serves a second source of moves: Christianity's
// conversion before an action (source 'christianity', ./christianityPlan.ts).
// Then only the units the power may send can be picked, only to the neutral
// areas it allows, and the plan is a single move sent as one PRE_ACTION.

import { useMemo, useState } from 'react'
import type { GameState } from '../rules.ts'
import type { AreaId, GameData, LeaderId, PlayerId, UnitId } from '../types.ts'
import { convertMoves, convertPreview } from './christianityPlan.ts'
import { applyPlan, canMove, destinations, movesLeft, reachers, routes, without, type Leg, type PlannedMove } from './movePlanner.ts'
import { undone } from './undone.ts'
import { loadPlan, planKey, planStamp, savePlan } from './planStore.ts'

interface Draft {
  at: number
  plan: PlannedMove[]
  origin: AreaId | null
  target: AreaId | null
  units: UnitId[]
  leaders: LeaderId[]
}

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
  error: string | null
  origin: AreaId | null
  /** Where "To an area" (or "From an area" after its start) is sending units: picked in the panel, or by clicking an area the empire doesn't hold. */
  target: AreaId | null
  setTarget: (area: AreaId | null) => void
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
  /** Open an area's units (the radial menu), as clicking it with nothing picked does; again closes it. */
  open: (area: AreaId) => void
  /** Arrows for the map; `danger` = the move ends where another empire stands (a conflict). */
  arrows: { from: AreaId; path: AreaId[]; count: number; danger: boolean }[]
  /** What the plan will do, in the rules' own words (the consequences box). */
  narration: string[]
  /** Picked units that are already part of a planned move. */
  pickedPlanned: boolean
  clickArea: (area: AreaId) => void
  setUnits: (ids: UnitId[]) => void
  setLeaders: (ids: LeaderId[]) => void
  /** Pick nothing, the area staying open (setUnits and setLeaders each start from what is on screen, so calling both would keep the units). */
  pickNone: () => void
  sendBack: () => void
  removeMove: (index: number) => void
  /** Pick a planned move's units again (clicking its arrow). */
  pickMove: (index: number) => void
  /** Send a planned move somewhere else (its arrow head dropped on an area); false if they can't go there. */
  retarget: (index: number, area: AreaId) => boolean
  cancel: () => void
  clear: () => void
  /** Put a whole new plan in place ("To an area" sends several moves at once); `origin` keeps an area open ("From an area"), `target` the destination. */
  replacePlan: (plan: PlannedMove[], origin?: AreaId | null, target?: AreaId | null) => void
}


export function useMovePlan(state: GameState, me: PlayerId | null, source: MoveSource = 'manoeuvre'): MovePlan | null {
  const g = state.game
  const s = g.step
  const convert = useMemo(() => (source === 'christianity' ? convertMoves(state, me) : null), [source, state, me])
  const manoeuvring = source === 'manoeuvre' && Boolean(me) && state.status === 'active' && s.kind === 'move' && s.player === me && !g.disorderRemovedThisPass && state.pendingPlayerIds.includes(me!)
  const active = manoeuvring || Boolean(convert)
  const at = state.actionHistory.length
  // The moves saved in this browser on this very game (./planStore.ts: a reload), if the rules still take them; else, after an Undo of this manoeuvre's MOVES, the moves undone.
  const key = manoeuvring && me && s.kind === 'move' ? planKey(state, me, s.empireId, `move:${s.pass}`) : null
  const { seed, saved } = useMemo(() => {
    const kept = key ? loadPlan<PlannedMove[]>(key, [planStamp(state)]) : null
    if (kept && me && !applyPlan(state, me, kept).error) return { seed: kept, saved: true }
    return { seed: manoeuvring ? (undone(state, me, 'MOVES')?.moves ?? []).map((mv) => ({ unitIds: mv.unitIds, leaderIds: mv.leaderIds ?? [], path: mv.path })) : [], saved: false }
  }, [manoeuvring, state, me, key])
  const [raw, setRaw] = useState<Draft>({ at, plan: seed, origin: null, target: null, units: [], leaders: [] })
  const draft: Draft = raw.at === at ? raw : { at, plan: seed, origin: null, target: null, units: [], leaders: [] }
  const update = (patch: Partial<Draft>) => {
    setRaw({ ...draft, ...patch })
    if (key && patch.plan && patch.plan !== draft.plan) savePlan(key, planStamp(state), patch.plan)
  }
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
        const key = `${now.area}|${now.type}|${now.mp}|${now.aboard ? 1 : 0}`
        if (!known.has(key)) known.set(key, canMove(state, applied.g, me, u.id))
        ok = known.get(key)!
      }
      if (ok) counts.set(now.area, (counts.get(now.area) ?? 0) + 1)
    }
    return [...counts].map(([area, count]) => ({ area, count })).sort((a, b) => b.count - a.count || a.area.localeCompare(b.area))
  }, [active, convert, me, applied, s, g, state, draft.plan])
  if (!active || !me || !applied) return null
  const preview = applied.g
  const empireId = convert ? convert.empireId : s.kind === 'move' ? s.empireId : ''
  const withUnits = starts.map((x) => x.area)
  const planned = new Set(draft.plan.flatMap((mv) => mv.unitIds))
  // A click on an area the empire doesn't hold: its destination, if any unit can reach it — with the open area's units if they can.
  const pickTarget = (area: AreaId) => {
    const rs = reachers(state, me, draft.plan).get(area)
    if (!rs?.length) return false
    const fromOrigin = Boolean(draft.origin && rs.some((r) => r.start === draft.origin))
    update({ origin: fromOrigin ? draft.origin : null, target: area, units: [], leaders: [] })
    return true
  }
  return {
    source: convert ? 'christianity' : 'manoeuvre',
    empireId,
    movable: convert ? new Set(convert.byUnit.keys()) : null,
    preview,
    restored: !saved && seed.length > 0 && draft.plan === seed,
    plan: draft.plan,
    error: applied.error,
    origin: draft.origin,
    target: draft.target,
    setTarget: (target) => update({ target, units: [], leaders: [] }),
    units: draft.units,
    leaders: draft.leaders,
    targets,
    legs,
    highlight: draft.units.length ? [...targets.keys()] : draft.target ? [draft.target] : draft.origin ? [] : withUnits,
    starts,
    open: (area) => update({ origin: area === draft.origin ? null : area, target: null, units: [], leaders: [] }),
    arrows: draft.plan.map((mv) => {
      const end = mv.path[mv.path.length - 1]
      const danger = Object.values(preview.units).some((u) => u.area === end && !u.aboard && u.empireId !== empireId)
      return { from: mv.from ?? g.units[mv.unitIds[0]]?.area, path: mv.path, count: mv.unitIds.length, danger }
    }),
    narration: applied.narration,
    pickedPlanned: draft.units.some((id) => planned.has(id)),
    clickArea: (area) => {
      const sent = legs.get(area)
      if (draft.units.length && sent) {
        const moves: PlannedMove[] = sent.map(({ unitIds, leaderIds, path, from }) => ({ unitIds, leaderIds, path, from }))
        // Christianity's plan is its one move; a Manoeuvre's grows, and the radial menu stays open on the area for sending the rest elsewhere.
        if (convert) update({ plan: moves, origin: null, target: null, units: [], leaders: [] })
        else update({ plan: [...without(draft.plan, draft.units, draft.leaders), ...moves], target: null, units: [], leaders: [] })
      } else if (draft.units.length && Object.values(g.units).some((u) => draft.units.includes(u.id) && u.area === area)) {
        // Back where they started: the same as sending them back.
        update({ plan: without(draft.plan, draft.units, draft.leaders), target: null, units: [], leaders: [] })
      } else if (!convert && s.kind === 'move' && preview.areas[area]?.heldBy !== empireId && pickTarget(area)) {
        // Not the empire's own area: where to go (see the top of this file).
      } else if (area !== draft.origin && withUnits.includes(area)) update({ origin: area, target: null, units: [], leaders: [] })
      else update({ origin: null, target: null, units: [], leaders: [] })
    },
    setUnits: (units) => update({ units }),
    setLeaders: (leaders) => update({ leaders }),
    pickNone: () => update({ units: [], leaders: [] }),
    sendBack: () => update({ plan: without(draft.plan, draft.units, draft.leaders), origin: null, target: null, units: [], leaders: [] }),
    removeMove: (i) => update({ plan: draft.plan.filter((_, j) => j !== i), origin: null, target: null, units: [], leaders: [] }),
    pickMove: (i) => {
      const mv = draft.plan[i]
      if (mv) update({ origin: mv.path[mv.path.length - 1], target: null, units: mv.unitIds, leaders: mv.leaderIds })
    },
    retarget: (i, area) => {
      const mv = draft.plan[i]
      if (!mv || !me) return false
      const start = mv.from ?? g.units[mv.unitIds[0]]?.area
      const rest = draft.plan.filter((_, j) => j !== i)
      if (convert) {
        if (area === start) update({ plan: [], origin: null, target: null, units: [], leaders: [] })
        else if (convert.byUnit.get(mv.unitIds[0])?.includes(area)) update({ plan: [{ ...mv, path: [area] }], origin: null, target: null, units: [], leaders: [] })
        else return false
        return true
      }
      const path = destinations(state, applyPlan(state, me, rest).g, me, mv.unitIds, mv.leaderIds).get(area)
      if (!path) return false
      if (area === start) update({ plan: rest, origin: null, target: null, units: [], leaders: [] })
      else update({ plan: [...rest.slice(0, i), { ...mv, path }, ...rest.slice(i)], origin: null, target: null, units: [], leaders: [] })
      return true
    },
    cancel: () => update({ origin: null, target: null, units: [], leaders: [] }),
    clear: () => update({ plan: [], origin: null, target: null, units: [], leaders: [] }),
    replacePlan: (plan, origin = null, target = null) => update({ plan, origin, target, units: [], leaders: [] }),
  }
}
