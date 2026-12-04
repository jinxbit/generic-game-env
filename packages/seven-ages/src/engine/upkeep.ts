// What happens at the end of every action (02.014-02.016) and "any time"
// (13.002-13.004): lost units at sea, lone leaders, vacant areas, empires
// wiped out, artefacts whose area changed hands. Plus discarding an empire
// (09.001-09.003), which a wiped-out empire shares.

import { ARTEFACT_BY_ID } from '../data/artefacts.ts'
import { UNIT_TYPES } from '../data/units.ts'
import type { AreaId, Empire } from '../types.ts'
import { chronicle, newId, playerName, say, type Ctx } from './context.ts'
import { isLand, isWater } from './map.ts'
import { controller, hasLeaderIn, ix, presentIn, removeLoneLeaders, removeUnit, unitsIn, unitsOf, UNIT_TYPE } from './query.ts'

/** Run after every action and after every step that can move or remove units. */
export function endOfAction(ctx: Ctx): void {
  const m = ix(ctx)
  const units = Object.values(ctx.g.units)
  for (const u of units) {
    if (!ctx.g.units[u.id] || u.empireId === 'kingdom') continue
    const t = UNIT_TYPE[u.type]
    if (!isWater(m, u.area)) continue
    const friendlyCoast = (m.neighbours.get(u.area) ?? []).some((n) => isLand(m, n) && controller(ctx, n) === u.empireId)
    if (t.cls === 'infantry' || t.cls === 'missile' || t.cls === 'cavalry') {
      // Marines (02.016): infantry/missiles may stay aboard next to a friendly coast; anything else at sea is lost.
      const marine = ctx.opts.marines && (t.cls === 'infantry' || t.cls === 'missile') && u.aboard && ctx.g.units[u.aboard] && friendlyCoast
      if (!marine) lose(ctx, u.id, `${t.name} stranded at sea`)
    } else if (t.galley && !friendlyCoast && !hasLeaderIn(ctx, u.empireId, 'explorer', u.area)) {
      // Galleys away from a friendly coast are lost (06.014).
      const special = ctx.g.empires[u.empireId]
      lose(ctx, u.id, `${special?.name ?? ''} galley lost far from a friendly coast`.trim())
    } else if (t.cls === 'aircraft') {
      // Aircraft must be with or next to their empire's non-aircraft units (06.020).
      const near = [u.area, ...(m.neighbours.get(u.area) ?? [])].some((a) => unitsIn(ctx, a, u.empireId).some((x) => UNIT_TYPE[x.type].cls !== 'aircraft' && UNIT_TYPE[x.type].cls !== 'starwars'))
      if (!near) lose(ctx, u.id, 'aircraft with nowhere to land')
    }
  }
  removeLoneLeaders(ctx)
  clearVacantAreas(ctx)
  dropArtefactsOfLostAreas(ctx)
  for (const e of Object.values(ctx.g.empires)) {
    if (unitsOf(ctx, e.id).length === 0) discardEmpire(ctx, e, 'wiped out')
  }
  ctx.g.peaceTreaties = ctx.g.peaceTreaties.filter((t) => controller(ctx, t.areaA) === t.a && controller(ctx, t.areaB) === t.b)
}

function lose(ctx: Ctx, unitId: string, why: string): void {
  say(ctx, `A unit is lost: ${why}.`)
  removeUnit(ctx, unitId)
}

/** Vacant areas lose leaders, artefacts, fort and disorder; a capital becomes a city (02.014). */
export function clearVacantAreas(ctx: Ctx): void {
  for (const [id, a] of Object.entries(ctx.g.areas)) {
    if (presentIn(ctx, id).length > 0) continue
    if (a.capitalOf) {
      const e = ctx.g.empires[a.capitalOf]
      if (e && e.capital === id) e.capital = null
      a.capitalOf = null
    }
    a.heldBy = null
    a.fort = false
    a.disordered = false
    if (a.artefacts.length) a.artefacts = []
    for (const l of Object.values(ctx.g.leaders)) if (l.area === id) delete ctx.g.leaders[l.id]
  }
}

/** A green artefact marker is discarded when its empire loses the area (08.020). */
function dropArtefactsOfLostAreas(ctx: Ctx): void {
  for (const [id, a] of Object.entries(ctx.g.areas)) {
    const c = controller(ctx, id)
    a.artefacts = a.artefacts.filter((mk) => {
      const keep = mk.empireId === c
      if (!keep && mk.id === 'greatCanal') {
        // The new owner may keep a canal (Great Canal): ownership passes.
        if (c && c !== 'kingdom') {
          mk.empireId = c
          return true
        }
      }
      if (!keep && mk.id === 'greatTemple' && c && c !== 'kingdom') {
        mk.empireId = c
        return true
      }
      if (!keep) say(ctx, `${ARTEFACT_BY_ID[mk.id]?.name ?? mk.id} is lost.`)
      return keep
    })
  }
}

/**
 * Discard an empire (09.002): its capital becomes a city; units, leaders and
 * non-city markers leave the map. With Neutral Kingdoms, units leaving land
 * areas are replaced by kingdom units of the same type (09.003).
 */
export function discardEmpire(ctx: Ctx, e: Empire, why: string): void {
  const m = ix(ctx)
  const areas = new Set<AreaId>()
  for (const u of unitsOf(ctx, e.id)) {
    areas.add(u.area)
    delete ctx.g.units[u.id]
    if (ctx.opts.neutralKingdoms && isLand(m, u.area) && UNIT_TYPE[u.type].cls !== 'aircraft' && UNIT_TYPE[u.type].cls !== 'ship') {
      const id = newId(ctx, 'k')
      ctx.g.units[id] = { id, empireId: 'kingdom', type: u.type, set: 'kingdom', area: u.area, mp: 0 }
    }
  }
  for (const l of Object.values(ctx.g.leaders)) if (l.empireId === e.id) delete ctx.g.leaders[l.id]
  for (const [id, a] of Object.entries(ctx.g.areas)) {
    if (a.capitalOf === e.id) a.capitalOf = null
    a.artefacts = a.artefacts.filter((mk) => mk.empireId !== e.id)
    if (a.temple?.empireId === e.id) a.temple = null
    if (a.heldBy === e.id) {
      const kingdom = unitsIn(ctx, id, 'kingdom').length > 0
      a.heldBy = kingdom ? 'kingdom' : null
      a.fort = kingdom ? a.fort : false
      a.disordered = false
    }
  }
  ctx.g.peaceTreaties = ctx.g.peaceTreaties.filter((t) => t.a !== e.id && t.b !== e.id)
  if (ctx.g.unitedNations === e.id) ctx.g.unitedNations = null
  delete ctx.g.empires[e.id]
  ctx.g.fallen.push({ ...e })
  chronicle(ctx, { kind: 'empireFalls', text: `The ${e.name} of ${playerName(ctx, e.owner)} pass from history (${why}).`, players: [e.owner], empires: [e.id], areas: [...areas] })
  clearVacantAreas(ctx)
}

export const KINGDOM_TYPES = UNIT_TYPES.filter((t) => !['elephant', 'nuke', 'starwars'].includes(t.cls))
