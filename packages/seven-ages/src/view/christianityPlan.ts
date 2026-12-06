// Christianity's conversion move (a pre-action power, 02.005) planned with
// the Manoeuvre planner (./useMovePlan.ts with source 'christianity'), the
// same steps as a Manoeuvre: a start area, a unit, where it goes — but only
// what the power allows. The legal moves come straight from the engine
// (engine/powers.ts `christianityTargets`): one unit of the empire, from one
// of its areas, into an adjacent neutral land area; the area it leaves keeps
// a unit. A plan is one such move, sent as one PRE_ACTION.
//
// The preview moves the unit and marks the area held; whether a neutral
// kingdom there resists is a card pick the server makes on Submit, so the
// narration says so rather than guessing.

import { christianityTargets } from '../engine/powers.ts'
import { UNIT_TYPE } from '../engine/query.ts'
import { contextFor, type GameState } from '../rules.ts'
import type { AreaId, EmpireId, GameAction, GameData, PlayerId, UnitId } from '../types.ts'

export interface ConvertMoves {
  empireId: EmpireId
  /** Each unit that may go, and where (one area each, adjacent and neutral). */
  byUnit: Map<UnitId, AreaId[]>
}

/** The conversion moves open to `me` now, or null when Christianity's convert isn't theirs to use. */
export function convertMoves(state: GameState, me: PlayerId | null): ConvertMoves | null {
  const s = state.game.step
  if (!me || state.status !== 'active' || s.kind !== 'preAction' || s.player !== me || !state.pendingPlayerIds.includes(me)) return null
  const marker = state.game.markers.find((m) => m.id === s.marker)
  const e = marker?.empireId ? state.game.empires[marker.empireId] : null
  if (!e) return null
  const byUnit = new Map<UnitId, AreaId[]>()
  for (const c of christianityTargets(contextFor(state, null), e).convert) for (const u of c.units) byUnit.set(u, [...(byUnit.get(u) ?? []), c.area])
  return { empireId: e.id, byUnit }
}

/** The game after the conversion move, as the map shows it, and what it will do. */
export function convertPreview(state: GameState, empireId: EmpireId, unitId: UnitId | null, to: AreaId | null): { g: GameData; narration: string[] } {
  const g = state.game
  if (!unitId || !to || !g.units[unitId]) return { g, narration: [] }
  const name = (a: AreaId) => g.map.areas.find((x) => x.id === a)?.name ?? a
  const u = g.units[unitId]
  const kingdom = Object.values(g.units).filter((x) => x.area === to && x.empireId === 'kingdom').length
  const preview: GameData = { ...g, units: { ...g.units, [unitId]: { ...u, area: to } }, areas: { ...g.areas, [to]: { ...g.areas[to], heldBy: empireId } } }
  return {
    g: preview,
    narration: [
      `Christianity: the ${g.empires[empireId]?.name ?? ''} send their ${UNIT_TYPE[u.type]?.name ?? u.type} from ${name(u.area)} to convert ${name(to)}.`,
      ...(kingdom && state.options.neutralKingdoms ? [`Its kingdom (${kingdom} unit${kingdom === 1 ? '' : 's'}) resists unless a card picked is ${kingdom} or more; if it resists, the unit stays where it is.`] : []),
    ],
  }
}

export function convertAction(unitId: UnitId, to: AreaId): Omit<Extract<GameAction, { type: 'PRE_ACTION' }>, 'playerId'> {
  return { type: 'PRE_ACTION', power: 'christianityConvert', area: to, unitId }
}
