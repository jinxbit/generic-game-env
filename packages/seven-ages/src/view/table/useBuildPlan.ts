// A build being planned on the table — an empire's set-up build or a
// Production. Like a manoeuvre or a Civilise, it's a plan until it is sent:
// the units not maintained (when the treasury can't keep them all), then
// every placement (a unit, a fort, the named leader, an elite), go into a
// local list, can be dropped again, and the map and the Orders' build panel show the
// game as the plan leaves it — so only what the rules would still accept is
// offered, with the money left. One button sends the whole build as one
// BUILD_PLAN action and ends it. The action's own events (Brilliant
// Financier, Patrie en Danger, Brilliant Birth…, rules version 7) join the
// plan too, after the upkeep and before every build, since income events
// must come first. Until it is sent, the plan is kept in this browser
// (../planStore.ts), so a reload opens it again. What each part costs is read
// off the plan itself (`costs`), so a plan opened again — after a reload or an
// Undo — lists the same as one just made (Lior, 25 Dec 2026). Builds run in the
// order they were clicked, except an elite marker, which can be put before all
// the others (`eliteFirst`): it costs 1 for each unit on the map (04.030), so
// before the new units it is cheaper (Lior, 26 Dec 2026).

import { createRandom } from '@game-platform/sdk'
import { useMemo, useState } from 'react'
import { gameDefinition, type GameState } from '../../rules.ts'
import { buildOptions, type BuildOptions } from '../buildOptions.ts'
import { undone } from '../undone.ts'
import { loadPlan, planKey, planStamp, savePlan } from '../planStore.ts'
import type { BuildPlanPart, GameAction, PlayerId, UnitId } from '../../types.ts'

export interface BuildPlan {
  parts: BuildPlanPart[]
  /** What each part takes from the treasury in its place in the plan; 0 for a part the rules refuse, or that brings money. */
  costs: number[]
  /** The plan is the one an Undo just took back (nothing changed since). */
  restored: boolean
  /** The game as the plan leaves it. */
  preview: GameState
  /** Why the rules refuse the plan as it stands (after dropping a part), or null. */
  error: string | null
  /** What the build offers before any of its builds is planned (upkeep and cards counted): the build panel keeps these buttons whatever is planned. */
  offered: BuildOptions | null
  add: (part: BuildPlanPart) => void
  /** Add several parts in turn, each only if the rules still take it after those before it (money, counters, an area's limit); returns the ones added. */
  addAll: (parts: BuildPlanPart[]) => BuildPlanPart[]
  /** What an elite marker would cost built before every other build, planned already or not; null when the rules refuse that, or it stands there. */
  eliteFirst: number | null
  /** Put the elite marker before every other build: moves the planned one, or adds it there. */
  putEliteFirst: () => void
  /** Null when the rules would accept this part in its place in the plan; else why not. */
  check: (part: BuildPlanPart) => string | null
  /** The units not maintained (a Production that can't pay for them all): the plan's first part. */
  notMaintained: UnitId[]
  setNotMaintained: (ids: UnitId[]) => void
  remove: (index: number) => void
  /** Drop every part `which` picks, at once. */
  removeAll: (which: (part: BuildPlanPart) => boolean) => void
  clear: () => void
  /** The action that sends the plan (and ends the build unless `end` is false). */
  action: (end: boolean, extra?: BuildPlanPart) => GameAction
}

/** Upkeep first, then the action's events, then the builds. */
const rank = (p: BuildPlanPart) => (p.type === 'DISBAND' ? 0 : p.type === 'PLAY_EVENT' ? 1 : 2)
function placed(parts: BuildPlanPart[], part: BuildPlanPart): BuildPlanPart[] {
  return [...parts.filter((p) => rank(p) <= rank(part)), part, ...parts.filter((p) => rank(p) > rank(part))]
}

/** The plan with its elite marker (added when it has none) before every other build; the upkeep and the events stay ahead of it. */
export function withEliteFirst(parts: BuildPlanPart[]): BuildPlanPart[] {
  const rest = parts.filter((p) => p.type !== 'BUILD_ELITE')
  return [...rest.filter((p) => rank(p) < 2), { type: 'BUILD_ELITE' }, ...rest.filter((p) => rank(p) === 2)]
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

/** What each part in turn takes from the treasury, tried on the game the parts before it leave. */
export function partCosts(state: GameState, me: PlayerId, parts: BuildPlanPart[]): number[] {
  const s = state.game.step
  const empireId = 'empireId' in s ? s.empireId : null
  const money = (x: GameState) => (empireId && x.game.empires[empireId]?.money) || 0
  let at = state
  return parts.map((part) => {
    const next = run(at, me, [part]).state
    if (!next) return 0
    const cost = money(at) - money(next)
    at = next
    return Math.max(0, cost)
  })
}

export function useBuildPlan(state: GameState, me: PlayerId | null): BuildPlan | null {
  const s = state.game.step
  const active = Boolean(me) && state.status === 'active' && ((s.kind === 'setup' && s.stage === 'build') || s.kind === 'build' || s.kind === 'maintain') && s.player === me
  const at = state.actionHistory.length
  // The plan saved in this browser on this very game (../planStore.ts: a reload), else, after an Undo of this build's BUILD_PLAN, what was undone — as much of either as the rules still take.
  const key = active && me ? planKey(state, me, 'empireId' in s ? s.empireId : null, `build:${s.kind}`) : null
  const { seed, saved } = useMemo(() => {
    const kept = key ? loadPlan<BuildPlanPart[]>(key, [planStamp(state)]) : null
    const parts = active && me ? [...(kept ?? undone(state, me, 'BUILD_PLAN')?.parts ?? [])] : []
    while (parts.length && run(state, me!, parts).error) parts.pop()
    return { seed: parts, saved: Boolean(kept) }
  }, [active, state, me, key])
  const [raw, setRaw] = useState<{ at: number; parts: BuildPlanPart[] }>({ at, parts: seed })
  const parts = raw.at === at ? raw.parts : seed
  const result = useMemo(() => (active && me ? run(state, me, parts) : null), [active, me, state, parts])
  const costs = useMemo(() => (active && me ? partCosts(state, me, parts) : []), [active, me, state, parts])
  const before = JSON.stringify(parts.filter((p) => rank(p) < 2))
  const offered = useMemo(() => {
    const start = active && me ? run(state, me, JSON.parse(before) as BuildPlanPart[]).state : null
    return start && buildOptions(start, me)
  }, [active, me, state, before])
  const eliteFirst = useMemo(() => {
    const first = withEliteFirst(parts)
    const at = first.findIndex((p) => p.type === 'BUILD_ELITE')
    if (!active || !me || parts[at]?.type === 'BUILD_ELITE' || run(state, me, first).error) return null
    return partCosts(state, me, first.slice(0, at + 1))[at]
  }, [active, me, state, parts])
  if (!active || !me || !result) return null
  const set = (next: BuildPlanPart[]) => {
    setRaw({ at, parts: next })
    if (key) savePlan(key, planStamp(state), next)
  }
  return {
    parts,
    costs,
    restored: !saved && seed.length > 0 && parts === seed,
    preview: result.state ?? state,
    error: result.error,
    offered,
    add: (part) => set(placed(parts, part)),
    addAll: (more) => {
      let next = parts
      const added: BuildPlanPart[] = []
      for (const part of more) {
        const tried = placed(next, part)
        if (run(state, me, tried).error) continue
        next = tried
        added.push(part)
      }
      if (added.length) set(next)
      return added
    },
    eliteFirst,
    putEliteFirst: () => set(withEliteFirst(parts)),
    check: (part) => run(state, me, placed(parts, part)).error,
    notMaintained: parts[0]?.type === 'DISBAND' ? parts[0].unitIds : [],
    setNotMaintained: (ids) => {
      const rest = parts.filter((p) => p.type !== 'DISBAND')
      set(ids.length ? [{ type: 'DISBAND', unitIds: ids }, ...rest] : rest)
    },
    remove: (i) => set(parts.filter((_, j) => j !== i)),
    removeAll: (which) => set(parts.filter((p) => !which(p))),
    clear: () => set([]),
    action: (end, extra) => ({ type: 'BUILD_PLAN', playerId: me, parts: extra ? placed(parts, extra) : parts, end }),
  }
}
