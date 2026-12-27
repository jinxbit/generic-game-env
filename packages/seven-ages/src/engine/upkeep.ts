// What happens at the end of every action (02.014-02.016) and "any time"
// (13.002-13.004): lost units at sea, lone leaders, vacant areas, empires
// wiped out, artefacts whose area changed hands. Plus discarding an empire
// (09.001-09.003), which a wiped-out empire shares.

import { ARTEFACT_BY_ID, RELIGION_ARTEFACT } from '../data/artefacts.ts'
import { KINGDOM_MIX } from '../data/units.ts'
import type { AreaId, Empire, EmpireId, Unit } from '../types.ts'
import { areaName, chronicle, list, newId, playerName, power, unitsLost, type Ctx } from './context.ts'
import { isLand, isWater } from './map.ts'
import { areaEntries, ageOfEmpire, areasOf, controller, elephantsLeave, hasLeaderIn, holds, immediateGlory, ix, kingdomPoolLeft, religionsOf, removeLoneLeaders, removeUnit, specialsOf, unitsIn, unitsOf, UNIT_TYPE } from './query.ts'
import { cardById } from '../data/cards/index.ts'

/** Run after every action and after every step that can move or remove units. */
export function endOfAction(ctx: Ctx): void {
  const m = ix(ctx)
  // Rules version 58: elephants and Nukes at sea are lost like other land units and aircraft, and Marines when their ship has left them.
  const printed = Boolean(ctx.g.printedMovement)
  // Losses at sea, gathered per empire, area and cause into one chronicle event each.
  const lost = new Map<string, { empireId: string; area: AreaId; why: string; types: string[] }>()
  const sank = new Set<string>()
  const lose = (u: Unit, why: string) => {
    const k = `${u.empireId}|${u.area}|${why}`
    const rec = lost.get(k) ?? { empireId: u.empireId, area: u.area, why, types: [] }
    rec.types.push(u.type)
    lost.set(k, rec)
    for (const x of Object.values(ctx.g.units)) if (x.aboard === u.id) sank.add(x.id)
    removeUnit(ctx, u.id)
  }
  // Again until nothing more is lost: a ship that goes down leaves what it carried at sea (02.016).
  for (let again = true; again; ) {
    again = false
    for (const u of Object.values(ctx.g.units)) {
      if (!ctx.g.units[u.id] || u.empireId === 'kingdom') continue
      const t = UNIT_TYPE[u.type]
      if (!isWater(m, u.area)) continue
      const friendlyCoast = (m.neighbours.get(u.area) ?? []).some((n) => isLand(m, n) && controller(ctx, n) === u.empireId)
      if (t.cls === 'infantry' || t.cls === 'missile' || t.cls === 'cavalry' || (printed && t.cls === 'elephant')) {
        // Marines (02.016): infantry/missiles may stay aboard next to a friendly coast; anything else at sea is lost.
        const marine = ctx.opts.marines && (t.cls === 'infantry' || t.cls === 'missile') && u.aboard && ctx.g.units[u.aboard] && (!printed || ctx.g.units[u.aboard].area === u.area) && friendlyCoast
        if (!marine) {
          lose(u, sank.has(u.id) ? 'gone down with the ship that carried them' : 'stranded at sea with no ship to carry them (02.016)')
          again = true
        }
      } else if (t.galley && !friendlyCoast && !hasLeaderIn(ctx, u.empireId, 'explorer', u.area)) {
        // Galleys away from a friendly coast are lost (06.014).
        lose(u, 'too far from a friendly coast for galleys (06.014)')
        again = true
      } else if (t.cls === 'aircraft' || (printed && t.cls === 'nuke')) {
        // Aircraft must be with or next to their empire's non-aircraft units (06.020).
        const near = [u.area, ...(m.neighbours.get(u.area) ?? [])].some((a) => unitsIn(ctx, a, u.empireId).some((x) => !['aircraft', 'starwars', ...(printed ? ['nuke'] : [])].includes(UNIT_TYPE[x.type].cls)))
        if (!near) {
          lose(u, 'no friendly units for aircraft to land with (06.020)')
          again = true
        }
      }
    }
  }
  // A lost unit's type is public once it is off the map only where the game shows types (context.ts, chronicle wording).
  for (const r of lost.values()) unitsLost(ctx, { empireId: r.empireId, area: r.area, types: r.types, why: r.why, verb: 'lose', kind: 'lostAtSea' })
  removeLoneLeaders(ctx)
  clearVacantAreas(ctx)
  // Elephants leave for good the moment any empire is in age 7, one that starts there too (rules version 60).
  if (ctx.g.printedProduction && !ctx.g.elephantsGone && Object.values(ctx.g.empires).some((e) => ageOfEmpire(e) >= 7)) elephantsLeave(ctx, 'an empire has reached age 7')
  dropArtefactsOfLostAreas(ctx)
  for (const e of Object.values(ctx.g.empires)) {
    if (unitsOf(ctx, e.id).length === 0) discardEmpire(ctx, e, 'wiped out')
  }
  ctx.g.peaceTreaties = ctx.g.peaceTreaties.filter((t) => controller(ctx, t.areaA) === t.a && controller(ctx, t.areaB) === t.b)
  // The Golden Age marker goes with its area: it doesn't come back if the area is retaken (c161; rules version 55, RULES.md AMBIG-80).
  if (ctx.g.printedEvents && ctx.g.goldenAge && controller(ctx, ctx.g.goldenAge.area) !== ctx.g.goldenAge.empireId) delete ctx.g.goldenAge
  discardSpentArtefacts(ctx)
}

/**
 * Markers whose artefact is over leave the map (rules version 36,
 * `GameData.spentArtefacts`, RULES.md AMBIG-45): a Peace treaty's when the
 * treaty has ended, a Great Temple's when fewer than two empires have its
 * religion. Run after every action as well as at the end of a marker's, since
 * a treaty ends with an empire's age and a religion can be given up in the
 * middle of one. From rules version 37 a treaty has a marker in each empire,
 * and lasts while both are on the map.
 */
export function discardSpentArtefacts(ctx: Ctx): void {
  const g = ctx.g
  // Saved +1 goes are lost with the Forum (rules version 46).
  if (g.printedArtefacts) for (const e of Object.values(g.empires)) if (e.plusGo > 0 && !holds(ctx, e.id, 'forum')) e.plusGo = 0
  if (!g.spentArtefacts || !ctx.opts.artefactEffects) return
  if (g.printedTreaty) {
    const signed = (area: AreaId, e: EmpireId) => g.areas[area].artefacts.some((mk) => mk.id === 'peaceTreaty' && mk.empireId === e)
    g.peaceTreaties = g.peaceTreaties.filter((t) => signed(t.areaA, t.a) && signed(t.areaB, t.b))
  }
  // Where the markers of the treaties in force are.
  const treaties = g.peaceTreaties.flatMap((t) => [{ area: t.areaA, e: t.a }, ...(g.printedTreaty ? [{ area: t.areaB, e: t.b }] : [])])
  for (const [id, a] of areaEntries(g)) {
    if (!a.artefacts.length) continue
    a.artefacts = a.artefacts.filter((mk) => {
      let why: string
      if (mk.id === 'peaceTreaty') {
        const i = treaties.findIndex((t) => t.area === id && t.e === mk.empireId)
        if (i >= 0) {
          treaties.splice(i, 1)
          return true
        }
        why = 'the treaty is over'
      } else if (mk.id === 'greatTemple' && a.greatTemple) {
        const faith = a.greatTemple
        if (Object.values(g.empires).filter((e) => religionsOf(e).includes(faith)).length >= 2) return true
        why = `fewer than two empires follow ${ARTEFACT_BY_ID[RELIGION_ARTEFACT[faith]].name}`
      } else return true
      const owner = g.empires[mk.empireId]
      chronicle(ctx, { kind: 'artefactLost', text: `${ARTEFACT_BY_ID[mk.id].name} in ${areaName(ctx, id)} is discarded: ${why}.`, empires: owner ? [owner.id] : undefined, areas: [id], data: { artefact: mk.id } })
      return false
    })
  }
}

/** Vacant areas lose leaders, artefacts, fort and disorder; a capital becomes a city (02.014). */
export function clearVacantAreas(ctx: Ctx): void {
  // One pass over the units, not one per area: nothing below adds or removes a unit.
  const occupied = new Set<AreaId>(Object.values(ctx.g.units).map((u) => u.area))
  for (const [id, a] of Object.entries(ctx.g.areas)) {
    if (occupied.has(id)) continue
    const was = { capital: a.capitalOf ? ctx.g.empires[a.capitalOf] : null, fort: a.fort, artefacts: a.artefacts.map((mk) => ARTEFACT_BY_ID[mk.id]?.name ?? mk.id), owner: a.heldBy }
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
    // Left empty: what the area loses is chronicled (a capital, a fort, artefacts).
    const losses = [...(was.capital ? [`no longer the capital of the ${was.capital.name}`] : []), ...(was.fort ? ['its fort is abandoned'] : []), ...(was.artefacts.length ? [`${list(was.artefacts)} ${was.artefacts.length === 1 ? 'is' : 'are'} lost`] : [])]
    if (losses.length) {
      const owner = was.owner && was.owner !== 'kingdom' ? ctx.g.empires[was.owner] : undefined
      chronicle(ctx, { kind: 'areaAbandoned', text: `${areaName(ctx, id)} is left empty: ${list(losses)}.`, empires: owner ? [owner.id] : undefined, areas: [id], data: { capital: !!was.capital, fort: was.fort, artefacts: was.artefacts } })
    }
  }
}

/** A green artefact marker is discarded when its empire loses the area (08.020). */
function dropArtefactsOfLostAreas(ctx: Ctx): void {
  for (const [id, a] of Object.entries(ctx.g.areas)) {
    if (!a.artefacts.length) continue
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
      if (!keep) {
        const owner = ctx.g.empires[mk.empireId]
        chronicle(ctx, { kind: 'artefactLost', text: `${ARTEFACT_BY_ID[mk.id]?.name ?? mk.id} in ${areaName(ctx, id)} is lost${owner ? ` to the ${owner.name}` : ''}: they no longer hold the area.`, empires: owner ? [owner.id] : undefined, areas: [id], data: { artefact: mk.id } })
      }
      return keep
    })
  }
}

/**
 * Discard an empire (09.002): its capital becomes a city; units, leaders and
 * non-city markers leave the map — but from rules version 17 its temples
 * stay (`GameData.templesStay`, RULES.md AMBIG-29). With Neutral Kingdoms, units leaving land
 * areas are replaced by kingdom units of the same type (09.003) — from rules
 * version 20 only while black kingdom counters of that line last
 * (`kingdomPoolLeft`, RULES.md AMBIG-32). Before rules version 21 an area
 * whose units became a kingdom's kept the empire's fort; from 21 the fort goes
 * too (`GameData.discardForts`, RULES.md AMBIG-33).
 */
export function discardEmpire(ctx: Ctx, e: Empire, why: string): void {
  const m = ix(ctx)
  const areas = new Set<AreaId>()
  for (const u of unitsOf(ctx, e.id)) {
    areas.add(u.area)
    delete ctx.g.units[u.id]
    if (ctx.opts.neutralKingdoms && isLand(m, u.area) && UNIT_TYPE[u.type].cls !== 'aircraft' && UNIT_TYPE[u.type].cls !== 'ship' && kingdomPoolLeft(ctx, UNIT_TYPE[u.type].line) > 0) {
      const id = newId(ctx, 'k')
      ctx.g.units[id] = { id, empireId: 'kingdom', type: u.type, set: 'kingdom', area: u.area, mp: 0 }
    }
  }
  for (const l of Object.values(ctx.g.leaders)) if (l.empireId === e.id) delete ctx.g.leaders[l.id]
  for (const [id, a] of Object.entries(ctx.g.areas)) {
    if (a.capitalOf === e.id) a.capitalOf = null
    a.artefacts = a.artefacts.filter((mk) => mk.empireId !== e.id)
    // Temples stay from rules version 17 (Lior: only an empire's action destroys one); they belong to whoever holds the area next.
    if (a.temple?.empireId === e.id) a.temple = ctx.g.templesStay ? { ...a.temple, empireId: a.heldBy && a.heldBy !== e.id && a.heldBy !== 'kingdom' ? a.heldBy : e.id } : null
    if (a.heldBy === e.id) {
      const kingdom = unitsIn(ctx, id, 'kingdom').length > 0
      a.heldBy = kingdom ? 'kingdom' : null
      a.fort = kingdom && !ctx.g.discardForts ? a.fort : false
      a.disordered = false
    }
  }
  ctx.g.peaceTreaties = ctx.g.peaceTreaties.filter((t) => t.a !== e.id && t.b !== e.id)
  if (ctx.g.unitedNations === e.id) ctx.g.unitedNations = null
  // Its holy war ends with the Defender (rules version 46).
  if (ctx.g.printedArtefacts && e.defenderOfFaith) ctx.g.holyWars = ctx.g.holyWars.filter((h) => h.religion !== e.defenderOfFaith)
  delete ctx.g.empires[e.id]
  ctx.g.fallen.push({ ...e })
  chronicle(ctx, { kind: 'empireFalls', text: `The ${e.name} of ${playerName(ctx, e.owner)} pass from history (${why}).`, players: [e.owner], empires: [e.id], areas: [...areas] })
  if (ctx.g.moreSpecials) successorsTakeOver(ctx, e)
  // Rules version 61: its card goes to the discard pile, unless a Successor State carries on under it.
  if (ctx.g.printedStarts && !Object.values(ctx.g.empires).some((x) => x.cardId === e.cardId) && !ctx.g.discard.includes(e.cardId)) ctx.g.discard.push(e.cardId)
  clearVacantAreas(ctx)
}

/**
 * Successor State (c162, rules version 8): when the empire it started from is
 * discarded, its card is discarded instead and the empire carries on as that
 * empire, under its card.
 */
function successorsTakeOver(ctx: Ctx, gone: Empire): void {
  for (const y of Object.values(ctx.g.empires)) {
    if (y.inherits !== gone.cardId || !specialsOf(ctx, y).inherit?.replaceOnDiscard) continue
    const was = y.name
    ctx.g.discard.push(y.cardId)
    y.cardId = gone.cardId
    y.name = cardById(gone.cardId).empire.name
    delete y.inherits
    power(ctx, 'successorTakesOver', { text: `With the ${gone.name} gone, the ${was} take up their name and card.`, empires: [y.id], data: { card: gone.cardId } })
  }
}

/**
 * Mongols (c41, rules version 8): +2 glory for each empire adjacent to theirs
 * that another player discards (a Discard action). Adjacent: one of its areas
 * is, or borders, one of the Mongols' (AMBIG-17). Call before the discard.
 */
export function adjacentDiscardGlory(ctx: Ctx, gone: Empire): void {
  if (!ctx.g.moreSpecials) return
  const m = ix(ctx)
  const theirs = areasOf(ctx, gone.id)
  for (const x of Object.values(ctx.g.empires)) {
    if (x.id === gone.id || x.owner === gone.owner) continue
    const mine = new Set(areasOf(ctx, x.id))
    if (theirs.some((a) => mine.has(a) || (m.neighbours.get(a) ?? []).some((b) => mine.has(b)))) immediateGlory(ctx, x, 'adjacentDiscard')
  }
}

/**
 * Remove kingdom units over their line's black counters (RULES.md AMBIG-32),
 * picked at random; an area left with none is no longer a kingdom's. For a
 * room that takes on the limit mid-game (`kingdomPoolFromTurn`, or newer
 * rules: engine/rulesUpdates.ts). Units in a battle under way stay.
 */
export function trimKingdoms(ctx: Ctx): void {
  const byLine = new Map<string, Unit[]>()
  const battle = ctx.g.step.kind === 'conflicts' ? ctx.g.step.conflict?.area : undefined
  for (const u of Object.values(ctx.g.units)) {
    if (u.empireId !== 'kingdom') continue
    const line = UNIT_TYPE[u.type].line
    byLine.set(line, [...(byLine.get(line) ?? []), u])
  }
  const areas = new Set<AreaId>()
  let removed = 0
  for (const [line, units] of [...byLine].sort(([a], [b]) => a.localeCompare(b))) {
    const over = units.length - (KINGDOM_MIX[line] ?? 0)
    if (over <= 0) continue
    for (const u of ctx.rng.shuffle(units.filter((x) => x.area !== battle).sort((a, b) => a.id.localeCompare(b.id))).slice(0, over)) {
      areas.add(u.area)
      removeUnit(ctx, u.id)
      removed += 1
    }
  }
  for (const a of areas) {
    const st = ctx.g.areas[a]
    if (st.heldBy === 'kingdom' && unitsIn(ctx, a, 'kingdom').length === 0) st.heldBy = null
  }
  if (removed) chronicle(ctx, { kind: 'kingdomsTrimmed', text: `The neutral kingdoms shrink to the counters in the box: ${removed} kingdom unit${removed === 1 ? '' : 's'} removed.`, areas: [...areas] })
}
