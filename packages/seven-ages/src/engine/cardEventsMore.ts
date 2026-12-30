// CE card events added in rules version 9 (`GameData.moreCardEvents`): the
// own-moment events that needed engine work version 7 didn't have — taking
// over an empire (New Dynasty), chains along rivers and from area to area
// (Flood, Plague), converting areas (Anschluss!, Union, New World), tribute
// markers, leaders changing sides (Defector!) and picking up the discard pile
// (Vizier). Same contract as ./cardEvents.ts: each family says at which own
// moments it may be played, lists the player's legal second choices, and runs.
// Readings the engine chose are in RULES.md AMBIG-20.

import { ARTEFACT_BY_ID } from '../data/artefacts.ts'
import { cardById } from '../data/cards/index.ts'
import { LEADER_CUP } from '../data/leaders.ts'
import { CE_EVENT_FAMILY_V9 } from '../data/cards/ce/events.ts'
import { CE_ID_BASE } from '../data/cards/ce/index.ts'
import type { AreaId, Empire, EmpireId, PlayerId, Unit } from '../types.ts'
import { countersProblem, cupContents, namedUnavailable, promoteRoom } from './civilise.ts'
import {
  addActionEffect,
  areaEmpire,
  areaList,
  barredByJustRule,
  buildableLand,
  cost,
  harshest,
  leadersWord,
  lose,
  neighbours,
  nonNeutral,
  ownEmpire,
  pickLessLeaders,
  sayReach,
  strikeDisorder,
  targetArea,
  targetEmpire,
  type CeEventEffect,
  type CeEventPlay,
  type EventChoice,
} from './cardEvents.ts'
import { chronicle, fail, laterDid, list, newId, nextPlayer, playerName, say, type Ctx } from './context.ts'
import { isLand, riverAreas } from './map.ts'
import { riversOf } from './rivers.ts'
import { areaIncome } from './production.ts'
import {
  addGlory,
  ageOfEmpire,
  areasOf,
  cardOf,
  discardDefender,
  dropFaith,
  governmentOf,
  loseLeader,
  startsOf,
  arrived,
  controller,
  drawCheck,
  empiresOf,
  eventLeaders,
  ix,
  leaderNumber,
  leadersIn,
  leadersOf,
  mayBuildType,
  poolLeft,
  UNIT_TYPE,
  unitsIn,
  unitsOf,
  inRangeOfAreas, namedLeadersOf,
} from './query.ts'
import { allowedCounterSets } from './start.ts'
import { maxEmpires } from './turn.ts'
import { discardEmpire } from './upkeep.ts'

// ---------------------------------------------------------------- helpers

const LAND_CLASSES = ['infantry', 'cavalry', 'missile', 'elephant']
const isLandUnit = (u: Unit) => LAND_CLASSES.includes(UNIT_TYPE[u.type]?.cls ?? '')

function name(ctx: Ctx, area: AreaId): string {
  return ix(ctx).area.get(area)?.name ?? area
}

/** The continent an area is on (its continent region), if the map says. */
function continentOf(ctx: Ctx, area: AreaId): string | null {
  const continents = new Set(ctx.g.map.regions?.filter((r) => r.isContinent).map((r) => r.id) ?? [])
  return ix(ctx).area.get(area)?.regions.find((r) => continents.has(r)) ?? null
}

/** A land area nobody holds: vacant, or (Option 10) a neutral kingdom's. */
function neutralLand(ctx: Ctx, area: AreaId): boolean {
  const c = controller(ctx, area)
  return isLand(ix(ctx), area) && (c === null || c === 'kingdom')
}

/** Land areas next to any area of the empire, sorted by id. */
function bordering(ctx: Ctx, e: Empire): AreaId[] {
  const out = new Set<AreaId>()
  for (const a of areasOf(ctx, e.id)) for (const n of neighbours(ctx, a)) if (isLand(ix(ctx), n)) out.add(n)
  return [...out].sort()
}

/**
 * Convert an area to an empire (Anschluss!, Union, New World): every unit in
 * it becomes the empire's — a kingdom's or another empire's — and the area,
 * with its artefacts and temple, is the empire's. Unnamed leaders go with it;
 * an empire left with no units passes from history (09.002).
 */
function convertArea(ctx: Ctx, e: Empire, area: AreaId, why: string): void {
  const g = ctx.g
  const from = new Set<EmpireId | 'kingdom'>()
  for (const u of unitsIn(ctx, area)) {
    if (u.empireId === e.id) continue
    from.add(u.empireId)
    u.empireId = e.id
    u.set = e.counterSet
    arrived(g, u.id)
  }
  const st = g.areas[area]
  st.heldBy = e.id
  // What changes hands with the area, told below: the line of the conversion names only the area.
  const leaders = leadersIn(ctx, area).filter((l) => l.empireId !== e.id && !l.named)
  const gains = [
    ...(st.city > 0 ? [`its city (level ${st.city})`] : []),
    ...(st.temple ? ['its temple'] : []),
    ...st.artefacts.map((mk) => ARTEFACT_BY_ID[mk.id]?.name ?? mk.id),
    ...leaders.map((l) => `the leader ${l.name}`),
  ]
  for (const mk of st.artefacts) mk.empireId = e.id
  if (st.temple) st.temple = { ...st.temple, empireId: e.id }
  for (const l of leaders) l.empireId = e.id
  const names = [...from].map((x) => (x === 'kingdom' ? 'its kingdom' : `the ${g.empires[x]?.name ?? x}`))
  chronicle(ctx, { kind: 'areaConverted', text: `${why}: ${name(ctx, area)} goes over to the ${e.name}${names.length ? ` from ${names.join(' and ')}` : ''}.`, players: [e.owner], empires: [e.id, ...[...from].filter((x): x is EmpireId => x !== 'kingdom')], areas: [area], data: { why, from: [...from] } })
  if (gains.length) say(ctx, `With ${name(ctx, area)} the ${e.name} gain ${list(gains)}.`)
  for (const x of [...from]) {
    if (x === 'kingdom') continue
    const other = g.empires[x]
    if (other && unitsOf(ctx, other.id).length === 0) discardEmpire(ctx, other, `absorbed by the ${e.name}`)
  }
}

/** Place one new unit of a type for an empire (Union). */
function placeUnit(ctx: Ctx, e: Empire, type: string, area: AreaId): void {
  const id = newId(ctx, 'u')
  ctx.g.units[id] = { id, empireId: e.id, type, set: e.counterSet, area, mp: 0 }
  arrived(ctx.g, id)
  ctx.g.areas[area].heldBy = e.id
}

/** Shortest number of steps between two areas over the map (no Range rules), or Infinity. */
function steps(ctx: Ctx, from: AreaId, to: Set<AreaId>): number {
  if (to.has(from)) return 0
  const seen = new Set([from])
  let frontier = [from]
  for (let d = 1; frontier.length; d++) {
    const next: AreaId[] = []
    for (const a of frontier) for (const n of ix(ctx).neighbours.get(a) ?? []) {
      if (seen.has(n)) continue
      if (to.has(n)) return d
      seen.add(n)
      next.push(n)
    }
    frontier = next
  }
  return Infinity
}

// ---------------------------------------------------------------- Vizier

/** Whether a Vizier picked up in this action is the card being played (c92, c143: not until a later action). */
export function viziersLocked(ctx: Ctx, player: PlayerId, cardId: number, marker: string | null): boolean {
  return Boolean(ctx.g.pickedUp?.some((x) => x.player === player && x.cardId === cardId && x.marker === marker))
}

const isVizier = (cardId: number) => CE_EVENT_FAMILY_V9[cardId - CE_ID_BASE] === 'vizier'

// ---------------------------------------------------------------- Union, New World choices

function unionChoices(ctx: Ctx, play: CeEventPlay): EventChoice[] {
  const area = play.target ?? ''
  if (!ix(ctx).area.has(area) || !isLand(ix(ctx), area)) return []
  const c = controller(ctx, area)
  if (!c || c === 'kingdom') return []
  const e = ctx.g.empires[c]
  if (e.owner !== play.player) return []
  const around = neighbours(ctx, area).filter((n) => isLand(ix(ctx), n))
  const out: EventChoice[] = []
  if (around.some((n) => unitsIn(ctx, n).length === 0)) for (const t of buildableLand(ctx, e)) out.push({ id: `unit:${t}`, label: `A ${UNIT_TYPE[t]?.name ?? t} in each vacant area` })
  if (ctx.opts.neutralKingdoms) for (const n of around) if (controller(ctx, n) === 'kingdom') out.push({ id: `convert:${n}`, label: `Convert the kingdom in ${name(ctx, n)}` })
  return out
}

/** The units New World may move into its new areas: a land unit of the empire from an area that keeps another unit, cheapest first, from the fullest area. */
function newWorldMovers(ctx: Ctx, e: Empire, count: number): Unit[] {
  const left = new Map<AreaId, Unit[]>()
  for (const u of unitsOf(ctx, e.id)) if (isLand(ix(ctx), u.area)) left.set(u.area, [...(left.get(u.area) ?? []), u])
  const out: Unit[] = []
  while (out.length < count) {
    const best = [...left.entries()].filter(([, us]) => us.length > 1 && us.some(isLandUnit)).sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]))[0]
    if (!best) break
    const u = best[1].filter(isLandUnit).sort((a, b) => cost(a) - cost(b) || a.id.localeCompare(b.id))[0]
    best[1].splice(best[1].indexOf(u), 1)
    out.push(u)
  }
  return out
}

function newWorldChoices(ctx: Ctx, play: CeEventPlay): EventChoice[] {
  const area = play.target ?? ''
  if (!ix(ctx).area.has(area) || !isLand(ix(ctx), area)) return []
  const c = controller(ctx, area)
  if (!c || c === 'kingdom') return []
  const e = ctx.g.empires[c]
  if (e.owner !== play.player || !e.capital || continentOf(ctx, e.capital) === continentOf(ctx, area)) return []
  const movers = newWorldMovers(ctx, e, 1).length > 0
  const out: EventChoice[] = []
  for (const n of neighbours(ctx, area)) {
    if (!neutralLand(ctx, n)) continue
    if (controller(ctx, n) === 'kingdom') {
      if (ctx.opts.neutralKingdoms) out.push({ id: n, label: `${name(ctx, n)} (convert its kingdom: counts as 2)` })
    } else if (movers) out.push({ id: n, label: name(ctx, n) })
  }
  return out
}

// ---------------------------------------------------------------- Flood

/**
 * The chain a Flood disorders: from the area, along the river's banks
 * (areas touching a river border, next to each other) towards the sea — never
 * to a bank farther from the coast — nearest first. AMBIG-20. From rules
 * version 55 it keeps to one river, `river` ("either side of that river",
 * AMBIG-80); before, it could pass on to another whose banks touch.
 */
function floodChain(ctx: Ctx, area: AreaId, river: AreaId[] | null): AreaId[] {
  const m = ix(ctx)
  const banks = river ? new Set(river) : riverAreas(m)
  const near = (a: AreaId) => (m.neighbours.get(a) ?? []).filter((n) => banks.has(n) && isLand(m, n))
  // Steps to the coast along the banks.
  const toSea = new Map<AreaId, number>()
  let frontier = [...banks].filter((a) => m.coastal.has(a))
  for (const a of frontier) toSea.set(a, 0)
  for (let d = 1; frontier.length; d++) {
    const next: AreaId[] = []
    for (const a of frontier) for (const n of near(a)) if (!toSea.has(n)) {
      toSea.set(n, d)
      next.push(n)
    }
    frontier = next
  }
  const out = [area]
  const seen = new Set([area])
  let wave = [area]
  while (wave.length) {
    const next: AreaId[] = []
    for (const a of wave) for (const n of near(a).sort()) {
      if (seen.has(n) || (toSea.get(n) ?? Infinity) > (toSea.get(a) ?? Infinity)) continue
      seen.add(n)
      next.push(n)
      out.push(n)
    }
    wave = next
  }
  return out
}

/** The rivers an area lies along, as the banks of each. */
const riversBy = (ctx: Ctx, area: AreaId): AreaId[][] => riversOf(ctx.g.map).filter((r) => r.includes(area))

// ---------------------------------------------------------------- Plague

/** The area a player picks next for Plague (AMBIG-20): one not of their own empires if they can, the most units first, then by id. */
function plagueNext(ctx: Ctx, chooser: PlayerId, chosen: AreaId[]): AreaId | null {
  const taken = new Set(chosen)
  const options = new Set<AreaId>()
  for (const a of chosen) for (const n of neighbours(ctx, a)) if (!taken.has(n) && nonNeutral(ctx, n)) options.add(n)
  const own = (a: AreaId) => ctx.g.empires[controller(ctx, a) as EmpireId]?.owner === chooser
  return [...options].sort((a, b) => Number(own(a)) - Number(own(b)) || unitsIn(ctx, b).length - unitsIn(ctx, a).length || a.localeCompare(b))[0] ?? null
}

/** Plague strikes an area if the card picked beats its empire's leaders: the owner loses a unit and the area is disordered. Returns whether it struck. */
function plagueStrikes(ctx: Ctx, area: AreaId): boolean {
  const e = areaEmpire(ctx, area)
  const pick = drawCheck(ctx)
  const leaders = eventLeaders(ctx, e.id)
  if (pick <= leaders) {
    say(ctx, `Plague spares ${name(ctx, area)} of the ${e.name}: picked ${pick}, not more than their ${leaders} leader(s).`)
    return false
  }
  // The owner removes one unit: the one it can best spare (AMBIG-20).
  const u = harshest(unitsIn(ctx, area, e.id)).at(-1)
  if (u) lose(ctx, [u], 'plague')
  strikeDisorder(ctx, area, 'plague')
  say(ctx, `Plague in ${name(ctx, area)} of the ${e.name}: picked ${pick}, more than their ${leaders} leader(s).`)
  return true
}

/** The areas the next player may carry the plague to (rules version 11): adjacent to the area it just struck, not chosen before, held by an empire. */
export function plagueOptions(ctx: Ctx, from: AreaId, chosen: AreaId[]): AreaId[] {
  return neighbours(ctx, from).filter((n) => !chosen.includes(n) && nonNeutral(ctx, n)).sort()
}

/**
 * Plague as printed (rules version 11, Lior 2026-12-11 "implement as the
 * rules say"): it strikes the area; if it did, the player to the left of
 * the last chooser chooses the next adjacent unchosen non-neutral area
 * (GameData.plague, PLAGUE_AREA), and so on clockwise until it spares an
 * area or no such area is left.
 */
function plagueIn(ctx: Ctx, area: AreaId, before: AreaId[], chooser: PlayerId): void {
  const chosen = [...before, area]
  if (!plagueStrikes(ctx, area)) return
  if (!plagueOptions(ctx, area, chosen).length) return say(ctx, 'The plague has nowhere left to go.')
  const next = nextPlayer(ctx, chooser)
  ctx.g.plague = { chosen, last: area, chooser: next }
  say(ctx, `${playerName(ctx, next)} choose where the plague goes next.`)
}

/** PLAGUE_AREA: the asked player carries the plague on to an area next to the last one. */
export function choosePlagueArea(ctx: Ctx, player: PlayerId, area: AreaId): void {
  const p = ctx.g.plague
  if (!p) fail('There is no plague to carry on.')
  if (p.chooser !== player) fail(`${playerName(ctx, p.chooser)} choose where the plague goes.`)
  if (!plagueOptions(ctx, p.last, p.chosen).includes(area)) fail('Plague: choose an unchosen area an empire holds, next to the last one.')
  delete ctx.g.plague
  const from = ctx.g.lastEvents.length
  say(ctx, `${playerName(ctx, player)} carry the plague on to ${name(ctx, area)}.`)
  plagueIn(ctx, area, p.chosen, player)
  laterDid(ctx, 'Plague in ', ctx.g.lastEvents.slice(from))
}

// ---------------------------------------------------------------- Defector!

function defectors(ctx: Ctx, play: CeEventPlay): { e: Empire; leaders: string[] } | null {
  const e = play.moment === 'civilise' ? play.acting : null
  const area = play.target ?? ''
  if (!e || !ix(ctx).area.has(area)) return null
  if (leadersOf(ctx, e.id).length >= leaderNumber(ctx, e)) return null
  if (!inRangeOfAreas(ctx, e, [area])) return null
  const leaders = leadersIn(ctx, area).filter((l) => l.empireId !== e.id && !l.named).map((l) => l.id).sort()
  return leaders.length ? { e, leaders } : null
}

// ---------------------------------------------------------------- the effects

export const CE_EVENT_EFFECTS_V9: Record<string, CeEventEffect> = {
  // c92, c143: take the top card of the discard pile (the one under the Vizier just played).
  vizier: {
    at: ['civilise', 'destiny', 'production', 'setup', 'startEmpire'],
    run(ctx, play) {
      const pile = ctx.g.discard
      // The Vizier itself was just discarded on top: the card it draws is the one beneath.
      // One on an empire's card stays there, and the Infiltration that plays it lies on top instead (from rules version 65, RULES.md AMBIG-280; before, it found the pile empty).
      const i = pile.lastIndexOf(ctx.g.infiltratedVizier ? (play.played ?? play.cardId) : play.cardId)
      const top = i > 0 ? pile[i - 1] : undefined
      if (top === undefined) fail('Vizier: the discard pile is empty.')
      pile.splice(i - 1, 1)
      ctx.g.players[play.player].hand.push(top)
      if (isVizier(top)) ctx.g.pickedUp = [...(ctx.g.pickedUp ?? []).filter((x) => x.marker === play.marker), { player: play.player, cardId: top, marker: play.marker }]
      chronicle(ctx, { kind: 'cardDrawn', text: `${playerName(ctx, play.player)}’s vizier recovers ${cardById(top).empire.name} from the discard pile.`, players: [play.player], data: { cardId: top, why: 'Vizier' } })
    },
  },

  // c74: the empire takes up to half another's saved money; that one is left with what was taken.
  currencyCrisis: {
    at: ['civilise'],
    choices(ctx, play) {
      const e = ctx.g.empires[play.target ?? '']
      if (!e || e.owner !== play.player) return []
      const out: EventChoice[] = []
      for (const x of Object.values(ctx.g.empires).sort((a, b) => a.id.localeCompare(b.id))) {
        if (x.id === e.id || x.money <= 0) continue
        const half = Math.ceil(x.money / 2)
        out.push({ id: `${x.id}:${half}`, label: `${x.name} ($${x.money})`, sum: { prefix: `${x.id}:`, empire: x.id, saved: x.money, max: half } })
      }
      return out
    },
    run(ctx, play) {
      const e = targetEmpire(ctx, play)
      ownEmpire(ctx, play, e)
      const [xid, raw] = (play.choice ?? '').split(':')
      const x = ctx.g.empires[xid]
      const n = Number(raw)
      if (!x || x.id === e.id || !Number.isInteger(n) || n < 0 || n > Math.ceil(x.money / 2)) fail('Currency Crisis: choose another empire and how much to take.')
      const had = x.money
      e.money += n
      x.money = n
      chronicle(ctx, { kind: 'eventMoney', text: `Currency crisis: the ${e.name} take ${n} from the ${x.name}, whose treasury falls from ${had} to ${n}.`, players: [e.owner, x.owner], empires: [e.id, x.id], data: { amount: n, from: x.id, had, why: 'currencyCrisis' } })
    },
  },

  // c112: convert one adjacent leaderless disordered non-capital area (Option 10: or a neutral kingdom).
  anschluss: {
    at: ['civilise'],
    choices(ctx, play) {
      const e = ctx.g.empires[play.target ?? '']
      if (!e || e.owner !== play.player) return []
      const out: EventChoice[] = []
      for (const a of bordering(ctx, e)) {
        const c = controller(ctx, a)
        const st = ctx.g.areas[a]
        if (c && c !== 'kingdom' && c !== e.id && st.disordered && !st.capitalOf && leadersIn(ctx, a, c).length === 0) out.push({ id: a, label: `${name(ctx, a)} of the ${ctx.g.empires[c].name}` })
        else if (c === 'kingdom' && ctx.opts.neutralKingdoms) out.push({ id: a, label: `${name(ctx, a)} (neutral kingdom)` })
      }
      return out
    },
    run(ctx, play) {
      const e = targetEmpire(ctx, play)
      ownEmpire(ctx, play, e)
      const area = play.choice ?? ''
      if (!CE_EVENT_EFFECTS_V9.anschluss.choices!(ctx, play).some((o) => o.id === area)) fail('Anschluss!: choose an adjacent area it may convert.')
      convertArea(ctx, e, area, 'Anschluss')
    },
  },

  // c154: a unit in each adjacent vacant land area (Option 10: or convert one adjacent kingdom).
  union: {
    at: ['civilise'],
    choices: unionChoices,
    run(ctx, play) {
      const area = targetArea(ctx, play)
      if (!isLand(ix(ctx), area)) fail('Union: play on a land area.')
      const e = areaEmpire(ctx, area)
      ownEmpire(ctx, play, e)
      const choice = play.choice ?? ''
      if (!unionChoices(ctx, play).some((o) => o.id === choice)) fail('Union: choose what it does.')
      if (choice.startsWith('convert:')) return convertArea(ctx, e, choice.slice('convert:'.length), 'Union')
      const type = choice.slice('unit:'.length)
      const placed: AreaId[] = []
      for (const n of neighbours(ctx, area)) {
        if (!isLand(ix(ctx), n) || unitsIn(ctx, n).length > 0) continue
        if (mayBuildType(ctx, e, UNIT_TYPE[type]) || poolLeft(ctx, e, UNIT_TYPE[type].line) < 1) break
        placeUnit(ctx, e, type, n)
        placed.push(n)
      }
      const without = neighbours(ctx, area).filter((n) => isLand(ix(ctx), n) && unitsIn(ctx, n).length === 0)
      chronicle(ctx, { kind: 'unitsRaised', text: `Union: ${placed.map((a) => name(ctx, a)).join(', ')} join the ${e.name}, each with a ${UNIT_TYPE[type]?.name ?? type}.`, players: [e.owner], empires: [e.id], areas: placed, data: { units: placed.length, why: 'union' } })
      if (without.length) say(ctx, `Union: no unit was left for ${areaList(ctx, without)}.`)
    },
  },

  // c16: up to 4 adjacent neutral land areas (a kingdom counts 2), a land unit moved into each.
  newWorld: {
    at: ['civilise'],
    pick: 4,
    choices: newWorldChoices,
    run(ctx, play) {
      const area = targetArea(ctx, play)
      const e = areaEmpire(ctx, area)
      ownEmpire(ctx, play, e)
      if (!e.capital || continentOf(ctx, e.capital) === continentOf(ctx, area)) fail(`New World: play on an area of an empire whose capital is on another continent.`)
      const picked = (play.choice ?? '').split('|').filter(Boolean)
      const kingdoms = picked.filter((a) => controller(ctx, a) === 'kingdom')
      if (picked.length + kingdoms.length > 4) fail('New World: at most 4 areas (a neutral kingdom counts as 2).')
      const vacant = picked.filter((a) => controller(ctx, a) === null)
      const movers = newWorldMovers(ctx, e, vacant.length)
      if (movers.length < vacant.length) fail(`New World: the ${e.name} have only ${movers.length} land unit${movers.length === 1 ? '' : 's'} they can move without leaving an area empty.`)
      vacant.forEach((a, i) => {
        const u = movers[i]
        const from = u.area
        u.area = a
        arrived(ctx.g, u.id)
        ctx.g.areas[a].heldBy = e.id
        chronicle(ctx, { kind: 'areaConverted', text: `New World: the ${e.name} claim ${name(ctx, a)}; a ${UNIT_TYPE[u.type]?.name ?? u.type} goes in from ${name(ctx, from)}.`, players: [e.owner], empires: [e.id], areas: [a, from], data: { why: 'New World', from } })
      })
      for (const a of kingdoms) convertArea(ctx, e, a, 'New World')
    },
  },

  // c27: a tribute marker on the border of a neutral land area and a held one.
  tribute: {
    at: ['civilise'],
    choices(ctx, play) {
      const area = play.target ?? ''
      if (!ix(ctx).area.has(area) || !isLand(ix(ctx), area) || !nonNeutral(ctx, area)) return []
      const taken = new Set((ctx.g.tributes ?? []).filter((t) => t.held === area).map((t) => t.neutral))
      return neighbours(ctx, area).filter((n) => neutralLand(ctx, n) && !taken.has(n)).map((n) => ({ id: n, label: name(ctx, n) }))
    },
    run(ctx, play) {
      const held = targetArea(ctx, play)
      if (!isLand(ix(ctx), held)) fail('Tribute: play on a land area an empire holds.')
      const e = areaEmpire(ctx, held)
      const neutral = play.choice ?? ''
      if (!CE_EVENT_EFFECTS_V9.tribute.choices!(ctx, play).some((o) => o.id === neutral)) fail('Tribute: choose an adjacent neutral land area.')
      const by = controller(ctx, neutral) === 'kingdom' ? 'kingdom' : null
      ctx.g.tributes = [...(ctx.g.tributes ?? []), { held, neutral, empireId: e.id, neutralBy: by }]
      chronicle(ctx, { kind: 'tribute', text: `${name(ctx, neutral)} pays tribute to the ${e.name} of ${name(ctx, held)}.`, players: [e.owner], empires: [e.id], areas: [held, neutral], data: { held, neutral } })
    },
  },

  // c63: disorder the area and a chain along its river towards the sea, a card less the empire's leaders (min 1).
  flood: {
    random: true,
    at: ['civilise'],
    // An area between two rivers (Mordovia, on the Volga and the Don): the player says which one floods, where that makes a difference.
    choices(ctx, play) {
      const rivers = ctx.g.printedEvents && play.target ? riversBy(ctx, play.target) : []
      const reaches = new Set(rivers.map((r) => floodChain(ctx, play.target!, r).filter((a) => nonNeutral(ctx, a)).join()))
      return reaches.size < 2 ? [] : rivers.map((r, i) => ({ id: String(i), label: `the river by ${areaList(ctx, r.filter((a) => a !== play.target))}` }))
    },
    run(ctx, play) {
      const area = targetArea(ctx, play)
      if (!isLand(ix(ctx), area) || !riverAreas(ix(ctx)).has(area)) fail('Flood: play on a land area next to a river.')
      const e = areaEmpire(ctx, area)
      const { pick, total } = pickLessLeaders(ctx, e, 1)
      say(ctx, `Flood: picked ${pick}, less ${leadersWord(eventLeaders(ctx, e.id))} = ${total}.`)
      const rivers = ctx.g.printedEvents ? riversBy(ctx, area) : []
      const reach = floodChain(ctx, area, rivers[Number(play.choice ?? 0)] ?? rivers[0] ?? null).filter((a) => nonNeutral(ctx, a))
      sayReach(ctx, 'Flood', reach, total)
      for (const a of reach.slice(0, total)) strikeDisorder(ctx, a, 'a flood')
    },
  },

  // c102: from area to adjacent area, each player in turn choosing the next, while the card beats the leaders.
  plague: {
    random: true,
    at: ['civilise'],
    run(ctx, play) {
      let area: AreaId | null = targetArea(ctx, play)
      if (!nonNeutral(ctx, area)) fail('Plague: play on an area an empire holds.')
      if (ctx.g.cardAsks) return plagueIn(ctx, area, [], play.player)
      const chosen: AreaId[] = []
      let chooser = play.player
      while (area) {
        chosen.push(area)
        if (!plagueStrikes(ctx, area)) break
        chooser = nextPlayer(ctx, chooser)
        area = plagueNext(ctx, chooser, chosen)
        if (area) say(ctx, `${playerName(ctx, chooser)} carries the plague on to ${name(ctx, area)}.`)
      }
    },
  },

  // c103: another empire's unnamed leader in Range changes sides if the card beats its abilities.
  defector: {
    random: true,
    at: ['civilise'],
    choices(ctx, play) {
      const d = defectors(ctx, play)
      if (!d || d.leaders.length < 2) return []
      return d.leaders.map((id) => ({ id, label: `${ctx.g.leaders[id].name} of the ${ctx.g.empires[ctx.g.leaders[id].empireId]?.name ?? ''}` }))
    },
    run(ctx, play) {
      const e = play.acting
      if (!e || play.moment !== 'civilise') fail('Defector!: play it in the Civilise of one of your empires.')
      if (leadersOf(ctx, e.id).length >= leaderNumber(ctx, e)) fail(`Defector!: the ${e.name} already have as many leaders as their Leader number.`)
      const d = defectors(ctx, play)
      if (!d) fail('Defector!: play on an area in Range with another empire’s unnamed leader.')
      const id = d.leaders.length === 1 ? d.leaders[0] : (play.choice ?? '')
      const l = ctx.g.leaders[id]
      if (!l || !d.leaders.includes(id)) fail('Defector!: choose the leader.')
      const pick = drawCheck(ctx)
      const old = ctx.g.empires[l.empireId]
      if (pick <= l.types.length) {
        say(ctx, `Defector!: the ${l.name} of the ${old?.name ?? ''} stays loyal (picked ${pick}, not more than ${l.types.length} abilit${l.types.length === 1 ? 'y' : 'ies'}).`)
        return
      }
      const homes = new Set(areasOf(ctx, e.id).filter((a) => unitsIn(ctx, a, e.id).length > 0))
      const to = [...homes].sort((a, b) => steps(ctx, l.area, new Set([a])) - steps(ctx, l.area, new Set([b])) || a.localeCompare(b))[0]
      if (!to) fail(`Defector!: the ${e.name} hold no area for the leader.`)
      const from = l.area
      l.empireId = e.id
      l.area = to
      chronicle(ctx, { kind: 'leaderDefects', text: `A ${l.name} of the ${old?.name ?? 'an empire'} defects to the ${e.name} (picked ${pick}) and comes to ${name(ctx, to)}.`, players: [e.owner, ...(old ? [old.owner] : [])], empires: [e.id, ...(old ? [old.id] : [])], areas: [from, to], data: { leader: l.name, types: l.types, pick } })
    },
  },

  // c1: a new dynasty takes an empire whose disorder outweighs the card plus its leaders.
  newDynasty: {
    random: true,
    at: ['civilise'],
    run(ctx, play) {
      const x = targetEmpire(ctx, play)
      if (x.owner === play.player) fail('New Dynasty: play on another player’s empire.')
      barredByJustRule(ctx, x, 'New Dynasty')
      const mine = empiresOf(ctx, play.player).length
      if (mine >= maxEmpires(ctx)) fail(`New Dynasty: you already have your maximum of ${maxEmpires(ctx)} empires.`)
      const sets = allowedCounterSets(ctx, play.player)
      if (!sets.length) fail('New Dynasty: you have no free counter set to replace its units with.')
      const disordered = areasOf(ctx, x.id).filter((a) => ctx.g.areas[a].disordered).length
      const pick = drawCheck(ctx)
      const leaders = eventLeaders(ctx, x.id)
      const result = pick + leaders
      if (result >= disordered) {
        say(ctx, `New Dynasty fails in the ${x.name}: picked ${pick} plus ${leaders} leader(s) = ${result}, not less than ${disordered} disordered area(s).`)
        return
      }
      const before = x.owner
      x.owner = play.player
      x.counterSet = sets[0]
      for (const u of unitsOf(ctx, x.id)) u.set = x.counterSet
      // Its markers become the new owner's too: the action markers on it not yet flipped (AMBIG-20).
      const markers = ctx.g.markers.filter((mk) => mk.empireId === x.id && !mk.flipped)
      for (const mk of markers) mk.owner = play.player
      chronicle(ctx, { kind: 'empireTaken', text: `A new dynasty: ${playerName(ctx, play.player)} take the ${x.name} from ${playerName(ctx, before)} (picked ${pick} plus ${leaders} leader(s) = ${result}, less than ${disordered} disordered area(s)).`, players: [play.player, before], empires: [x.id], data: { from: before, pick, leaders, disordered } })
      if (markers.length) say(ctx, `${playerName(ctx, play.player)} also take the ${markers.length === 1 ? 'action marker' : `${markers.length} action markers`} still face down on the ${x.name}.`)
      if (x.capital) strikeDisorder(ctx, x.capital, 'a new dynasty')
    },
  },
}

// ---------------------------------------------------------------- Civilise and Destiny (batch 2)

type CivStep = Extract<Ctx['g']['step'], { kind: 'civilise' }>

/** The Civilise step of the empire the event is played on, which must be the acting one (an event for "this Civilise action"). */
function ownCivilise(ctx: Ctx, play: CeEventPlay, what: string): { step: CivStep; e: Empire } {
  const step = ctx.g.step
  const e = targetEmpire(ctx, play)
  if (step.kind !== 'civilise' || play.moment !== 'civilise' || !play.acting || play.acting.id !== e.id) fail(`${what}: play it on the empire whose Civilise this is.`)
  return { step, e }
}

/** The leaders an empire could promote with Maestro (c53): any unnamed leader in the cup, or a named leader of the age before or after. */
function maestroChoices(ctx: Ctx, play: CeEventPlay): EventChoice[] {
  const step = ctx.g.step
  const e = ctx.g.empires[play.target ?? '']
  if (!e || step.kind !== 'civilise' || play.acting?.id !== e.id || step.drawnLeader) return []
  try {
    promoteRoom(ctx, step, e)
  } catch {
    return []
  }
  const out: EventChoice[] = []
  const seen = new Set<string>()
  for (const id of cupContents(ctx)) {
    const c = LEADER_CUP.find((x) => x.id === id)!
    if (!c.types.length || seen.has(c.name)) continue
    seen.add(c.name)
    out.push({ id: `cup:${id}`, label: c.name })
  }
  const age = ageOfEmpire(e)
  for (const l of namedLeadersOf(ctx.g, cardOf(e))) if (Math.abs(l.age - age) === 1 && !ctx.g.namedUsed.includes(l.name) && !(ctx.g.printedStarts && namedUnavailable(ctx, e, l.name))) out.push({ id: `named:${l.name}`, label: `${l.name} (age ${l.age})` })
  return out
}

/** What The king is dead… (c159) may discard: the government and each religion; with Option 12 also nothing, for its extra temple. */
function kingChoices(ctx: Ctx, play: CeEventPlay): EventChoice[] {
  const e = ctx.g.empires[play.target ?? '']
  if (!e || play.acting?.id !== e.id || ctx.g.step.kind !== 'civilise') return []
  const out: EventChoice[] = []
  const gov = governmentOf(e)
  if (gov) out.push({ id: gov, label: `Discard ${ARTEFACT_BY_ID[gov]?.name ?? gov}` })
  for (const r of e.cardArtefacts.filter((id) => ARTEFACT_BY_ID[id]?.kind === 'religion')) out.push({ id: r, label: `Discard ${ARTEFACT_BY_ID[r]?.name ?? r}` })
  if (ctx.opts.deusVult) out.push({ id: 'none', label: 'Discard nothing (one more temple only)' })
  return out
}

/** Near Enough (c23): each start area may move to an adjacent land area that isn't a start area already. */
function nearEnoughChoices(ctx: Ctx, play: CeEventPlay): EventChoice[] {
  const step = ctx.g.step
  const e = ctx.g.empires[play.target ?? '']
  if (!e || step.kind !== 'setup' || step.empireId !== e.id || e.owner !== play.player) return []
  const starts = startsOf(e)
  const out: EventChoice[] = []
  for (const s of starts) {
    if (unitsIn(ctx, s, e.id).length || leadersIn(ctx, s, e.id).length) continue
    for (const n of neighbours(ctx, s)) if (isLand(ix(ctx), n) && !starts.includes(n)) out.push({ id: `${s}>${n}`, label: `${name(ctx, n)} instead of ${name(ctx, s)}` })
  }
  return out
}

const LATE_EFFECTS: Record<string, CeEventEffect> = {
  // c148: in this Civilise remove any number of leaders; Leader number +1; promote up to it.
  cabinetReshuffle: {
    at: ['civilise'],
    run(ctx, play) {
      const { step, e } = ownCivilise(ctx, play, 'Cabinet Reshuffle')
      if (step.stage > 1) fail('Cabinet Reshuffle: play it before the leaders part of Civilise is over.')
      addActionEffect(e, 'cabinetReshuffle', play.marker)
      say(ctx, `Cabinet Reshuffle: the ${e.name} may remove any number of leaders, and promote up to ${leaderNumber(ctx, e)} this Civilise.`)
    },
  },

  // c4: on an empire with a government: it removes a leader, then promotes one at once (only on your own empires: AMBIG-20).
  officialEnquiry: {
    at: ['civilise'],
    choices(ctx, play) {
      const e = ctx.g.empires[play.target ?? '']
      if (!e || play.acting?.id !== e.id || !governmentOf(e)) return []
      return leadersOf(ctx, e.id).map((l) => ({ id: l.id, label: `Remove ${l.named ? l.name : `the ${l.name}`} in ${name(ctx, l.area)}` }))
    },
    run(ctx, play) {
      const { step, e } = ownCivilise(ctx, play, 'Official Enquiry')
      if (!governmentOf(e)) fail(`Official Enquiry: the ${e.name} have no government.`)
      if (step.stage > 1) fail('Official Enquiry: play it before the leaders part of Civilise is over.')
      const l = play.choice ? ctx.g.leaders[play.choice] : undefined
      if (l) {
        if (l.empireId !== e.id) fail('Official Enquiry: remove one of this empire’s leaders.')
        loseLeader(ctx, l.id, 'removed by an official enquiry', false)
      }
      step.used.push('enquiry')
      say(ctx, `Official Enquiry: the ${e.name} may promote one more leader this Civilise.`)
    },
  },

  // c53: promote an unnamed leader of your choice, or a named leader one age early or late.
  maestro: {
    at: ['civilise'],
    sends: true,
    choices: maestroChoices,
    run(ctx, play) {
      const { step, e } = ownCivilise(ctx, play, 'Maestro')
      const choice = play.choice ?? ''
      if (!maestroChoices(ctx, play).some((o) => o.id === choice)) fail('Maestro: choose the leader.')
      step.drawnLeader = choice.startsWith('cup:') ? choice.slice(4) : choice
      step.stage = Math.max(step.stage, 1)
      say(ctx, `Maestro: the ${e.name} choose ${choice.startsWith('cup:') ? `a ${LEADER_CUP.find((x) => x.id === step.drawnLeader)?.name}` : choice.slice('named:'.length)} to lead them.`)
    },
  },

  // c159: discard a government and/or a religion this Civilise without disorder (Option 12: one more temple built and/or destroyed).
  kingIsDead: {
    at: ['civilise'],
    pick: 2,
    choices: kingChoices,
    run(ctx, play) {
      const { step, e } = ownCivilise(ctx, play, 'The king is dead…')
      if (step.stage > 0) fail('The king is dead…: play it before playing artefacts.')
      const ids = (play.choice ?? '').split('|').filter(Boolean)
      const religions = ids.filter((id) => ARTEFACT_BY_ID[id]?.kind === 'religion')
      if (religions.length > 1) fail('The king is dead…: one religion at most.')
      if (ids.includes('none') && ids.length > 1) fail('The king is dead…: discard something, or nothing.')
      for (const id of ids) {
        if (id === 'none') continue
        const def = ARTEFACT_BY_ID[id]
        dropFaith(ctx, e, id)
        if (ctx.opts.deusVult && def?.religion) e.renouncedReligions.push(def.religion)
        if (def?.religion && e.defenderOfFaith === def.religion) discardDefender(ctx, e)
        chronicle(ctx, { kind: 'abandon', text: `The king is dead: the ${e.name} quietly set aside ${def?.name ?? id}.`, empires: [e.id], data: { artefact: id, withCard: false, kingIsDead: true } })
      }
      if (ctx.opts.deusVult) {
        addActionEffect(e, 'kingIsDead', play.marker)
        say(ctx, `The king is dead: the ${e.name} may build one more temple and destroy one more this Civilise.`)
      }
    },
  },

  // c146: replace up to 5 units free (the REFORM parts that follow).
  reformArmy: {
    at: ['civilise'],
    run(ctx, play) {
      const { e } = ownCivilise(ctx, play, 'Reform the Army')
      addActionEffect(e, 'reformArmy', play.marker)
      say(ctx, `Reform the Army: the ${e.name} may replace up to 5 of their units this Civilise, at no cost.`)
    },
  },

  // c133: another empire's card artefact, played as if from the hand (the PLAY_ARTEFACT that follows).
  hiddenTreasure: {
    at: ['civilise'],
    run(ctx, play) {
      const x = targetEmpire(ctx, play)
      const step = ctx.g.step
      if (step.kind !== 'civilise' || step.stage > 0) fail('Hidden Treasure: play it while playing cards in Civilise.')
      const def = ARTEFACT_BY_ID[cardOf(x).artefact]
      if (!def) fail(`The ${x.name}’ card has no artefact.`)
      const counters = countersProblem(ctx, def)
      if (counters) fail(`Hidden Treasure: ${counters}`)
      step.used.push(`borrow:${x.cardId}`)
      say(ctx, `Hidden Treasure: ${playerName(ctx, play.player)} may play ${def.name} from the ${x.name}’ card.`)
    },
  },

  // c6: this Civilise, a green artefact may be played one age early or late.
  exoticArtefact: {
    at: ['civilise'],
    run(ctx, play) {
      const step = ctx.g.step
      if (step.kind !== 'civilise' || step.stage > 0) fail('Exotic Artefact: play it while playing cards in Civilise.')
      // Only worth it with a green artefact in hand that some empire's age misses by one.
      const near = (id: number) => {
        const def = ARTEFACT_BY_ID[cardById(id).artefact]
        if (!def || def.colour !== 'green' || !def.ages) return false
        return Object.values(ctx.g.empires).some((e) => !def.ages!.includes(ageOfEmpire(e)) && (def.ages!.includes(ageOfEmpire(e) - 1) || def.ages!.includes(ageOfEmpire(e) + 1)))
      }
      if (!ctx.g.players[play.player].hand.some(near)) fail('Exotic Artefact: you hold no green artefact one age out of its range.')
      step.used.push('exotic')
      say(ctx, 'Exotic Artefact: a green artefact may be played one age earlier or later this Civilise.')
    },
  },

  // c108: at the start of Destiny, play events and artefacts as if Civilising, then fill the hand.
  godsFavourite: {
    at: ['destiny'],
    sends: true,
    run(ctx, play) {
      const step = ctx.g.step
      if (step.kind !== 'destiny' || !play.acting) fail('Gods’ Favourite: play it at the start of your empire’s Destiny.')
      const e = targetEmpire(ctx, play)
      if (e.id !== play.acting.id) fail('Gods’ Favourite: play it on the empire whose Destiny this is.')
      ctx.g.step = { kind: 'civilise', marker: step.marker ?? '', player: play.player, empireId: e.id, stage: 0, used: [], leaderDraws: 0, drawnLeader: null, urbanised: [], favour: { marker: step.marker, limit: step.limit, extra: step.extra } }
      say(ctx, `Gods’ Favourite: the ${e.name} play events and artefacts as if Civilising before filling their hand.`)
    },
  },

  // c23: set up in a land area next to a start area instead.
  nearEnough: {
    at: ['setup'],
    choices: nearEnoughChoices,
    run(ctx, play) {
      const e = targetEmpire(ctx, play)
      const choice = play.choice ?? ''
      if (!nearEnoughChoices(ctx, play).some((o) => o.id === choice)) fail('Near Enough: choose a start area and the adjacent land area to set up in instead.')
      const [from, to] = choice.split('>')
      e.starts = startsOf(e).map((a) => (a === from ? to : a))
      chronicle(ctx, { kind: 'nearEnough', text: `Near enough: the ${e.name} set up in ${name(ctx, to)} instead of ${name(ctx, from)}.`, players: [e.owner], empires: [e.id], areas: [from, to], data: { from, to } })
    },
  },
}

Object.assign(CE_EVENT_EFFECTS_V9, LATE_EFFECTS)

// ---------------------------------------------------------------- Tribute upkeep

/**
 * Tribute markers (c27) after each action: one whose held area changed
 * control or whose neutral area did is removed, and the liberator — the
 * empire now controlling the area that changed, if any — loses 1 glory.
 */
export function sweepTributes(ctx: Ctx): void {
  const list = ctx.g.tributes
  if (!list?.length) return
  ctx.g.tributes = list.filter((t) => {
    const held = controller(ctx, t.held)
    const neutral = controller(ctx, t.neutral)
    if (held === t.empireId && neutral === t.neutralBy) return true
    const liberator = held !== t.empireId ? held : neutral
    const e = liberator && liberator !== 'kingdom' ? ctx.g.empires[liberator] : null
    if (e) addGlory(ctx, e.owner, -1, `breaking the tribute of ${name(ctx, t.neutral)} (Tribute)`, e)
    chronicle(ctx, { kind: 'tributeEnds', text: `The tribute of ${name(ctx, t.neutral)} to the ${ctx.g.empires[t.empireId]?.name ?? 'empire'} ends${e ? `: the ${e.name} broke it` : ''}.`, empires: [t.empireId, ...(e ? [e.id] : [])], areas: [t.held, t.neutral], data: { liberator: e?.id ?? null } })
    return false
  })
}

/** Production income from tribute (c27): each neutral area paying tribute to the empire, valued as if it held it. */
export function tributeIncome(ctx: Ctx, e: Empire): { area: AreaId; value: number }[] {
  return (ctx.g.tributes ?? []).filter((t) => t.empireId === e.id && controller(ctx, t.held) === e.id).map((t) => ({ area: t.neutral, value: areaIncome(ctx, e, t.neutral, { production: true }) }))
}
