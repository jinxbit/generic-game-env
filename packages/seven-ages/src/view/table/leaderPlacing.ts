// Placing a leader in Civilise, shared by the Orders panel and the map: the
// leader is picked first (a named leader from the empire card, or the one just
// drawn from the cup), then where it goes — the legal areas are lit on the map
// and listed as buttons, and either adds it. A named leader joins the Civilise
// plan; a drawn one is kept at once (the draw already sent the plan so far).
//
// An artefact that goes on the map works the same way: once its card and the
// empire are picked in the planner (CivilisePlanner.tsx ArtefactPicker), the
// areas the rules would take it in are lit on the map and listed, and either
// adds it to the plan.

import { contextFor } from '../../rules.ts'
import { areasOf, landAreasOf } from '../../engine/query.ts'
import { LEADER_CUP } from '../../data/leaders.ts'
import type { AreaId, CivilisePart, EmpireId, GameAction, LeaderType } from '../../types.ts'
import { problem } from '../probe.ts'
import type { Table } from './context.ts'

/** What waits for its area: a named leader picked in the planner (by name), or an artefact card going on an empire's land. */
export type Placing = { kind: 'named'; name: string; types: LeaderType[] } | { kind: 'artefact'; cardId: number; empireId: EmpireId; name: string }

type PlacingNow = { kind: 'named' | 'drawn'; name: string; types: LeaderType[] } | { kind: 'artefact'; cardId: number; empireId: EmpireId; name: string }

/** The PLAY_ARTEFACT part an artefact placing becomes in `area`. */
function artefactPart(p: { cardId: number; empireId: EmpireId }, area: AreaId): CivilisePart {
  return { type: 'PLAY_ARTEFACT', cardId: p.cardId, empireId: p.empireId, area }
}

/** What is being placed right now: the drawn leader if there is one, else the named leader or artefact picked. */
export function placingNow(t: Table): PlacingNow | null {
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
  if (p.kind === 'artefact') return landAreasOf(ctx, p.empireId).filter((a) => !plan.check(artefactPart(p, a)))
  return areasOf(ctx, s.empireId).filter((a) => !plan.check({ type: 'PROMOTE_NAMED', name: p.name, area: a }))
}

/** Put it there: into the plan (named) or kept now (drawn). */
export function placeAt(t: Table, area: AreaId): void {
  const p = placingNow(t)
  if (!p) return
  if (p.kind === 'drawn') t.act({ type: 'KEEP_LEADER', keep: true, area })
  else if (p.kind === 'artefact') {
    t.civilising?.add(artefactPart(p, area))
    t.setPlacing(null)
  } else {
    t.civilising?.add({ type: 'PROMOTE_NAMED', name: p.name, area })
    t.setPlacing(null)
  }
}
