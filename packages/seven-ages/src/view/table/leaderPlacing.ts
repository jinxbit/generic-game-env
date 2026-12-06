// Placing a leader in Civilise, shared by the Orders panel and the map: the
// leader is picked first (a named leader from the empire card, or the one just
// drawn from the cup), then where it goes — the legal areas are lit on the map
// and listed as buttons, and either adds it. A named leader joins the Civilise
// plan; a drawn one is kept at once (the draw already sent the plan so far).

import { contextFor } from '../../rules.ts'
import { areasOf } from '../../engine/query.ts'
import { LEADER_CUP } from '../../data/leaders.ts'
import type { AreaId, GameAction, LeaderType } from '../../types.ts'
import { problem } from '../probe.ts'
import type { Table } from './context.ts'

/** The leader being placed: a named leader picked in the planner (by name). */
export type Placing = { kind: 'named'; name: string; types: LeaderType[] }

/** What is being placed right now: the drawn leader if there is one, else the named leader picked. */
export function placingNow(t: Table): { kind: 'named' | 'drawn'; name: string; types: LeaderType[] } | null {
  const s = t.g.step
  if (s.kind !== 'civilise' || s.player !== t.me || !t.myTurn) return null
  if (s.drawnLeader) {
    const c = LEADER_CUP.find((x) => x.id === s.drawnLeader)
    return c && c.types.length ? { kind: 'drawn', name: c.name, types: c.types } : null
  }
  return t.placing ? { ...t.placing } : null
}

/** Where it may go: the empire's areas with its units that the rules accept (after the plan so far). */
export function placingAreas(t: Table): AreaId[] {
  const p = placingNow(t)
  const s = t.g.step
  if (!p || s.kind !== 'civilise' || !s.empireId || !t.me) return []
  if (p.kind === 'drawn') {
    const ctx = t.ctx
    return areasOf(ctx, s.empireId).filter((a) => !problem(t.state, { type: 'KEEP_LEADER', playerId: t.me, keep: true, area: a } as GameAction))
  }
  const plan = t.civilising
  if (!plan) return []
  const ctx = contextFor(plan.preview, null)
  return areasOf(ctx, s.empireId).filter((a) => !plan.check({ type: 'PROMOTE_NAMED', name: p.name, area: a }))
}

/** Put it there: into the plan (named) or kept now (drawn). */
export function placeAt(t: Table, area: AreaId): void {
  const p = placingNow(t)
  if (!p) return
  if (p.kind === 'drawn') t.act({ type: 'KEEP_LEADER', keep: true, area })
  else {
    t.civilising?.add({ type: 'PROMOTE_NAMED', name: p.name, area })
    t.setPlacing(null)
  }
}
