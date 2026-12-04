// 1. Start empire (03.001-03.022).
//
//   flip (non-empire marker) → START_EMPIRE (card, counter set) → set-up:
//   progress marker, money, convert, build initial units (BUILD into start
//   areas, SETUP_LEADER for a named leader, BUILD_FORT to fortify) →
//   END_ACTION → conflicts in start areas → capital (SETUP_CAPITAL when
//   there's a choice) → free forts → special manoeuvres → done.

import { ARTEFACT_BY_ID, ARTEFACTS } from '../data/artefacts.ts'
import { cardById } from '../data/cards/index.ts'
import { ageOf, firstLevelOf } from '../data/progress.ts'
import { counterSetId, parseCounterSet, SHADES } from '../data/units.ts'
import type { ActionMarker, AreaId, Card, Empire, PlayerId } from '../types.ts'
import { chronicle, fail, newId, playerName, say, type Ctx } from './context.ts'
import { startConflicts } from './conflict.ts'
import { startSpecialManoeuvre } from './manoeuvre.ts'
import { capitalValue } from './production.ts'
import { ageOfEmpire, cardOf, controller, distance, gameAge, isBarbarian, ix, leadersIn, mostAdvancedLevel, presentIn, takeFromHand, unitsIn } from './query.ts'
import { finishMarker } from './turn.ts'
import { discardEmpire } from './upkeep.ts'

export function beginStart(ctx: Ctx, marker: ActionMarker): void {
  ctx.g.step = { kind: 'startEmpire', marker: marker.id, player: marker.owner }
}

/** The age a card would start in now, or why it can't start (03.004-03.006, Option 1). */
export function startAge(ctx: Ctx, card: Card): { age: number; level: number } | { problem: string } {
  const g = ctx.g
  const e = card.empire
  const m = ix(ctx)
  const missing = e.starts.filter((a) => !m.area.has(a))
  if (missing.length || e.starts.length === 0) return { problem: `${e.name}' start areas aren't on this map.` }
  const top = mostAdvancedLevel(ctx)
  if (top === null) {
    const age = Math.min(...e.ages)
    if (!Number.isFinite(age)) return { problem: `${e.name} have no unconditional starting age.` }
    const neverStarted = g.fallen.length === 0
    if (ctx.opts.totalHistory && neverStarted && age !== 1) return { problem: 'The first empire of the game must start in age 1 (Option 1).' }
    const level = e.setup > 0 ? firstLevelOf(age) + e.setup : firstLevelOf(age)
    return { age: ageOf(level), level }
  }
  const age = gameAge(ctx)
  const names = Object.values(g.empires).map((x) => x.name)
  const conditional = (e.conditionalAges ?? []).some((c) => c.ages.includes(age) && (c.ifEmpireOnMap ?? []).every((n) => names.includes(n)) && (c.ifEmpireNotOnMap ?? []).every((n) => !names.includes(n)))
  if (!e.ages.includes(age) && !conditional) return { problem: `${e.name} can't start in age ${age} (ages ${e.ages.join(', ')}).` }
  const level = Math.max(1, top + e.setup)
  return { age: ageOf(level), level }
}

/** Counter sets not used by an empire in play (03.002). */
export function freeCounterSets(ctx: Ctx): string[] {
  const used = new Set(Object.values(ctx.g.empires).map((e) => e.counterSet))
  const out: string[] = []
  for (const p of Object.values(ctx.g.players)) void p
  const colours = [...new Set(Object.values(ctx.g.players).map((p) => p.colour).filter((c): c is string => !!c))]
  void colours
  for (const colour of allColours(ctx)) for (const shade of SHADES) if (!used.has(counterSetId(colour, shade))) out.push(counterSetId(colour, shade))
  return out
}

function allColours(ctx: Ctx): string[] {
  return ['red', 'blue', 'green', 'yellow', 'purple', 'brown', 'white'].slice(0, ctx.opts.colours)
}

/** Sets a player may choose: their dedicated colour if any is free (03.007), else any free set not dedicated to someone else. */
export function allowedCounterSets(ctx: Ctx, player: PlayerId): string[] {
  const free = freeCounterSets(ctx)
  const mine = ctx.g.players[player].colour
  const dedicated = free.filter((s) => parseCounterSet(s).colour === mine)
  if (dedicated.length) return dedicated
  const others = new Set(Object.values(ctx.g.players).map((p) => p.colour).filter(Boolean))
  return free.filter((s) => !others.has(parseCounterSet(s).colour))
}

export function startEmpire(ctx: Ctx, player: PlayerId, cardId: number, counterSet: string): void {
  const g = ctx.g
  const step = g.step
  if (step.kind !== 'startEmpire' || step.player !== player) fail('You are not starting an empire now.')
  if (!g.players[player].hand.includes(cardId)) fail('That card is not in your hand.')
  const card = cardById(cardId)
  const when = startAge(ctx, card)
  if ('problem' in when) fail(when.problem)
  if (!allowedCounterSets(ctx, player).includes(counterSet)) fail('That counter set is not available to you (03.002, 03.007).')
  const firstEmpireOfGame = Object.keys(g.empires).length === 0
  takeFromHand(ctx, player, cardId)
  const id = newId(ctx, 'e')
  const c = card.empire
  const e: Empire = {
    id,
    cardId,
    owner: player,
    counterSet,
    name: c.name,
    level: when.level,
    money: c.money + (c.moneyPerAge ?? 0) * when.age,
    capital: null,
    homeland: null,
    elites: c.elites ?? 0,
    cardArtefacts: [],
    plusGo: 0,
    plusGoUsedTurn: 0,
    noCavalry: Boolean(c.noCavalry),
    noShips: Boolean(c.noShips),
    usedWildTurn: 0,
    tradedTurn: 0,
    startedTurn: g.turn,
    startAge: when.age,
    lostAreaTurn: 0,
    defendedAgainst: [],
    renouncedReligions: [],
    passed49At: null,
  }
  g.empires[id] = e
  chronicle(ctx, { kind: 'empireRises', text: `${playerName(ctx, player)} raises the ${c.name} in ${c.starts.map((a) => ix(ctx).area.get(a)!.name).join(', ')}, in age ${when.age}.`, players: [player], empires: [id], areas: c.starts, data: { card: cardId, level: when.level } })
  if (firstEmpireOfGame && ctx.opts.artefactEffects) placeLateStartBlueMarkers(ctx, when.age)
  if (c.convert) convertStartAreas(ctx, e)
  g.step = { kind: 'setup', marker: step.marker, player, empireId: id, stage: 'build' }
}

/** 03.022: blue artefacts whose first age is already past go on the leftmost space of their next age. */
function placeLateStartBlueMarkers(ctx: Ctx, age: number): void {
  for (const a of ARTEFACTS) {
    if (a.colour !== 'blue' || !a.ages) continue
    const first = Math.min(...a.ages)
    if (first < age && ctx.g.blueMarkers[a.id] === undefined) ctx.g.blueMarkers[a.id] = firstLevelOf(first + 1)
  }
}

/** 03.014: convert other empires' units (and their fort, city, artefacts, temples, unnamed leaders) in the start areas. */
function convertStartAreas(ctx: Ctx, e: Empire): void {
  const g = ctx.g
  const barbarian = isBarbarian(e)
  for (const area of cardOf(e).empire.starts) {
    const others = unitsIn(ctx, area).filter((u) => u.empireId !== e.id)
    if (!others.length) continue
    const from = new Set(others.map((u) => u.empireId))
    for (const u of others) {
      u.empireId = e.id
      u.set = e.counterSet
    }
    const st = g.areas[area]
    st.heldBy = e.id
    if (barbarian) {
      st.fort = false
      st.city = 0
    }
    if (st.capitalOf && st.capitalOf !== e.id) {
      const old = g.empires[st.capitalOf]
      if (old) old.capital = null
      st.capitalOf = null
    }
    for (const mk of st.artefacts) mk.empireId = e.id
    if (st.temple) st.temple = { ...st.temple, empireId: e.id }
    for (const l of leadersIn(ctx, area)) {
      if (l.empireId === e.id) continue
      if (!l.named) l.empireId = e.id
      else {
        // Named leaders move to the nearest area of their empire.
        const home = g.empires[l.empireId]
        const targets = new Set(Object.keys(g.areas).filter((a) => controller(ctx, a) === l.empireId))
        const nearest = [...targets].sort((a, b) => distance(ctx, home, area, new Set([a]), 99) - distance(ctx, home, area, new Set([b]), 99))[0]
        if (nearest) l.area = nearest
        else delete g.leaders[l.id]
      }
    }
    say(ctx, `${e.name} convert ${ix(ctx).area.get(area)!.name}${from.size ? '' : ''}.`)
  }
  for (const id of Object.keys(g.empires)) {
    const x = g.empires[id]
    if (x.id !== e.id && !Object.values(g.units).some((u) => u.empireId === x.id)) discardEmpire(ctx, x, `absorbed by the ${e.name}`)
  }
}

/** Optional named leader at set-up (03.011). */
export function setupLeader(ctx: Ctx, player: PlayerId, name: string, area: AreaId): void {
  const g = ctx.g
  const step = g.step
  if (step.kind !== 'setup' || step.player !== player || step.stage !== 'build') fail('You can’t set up a leader now.')
  const e = g.empires[step.empireId]
  if (Object.values(g.leaders).some((l) => l.empireId === e.id)) fail('Only one named leader at set-up.')
  const named = cardOf(e).empire.namedLeaders?.find((l) => l.name === name && l.age === ageOfEmpire(e))
  if (!named) fail(`${name} is not available to ${e.name} in age ${ageOfEmpire(e)}.`)
  if (g.namedUsed.includes(name)) fail(`${name} has already appeared in this game.`)
  if (!cardOf(e).empire.starts.includes(area)) fail('Set the leader up in a start area.')
  const id = newId(ctx, 'l')
  g.leaders[id] = { id, counter: name, name, types: named.types, named: true, empireId: e.id, area }
  g.namedUsed.push(name)
  chronicle(ctx, { kind: 'leaderRises', text: `${name} leads the ${e.name}.`, empires: [e.id], areas: [area], data: { leader: name, types: named.types } })
}

/** END_ACTION during set-up. */
export function finishSetupStage(ctx: Ctx, player: PlayerId): void {
  const g = ctx.g
  const step = g.step
  if (step.kind !== 'setup' || step.player !== player) fail('You are not setting up an empire.')
  const e = g.empires[step.empireId]
  if (!e) return finishMarker(ctx, g.markers.find((m) => m.id === step.marker)!)
  if (step.stage === 'build') {
    // Leaders placed without units are lost; areas contested go to conflict (03.015).
    const contested = cardOf(e).empire.starts.filter((a) => presentIn(ctx, a).includes(e.id) && presentIn(ctx, a).length > 1)
    if (contested.length) return startConflicts(ctx, step.marker, player, e, contested, 'setup')
    return afterStartConflicts(ctx, step.marker, player, e.id)
  }
  if (step.stage === 'capital') fail('Choose where to put the capital (SETUP_CAPITAL).')
}

/** After conflicts in start areas: capital, homeland, free forts, special manoeuvres. */
export function afterStartConflicts(ctx: Ctx, markerId: string, player: PlayerId, empireId: string): void {
  const g = ctx.g
  const e = g.empires[empireId]
  const marker = g.markers.find((m) => m.id === markerId)!
  if (!e) return finishMarker(ctx, marker)
  const held = cardOf(e).empire.starts.filter((a) => controller(ctx, a) === e.id)
  if (held.length === 0) {
    // Nothing held: the empire is wiped out at the end of the action.
    return finishMarker(ctx, marker)
  }
  if (held.length === 1) {
    placeCapital(ctx, e, held[0])
    return afterCapital(ctx, markerId, player, e)
  }
  g.step = { kind: 'setup', marker: markerId, player, empireId, stage: 'capital' }
}

export function setupCapital(ctx: Ctx, player: PlayerId, area: AreaId): void {
  const g = ctx.g
  const step = g.step
  if (step.kind !== 'setup' || step.player !== player || step.stage !== 'capital') fail('You aren’t placing a capital now.')
  const e = g.empires[step.empireId]
  if (!cardOf(e).empire.starts.includes(area) || controller(ctx, area) !== e.id) fail('Put the capital in a start area you hold.')
  placeCapital(ctx, e, area)
  afterCapital(ctx, step.marker, player, e)
}

/** 03.016-03.017: a capital (non-Barbarian) replacing any city; it is also the homeland. Barbarians name a homeland. */
function placeCapital(ctx: Ctx, e: Empire, area: AreaId): void {
  const g = ctx.g
  e.homeland = area
  if (isBarbarian(e)) {
    say(ctx, `${e.name} are Barbarians: no capital; their homeland is ${ix(ctx).area.get(area)!.name}.`)
    return
  }
  const value = capitalValue(ctx, e, area)
  g.areas[area].city = value
  g.areas[area].capitalOf = e.id
  e.capital = area
  say(ctx, `${e.name} found their capital in ${ix(ctx).area.get(area)!.name} (value ${value}).`)
}

function afterCapital(ctx: Ctx, markerId: string, player: PlayerId, e: Empire): void {
  const g = ctx.g
  const card = cardOf(e).empire
  // Free forts (03.019) — placed in start areas without one, in card order.
  let free = card.freeForts ?? 0
  for (const a of card.starts) {
    if (free <= 0) break
    if (controller(ctx, a) === e.id && !g.areas[a].fort) {
      g.areas[a].fort = true
      free--
    }
  }
  if ((card.specialManoeuvres ?? 0) > 0) return startSpecialManoeuvre(ctx, markerId, player, e, card.specialManoeuvres!)
  finishMarker(ctx, g.markers.find((m) => m.id === markerId)!)
}

export function artefactLabel(id: string): string {
  return ARTEFACT_BY_ID[id]?.name ?? id
}
