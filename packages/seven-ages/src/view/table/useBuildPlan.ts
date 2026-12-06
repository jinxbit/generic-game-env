// A build being planned on the table — an empire's set-up build or a
// Production. Like a manoeuvre or a Civilise, it's a plan until it is sent:
// the units not maintained (when the treasury can't keep them all), then
// every placement (a unit, a fort, the named leader, an elite), go into a
// local list, can be dropped again, and the map and the build ring show the
// game as the plan leaves it — so only what the rules would still accept is
// offered, with the money left. One button sends the whole build as one
// BUILD_PLAN action and ends it.

import { createRandom } from '@game-platform/sdk'
import { useMemo, useState } from 'react'
import { gameDefinition, type GameState } from '../../rules.ts'
import { undone } from '../undone.ts'
import type { BuildPlanPart, GameAction, PlayerId, UnitId } from '../../types.ts'

export interface BuildPlan {
  parts: BuildPlanPart[]
  /** The plan is the one an Undo just took back (nothing changed since). */
  restored: boolean
  /** The game as the plan leaves it. */
  preview: GameState
  /** Why the rules refuse the plan as it stands (after dropping a part), or null. */
  error: string | null
  add: (part: BuildPlanPart) => void
  /** The units not maintained (a Production that can't pay for them all): the plan's first part. */
  notMaintained: UnitId[]
  setNotMaintained: (ids: UnitId[]) => void
  remove: (index: number) => void
  clear: () => void
  /** The action that sends the plan (and ends the build unless `end` is false). */
  action: (end: boolean) => GameAction
}

function run(state: GameState, me: PlayerId, parts: BuildPlanPart[]): { state: GameState | null; error: string | null } {
  if (!parts.length) return { state, error: null }
  try {
    const r = gameDefinition.applyAction(state, { type: 'BUILD_PLAN', playerId: me, parts }, createRandom('build-plan', state.actionHistory.length))
    return r.ok ? { state: r.state, error: null } : { state: null, error: r.error }
  } catch (e) {
    return { state: null, error: (e as Error).message }
  }
}

export function useBuildPlan(state: GameState, me: PlayerId | null): BuildPlan | null {
  const s = state.game.step
  const active = Boolean(me) && state.status === 'active' && ((s.kind === 'setup' && s.stage === 'build') || s.kind === 'build' || s.kind === 'maintain') && s.player === me
  const at = state.actionHistory.length
  // After an Undo of this build's BUILD_PLAN, start from what was undone (as much of it as the rules still take).
  const seed = useMemo(() => {
    const parts = active && me ? [...(undone(state, me, 'BUILD_PLAN')?.parts ?? [])] : []
    while (parts.length && run(state, me!, parts).error) parts.pop()
    return parts
  }, [active, state, me])
  const [raw, setRaw] = useState<{ at: number; parts: BuildPlanPart[] }>({ at, parts: seed })
  const parts = raw.at === at ? raw.parts : seed
  const result = useMemo(() => (active && me ? run(state, me, parts) : null), [active, me, state, parts])
  if (!active || !me || !result) return null
  const set = (next: BuildPlanPart[]) => setRaw({ at, parts: next })
  return {
    parts,
    restored: seed.length > 0 && parts === seed,
    preview: result.state ?? state,
    error: result.error,
    add: (part) => set([...parts, part]),
    notMaintained: parts[0]?.type === 'DISBAND' ? parts[0].unitIds : [],
    setNotMaintained: (ids) => {
      const rest = parts.filter((p) => p.type !== 'DISBAND')
      set(ids.length ? [{ type: 'DISBAND', unitIds: ids }, ...rest] : rest)
    },
    remove: (i) => set(parts.filter((_, j) => j !== i)),
    clear: () => set([]),
    action: (end) => ({ type: 'BUILD_PLAN', playerId: me, parts, end }),
  }
}
