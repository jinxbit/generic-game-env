// What the viewer could build right now, area by area — for the build panel
// and the map highlights. Legality comes from the rules themselves
// (`nextBuild` / `nextFort` in engine/production.ts, and a dry run of
// `setupLeader` on a copy), so the panel offers exactly what the rules would
// accept, never a choice that would be rejected.

import { cardById } from '../data/cards/index.ts'
import { UNIT_TYPES } from '../data/units.ts'
import { nextBuild, nextFort } from '../engine/production.ts'
import { ageOfEmpire, areasOf } from '../engine/query.ts'
import { setupLeader } from '../engine/start.ts'
import { contextFor, type GameState } from '../rules.ts'
import type { AreaId, PlayerId } from '../types.ts'

export interface BuildChoice {
  /** BUILD unit type, or 'fort' / a named leader. */
  kind: 'unit' | 'fort' | 'leader'
  id: string
  name: string
  cost: number
}

export interface BuildArea {
  id: AreaId
  name: string
  grid: string
  choices: BuildChoice[]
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
  const ctx = contextFor(state, null)
  const card = cardById(e.cardId).empire
  const candidates = inSetup ? card.starts : areasOf(ctx, e.id)
  const leaders = inSetup ? (card.namedLeaders ?? []).filter((l) => l.age === ageOfEmpire(e)) : []
  const areas: BuildArea[] = []
  for (const id of candidates) {
    const a = g.map.areas.find((x) => x.id === id)
    if (!a) continue
    const choices: BuildChoice[] = []
    for (const t of UNIT_TYPES) {
      const next = nextBuild(ctx, t.id, id)
      if ('cost' in next) choices.push({ kind: 'unit', id: t.id, name: t.name, cost: next.cost })
    }
    const fort = nextFort(ctx, id)
    if ('cost' in fort) choices.push({ kind: 'fort', id: 'fort', name: 'Fort', cost: fort.cost })
    for (const l of leaders) {
      try {
        setupLeader(contextFor(state, null), me, l.name, id)
        choices.push({ kind: 'leader', id: l.name, name: `${l.name} (${l.types.join('/')})`, cost: 0 })
      } catch {
        // not available here
      }
    }
    areas.push({ id, name: a.name, grid: a.grid, choices })
  }
  return { empireName: e.name, money: e.money, inSetup, areas }
}
