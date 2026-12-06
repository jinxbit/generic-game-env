// What a plan changes, read as a diff between the real state (`t.g`) and the
// state the plan leaves (`t.view`, the same preview the map draws). Every
// planner — Build and upkeep, Move, Civilise — gets its changes shown by the
// hover card, stack fans and empire cards through these helpers, with no
// per-planner code: things a plan takes away stay listed, struck through and
// marked with where they go (leaving → Persia, → pool, retiring), and things
// it brings are marked as arriving or new.

import type { AreaId, EmpireId, GameData, Leader } from '../../types.ts'

export interface UnitGroup {
  type: string
  count: number
  /** The other end of a move: where they go (leaving) or come from (arriving). */
  other: AreaId | null
}

export interface AreaChanges {
  /** Units in the area now that the plan sends elsewhere. */
  leaving: UnitGroup[]
  /** Units the plan brings in from another area. */
  arriving: UnitGroup[]
  /** Units the plan takes off the map (unpaid upkeep, losses…). */
  removed: UnitGroup[]
  /** Units the plan puts on the map (a build). */
  added: UnitGroup[]
  /** Leaders that leave: `to` null when they are retired. */
  leadersLeaving: { leader: Leader; to: AreaId | null }[]
  /** Leaders that come: `from` null when the plan raises them. */
  leadersArriving: { leader: Leader; from: AreaId | null }[]
}

const EMPTY: AreaChanges = { leaving: [], arriving: [], removed: [], added: [], leadersLeaving: [], leadersArriving: [] }

function push(list: UnitGroup[], type: string, other: AreaId | null) {
  const hit = list.find((x) => x.type === type && x.other === other)
  if (hit) hit.count++
  else list.push({ type, count: 1, other })
}

/** One empire's planned changes in one area (`was` the real state, `now` the plan's). */
export function areaChanges(was: GameData, now: GameData, area: AreaId, empireId: EmpireId | 'kingdom'): AreaChanges {
  if (was === now) return EMPTY
  const out: AreaChanges = { leaving: [], arriving: [], removed: [], added: [], leadersLeaving: [], leadersArriving: [] }
  for (const u of Object.values(was.units)) {
    if (u.empireId !== empireId || u.area !== area || u.aboard) continue
    const n = now.units[u.id]
    if (!n) push(out.removed, u.type, null)
    else if (n.area !== area) push(out.leaving, u.type, n.area)
  }
  for (const u of Object.values(now.units)) {
    if (u.empireId !== empireId || u.area !== area || u.aboard) continue
    const w = was.units[u.id]
    if (!w) push(out.added, u.type, null)
    else if (w.area !== area) push(out.arriving, u.type, w.area)
  }
  for (const l of Object.values(was.leaders)) {
    if (l.empireId !== empireId || l.area !== area) continue
    const n = now.leaders[l.id]
    if (!n) out.leadersLeaving.push({ leader: l, to: null })
    else if (n.area !== area) out.leadersLeaving.push({ leader: l, to: n.area })
  }
  for (const l of Object.values(now.leaders)) {
    if (l.empireId !== empireId || l.area !== area) continue
    const w = was.leaders[l.id]
    if (!w) out.leadersArriving.push({ leader: l, from: null })
    else if (w.area !== area) out.leadersArriving.push({ leader: l, from: w.area })
  }
  return out
}

export const hasChanges = (c: AreaChanges) => c.leaving.length + c.arriving.length + c.removed.length + c.added.length + c.leadersLeaving.length + c.leadersArriving.length > 0

/** A list before and after a plan (an empire's religions and governments, artefacts in an area): what stays, what goes, what comes. */
export function listDiff<T>(before: T[], after: T[]): { kept: T[]; gone: T[]; added: T[] } {
  return { kept: after.filter((x) => before.includes(x)), gone: before.filter((x) => !after.includes(x)), added: after.filter((x) => !before.includes(x)) }
}
