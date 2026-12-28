// What the viewer could build right now, area by area — for the build panel
// and the map highlights. Legality comes from the rules themselves
// (`nextBuild` / `nextFort` in engine/production.ts, and a dry run of
// `setupLeader` on a copy), so the panel never offers a choice that would be
// rejected.
//
// Each area also lists what the empire could build there in principle but
// can't right now — short of money, no counters left, the area's placement
// limit reached… — with every reason, from the same checks (`buildCheck` /
// `fortCheck`, which `nextBuild` / `nextFort` are made of, so a choice is in
// exactly one of the two lists). The panels show those as disabled buttons
// whose tooltip says why. Types beyond the empire's progress level, or that
// can't stand in the area at all, are in neither. Nor is the older side of a
// counter whose modern side is offered there (./modernUnits.ts).

import { cardById } from '../data/cards/index.ts'
import { FORT_COST } from '../data/progress.ts'
import { UNIT_TYPES } from '../data/units.ts'
import { sorted } from '../engine/context.ts'
import { buildCheck, counterPool, fortCheck } from '../engine/production.ts'
import { ageOfEmpire, areasOf, startsOf } from '../engine/query.ts'
import { setupLeader } from '../engine/start.ts'
import { contextFor, readingContext, type GameState } from '../rules.ts'
import type { AreaId, PlayerId } from '../types.ts'
import { modernOnly } from './modernUnits.ts'

export interface BuildChoice {
  /** BUILD unit type, or 'fort' / a named leader. */
  kind: 'unit' | 'fort' | 'leader'
  id: string
  name: string
  cost: number
  /** Units: counters left to build from, out of how many (Lior, 15 Dec 2026). Types of one line share them. */
  pool?: { left: number; total: number }
}

export interface BuildArea {
  id: AreaId
  name: string
  grid: string
  choices: BuildChoice[]
  /** Buildable here in principle, but not now: each with every reason why (cost null for a fort's). */
  unavailable: (BuildChoice & { reasons: string[] })[]
}

export interface BuildOptions {
  empireName: string
  money: number
  inSetup: boolean
  areas: BuildArea[]
}

/** Null unless the viewer is building (empire set-up or Production) right now. */
export function buildOptions(state: GameState, me: PlayerId | null): BuildOptions | null {
  const g = state.game
  const s = g.step
  if (!me || !('player' in s) || s.player !== me) return null
  const inSetup = s.kind === 'setup' && s.stage === 'build'
  if (!inSetup && s.kind !== 'build') return null
  const e = g.empires[s.empireId]
  if (!e) return null
  const ctx = sorted(readingContext(state))
  const card = cardById(e.cardId).empire
  const candidates = inSetup ? startsOf(e) : areasOf(ctx, e.id)
  const leaders = inSetup ? (card.namedLeaders ?? []).filter((l) => (!l.late || g.printedStarts) && l.age === ageOfEmpire(e)) : []
  const areas: BuildArea[] = []
  for (const id of candidates) {
    const a = g.map.areas.find((x) => x.id === id)
    if (!a) continue
    const choices: BuildChoice[] = []
    const unavailable: BuildArea['unavailable'] = []
    const units: BuildArea['unavailable'] = []
    for (const t of UNIT_TYPES) {
      const check = buildCheck(ctx, t.id, id)
      if (check.never || check.cost === null) continue
      units.push({ kind: 'unit', id: t.id, name: t.name, cost: check.cost, pool: counterPool(ctx, e, t), reasons: check.blocked })
    }
    for (const { reasons, ...choice } of modernOnly(units, (u) => !u.reasons.length)) {
      if (reasons.length) unavailable.push({ ...choice, reasons })
      else choices.push(choice)
    }
    const fort = fortCheck(ctx, id)
    if (!fort.never) {
      const choice: BuildChoice = { kind: 'fort', id: 'fort', name: 'Fort', cost: FORT_COST }
      if (fort.blocked.length) unavailable.push({ ...choice, reasons: fort.blocked })
      else choices.push(choice)
    }
    for (const l of leaders) {
      try {
        setupLeader(contextFor(state, null), me, l.name, id)
        choices.push({ kind: 'leader', id: l.name, name: `${l.name} (${l.types.join('/')})`, cost: 0 })
      } catch {
        // not available here
      }
    }
    areas.push({ id, name: a.name, grid: a.grid, choices, unavailable })
  }
  return { empireName: e.name, money: e.money, inSetup, areas }
}

/**
 * The build picks after a click on area `a`: a picked area is dropped, another
 * is added — unless none of the picked areas can build anything more, when
 * the new area replaces them (Lior, 20 Dec 2026: the spent picks clear on the
 * next click). Used by the Orders' area buttons and the map alike.
 */
export function toggleBuildPick(areas: BuildArea[], picks: AreaId[], a: AreaId): AreaId[] {
  if (picks.includes(a)) return picks.filter((x) => x !== a)
  const spent = picks.every((id) => !areas.find((x) => x.id === id)?.choices.length)
  return spent ? [a] : [...picks, a]
}
