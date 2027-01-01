// Resolving conflict (06.032-06.073), with Pursuit (Option 6), Quick
// conflict resolution (Option 13), Marines (Option 14), Neutral Kingdoms
// (Option 10) and the option-16 conflict modifiers.
//
// Each round: offer retreats (06.046) → each side picks a card in secret;
// a side with a Tactician may pick again (06.033) → both commit units in
// secret (06.034) → reveal and total (06.036-06.040) → the lower side loses
// what it committed (06.041) → set survivors aside, repeat with the rest;
// a side that has committed everything gets a conflict disorder marker and
// starts over (06.044). Then end-of-conflict effects (06.057-06.072).
//
// The owner of a side picks its front line when committing (COMMIT's
// `front`); left out, the engine picks the assignment that maximises the
// total. Losses take the weakest units first — the rulebook leaves that to
// the owner too, but the engine picks to keep the game moving (RULES.md
// AMBIG-6).

import { ARTEFACT_BY_ID } from '../data/artefacts.ts'
import { cardById } from '../data/cards/index.ts'
import { previousCityValue, UNIT_COST } from '../data/progress.ts'
import { UNIT_TYPES } from '../data/units.ts'
import { ROUGH_TERRAIN, terrainRow, effectiveTerrain } from '../data/terrain.ts'
import type { AreaId, BattleCard, Conflict, ConflictBreakdown, ConflictSide, Empire, EmpireId, Leader, PlayerId, Unit, UnitId, UnitType } from '../types.ts'
import { areaName, chronicle, fail, halve, laterDid, list, newId, nextPlayer, playerOrder, power, say, unitsLost, unitWords, type Ctx } from './context.ts'
import { askAboutTemple, askArtefact, confucianConquest, printedArtefacts, wrongBuddhists } from './artefactChoices.ts'
import { coastOf, coastStep, setCoast } from './coasts.ts'
import { battleCardDid } from './battleCards.ts'
import { hiddenCounters, hiddenKinds, strengthRange, type Candidate } from './strengthRange.ts'
import { openWindow } from './windows.ts'
import { borderBetween, isLand, isOcean, isWater, siteReligions } from './map.ts'
import { afterConflicts, arrowBlocked, crossingDefence } from './manoeuvre.ts'
import { closePrompt, openPrompt } from './setup.ts'
import { afterStartConflicts } from './start.ts'
import {
  greatTempleOf,
  actionEffect,
  addGlory,
  addMoney,
  ageOfEmpire,
  areasOf,
  controller,
  disorder,
  distance,
  drawCard,
  empireGlory,
  fortifiedFor,
  hasEffect,
  hasLeaderIn,
  immediateGlory,
  inRangeFrom,
  isBarbarian,
  ix,
  leadersIn,
  eventLeaders,
  blitzkrieg,
  loseLeader,
  drawCheck,
  poolLeft,
  arrived,
  mayBuildType,
  presentIn,
  religionPenalty,
  religionsOf,
  removeUnit,
  setLevel,
  specialsOf,
  stackOf,
  statsOf,
  unitMatches,
  claimSpecialOnce,
  unitsIn,
  UNIT_TYPE,
  discardDefender,
  HIDDEN_UNIT,
} from './query.ts'
import { endOfAction } from './upkeep.ts'

type Who = EmpireId | 'kingdom'

/** Cavalry in battle. The cost chart on the map lists elephants under cavalry (rules version 54). */
const isCavalry = (ctx: Ctx, t: UnitType) => t.cls === 'cavalry' || (Boolean(ctx.g.printedCombat) && t.cls === 'elephant')
/** Aircraft in battle. The same chart lists nukes and Star Wars under aircraft (rules version 54). */
const isAircraft = (ctx: Ctx, t: UnitType) => t.cls === 'aircraft' || (Boolean(ctx.g.printedCombat) && (t.cls === 'nuke' || t.cls === 'starwars'))

export function startConflicts(ctx: Ctx, markerId: string, player: PlayerId, e: Empire, areas: AreaId[], after: 'move' | 'setup'): void {
  ctx.g.step = { kind: 'conflicts', marker: markerId, player, empireId: e.id, areas: [...areas], conflict: null, after }
  if (areas.length === 1) beginConflict(ctx, areas[0])
}

export function resolveConflict(ctx: Ctx, player: PlayerId, area: AreaId): void {
  const step = ctx.g.step
  if (step.kind !== 'conflicts' || step.player !== player || step.conflict) fail('Choose a conflict only between conflicts.')
  if (!step.areas.includes(area)) fail('There is no conflict to resolve there.')
  beginConflict(ctx, area)
}

/** The player who runs a defending side: its owner; for a kingdom the nearest other player (06.050); for your own empire the next player (06.032). */
function sidePlayer(ctx: Ctx, who: Who, area: AreaId, active: Empire): PlayerId {
  if (who !== 'kingdom') {
    const owner = ctx.g.empires[who].owner
    return owner === active.owner ? nextPlayer(ctx, active.owner) : owner
  }
  let best: { p: PlayerId; d: number; seat: number } | null = null
  const order = ctx.seats
  const activeSeat = order.indexOf(active.owner)
  for (const e of Object.values(ctx.g.empires)) {
    if (e.owner === active.owner) continue
    const d = Math.min(...areasOf(ctx, e.id).map((a) => distance(ctx, e, a, new Set([area]), 20)))
    const seat = (order.indexOf(e.owner) - activeSeat + order.length) % order.length
    if (!best || d < best.d || (d === best.d && seat < best.seat)) best = { p: e.owner, d, seat }
  }
  return best?.p ?? nextPlayer(ctx, active.owner)
}

function newSide(who: Who, player: PlayerId): ConflictSide {
  return { empireId: who, player, card: null, redrawn: false, committed: [], setAside: [], tactician: false, conflictDisorder: 0, lost: 0, total: null, ready: false }
}

/** Whom an empire fights in an area: the side holding it, else the one with the most units there; null when it stands there alone. */
function defenderIn(ctx: Ctx, area: AreaId, e: Empire): Who | null {
  const others = presentIn(ctx, area).filter((x) => x !== e.id)
  const held = ctx.g.areas[area].heldBy
  if (held && held !== e.id && others.includes(held)) return held
  return others.sort((a, b) => unitsIn(ctx, area, b).length - unitsIn(ctx, area, a).length)[0] ?? null
}

function beginConflict(ctx: Ctx, area: AreaId): void {
  const g = ctx.g
  const step = g.step
  if (step.kind !== 'conflicts') return
  const e = g.empires[step.empireId]
  const defender = defenderIn(ctx, area, e)
  if (!defender || !unitsIn(ctx, area, e.id).length) {
    step.areas = step.areas.filter((a) => a !== area)
    return nextConflict(ctx)
  }
  const held = g.areas[area].heldBy
  const conflict: Conflict = {
    area,
    round: 1,
    active: newSide(e.id, step.player),
    defender: newSide(defender, sidePlayer(ctx, defender, area, e)),
    sub: 'retreat',
    prompt: 0,
    retreatAsked: { active: false, defender: false },
    log: [],
    duringStart: step.after === 'setup',
    controllerBefore: controller(ctx, area) ?? held,
    startUnits: { active: unitsIn(ctx, area, e.id).map((u) => u.id), defender: unitsIn(ctx, area, defender).map((u) => u.id) },
    ...(g.printedCombat ? { startLeaders: { active: leadersIn(ctx, area, e.id).map((l) => l.id), defender: defender === 'kingdom' ? [] : leadersIn(ctx, area, defender).map((l) => l.id) } } : {}),
  }
  step.conflict = conflict
  if (defender !== 'kingdom') {
    const d = g.empires[defender]
    d.defendedAgainst = [...d.defendedAgainst.filter((x) => x.turn >= g.turn - 1), { empireId: e.id, turn: g.turn }]
  }
  say(ctx, `Conflict in ${ix(ctx).area.get(area)!.name}: ${e.name} against ${defender === 'kingdom' ? 'a neutral kingdom' : g.empires[defender].name}.`)
  const briber = bribeSide(ctx, conflict)
  if (briber) conflict.bribe = briber
  // Vietnamese (c84): defending in a Manoeuvre, one land area per enemy action may evade.
  if (defender !== 'kingdom' && !conflict.duringStart && isLand(ix(ctx), area) && specialsOf(ctx, g.empires[defender]).evade && !(g.empires[defender].specialsUsed ?? []).includes(`evade:${step.marker}`)) conflict.evade = true
  startRound(ctx)
}

/**
 * Phoenicians (c9, rules version 8): in an area it controls, the side with the
 * special may give the other empire 1 money per unit it has there to make it
 * retreat before conflict resolution — offered once, before the first round,
 * when it can pay. Never to a kingdom (it isn't an empire).
 */
function bribeSide(ctx: Ctx, c: Conflict): 'active' | 'defender' | null {
  for (const key of ['defender', 'active'] as const) {
    const me = c[key]
    const them = key === 'active' ? c.defender : c.active
    if (me.empireId === 'kingdom' || them.empireId === 'kingdom') continue
    const e = ctx.g.empires[me.empireId]
    if (!e || !specialsOf(ctx, e).bribe || c.controllerBefore !== e.id) continue
    if (e.money >= bribePrice(ctx, c, them)) return key
  }
  return null
}

/** The side that may bribe now (Phoenicians, c9), and what it costs. */
export function pendingBribe(ctx: Ctx, c: Conflict): { side: 'active' | 'defender'; price: number } | null {
  if (c.sub !== 'retreat' || !c.bribe) return null
  return { side: c.bribe, price: bribePrice(ctx, c, c.bribe === 'active' ? c.defender : c.active) }
}

/** What a Phoenician bribe costs: 1 money per unit of the other side in the area (c9). */
export function bribePrice(ctx: Ctx, c: Conflict, them: ConflictSide): number {
  return unitsIn(ctx, c.area, them.empireId).length
}

/** BRIBE: the Phoenician side pays the other to retreat before the conflict (c9), or lets the conflict go on. */
export function bribeDecision(ctx: Ctx, player: PlayerId, pay: boolean): void {
  const c = current(ctx)
  if (c.sub !== 'retreat' || !c.bribe || c[c.bribe].player !== player) fail('You have no bribe to offer now.')
  const me = c[c.bribe]
  const them = c.bribe === 'active' ? c.defender : c.active
  delete c.bribe
  if (!pay) return advanceRetreat(ctx)
  const e = ctx.g.empires[me.empireId as EmpireId]
  const x = ctx.g.empires[them.empireId as EmpireId]
  const n = bribePrice(ctx, c, them)
  if (e.money < n) fail(`The bribe costs ${n} money.`)
  addMoney(e, -n)
  addMoney(x, n)
  power(ctx, 'bribe', { text: `The ${e.name} pay the ${x.name} ${n} money to withdraw from ${ix(ctx).area.get(c.area)!.name}.`, empires: [e.id, x.id], areas: [c.area], data: { money: n } })
  // A retreat before conflict resolution: no conflict was fought, so no pursuit (AMBIG-17).
  doRetreat(ctx, c, them, me, {}, false)
  endConflict(ctx)
}

// ---------------------------------------------------------------- per round

function uncommitted(ctx: Ctx, c: Conflict, side: ConflictSide): Unit[] {
  return unitsIn(ctx, c.area, side.empireId).filter((u) => !side.setAside.includes(u.id))
}

function tacticianIn(ctx: Ctx, c: Conflict, side: ConflictSide, adjacentToo: boolean): boolean {
  if (side.empireId === 'kingdom') return false
  if (hasLeaderIn(ctx, side.empireId, 'tactician', c.area)) return true
  if (adjacentToo && hasEffect(ctx, side.empireId, 'radio')) {
    return (ix(ctx).neighbours.get(c.area) ?? []).some((a) => hasLeaderIn(ctx, side.empireId as EmpireId, 'tactician', a))
  }
  return false
}

function mayRetreat(ctx: Ctx, c: Conflict, me: ConflictSide, them: ConflictSide): boolean {
  if (me.empireId === 'kingdom') return false
  // Sauve Qui Peut! (c163, rules version 12): this side may retreat any time.
  if (conflictCard(c, 'sauveQuiPeut', me)) return true
  if (c.evade && c.round === 1 && me === c.defender && evadeTo(ctx, c).length) return true
  if (ctx.opts.artefactEffects && machuPichuNear(ctx, c.area, me.empireId)) return true
  if (them.conflictDisorder > 0) return true
  return tacticianIn(ctx, c, me, true) && me.conflictDisorder + them.conflictDisorder > 0
}

function machuPichuNear(ctx: Ctx, area: AreaId, empireId: EmpireId): boolean {
  const near = [area, ...(ix(ctx).neighbours.get(area) ?? [])]
  return near.some((a) => ctx.g.areas[a]?.artefacts.some((mk) => mk.id === 'machuPichu' && mk.empireId === empireId))
}

function startRound(ctx: Ctx, windowDone = false): void {
  const c = current(ctx)
  // Rules version 12 (hotseat): the two sides may play conflict cards before each round (./windows.ts).
  if (!windowDone && c.offered !== c.round) {
    c.offered = c.round
    if (conflictWindow(ctx, c, 'conflict')) return
  }
  c.retreatAsked = { active: false, defender: false }
  c.active.ready = false
  c.defender.ready = false
  c.active.card = null
  c.defender.card = null
  c.active.redrawn = false
  c.defender.redrawn = false
  delete c.active.front
  delete c.defender.front
  for (const side of [c.active, c.defender]) {
    delete side.kamikaze
    delete side.outflank
    delete side.doubled
    delete side.force
  }
  c.sub = 'retreat'
  advanceRetreat(ctx)
}

/**
 * Treachery (c62, rules version 12): the chosen side wins; the other retreats
 * at once (suffering pursuit with option 6), its units lost where they can't
 * retreat. Ends the conflict, and the card window it was played in.
 */
export function treachery(ctx: Ctx, winnerKey: 'active' | 'defender'): void {
  const c = current(ctx)
  const win = c[winnerKey]
  const lose = winnerKey === 'active' ? c.defender : c.active
  delete ctx.g.window
  if (lose.empireId !== 'kingdom') return retreatAndEnd(ctx, c, lose, win, {}, true)
  for (const u of unitsIn(ctx, c.area, 'kingdom')) loseUnit(ctx, lose, u.id)
  endConflict(ctx)
}

/** Open a card window for the two sides' players (rules version 12, hotseat): before a round, (version 15) as a side retreats, or (version 55) as a side has lost its last units. */
function conflictWindow(ctx: Ctx, c: Conflict, moment: 'conflict' | 'retreat' | 'lastStand'): boolean {
  const players = playerOrder(ctx).filter((p) => p === c.active.player || (c.defender.empireId !== 'kingdom' && p === c.defender.player))
  const step = ctx.g.step as { marker?: string }
  return openWindow(ctx, moment, ctx.g.markers.find((m) => m.id === step.marker) ?? null, ctx.g.empires[c.active.empireId as string] ?? null, players)
}

/**
 * A side retreats, suffering pursuit, and the conflict ends. From rules
 * version 15 (`GameData.tighterAsks`) the two sides' players are asked first,
 * at the moment 'retreat', so Rout (c48) is offered when a side actually
 * retreats rather than before every round; `resumeRetreat` carries on.
 * `treachery`: Treachery (c62) also loses the units still there.
 */
function retreatAndEnd(ctx: Ctx, c: Conflict, side: ConflictSide, other: ConflictSide, to: Record<UnitId, AreaId>, treachery = false): void {
  if (ctx.g.tighterAsks && side.empireId !== 'kingdom' && unitsIn(ctx, c.area, side.empireId).length) {
    c.pendingRetreat = { side: side === c.active ? 'active' : 'defender', to, ...(treachery ? { treachery: true } : {}) }
    if (conflictWindow(ctx, c, 'retreat')) return
    delete c.pendingRetreat
  }
  doRetreat(ctx, c, side, other, to)
  if (treachery) for (const u of unitsIn(ctx, c.area, side.empireId)) loseUnit(ctx, side, u.id)
  endConflict(ctx)
}

/** The card window as a side retreats has closed (rules version 15): the retreat goes ahead, with any Rout played on it. */
export function resumeRetreat(ctx: Ctx): void {
  const c = current(ctx)
  const r = c.pendingRetreat
  if (!r) fail('No side is retreating.')
  delete c.pendingRetreat
  const side = c[r.side]
  const other = r.side === 'active' ? c.defender : c.active
  doRetreat(ctx, c, side, other, r.to)
  if (r.treachery) for (const u of unitsIn(ctx, c.area, side.empireId)) loseUnit(ctx, side, u.id)
  endConflict(ctx)
}

/**
 * Reserves Forward! (c20, rules version 12): the units this side lost in the
 * last round are committed rather than lost — back in the area, set aside
 * like the round's survivors.
 */
export function reservesForward(ctx: Ctx, key: 'active' | 'defender'): number {
  const c = current(ctx)
  const side = c[key]
  const types = c.lastLost?.[key] ?? []
  if (side.empireId === 'kingdom' || !types.length) fail('That side lost no units in the last round.')
  const e = ctx.g.empires[side.empireId]
  let n = 0
  for (const type of types) {
    if (poolLeft(ctx, e, UNIT_TYPE[type].line) <= 0) continue
    const id = newId(ctx, 'u')
    ctx.g.units[id] = { id, empireId: e.id, type, set: e.counterSet, area: c.area, mp: 0 }
    side.setAside = [...side.setAside, id]
    side.lost = Math.max(0, side.lost - 1)
    n++
  }
  c.lastLost = { ...c.lastLost!, [key]: [] }
  return n
}

/** Whether the defender could retreat from the conflict area (Scorched Earth, c160). */
export function defenderCanRetreat(ctx: Ctx, c: Conflict): boolean {
  return c.defender.empireId !== 'kingdom' && unitsIn(ctx, c.area, c.defender.empireId).some((u) => retreatOptions(ctx, c.area, u).length > 0)
}

/**
 * Scorched Earth (c160, rules version 12): instead of resolving the conflict,
 * the defender loses half its units (weakest first) and any fort, city and
 * artefacts there, and retreats the rest; the active empire loses half its
 * units there too, and the area is disordered. Ends the conflict, and the
 * card window it was played in.
 */
export function scorchedEarth(ctx: Ctx): void {
  const g = ctx.g
  const c = current(ctx)
  if (!defenderCanRetreat(ctx, c)) fail('The defender can’t retreat from there.')
  delete g.window
  const weakest = (side: ConflictSide) => unitsIn(ctx, c.area, side.empireId).sort((x, y) => statsOf(x).front - statsOf(y).front)
  const half = (side: ConflictSide) => {
    const units = weakest(side)
    for (const u of units.slice(0, halve(units.length))) loseUnit(ctx, side, u.id)
  }
  half(c.defender)
  const st = g.areas[c.area]
  st.fort = false
  st.city = 0
  st.artefacts = []
  doRetreat(ctx, c, c.defender, c.active, {}, false)
  half(c.active)
  const area = c.area
  endConflict(ctx)
  disorder(ctx, area, 'scorched earth (c160)')
}

/** A conflict card window has closed: the round starts. */
export function resumeConflict(ctx: Ctx): void {
  startRound(ctx, true)
}

/** Whether a card effect is on this conflict, for this side (or the area). The side is told by its empire, as the previews pass a changed copy of it. */
export function conflictCard(c: Conflict, effect: string, side?: ConflictSide): boolean {
  const key = side ? (side.empireId === c.active.empireId ? 'active' : 'defender') : undefined
  return Boolean(c.cards?.some((x) => x.effect === effect && (key === undefined || x.side === key)))
}

function current(ctx: Ctx): Conflict {
  const step = ctx.g.step
  if (step.kind !== 'conflicts' || !step.conflict) fail('There is no conflict now.')
  return step.conflict
}

/** Retreat offers, active first (06.046). */
function advanceRetreat(ctx: Ctx): void {
  const c = current(ctx)
  // A Phoenician bribe is decided first (c9).
  if (c.bribe) return
  if (!c.retreatAsked.active && mayRetreat(ctx, c, c.active, c.defender)) return
  c.retreatAsked.active = true
  if (!c.retreatAsked.defender && mayRetreat(ctx, c, c.defender, c.active)) return
  c.retreatAsked.defender = true
  // Pick cards (06.033) — face-down; drawn now so each side sees its own.
  for (const side of [c.active, c.defender]) {
    const card = drawCard(ctx)
    side.card = card
    if (card !== null) ctx.g.table.push(card)
  }
  c.sub = 'redraw'
  advanceRedraw(ctx)
}

export function pendingRetreatSide(c: Conflict): 'active' | 'defender' | null {
  if (c.sub !== 'retreat' || c.bribe) return null
  if (!c.retreatAsked.active) return 'active'
  if (!c.retreatAsked.defender) return 'defender'
  return null
}

export function retreatDecision(ctx: Ctx, player: PlayerId, retreat: boolean, to: Record<UnitId, AreaId> | undefined): void {
  const c = current(ctx)
  const which = pendingRetreatSide(c)
  if (!which || c[which].player !== player) fail('You have no retreat decision now.')
  c.retreatAsked[which] = true
  if (!retreat) return advanceRetreat(ctx)
  const side = c[which]
  const other = which === 'active' ? c.defender : c.active
  if (which === 'defender' && c.evade && c.round === 1) return evade(ctx, c, to ?? {})
  retreatAndEnd(ctx, c, side, other, to ?? {})
}

/** Where the Vietnamese may evade to (c84): adjacent areas every one of their units there may retreat to. */
export function evadeTo(ctx: Ctx, c: Conflict): AreaId[] {
  const units = unitsIn(ctx, c.area, c.defender.empireId)
  if (!units.length) return []
  return units.map((u) => retreatOptions(ctx, c.area, u)).reduce((a, b) => a.filter((x) => b.includes(x)))
}

/** The Vietnamese evade (c84, rules version 10): all to one area (the first unit's pick), before the conflict, without pursuit. */
function evade(ctx: Ctx, c: Conflict, to: Record<UnitId, AreaId>): void {
  const options = evadeTo(ctx, c)
  const pick = Object.values(to).find((a) => options.includes(a)) ?? options[0]
  const e = ctx.g.empires[c.defender.empireId as EmpireId]
  const step = ctx.g.step
  if (step.kind === 'conflicts') claimSpecialOnce(e, `evade:${step.marker}`)
  delete c.evade
  const all = Object.fromEntries(unitsIn(ctx, c.area, e.id).map((u) => [u.id, pick]))
  power(ctx, 'evade', { text: `The ${e.name} slip away from ${ix(ctx).area.get(c.area)!.name} before the battle.`, empires: [e.id], areas: [c.area, pick] })
  doRetreat(ctx, c, c.defender, c.active, all, false)
  endConflict(ctx)
}

/** Adjacent areas a unit may retreat to (06.046): controlled by its empire, no other empire's units, enterable (no naval transport). */
export function retreatOptions(ctx: Ctx, area: AreaId, u: Unit): AreaId[] {
  const m = ix(ctx)
  const cls = UNIT_TYPE[u.type].cls
  const e = ctx.g.empires[u.empireId]
  return (m.neighbours.get(area) ?? []).filter((a) => {
    if (controller(ctx, a) !== u.empireId) return false
    if (presentIn(ctx, a).some((x) => x !== u.empireId)) return false
    if ((cls === 'infantry' || cls === 'cavalry' || cls === 'missile' || cls === 'elephant') && !isLand(m, a)) return false
    if (cls === 'ship' && isLand(m, a) && !m.coastal.has(a)) return false
    if (cls === 'ship' && !coastLetsGo(ctx, u, area, a)) return false
    // Only where it could go in a movement (rules version 54): not into an ocean closed to it, nor over a crossing arrow another empire's ships hold.
    if (ctx.g.printedCombat && e && cls !== 'aircraft' && cls !== 'nuke' && cls !== 'starwars') {
      if (isOcean(m, a) && ((ctx.opts.artefactEffects && !hasEffect(ctx, e.id, 'rutters')) || (UNIT_TYPE[u.type].galley && !specialsOf(ctx, e).galleysInOcean))) return false
      const arrow = borderBetween(m, area, a)?.arrow
      if (arrow && arrowBlocked(ctx, e.id, arrow.seas)) return false
    }
    return true
  })
}

/** Whether the coast a ship lies on lets it go there: not across a closed canal's isthmus (./coasts.ts). */
function coastLetsGo(ctx: Ctx, u: Unit, from: AreaId, to: AreaId): boolean {
  const e = ctx.g.empires[u.empireId]
  return !e || !('closed' in coastStep(ctx, e, from, to, coastOf(u, from), Boolean(UNIT_TYPE[u.type].galley) && !specialsOf(ctx, e).galleysInOcean))
}

function doRetreat(ctx: Ctx, c: Conflict, side: ConflictSide, other: ConflictSide, to: Record<UnitId, AreaId>, pursue = true): void {
  const g = ctx.g
  const m = ix(ctx)
  // Sauve Qui Peut! (c163, rules version 12): this side retreats with no (further) loss.
  if (conflictCard(c, 'sauveQuiPeut', side)) {
    pursue = false
    battleCardDid(c, 'sauveQuiPeut', sideKey(c, side), 'They retreated with no further loss.')
  }
  let units = unitsIn(ctx, c.area, side.empireId)
  const pursued: string[] = []
  const stranded: string[] = []
  const went = new Map<AreaId, string[]>()
  // Pursuit (Option 6, 06.047).
  // What a quick conflict's loser owes the winner's reserves is part of the result, owed whether or not it is pursued (Sauve Qui Peut!).
  const chased = pursue && ctx.opts.pursuit
  if ((chased || c.reserveLosses) && (other.empireId !== 'kingdom' || g.printedCombat)) {
    const pursuers = ctx.opts.quickConflict ? unitsIn(ctx, c.area, other.empireId).filter((u) => !other.committed.includes(u.id)) : unitsIn(ctx, c.area, other.empireId)
    let owed = 0
    let cavalry = 0
    if (chased) for (const u of pursuers) {
      const t = UNIT_TYPE[u.type]
      if (isAircraft(ctx, t)) owed += 2
      else if (t.tank) owed += 1
      else if (isCavalry(ctx, t)) cavalry++
    }
    owed += Math.floor(cavalry / 2)
    const printed = m.area.get(c.area)!.terrain
    // The forest a retreating army hides in is fertile land to an empire of age 6 or 7 (rules version 54).
    const terrain = printed && g.printedCombat ? effectiveTerrain(printed, sideAge(ctx, side, other), g.climateCollapsed) : printed
    if (terrain === 'mountain') owed = halve(owed)
    if (terrain === 'forest') owed = Math.max(0, owed - 1)
    // What a quick conflict's loser owes the winner's reserves is added before the losses are taken.
    owed += c.reserveLosses ?? 0
    delete c.reserveLosses
    const best = Math.max(0, ...unitsIn(ctx, c.area, other.empireId).map((u) => UNIT_TYPE[u.type].level))
    const weight = (u: Unit) => {
      if (!chased) return 1
      const t = UNIT_TYPE[u.type]
      const fast = isCavalry(ctx, t) || isAircraft(ctx, t)
      const higher = t.level > best
      return higher ? (fast ? 3 : 2) : fast ? 2 : 1
    }
    // Lose units until the owed losses are satisfied — weakest first.
    const pool = [...units].sort((a, b) => statsOf(a).front - statsOf(b).front)
    while (owed > 0 && pool.length) {
      const u = pool.shift()!
      owed -= weight(u)
      pursued.push(u.type)
      loseUnit(ctx, side, u.id)
    }
    units = unitsIn(ctx, c.area, side.empireId)
  }
  // Rout (c48, rules version 12): after any pursuit, pick a card + the winner's leaders − the loser's (on the map), min 1: that many retreating units are lost.
  if (pursue && conflictCard(c, 'rout', side) && side.empireId !== 'kingdom') {
    const pick = drawCheck(ctx)
    const n = Math.max(1, pick + (other.empireId === 'kingdom' ? 0 : eventLeaders(ctx, other.empireId)) - eventLeaders(ctx, side.empireId))
    const pool = [...units].sort((x, y) => statsOf(x).front - statsOf(y).front).slice(0, n)
    for (const u of pool) loseUnit(ctx, side, u.id)
    battleCardDid(c, 'rout', sideKey(c, side), pool.length ? `They lost ${unitWords(ctx, pool.map((u) => u.type), true)} as they fled.` : 'No units were left to lose.')
    say(ctx, `Rout: the ${sideName(ctx, side)} lose ${unitWords(ctx, pool.map((u) => u.type), true)} as they flee (picked ${pick}).`)
    units = unitsIn(ctx, c.area, side.empireId)
    if (!units.length) for (const l of leadersIn(ctx, c.area, side.empireId)) if (l.empireId === side.empireId) loseLeader(ctx, l.id, 'lost in the rout')
  }
  const left: UnitId[] = []
  for (const u of units) {
    const options = retreatOptions(ctx, c.area, u)
    const dest = to[u.id] && options.includes(to[u.id]) ? to[u.id] : options[0]
    if (!dest) {
      stranded.push(u.type)
      // From rules version 54 they are lost once the others and the leaders have gone: a leader left with none of its units is lost at once.
      if (g.printedCombat) left.push(u.id)
      else loseUnit(ctx, side, u.id)
      continue
    }
    went.set(dest, [...(went.get(dest) ?? []), u.type])
    const e = g.empires[u.empireId]
    if (UNIT_TYPE[u.type].cls === 'ship' && e) {
      const step = coastStep(ctx, e, c.area, dest, coastOf(u, c.area), Boolean(UNIT_TYPE[u.type].galley) && !specialsOf(ctx, e).galleysInOcean)
      g.units[u.id].area = dest
      setCoast(ctx, g.units[u.id], 'sea' in step ? step.sea : undefined)
    } else g.units[u.id].area = dest
    delete g.units[u.id].aboard
  }
  for (const l of leadersIn(ctx, c.area, side.empireId === 'kingdom' ? undefined : side.empireId)) {
    if (l.empireId !== side.empireId) continue
    const dest = [...new Set(units.filter((u) => !left.includes(u.id)).map((u) => g.units[u.id]?.area).filter(Boolean))][0]
    if (dest) l.area = dest
  }
  for (const id of left) loseUnit(ctx, side, id)
  // Both armies are in plain view in the conflict being fought, so the units are named (context.ts, chronicle wording).
  const parts = [...went].map(([a, types]) => `to ${m.area.get(a)!.name} (${unitWords(ctx, types, true)})`)
  const losses = [...(pursued.length ? [`losing ${unitWords(ctx, pursued, true)} to the pursuit (06.047)`] : []), ...(stranded.length ? [`losing ${unitWords(ctx, stranded, true)} with nowhere to go (06.046)`] : [])]
  chronicle(ctx, {
    kind: 'retreat',
    text: `${side.empireId === 'kingdom' ? 'A neutral kingdom retreats' : `The ${sideName(ctx, side)} retreat`} from ${m.area.get(c.area)!.name}${parts.length ? ` ${list(parts)}` : ''}${losses.length ? `, ${list(losses)}` : ''}.`,
    players: side.empireId === 'kingdom' ? undefined : [side.player],
    empires: side.empireId === 'kingdom' ? undefined : [side.empireId],
    areas: [c.area, ...went.keys()],
    data: { to: Object.fromEntries([...went].map(([a, t]) => [a, t.length])), pursued: pursued.length, stranded: stranded.length },
  })
}

function advanceRedraw(ctx: Ctx): void {
  const c = current(ctx)
  c.sub = 'redraw'
  if (!c.active.redrawn && tacticianIn(ctx, c, c.active, true) && !c.active.ready) return
  c.active.ready = true
  if (!c.defender.redrawn && tacticianIn(ctx, c, c.defender, true) && !c.defender.ready) return
  c.defender.ready = true
  c.active.ready = false
  c.defender.ready = false
  c.sub = 'commit'
  c.prompt = openPrompt(ctx)
  // Kingdom units are committed by the player running them; only a lone last unit is automatic (rules version 23).
  autoCommitLone(ctx)
}

export function pendingRedrawSide(c: Conflict): 'active' | 'defender' | null {
  if (c.sub !== 'redraw') return null
  if (!c.active.ready) return 'active'
  if (!c.defender.ready) return 'defender'
  return null
}

export function redraw(ctx: Ctx, player: PlayerId, again: boolean): void {
  const c = current(ctx)
  const which = pendingRedrawSide(c)
  if (!which || c[which].player !== player) fail('You have no card to pick again.')
  const side = c[which]
  if (again && side.card !== null) {
    ctx.g.table = ctx.g.table.filter((x) => x !== side.card)
    ctx.g.discard.push(side.card)
    const card = drawCard(ctx)
    side.card = card
    if (card !== null) ctx.g.table.push(card)
    side.redrawn = true
  }
  side.ready = true
  advanceRedraw(ctx)
}

export function commitPending(c: Conflict): PlayerId[] {
  if (c.sub !== 'commit') return []
  const first = commitsFirst(c)
  if (first && !c[first].ready) return [c[first].player]
  const out: PlayerId[] = []
  if (!c.active.ready) out.push(c.active.player)
  if (!c.defender.ready && !out.includes(c.defender.player)) out.push(c.defender.player)
  return out
}

/**
 * A side that must commit before the other (rules version 12): Deserter (c69,
 * it reveals its units first) or Sun of Austerlitz (c67, it names the units
 * the other side must commit). The active side first if both.
 */
function commitsFirst(c: Conflict): 'active' | 'defender' | null {
  for (const key of ['active', 'defender'] as const) if (conflictCard(c, 'deserter', c[key]) || conflictCard(c, 'austerlitz', c[key])) return key
  return null
}

/** Reinforcements (c90): adjacent areas held only by this side's units that could enter the conflict area, with the units that may come (all bar the last). */
export function reinforcements(ctx: Ctx, c: Conflict, side: ConflictSide): { from: AreaId; unitIds: UnitId[] }[] {
  if (side.empireId === 'kingdom' || !conflictCard(c, 'reinforcements', side)) return []
  if (c.round < 2 && !ctx.opts.quickConflict) return []
  const out: { from: AreaId; unitIds: UnitId[] }[] = []
  for (const a of ix(ctx).neighbours.get(c.area) ?? []) {
    const there = Object.values(ctx.g.units).filter((u) => u.area === a)
    if (!there.length || there.some((u) => u.empireId !== side.empireId)) continue
    const fit = there.filter((u) => !u.aboard && canEnter(ctx, u, c.area)).map((u) => u.id)
    const max = Math.min(fit.length, there.length - 1)
    if (max > 0) out.push({ from: a, unitIds: fit.slice(0, max) })
  }
  return out
}

/** Whether a unit could stand in an area: ships and aircraft as they move, land units on land. */
function canEnter(ctx: Ctx, u: Unit, area: AreaId): boolean {
  const cls = UNIT_TYPE[u.type].cls
  if (cls === 'aircraft') return true
  if (cls === 'ship') return isWater(ix(ctx), area) && coastLetsGo(ctx, u, u.area, area)
  return isLand(ix(ctx), area)
}

/**
 * Which of COMMIT's options apply to a player's side right now, so the form
 * only offers them when they do: a Tactician in the area, or a lone nuke that
 * Star Wars could destroy (06.045). Null when the player has nothing to commit.
 */
export function commitChoices(ctx: Ctx, player: PlayerId): CommitChoices | null {
  const c = ctx.g.step.kind === 'conflicts' ? ctx.g.step.conflict : null
  if (!c || c.sub !== 'commit') return null
  const side = !c.active.ready && c.active.player === player ? c.active : !c.defender.ready && c.defender.player === player ? c.defender : null
  if (!side) return null
  return sideCommitChoices(ctx, c, side)
}

export interface CommitChoices { tactician: boolean; destroyNuke: boolean; prize: boolean; kamikaze: boolean; outflank: boolean; force: UnitId[] | null; mustCommit: UnitId[]; reinforce: { from: AreaId; unitIds: UnitId[] }[]; spyCard: number | null }

function sideCommitChoices(ctx: Ctx, c: Conflict, side: ConflictSide): CommitChoices {
  const free = uncommitted(ctx, c, side)
  const other = side === c.active ? c.defender : c.active
  return {
    tactician: side.empireId !== 'kingdom' && hasLeaderIn(ctx, side.empireId, 'tactician', c.area),
    destroyNuke: free.length === 1 && UNIT_TYPE[free[0].type].cls === 'nuke',
    prize: side.empireId !== 'kingdom' && !isLand(ix(ctx), c.area) && Boolean(specialsOf(ctx, ctx.g.empires[side.empireId]).prize),
    // Conflict cards (rules version 12).
    kamikaze: conflictCard(c, 'kamikaze', side),
    outflank: conflictCard(c, 'outflank', side),
    force: conflictCard(c, 'austerlitz', side) ? uncommitted(ctx, c, other).map((u) => u.id) : null,
    mustCommit: other.force ?? [],
    reinforce: reinforcements(ctx, c, side),
    spyCard: conflictCard(c, 'spy', side) ? other.card : null,
  }
}

/**
 * The one unit a side has left to commit, when committing it is all the
 * side could do (rules version 23, `GameData.loneCommit`, RULES.md AMBIG-35):
 * no Tactician to use, no lone nuke Star Wars could destroy, no Pirate State
 * prize, Kamikaze, Sun of Austerlitz or Reinforcements to choose, and not a
 * marine at sea that can only be committed with its ship (06.049).
 */
function loneUnit(ctx: Ctx, c: Conflict, side: ConflictSide): UnitId | null {
  const free = uncommitted(ctx, c, side)
  if (free.length !== 1) return null
  const ch = sideCommitChoices(ctx, c, side)
  if (ch.tactician || ch.destroyNuke || ch.prize || ch.kamikaze || ch.force || ch.reinforce.length) return null
  const cls = UNIT_TYPE[free[0].type].cls
  if (isWater(ix(ctx), c.area) && (cls === 'infantry' || cls === 'missile')) return null
  return free[0].id
}

/**
 * Rules version 23 (Lior, 21 Dec 2026): a side whose only choice is its one
 * remaining unit commits it at once instead of being asked. Commits one side
 * at a time through `commit`, in the order `commit` would take them (the side
 * that must commit first, then the active side when one player runs both),
 * and returns whether it did — `commit` then resolves the round itself.
 */
function autoCommitLone(ctx: Ctx): boolean {
  if (!ctx.g.loneCommit) return false
  const c = current(ctx)
  if (c.sub !== 'commit') return false
  const first = commitsFirst(c)
  const sides = first && !c[first].ready ? [c[first]] : [c.active, c.defender].filter((s) => !s.ready)
  for (const side of sides) {
    // One player running both sides commits the active one first (commit picks it).
    if (side === c.defender && !c.active.ready && c.active.player === side.player) continue
    const id = loneUnit(ctx, c, side)
    if (!id) continue
    say(ctx, `${sideName(ctx, side)} commits its only unit left, ${unitWords(ctx, [ctx.g.units[id].type], true)}, in ${ix(ctx).area.get(c.area)!.name} (committed automatically).`)
    commit(ctx, side.player, c.prompt, [id], false, false)
    return true
  }
  return false
}

export interface CommitCards {
  kamikaze?: boolean
  outflank?: UnitId[]
  force?: UnitId[]
  reinforce?: { from: AreaId; unitIds: UnitId[] }
}

/** Secret commitment (06.034). One player may run both sides (a kingdom, or your own defender): then commit the active side first. */
export function commit(ctx: Ctx, player: PlayerId, prompt: number, unitIds: UnitId[], tactician: boolean, destroyNuke: boolean, front?: UnitId[], prize?: 'ship' | 'money', cards: CommitCards = {}): void {
  const g = ctx.g
  const c = current(ctx)
  if (c.sub !== 'commit' || prompt !== c.prompt) fail('There is nothing to commit now.')
  const first = commitsFirst(c)
  const waiting = first && !c[first].ready ? c[first] : null
  const side = waiting ? (waiting.player === player ? waiting : null) : !c.active.ready && c.active.player === player ? c.active : !c.defender.ready && c.defender.player === player ? c.defender : null
  if (!side) fail(waiting ? 'The other side commits first this round (Deserter or Sun of Austerlitz).' : 'You have nothing to commit now.')
  const other = side === c.active ? c.defender : c.active
  // Reinforcements (c90, rules version 12): units from one adjacent area move in first.
  if (cards.reinforce) {
    const offer = reinforcements(ctx, c, side).find((r) => r.from === cards.reinforce!.from)
    if (!offer) fail('No reinforcements may come from there.')
    if (!cards.reinforce.unitIds.length || cards.reinforce.unitIds.some((id) => !offer.unitIds.includes(id))) fail('Bring in only units that may come (all but the last one there).')
    for (const id of cards.reinforce.unitIds) g.units[id].area = c.area
    battleCardDid(c, 'reinforcements', sideKey(c, side), `Round ${c.round}: ${unitWords(ctx, cards.reinforce.unitIds.map((id) => g.units[id].type), true)} joined the battle.`)
    say(ctx, `Reinforcements: ${unitWords(ctx, cards.reinforce.unitIds.map((id) => g.units[id].type), true)} join the ${sideName(ctx, side)} in ${ix(ctx).area.get(c.area)!.name}.`)
  }
  const free = uncommitted(ctx, c, side)
  // Card options (rules version 12): each only with its card on this side.
  if (cards.kamikaze && !conflictCard(c, 'kamikaze', side)) fail('Kamikaze is not in play for your side.')
  if (cards.outflank?.length) {
    if (!conflictCard(c, 'outflank', side)) fail('Outflank is not in play for your side.')
    if (cards.outflank.some((id) => !free.some((u) => u.id === id) || unitIds.includes(id))) fail('Outflank with uncommitted units you are not committing.')
  }
  if (cards.force?.length) {
    if (!conflictCard(c, 'austerlitz', side)) fail('Sun of Austerlitz is not in play for your side.')
    const theirs = uncommitted(ctx, c, other).map((u) => u.id)
    if (cards.force.length > 3 || new Set(cards.force).size !== cards.force.length || cards.force.some((id) => !theirs.includes(id))) fail('Name 1, 2 or 3 of the other side’s uncommitted units.')
  }
  if (side.force?.length) delete side.force
  const must = (other.force ?? []).filter((id) => free.some((u) => u.id === id))
  if (!destroyNuke && must.some((id) => !unitIds.includes(id))) fail('Commit the units named by Sun of Austerlitz.')
  if (destroyNuke) {
    // 06.045: a lone nuke may be destroyed before the round.
    if (free.length !== 1 || UNIT_TYPE[free[0].type].cls !== 'nuke') fail('Only a lone uncommitted nuke may be destroyed.')
    removeUnit(ctx, free[0].id)
    unitsLost(ctx, { empireId: side.empireId, area: c.area, types: [free[0].type], why: 'a lone nuke destroyed before the battle (06.045)', inPlainView: true, verb: 'destroy' })
    side.conflictDisorder += 1
    side.setAside = []
    side.committed = []
    // It is destroyed before the round (rules version 54): the units free again are committed as in any round, and a side with none left has lost.
    if (g.printedCombat) {
      side.lost += 1
      side.lostTypes = [...(side.lostTypes ?? []), free[0].type]
      if (!unitsIn(ctx, c.area, side.empireId).length) return endConflict(ctx)
      // Its commit is asked anew.
      if (!autoCommitLone(ctx)) maybeResolve(ctx)
      return
    }
    side.ready = true
    if (!autoCommitLone(ctx)) maybeResolve(ctx)
    return
  }
  if (!unitIds.length) fail('Commit at least one unit (06.034).')
  if (unitIds.some((id) => !free.some((u) => u.id === id))) fail('Commit only your uncommitted units in this area.')
  // Marines in a sea conflict (06.049): infantry/missiles only with their ships.
  if (isWater(ix(ctx), c.area)) {
    for (const id of unitIds) {
      const u = g.units[id]
      const cls = UNIT_TYPE[u.type].cls
      if ((cls === 'infantry' || cls === 'missile') && (!u.aboard || !unitIds.includes(u.aboard))) fail('Marines are committed with the ships carrying them (06.049).')
    }
    // And their ships never fight without them (rules version 54).
    if (g.printedCombat && free.some((u) => u.aboard && unitIds.includes(u.aboard) && !unitIds.includes(u.id))) fail('A ship is committed with the land units it carries (06.049).')
  }
  if (tactician && !(side.empireId !== 'kingdom' && hasLeaderIn(ctx, side.empireId, 'tactician', c.area))) fail('No Tactician in the area to commit.')
  if (front !== undefined) {
    const halfUp = Math.ceil(unitIds.length / 2)
    if (new Set(front).size !== front.length || front.some((id) => !unitIds.includes(id))) fail('Put only units you commit in the front line.')
    if (front.length !== halfUp) fail(`Put half the committed units, rounded up, in the front line: ${halfUp} of ${unitIds.length} (06.036).`)
  }
  side.committed = unitIds
  if (front !== undefined) side.front = front
  else delete side.front
  side.tactician = tactician
  side.ready = true
  if (cards.kamikaze) side.kamikaze = true
  if (cards.outflank?.length) side.outflank = cards.outflank
  if (cards.force?.length) side.force = cards.force
  // Deserter (c69): this side's committed units are shown before the other commits.
  if (conflictCard(c, 'deserter', side) && !other.ready) say(ctx, `Deserter: the ${sideName(ctx, side)} commit ${unitWords(ctx, unitIds.map((id) => g.units[id].type), true)}${side.kamikaze ? ', as kamikazes' : ''}.`)
  if (cards.force?.length) battleCardDid(c, 'austerlitz', sideKey(c, side), `Round ${c.round}: the ${sideName(ctx, other)} had to commit ${unitWords(ctx, cards.force.map((id) => g.units[id].type), true)}.`)
  if (cards.force?.length) say(ctx, `Sun of Austerlitz: the ${sideName(ctx, other)} must commit ${unitWords(ctx, cards.force.map((id) => g.units[id].type), true)}.`)
  // Pirate State (c98): the prize it would take for winning at sea — the last choice stands.
  if (prize && side.empireId !== 'kingdom' && specialsOf(ctx, g.empires[side.empireId]).prize) c.prize = prize
  g.secrets[String(c.prompt)] = { ...(g.secrets[String(c.prompt)] ?? {}), [side === c.active ? 'active' : 'defender']: unitIds }
  if (!autoCommitLone(ctx)) maybeResolve(ctx)
}

function maybeResolve(ctx: Ctx): void {
  const c = current(ctx)
  if (!c.active.ready || !c.defender.ready) return
  closePrompt(ctx, c.prompt)
  resolveRound(ctx)
}

function sideName(ctx: Ctx, side: ConflictSide): string {
  return side.empireId === 'kingdom' ? 'The kingdom' : ctx.g.empires[side.empireId]?.name ?? 'An empire'
}

/** A side loses a unit: counted for the elite check (06.058), its type kept for specials that replace lost enemy units. */
function loseUnit(ctx: Ctx, side: ConflictSide, id: UnitId): void {
  const u = ctx.g.units[id]
  if (!u) return
  side.lost += 1
  side.lostTypes = [...(side.lostTypes ?? []), u.type]
  removeUnit(ctx, id)
}

function sideAge(ctx: Ctx, side: ConflictSide, other: ConflictSide): number {
  if (side.empireId === 'kingdom') return other.empireId === 'kingdom' ? 1 : ageOfEmpire(ctx.g.empires[other.empireId])
  return ageOfEmpire(ctx.g.empires[side.empireId])
}

/** The age a side sees the land in: a kingdom's is the active empire's (rules version 54; before, it counted as age 1 here). */
function ownAge(ctx: Ctx, c: Conflict, side: ConflictSide): number {
  return sideAge(ctx, side, ctx.g.printedCombat ? (side.empireId === c.active.empireId ? c.defender : c.active) : side)
}

/** A unit's front and support in this conflict, after terrain and artefact modifiers. */
export function modified(ctx: Ctx, c: Conflict, side: ConflictSide, u: Unit, otherCommitted: Unit[]): { front: number; support: number } {
  const m = ix(ctx)
  const t = UNIT_TYPE[u.type]
  const s = statsOf(u)
  let front = s.front
  let support = s.support
  const terrain = m.area.get(c.area)!.terrain
  // Empire specials (06.036): +front / +support for some units, some only defending, attacking, in some terrain, the first round or some ages.
  if (side.empireId !== 'kingdom') {
    const e = ctx.g.empires[side.empireId]
    const age = ageOfEmpire(e)
    const here = terrain ? effectiveTerrain(terrain, age, ctx.g.climateCollapsed) : null
    const defending = side.empireId === c.defender.empireId
    for (const b of specialsOf(ctx, e).combat ?? []) {
      if (!unitMatches(b.units, t)) continue
      if (b.defending && !defending) continue
      if (b.active && defending) continue
      if (b.terrain && (!here || !b.terrain.includes(here))) continue
      if (b.firstRound && c.round !== 1) continue
      if (b.ages && !b.ages.includes(age)) continue
      front += b.front ?? 0
      support += b.support ?? 0
    }
  }
  if (terrain && ROUGH_TERRAIN.includes(effectiveTerrain(terrain, ownAge(ctx, c, side), ctx.g.climateCollapsed)) && (isCavalry(ctx, t) || t.cls === 'ship' || isAircraft(ctx, t))) {
    front = Math.max(0, front - 1)
    support = Math.max(0, support - 1)
  }
  if (side.empireId !== 'kingdom') {
    const e = ctx.g.empires[side.empireId]
    if (t.cls === 'ship' && hasEffect(ctx, e.id, 'pharos')) {
      const pharos = Object.entries(ctx.g.areas).find(([, a]) => a.artefacts.some((mk) => mk.id === 'pharos' && mk.empireId === e.id))?.[0]
      if (pharos && inRangeFrom(ctx, e, pharos, [c.area])) {
        front++
        support++
      }
    }
    if (ctx.opts.artefactEffects && !hasEffect(ctx, e.id, 'renaissance') && !hasEffect(ctx, e.id, 'socialism')) {
      const religion = religionsOf(e)[0]
      for (const hw of ctx.g.holyWars) {
        if (hw.religion === religion && (hw.area === c.area || (m.neighbours.get(hw.area) ?? []).includes(c.area))) {
          front++
          support++
        }
      }
    }
  }
  // Conflict cards on this side (rules version 12): Cataphracts, Darkening the sun, Crossing the T, Trained Bands, Backbone.
  if (c.cards?.length) {
    const has = (effect: string) => conflictCard(c, effect, side)
    // The cost chart on the map lists elephants under cavalry (rules version 55, RULES.md AMBIG-80).
    if (has('cataphracts') && (t.cls === 'cavalry' || (ctx.g.printedEvents && t.cls === 'elephant'))) (front++, support++)
    if (has('darkeningTheSun') && t.cls === 'missile') (front++, support++)
    if (has('crossingTheT') && t.cls === 'ship') ((front += 2), support++)
    if (has('trainedBands') && t.cls === 'infantry') (front++, support++)
    if (has('backbone')) front++
  }
  if ((t.cls === 'infantry' || t.cls === 'missile') && isWater(m, c.area)) {
    front = halve(front)
    support = halve(support)
  }
  if (NO_FRONT_AGAINST_ELEPHANTS.includes(u.type) && otherCommitted.some((o) => UNIT_TYPE[o.type].cls === 'elephant')) front = 0
  // Kamikaze (c150) and Outflank (c64), rules version 12: doubled front and support.
  if (side.kamikaze || side.doubled?.includes(u.id)) {
    front *= 2
    support *= 2
  }
  return { front, support }
}

/**
 * A side's conflict total for the round, itemised for the combat log (06.036-06.040).
 * `sure`: for a conflict to come (`previewConflict`), which of the rules that hang on
 * what both sides commit are certain to apply; the others are left out. Once
 * the units are committed all of them are known, so it is left out.
 */
function breakdown(ctx: Ctx, c: Conflict, side: ConflictSide, other: ConflictSide, isDefender: boolean, sure?: SureRules): ConflictBreakdown {
  const g = ctx.g
  const m = ix(ctx)
  const mine = side.committed.map((id) => g.units[id]).filter(Boolean)
  const theirs = other.committed.map((id) => g.units[id]).filter(Boolean)
  const values = mine.map((u) => ({ id: u.id, type: u.type, set: u.set, ...modified(ctx, c, side, u, sure && !sure.elephants ? [] : theirs) }))
  // Front for half (rounded up) — the owner's line, or the best assignment — support for the rest (06.036).
  const inFront = new Set(side.front ?? bestFront(values))
  const ranked = [...values].sort((x, y) => y.front - y.support - (x.front - x.support))
  const sorted = [...ranked.filter((v) => inFront.has(v.id)), ...ranked.filter((v) => !inFront.has(v.id))]
  const allFoot = mine.every((u) => ['infantry', 'missile'].includes(UNIT_TYPE[u.type].cls))
  const allFast = theirs.length > 0 && theirs.every((u) => isAircraft(ctx, UNIT_TYPE[u.type]) || isCavalry(ctx, UNIT_TYPE[u.type]))
  const frontMul = (sure ? sure.halved : mine.length > 0 && allFoot && allFast) ? 0.5 : 1
  const units = sorted.map((v) => ({ type: v.type, set: v.set, front: v.front, support: v.support, ...(inFront.has(v.id) ? { role: 'front' as const, value: v.front * frontMul } : { role: 'support' as const, value: v.support }) }))
  const unitTotal = Math.floor(units.reduce((t, u) => t + u.value, 0) + 0.5)
  const cardValue = side.card !== null ? cardById(side.card).value : 0
  const modifiers: { label: string; value: number }[] = []
  const add = (label: string, value: number) => {
    if (value) modifiers.push({ label, value })
  }
  if (frontMul !== 1) modifiers.push({ label: 'front halved: foot units against only cavalry/aircraft', value: 0 })
  if (side.empireId !== 'kingdom') add('elite markers', g.empires[side.empireId].elites)
  const ahead = sideAge(ctx, side, other) - sideAge(ctx, other, side)
  if (ahead > 0) add(`${ahead} age${ahead > 1 ? 's' : ''} ahead`, ahead)
  if (other.conflictDisorder > 0 && values.length) {
    const bestFrontValue = Math.max(...values.map((v) => v.front))
    // Halved front values are halved here too (rules version 27, RULES.md AMBIG-39).
    const front = g.halvedDisorder && frontMul !== 1 ? halve(bestFrontValue) : bestFrontValue
    add('opponent’s conflict disorder', other.conflictDisorder * (front + Math.max(...values.map((v) => v.support))))
  }
  if (isDefender) {
    const def = m.area.get(c.area)!
    const step = g.step
    // A new empire's units rise where they fight: no movement brought them, and what is remembered is an earlier Manoeuvre's (rules version 45).
    const movement = step.kind === 'conflicts' && !(g.noStartInvasion && c.duringStart) ? g.moveMemory : null
    const crossed = movement ? crossingDefence(c.area, movement) : 0
    const invaded = movement?.invaded.includes(c.area) ?? false
    // Area cards (rules version 12): Amphibious Training, Sappers, Wrong Hill!, Stout Walls; Secret Valley on the attacker's Manoeuvre.
    const amphibious = conflictCard(c, 'amphibiousTraining')
    const sappers = conflictCard(c, 'sappers')
    const walls = conflictCard(c, 'stoutWalls') ? 2 : 1
    const valley = other.empireId !== 'kingdom' && actionEffect(ctx, g.empires[other.empireId], 'secretValley') && def.terrain && ['mountain', 'forest', 'jungle'].includes(effectiveTerrain(def.terrain, sideAge(ctx, side, other), g.climateCollapsed))
    if (def.terrain && !valley) add(`terrain (${def.terrain})${conflictCard(c, 'wrongHill') ? ' ×2 (Wrong Hill!)' : ''}`, terrainRow(def.terrain, sideAge(ctx, side, other), g.climateCollapsed).defence * (conflictCard(c, 'wrongHill') ? 2 : 1))
    if (crossed && !amphibious) add('river or crossing', crossed)
    if (fortified(ctx, c.area, side) && !sappers) add(walls > 1 ? 'fort ×2 (Stout Walls)' : 'fort', 2 * walls)
    // Special (Irish, c87): the attacker ignores the invasion modifier in some ages.
    const ignoresInvasion = other.empireId !== 'kingdom' && specialsOf(ctx, g.empires[other.empireId]).ignoreInvasion?.includes(sideAge(ctx, other, side))
    if (invaded && ignoresInvasion) modifiers.push({ label: 'invasion ignored (attacker’s special)', value: 0 })
    else if (invaded && !amphibious) add('invasion', 2)
    const siege = sure ? sure.siege : theirs.some((u) => UNIT_TYPE[u.type].siege)
    if (sappers) {
      if (g.areas[c.area].city) modifiers.push({ label: 'city ignored (Sappers)', value: 0 })
    } else if (!siege) add(walls > 1 ? 'city ×2 (Stout Walls)' : 'city', g.areas[c.area].city * walls)
    else if (g.areas[c.area].city) modifiers.push({ label: 'city ignored (siege unit)', value: 0 })
  }
  const total = cardValue + unitTotal + modifiers.reduce((t, x) => t + x.value, 0)
  // Troops still in the area that weren't committed this round (and weren't set aside earlier).
  const reserve = uncommitted(ctx, c, side)
    .filter((u) => !side.committed.includes(u.id))
    .map((u) => ({ type: u.type, set: u.set, front: statsOf(u).front, support: statsOf(u).support }))
  // Survivors committed in earlier rounds, set aside until everything has been committed (06.042, 06.044).
  const earlier = side.setAside
    .map((id) => g.units[id])
    .filter(Boolean)
    .map((u) => ({ type: u.type, set: u.set, front: statsOf(u).front, support: statsOf(u).support }))
  return { card: side.card, cardValue, units, unitTotal, modifiers, total, reserve, earlier }
}

/**
 * The front line that maximises a side's total (06.036): half the units,
 * rounded up — those that gain most by fighting in front rather than in
 * support. What the engine uses when a COMMIT names no front line, and what
 * the battle board offers as its starting line.
 */
export function bestFront(units: { id: UnitId; front: number; support: number }[]): UnitId[] {
  const halfUp = Math.ceil(units.length / 2)
  return [...units]
    .sort((a, b) => b.front - b.support - (a.front - a.support))
    .slice(0, halfUp)
    .map((u) => u.id)
}

/**
 * For the battle board: the total a player's side would make this round with
 * these units and this front line, as far as they can know it — their own
 * card, every modifier, but not which units the other side sends (still secret, so
 * a rule that hangs on them counts only when it applies whichever they are: foot
 * units at half front, the city lost to a siege unit; elephants are left out). Null
 * when the player has nothing to commit now. With no units: the card and what counts anyway.
 */
export function previewCommit(ctx: Ctx, player: PlayerId, unitIds: UnitId[], front?: UnitId[]): ConflictBreakdown | null {
  const c = ctx.g.step.kind === 'conflicts' ? ctx.g.step.conflict : null
  if (!c || c.sub !== 'commit') return null
  const which = !c.active.ready && c.active.player === player ? 'active' : !c.defender.ready && c.defender.player === player ? 'defender' : null
  if (!which) return null
  const side: ConflictSide = { ...c[which], committed: unitIds, front }
  const other: ConflictSide = { ...c[which === 'active' ? 'defender' : 'active'], committed: [] }
  const enemy = mayField(ctx, c, other)
  const allFoot = unitIds.length > 0 && unitIds.every((id) => isFoot(UNIT_TYPE[ctx.g.units[id].type]))
  return breakdown(ctx, c, side, other, which === 'defender', {
    halved: allFoot && surely(enemy, (t) => isCavalry(ctx, t) || isAircraft(ctx, t)),
    elephants: false,
    siege: surely(enemy, (t) => Boolean(t.siege)),
  })
}

/** What a side of the battle being fought may still commit: both armies are on the table, but Reinforcements (c90) may bring more. */
function mayField(ctx: Ctx, c: Conflict, side: ConflictSide): Fieldable {
  return { types: uncommitted(ctx, c, side).filter((u) => !u.aboard).map((u) => UNIT_TYPE[u.type]), hidden: conflictCard(c, 'reinforcements', side) }
}

/** One modifier a side has in the round whatever it commits (`standingModifiers`). `value` null: the amount hangs on the units sent, as the label says; 0: a rule the label tells in full. */
export interface StandingModifier {
  label: string
  value: number | null
  /** It is lost if the other side commits a siege unit, and it has one to commit. */
  siege?: boolean
}

/**
 * For the battle board (Lior, 30 Dec 2026: "Show the modifiers that are going
 * to be applied anyway, before choosing units"): what counts for a side this
 * round whichever units are sent — elites, a later age, the other side's
 * conflict disorder and, for the defender, the land, a crossing or landing, a
 * fort and its city. All of it is open to both players; the cards picked are not told here.
 */
export function standingModifiers(ctx: Ctx, c: Conflict, which: 'active' | 'defender'): StandingModifier[] {
  const bare = (side: ConflictSide): ConflictSide => ({ ...side, committed: [], card: null, front: undefined })
  const side = bare(c[which])
  const other = bare(c[which === 'active' ? 'defender' : 'active'])
  const [own, enemy] = [mayField(ctx, c, side), mayField(ctx, c, other)]
  const siegeUnit = (t: UnitType) => Boolean(t.siege)
  const halved = surely(own, isFoot) && surely(enemy, (t) => isCavalry(ctx, t) || isAircraft(ctx, t))
  const { modifiers } = breakdown(ctx, c, side, other, which === 'defender', { halved, elephants: false, siege: surely(enemy, siegeUnit) })
  const out: StandingModifier[] = modifiers.map((m) => (m.value && m.label.startsWith('city') && possibly(enemy, siegeUnit) ? { ...m, siege: true } : m))
  const n = other.conflictDisorder
  if (n > 0) out.push({ label: `opponent’s conflict disorder: its best front and best support${n > 1 ? `, ×${n}` : ''}`, value: null })
  return out
}

/**
 * What a side adds to every round whatever it sends in: elites, a later age
 * and, for the defender, the land, a river or landing and a fort; and its
 * city by itself, which counts for nothing against a siege unit (06.037).
 * All of it is open to both players. For the computer player, which thinks
 * rounds ahead (../ai/combat).
 */
export function standingBonus(ctx: Ctx, c: Conflict, which: 'active' | 'defender'): { bonus: number; city: number } {
  const bare = (side: ConflictSide): ConflictSide => ({ ...side, committed: [], card: null, front: undefined })
  const { modifiers, total } = breakdown(ctx, c, bare(c[which]), bare(c[which === 'active' ? 'defender' : 'active']), which === 'defender')
  const city = modifiers.find((x) => x.label.startsWith('city'))?.value ?? 0
  return { bonus: total - city, city }
}

/**
 * For the battle board: each of the player's units' front and support as they
 * would count in this conflict now (`modified`: terrain, specials, artefacts,
 * cards), not the counter's printed values, plus plain notes on the modifiers
 * a player may not expect. The other side's units are still secret, so the
 * elephant effect that hangs on them is left out (as in `previewCommit`).
 */
export function commitValues(ctx: Ctx, player: PlayerId, unitIds: UnitId[]): { values: Record<UnitId, { front: number; support: number }>; notes: string[] } | null {
  const c = ctx.g.step.kind === 'conflicts' ? ctx.g.step.conflict : null
  if (!c || c.sub !== 'commit') return null
  const which = !c.active.ready && c.active.player === player ? 'active' : !c.defender.ready && c.defender.player === player ? 'defender' : null
  if (!which) return null
  const side = c[which]
  const values: Record<UnitId, { front: number; support: number }> = {}
  for (const id of unitIds) {
    const u = ctx.g.units[id]
    if (u) values[id] = modified(ctx, c, side, u, [])
  }
  return { values, notes: valueNotes(ctx, c, side, unitIds) }
}

/** Plain notes on what the area does to these units' values (rough terrain, foot units at sea). */
function valueNotes(ctx: Ctx, c: Conflict, side: ConflictSide, unitIds: UnitId[]): string[] {
  const notes: string[] = []
  const terrain = ix(ctx).area.get(c.area)!.terrain
  const here = terrain ? effectiveTerrain(terrain, ownAge(ctx, c, side), ctx.g.climateCollapsed) : null
  const rough = (t?: UnitType) => t && (t.cls === 'ship' || isCavalry(ctx, t) || isAircraft(ctx, t))
  if (here && ROUGH_TERRAIN.includes(here) && unitIds.some((id) => rough(UNIT_TYPE[ctx.g.units[id]?.type]))) {
    notes.push(`Ships, cavalry and aircraft fight at −1 front and support in ${here} (Terrain Effects Chart, note 2).`)
  }
  if (isWater(ix(ctx), c.area) && unitIds.some((id) => ['infantry', 'missile'].includes(UNIT_TYPE[ctx.g.units[id]?.type]?.cls))) {
    notes.push('Infantry and missile units fight at half front and support at sea (option 14 Marines).')
  }
  return notes
}

/** One side of a conflict to come, as `previewConflict` knows it. */
export interface ConflictPreviewSide {
  who: EmpireId | 'kingdom'
  /** The units the viewer may see, all committed in the best front line, and every modifier known now; no card. */
  detail: ConflictBreakdown
  /** Counters in the stack the viewer can't see (counted, not in `detail`). */
  hidden: number
  /** With hidden units: the least and the most the side could total before its card, from what the viewer may know (./strengthRange.ts). */
  range: { low: number; high: number } | null
  leaders: Leader[]
  notes: string[]
  /** Rules that would change this side's numbers, depending on what is committed or hidden: told, never counted in `detail` or `range`. */
  reminders: string[]
}

/** The rules that hang on what both sides commit, for one side: foot units at half front, no front against elephants, the city lost to a siege unit. */
interface SureRules {
  halved: boolean
  elephants: boolean
  siege: boolean
}

/** What a side of a conflict to come could commit, as the viewer knows it: every kind of unit it may have there, and whether some are hidden. */
interface Fieldable {
  types: UnitType[]
  hidden: boolean
}

const NO_FRONT_AGAINST_ELEPHANTS = ['chariot', 'ltHorse', 'hsArcher']
const isFoot = (t: UnitType) => t.cls === 'infantry' || t.cls === 'missile'

/**
 * Whether a side is certain to commit such units and only those, or could
 * (Lior, 24 Dec 2026: count a rule only when it is certain, else remind of
 * it). A side commits at least one unit, of its choice (06.034), so it is
 * certain only when every unit it has there is known and fits.
 */
const surely = (x: Fieldable, fits: (t: UnitType) => boolean) => !x.hidden && x.types.length > 0 && x.types.every(fits)
const possibly = (x: Fieldable, fits: (t: UnitType) => boolean) => x.types.some(fits)

/**
 * For the move plan, a new empire's set-up build and the choice of which conflict to fight first: the first
 * round of the conflict the acting empire has (or would have, if its
 * movement or build ended with the game as it stands here, the planner's preview) in an
 * area, as far as the viewer may know it. Of another
 * player's stack that is its top counter and its height, whatever the state
 * holds; a kingdom's units are open to all (as `redact` in ../rules.ts has
 * it). The cards to be picked, conflict cards and what each side will really
 * commit are not known yet: a rule that hangs on the units committed counts
 * only when it applies whatever they are, and is a reminder otherwise. Null
 * when the empire meets nobody there. Changes nothing.
 */
export function previewConflict(ctx: Ctx, area: AreaId, viewer: PlayerId | null): { active: ConflictPreviewSide; defender: ConflictPreviewSide } | null {
  const step = ctx.g.step
  const setup = step.kind === 'setup' && step.stage === 'build'
  if (step.kind !== 'move' && !setup && !(step.kind === 'conflicts' && !step.conflict)) return null
  const e = ctx.g.empires[step.empireId]
  const who = defenderIn(ctx, area, e)
  if (!who || !unitsIn(ctx, area, e.id).length) return null
  const known = (x: Who): { ids: UnitId[]; hidden: number } => {
    if (x === 'kingdom' || ctx.g.empires[x]?.owner === viewer) return { ids: unitsIn(ctx, area, x).map((u) => u.id), hidden: 0 }
    const stack = stackOf(ctx.g, area, x)
    return { ids: stack.slice(0, 1).map((u) => u.id), hidden: Math.max(0, stack.length - 1) }
  }
  const [mine, theirs] = [known(e.id), known(who)]
  const active: ConflictSide = { ...newSide(e.id, e.owner), committed: mine.ids }
  const defender: ConflictSide = { ...newSide(who, e.owner), committed: theirs.ids }
  const c: Conflict = { area, round: 1, active, defender, sub: 'commit', prompt: 0, retreatAsked: { active: false, defender: false }, log: [], duringStart: setup || (step.kind === 'conflicts' && step.after === 'setup'), controllerBefore: ctx.g.areas[area].heldBy }
  // The state END_MOVEMENT would leave (./manoeuvre.ts endMovement; the end of a set-up build leaves the memory as it is): what the defence reads of the movement.
  const moved = (s: Extract<Ctx['g']['step'], { kind: 'move' }>) => ({ pass: s.pass, strategistOnly: s.strategistOnly, specialLeft: s.specialLeft, invaded: s.invaded, crossed: s.crossed, ...(s.crossedBy ? { crossedBy: s.crossedBy } : {}), startControl: s.startControl })
  const at: Ctx = {
    ...ctx,
    g: {
      ...ctx.g,
      step: { kind: 'conflicts', marker: step.marker, player: step.player, empireId: e.id, areas: [area], conflict: c, after: step.kind === 'conflicts' ? step.after : setup ? 'setup' : 'move' },
      moveMemory: step.kind === 'move' ? moved(step) : ctx.g.moveMemory,
    },
  }
  // The kinds of unit each side could commit: those seen, and those an empire could have hidden.
  const fieldable = (side: ConflictSide, hidden: number): Fieldable => {
    const types = side.committed.map((id) => UNIT_TYPE[ctx.g.units[id].type])
    if (!hidden || side.empireId === 'kingdom') return { types, hidden: hidden > 0 }
    const x = ctx.g.empires[side.empireId]
    const left = hiddenCounters(ctx, x)
    return { types: [...types, ...hiddenKinds(ctx, x, area).filter((t) => left(t.line) > 0)], hidden: true }
  }
  const field = { active: fieldable(active, mine.hidden), defender: fieldable(defender, theirs.hidden) }
  const siegeUnit = (t: UnitType) => Boolean(t.siege)
  const elephant = (t: UnitType) => t.cls === 'elephant'
  const isFast = (t: UnitType) => isCavalry(ctx, t) || isAircraft(ctx, t)
  const rules = (own: Fieldable, enemy: Fieldable): SureRules => ({
    // Foot units at sea fight beside the ship carrying them (06.049), never alone.
    halved: !isWater(ix(ctx), area) && surely(own, isFoot) && surely(enemy, isFast),
    elephants: surely(enemy, elephant),
    siege: surely(enemy, siegeUnit),
  })
  // What the side could total with its hidden units, each kind worth what it would count here.
  const range = (side: ConflictSide, other: ConflictSide, hidden: number, modifiers: number): { low: number; high: number } | null => {
    if (!hidden || side.empireId === 'kingdom') return null
    const x = ctx.g.empires[side.empireId]
    const enemies = surely(side === active ? field.defender : field.active, elephant) ? other.committed.map((id) => ctx.g.units[id]) : []
    const worth = (u: Unit): Candidate => ({ ...modified(at, c, side, u, enemies), line: UNIT_TYPE[u.type].line })
    const kinds = hiddenKinds(ctx, x, area).map((k) => worth({ id: '', empireId: x.id, type: k.id, set: k.cls === 'elephant' || k.cls === 'starwars' ? 'common' : x.counterSet, area, mp: 0 }))
    const r = strengthRange(side.committed.map((id) => worth(ctx.g.units[id])), kinds, hiddenCounters(ctx, x), hidden)
    return r && { low: r.low + modifiers, high: r.high + modifiers }
  }
  const view = (side: ConflictSide, other: ConflictSide, hidden: number): ConflictPreviewSide => {
    const own = side === active ? field.active : field.defender
    const enemy = side === active ? field.defender : field.active
    const sure = rules(own, enemy)
    const count = (halved: boolean) => breakdown(at, c, side, other, side === defender, { ...sure, halved })
    const whole = count(false)
    // What halving the front takes off when all of these units are committed.
    const lost = surely(own, isFoot) ? count(true).total - whole.total : 0
    // The reserve would list the units the viewer can't see: only their number is told.
    const detail = { ...whole, reserve: [] }
    if (sure.halved) {
      // Units at full front, then the halving as a line of its own, so the sum can be followed.
      detail.modifiers = [{ label: `front halved: foot units against only cavalry/aircraft${lost ? '' : ' (no change once rounded)'}`, value: lost }, ...whole.modifiers]
      detail.total += lost
    }
    const reminders: string[] = []
    if (!sure.halved && !isWater(ix(ctx), area) && possibly(own, isFoot) && possibly(enemy, isFast)) {
      const ifs = [...(surely(own, isFoot) ? [] : ['this side commits only infantry and missile units']), ...(surely(enemy, isFast) ? [] : ['the enemy commits only cavalry or aircraft'])]
      reminders.push(`Front halved${lost ? ` (−${-lost})` : ''} if ${ifs.join(' and ')}.`)
    }
    const shy = own.types.filter((t) => NO_FRONT_AGAINST_ELEPHANTS.includes(t.id))
    if (!sure.elephants && shy.length && possibly(enemy, elephant)) reminders.push('Chariots, light horse and horse archers have no front if the enemy commits an elephant.')
    const city = ctx.g.areas[area].city
    if (side === defender && city && !sure.siege && possibly(enemy, siegeUnit)) reminders.push(`City +${city} is lost if the attacker commits a siege unit.`)
    return {
      who: side.empireId,
      detail,
      hidden,
      range: range(side, other, hidden, detail.total - detail.cardValue - detail.unitTotal),
      leaders: side.empireId === 'kingdom' ? [] : leadersIn(ctx, area, side.empireId),
      notes: [
        ...valueNotes(at, c, side, side.committed),
        ...(side.committed.some((id) => UNIT_TYPE[ctx.g.units[id].type].cls === 'nuke') ? ['A nuke, once committed, destroys every unit here unless Star Wars meet it (06.045).'] : []),
      ],
      reminders,
    }
  }
  return { active: view(active, defender, mine.hidden), defender: view(defender, active, theirs.hidden) }
}

/** The stack standing in an area and what it is worth there (`areaStrength`). */
export interface AreaStrength {
  who: Who
  /** Counters under a top counter the viewer can't see through: with any, the strength is a range. */
  hidden: number
  /** What its units (elite markers included) come to in their best line; the two ends are the same when all are known. Null when hidden units leave nothing to go by. */
  units: { low: number; high: number } | null
  /** With none hidden: each unit's part in it, the front line first, and the elite markers'. */
  line: ConflictBreakdown['units']
  elites: number
  /** What standing there adds when it is attacked, whoever attacks: terrain, fort, city. */
  defence: { label: string; value: number }[]
}

/**
 * How strong the stack holding an area is there, for the Strength map (Lior,
 * 29 Dec 2026): the first round it would fight defending the area, by the same
 * sum as a battle (`breakdown`), without what hangs on the attacker (ages
 * ahead, a crossing, an invasion, what both commit) or on cards. Known to the
 * viewer as in `previewConflict`: of another player's stack only the top
 * counter and the height. `open`: the players whose stacks are shown in full,
 * the computer players of a room (Lior, 29 Dec 2026). Null where no unit
 * stands. Changes nothing.
 */
export function areaStrength(ctx: Ctx, area: AreaId, viewer: PlayerId | null, open: readonly PlayerId[] = []): AreaStrength | null {
  const present = presentIn(ctx, area)
  const held = ctx.g.areas[area]?.heldBy
  // A new conflict's area has two sides: the one holding it, else the bigger stack.
  const who = held && present.includes(held) ? held : present.sort((a, b) => unitsIn(ctx, area, b).length - unitsIn(ctx, area, a).length)[0]
  if (!who) return null
  const e = who === 'kingdom' ? null : ctx.g.empires[who]
  const stack = stackOf(ctx.g, area, who)
  // With what its ships carry: only for a stack the viewer may see in full. Another player's cargo shows nowhere, so not that there is any either.
  const all = !e || e.owner === viewer || open.includes(e.owner) ? unitsIn(ctx, area, who) : null
  // A redacted state holds no types to show, whoever's stack it is.
  const known = all !== null && (!e || e.owner === viewer || all.every((u) => u.type !== HIDDEN_UNIT))
  const seen = known ? all : stack.slice(0, 1)
  const hidden = known ? 0 : (all ?? stack).length - seen.length
  const defender: ConflictSide = { ...newSide(who, e?.owner ?? ''), committed: seen.map((u) => u.id) }
  // Nobody attacks: a kingdom's side with no units, which is of the defender's age and brings nothing.
  const active = newSide('kingdom', '')
  const c: Conflict = { area, round: 1, active, defender, sub: 'commit', prompt: 0, retreatAsked: { active: false, defender: false }, log: [], duringStart: false, controllerBefore: held ?? null }
  // The last Manoeuvre's crossings are over.
  const at: Ctx = { ...ctx, g: { ...ctx.g, moveMemory: null } }
  const b = breakdown(at, c, defender, active, true, { halved: false, elephants: false, siege: false })
  const elites = e?.elites ?? 0
  const defence = b.modifiers.filter((m) => m.label !== 'elite markers')
  let units: AreaStrength['units'] = { low: b.unitTotal + elites, high: b.unitTotal + elites }
  if (e && hidden) {
    const worth = (u: Unit): Candidate => ({ ...modified(at, c, defender, u, []), line: UNIT_TYPE[u.type].line })
    // Troops aboard ship fight at sea too, as marines (06.049): the kinds that could be aboard are those that could stand on land.
    const ashore = isWater(ix(ctx), area) && all?.some((u) => u.aboard) ? ctx.g.map.areas.find((a) => a.kind === 'land') : undefined
    const marines = ashore ? hiddenKinds(ctx, e, ashore.id).filter((k) => k.cls === 'infantry' || k.cls === 'missile') : []
    const kinds = [...hiddenKinds(ctx, e, area), ...marines].map((k) => worth({ id: '', empireId: e.id, type: k.id, set: k.cls === 'elephant' || k.cls === 'starwars' ? 'common' : e.counterSet, area, mp: 0 }))
    const r = strengthRange(seen.map(worth), kinds, hiddenCounters(ctx, e), hidden)
    units = r && { low: r.low + elites, high: r.high + elites }
  }
  return { who, hidden, units, line: hidden ? [] : b.units, elites, defence }
}

/** Two rivals' stacks on either side of a border (`borderBalance`). */
export interface BorderSide extends AreaStrength {
  area: AreaId
  /** Ages it is ahead of the other side. */
  ahead: number
  /** Its units, what defending its area adds, and the ages ahead; null when its units can't be told. */
  total: { low: number; high: number } | null
}

/**
 * How the stacks on the two sides of a border compare, for the Balance map
 * (Lior, 29 Dec 2026: "the border is colored based on the (rival) units on
 * both sides + (modifiers)"): each side's `areaStrength` with what its own
 * area gives a defender, and the ages it is ahead. A river or a crossing helps
 * whichever side is attacked, so it changes nothing between them. Null unless
 * two rivals' units face each other: empires of different players, or an empire
 * and a kingdom; and not two under a Peace treaty, who may not enter each
 * other's areas.
 */
export function borderBalance(ctx: Ctx, areas: [AreaId, AreaId], viewer: PlayerId | null, open: readonly PlayerId[] = [], strengthOf: (area: AreaId) => AreaStrength | null = (area) => areaStrength(ctx, area, viewer, open)): [BorderSide, BorderSide] | null {
  const [a, b] = areas.map(strengthOf)
  if (!a || !b || a.who === b.who) return null
  const [ea, eb] = [a, b].map((s) => (s.who === 'kingdom' ? null : ctx.g.empires[s.who]))
  if (ea && eb && ea.owner === eb.owner) return null
  if (ea && eb && ctx.opts.artefactEffects && ctx.g.peaceTreaties.some((t) => (t.a === ea.id && t.b === eb.id) || (t.a === eb.id && t.b === ea.id))) return null
  const lead = ea && eb ? ageOfEmpire(ea) - ageOfEmpire(eb) : 0
  const side = (s: AreaStrength, area: AreaId, ahead: number): BorderSide => {
    const plus = ahead + s.defence.reduce((sum, m) => sum + m.value, 0)
    return { ...s, area, ahead, total: s.units && { low: s.units.low + plus, high: s.units.high + plus } }
  }
  return [side(a, areas[0], Math.max(0, lead)), side(b, areas[1], Math.max(0, -lead))]
}

/** A fort, or the Great Wall's area and the land areas next to it (06.051). */
function fortified(ctx: Ctx, area: AreaId, side: ConflictSide): boolean {
  return fortifiedFor(ctx, area, side.empireId)
}

function sideKey(c: Conflict, side: ConflictSide): 'active' | 'defender' {
  return side === c.active ? 'active' : 'defender'
}

/** Cards that change a round's totals or how they are read: the result says what the round would have been without each. */
const TOTAL_CARDS = ['cataphracts', 'darkeningTheSun', 'crossingTheT', 'trainedBands', 'backbone', 'kamikaze', 'outflank', 'amphibiousTraining', 'sappers', 'wrongHill', 'stoutWalls', 'totalerKrieg', 'secretValley']

/** For each such card in play, this round's totals without it (the same units committed), on its record (engine/battleCards.ts). Called before any losses are taken. */
function recordWithout(ctx: Ctx, c: Conflict): void {
  for (const p of c.played ?? []) {
    if (p.cancelled || p.answers !== undefined || !p.effect || !TOTAL_CARDS.includes(p.effect)) continue
    p.without = [...(p.without ?? []), { round: c.round, ...roundWithout(ctx, c, p) }]
  }
}

function roundWithout(ctx: Ctx, c: Conflict, p: BattleCard): { active: number; defender: number; loser: 'active' | 'defender' | 'both' } {
  const strip = (key: 'active' | 'defender'): ConflictSide => {
    const side = c[key]
    if (p.side !== key) return side
    if (p.effect === 'kamikaze') return { ...side, kamikaze: undefined }
    if (p.effect !== 'outflank' || !side.doubled?.length) return side
    const own = (ids: UnitId[]) => ids.filter((id) => !side.doubled!.includes(id))
    return { ...side, committed: own(side.committed), front: side.front && own(side.front), doubled: undefined }
  }
  const active = strip('active')
  const defender = strip('defender')
  const without: Conflict = { ...c, active, defender, cards: c.cards?.filter((x) => x.effect !== p.effect || x.side !== p.side) }
  let cx = ctx
  if (p.effect === 'secretValley' && active.empireId !== 'kingdom') {
    const e = ctx.g.empires[active.empireId]
    cx = { ...ctx, g: { ...ctx.g, empires: { ...ctx.g.empires, [e.id]: { ...e, eventEffects: e.eventEffects?.filter((x) => x.effect !== 'secretValley') } } } }
  }
  const a = breakdown(cx, without, active, defender, false).total
  const d = breakdown(cx, without, defender, active, true).total
  const draw = a === d || (conflictCard(without, 'totalerKrieg') && Math.abs(a - d) === 1)
  return { active: a, defender: d, loser: draw ? 'both' : a < d ? 'active' : 'defender' }
}

function resolveRound(ctx: Ctx): void {
  const g = ctx.g
  const c = current(ctx)
  const a = c.active
  const d = c.defender
  // Nukes (06.045). Each one committed costs its player 7 glory, whichever goes off first (rules version 54).
  const nukesOf = (side: ConflictSide) => side.committed.filter((id) => UNIT_TYPE[g.units[id]?.type]?.cls === 'nuke')
  const pay = (side: ConflictSide) => {
    const n = nukesOf(side).length
    if (n && side.empireId !== 'kingdom') addGlory(ctx, g.empires[side.empireId].owner, -7 * n, 'committing a nuke')
  }
  if (g.printedCombat) for (const side of [a, d]) pay(side)
  for (const [side, other] of [[a, d], [d, a]] as const) {
    const nukes = nukesOf(side)
    if (!nukes.length) continue
    if (!g.printedCombat) pay(side)
    if (other.committed.some((id) => UNIT_TYPE[g.units[id]?.type]?.cls === 'starwars')) {
      if (g.printedCombat) {
        // A unit lost like any other; the rest of the line closes up.
        for (const id of nukes) loseUnit(ctx, side, id)
        delete side.front
      } else for (const id of nukes) removeUnit(ctx, id)
      side.committed = side.committed.filter((id) => !nukes.includes(id))
      power(ctx, 'starWars', { text: `Star Wars shoots down ${nukes.length === 1 ? 'the nuke' : `${nukes.length} nukes`} over ${ix(ctx).area.get(c.area)!.name}.`, empires: [other.empireId, side.empireId].filter((x): x is string => x !== 'kingdom'), areas: [c.area], data: { nukes: nukes.length } })
    } else {
      const owner = controller(ctx, c.area)
      for (const u of unitsIn(ctx, c.area)) {
        // Only the two sides' units; a third empire's stay (rules version 54).
        if (g.printedCombat && u.empireId !== a.empireId && u.empireId !== d.empireId) continue
        if (u.empireId === a.empireId) a.lost++
        else d.lost++
        removeUnit(ctx, u.id)
      }
      if (owner && owner !== 'kingdom') levelFalls(ctx, c, g.empires[owner], 1, 'nuclear devastation')
      chronicle(ctx, { kind: 'nuke', text: `${ix(ctx).area.get(c.area)!.name} is destroyed by a nuclear strike.`, areas: [c.area] })
      return endConflict(ctx)
    }
  }
  const lostBefore = { active: a.lostTypes?.length ?? 0, defender: d.lostTypes?.length ?? 0 }
  // Outflank (c64, rules version 12): pick a card (+1 tactician, +1 strategist there); units beyond it are lost, the rest fight doubled.
  for (const side of [a, d]) {
    if (!side.outflank?.length || side.empireId === 'kingdom') continue
    const ids = side.outflank.filter((id) => g.units[id]?.area === c.area && !side.committed.includes(id))
    delete side.outflank
    if (!ids.length) continue
    const pick = drawCheck(ctx)
    const bonus = (hasLeaderIn(ctx, side.empireId, 'tactician', c.area) ? 1 : 0) + (hasLeaderIn(ctx, side.empireId, 'strategist', c.area) ? 1 : 0)
    const keep = [...ids].sort((x, y) => statsOf(g.units[y]).front - statsOf(g.units[x]).front).slice(0, Math.max(0, pick + bonus))
    const gone = ids.filter((id) => !keep.includes(id))
    battleCardDid(c, 'outflank', sideKey(c, side), `Round ${c.round}: ${keep.length} of ${ids.length} held-back unit${ids.length > 1 ? 's' : ''} got round the flank${gone.length ? `, ${gone.length} lost` : ''}.`)
    say(ctx, `Outflank: the ${sideName(ctx, side)} pick ${pick}${bonus ? ` +${bonus}` : ''}; ${keep.length} of ${ids.length} unit${ids.length > 1 ? 's' : ''} get round the flank${gone.length ? `, ${gone.length} lost` : ''}.`)
    for (const id of gone) loseUnit(ctx, side, id)
    side.committed = [...side.committed, ...keep]
    side.doubled = keep
    if (side.front) side.front = [...side.front, ...keep.slice(0, Math.max(0, Math.ceil(side.committed.length / 2) - side.front.length))]
  }
  const ab = breakdown(ctx, c, a, d, false)
  const db = breakdown(ctx, c, d, a, true)
  a.total = ab.total
  d.total = db.total
  const round = {
    round: c.round,
    active: { card: ab.cardValue, units: a.committed.map((id) => g.units[id]?.type), total: a.total, tactician: a.tactician, detail: ab },
    defender: { card: db.cardValue, units: d.committed.map((id) => g.units[id]?.type), total: d.total, tactician: d.tactician, detail: db },
    loser: (a.total < d.total ? 'active' : d.total < a.total ? 'defender' : 'both') as 'active' | 'defender' | 'both',
  }
  // Totaler Krieg (c60, rules version 12): a round won by 1 is a tie; won by 2, the winner loses a unit too.
  const totaler = conflictCard(c, 'totalerKrieg')
  const margin = Math.abs(a.total - d.total)
  if (totaler && margin === 1) round.loser = 'both'
  recordWithout(ctx, c)
  c.log.push(round)
  g.table = g.table.filter((x) => x !== a.card && x !== d.card)
  if (a.card !== null) g.discard.push(a.card)
  if (d.card !== null) g.discard.push(d.card)
  say(ctx, `Round ${c.round} in ${ix(ctx).area.get(c.area)!.name}: cards revealed, ${sideName(ctx, a)} ${round.active.card} and ${sideName(ctx, d)} ${round.defender.card}; totals ${a.total} vs ${d.total}.`)
  if (ctx.opts.quickConflict) return quickOutcome(ctx, c)
  const losers = round.loser === 'both' ? [a, d].filter((s) => !s.tactician) : [round.loser === 'active' ? a : d]
  const lostThisRound = new Map<ConflictSide, string[]>(losers.map((s) => [s, s.committed.map((id) => g.units[id]?.type).filter(Boolean)]))
  let elephantLost: ConflictSide | null = null
  const elephantsLost = new Set<ConflictSide>()
  for (const side of losers) {
    for (const id of side.committed) {
      if (UNIT_TYPE[g.units[id]?.type]?.cls === 'elephant') {
        elephantLost = side
        elephantsLost.add(side)
      }
      loseUnit(ctx, side, id)
    }
    if (side.tactician && side.empireId !== 'kingdom') {
      loseTactician(ctx, c, side)
    }
    side.committed = []
  }
  if (totaler && margin === 2) totalerLoss(ctx, c, round.loser === 'active' ? d : a)
  loseKamikazes(ctx, c)
  for (const side of [a, d]) {
    side.setAside = [...side.setAside, ...side.committed.filter((id) => g.units[id])]
    side.committed = []
    side.tactician = false
  }
  if (round.loser !== 'both') {
    const win = round.loser === 'active' ? d : a
    const lose = round.loser === 'active' ? a : d
    treasonGain(ctx, c, win, lostThisRound.get(lose) ?? [])
  }
  c.lastLost = { active: (a.lostTypes ?? []).slice(lostBefore.active), defender: (d.lostTypes ?? []).slice(lostBefore.defender) }
  // Both sides lost one in a tie: both leave, nobody pursues, and the area is empty (rules version 54).
  if (g.printedCombat && elephantsLost.size === 2 && unitsIn(ctx, c.area, a.empireId).length && unitsIn(ctx, c.area, d.empireId).length) {
    doRetreat(ctx, c, a, d, {}, false)
    doRetreat(ctx, c, d, a, {}, false)
    return endConflict(ctx)
  }
  // 06.043: an elephant lost — the rest of its side retreats at once.
  if (elephantLost && unitsIn(ctx, c.area, elephantLost.empireId).length) {
    return retreatAndEnd(ctx, c, elephantLost, elephantLost === a ? d : a, {})
  }
  // Reserves Forward! (c20) may bring back a side's last units before the conflict is over (rules version 55, RULES.md AMBIG-80).
  if (g.printedEvents && oneSideGone(ctx, c) && conflictWindow(ctx, c, 'lastStand')) return
  nextRound(ctx, c)
}

function oneSideGone(ctx: Ctx, c: Conflict): boolean {
  return !unitsIn(ctx, c.area, c.active.empireId).length || !unitsIn(ctx, c.area, c.defender.empireId).length
}

/** The window as a side has lost its last units has closed: the conflict ends, or goes on with what Reserves Forward! brought back. */
export function resumeLastStand(ctx: Ctx): void {
  nextRound(ctx, current(ctx))
}

/** After a round's losses: the conflict is over when a side has nobody left, else another round starts. */
function nextRound(ctx: Ctx, c: Conflict): void {
  if (oneSideGone(ctx, c)) return endConflict(ctx)
  startOver(ctx, c)
  c.round += 1
  startRound(ctx)
}

/** 06.044: a side that has committed everything takes conflict disorder and starts over. The computer player asks it of a copy (ai/combat). */
export function startOver(ctx: Ctx, c: Conflict): void {
  for (const side of [c.active, c.defender]) {
    if (uncommitted(ctx, c, side).length === 0) {
      side.conflictDisorder += 1
      side.setAside = []
    }
  }
}

/** A side that lost the round loses the Tactician it committed. */
function loseTactician(ctx: Ctx, c: Conflict, side: ConflictSide): void {
  if (side.empireId === 'kingdom') return
  const t = leadersIn(ctx, c.area, side.empireId).find((l) => l.types.includes('tactician')) ?? (blitzkrieg(ctx, side.empireId) ? leadersIn(ctx, c.area, side.empireId)[0] : undefined)
  if (!t) return
  loseLeader(ctx, t.id, 'fell leading the charge')
}

/** Totaler Krieg (c60, rules version 12): the winner of a round won by 2 loses one of its committed units too, the weakest. */
function totalerLoss(ctx: Ctx, c: Conflict, winner: ConflictSide): void {
  const g = ctx.g
  const weakest = winner.committed.filter((id) => g.units[id]).sort((x, y) => statsOf(g.units[x]).front - statsOf(g.units[y]).front)[0]
  if (!weakest) return
  battleCardDid(c, 'totalerKrieg', undefined, `Round ${c.round}: won by 2, so the ${sideName(ctx, winner)} lost ${unitWords(ctx, [g.units[weakest].type], true)} too.`)
  loseUnit(ctx, winner, weakest)
  winner.committed = winner.committed.filter((id) => id !== weakest)
}

/** Kamikaze (c150, rules version 12): the kamikazes are lost whatever the result. */
function loseKamikazes(ctx: Ctx, c: Conflict): void {
  const g = ctx.g
  for (const side of [c.active, c.defender]) {
    if (!side.kamikaze) continue
    const ids = side.committed.filter((id) => g.units[id])
    if (ids.length) say(ctx, `The ${sideName(ctx, side)} kamikazes are lost (${unitWords(ctx, ids.map((id) => g.units[id].type), true)}).`)
    for (const id of ids) loseUnit(ctx, side, id)
    side.committed = []
  }
}

/** Treason! (c118, rules version 12): the round's winner adds a unit like one its opponent lost, the first type its pool still has. */
function treasonGain(ctx: Ctx, c: Conflict, win: ConflictSide, lost: string[]): void {
  if (win.empireId === 'kingdom' || !conflictCard(c, 'treason', win)) return
  const e = ctx.g.empires[win.empireId]
  const type = lost.find((t) => poolLeft(ctx, e, UNIT_TYPE[t].line) > 0)
  if (!type) return
  const id = newId(ctx, 'u')
  ctx.g.units[id] = { id, empireId: e.id, type, set: e.counterSet, area: c.area, mp: 0 }
  win.setAside = [...win.setAside, id]
  battleCardDid(c, 'treason', sideKey(c, win), `Round ${c.round}: they gained a ${UNIT_TYPE[type].name}.`)
  say(ctx, `Treason!: a ${UNIT_TYPE[type].name} goes over to the ${e.name}.`)
}

/**
 * Option 13 (06.048): one round, committed vs reserves. From rules version 25
 * (`GameData.exactCards`, RULES.md AMBIG-37) Totaler Krieg, Kamikaze and
 * Treason! count here as in a full conflict; before, they changed at most the
 * totals.
 */
function quickOutcome(ctx: Ctx, c: Conflict): void {
  const g = ctx.g
  const a = c.active
  const d = c.defender
  const weakest = (units: UnitId[]) => [...units].sort((x, y) => statsOf(g.units[x]).front - statsOf(g.units[y]).front)
  const lose = (side: ConflictSide, ids: UnitId[]) => {
    for (const id of ids) if (g.units[id]) loseUnit(ctx, side, id)
  }
  const reserves = (side: ConflictSide) => unitsIn(ctx, c.area, side.empireId).filter((u) => !side.committed.includes(u.id)).map((u) => u.id)
  // Totaler Krieg's tie by 1 is already in the round's result.
  if (a.total === d.total || (g.exactCards && c.log[c.log.length - 1].loser === 'both')) {
    if (!a.tactician) lose(a, a.committed)
    if (!d.tactician) lose(d, d.committed)
    if (g.exactCards) loseKamikazes(ctx, c)
    if (unitsIn(ctx, c.area, d.empireId).length && unitsIn(ctx, c.area, a.empireId).length) return retreatAndEnd(ctx, c, a, d, {})
    return endConflict(ctx)
  }
  const [win, loseSide] = a.total! > d.total! ? [a, d] : [d, a]
  const lostBefore = loseSide.lostTypes?.length ?? 0
  const cardLosses = () => {
    if (!g.exactCards) return
    if (conflictCard(c, 'totalerKrieg') && win.total! - loseSide.total! === 2) totalerLoss(ctx, c, win)
    loseKamikazes(ctx, c)
    treasonGain(ctx, c, win, (loseSide.lostTypes ?? []).slice(lostBefore))
  }
  if (win.total! >= 3 * loseSide.total!) {
    lose(loseSide, unitsIn(ctx, c.area, loseSide.empireId).map((u) => u.id))
    cardLosses()
    return endConflict(ctx)
  }
  const winnerReserves = reserves(win).length
  lose(loseSide, loseSide.committed)
  if (g.printedCombat && loseSide.tactician) loseTactician(ctx, c, loseSide)
  const winLoss = halve(Math.min(win.committed.length, loseSide.committed.length))
  lose(win, weakest(win.committed).slice(0, winLoss))
  const left = unitsIn(ctx, c.area, loseSide.empireId).map((u) => u.id)
  // With Pursuit both kinds of losses are added up before the retreating player takes them (rules version 54).
  if (g.printedCombat && ctx.opts.pursuit && loseSide.empireId !== 'kingdom') c.reserveLosses = halve(winnerReserves)
  else lose(loseSide, weakest(left).slice(0, halve(winnerReserves)))
  cardLosses()
  // The winner's last units were lost to the cards: whoever is left holds the area.
  if (g.exactCards && !unitsIn(ctx, c.area, win.empireId).length) return endConflict(ctx)
  if (unitsIn(ctx, c.area, loseSide.empireId).length && loseSide.empireId !== 'kingdom') return retreatAndEnd(ctx, c, loseSide, win, {})
  if (loseSide.empireId === 'kingdom') lose(loseSide, unitsIn(ctx, c.area, 'kingdom').map((u) => u.id))
  endConflict(ctx)
}

// ---------------------------------------------------------------- end of conflict

/** The two sides' picked cards still on the table go to the discard pile. */
function discardConflictCards(ctx: Ctx, c: Conflict): void {
  const g = ctx.g
  for (const { card } of [c.active, c.defender]) {
    if (card === null || !g.table.includes(card)) continue
    g.table = g.table.filter((x) => x !== card)
    g.discard.push(card)
  }
}

/**
 * A player has left the game, their empires gone, while another player's
 * conflicts are being resolved (engine/leave.ts). A conflict against one of
 * those empires is over without a battle; a side they ran for a kingdom, or
 * for the active player's own empire, passes to the next in line.
 */
export function leaveConflicts(ctx: Ctx, player: PlayerId): void {
  const g = ctx.g
  const step = g.step
  if (step.kind !== 'conflicts') return
  const c = step.conflict
  if (!c) return nextConflict(ctx)
  const who = c.defender.empireId
  if (who === 'kingdom' || g.empires[who]) {
    if (c.defender.player === player) c.defender.player = sidePlayer(ctx, who, c.area, g.empires[step.empireId])
    return
  }
  discardConflictCards(ctx, c)
  closePrompt(ctx, c.prompt)
  delete g.window
  step.conflict = null
  nextConflict(ctx)
}

function endConflict(ctx: Ctx): void {
  const g = ctx.g
  const step = g.step
  if (step.kind !== 'conflicts' || !step.conflict) return
  const c = step.conflict
  const m = ix(ctx)
  const name = m.area.get(c.area)!.name
  closePrompt(ctx, c.prompt)
  // A nuke ends the conflict before the round's cards are compared: they are discarded too (rules version 24).
  if (g.tidyEnds) discardConflictCards(ctx, c)
  // Elite check (06.058).
  for (const side of [c.active, c.defender]) {
    if (side.empireId === 'kingdom') continue
    const e = g.empires[side.empireId]
    if (!e || e.elites === 0 || side.lost < 2) continue
    const card = drawCard(ctx)
    const value = card === null ? 0 : cardById(card).value
    if (card !== null) g.discard.push(card)
    if (value < side.lost) {
      e.elites -= 1
      chronicle(ctx, { kind: 'eliteLost', text: `The ${e.name} lose an elite marker in the battle of ${name} (picked ${value}, lost ${side.lost} units, 06.058).`, players: [e.owner], empires: [e.id], areas: [c.area], data: { pick: value, lost: side.lost, left: e.elites } })
    }
  }
  const aLeft = unitsIn(ctx, c.area, c.active.empireId).length
  const dLeft = unitsIn(ctx, c.area, c.defender.empireId).length
  const before = c.controllerBefore
  let after: Who | null = null
  if (aLeft && !dLeft) after = c.active.empireId
  else if (dLeft && !aLeft) after = c.defender.empireId
  else if (aLeft && dLeft) after = before ?? c.defender.empireId
  // Veni! Vidi! Vici! (c130, rules version 12): cities the empire liberates this action are neither reduced nor disordered.
  const veni = after && after !== 'kingdom' && after !== before && g.areas[c.area].city > 0 && actionEffect(ctx, g.empires[after], 'veniVidiVici')
  const winnerName = after ? (after === 'kingdom' ? 'the kingdom' : g.empires[after]?.name) : null
  chronicle(ctx, {
    kind: 'battle',
    text: `Battle of ${name}: ${sideName(ctx, c.active)} against ${sideName(ctx, c.defender).replace('The kingdom', 'a neutral kingdom')} — ${after === null ? 'both armies destroyed' : `${winnerName} hold the field`} (losses ${c.active.lost} and ${c.defender.lost}).`,
    empires: [c.active.empireId, c.defender.empireId].filter((x) => x !== 'kingdom') as EmpireId[],
    areas: [c.area],
    data: { rounds: c.log, ...(c.played ? { cards: c.played } : {}), ...(c.startUnits ? { units: unitFates(ctx, c.startUnits) } : {}), losses: { active: c.active.lost, defender: c.defender.lost }, sides: { active: sideName(ctx, c.active), defender: sideName(ctx, c.defender) }, winner: after === null ? null : after === c.active.empireId ? 'active' : 'defender' },
  })
  const battle = g.chronicle[g.chronicle.length - 1]
  const there = { city: g.areas[c.area].city, fort: g.areas[c.area].fort, artefacts: g.areas[c.area].artefacts.map((x) => x.id) }
  // The disorder the fighting leaves comes after the battle, and names it (Lior, 11 Dec 2026: the battle is its cause).
  if (c.active.lost > 0 && c.defender.lost > 0 && after && !veni) disorder(ctx, c.area, `the battle of ${name}`)
  const liberated = after && after !== before ? changeControl(ctx, c, before, after) : null
  g.areas[c.area].heldBy = after
  if (liberated) liberationGlory(ctx, liberated)
  if (g.printedCombat) plunder(ctx, c, after)
  if (c.sack && after && after !== 'kingdom') askArtefact(ctx, { kind: 'sack', player: g.empires[after].owner, empireId: after, area: c.area })
  if (after && after !== 'kingdom') replaceLostEnemy(ctx, c, after)
  if (g.moreSpecials) conflictWon(ctx, c, aLeft > 0 && !dLeft ? c.active : dLeft > 0 && !aLeft ? c.defender : null)
  const changed = [...(c.aftermath ?? []), ...areaLosses(ctx, c.area, there)]
  battle.data = { ...battle.data, through: g.chronicle[g.chronicle.length - 1].seq, ...(changed.length ? { after: changed } : {}) }
  step.conflict = null
  step.areas = step.areas.filter((a) => a !== c.area)
  // More empires still in the area? Fight the next one.
  if (unitsIn(ctx, c.area, step.empireId).length && presentIn(ctx, c.area).length > 1) step.areas.unshift(c.area)
  endOfAction(ctx)
  nextConflict(ctx)
}

/** An empire's progress falls through a battle: told in the battle's result too (view/battleCards.ts battleAftermath), since no chronicle event does. */
function levelFalls(ctx: Ctx, c: Conflict, e: Empire, by: number, why: string): void {
  const before = e.level
  setLevel(ctx, e, before - by, why)
  const fell = before - e.level
  if (fell > 0) c.aftermath = [...(c.aftermath ?? []), `The ${e.name} fall back ${fell} progress level${fell === 1 ? '' : 's'} to ${e.level} (${why}).`]
}

/** What a battle did to the area itself, for its result: the city, the fort and the artefacts it had before. A record only. */
function areaLosses(ctx: Ctx, area: AreaId, before: { city: number; fort: boolean; artefacts: string[] }): string[] {
  const st = ctx.g.areas[area]
  const name = areaName(ctx, area)
  const gone = before.artefacts.filter((id) => !st.artefacts.some((x) => x.id === id)).map((id) => ARTEFACT_BY_ID[id]?.name ?? id)
  return [
    ...(st.city < before.city ? [st.city ? `The city in ${name} falls from ${before.city} to ${st.city}.` : `The city in ${name} is destroyed.`] : []),
    ...(before.fort && !st.fort ? [`The fort in ${name} is destroyed.`] : []),
    ...(gone.length ? [`Artefacts lost in ${name}: ${list(gone)}.`] : []),
  ]
}

/**
 * What losing a conflict does to a treasury beyond a capital taken (rules
 * version 54, 06.063): a capital the battle leaves empty, both armies destroyed
 * or both in retreat, takes its empire's money with it, to nobody; and an empire without a capital that loses both
 * the conflict and a leader in it loses all its money, half to the empire that
 * now controls the area. A leader left without an army is lost with it.
 */
function plunder(ctx: Ctx, c: Conflict, after: Who | null): void {
  const g = ctx.g
  const name = areaName(ctx, c.area)
  if (!after) {
    const e = Object.values(g.empires).find((x) => x.capital === c.area)
    if (!e) return
    e.money = 0
    chronicle(ctx, { kind: 'capitalFalls', text: `${name}, capital of the ${e.name}, lies empty after the battle; its treasury is lost.`, empires: [e.id], areas: [c.area] })
    return
  }
  const side = after === c.active.empireId ? c.defender : c.active
  if (side.empireId === 'kingdom' || unitsIn(ctx, c.area, side.empireId).length) return
  const e = g.empires[side.empireId]
  // Its capital was just taken: that has been paid for (changeControl).
  if (!e || e.capital || e.money === 0 || !c.startLeaders?.[sideKey(c, side)].some((id) => !g.leaders[id])) return
  const money = e.money
  e.money = 0
  const w = after === 'kingdom' ? null : g.empires[after]
  if (w) addMoney(w, halve(money))
  chronicle(ctx, { kind: 'treasuryLost', text: `The ${e.name}, without a capital, lose their treasury with their leader in ${name}${w ? `; half of it goes to the ${w.name}` : ''}.`, empires: [e.id, ...(w ? [w.id] : [])], areas: [c.area], data: { money } })
}

/**
 * Specials (Assyrians, Toltecs: c6, c10): the winner of a conflict replaces one
 * enemy unit lost in it with one of its own, of a type it could build. The
 * rules leave the choice to the winner; the engine takes the costliest
 * (then strongest) such unit (AMBIG-17).
 */
export function replaceLostEnemy(ctx: Ctx, c: Conflict, winnerId: EmpireId): void {
  const g = ctx.g
  const w = g.empires[winnerId]
  const loser = c.active.empireId === winnerId ? c.defender : c.active
  if (!w || !specialsOf(ctx, w).replaceLostEnemy || unitsIn(ctx, c.area, loser.empireId).length) return
  const types = [...new Set(loser.lostTypes ?? [])].map((id) => UNIT_TYPE[id]).filter((t) => t && mayBuildType(ctx, w, t) === null)
  const best = types.sort((a, b) => UNIT_COST[b.cls] - UNIT_COST[a.cls] || b.level - a.level)[0]
  if (!best) return
  placeFreeUnit(ctx, w, best.id, c.area)
  power(ctx, 'replaceLostEnemy', { text: `The ${w.name} take a captured ${best.name} into their ranks in ${ix(ctx).area.get(c.area)!.name}.`, empires: [w.id], areas: [c.area], data: { unitType: best.id } })
}

/**
 * A conflict won — the winner holds the area and the loser has no units left
 * there (rules version 8): immediate glory per land conflict won against
 * another player (Steppe Nomads, Spartans: c19, c112) and per conflict won in
 * a sea or ocean area (Pirate State, c98), and the Pirate State's prize: one
 * of the loser's lost ships, or 3 money (COMMIT's `prize`; by default a ship
 * when one it could build was lost, AMBIG-17).
 */
export function conflictWon(ctx: Ctx, c: Conflict, win: ConflictSide | null): void {
  if (!win || win.empireId === 'kingdom') return
  const g = ctx.g
  const w = g.empires[win.empireId]
  if (!w) return
  const lose = win === c.active ? c.defender : c.active
  const m = ix(ctx)
  const land = isLand(m, c.area)
  const otherPlayer = lose.empireId !== 'kingdom' && (g.empires[lose.empireId] ?? g.fallen.find((x) => x.id === lose.empireId))?.owner !== w.owner
  if (land && otherPlayer) immediateGlory(ctx, w, 'landConflictWon')
  if (land) return
  immediateGlory(ctx, w, 'seaConflictWon')
  const prize = specialsOf(ctx, w).prize
  if (!prize) return
  const ships = [...new Set(lose.lostTypes ?? [])].map((id) => UNIT_TYPE[id]).filter((t) => t && t.cls === 'ship' && mayBuildType(ctx, w, t) === null)
  const ship = c.prize === 'money' ? undefined : ships.sort((a, b) => UNIT_COST[b.cls] - UNIT_COST[a.cls] || b.level - a.level)[0]
  const name = m.area.get(c.area)!.name
  if (ship) {
    placeFreeUnit(ctx, w, ship.id, c.area)
    power(ctx, 'prizeShip', { text: `The ${w.name} take a ${ship.name} as a prize in ${name}.`, empires: [w.id], areas: [c.area], data: { unitType: ship.id } })
  } else {
    addMoney(w, prize.money)
    power(ctx, 'prizeMoney', { text: `The ${w.name} take ${prize.money} money in prizes in ${name}.`, empires: [w.id], areas: [c.area], data: { money: prize.money } })
  }
}

/** What a change of control did, for the immediate glory that follows it once the area has its new controller. */
export interface Liberation {
  winner: Empire
  loser: Empire
  land: boolean
  /** The city's value before the liberation reduced it (0 = no city). */
  city: number
  /** The loser's progress level and age before the liberation's own effects lowered them. */
  levelBefore: number
  ageBefore: number
  winnerLevel: number
}

/**
 * Immediate glory for liberating an area from another empire (13.001; CE
 * boxes from rules version 8): per land from a more advanced empire (Celts,
 * Goths, Sea People…), per land and city from a more advanced empire of
 * another player (Mongols), the last area of another player's empire
 * (Aryans), and a city's value, doubled when the liberation drops its empire
 * an age (Huns). "More advanced" compares progress levels before the
 * liberation's own effects (AMBIG-17).
 */
export function liberationGlory(ctx: Ctx, l: Liberation): void {
  const { winner, loser, land, city } = l
  if (!ctx.g.empires[winner.id]) return
  const advanced = l.levelBefore > l.winnerLevel
  const otherPlayer = loser.owner !== winner.owner
  if (land && advanced) immediateGlory(ctx, winner, 'liberateLandAdvanced')
  if (otherPlayer && advanced && land) immediateGlory(ctx, winner, 'liberateLandAdvancedOther')
  if (otherPlayer && advanced && city > 0) immediateGlory(ctx, winner, 'liberateCityAdvancedOther')
  if (otherPlayer && city > 0) immediateGlory(ctx, winner, 'liberateCityValue', city * (ageOfEmpire(loser) < l.ageBefore ? 2 : 1))
  if (otherPlayer && areasOf(ctx, loser.id).length === 0) immediateGlory(ctx, winner, 'liberateLastArea')
}

/** A unit from the empire's pool, placed for free (specials). */
function placeFreeUnit(ctx: Ctx, e: Empire, typeId: string, area: AreaId): void {
  const id = newId(ctx, 'u')
  ctx.g.units[id] = { id, empireId: e.id, type: typeId, set: e.counterSet, area, mp: 0 }
  arrived(ctx.g, id)
}

/** The best infantry the empire may build now, if its pool has one. */
function bestInfantry(ctx: Ctx, e: Empire): string | null {
  return UNIT_TYPES.filter((t) => t.cls === 'infantry' && mayBuildType(ctx, e, t) === null).sort((a, b) => b.level - a.level)[0]?.id ?? null
}

/**
 * Specials that fire when an empire liberates an area from another (06.061):
 * the loser's progress falls (per land, per city, once per turn or action;
 * some only from a more advanced empire, or in some ages), a free infantry
 * (Mamluks, Ottomans), or Rome's elite marker at the end of the action.
 */
export function liberationSpecials(ctx: Ctx, c: Conflict, winner: Empire, loser: Empire, land: boolean, hadCity: boolean): void {
  const g = ctx.g
  const sp = specialsOf(ctx, winner)
  const age = ageOfEmpire(winner)
  const step = g.step
  const marker = step.kind === 'conflicts' ? step.marker : ''
  const p = sp.liberationPenalty
  if (p && (!p.moreAdvanced || loser.level > winner.level) && (!p.ages || p.ages.includes(age))) {
    let fall = 0
    if (p.per === 'land' && land) fall = 1
    else if (p.per === 'city' && land && hadCity) fall = 1
    else if (p.per === 'turn' && land && claimSpecialOnce(winner, `liberation:t${g.turn}:${loser.id}`)) fall = 1
    else if (p.per === 'action' && !c.duringStart && claimSpecialOnce(winner, `liberation:${marker}:${loser.id}`)) fall = 1
    if (fall) levelFalls(ctx, c, loser, fall, `liberated by the ${winner.name}`)
  }
  const inf = sp.liberationInfantry
  if (inf && land) {
    const theirs = religionsOf(loser)
    const mine = religionsOf(winner)
    const otherFaith = inf.cityOfOtherReligion && hadCity && theirs.length > 0 && theirs[0] !== mine[0]
    const fromFaith = inf.fromReligion && theirs.includes(inf.fromReligion) && (!inf.beforeAge || age < inf.beforeAge)
    const type = otherFaith || fromFaith ? bestInfantry(ctx, winner) : null
    if (type) {
      placeFreeUnit(ctx, winner, type, c.area)
      power(ctx, 'freeInfantry', { text: `The ${winner.name} gain a free ${UNIT_TYPE[type].name} in ${ix(ctx).area.get(c.area)!.name}${otherFaith ? ', taking a city of another faith' : ''}.`, empires: [winner.id], areas: [c.area], data: { unitType: type } })
    }
  }
  if (sp.elitesFromLiberation && land && !c.duringStart && loser.owner !== winner.owner) claimSpecialOnce(winner, `eliteFromLiberation:${marker}`)
}

/** The unit Guerillas takes from an area: the weakest, a ship with cargo only where there is nothing else. */
function guerillasVictim(ctx: Ctx, e: Empire, area: AreaId): Unit | undefined {
  const carries = (u: Unit) => Number(Boolean(ctx.g.guerillasEverywhere) && Object.values(ctx.g.units).some((x) => x.aboard === u.id))
  return unitsIn(ctx, area, e.id).sort((x, y) => carries(x) - carries(y) || statsOf(x).front - statsOf(y).front)[0]
}

/**
 * The units an empire that marches is sure to lose to an event already in play
 * once the areas it has come to are its own, as its units stand now: what a
 * march costs is known before it is made (../ai/plans.ts). An event that takes
 * units for marching belongs here as well.
 */
export function marchToll(ctx: Ctx, e: Empire): Unit[] {
  const { step } = ctx.g
  if (step.kind !== 'move' || !actionEffect(ctx, e, 'guerillas')) return []
  const come = new Set(Object.values(ctx.g.units).filter((u) => u.empireId === e.id && !step.startControl.includes(u.area)).map((u) => u.area))
  return [...come].flatMap((area) => {
    const holder = ctx.g.areas[area]?.heldBy
    // Before rules version 63 only land taken from another empire counts.
    if (!ctx.g.guerillasEverywhere && (!holder || holder === 'kingdom' || holder === e.id)) return []
    return guerillasVictim(ctx, e, area) ?? []
  })
}

/**
 * Guerillas (c149): an empire it was played on loses its weakest unit in each
 * of these areas, just liberated; a ship with cargo only where it has nothing
 * else. Called as a battle is won, and by endMovement (./manoeuvre.ts) for the
 * areas taken without one. Returns what it told.
 */
export function guerillasStrike(ctx: Ctx, e: Empire, areas: AreaId[]): string[] {
  if (!areas.length || !actionEffect(ctx, e, 'guerillas')) return []
  const lines: string[] = []
  for (const area of areas) {
    const weakest = guerillasVictim(ctx, e, area)
    if (!weakest) continue
    removeUnit(ctx, weakest.id)
    const lost = ctx.g.guerillasEverywhere ? unitWords(ctx, [weakest.type]) : `a ${UNIT_TYPE[weakest.type].name}`
    lines.push(`Guerillas: the ${e.name} lose ${lost} in ${areaName(ctx, area)}.`)
  }
  for (const line of lines) say(ctx, line)
  if (ctx.g.guerillasEverywhere) laterDid(ctx, 'Guerillas:', lines)
  return lines
}

/** Control changes hands (06.061-06.072). Returns what was liberated from another empire, for its immediate glory. */
function changeControl(ctx: Ctx, c: Conflict, before: Who | null, after: Who): Liberation | null {
  const g = ctx.g
  const m = ix(ctx)
  const st = g.areas[c.area]
  const area = c.area
  const land = isLand(m, area)
  const winner = after === 'kingdom' ? null : g.empires[after]
  const loser = before && before !== 'kingdom' ? g.empires[before] : null
  const hadCity = st.city > 0
  const liberation: Liberation | null = winner && loser && winner.id !== loser.id ? { winner, loser, land, city: st.city, levelBefore: loser.level, ageBefore: ageOfEmpire(loser), winnerLevel: winner.level } : null
  if (winner) {
    if (st.city > 0) immediateGlory(ctx, winner, 'liberateCity')
    if (land && before) immediateGlory(ctx, winner, 'takeArea')
  }
  // Capital lost (06.063): all saved money lost, half to the new controller.
  if (loser && loser.capital === area) {
    const money = loser.money
    loser.money = 0
    loser.capital = null
    if (winner) addMoney(winner, g.printedCombat ? halve(money) : Math.floor(money / 2))
    chronicle(ctx, { kind: 'capitalFalls', text: `${m.area.get(area)!.name}, capital of the ${loser.name}, falls${winner ? ` to the ${winner.name}` : ''}; its treasury is plundered.`, empires: [loser.id, ...(winner ? [winner.id] : [])], areas: [area] })
  }
  if (st.capitalOf) st.capitalOf = null
  const builder = winner ? hasLeaderIn(ctx, winner.id, 'builder', area) || actionEffect(ctx, winner, 'veniVidiVici') : false
  if (winner && isBarbarian(ctx, winner) && st.city > 0 && c.duringStart) st.city = 0
  else if (!builder) st.city = previousCityValue(st.city)
  // Barbarians may destroy a city instead (06.062, rules version 54); one already gone is no question.
  const sack = Boolean(g.printedCombat && winner && isBarbarian(ctx, winner) && st.city > 0)
  // Artefacts and fort go (06.061); a Great Temple and a canal stay (option 16).
  // Conservator (c46, rules version 12): the liberator keeps them all, now its own.
  const conserve = winner && actionEffect(ctx, winner, 'conservator')
  if (conserve) for (const mk of st.artefacts) mk.empireId = winner.id
  // The Golden Age (c161) there is the liberator's too, where it was the loser's (rules version 55, RULES.md AMBIG-80).
  if (g.printedEvents && conserve && loser && g.goldenAge?.area === area && g.goldenAge.empireId === loser.id) g.goldenAge.empireId = winner.id
  st.artefacts = st.artefacts.filter((mk) => {
    if (conserve) return true
    if (ctx.opts.artefactEffects && (mk.id === 'greatTemple' || mk.id === 'greatCanal') && winner) {
      mk.empireId = winner.id
      return true
    }
    return false
  })
  if (!conserve) st.fort = false
  // A temple stays and is now the liberator's (rules version 17, `GameData.templesStay`).
  if (ctx.g.templesStay && winner && st.temple) st.temple = { ...st.temple, empireId: winner.id }
  // Guerillas (c149, rules version 12): the winner removes one of its units in each area it liberates this action.
  // From rules version 63 an area won from a neutral kingdom is liberated too (RULES.md AMBIG-240).
  if (winner && (loser ? winner.id !== loser.id : g.guerillasEverywhere)) c.aftermath = [...(c.aftermath ?? []), ...guerillasStrike(ctx, winner, [area])]
  c.sack = sack
  if (loser) loser.lostAreaTurn = winner && winner.owner !== loser.owner ? g.turn : loser.lostAreaTurn
  if (winner && loser && winner.id !== loser.id) liberationSpecials(ctx, c, winner, loser, land, hadCity)
  if (!winner || !land) return liberation
  const fromEmpire = loser
  // Democracy penalty (06.069).
  if (fromEmpire && hasEffect(ctx, winner.id, 'democracy') && !winner.defendedAgainst.some((x) => x.empireId === fromEmpire.id && x.turn >= g.turn - 1)) empireGlory(ctx, winner, -1, 'a democracy conquers')
  // Islam (06.070).
  if (fromEmpire && (g.printedArtefacts ? religionPenalty(ctx, winner.id, 'islam') : hasEffect(ctx, winner.id, 'islam'))) {
    // Under Religious strife the penalty stays and the power doesn't (rules version 46).
    if (religionsOf(fromEmpire)[0] === 'islam') empireGlory(ctx, winner, -1, 'conquering fellow Muslims')
    else if (hasEffect(ctx, winner.id, 'islam')) empireGlory(ctx, winner, 1, 'Islam spreads')
  }
  const printed = printedArtefacts(ctx)
  // Confucian conquest (06.068): the conqueror adopts Confucianism or the area is disordered; before rules version 46 it always kept its faith.
  if (printed) {
    if (fromEmpire && hasEffect(ctx, fromEmpire.id, 'confucianism')) confucianConquest(ctx, winner, area)
  } else if (fromEmpire && hasEffect(ctx, fromEmpire.id, 'confucianism') && !religionsOf(winner).includes('confucianism')) disorder(ctx, area, 'Confucian unrest')
  // Christianity penalty (06.067): a Christian empire losing a fertile area disorders its capital.
  if (fromEmpire && m.area.get(area)!.terrain === 'fertile' && religionPenalty(ctx, fromEmpire.id, 'christianity')) {
    if (printed) askArtefact(ctx, { kind: 'penance', player: fromEmpire.owner, empireId: fromEmpire.id })
    const target = printed ? undefined : fromEmpire.capital && !g.areas[fromEmpire.capital].disordered ? fromEmpire.capital : areasOf(ctx, fromEmpire.id).find((a) => g.areas[a].city > 0 && !g.areas[a].disordered) ?? areasOf(ctx, fromEmpire.id).find((a) => !g.areas[a].disordered)
    if (target) disorder(ctx, target, 'Christian penance for lost lands')
  }
  // Buddhism (06.066): the liberated Buddhist disorders an area of the liberator within its Range.
  if (printed) {
    const step = g.step as { marker?: string | null }
    if (fromEmpire && step.marker && !c.duringStart && hasEffect(ctx, fromEmpire.id, 'buddhism')) wrongBuddhists(ctx, step.marker, fromEmpire.id)
  } else if (fromEmpire && hasEffect(ctx, fromEmpire.id, 'buddhism') && !hasEffect(ctx, winner.id, 'hinduism')) {
    const target = areasOf(ctx, winner.id).find((a) => isLand(m, a) && !g.areas[a].disordered && areasOf(ctx, fromEmpire.id).some((own) => inRangeFrom(ctx, fromEmpire, own, [a])))
    if (target) disorder(ctx, target, 'Buddhist resistance')
  }
  // Option 12 (06.065): the liberator may destroy a temple there.
  askAboutTemple(ctx, (g.step as { marker?: string | null }).marker ?? '', winner, area)
  // Defender of the faith & holy war (06.071-06.072).
  if (ctx.opts.artefactEffects) {
    const great = greatTempleOf(ctx, area)
    const sites: string[] = [...siteReligions(m.area.get(area)!), ...(great ? [great] : [])]
    const wRel = religionsOf(winner)[0]
    for (const e of Object.values(g.empires)) {
      if (!e.defenderOfFaith) continue
      const lastArea = fromEmpire && areasOf(ctx, fromEmpire.id).length === 0
      if (e.id === winner.id && fromEmpire && religionsOf(fromEmpire)[0] !== e.defenderOfFaith && (sites.includes(e.defenderOfFaith) || lastArea)) empireGlory(ctx, e, 1, 'Defender of the faith liberates')
      if (fromEmpire && wRel !== e.defenderOfFaith && (sites.includes(e.defenderOfFaith) || (lastArea && religionsOf(fromEmpire)[0] === e.defenderOfFaith))) empireGlory(ctx, e, -1, 'the faith suffers a loss')
      if (fromEmpire && fromEmpire.id === e.id && sites.includes(e.defenderOfFaith)) discardDefender(ctx, e)
    }
    const hw = g.holyWars.find((h) => h.area === area)
    if (hw && wRel === hw.religion) {
      let glory = 1
      if (st.city > 0) glory++
      if (sites.includes(hw.religion)) glory++
      empireGlory(ctx, winner, Math.min(3, glory), 'holy war liberation')
      g.holyWars = g.holyWars.filter((h) => h !== hw)
      winner.holyWarOnCard = hw.religion
    }
    // The new owner may destroy a canal or a Great Temple rather than keep it (rules version 46); Conservator (c46) keeps it.
    if (printed && !conserve) for (const mk of st.artefacts) if (mk.id === 'greatCanal' || mk.id === 'greatTemple') askArtefact(ctx, { kind: 'monument', player: winner.owner, empireId: winner.id, area, artefact: mk.id })
    // A Great Temple whose religion has fewer than 2 empires is discarded (13.019) — checked at harvest.
  }
  return liberation
}

function nextConflict(ctx: Ctx): void {
  const g = ctx.g
  const step = g.step
  if (step.kind !== 'conflicts') return
  if (step.conflict) return
  // Drop areas whose conflict has dissolved.
  step.areas = step.areas.filter((a) => unitsIn(ctx, a, step.empireId).length > 0 && presentIn(ctx, a).length > 1)
  if (step.areas.length === 1) return beginConflict(ctx, step.areas[0])
  if (step.areas.length > 1) return
  // All resolved.
  if (step.after === 'setup') return afterStartConflicts(ctx, step.marker, step.player, step.empireId, true)
  afterConflicts(ctx, step.marker, step.player, step.empireId)
}

/** Each side's units in a battle: who lived (still on the map, wherever they retreated to) and who fell (unit histories). */
function unitFates(ctx: Ctx, start: { active: string[]; defender: string[] }): Record<'active' | 'defender', { lived: string[]; fell: string[] }> {
  const fate = (ids: string[]) => ({ lived: ids.filter((id) => ctx.g.units[id]), fell: ids.filter((id) => !ctx.g.units[id]) })
  return { active: fate(start.active), defender: fate(start.defender) }
}
