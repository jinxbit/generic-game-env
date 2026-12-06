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
// history).
//
// On the map table an arrow can be clicked (pickMove: its units are picked
// again) or its head dragged onto another area (retarget); each arrow is red
// when the move ends where another empire stands, and `narration` is what
// the rules say the plan will do — the Orders panel's consequences box.

import { useMemo, useState } from 'react'
import type { GameState } from '../rules.ts'
import type { AreaId, GameData, LeaderId, PlayerId, UnitId } from '../types.ts'
import { applyPlan, destinations, movesLeft, type PlannedMove } from './movePlanner.ts'
import { undone } from './undone.ts'

interface Draft {
  at: number
  plan: PlannedMove[]
  origin: AreaId | null
  units: UnitId[]
  leaders: LeaderId[]
}

export interface MovePlan {
  /** The game after the planned moves — what the map shows. */
  preview: GameData
  /** The plan is the one an Undo just took back (nothing changed since). */
  restored: boolean
  plan: PlannedMove[]
  error: string | null
  origin: AreaId | null
  units: UnitId[]
  leaders: LeaderId[]
  /** Where the picked units can go (each start area's path to it). */
  targets: Map<AreaId, Map<AreaId, AreaId[]>>
  /** Areas to outline on the map. */
  highlight: AreaId[]
  /** Arrows for the map; `danger` = the move ends where another empire stands (a conflict). */
  arrows: { from: AreaId; path: AreaId[]; count: number; danger: boolean }[]
  /** What the plan will do, in the rules' own words (the consequences box). */
  narration: string[]
  /** Picked units that are already part of a planned move. */
  pickedPlanned: boolean
  clickArea: (area: AreaId) => void
  setUnits: (ids: UnitId[]) => void
  setLeaders: (ids: LeaderId[]) => void
  sendBack: () => void
  removeMove: (index: number) => void
  /** Pick a planned move's units again (clicking its arrow). */
  pickMove: (index: number) => void
  /** Send a planned move somewhere else (its arrow head dropped on an area); false if they can't go there. */
  retarget: (index: number, area: AreaId) => boolean
  cancel: () => void
  clear: () => void
}

/** The plan without these units and leaders (moves left empty are dropped). */
function without(plan: PlannedMove[], units: UnitId[], leaders: LeaderId[]): PlannedMove[] {
  return plan
    .map((mv) => ({ ...mv, unitIds: mv.unitIds.filter((id) => !units.includes(id)), leaderIds: mv.leaderIds.filter((id) => !leaders.includes(id)) }))
    .filter((mv) => mv.unitIds.length > 0)
}

export function useMovePlan(state: GameState, me: PlayerId | null): MovePlan | null {
  const g = state.game
  const s = g.step
  const active = Boolean(me) && state.status === 'active' && s.kind === 'move' && s.player === me && !g.disorderRemovedThisPass && state.pendingPlayerIds.includes(me!)
  const at = state.actionHistory.length
  // After an Undo of this manoeuvre's MOVES, start from the moves undone.
  const seed = useMemo<PlannedMove[]>(() => (active ? (undone(state, me, 'MOVES')?.moves ?? []).map((mv) => ({ unitIds: mv.unitIds, leaderIds: mv.leaderIds ?? [], path: mv.path })) : []), [active, state, me])
  const [raw, setRaw] = useState<Draft>({ at, plan: seed, origin: null, units: [], leaders: [] })
  const draft: Draft = raw.at === at ? raw : { at, plan: seed, origin: null, units: [], leaders: [] }
  const update = (patch: Partial<Draft>) => setRaw({ ...draft, ...patch })
  const applied = useMemo(() => (active && me ? applyPlan(state, me, draft.plan) : null), [active, me, state, draft.plan])
  // Destinations of the picked units, from where they actually stand, with the rest of the plan in place.
  const targets = useMemo(() => {
    const out = new Map<AreaId, Map<AreaId, AreaId[]>>()
    if (!active || !me || !draft.units.length) return out
    const rest = applyPlan(state, me, without(draft.plan, draft.units, draft.leaders)).g
    const starts = [...new Set(draft.units.map((id) => g.units[id]?.area).filter(Boolean))]
    const per = starts.map((start) => {
      const ids = draft.units.filter((id) => g.units[id].area === start)
      const leaders = draft.leaders.filter((id) => g.leaders[id]?.area === start)
      return [start, destinations(state, rest, me, ids, leaders)] as const
    })
    // Everywhere every group can reach.
    for (const [to] of per[0][1]) {
      if (per.every(([, d]) => d.has(to))) out.set(to, new Map(per.map(([start, d]) => [start, d.get(to)!])))
    }
    return out
  }, [active, me, state, g, draft.plan, draft.units, draft.leaders])
  if (!active || !me || !applied) return null
  const preview = applied.g
  const empireId = s.kind === 'move' ? s.empireId : ''
  const withUnits = [...new Set(Object.values(g.units).filter((u) => u.empireId === empireId && !u.landed && movesLeft(u) > 0).map((u) => preview.units[u.id]?.area ?? u.area))]
  const planned = new Set(draft.plan.flatMap((mv) => mv.unitIds))
  return {
    preview,
    restored: seed.length > 0 && draft.plan === seed,
    plan: draft.plan,
    error: applied.error,
    origin: draft.origin,
    units: draft.units,
    leaders: draft.leaders,
    targets,
    highlight: draft.units.length ? [...targets.keys()] : draft.origin ? [] : withUnits,
    arrows: draft.plan.map((mv) => {
      const end = mv.path[mv.path.length - 1]
      const danger = Object.values(preview.units).some((u) => u.area === end && !u.aboard && u.empireId !== empireId)
      return { from: mv.from ?? g.units[mv.unitIds[0]]?.area, path: mv.path, count: mv.unitIds.length, danger }
    }),
    narration: applied.narration,
    pickedPlanned: draft.units.some((id) => planned.has(id)),
    clickArea: (area) => {
      const paths = targets.get(area)
      if (draft.units.length && paths) {
        const moves: PlannedMove[] = [...paths].map(([start, path]) => ({
          unitIds: draft.units.filter((id) => g.units[id].area === start),
          leaderIds: draft.leaders.filter((id) => g.leaders[id]?.area === start),
          path,
          from: start,
        }))
        // The radial menu stays open on the area, for sending the rest elsewhere.
        update({ plan: [...without(draft.plan, draft.units, draft.leaders), ...moves], units: [], leaders: [] })
      } else if (draft.units.length && Object.values(g.units).some((u) => draft.units.includes(u.id) && u.area === area)) {
        // Back where they started: the same as sending them back.
        update({ plan: without(draft.plan, draft.units, draft.leaders), units: [], leaders: [] })
      } else if (area !== draft.origin && withUnits.includes(area)) update({ origin: area, units: [], leaders: [] })
      else update({ origin: null, units: [], leaders: [] })
    },
    setUnits: (units) => update({ units }),
    setLeaders: (leaders) => update({ leaders }),
    sendBack: () => update({ plan: without(draft.plan, draft.units, draft.leaders), origin: null, units: [], leaders: [] }),
    removeMove: (i) => update({ plan: draft.plan.filter((_, j) => j !== i), origin: null, units: [], leaders: [] }),
    pickMove: (i) => {
      const mv = draft.plan[i]
      if (mv) update({ origin: mv.path[mv.path.length - 1], units: mv.unitIds, leaders: mv.leaderIds })
    },
    retarget: (i, area) => {
      const mv = draft.plan[i]
      if (!mv || !me) return false
      const start = mv.from ?? g.units[mv.unitIds[0]]?.area
      const rest = draft.plan.filter((_, j) => j !== i)
      const path = destinations(state, applyPlan(state, me, rest).g, me, mv.unitIds, mv.leaderIds).get(area)
      if (!path) return false
      if (area === start) update({ plan: rest, origin: null, units: [], leaders: [] })
      else update({ plan: [...rest.slice(0, i), { ...mv, path }, ...rest.slice(i)], origin: null, units: [], leaders: [] })
      return true
    },
    cancel: () => update({ origin: null, units: [], leaders: [] }),
    clear: () => update({ plan: [], origin: null, units: [], leaders: [] }),
  }
}
