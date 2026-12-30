// CE card events (rules version 7, `GameData.cardEvents`): what an event does
// when its player plays it at one of their OWN moments — their empire's
// Civilise (08.002), their Destiny, their empire's Start empire set-up or
// Production. The user chose (2026-12-06) to leave every other timing for
// later: cancels ("Cancel X. Alternatively, …" — only the alternative is
// played here), reactions to other players' plays, and events timed for
// Harvest glory, Free progress, marker placement, Trade or conflict. The
// deferred cards and why are listed in data/cards/ce/events.ts. The events
// that needed more engine work (rules version 9) are in ./cardEventsMore.ts.
//
// Each event is one entry of CE_EVENT_EFFECTS, keyed by the family id the
// card table (data/cards/ce/events.ts) gives each card. An entry says at
// which own moments it may be played (`at`), runs the effect (`run`), and,
// where the card leaves a second choice to the player, lists the legal
// choices (`choices`) — the PLAY_EVENT action carries the one taken.
//
// "Pick a card" checks draw from the deck through drawCheck (08.004), so
// replay stays deterministic. Where a card says "you remove …" or "your
// choice" without naming which, the engine takes the harshest legal choice
// (costliest units, highest cities) — RULES.md AMBIG-19 lists these readings.

import { ARTEFACT_BY_ID } from '../data/artefacts.ts'
import { maxCityValue, nextCityValue, UNIT_COST } from '../data/progress.ts'
import { OIL_INCOME } from '../data/terrain.ts'
import { cardById } from '../data/cards/index.ts'
import { UNIT_TYPES } from '../data/units.ts'
import type { AreaId, Empire, EmpireId, EventMomentName, PlayerId, Unit } from '../types.ts'
import { areaName, chronicle, fail, halve, list, newId, playerName, say, unitsLost, type Ctx } from './context.ts'
import { isLand, isWater } from './map.ts'
import { incomeOf, maintenanceCost } from './production.ts'
import {
  addGlory,
  addMoney,
  ageOfEmpire,
  areasOf,
  arrived,
  controller,
  disorder,
  drawCheck,
  eventLeaders,
  hasEffect,
  hasLeaderIn,
  ix,
  landAreasOf,
  leadersIn,
  mayBuildType,
  mostAdvancedLevel,
  removeUnit,
  setLevel,
  UNIT_TYPE,
  unitsIn,
  unitsOf,
} from './query.ts'

/** The moments an event may be played at: own moments, and the windows of rules version 12 (engine/windows.ts). */
export type EventMoment = EventMomentName

export interface CeEventPlay {
  player: PlayerId
  cardId: number
  target?: string
  choice?: string
  moment: EventMoment
  /** The empire whose action it is (the civilising, producing or setting-up empire), if any. */
  acting: Empire | null
  /** The marker of the action being played in. */
  marker: string | null
  /** It was played earlier and waited for the others' answers: whether this is its moment was settled then, by the rules of then (engine/rulesUpdates.ts). */
  answered?: boolean
  /** The card that went to the discard pile for it, when that isn't `cardId`: the Infiltration that plays the event on an empire's card. */
  played?: number
  /** Efficient Mines raises this mine (rules version 55). */
  richer?: boolean
}

export interface EventChoice {
  id: string
  label: string
  /** The choice is an empire and then a sum of its money (Currency Crisis): any whole number from 0 to `max`, played as `prefix` + the sum. `id` is the one for `max`. */
  sum?: { prefix: string; empire: EmpireId; saved: number; max: number }
}

/** The sum a choice names, when it is one this offer allows, else null. */
export function chosenSum(offer: EventChoice, choice: string | undefined): number | null {
  if (!offer.sum || !choice?.startsWith(offer.sum.prefix)) return null
  const raw = choice.slice(offer.sum.prefix.length)
  return /^(0|[1-9]\d*)$/.test(raw) && Number(raw) <= offer.sum.max ? Number(raw) : null
}

export interface CeEventEffect {
  at: EventMoment[]
  /** A card of the start of a Production or Destiny (`at`: 'productionStart', 'destinyStart') that its own player may also play while planning that action (rules version 32, RULES.md AMBIG-44). Not those that would change what came before the plan, such as Drought and the income. */
  inPlan?: boolean
  /** The effect draws from the deck (a card pick, or a disorder that Just rule / Confucianism may check): the table can't preview it, so it isn't planned ahead. */
  random?: boolean
  /** The choices the player has for this target; empty or absent = none to make. */
  choices?: (ctx: Ctx, play: CeEventPlay) => EventChoice[]
  /** Playing it opens a step of its own (Maestro's leader to place, Gods' Favourite's cards): a plan sends what it has so far with it, as with `random`. */
  sends?: boolean
  /** The player takes up to this many of the choices at once (New World's areas): `choice` is their ids joined by `|`. Absent = exactly one. */
  pick?: number
  run: (ctx: Ctx, play: CeEventPlay) => void
  /** Whether the player could play it at this window at all (rules version 12): a card that needs something to have happened (a leader lost, a card drawn) isn't asked about otherwise. Absent = always. */
  can?: (ctx: Ctx, player: PlayerId, moment: EventMoment, acting?: Empire | null) => boolean
  /** A card of the start of a Manoeuvre that only helps the empire moving: from rules version 40 no other player is asked for it (RULES.md AMBIG-50). */
  forMover?: boolean
  /** It only helps the empire whose land it is played on: the computer player doesn't try it on others'. */
  helpsHolder?: boolean
  /** A card played on a trade before its cards are revealed (rules version 62, RULES.md AMBIG-220): the two sides play it while choosing the card they put up, so the window before that doesn't ask them. */
  onTrade?: boolean
}

// ---------------------------------------------------------------- helpers

/**
 * How an event refuses a target of the wrong kind. The view asks the rules
 * about every possible target (view/eventTargets.ts), so it reads these to
 * stop asking about areas once an event has said it goes on an empire.
 */
export const WRONG_TARGET = {
  empire: 'Play this event on an empire.',
  player: 'Play this event on a player.',
  area: 'Play this event on an area.',
  heldArea: 'Play this event on an area an empire controls.',
} as const

export function targetEmpire(ctx: Ctx, play: CeEventPlay): Empire {
  const e = ctx.g.empires[play.target ?? '']
  if (!e) fail(WRONG_TARGET.empire)
  return e
}

export function targetPlayer(ctx: Ctx, play: CeEventPlay): PlayerId {
  const p = play.target ?? ''
  if (!ctx.g.players[p]) fail(WRONG_TARGET.player)
  return p
}

/** The empire controlling an area (not neutral), or a failure. */
export function areaEmpire(ctx: Ctx, area: AreaId): Empire {
  const c = controller(ctx, area)
  if (c === null || c === 'kingdom') fail(WRONG_TARGET.heldArea)
  return ctx.g.empires[c]
}

export function targetArea(ctx: Ctx, play: CeEventPlay): AreaId {
  const a = play.target ?? ''
  if (!ix(ctx).area.has(a)) fail(WRONG_TARGET.area)
  return a
}

/** Only on the empire whose action it is (Production / Start empire events in your own action). */
export function ownActing(play: CeEventPlay, e: Empire): void {
  if (!play.acting || play.acting.id !== e.id) fail('Play this on the empire taking this action.')
}

/** Only on one of the player's own empires (events whose benefit the empire's owner decides, AMBIG-19). */
export function ownEmpire(ctx: Ctx, play: CeEventPlay, e: Empire): void {
  if (e.owner !== play.player) fail(`Play this on one of your own empires (${ctx.names[e.owner] ?? e.owner} would decide for theirs).`)
}

/** "Pick a card and subtract the number of leaders that empire has" (08.004). */
export function pickLessLeaders(ctx: Ctx, e: Empire, min: number | null): { pick: number; total: number } {
  const pick = drawCheck(ctx)
  const raw = pick - eventLeaders(ctx, e.id)
  return { pick, total: min === null ? raw : Math.max(min, raw) }
}

/** "2 leaders". */
export const leadersWord = (n: number): string => `${n} leader${n === 1 ? '' : 's'}`

/** "Hopeh, Shansi and Honan", by the areas' names. */
export function areaList(ctx: Ctx, areas: AreaId[], note?: (a: AreaId) => string | number): string {
  return list(areas.map((a) => `${areaName(ctx, a)}${note ? ` (${note(a)})` : ''}`))
}

/** An event that reaches as many areas as its total: which it struck, and which it could have reached with a higher one (Lior, 23 Dec 2026: "it's not clear which other areas could have been affected"). */
export function sayReach(ctx: Ctx, what: string, reach: AreaId[], total: number): void {
  const rest = reach.slice(total)
  say(ctx, `Struck by ${what}: ${areaList(ctx, reach.slice(0, total))}. ${rest.length ? `A higher total could also have reached ${areaList(ctx, rest)}.` : 'There was nowhere else it could reach.'}`)
}

export const cost = (u: Unit) => UNIT_COST[UNIT_TYPE[u.type]?.cls ?? 'infantry'] ?? 0
/** Costliest first; `airFirst` puts aircraft ahead (Tsunami, Hurricane at sea). */
export function harshest(units: Unit[], airFirst = false): Unit[] {
  return [...units].sort((a, b) => {
    if (airFirst) {
      const d = Number(UNIT_TYPE[b.type]?.cls === 'aircraft') - Number(UNIT_TYPE[a.type]?.cls === 'aircraft')
      if (d) return d
    }
    return cost(b) - cost(a) || a.id.localeCompare(b.id)
  })
}

export function lose(ctx: Ctx, units: Unit[], why: string): void {
  const byEmpire = new Map<EmpireId | 'kingdom', Unit[]>()
  for (const u of units) byEmpire.set(u.empireId, [...(byEmpire.get(u.empireId) ?? []), u])
  for (const [empireId, list] of byEmpire) {
    unitsLost(ctx, { empireId, area: [...new Set(list.map((u) => u.area))], types: list.map((u) => u.type), why, inPlainView: true })
    for (const u of list) removeUnit(ctx, u.id)
  }
}

export function terrainOf(ctx: Ctx, area: AreaId): string | undefined {
  return ix(ctx).area.get(area)?.terrain
}

export function nonNeutral(ctx: Ctx, area: AreaId): boolean {
  const c = controller(ctx, area)
  return c !== null && c !== 'kingdom'
}

/** Areas next to `area` (sorted by id, so the engine's choice is stable). */
export function neighbours(ctx: Ctx, area: AreaId): AreaId[] {
  return [...(ix(ctx).neighbours.get(area) ?? [])].sort()
}

/** Reduce a city one level (7 → 5 → 3 → 1 → none), and say so: nothing else tells it (Lior, 24 Dec 2026: "the full effects of earthquake are not mentioned: reduced cities and lost progress"). */
function reduceCity(ctx: Ctx, area: AreaId): void {
  const st = ctx.g.areas[area]
  const before = st.city
  if (before <= 0) return say(ctx, `${areaName(ctx, area)} has no city to reduce.`)
  // "Cities in a builder's area never get reduced (e.g., events…)" (Leader Types; rules version 55, RULES.md AMBIG-80).
  const owner = controller(ctx, area)
  if (ctx.g.printedEvents && owner && owner !== 'kingdom' && hasLeaderIn(ctx, owner, 'builder', area)) return say(ctx, `A Builder keeps the city in ${areaName(ctx, area)} standing.`)
  st.city = before >= 7 ? 5 : before >= 5 ? 3 : before >= 3 ? 1 : 0
  say(ctx, st.city > 0 ? `The city in ${areaName(ctx, area)} is reduced from level ${before} to ${st.city}.` : `The city in ${areaName(ctx, area)} (level ${before}) is destroyed.`)
}

/** An event costs an empire an elite marker, if it has one. */
function loseElite(ctx: Ctx, e: Empire): void {
  if (e.elites <= 0) return
  e.elites -= 1
  say(ctx, `${e.name} lose an elite marker (${e.elites} left).`)
}

/** An event disorders an area; one already in disorder is said to be (`disorder` does and says nothing there). */
export function strikeDisorder(ctx: Ctx, area: AreaId, why: string): boolean {
  if (ctx.g.areas[area]?.disordered) say(ctx, `${areaName(ctx, area)} was already in disorder.`)
  return disorder(ctx, area, why)
}

/** Money from an event, with a chronicle line. */
function money(ctx: Ctx, e: Empire, amount: number, why: string): void {
  addMoney(e, amount)
  chronicle(ctx, { kind: 'eventMoney', text: `${e.name} gain ${amount} money: ${why}.`, players: [e.owner], empires: [e.id], data: { amount, why } })
}

/** Most specific region of a land area: its non-continent region, else its continent (The sun never sets). */
function homeRegion(ctx: Ctx, area: AreaId): string | null {
  const def = ix(ctx).area.get(area)
  if (!def) return null
  const continents = new Set(ctx.g.map.regions?.filter((r) => r.isContinent).map((r) => r.id) ?? [])
  return def.regions.find((r) => !continents.has(r)) ?? def.regions[0] ?? null
}

/** Whether an effect is played at this moment: one of its own or, from rules version 32, while its player plans the action it starts (`inPlan`). */
export function playedAt(g: { cardsInPlan?: boolean }, effect: CeEventEffect, moment: EventMoment): boolean {
  if (effect.at.includes(moment)) return true
  if (!g.cardsInPlan || !effect.inPlan) return false
  return (moment === 'production' && effect.at.includes('productionStart')) || (moment === 'destiny' && effect.at.includes('destinyStart'))
}

/** Whether an effect only helps the empire moving, which isn't this player's: not worth a question before the Manoeuvre (rules version 40, RULES.md AMBIG-50). */
export function onlyHelpsMover(ctx: Ctx, effect: CeEventEffect, player: PlayerId, moment: EventMoment, acting: Empire | null): boolean {
  return Boolean(ctx.g.moverCardsInPlan && effect.forMover && moment === 'manoeuvreStart' && acting && acting.owner !== player)
}

/** Card effects in force for one action (`Empire.eventEffects`). */
export function addActionEffect(e: Empire, effect: string, marker: string | null): void {
  if (!marker) return
  e.eventEffects = [...(e.eventEffects ?? []).filter((x) => x.marker === marker), { effect, marker }]
}

/** A Production income event must come first, before anything is built (it changes this action's income). */
export function beforeBuilding(ctx: Ctx): void {
  const st = ctx.g.step
  if (st.kind === 'build' && (Object.keys(st.placed).length > 0 || st.eliteBuilt || st.commonBuilt > 0)) fail('Play this at the start of Production, before building anything.')
}

/** Just rule keeps this card off the empire (rules version 46): New Dynasty, Corrupt Administration, Uprising and Urban Riots. */
export function barredByJustRule(ctx: Ctx, e: Empire, card: string): void {
  if (ctx.g.printedArtefacts && ctx.opts.artefactEffects && e.cardArtefacts.includes('justRule')) fail(`${card} can’t be played on the ${e.name}: they have Just rule.`)
}

/** Extra income from a part of each income area, after the empire's income halvings (04.003-04.013). */
function extraIncome(ctx: Ctx, e: Empire, part: (area: AreaId, value: number) => number): number {
  const income = incomeOf(ctx, e)
  const sum = income.areas.reduce((n, a) => n + part(a.area, a.value), 0)
  return halve(sum, income.halvings.length)
}

/** An area's income without its city or oil (Bumper Harvest). */
function landOnlyIncome(ctx: Ctx, e: Empire, area: AreaId, value: number): number {
  const st = ctx.g.areas[area]
  const def = ix(ctx).area.get(area)!
  // "Income earned from land areas": not a sea's (rules version 55, RULES.md AMBIG-80).
  if (ctx.g.printedEvents && def.kind !== 'land') return 0
  const factor = (hasLeaderIn(ctx, e.id, 'populist', area) ? 2 : 1) * (ctx.opts.deusVult && st.temple ? 0.5 : 1)
  const cityPart = st.city * ((ctx.g.printedArtefacts ? hasEffect(ctx, e.id, 'industrialRevolution') : e.cardArtefacts.includes('industrialRevolution')) ? 2 : 1)
  const oil = !ctx.g.climateCollapsed && def.resources?.includes('oil') && ageOfEmpire(e) >= 7 ? OIL_INCOME : 0
  return Math.max(0, value - (cityPart + oil) * factor)
}

/** The continent of an area; null at sea and on the ocean islands that belong to none. */
function continentIn(ctx: Ctx, a: AreaId): string | null {
  return ix(ctx).area.get(a)?.regions.find((r) => ctx.g.map.regions?.some((x) => x.id === r && x.isContinent)) ?? null
}

/** What an empire earns on other continents than its capital's, the most first (Colonial Taxes). Until rules version 55 the sea counted as another continent. */
function incomeAbroad(ctx: Ctx, e: Empire): { area: AreaId; value: number }[] {
  if (!e.capital) return []
  const home = continentIn(ctx, e.capital)
  return incomeOf(ctx, e).areas
    .filter((x) => x.value > 0 && continentIn(ctx, x.area) !== home && !(ctx.g.printedEvents && continentIn(ctx, x.area) === null))
    .sort((a, b) => b.value - a.value || a.area.localeCompare(b.area))
}

/** Barracks Revolt: the empire's land areas with units but no leader, the most units first. */
function leaderlessAreas(ctx: Ctx, e: Empire): { area: AreaId; units: number }[] {
  return landAreasOf(ctx, e.id)
    .map((area) => ({ area, units: leadersIn(ctx, area, e.id).length ? 0 : unitsIn(ctx, area, e.id).length }))
    .filter((x) => x.units > 0)
    .sort((a, b) => b.units - a.units || a.area.localeCompare(b.area))
}

/** The areas that tie for the first place, for a card that leaves the pick to the player ("your choice if more than one"): asked from rules version 55, the first by id before (RULES.md AMBIG-80). */
function tiedFirst(ctx: Ctx, areas: AreaId[]): EventChoice[] {
  return ctx.g.printedEvents && areas.length > 1 ? areas.map((id) => ({ id, label: areaName(ctx, id) })) : []
}

/** Land unit types the empire may build now (Freikorps). */
export function buildableLand(ctx: Ctx, e: Empire): string[] {
  return UNIT_TYPES.filter((t) => ['infantry', 'cavalry', 'missile'].includes(t.cls) && mayBuildType(ctx, e, t) === null).map((t) => t.id)
}

// ---------------------------------------------------------------- the effects

/** A mine: twice its value in Civilise. Efficient Mines raises that to double, and three times in Civilise. */
const MINE = (amount: number): CeEventEffect => ({
  at: ['civilise', 'destiny', 'production', 'setup'],
  run(ctx, play) {
    const e = targetEmpire(ctx, play)
    const civilising = play.moment === 'civilise'
    const times = 1 + Number(civilising) + Number(Boolean(play.richer))
    const why = play.richer ? ` (${civilising ? 'three times its value in Civilise' : 'doubled'} by Efficient Mines)` : civilising ? ' (doubled in Civilise)' : ''
    money(ctx, e, amount * times, `${cardById(play.cardId).event.name}${why}`)
  },
})

export const CE_EVENT_EFFECTS: Record<string, CeEventEffect> = {
  // ---- money
  mine5: MINE(5),
  mine10: MINE(10),
  mine15: MINE(15),
  merchantFleet: {
    at: ['civilise', 'destiny', 'production', 'setup'],
    run(ctx, play) {
      const e = targetEmpire(ctx, play)
      const m = ix(ctx)
      const ships = unitsOf(ctx, e.id).filter((u) => UNIT_TYPE[u.type]?.cls === 'ship' && isWater(m, u.area)).length
      const each = play.moment === 'civilise' ? 5 : 3
      if (!ships) fail(`${e.name} have no ships at sea.`)
      money(ctx, e, ships * each, `Merchant Fleet, ${ships} ship${ships === 1 ? '' : 's'} at sea`)
    },
  },
  inflation: {
    at: ['civilise'],
    run(ctx) {
      const fell: string[] = []
      for (const e of Object.values(ctx.g.empires)) {
        const had = e.money
        e.money = halve(had)
        if (e.money !== had) fell.push(`${e.name} from ${had} to ${e.money}`)
      }
      chronicle(ctx, { kind: 'eventMoney', text: 'Inflation halves every empire’s saved money.', data: { why: 'inflation' } })
      say(ctx, fell.length ? `Saved money falls: ${list(fell)}.` : 'No empire had money to lose.')
    },
  },
  topStocks: {
    at: ['civilise'],
    run(ctx, play) {
      const e = targetEmpire(ctx, play)
      money(ctx, e, e.money, 'Top Stocks! doubles their saved money')
    },
  },
  rubesAhoy: {
    at: ['civilise'],
    run(ctx, play) {
      const e = targetEmpire(ctx, play)
      let n = 0
      for (const st of Object.values(ctx.g.areas)) {
        if (st.disordered) continue
        n += st.artefacts.filter((mk) => mk.empireId === e.id && ['green', 'blue'].includes(ARTEFACT_BY_ID[mk.id]?.colour ?? '')).length
      }
      if (!n) fail(`${e.name} have no undisordered green or blue artefact.`)
      money(ctx, e, 5 * n, `tourists at ${n} artefact${n === 1 ? '' : 's'} (Rubes Ahoy!)`)
    },
  },

  // ---- glory
  gloriousPity: {
    at: ['civilise'],
    run(ctx, play) {
      const p = targetPlayer(ctx, play)
      const mine = ctx.g.players[p].glory
      const higher = Object.values(ctx.g.players).map((x) => x.glory).filter((x) => x > mine)
      // Half the gap to the next higher player (rounded as the engine halves, .5 up), or 1 for the leader.
      const gain = higher.length ? halve(Math.min(...higher) - mine) : 1
      addGlory(ctx, p, gain, 'Glorious Pity')
    },
  },
  sunNeverSets: {
    at: ['civilise'],
    run(ctx, play) {
      const e = targetEmpire(ctx, play)
      const regions = new Set(landAreasOf(ctx, e.id).map((a) => homeRegion(ctx, a)).filter((r): r is string => r !== null))
      addGlory(ctx, e.owner, regions.size, `${e.name}: the sun never sets on ${regions.size} region${regions.size === 1 ? '' : 's'}`)
    },
  },
  alms: {
    at: ['civilise'],
    run(ctx) {
      // Each player gives 1 (2 with fewer than 6 players) to every player with less, from the totals as they stand now;
      // a player short of glory gives to the poorest first (the event's player decides: AMBIG-19).
      const each = ctx.seats.length < 6 ? 2 : 1
      const before = Object.fromEntries(ctx.seats.map((p) => [p, ctx.g.players[p].glory]))
      const gifts: { from: PlayerId; to: PlayerId; n: number }[] = []
      for (const from of ctx.seats) {
        let left = before[from]
        const poorer = ctx.seats.filter((p) => before[p] < before[from]).sort((a, b) => before[a] - before[b])
        for (const to of poorer) {
          const n = Math.min(each, left)
          if (n <= 0) break
          left -= n
          gifts.push({ from, to, n })
        }
      }
      for (const gft of gifts) {
        addGlory(ctx, gft.from, -gft.n, `alms for ${playerName(ctx, gft.to)}`)
        addGlory(ctx, gft.to, gft.n, `alms from ${playerName(ctx, gft.from)}`)
      }
      if (!gifts.length) say(ctx, 'Alms for the Poor: nobody has less than anybody else.')
    },
  },

  // ---- natural and civil disasters (pick a card less the empire's leaders)
  equineFever: {
    random: true,
    at: ['civilise'],
    run(ctx, play) {
      const area = targetArea(ctx, play)
      const e = areaEmpire(ctx, area)
      const cav = unitsIn(ctx, area, e.id).filter((u) => UNIT_TYPE[u.type]?.cls === 'cavalry')
      if (!cav.length) fail('There is no cavalry there.')
      const { pick, total } = pickLessLeaders(ctx, e, 1)
      say(ctx, `Equine Fever: picked ${pick}, less ${leadersWord(eventLeaders(ctx, e.id))} = ${total}.`)
      lose(ctx, harshest(cav).slice(0, total), 'Equine Fever')
    },
  },
  volcano: {
    random: true,
    at: ['civilise'],
    run(ctx, play) {
      const area = targetArea(ctx, play)
      if (terrainOf(ctx, area) !== 'mountain') fail('Volcano: play on a mountain area.')
      const e = areaEmpire(ctx, area)
      const { pick, total } = pickLessLeaders(ctx, e, 1)
      say(ctx, `Volcano: picked ${pick}, less ${leadersWord(eventLeaders(ctx, e.id))} = ${total}.`)
      lose(ctx, harshest(unitsIn(ctx, area)).slice(0, total), 'a volcano erupts')
    },
  },
  tsunami: {
    random: true,
    at: ['civilise'],
    run(ctx, play) {
      const area = targetArea(ctx, play)
      if (!isWater(ix(ctx), area)) fail('Tsunami: play on a sea or ocean area.')
      const e = areaEmpire(ctx, area)
      const { pick, total } = pickLessLeaders(ctx, e, 1)
      say(ctx, `Tsunami: picked ${pick}, less ${leadersWord(eventLeaders(ctx, e.id))} = ${total}.`)
      lose(ctx, harshest(unitsIn(ctx, area), true).slice(0, total), 'a tsunami')
    },
  },
  hurricane: {
    random: true,
    at: ['civilise'],
    run(ctx, play) {
      const area = targetArea(ctx, play)
      if (!isWater(ix(ctx), area)) fail('Hurricane: play on a sea or ocean area.')
      const e = areaEmpire(ctx, area)
      const { pick, total } = pickLessLeaders(ctx, e, 1)
      say(ctx, `Hurricane: picked ${pick}, less ${leadersWord(eventLeaders(ctx, e.id))} = ${total}.`)
      const reach = [area, ...neighbours(ctx, area).filter((a) => unitsIn(ctx, a).length > 0)]
      sayReach(ctx, 'Hurricane', reach, total)
      const hit = reach.slice(0, total)
      const m = ix(ctx)
      for (const a of hit) {
        const u = harshest(unitsIn(ctx, a), isWater(m, a))[0]
        if (u) lose(ctx, [u], 'a hurricane')
        if (isLand(m, a)) strikeDisorder(ctx, a, 'a hurricane')
      }
    },
  },
  earthquake: {
    random: true,
    at: ['civilise'],
    run(ctx, play) {
      const area = targetArea(ctx, play)
      if (terrainOf(ctx, area) !== 'mountain') fail('Earthquake: play on a mountain area.')
      const e = areaEmpire(ctx, area)
      const { pick, total } = pickLessLeaders(ctx, e, null)
      say(ctx, `Earthquake: picked ${pick}, less ${leadersWord(eventLeaders(ctx, e.id))} = ${total}.`)
      if (total <= 0) return say(ctx, `Earthquake: a total under 1 leaves ${areaList(ctx, [area])} unharmed.`)
      const reach = [area, ...neighbours(ctx, area).filter((a) => terrainOf(ctx, a) === 'mountain' && nonNeutral(ctx, a))]
      sayReach(ctx, 'Earthquake', reach, total)
      reduceCity(ctx, area)
      const chain = reach.slice(0, total)
      const struck = new Set<EmpireId>()
      const shaken = new Set<EmpireId>()
      for (const a of chain) {
        const owner = controller(ctx, a)
        if (owner && owner !== 'kingdom') struck.add(owner)
        if (strikeDisorder(ctx, a, 'an earthquake') && owner && owner !== 'kingdom') shaken.add(owner)
      }
      // Each empire struck: the level it loses (setLevel says it), or why it loses none.
      for (const id of struck) {
        const hit = ctx.g.empires[id]
        const before = hit.level
        if (shaken.has(id)) setLevel(ctx, hit, before - 1, 'Earthquake')
        if (hit.level === before) say(ctx, `${hit.name} lose no progress: ${shaken.has(id) ? 'they can’t fall back from their level' : 'the earthquake put none of their areas into disorder'}.`)
      }
    },
  },
  fire: {
    random: true,
    at: ['civilise'],
    run(ctx, play) {
      const area = targetArea(ctx, play)
      const burns = (a: AreaId) => ['forest', 'jungle'].includes(terrainOf(ctx, a) ?? '')
      if (!burns(area)) fail('Fire: play on a forest or jungle area.')
      const e = areaEmpire(ctx, area)
      const { pick, total } = pickLessLeaders(ctx, e, 1)
      say(ctx, `Fire: picked ${pick}, less ${leadersWord(eventLeaders(ctx, e.id))} = ${total}.`)
      const reach = [area, ...neighbours(ctx, area).filter((a) => burns(a) && nonNeutral(ctx, a))]
      sayReach(ctx, 'Fire', reach, total)
      for (const a of reach.slice(0, total)) strikeDisorder(ctx, a, 'fire')
    },
  },
  urbanRiots: {
    random: true,
    at: ['civilise'],
    run(ctx, play) {
      const e = targetEmpire(ctx, play)
      barredByJustRule(ctx, e, 'Urban Riots')
      const cities = areasOf(ctx, e.id).filter((a) => [3, 5, 7].includes(ctx.g.areas[a].city)).sort((a, b) => ctx.g.areas[b].city - ctx.g.areas[a].city || a.localeCompare(b))
      if (!cities.length) fail(`${e.name} have no city of level 3, 5 or 7.`)
      const { pick, total } = pickLessLeaders(ctx, e, 1)
      say(ctx, `Urban Riots: picked ${pick}, less ${leadersWord(eventLeaders(ctx, e.id))} = ${total}.`)
      sayReach(ctx, 'Urban Riots', cities, total)
      for (const a of cities.slice(0, total)) {
        reduceCity(ctx, a)
        strikeDisorder(ctx, a, 'urban riots')
      }
    },
  },
  barracksRevolt: {
    random: true,
    at: ['civilise'],
    choices(ctx, play) {
      const e = ctx.g.empires[play.target ?? '']
      const areas = e ? leaderlessAreas(ctx, e) : []
      return tiedFirst(ctx, areas.filter((x) => x.units === areas[0].units).map((x) => x.area))
    },
    run(ctx, play) {
      const e = targetEmpire(ctx, play)
      const found = leaderlessAreas(ctx, e)
      if (!found.length) fail(`${e.name} have no leaderless units in a land area.`)
      // Counted before anything falls: what each area was judged by, for the lines below.
      const count = new Map(found.map((x) => [x.area, x.units]))
      const first = found.find((x) => x.area === play.choice && x.units === found[0].units)?.area ?? found[0].area
      const areas = [first, ...found.map((x) => x.area).filter((a) => a !== first)]
      const units = (a: AreaId) => count.get(a) ?? 0
      const tied = areas.slice(1).filter((a) => units(a) === units(areas[0]))
      say(ctx, `Barracks Revolt starts in ${areaList(ctx, [areas[0]])}, with the most units without a leader there (${units(areas[0])})${tied.length ? `, as many as ${areaList(ctx, tied)}` : ''}.`)
      strikeDisorder(ctx, areas[0], 'a barracks revolt')
      const pick = drawCheck(ctx)
      const leaders = eventLeaders(ctx, e.id)
      const total = pick + leaders
      const others = areas.slice(1)
      const hit = others.filter((a) => units(a) > total)
      const safe = others.filter((a) => units(a) <= total)
      say(ctx, `Barracks Revolt: picked ${pick}, plus ${leadersWord(leaders)} = ${total}. ${others.length ? `It spreads to every other area with more than ${total} unit${total === 1 ? '' : 's'} without a leader: ${hit.length ? areaList(ctx, hit, units) : 'none'}.` : 'No other area has units without a leader.'}`)
      if (safe.length) say(ctx, `Too few units without a leader to join the revolt: ${areaList(ctx, safe, units)}.`)
      for (const a of hit) strikeDisorder(ctx, a, 'a barracks revolt')
    },
  },

  // ---- artefacts and cities
  chaos: {
    at: ['civilise'],
    choices(ctx, play) {
      const st = ctx.g.areas[play.target ?? '']
      if (!st || st.artefacts.length < 2) return []
      return [...new Set(st.artefacts.map((mk) => mk.id))].map((id) => ({ id, label: ARTEFACT_BY_ID[id]?.name ?? id }))
    },
    run(ctx, play) {
      const area = targetArea(ctx, play)
      const st = ctx.g.areas[area]
      if (!st.artefacts.length) fail('Chaos: play on an area with an artefact.')
      const i = play.choice ? st.artefacts.findIndex((mk) => mk.id === play.choice) : 0
      if (i < 0) fail('That artefact isn’t there.')
      const [mk] = st.artefacts.splice(i, 1)
      const e = ctx.g.empires[mk.empireId]
      chronicle(ctx, { kind: 'artefactLost', text: `Chaos: ${ARTEFACT_BY_ID[mk.id]?.name ?? mk.id}${e ? ` of the ${e.name}` : ''} in ${ix(ctx).area.get(area)!.name} is destroyed.`, players: e ? [e.owner] : [], empires: e ? [e.id] : [], areas: [area], data: { artefact: mk.id } })
      if (e) setLevel(ctx, e, e.level - 1, 'Chaos')
    },
  },
  landReforms: {
    at: ['civilise'],
    choices(ctx, play) {
      const e = ctx.g.empires[play.target ?? '']
      if (!e) return []
      const out: EventChoice[] = []
      for (const id of ['revolution', 'concentratedOwnership']) if (e.cardArtefacts.includes(id)) out.push({ id, label: `Discard ${ARTEFACT_BY_ID[id]?.name ?? id}` })
      if (areasOf(ctx, e.id).some((a) => ctx.g.areas[a].disordered)) out.push({ id: 'disorder', label: 'Remove all disorder' })
      return out
    },
    run(ctx, play) {
      const e = targetEmpire(ctx, play)
      const choice = play.choice
      if (choice === 'disorder') {
        const calmed = areasOf(ctx, e.id).filter((a) => ctx.g.areas[a].disordered)
        for (const a of calmed) ctx.g.areas[a].disordered = false
        chronicle(ctx, { kind: 'disorderRemoved', text: `Land reforms calm all disorder in the ${e.name} (${calmed.length} area${calmed.length === 1 ? '' : 's'}).`, players: [e.owner], empires: [e.id], areas: calmed })
        if (calmed.length) say(ctx, `No longer in disorder: ${areaList(ctx, calmed)}.`)
      } else if (choice && e.cardArtefacts.includes(choice)) {
        e.cardArtefacts = e.cardArtefacts.filter((x, i) => x !== choice || e.cardArtefacts.indexOf(choice) !== i)
        chronicle(ctx, { kind: 'artefactLost', text: `Land reforms end ${ARTEFACT_BY_ID[choice]?.name ?? choice} in the ${e.name}.`, players: [e.owner], empires: [e.id], data: { artefact: choice } })
      } else fail('Land Reforms: choose what it does.')
    },
  },
  vitalHeir: {
    at: ['civilise'],
    run(ctx, play) {
      const e = targetEmpire(ctx, play)
      const cap = nextCityValue(maxCityValue(ageOfEmpire(e)))
      const grown = areasOf(ctx, e.id).filter((a) => {
        const st = ctx.g.areas[a]
        if (st.city <= 0 || st.city >= cap) return false
        st.city = Math.min(cap, nextCityValue(st.city))
        return true
      })
      if (!grown.length) fail(`${e.name} have no city that can grow.`)
      chronicle(ctx, { kind: 'citiesGrow', text: `A vital heir: the ${e.name}’s cities grow (${grown.length}).`, players: [e.owner], empires: [e.id], areas: grown })
      say(ctx, `Cities grown: ${areaList(ctx, grown, (a) => `now level ${ctx.g.areas[a].city}`)}.`)
    },
  },

  // ---- the empire's own lands
  heimat: {
    at: ['civilise'],
    run(ctx, play) {
      const area = targetArea(ctx, play)
      if (!isLand(ix(ctx), area)) fail('Heimat: play on a land area.')
      const e = areaEmpire(ctx, area)
      ownEmpire(ctx, play, e)
      e.homeland = area
      e.heimat = true
      chronicle(ctx, { kind: 'homeland', text: `${ix(ctx).area.get(area)!.name} becomes the new homeland of the ${e.name} (Heimat).`, players: [e.owner], empires: [e.id], areas: [area] })
    },
  },
  freikorps: {
    at: ['civilise'],
    choices(ctx, play) {
      const e = ctx.g.empires[play.target ?? '']
      return e ? buildableLand(ctx, e).map((id) => ({ id, label: UNIT_TYPE[id]?.name ?? id })) : []
    },
    run(ctx, play) {
      const e = targetEmpire(ctx, play)
      ownEmpire(ctx, play, e)
      const type = play.choice ?? ''
      if (!buildableLand(ctx, e).includes(type)) fail('Freikorps: choose a land unit the empire may build.')
      const placed: AreaId[] = []
      for (const a of landAreasOf(ctx, e.id).sort()) {
        const st = ctx.g.areas[a]
        if (st.city <= 0 || st.disordered || mayBuildType(ctx, e, UNIT_TYPE[type])) continue
        const id = newId(ctx, 'u')
        ctx.g.units[id] = { id, empireId: e.id, type, set: e.counterSet, area: a, mp: 0 }
        arrived(ctx.g, id)
        placed.push(a)
      }
      e.elites += 1
      chronicle(ctx, { kind: 'unitsRaised', text: `Freikorps rally to the ${e.name} in ${placed.length} cit${placed.length === 1 ? 'y' : 'ies'}, and they gain an elite marker.`, players: [e.owner], empires: [e.id], areas: placed, data: { units: placed.length } })
      if (placed.length) say(ctx, `A new ${UNIT_TYPE[type].name} in each of: ${areaList(ctx, placed)}.`)
    },
  },

  // ---- Destiny
  newAdministrator: {
    at: ['destiny'],
    run(ctx, play) {
      const st = ctx.g.step
      if (st.kind !== 'destiny' || !play.acting) fail('New Administrator can’t be played in a Destiny that isn’t your empire’s.')
      const e = targetEmpire(ctx, play)
      ownActing(play, e)
      st.limit += 3
      say(ctx, `New Administrator: ${e.name} draw 3 more cards this Destiny.`)
    },
  },

  // ---- Production (own empire, before building)
  brilliantFinancier: {
    at: ['production'],
    run(ctx, play) {
      const e = targetEmpire(ctx, play)
      ownActing(play, e)
      beforeBuilding(ctx)
      money(ctx, e, incomeOf(ctx, e).total, 'Brilliant Financier doubles their income')
    },
  },
  bumperHarvest: {
    at: ['production'],
    run(ctx, play) {
      const e = targetEmpire(ctx, play)
      ownActing(play, e)
      beforeBuilding(ctx)
      const n = extraIncome(ctx, e, (a, v) => landOnlyIncome(ctx, e, a, v))
      if (n <= 0) fail(`${e.name} earn nothing from the land this Production.`)
      money(ctx, e, n, 'a bumper harvest')
    },
  },
  efficientMines: {
    at: ['production'],
    run(ctx, play) {
      const e = targetEmpire(ctx, play)
      ownActing(play, e)
      beforeBuilding(ctx)
      const n = extraIncome(ctx, e, (a) => (terrainOf(ctx, a) === 'mountain' ? 4 : 0))
      if (n <= 0) fail(`${e.name} earn nothing from mountains this Production.`)
      money(ctx, e, n, 'efficient mines')
    },
  },
  colonialTaxes: {
    random: true,
    at: ['production'],
    choices(ctx, play) {
      const e = ctx.g.empires[play.target ?? '']
      const abroad = e ? incomeAbroad(ctx, e) : []
      return tiedFirst(ctx, abroad.filter((x) => x.value === abroad[0].value).map((x) => x.area))
    },
    run(ctx, play) {
      const e = targetEmpire(ctx, play)
      ownActing(play, e)
      beforeBuilding(ctx)
      if (!e.capital) fail(`${e.name} have no capital.`)
      const m = ix(ctx)
      const abroad = incomeAbroad(ctx, e)
      if (!abroad.length) fail(`${e.name} earn nothing outside their capital’s continent.`)
      const n = extraIncome(ctx, e, (a, v) => (abroad.some((x) => x.area === a) ? v : 0))
      money(ctx, e, n, 'colonial taxes')
      const worst = abroad.find((x) => x.area === play.choice && x.value === abroad[0].value) ?? abroad[0]
      const rest = abroad.filter((a) => a.area !== worst.area)
      if (isLand(m, worst.area)) say(ctx, `Colonial Taxes: the unrest falls on ${areaList(ctx, [worst.area])}, their richest area abroad (income ${worst.value})${rest.length ? `, ahead of ${areaList(ctx, rest.map((a) => a.area), (a) => rest.find((x) => x.area === a)!.value)}` : ''}.`)
      if (isLand(m, worst.area)) strikeDisorder(ctx, worst.area, 'colonial taxes')
    },
  },
  militia: {
    at: ['production'],
    run(ctx, play) {
      const e = targetEmpire(ctx, play)
      ownActing(play, e)
      beforeBuilding(ctx)
      const st = ctx.g.step
      if (st.kind === 'maintain') {
        ctx.g.step = { kind: 'build', marker: st.marker, player: st.player, empireId: e.id, eliteBuilt: false, commonBuilt: 0, placed: {} }
        say(ctx, `Militia: ${e.name} pay no maintenance.`)
      } else {
        const paid = maintenanceCost(ctx, e)
        if (paid > 0) money(ctx, e, paid, 'the militia need no pay (maintenance refunded)')
      }
      loseElite(ctx, e)
    },
  },
  massMobilisation: {
    at: ['production'],
    run(ctx, play) {
      const e = targetEmpire(ctx, play)
      ownActing(play, e)
      addActionEffect(e, 'massMobilisation', play.marker)
      say(ctx, `Mass Mobilisation: ${e.name} may place any number of new units in each area this Production.`)
    },
  },
  patrieEnDanger: {
    at: ['production'],
    run(ctx, play) {
      const e = targetEmpire(ctx, play)
      ownActing(play, e)
      if (ctx.opts.artefactEffects && ctx.g.worldWar !== null) fail('Patrie en Danger can’t be played during a World War.')
      addActionEffect(e, 'patrieEnDanger', play.marker)
      loseElite(ctx, e)
      say(ctx, `Patrie en Danger: ${e.name} build units at half cost this Production.`)
    },
  },
  mercenaries: {
    at: ['production', 'setup'],
    run(ctx, play) {
      const e = targetEmpire(ctx, play)
      ownActing(play, e)
      addActionEffect(e, 'mercenaries', play.marker)
      say(ctx, `Mercenaries: ${e.name} may build units any empire in Range may build this action.`)
    },
  },
  mechanica: {
    at: ['production', 'setup'],
    run(ctx, play) {
      const e = targetEmpire(ctx, play)
      ownActing(play, e)
      addActionEffect(e, 'mechanica', play.marker)
      say(ctx, `Mechanica Miraculum: ${e.name} build as if 4 progress levels higher this action.`)
    },
  },

  // ---- Start empire (own empire)
  brilliantBirth: {
    at: ['setup'],
    run(ctx, play) {
      const e = targetEmpire(ctx, play)
      ownActing(play, e)
      setLevel(ctx, e, e.level + 2, 'Brilliant Birth')
    },
  },
  prodigy: {
    at: ['setup'],
    run(ctx, play) {
      const e = targetEmpire(ctx, play)
      ownActing(play, e)
      const others = Object.values(ctx.g.empires).filter((x) => x.id !== e.id).map((x) => x.level)
      const top = others.length ? Math.max(...others) : (mostAdvancedLevel(ctx) ?? e.level)
      if (top <= e.level) fail(`${e.name} are already as advanced as anyone.`)
      setLevel(ctx, e, top, 'Prodigy')
    },
  },
  timeRipple: {
    at: ['startEmpire'],
    run(ctx, play) {
      const st = ctx.g.step
      if (st.kind !== 'startEmpire') fail('Play Time Ripple before choosing the empire to start.')
      if (targetPlayer(ctx, play) !== play.player) fail('Play Time Ripple on yourself as you start an empire.')
      if (st.ripple) fail('Time Ripple is already in play this action.')
      st.ripple = true
      say(ctx, `Time Ripple: ${playerName(ctx, play.player)} may start an empire one age outside its range.`)
    },
  },
}
