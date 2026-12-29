// 4. Manoeuvre — movement and disorder removal (06.001-06.031). Conflict
// resolution is ./conflict.ts.
//
// A MOVE moves one stack along a path of areas it enters in order. Units
// keep the movement points they've used this action, so a stack can drop
// units off (06.003) by moving again with fewer of them. Ships carry one
// land or aircraft unit each plus leaders (06.010); cargo that lands can't
// move again this action.

import { borderBetween, isLand, isOcean, isWater } from './map.ts'
import { previousCityValue } from '../data/progress.ts'
import { RIVER_DEFENCE, terrainRow } from '../data/terrain.ts'
import type { ActionMarker, AreaId, Crossing, Empire, EmpireId, LeaderId, PlayerId, Unit, UnitId } from '../types.ts'
import { areaName, chronicle, count, fail, list, power, typesPublic, unitWords, whose, type Ctx } from './context.ts'
import { askAboutTemples, buddhistsAnswer, censuredNow, censureMovement, othersArea, rememberDeparture } from './artefactChoices.ts'
import { CANAL_NAMES, canalOpen, canalOwned, coastOf, coastStep, payCanals, setCoast } from './coasts.ts'
import { checkLeaders, checkPassed, flies, ledBy, loadShips, passThrough, rememberMove, tooFar, unmoved } from './passage.ts'
import { canalBetween } from './rivers.ts'
import { guerillasStrike, startConflicts } from './conflict.ts'
import { afterStartConflicts } from './start.ts'
import { actionEffect, allied, blitzkrieg, ageOfEmpire, areasOf, arrived, cardOf, claimSpecialOnce, controller, empireGlory, fortifiedFor, hasEffect, hasLeaderIn, ix, presentIn, removeUnit, religionsOf, specialsOf, statsOf, unitMatches, unitsIn, UNIT_TYPE } from './query.ts'
import { finishMarker } from './turn.ts'
import { marriageMove } from './marriage.ts'

export function beginManoeuvre(ctx: Ctx, marker: ActionMarker, e: Empire): void {
  for (const u of Object.values(ctx.g.units)) if (u.empireId === e.id) {
    u.mp = 0
    delete u.landed
  }
  ctx.g.step = { kind: 'move', marker: marker.id, player: marker.owner, empireId: e.id, pass: 1, strategistOnly: false, specialLeft: 0, startControl: areasOf(ctx, e.id), invaded: [], crossed: [], censured: false }
  ctx.g.disorderRemovedThisPass = false
  ctx.g.manoeuvred = { ...(ctx.g.manoeuvred ?? {}), [e.id]: true }
}

/** Free Manoeuvres right after set-up (03.021). */
export function startSpecialManoeuvre(ctx: Ctx, markerId: string, player: PlayerId, e: Empire, count: number): void {
  for (const u of Object.values(ctx.g.units)) if (u.empireId === e.id) u.mp = 0
  ctx.g.step = { kind: 'move', marker: markerId, player, empireId: e.id, pass: 1, strategistOnly: false, specialLeft: count, startControl: areasOf(ctx, e.id), invaded: [], crossed: [], censured: false }
  ctx.g.disorderRemovedThisPass = false
}

/** Breakthrough (c40, rules version 12): the area is held by the other empire the card named. */
function breakthroughOn(ctx: Ctx, e: Empire, area: AreaId): boolean {
  const c = controller(ctx, area)
  return Boolean(c && c !== 'kingdom' && c !== e.id && actionEffect(ctx, e, `breakthrough:${c}`))
}

function isCargo(u: Unit): boolean {
  const cls = UNIT_TYPE[u.type].cls
  return cls === 'infantry' || cls === 'cavalry' || cls === 'missile' || cls === 'elephant'
}

/** Movement cost of entering `to` for a non-ship, non-aircraft unit (06.002, 06.023-06.024, Explorer 06.007). */
export function landCost(ctx: Ctx, e: Empire, to: AreaId, withExplorer: boolean): number {
  const m = ix(ctx)
  const def = m.area.get(to)!
  if (!isLand(m, to)) return 1
  const st = ctx.g.areas[to]
  const c = controller(ctx, to)
  if (st.city > 0 && c === e.id && hasEffect(ctx, e.id, 'railways')) return 0
  const sp = specialsOf(ctx, e)
  const row = terrainRow(def.terrain!, ageOfEmpire(e), ctx.g.climateCollapsed)
  // Specials: some terrain moves as fertile (Inuits, Early Finns: c88, c94); own mountains cost at most 1 (Han, c101).
  let cost = sp.moveFertile?.includes(def.terrain!) ? terrainRow('fertile', ageOfEmpire(e)).move : row.move
  if (sp.ownMountainsCostOne && c === e.id && def.terrain === 'mountain') cost = Math.min(cost, 1)
  if (st.city > 0 && c && c !== 'kingdom' && hasEffect(ctx, c, 'pavedRoads')) cost = 1
  if (withExplorer && (c === null || c === 'kingdom')) cost = 1
  return cost
}

/** Whether the empire may leave its land areas empty (06.021): a special in some ages, or while it doesn't hold its homeland. */
export function mayVacate(ctx: Ctx, e: Empire): boolean {
  // Mass Migration (c109, rules version 12): any and all areas this action.
  if (actionEffect(ctx, e, 'massMigration')) return true
  if (!ctx.g.specials) return Boolean(cardOf(e).empire.specialText?.includes('may vacate'))
  const v = specialsOf(ctx, e).vacate
  if (!v) return false
  if (v.ages?.includes(ageOfEmpire(e))) return true
  return Boolean(v.withoutHomeland && (!e.homeland || controller(ctx, e.homeland) !== e.id))
}

/** Single-step legality for one unit (used by Christianity's convert, 02.005). */
export function mayEnter(ctx: Ctx, e: Empire, u: Unit, from: AreaId, to: AreaId): string | null {
  const m = ix(ctx)
  if (!(m.neighbours.get(from) ?? []).includes(to)) return 'Not adjacent.'
  const t = UNIT_TYPE[u.type]
  if (isCargo(u) && !isLand(m, to)) return 'Land units enter only land areas.'
  if (t.cls === 'ship' && isLand(m, to) && !m.coastal.has(to)) return 'Ships enter only coastal land areas.'
  const cost = t.cls === 'ship' || t.cls === 'aircraft' ? 1 : landCost(ctx, e, to, false)
  if (u.mp + cost > statsOf(u).move) return 'Not enough movement points.'
  return null
}

/** Land units one ship of the empire carries: one (06.010), or the Saxons' two in age 2 (c23, rules version 10). */
export function shipCapacity(ctx: Ctx, e: Empire): number {
  const c = specialsOf(ctx, e).shipCapacity
  return c && (!c.ages || c.ages.includes(ageOfEmpire(e))) ? c.units : 1
}

/**
 * Celts (c14, rules version 8): once per Manoeuvre, one spear or archer may
 * ride with a chariot it starts the action with (neither has moved yet), for
 * its whole land move; this ends both their moves. Used only when the stack's
 * move needs it — when exactly one such unit couldn't make the move on its
 * own and a chariot in the stack could. Returns that rider and its chariot.
 */
function chariotRider(ctx: Ctx, e: Empire, units: Unit[], path: AreaId[], explorer: boolean, marker: string): { rider: Unit; mount: Unit } | null {
  const sp = specialsOf(ctx, e).chariotRiders
  if (!sp || (e.specialsUsed ?? []).includes(`riders:${marker}`)) return null
  const t = (u: Unit) => UNIT_TYPE[u.type]
  const cost = path.reduce((n, a) => n + landCost(ctx, e, a, explorer), 0)
  const bonus = explorer ? 1 : 0
  const short = units.filter((u) => isCargo(u) && u.mp + cost > statsOf(u).move + bonus)
  if (short.length !== 1 || short[0].mp > 0 || !unitMatches(sp.riders, t(short[0]))) return null
  const mount = units.find((u) => u.mp === 0 && unitMatches(sp.mounts, t(u)) && cost <= statsOf(u).move + bonus)
  return mount ? { rider: short[0], mount } : null
}

/**
 * What one MOVE did, for the movement's chronicle event (chronicleMoves):
 * the rules never read it. Unit types are as they moved; the chronicle
 * decides whether it may name them (context.ts, chronicle wording).
 */
export interface MoveRecord {
  empireId: EmpireId
  from: AreaId
  to: AreaId
  /** Every unit that moved, by type. */
  types: string[]
  /** The same units by id (a unit keeps its id from its building to its end: unit histories). */
  unitIds?: string[]
  /** How: over land, by sea (ships, and what they carry), by air, or Star Wars. */
  by: 'land' | 'sea' | 'air' | 'space'
  /** Ships that carried land units across water, and those land units (empty when nothing was carried). */
  ships: string[]
  cargo: string[]
  /** Land units carried that stay aboard at sea (Marines) rather than land. */
  aboard: boolean
  leaders: string[]
  /** Areas passed through where another empire's units stood (06.017-06.019). */
  through: AreaId[]
  /** Other empires (or a kingdom) with units at the destination: a conflict to come. */
  meets: (EmpireId | 'kingdom')[]
  /** Vacant areas entered without a Builder, whose city was reduced (06.009). */
  reduced: AreaId[]
}

/** What `move` needs to carry out a move the rules allow (checkMove). */
interface CheckedMove {
  /** Movement points each unit will have used after it. */
  used: Map<UnitId, number>
  /** Celts (c14): the unit riding with a chariot, and that chariot. */
  /** The sea whose coast each ship ends on, where that is known (./coasts.ts). */
  coasts: Map<UnitId, AreaId | undefined>
  /** The canals its ships pass, whose tolls it pays (rules version 46). */
  canals: string[]
  riding: { rider: Unit; mount: Unit } | null
  through: AreaId[]
  builder: boolean
  touchesWater: boolean
  perShip: number
  /** From rules version 58: the ship each carried unit is on, and the empires whose fleets were sailed past (./passage.ts). */
  carried?: Map<UnitId, UnitId>
  slipped?: (EmpireId | 'kingdom')[]
}

/**
 * Whether the rules allow a move: throws their reason if not. It only reads
 * the game and never changes it, so the planner (view/movePlanner.ts) can try
 * thousands of moves on the same game without copying it for each; `move`
 * carries it out. `onward` asks instead whether the stack may be in the last
 * area on its way further, leaving out what only forbids ending there.
 */
export function checkMove(ctx: Ctx, player: PlayerId, unitIds: UnitId[], leaderIds: LeaderId[], path: AreaId[], onward = false): CheckedMove {
  const g = ctx.g
  const step = g.step
  if (step.kind !== 'move' || step.player !== player) fail('You are not manoeuvring.')
  if (g.disorderRemovedThisPass) fail('Movement is over once you start removing disorder.')
  const e = g.empires[step.empireId]
  const m = ix(ctx)
  if (!unitIds.length) fail('Move at least one unit.')
  if (!path.length) fail('Give the areas the stack enters, in order.')
  const units = unitIds.map((id) => g.units[id])
  if (units.some((u) => !u || u.empireId !== e.id)) fail('Move only this empire’s units.')
  if (new Set(unitIds).size !== unitIds.length) fail('A unit is listed twice.')
  const from = units[0].area
  if (units.some((u) => u.area !== from)) fail('A stack must start in one area.')
  if (actionEffect(ctx, e, `stolenMarch:${from}`)) fail('Stolen March: the units here must stop moving this Manoeuvre.')
  if (units.some((u) => u.landed)) fail('Units that landed from ships can’t move again this action (06.010).')
  // Rules version 4: a stack that moved into another empire's units this pass stays to fight; it moves on only as it could have passed through (06.017).
  if (!g.printedMovement && g.stopAtConflict && isLand(m, from) && units.some((u) => u.mp > 0)) {
    const theirs = otherUnits(ctx, from, e.id)
    // Breakthrough (c40, rules version 12): it moves on if it leaves a unit behind.
    const breakthrough = breakthroughOn(ctx, e, from) && unitsIn(ctx, from, e.id).some((u) => !unitIds.includes(u.id))
    if (theirs > 0 && !breakthrough && unitsIn(ctx, from, e.id).length < 2 * theirs) fail(`These units moved into ${m.area.get(from)!.name}, where another empire stands: they stay to fight (they could go on only with twice as many units there, 06.017).`)
  }
  const leaders = leaderIds.map((id) => g.leaders[id])
  if (leaders.some((l) => !l || l.empireId !== e.id || l.area !== from)) fail('Leaders move only with units from their own area (06.008).')
  const explorer = leaders.some((l) => l.types.includes('explorer'))
  const builder = leaders.some((l) => l.types.includes('builder'))
  const cls = (u: Unit) => UNIT_TYPE[u.type].cls
  if (leaders.length && units.every((u) => cls(u) === 'starwars' || cls(u) === 'nuke')) fail('Leaders can’t accompany Star Wars or Nukes (06.008).')
  if (g.printedMovement) checkLeaders(ctx, step, leaders, units)
  else if (step.strategistOnly && !leaders.some((l) => l.types.includes('strategist') || blitzkrieg(ctx, e.id))) fail('Only units stacked with a Strategist may move again (06.074).')
  // Nukes are aircraft (the cost chart; rules version 58).
  const byAir = (u: Unit) => cls(u) === 'aircraft' || cls(u) === 'starwars' || Boolean(g.printedMovement && cls(u) === 'nuke')
  const starwars = units.filter((u) => cls(u) === 'starwars')
  if (starwars.length && starwars.length !== units.length) fail('Star Wars units move on their own.')
  const ships = units.filter((u) => cls(u) === 'ship')
  const cargo = units.filter((u) => isCargo(u))
  for (const a of path) if (!m.area.has(a)) fail(`Unknown area ${a}.`)
  // Ships hugging the coast (Lior 2026-12-15, RULES.md AMBIG-27): a step straight from one coastal land area to a neighbouring one
  // that faces the same sea — one the ships could enter — crosses no land mass (Greece to Epirus, both on the Central Mediterranean).
  const shipsHere = units.filter((u) => cls(u) === 'ship')
  const galleys = shipsHere.some((u) => UNIT_TYPE[u.type].galley) && !specialsOf(ctx, e).galleysInOcean
  const coastHop = (a: AreaId, b: AreaId) =>
    shipsHere.length > 0 && isLand(m, a) && isLand(m, b) && m.coastal.has(a) && m.coastal.has(b) && (m.neighbours.get(a) ?? []).some((w) => isWater(m, w) && !(galleys && isOcean(m, w)) && (m.neighbours.get(b) ?? []).includes(w))
  // A hop is a move of its own (one step): it never passes through a land area (06.012).
  const hop = path.length === 1 && coastHop(from, path[0])
  // The land units with them walk across the land border: no transport is needed, so none is used (Lior 2026-12-16).
  // Units that stopped at sea land from their ship like any other (rules version 58).
  const touchesWater = path.some((a) => isWater(m, a)) || Boolean(g.printedMovement && isWater(m, from))

  const used = new Map<UnitId, number>(units.map((u) => [u.id, u.mp]))
  // Peace treaty (06.027).
  const treaties = ctx.opts.artefactEffects ? g.peaceTreaties.filter((t) => t.a === e.id || t.b === e.id).map((t) => (t.a === e.id ? t.b : t.a)) : []
  /** Areas closed to the empire whatever moves there: a co-religionist's, a treaty partner's, an ally's to stop in, others' after a censure. */
  const closed = (to: AreaId, last: boolean) => {
    const c = controller(ctx, to)
    // God will protect (c113, rules version 12): no entering a co-religionist's areas this Manoeuvre.
    if (c && c !== 'kingdom' && c !== e.id && actionEffect(ctx, e, 'godWillProtect') && religionsOf(g.empires[c]).some((r) => religionsOf(e).includes(r))) fail(`God will protect: the ${g.empires[c].name} share your religion, so their areas are closed to you this Manoeuvre.`)
    if (c && c !== 'kingdom' && treaties.includes(c)) fail('A peace treaty forbids entering that empire’s areas (06.027).')
    // La Belle Alliance (c77, rules version 13): through an ally's areas, but not stopping in them.
    if (last && ((c && c !== 'kingdom' && allied(ctx, e.id, c)) || presentIn(ctx, to).some((x) => allied(ctx, e.id, x)))) fail(`La Belle Alliance: you may pass through your ally’s areas but not stop in ${m.area.get(to)!.name}.`)
  }
  /** The United Nations' censure, accepted in this action: no more units may end in another empire's area. */
  const censure = (to: AreaId) => {
    if (censuredNow(ctx, player, step.marker) && othersArea(ctx, e, to)) fail('You accepted the United Nations’ censure: no more of your units may end in another empire’s area this action.')
  }
  // Star Wars: unlimited movement, anywhere (06.005), but not where a treaty, an alliance or a censure keeps every unit out (rules version 58).
  if (starwars.length && g.printedMovement) {
    closed(path[path.length - 1], true)
    censure(path[path.length - 1])
  }
  if (starwars.length) return { used, coasts: new Map(), canals: [], riding: null, through: [], builder, touchesWater, perShip: 1 }
  const perShip = shipCapacity(ctx, e)
  // Lost! (c120): +1 to enter each area. Forced March (c76): +2 movement for cavalry, ships and aircraft, +1 for the rest.
  const forcedMarch = (u: Unit) => (actionEffect(ctx, e, 'forcedMarch') ? (['cavalry', 'ship', 'aircraft'].includes(cls(u)) ? 2 : 1) : 0)
  // An Explorer helps the units it is with for their whole move (rules version 58), before every unit of a move it is on.
  const explorers = leaders.filter((l) => l.types.includes('explorer'))
  // Version 56 asked the same of units that had moved, by a mark on the unit.
  const led = (u: Unit) => (g.printedMovement ? ledBy(step, u, explorers, units) : explorer && !(g.printedSpecials && u.mp > 0 && u.unled === `${step.marker}:${step.pass}`))
  const further = (u: Unit) => (led(u) ? 1 : 0) + forcedMarch(u)
  if (g.printedMovement && touchesWater && cargo.length && !ships.length) fail('Land units need ships to cross the sea (06.015).')
  const carried = g.printedMovement && touchesWater ? loadShips(step, ships, cargo, tooFar(units, path.length * (actionEffect(ctx, e, 'lost') ? 2 : 1), further), perShip) : undefined
  if (touchesWater && cargo.length > ships.length * perShip) fail(perShip > 1 ? `Each ship carries ${perShip} land units (special).` : 'Each ship carries one land unit (06.010).')
  if (!touchesWater && ships.length && path.some((a) => isLand(m, a) && !m.coastal.has(a))) fail('Ships can’t move over land (06.012).')

  const riding = touchesWater ? null : chariotRider(ctx, e, units, path, explorer, step.marker)
  let prev = from
  // The coast each ship lies on, as it goes (rules version 41, ./coasts.ts).
  const coasts = new Map<UnitId, AreaId | undefined>(ships.map((u) => [u.id, coastOf(u, from)]))
  const through: AreaId[] = []
  const canals: string[] = []
  const slipped: { area: AreaId; empire: EmpireId | 'kingdom' }[] = []
  // Rules version 58: units that moved in and now move on pass through, on land and at sea.
  const passing = (a: AreaId) => {
    for (const empire of passThrough(ctx, e, a, units, { stopped: a === from, breakthrough: breakthroughOn(ctx, e, a), inTheNight: actionEffect(ctx, e, 'shipsInTheNight') })) slipped.push({ area: a, empire })
  }
  if (g.printedMovement && units.some((u) => !unmoved(step, u))) passing(from)
  for (let i = 0; i < path.length; i++) {
    const to = path[i]
    const last = !onward && i === path.length - 1
    const border = borderBetween(m, prev, to)
    const water = isWater(m, to)
    if (!border) {
      fail(`${m.area.get(prev)!.name} and ${m.area.get(to)!.name} are not adjacent.`)
    }
    if (border.canal && !border.strait && ships.length) {
      if (!canalOpen(ctx, e, border.canal, true)) fail(`The ${CANAL_NAMES[border.canal] ?? border.canal} canal is closed to ${e.name}${canalAsks(ctx, border.canal)}.`)
      canals.push(border.canal)
    }
    if (ships.length && isLand(m, prev) && isLand(m, to) && !hop) fail('Ships can’t move from land area to land area unless both face the same sea (06.012, AMBIG-27).')
    if (ships.length && isLand(m, to) && !m.coastal.has(to)) fail('Ships enter only coastal land areas.')
    if (isLand(m, prev) && i > 0 && ships.length && !last) fail('Ships can’t pass through a land area (06.012).')
    for (const u of ships) {
      const step = coastStep(ctx, e, prev, to, coasts.get(u.id), galleys, true)
      if ('closed' in step) fail(step.closed === null ? `Ships can’t cross ${m.area.get(prev)!.name} from sea to sea (06.012).` : `Ships can’t cross ${m.area.get(prev)!.name} from sea to sea: the ${CANAL_NAMES[step.closed] ?? step.closed} canal ${step.beside ? 'is closed to' : 'doesn’t run there for'} ${e.name}${step.beside ? canalAsks(ctx, step.closed) : ''}.`)
      coasts.set(u.id, step.sea)
      if (step.canal) canals.push(step.canal)
    }
    if (water && cargo.length && !ships.length) fail('Land units need ships to cross the sea (06.015).')
    if (isOcean(m, to)) {
      // Galleys whose special lets them into oceans need no Rutters, nor does what they carry (rulebook: "option 16: other ships require Rutters"; rules version 56).
      const ownWay = g.printedSpecials && Boolean(specialsOf(ctx, e).galleysInOcean) && ships.length > 0 && ships.every((u) => UNIT_TYPE[u.type].galley)
      if (ctx.opts.artefactEffects && !ownWay && !hasEffect(ctx, e.id, 'rutters') && units.some((u) => !byAir(u))) fail('Only an empire with Rutters may move into ocean areas (06.025).')
      if (ships.some((u) => UNIT_TYPE[u.type].galley) && !specialsOf(ctx, e).galleysInOcean) fail('Galleys can’t enter ocean areas (06.014).')
    }
    closed(to, last)
    // Crossing arrows (06.022).
    if (border.arrow && units.some((u) => !byAir(u))) {
      if (arrowBlocked(ctx, e.id, border.arrow.seas)) fail('Another empire’s ships block that crossing arrow (06.022).')
    }
    // Passing through other empires' units (06.017-06.019).
    if (!last) {
      const theirs = otherUnits(ctx, to, e.id)
      if (theirs > 0) {
        through.push(to)
        if (g.printedMovement) passing(to)
        else if (isLand(m, to)) {
          // Breakthrough (c40, rules version 12): through the chosen empire's areas where a unit of its own was left behind.
          const breakthrough = breakthroughOn(ctx, e, to) && unitsIn(ctx, to, e.id).length > 0
          if (!breakthrough && unitsIn(ctx, to, e.id).length < 2 * theirs) fail(`You need twice as many units already in ${m.area.get(to)!.name} to move through it (06.017).`)
        } else if (!(actionEffect(ctx, e, 'shipsInTheNight') && units.every((u) => cls(u) === 'ship' || isCargo(u))) && shipsAndAir(ctx, to, e.id) < 2 * otherShipsAndAir(ctx, to, e.id)) {
          const endsInTheirArea = controller(ctx, path[path.length - 1])
          const blockers = presentIn(ctx, to).filter((x) => x !== e.id)
          if (blockers.includes(endsInTheirArea as string)) fail(`Another empire’s fleet blocks ${m.area.get(to)!.name} (06.018).`)
        }
      }
    }
    // Movement points.
    for (const u of units) {
      const k = cls(u)
      const transported = (isCargo(u) && touchesWater) || Boolean(carried?.has(u.id))
      // Shortcut (c75): every area costs 1; Lost! (c120): +1 to enter each area (rules version 12).
      const base = carried?.has(u.id) ? 0 : k === 'ship' || k === 'aircraft' || k === 'nuke' ? 1 : transported ? 0 : actionEffect(ctx, e, 'shortcut') ? 1 : landCost(ctx, e, to, explorer)
      const c2 = base + (actionEffect(ctx, e, 'lost') && !transported ? 1 : 0)
      const allowance = statsOf(riding?.rider === u ? riding.mount : u).move + further(u)
      const total = (used.get(u.id) ?? 0) + c2
      if (total > allowance) fail(`${UNIT_TYPE[u.type].name} hasn't the movement points to enter ${m.area.get(to)!.name}.`)
      used.set(u.id, total)
    }
    if (units.some((u) => cls(u) === 'nuke') && unitsIn(ctx, to).some((u) => u.empireId !== e.id && cls(u) === 'starwars')) fail('Nukes may never enter an area with another empire’s Star Wars (06.016).')
    prev = to
  }
  if (g.printedMovement) checkPassed(ctx, e, step, slipped, onward ? null : prev)
  // Leave at least one non-aircraft unit in each land area you control (06.021), unless an Explorer leads and this isn't where it started.
  // Aircraft may vacate any area (rules version 58): when they are all there is, they may all go.
  if (isLand(m, from) && controller(ctx, from) === e.id && !(g.printedMovement && units.every(byAir))) {
    const staying = unitsIn(ctx, from, e.id).filter((u) => !unitIds.includes(u.id) && !byAir(u))
    if (staying.length === 0 && !mayVacate(ctx, e)) fail(`Leave at least one unit in ${m.area.get(from)!.name} (06.021).`)
  }
  // Rules version 6: the same holds for every land area the stack passes through — it would control it, so it
  // must keep a unit there (06.021) — unless an Explorer moves with it (06.007) or the card lets it vacate.
  if (g.leaveBehind && !explorer && units.some((u) => !byAir(u)) && !mayVacate(ctx, e)) {
    for (const a of path.slice(0, -1)) {
      if (!isLand(m, a)) continue
      const keeps = unitsIn(ctx, a).some((u) => !unitIds.includes(u.id) && !(u.empireId === e.id && (g.printedMovement ? flies(u) : cls(u) === 'aircraft')))
      if (!keeps) fail(`Moving through ${m.area.get(a)!.name} would leave it empty (06.021): move there first and leave a unit, then go on with the rest.`)
    }
  }
  // Celts (c14): the rider and its chariot end their move.
  if (riding) for (const u of [riding.rider, riding.mount]) used.set(u.id, Math.max(used.get(u.id) ?? 0, statsOf(u).move + (explorer ? 1 : 0)))
  if (!onward) censure(prev)
  return { used, coasts, canals, riding, through, builder, touchesWater, perShip, ...(carried ? { carried } : {}), slipped: slipped.map((s) => s.empire) }
}

/** Whether other empires' ships hold the sea (or both seas) of a crossing arrow against this empire (06.022). */
export function arrowBlocked(ctx: Ctx, empireId: EmpireId, seas: AreaId[]): boolean {
  // Rules version 58: each other empire by itself; an arrow over a lake crosses no sea, so nobody blocks it.
  if (ctx.g.printedMovement) {
    const held = (s: AreaId) => presentIn(ctx, s).some((x) => x !== empireId && !allied(ctx, empireId, x) && fleetOf(ctx, s, empireId) < 2 * fleetOf(ctx, s, x))
    return seas.length > 0 && seas.every(held)
  }
  const contested = seas.map((s) => otherUnits(ctx, s, empireId) > 0 && shipsAndAir(ctx, s, empireId) < 2 * otherShipsAndAir(ctx, s, empireId))
  return seas.length === 1 ? contested[0] : contested.every(Boolean)
}

/** The defence units give away by what they crossed into an area: 1, or 2 when some came over a river and some over a crossing arrow (the Terrain Effects Chart's note 6; rules version 54). */
export function crossingDefence(area: AreaId, moved: { crossed: AreaId[]; crossedBy?: Record<AreaId, Crossing[]> }): number {
  return moved.crossed.includes(area) ? RIVER_DEFENCE * Math.max(1, moved.crossedBy?.[area]?.length ?? 0) : 0
}

/** What a canal asks, for a refusal's words. */
function canalAsks(ctx: Ctx, canal: string): string {
  const price = ctx.g.printedArtefacts ? canalOwned(ctx, canal)?.price : null
  return price ? ` (it asks ${price} money)` : ''
}

export function move(ctx: Ctx, player: PlayerId, unitIds: UnitId[], leaderIds: LeaderId[], path: AreaId[]): MoveRecord {
  const { used, coasts, canals, riding, through, builder, touchesWater, perShip, carried: aboard, slipped } = checkMove(ctx, player, unitIds, leaderIds, path)
  const g = ctx.g
  const step = g.step
  if (step.kind !== 'move') fail('You are not manoeuvring.')
  const e = g.empires[step.empireId]
  const m = ix(ctx)
  const units = unitIds.map((id) => g.units[id])
  const leaders = leaderIds.map((id) => g.leaders[id])
  if (g.printedMovement) rememberMove(step, units, leaders, slipped ?? [])
  const from = units[0].area
  const cls = (u: Unit) => UNIT_TYPE[u.type].cls
  if (units.some((u) => cls(u) === 'starwars')) {
    // Star Wars go anywhere (06.005).
    const to = path[path.length - 1]
    rememberDeparture(ctx, e, unitIds, [from, to], () => false)
    // From rules version 58 Star Wars reduce an empty area's city like any unit without a Builder (06.009).
    const emptied = g.printedMovement && enterVacant(ctx, to, actionEffect(ctx, e, 'veniVidiVici'))
    for (const u of units) u.area = to
    finishMove(ctx, e, from, to, units, leaders.map((l) => l.id))
    return { empireId: e.id, from, to, types: units.map((u) => u.type), unitIds: units.map((u) => u.id), by: 'space', ships: [], cargo: [], aboard: false, leaders: [], through: [], meets: presentIn(ctx, to).filter((x) => x !== e.id), reduced: emptied ? [to] : [] }
  }
  payCanals(ctx, e, canals, step.marker)
  const ships = units.filter((u) => cls(u) === 'ship')
  const cargo = units.filter((u) => isCargo(u))
  rememberDeparture(ctx, e, [...unitIds, ...leaderIds], [from, ...path], (id) => Boolean(g.units[id] && isCargo(g.units[id]) && !g.units[id].aboard))
  // Who held each area entered, before this move changes it (the Hapsburg marriage, c46).
  const heldBefore = path.map((a) => controller(ctx, a))
  const reduced: AreaId[] = []
  for (const area of path) if (enterVacant(ctx, area, builder || actionEffect(ctx, e, 'veniVidiVici'))) reduced.push(area)
  const to = path[path.length - 1]
  for (const u of units) {
    u.mp = used.get(u.id) ?? u.mp
    u.area = to
    if (g.printedSpecials && !leaders.some((l) => l.types.includes('explorer'))) u.unled = `${step.marker}:${step.pass}`
    setCoast(ctx, u, coasts.get(u.id))
  }
  if (riding) {
    claimSpecialOnce(e, `riders:${step.marker}`)
    power(ctx, 'chariotRiders', { text: `A ${UNIT_TYPE[riding.rider.type].name} rides with the ${e.name}' ${UNIT_TYPE[riding.mount.type].name} to ${m.area.get(to)!.name}.`, empires: [e.id], areas: [from, to] })
  }
  // Transported units: carried, landed, or (Marines) aboard at sea.
  if (touchesWater) {
    const carriers = ships.flatMap((s) => Array.from({ length: perShip }, () => s))
    for (const u of cargo) {
      const ship = aboard ? aboard.get(u.id) : carriers.shift()?.id
      if (isWater(m, to)) u.aboard = ship
      else {
        delete u.aboard
        u.landed = true
      }
    }
    // An aircraft that needed its ship to get there has moved with it for this action.
    for (const u of units) if (cls(u) === 'aircraft' && aboard?.has(u.id)) u.landed = true
  }
  // Invading (13.010) and crossing rivers/arrows (06.030, 06.038).
  const lastFrom = path.length > 1 ? path[path.length - 2] : from
  // Any unit entering from the sea invades, not only land units off their ships (rules version 54).
  if (isLand(m, to) && isWater(m, lastFrom) && (cargo.length || g.printedCombat)) step.invaded = [...new Set([...step.invaded, to])]
  const lastBorder = borderBetween(m, lastFrom, to)
  if (lastBorder && (lastBorder.river || lastBorder.arrow || ((g.printedArtefacts || g.printedCombat) && canalBetween(ctx, lastFrom, to))) && isLand(m, to)) {
    step.crossed = [...new Set([...step.crossed, to])]
    if (g.printedCombat) {
      const by: Crossing[] = [...(step.crossedBy?.[to] ?? []), ...(lastBorder.arrow ? ['arrow' as const] : []), ...(lastBorder.river || canalBetween(ctx, lastFrom, to) ? ['river' as const] : [])]
      step.crossedBy = { ...step.crossedBy, [to]: [...new Set(by)] }
    }
  }
  finishMove(ctx, e, from, to, units, leaderIds)
  // Hapsburgs (c46): a married empire moving into their lands loses glory.
  if (g.lateSpecials) marriageMove(ctx, e, step.marker, path, heldBefore)
  const carried = touchesWater && cargo.length > 0
  const by = units.every((u) => cls(u) === 'aircraft' || cls(u) === 'nuke') ? 'air' : touchesWater ? 'sea' : 'land'
  return {
    empireId: e.id,
    from,
    to,
    types: units.map((u) => u.type),
    unitIds: units.map((u) => u.id),
    by,
    ships: carried ? ships.map((u) => u.type) : [],
    cargo: carried ? cargo.map((u) => u.type) : [],
    aboard: carried && isWater(m, to),
    leaders: leaders.map((l) => l.name),
    through,
    meets: presentIn(ctx, to).filter((x) => x !== e.id),
    reduced,
  }
}

/**
 * One chronicle event for a submitted movement (a MOVE or a MOVES): which
 * stacks went where, grouped by destination, and how — marching, sailing,
 * flying, and every land unit carried by ship named as such ("ship 2 Spears
 * from Syria to Cyprus, carried by a Galley"). It says where they meet
 * another empire, which occupied areas they passed through and which cities
 * they reduced. Unit types only where the game shows them to all (context.ts, chronicle wording).
 * Called by rules.ts, never by move() itself: the planner runs move() on a
 * scratch copy and must leave the chronicle alone.
 */
export function chronicleMoves(ctx: Ctx, records: MoveRecord[]): void {
  if (!records.length) return
  const g = ctx.g
  const e = g.empires[records[0].empireId]
  if (!e) return
  const name = (a: AreaId) => areaName(ctx, a)
  const notes = (rs: MoveRecord[]): string => {
    const through = [...new Set(rs.flatMap((r) => r.through))]
    const meets = [...new Set(rs.flatMap((r) => r.meets))]
    const leaders = [...new Set(rs.flatMap((r) => r.leaders))]
    const out: string[] = []
    if (leaders.length) out.push(`led by ${list(leaders)}`)
    if (through.length) out.push(`passing through ${list(through.map(name))}`)
    if (meets.length) out.push(`to face ${list(meets.map((x) => whose(ctx, x)))}`)
    return out.length ? `, ${out.join(', ')}` : ''
  }
  const clauses: string[] = []
  // Land units carried by ship: each named, with its ships, start and landing.
  for (const r of records.filter((x) => x.cargo.length)) {
    const ships = typesPublic(ctx) ? unitWords(ctx, r.ships) : count(r.ships.length, 'ship')
    clauses.push(`ship ${unitWords(ctx, r.cargo)} from ${name(r.from)} to ${name(r.to)}, carried by ${ships}${r.aboard ? ' (staying aboard at sea)' : ''}${notes([r])}`)
  }
  // Everything else, grouped by destination and how it went there.
  const groups = new Map<string, MoveRecord[]>()
  for (const r of records.filter((x) => !x.cargo.length)) {
    const k = `${r.by}|${r.to}`
    groups.set(k, [...(groups.get(k) ?? []), r])
  }
  // Destinations reached the same way from the same places are one clause: "march from Mesopotamia into Assyria and Alamut" (Lior, 11 Dec 2026), not the start named twice.
  const clauseOf = new Map<string, { verb: string; tos: string[] }>()
  for (const rs of groups.values()) {
    const { by, to } = rs[0]
    const froms = list([...new Set(rs.map((r) => r.from))].map(name))
    const what = unitWords(ctx, rs.flatMap((r) => r.types))
    const verb = by === 'land' ? `march from ${froms} into` : by === 'sea' ? `sail from ${froms} to` : by === 'air' ? `fly from ${froms} to` : `send Star Wars from ${froms} to`
    const c = clauseOf.get(verb) ?? { verb, tos: [] }
    c.tos.push(`${name(to)} (${by === 'sea' ? `a fleet of ${what}` : what})${notes(rs)}`)
    clauseOf.set(verb, c)
  }
  for (const c of clauseOf.values()) clauses.push(`${c.verb} ${c.tos.length > 1 && c.tos.some((t) => t.includes(', ')) ? `${c.tos.slice(0, -1).join('; ')}; and ${c.tos[c.tos.length - 1]}` : list(c.tos)}`)
  const reduced = [...new Set(records.flatMap((r) => r.reduced))]
  const step = g.step
  const strategist = step.kind === 'move' && step.strategistOnly
  const lead = strategist ? `Under their Strategist, the ${e.name}` : `The ${e.name}`
  chronicle(ctx, {
    kind: 'movement',
    text: `${lead} ${list(clauses)}.${reduced.length ? ` ${list(reduced.map(name))} ${reduced.length === 1 ? 'is' : 'are'} entered empty, and ${reduced.length === 1 ? 'its city is' : 'their cities are'} reduced.` : ''}`,
    players: [e.owner],
    empires: [e.id, ...new Set(records.flatMap((r) => r.meets).filter((x): x is EmpireId => x !== 'kingdom'))],
    areas: [...new Set(records.flatMap((r) => [r.from, ...r.through, r.to]))],
    data: {
      pass: step.kind === 'move' ? step.pass : null,
      strategist,
      moves: records.map((r) => ({ from: r.from, to: r.to, by: r.by, units: r.types.length, unitIds: r.unitIds ?? [], carried: r.cargo.length, ...(typesPublic(ctx) ? { types: r.types, ships: r.ships, cargo: r.cargo } : {}) })),
    },
  })
}

function finishMove(ctx: Ctx, e: Empire, from: AreaId, to: AreaId, units: Unit[], leaderIds: LeaderId[]): void {
  const g = ctx.g
  for (const id of leaderIds) g.leaders[id].area = to
  // The last unit to move in goes on top of the stack — the counter the others see.
  const last = [...units].reverse().find((u) => !g.units[u.id]?.aboard)
  if (last) arrived(g, last.id)
  const present = presentIn(ctx, to)
  if (present.length === 1 && present[0] === e.id) g.areas[to].heldBy = e.id
  else if (!g.areas[to].heldBy) g.areas[to].heldBy = present.find((x) => x !== e.id) ?? e.id
  if (unitsIn(ctx, from).length === 0) g.areas[from].heldBy = null
  // The narration is the movement's chronicle event (chronicleMoves), one per submitted movement.
}

/** Entering a vacant area without a Builder reduces its city (06.009). */
function enterVacant(ctx: Ctx, area: AreaId, builder: boolean): boolean {
  const st = ctx.g.areas[area]
  if (presentIn(ctx, area).length > 0 || st.city <= 0 || builder) return false
  st.city = previousCityValue(st.city)
  if (st.capitalOf) st.capitalOf = null
  return true
}

/** Other empires' units there; an ally's (La Belle Alliance, c77) don't count: they are passed through freely. */
function otherUnits(ctx: Ctx, area: AreaId, me: string): number {
  return unitsIn(ctx, area).filter((u) => u.empireId !== me && !allied(ctx, me, u.empireId)).length
}

function shipsAndAir(ctx: Ctx, area: AreaId, me: string): number {
  return unitsIn(ctx, area, me).filter((u) => ['ship', 'aircraft'].includes(UNIT_TYPE[u.type].cls)).length
}

/** One empire's ships and aircraft in an area, Nukes and Star Wars among them. */
function fleetOf(ctx: Ctx, area: AreaId, owner: EmpireId | 'kingdom'): number {
  return unitsIn(ctx, area, owner).filter((u) => UNIT_TYPE[u.type].cls === 'ship' || flies(u)).length
}

function otherShipsAndAir(ctx: Ctx, area: AreaId, me: string): number {
  return unitsIn(ctx, area).filter((u) => u.empireId !== me && !allied(ctx, me, u.empireId) && ['ship', 'aircraft'].includes(UNIT_TYPE[u.type].cls)).length
}

/** Units needed to remove disorder without a Populist (06.030). */
export function unitsToCalm(ctx: Ctx, e: Empire, area: AreaId, invaded: AreaId[], crossed: AreaId[], crossedBy?: Record<AreaId, Crossing[]>): number {
  const m = ix(ctx)
  const def = m.area.get(area)!
  const st = ctx.g.areas[area]
  let n = 2 + (def.terrain ? terrainRow(def.terrain, ageOfEmpire(e), ctx.g.climateCollapsed).defence : 0)
  n += crossingDefence(area, { crossed, crossedBy })
  if (invaded.includes(area)) n += 2
  const siege = unitsIn(ctx, area, e.id).some((u) => UNIT_TYPE[u.type].siege)
  if (!siege) n += st.city
  return n
}

/**
 * The units one of which policing an area costs (06.031), the weakest first;
 * none with a Populist or a fort. From rules version 59 the last unit that
 * isn't an aircraft stays: a Manoeuvre may not leave land to aircraft alone
 * (06.021, RULES.md AMBIG-160).
 */
export function policingUnits(ctx: Ctx, e: Empire, area: AreaId): Unit[] {
  if (hasLeaderIn(ctx, e.id, 'populist', area) || countsAsFort(ctx, e, area)) return []
  const units = unitsIn(ctx, area, e.id).sort((a, b) => statsOf(a).front - statsOf(b).front)
  if (!ctx.g.printedDisorder || mayVacate(ctx, e)) return units
  const holding = units.filter((u) => !flies(u))
  return holding.length === 1 && units.length > 1 ? units.filter((u) => u !== holding[0]) : units
}

/** A fort counts as a unit when removing disorder (06.030); the Great Wall is one, from rules version 46. */
export function countsAsFort(ctx: Ctx, e: Empire, area: AreaId): boolean {
  return ctx.g.printedArtefacts ? fortifiedFor(ctx, area, e.id) : ctx.g.areas[area].fort
}

/** REMOVE_DISORDER. `unitId`: the unit the policing costs, when its player picks one. */
export function removeDisorder(ctx: Ctx, player: PlayerId, area: AreaId, unitId?: UnitId): void {
  const g = ctx.g
  const step = g.step
  if (step.kind !== 'move' || step.player !== player) fail('You are not manoeuvring.')
  const e = g.empires[step.empireId]
  if (!step.startControl.includes(area) || controller(ctx, area) !== e.id) fail('Remove disorder only in areas you controlled when the Manoeuvre began (06.029).')
  const st = g.areas[area]
  if (!st.disordered) fail('That area isn’t disordered.')
  const populist = hasLeaderIn(ctx, e.id, 'populist', area)
  if (!populist) {
    const have = unitsIn(ctx, area, e.id).length + (countsAsFort(ctx, e, area) ? 1 : 0)
    const need = unitsToCalm(ctx, e, area, step.invaded, step.crossed, step.crossedBy)
    if (have < need) fail(`You need ${need} units there (a fort counts 1); you have ${have}.`)
  }
  const choice = policingUnits(ctx, e, area)
  if (unitId !== undefined && choice.length && !choice.some((u) => u.id === unitId)) fail('Choose one of the units there to lose to the policing; land can’t be left to aircraft alone (06.031).')
  st.disordered = false
  g.disorderRemovedThisPass = true
  const lost = choice.find((u) => u.id === unitId) ?? choice[0] ?? null
  const policed = lost?.type ?? null
  if (lost) removeUnit(ctx, lost.id)
  chronicle(ctx, {
    kind: 'orderRestored',
    text: `The ${e.name} restore order in ${areaName(ctx, area)}${populist ? ' through their Populist' : policed ? `, losing ${unitWords(ctx, [policed])} to the policing (06.031)` : ''}.`,
    players: [player],
    empires: [e.id],
    areas: [area],
    data: { populist, policed: policed ? 1 : 0, ...(policed && typesPublic(ctx) ? { types: [policed] } : {}) },
  })
}

/** END_MOVEMENT: resolve conflicts, then any further movement the rules allow. */
export function endMovement(ctx: Ctx, player: PlayerId): void {
  const g = ctx.g
  const step = g.step
  if (step.kind !== 'move' || step.player !== player) fail('You are not manoeuvring.')
  const e = g.empires[step.empireId]
  // The United Nations may censure units that end in another empire's area, before any battle (rules version 46).
  if (censureMovement(ctx, step.marker, e)) return
  // The temples of vacant land it took: it may destroy them (rules version 59).
  if (askAboutTemples(ctx, step.marker, e)) return
  delete g.leftFrom
  // Guerillas (c149): land and sea taken without a battle are liberated too (rules version 63, RULES.md AMBIG-240); those fought over follow in conflict.ts.
  if (g.guerillasEverywhere) guerillasStrike(ctx, e, areasOf(ctx, e.id).filter((a) => !step.startControl.includes(a) && presentIn(ctx, a).length === 1))
  const contested = areasWithConflict(ctx, e)
  g.moveMemory = { pass: step.pass, strategistOnly: step.strategistOnly, specialLeft: step.specialLeft, invaded: step.invaded, crossed: step.crossed, ...(step.crossedBy ? { crossedBy: step.crossedBy } : {}), startControl: step.startControl }
  if (contested.length) return startConflicts(ctx, step.marker, player, e, contested, 'move')
  afterConflicts(ctx, step.marker, player, e.id)
}

export function areasWithConflict(ctx: Ctx, e: Empire): AreaId[] {
  const out: AreaId[] = []
  for (const u of Object.values(ctx.g.units)) {
    if (u.empireId !== e.id || out.includes(u.area)) continue
    if (presentIn(ctx, u.area).length > 1) out.push(u.area)
  }
  return out
}

/** After the conflicts of a movement pass: World war's extra pass, the Strategist's pass, then done (06.074-06.076). */
export function afterConflicts(ctx: Ctx, markerId: string, player: PlayerId, empireId: string): void {
  const g = ctx.g
  const e = g.empires[empireId]
  const mem = g.moveMemory ?? { pass: 1, strategistOnly: false, specialLeft: 0, invaded: [], crossed: [], startControl: [] }
  const marker = g.markers.find((mk) => mk.id === markerId)!
  if (!e) return wrapUp(ctx, marker)
  const strategists = Object.values(g.leaders).some((l) => l.empireId === e.id && (l.types.includes('strategist') || blitzkrieg(ctx, e.id)))
  const base = { kind: 'move' as const, marker: markerId, player, empireId, invaded: [] as AreaId[], crossed: [] as AreaId[], censured: false, startControl: areasOf(ctx, e.id) }
  g.disorderRemovedThisPass = false
  // Free Manoeuvres after set-up are Manoeuvre actions of their own (rules version 56): a Strategist moves again after
  // each of them, not only after the last, and units that landed from ships in one may move in the next.
  const inSetUp = Boolean(g.printedSpecials) && mem.specialLeft > 1
  if (inSetUp) for (const u of Object.values(g.units)) if (u.empireId === e.id) delete u.landed
  if (inSetUp && !mem.strategistOnly && strategists) {
    for (const u of Object.values(g.units)) if (u.empireId === e.id) u.mp = 0
    g.step = { ...base, pass: mem.pass + 1, strategistOnly: true, specialLeft: mem.specialLeft }
    return
  }
  if (mem.specialLeft > 1) {
    for (const u of Object.values(g.units)) if (u.empireId === e.id) u.mp = 0
    g.step = { ...base, pass: mem.pass + 1, strategistOnly: false, specialLeft: mem.specialLeft - 1 }
    return
  }
  if (!mem.strategistOnly && ctx.opts.artefactEffects && g.worldWar !== null && mem.pass === 1 && mem.specialLeft === 0) {
    for (const u of Object.values(g.units)) if (u.empireId === e.id) u.mp = 0
    g.step = { ...base, pass: 2, strategistOnly: false, specialLeft: 0 }
    return
  }
  if (!mem.strategistOnly && strategists) {
    // The Strategist's movement counts as a new Manoeuvre: units that landed from ships may move again (Lior 2026-12-15, the players' consensus reading of 06.010 / 06.074; RULES.md AMBIG-26).
    for (const u of Object.values(g.units)) if (u.empireId === e.id) {
      u.mp = 0
      delete u.landed
    }
    g.step = { ...base, pass: mem.pass + 1, strategistOnly: true, specialLeft: g.printedSpecials ? mem.specialLeft : 0 }
    return
  }
  if (mem.specialLeft > 0 && g.markers.find((mk) => mk.id === markerId)?.usedAs === 'start') {
    if (g.printedSpecials) eliteForLiberation(ctx, marker, e)
    return finishMarker(ctx, marker)
  }
  wrapUp(ctx, marker)
}

/** Special (Romans, c12): an elite marker at the end of a Manoeuvre that liberated land from another player; from rules version 56 the free one after set-up too. */
function eliteForLiberation(ctx: Ctx, marker: ActionMarker, e: Empire): void {
  if (e.elites >= 3 || !e.specialsUsed?.includes(`eliteFromLiberation:${marker.id}`)) return
  e.elites += 1
  power(ctx, 'eliteFromLiberation', { text: `The ${e.name} gain an elite marker for the land they liberated.`, empires: [e.id], players: [e.owner] })
}

/** The Manoeuvre of an empire's own marker is over. */
function wrapUp(ctx: Ctx, marker: ActionMarker): void {
  const e = marker.empireId ? ctx.g.empires[marker.empireId] : undefined
  if (e) eliteForLiberation(ctx, marker, e)
  // Buddhists answer for the land they lost, before the action ends (rules version 46).
  if (e) buddhistsAnswer(ctx, marker.id, e.id)
  finishMarker(ctx, marker)
}

/** Called when the Manoeuvre action ends for everyone (turn.ts → next action). */
export function holyWarIdlePenalty(ctx: Ctx): void {
  const g = ctx.g
  if (!ctx.opts.artefactEffects) return
  for (const hw of g.holyWars) {
    for (const e of Object.values(g.empires)) {
      if (religionsOf(e)[0] !== hw.religion || hasEffect(ctx, e.id, 'renaissance') || hasEffect(ctx, e.id, 'socialism')) continue
      if (!(g.manoeuvred ?? {})[e.id]) empireGlory(ctx, e, -2, 'idle during a holy war')
    }
  }
  g.manoeuvred = {}
}

export { afterStartConflicts }
