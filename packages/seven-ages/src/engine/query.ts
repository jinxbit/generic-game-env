// Read-mostly helpers over the game: who controls what, what an empire may
// build, its Trade/Leader numbers and Range, which artefact effects apply.
// Plus the few mutations every action shares (money, glory, disorder,
// removing units and leaders, moving along the Progress track) so the rules
// for them live in one place.

import { ARTEFACT_BY_ID } from '../data/artefacts.ts'
import { cardById } from '../data/cards/index.ts'
import { TYPED_LATER } from '../data/leaders.ts'
import { ageOf, BEYOND, LAST_LEVEL, maxCityValue, MONEY_CAP, nextCityValue } from '../data/progress.ts'
import { COMMON_POOL, COLOUR_MIX_OVERRIDES, COUNTER_MIX, KINGDOM_MIX, parseCounterSet, STATS, UNIT_TYPES } from '../data/units.ts'
import type { AreaId, AreaState, Card, Empire, EmpireId, EmpireSpecials, GameData, GloryEntry, ImmediateGlory, Leader, LeaderType, PlayerId, Religion, Unit, UnitClass, UnitId, UnitRef, UnitStats, UnitType } from '../types.ts'
import { chronicle, fail, playerName, power, say, sorted, whenOf, type Ctx } from './context.ts'
import { indexMap, isLand, isOcean, type MapIndex } from './map.ts'
import { V10_FIELDS, V8_FIELDS } from '../data/cards/ce/specials.ts'

/**
 * The type a hidden-information viewer sees for another player's counter that
 * isn't on top of its stack (redact in ../rules.ts): only the top counter of
 * a stack is visible, the rest show as this. Never built or moved by the rules;
 * it exists so a redacted state still reads without lookups failing.
 */
export const HIDDEN_UNIT = 'hidden'

export const UNIT_TYPE: Record<string, UnitType> = {
  ...Object.fromEntries(UNIT_TYPES.map((t) => [t.id, t])),
  [HIDDEN_UNIT]: { id: HIDDEN_UNIT, name: 'Hidden counter', cls: 'infantry', line: HIDDEN_UNIT, level: 99 },
}

/** Turning a unit of type `from` into `to` is a downgrade: the older side of its counter (a cannon back to an archer). */
export function isDowngrade(from: string, to: string): boolean {
  return (UNIT_TYPE[to]?.level ?? 0) < (UNIT_TYPE[from]?.level ?? 0)
}

/** The key of an empire's stack in an area (GameData.stackTops). */
export function stackKey(area: AreaId, empireId: EmpireId | 'kingdom'): string {
  return `${area}|${empireId}`
}

/**
 * An empire's units in an area as a stack, top counter first: the last one
 * to move or be built there (GameData.stackTops), then the rest in the order they
 * came into the game. Only the top counter of another player's stack is
 * visible to the other players (redact in ../rules.ts). `among`: the area's
 * units, where the caller has them sorted by area already.
 */
export function stackOf(g: GameData, area: AreaId, empireId: EmpireId | 'kingdom', among: readonly Unit[] = Object.values(g.units)): Unit[] {
  const units = among.filter((u) => u.area === area && u.empireId === empireId && !u.aboard)
  const top = g.stackTops?.[stackKey(area, empireId)]
  const i = units.findIndex((u) => u.id === top)
  return i > 0 ? [units[i], ...units.slice(0, i), ...units.slice(i + 1)] : units
}

/** A unit just moved or was built into its area: it goes on top of its stack (the last unit to arrive is the top counter). */
export function arrived(g: GameData, unitId: UnitId): void {
  const u = g.units[unitId]
  if (!u || u.aboard) return
  g.stackTops = { ...(g.stackTops ?? {}), [stackKey(u.area, u.empireId)]: unitId }
}

/**
 * Keeps every stack's top counter valid after an action (run once per action,
 * so deterministic): a stack keeps its top while that counter is still in it;
 * one whose top left (or that formed some other way — a retreat, a set-up)
 * takes its newest unit; empty stacks are forgotten.
 */
export function settleStackTops(g: GameData): void {
  const tops: Record<string, string> = {}
  for (const u of Object.values(g.units)) {
    if (u.aboard) continue
    const key = stackKey(u.area, u.empireId)
    const kept = g.stackTops?.[key]
    const keep = kept && g.units[kept] && g.units[kept].area === u.area && g.units[kept].empireId === u.empireId && !g.units[kept].aboard
    tops[key] = keep ? kept : u.id
  }
  g.stackTops = tops
}

export function ix(ctx: Ctx): MapIndex {
  return indexMap(ctx.g.map)
}

export function empire(ctx: Ctx, id: EmpireId): Empire {
  const e = ctx.g.empires[id]
  if (!e) fail('That empire is not in play.')
  return e
}

export function cardOf(e: Empire): Card {
  return cardById(e.cardId)
}

/** An empire's start areas: the ones picked for a card with a start rule, else the card's named ones (03.009). */
export function startsOf(e: Empire): AreaId[] {
  return e.starts ?? cardById(e.cardId).empire.starts
}

const SPECIALS_ON = new WeakMap<Card, EmpireSpecials>()
const SPECIALS_OFF = new WeakMap<Card, EmpireSpecials>()
const SPECIALS_V8 = new WeakMap<Card, EmpireSpecials>()
const SPECIALS_V10 = new WeakMap<Card, EmpireSpecials>()
const INHERITED = new Map<string, EmpireSpecials>()

/**
 * A card's special as the engine runs it in this game. The EmpireSide fields
 * every card set may use (elites, free forts, convert, free manoeuvres,
 * galleys in oceans, desert/tundra glory) always count; the CE table
 * (`EmpireSide.specials`, data/cards/ce/specials.ts) only when the game has
 * specials on (rules version 2, `GameData.specials`), so a game started under
 * version 1 replays as it was played.
 */
export function specialsOfCard(g: GameData, card: Card): EmpireSpecials {
  const cache = !g.specials ? SPECIALS_OFF : g.lateSpecials ? SPECIALS_V10 : g.moreSpecials ? SPECIALS_V8 : SPECIALS_ON
  const hit = cache.get(card)
  if (hit) return hit
  const s = card.empire
  const base: EmpireSpecials = {}
  if (s.elites) base.elites = s.elites
  if (s.freeForts) base.freeForts = s.freeForts
  if (s.convert) base.convert = s.convert
  if (s.specialManoeuvres) base.manoeuvres = s.specialManoeuvres
  if (s.galleysInOcean) base.galleysInOcean = true
  if (s.countDesertTundra) base.harvestTerrains = ['desert', 'tundra']
  const out: EmpireSpecials = g.specials && s.specials ? { ...base, ...s.specials } : base
  // Rules version 8's fields (data/cards/ce/specials.ts) are text before it.
  if (!g.moreSpecials) for (const k of V8_FIELDS) delete out[k]
  if (!g.lateSpecials) for (const k of V10_FIELDS) delete out[k]
  cache.set(card, out)
  return out
}

export function specialsOf(ctx: Ctx, e: Empire): EmpireSpecials {
  const own = specialsOfCard(ctx.g, cardOf(e))
  const from = inheritedCard(ctx, e)
  if (!from) return own
  // Free State / Successor State (c99, c162): the special of the empire it started from, less that empire's
  // initial benefits (set-up elites, Manoeuvres, forts, conversion, artefacts, initial costs), plus its own.
  const key = `${e.cardId}:${from.id}:${ctx.g.lateSpecials ? 10 : 8}`
  const hit = INHERITED.get(key)
  if (hit) return hit
  const theirs: EmpireSpecials = { ...specialsOfCard(ctx.g, from) }
  for (const k of INITIAL_BENEFITS) delete theirs[k]
  if (theirs.costs) theirs.costs = theirs.costs.filter((c) => !c.initial)
  const out = { ...theirs, ...own }
  INHERITED.set(key, out)
  return out
}

/** Special fields that are initial benefits (set-up only), which a Free / Successor State doesn't inherit. */
const INITIAL_BENEFITS = ['elites', 'elitesByAge', 'manoeuvres', 'manoeuvresByAge', 'freeForts', 'convert', 'startsWith', 'mayStartWith', 'initialPromotion', 'noInitial', 'inherit'] as const satisfies readonly (keyof EmpireSpecials)[]

/** The card a Free / Successor State inherits from (`Empire.inherits`, rules version 8), or null. */
export function inheritedCard(ctx: Ctx, e: Empire): Card | null {
  return e.inherits && ctx.g.moreSpecials ? cardById(e.inherits) : null
}

/** The card whose glory icons (and immediate-glory box) the empire scores: its own, or for the Successor State (c162) the one it inherits. */
export function gloryCardOf(ctx: Ctx, e: Empire): Card {
  const from = inheritedCard(ctx, e)
  return from && specialsOfCard(ctx.g, cardOf(e)).inherit?.glory ? from : cardOf(e)
}

/** Whether a special's unit reference ('cavalry', 'chariot', 'ship'...) names this unit type. */
export function unitMatches(refs: UnitRef[], type: UnitType): boolean {
  return refs.some((r) => r === type.id || r === type.cls)
}

/** The empire is still in its starting age: 'initial' costs apply (03.020). */
export function inStartingAge(e: Empire): boolean {
  return ageOfEmpire(e) === e.startAge
}

/** Mark a once-per-turn/action special as used; false when it already was. */
export function claimSpecialOnce(e: Empire, key: string): boolean {
  const used = e.specialsUsed ?? []
  if (used.includes(key)) return false
  e.specialsUsed = [...used, key].slice(-40)
  return true
}

export function ageOfEmpire(e: Empire): number {
  return ageOf(e.level)
}

/** The game age: the age of the most advanced empire (03.004). 1 with none on the map. */
export function gameAge(ctx: Ctx): number {
  return Math.max(1, ...Object.values(ctx.g.empires).map(ageOfEmpire))
}

export function mostAdvancedLevel(ctx: Ctx): number | null {
  const levels = Object.values(ctx.g.empires).map((e) => e.level)
  return levels.length ? Math.max(...levels) : null
}

export function ownerOf(ctx: Ctx, empireId: EmpireId | 'kingdom'): PlayerId | null {
  if (empireId === 'kingdom') return null
  return ctx.g.empires[empireId]?.owner ?? null
}

export function empiresOf(ctx: Ctx, player: PlayerId): Empire[] {
  return Object.values(ctx.g.empires).filter((e) => e.owner === player)
}

// ---------------------------------------------------------------- units & areas

export function unitType(type: string): UnitType {
  const t = UNIT_TYPE[type]
  if (!t) fail(`Unknown unit type ${type}.`)
  return t
}

export function statsOf(unit: Unit): UnitStats {
  const shade = unit.set === 'kingdom' ? 'striped' : parseCounterSet(unit.set).shade
  return STATS[unit.type]?.[shade] ?? { front: 0, support: 0, move: 0 }
}

export function unitsIn(ctx: Ctx, area: AreaId, empireId?: EmpireId | 'kingdom'): Unit[] {
  if (ctx.unitsByArea) {
    const here = ctx.unitsByArea.get(area) ?? []
    return empireId === undefined ? [...here] : here.filter((u) => u.empireId === empireId)
  }
  return Object.values(ctx.g.units).filter((u) => u.area === area && (empireId === undefined || u.empireId === empireId))
}

export function unitsOf(ctx: Ctx, empireId: EmpireId | 'kingdom'): Unit[] {
  const kept = ctx.unitsByArea && ctx.known?.units
  if (kept) {
    // Sorted once for all empires: the computer player asks for each of them, many times a position.
    if (kept.of !== ctx.g.units) {
      const by = new Map<EmpireId | 'kingdom', Unit[]>()
      for (const id in ctx.g.units) {
        const u = ctx.g.units[id]
        const own = by.get(u.empireId)
        if (own) own.push(u)
        else by.set(u.empireId, [u])
      }
      Object.assign(kept, { of: ctx.g.units, by })
    }
    return kept.by.get(empireId)?.slice() ?? []
  }
  return Object.values(ctx.g.units).filter((u) => u.empireId === empireId)
}

export function leadersOf(ctx: Ctx, empireId: EmpireId): Leader[] {
  return Object.values(ctx.g.leaders).filter((l) => l.empireId === empireId)
}

export function leadersIn(ctx: Ctx, area: AreaId, empireId?: EmpireId): Leader[] {
  return Object.values(ctx.g.leaders).filter((l) => l.area === area && (empireId === undefined || l.empireId === empireId))
}

/** Empires (and 'kingdom') with units in an area. */
export function presentIn(ctx: Ctx, area: AreaId): (EmpireId | 'kingdom')[] {
  const out: (EmpireId | 'kingdom')[] = []
  if (ctx.unitsByArea) {
    for (const u of ctx.unitsByArea.get(area) ?? []) if (!out.includes(u.empireId)) out.push(u.empireId)
    return out
  }
  const units = ctx.g.units
  for (const k in units) {
    const u = units[k]
    if (u.area === area && !out.includes(u.empireId)) out.push(u.empireId)
  }
  return out
}

/**
 * The religion a Great Temple in the area makes it a holy site of (option 16,
 * 11.014), or null. Only while its marker is there, from rules version 24
 * (`GameData.tidyEnds`): before, a lost Great Temple still counted.
 */
export function greatTempleOf(ctx: Ctx, area: AreaId): Religion | null {
  const st = ctx.g.areas[area]
  if (!ctx.opts.artefactEffects || !st?.greatTemple) return null
  return ctx.g.tidyEnds && !st.artefacts.some((mk) => mk.id === 'greatTemple') ? null : st.greatTemple
}

/** Who controls an area (13.008): the empire holding it while its units are there. */
export function controller(ctx: Ctx, area: AreaId): EmpireId | 'kingdom' | null {
  return controllerOf(presentIn(ctx, area), ctx.g.areas[area]?.heldBy)
}

function controllerOf(present: (EmpireId | 'kingdom')[], held: EmpireId | 'kingdom' | null | undefined): EmpireId | 'kingdom' | null {
  if (present.length === 0) return null
  if (held && present.includes(held)) return held
  return present.length === 1 ? present[0] : null
}

/**
 * The areas an empire controls, in map order. Same answer as asking
 * `controller` of every area, but from one pass over the units (asking per
 * area walked every unit once per area: Harvest on the CE map spent seconds here).
 * An empire controls only areas its units are in: those it holds, and those
 * nobody else is in — so only its own areas are looked at.
 */
export function areasOf(ctx: Ctx, empireId: EmpireId): AreaId[] {
  const kept = ctx.unitsByArea && ctx.known?.areas
  if (kept) {
    // For all empires at once: whoever sorts a position ranks them all.
    if (!kept.size) everybodysAreas(ctx, kept)
    return kept.get(empireId)?.slice() ?? []
  }
  const { units, areas, map } = ctx.g
  /** Where it stands, and whether somebody else does too. */
  const own = new Map<AreaId, boolean>()
  for (const id in units) if (units[id].empireId === empireId) own.set(units[id].area, false)
  // Whether others are there too only matters where it doesn't hold the area.
  let unsure = false
  for (const id of own.keys()) if (areas[id]?.heldBy !== empireId) unsure = true
  if (unsure) for (const id in units) if (units[id].empireId !== empireId && own.has(units[id].area)) own.set(units[id].area, true)
  const order = mapOrder(map)
  const out: AreaId[] = []
  for (const [id, shared] of own) if (order.has(id) && (!shared || areas[id]?.heldBy === empireId)) out.push(id)
  out.sort((a, b) => order.get(a)! - order.get(b)!)
  return out
}

/** `areasOf` for every empire with units, into `out`. */
function everybodysAreas(ctx: Ctx, out: Map<EmpireId, readonly AreaId[]>): void {
  const { units, areas, map } = ctx.g
  /** Who stands in each area: one empire, or several. */
  const there = new Map<AreaId, EmpireId | 'kingdom' | Set<EmpireId | 'kingdom'>>()
  for (const id in units) {
    const { area, empireId } = units[id]
    const who = there.get(area)
    if (who === undefined) there.set(area, empireId)
    else if (typeof who !== 'string') who.add(empireId)
    else if (who !== empireId) there.set(area, new Set([who, empireId]))
  }
  const order = mapOrder(map)
  const by = new Map<EmpireId, AreaId[]>()
  for (const [area, who] of there) {
    const held = areas[area]?.heldBy
    const id = typeof who === 'string' ? who : held && who.has(held) ? held : null
    if (id === null || !order.has(area)) continue
    const own = by.get(id)
    if (own) own.push(area)
    else by.set(id, [area])
  }
  for (const [id, own] of by) out.set(id, own.sort((a, b) => order.get(a)! - order.get(b)!))
  // Nothing found is an answer too.
  if (!out.size) out.set('', [])
}

const MAP_ORDER = new WeakMap<GameData['map'], Map<AreaId, number>>()

/** Where each area comes in the map's list. */
function mapOrder(map: GameData['map']): Map<AreaId, number> {
  let order = MAP_ORDER.get(map)
  if (!order) MAP_ORDER.set(map, (order = new Map(map.areas.map((a, i) => [a.id, i]))))
  return order
}

export function landAreasOf(ctx: Ctx, empireId: EmpireId): AreaId[] {
  const m = ix(ctx)
  return areasOf(ctx, empireId).filter((a) => isLand(m, a))
}

/** Barbarian now (13.009): in an age its card's 'no cities' icon covers — every age for an icon with no age, from rules version 3. */
export function isBarbarian(ctx: Ctx, e: Empire): boolean {
  // A Free / Successor State has the city restrictions of the empire it inherits from (c99, c162).
  const card = (inheritedCard(ctx, e) ?? cardOf(e)).empire
  if (card.barbarianThroughout && ctx.g.barbarianIcons) return true
  return card.barbarianAges?.includes(ageOfEmpire(e)) ?? false
}

/** Number of distinct areas holding a leader of `type` — only one of each type benefits an area (08.029). */
export function leaderTypeCount(ctx: Ctx, empireId: EmpireId, type: LeaderType): number {
  const areas = new Set<AreaId>()
  for (const l of leadersOf(ctx, empireId)) if (l.types.includes(type) || (type === 'philosopher' && l.types.includes('religious') && hasEffect(ctx, empireId, 'judaism'))) areas.add(l.area)
  const golden = goldenAgeArea(ctx, empireId)
  if (golden && GOLDEN_AGE_TYPES.includes(type)) areas.add(golden)
  return areas.size
}

/** The types a named leader takes the stage with: those of `TYPED_LATER` were not known before rules version 56 (RULES.md AMBIG-100). */
export function typesOfNamed(ctx: Ctx, l: { name: string; types: LeaderType[] }): LeaderType[] {
  return TYPED_LATER.includes(l.name) && !ctx.g.printedSpecials ? [] : l.types
}

/**
 * The empire's leaders of a type that each bring something: one for each area
 * (08.029, rules version 56). Until then every leader did in the places that
 * ask here: an Artist's or Scientist's glory for an artefact placed near them,
 * an Artist's step in the artefacts category, a Religious leader's worth.
 */
export function workingLeaders(ctx: Ctx, empireId: EmpireId, type: LeaderType): Leader[] {
  const all = leadersOf(ctx, empireId).filter((l) => l.types.includes(type))
  return ctx.g.printedSpecials ? all.filter((l, i) => all.findIndex((x) => x.area === l.area) === i) : all
}

export function hasLeaderIn(ctx: Ctx, empireId: EmpireId, type: LeaderType, area: AreaId): boolean {
  if (GOLDEN_AGE_TYPES.includes(type) && goldenAgeArea(ctx, empireId) === area) return true
  return leadersIn(ctx, area, empireId).some((l) => l.types.includes(type) || (blitzkrieg(ctx, empireId) && (type === 'tactician' || type === 'strategist')))
}

/** Golden Age (c161, rules version 12): an artist, builder, philosopher and scientist in its area, not a leader. */
const GOLDEN_AGE_TYPES: LeaderType[] = ['artist', 'builder', 'philosopher', 'scientist']

/** The area of the empire's Golden Age marker, while it lasts: this turn, and while the empire holds the area. */
export function goldenAgeArea(ctx: Ctx, empireId: EmpireId): AreaId | null {
  const ga = ctx.g.goldenAge
  if (!ga || ga.empireId !== empireId || ga.turn !== ctx.g.turn) return null
  return controller(ctx, ga.area) === empireId ? ga.area : null
}

/** The Golden Age marker as the Builder it also is, for the leader's own power in Civilise (rules version 55, RULES.md AMBIG-80); null where it isn't. */
export function goldenBuilder(ctx: Ctx, empireId: EmpireId): Leader | null {
  const area = ctx.g.printedEvents ? goldenAgeArea(ctx, empireId) : null
  return area ? { id: 'golden', counter: 'golden', name: 'The Golden Age', types: GOLDEN_AGE_TYPES, named: false, empireId, area } : null
}

/** Blitzkrieg (c70, rules version 12): every leader of the empire is a Tactician and a Strategist this action. */
export function blitzkrieg(ctx: Ctx, empireId: EmpireId): boolean {
  const e = ctx.g.empires[empireId]
  return Boolean(e?.eventEffects?.length) && actionEffect(ctx, e, 'blitzkrieg')
}

/** Leaders counted for events and common units: an Administrator counts 2 (08.008, 04.033). */
export function leaderWeight(ctx: Ctx, empireId: EmpireId): number {
  return leadersOf(ctx, empireId).reduce((n, l) => n + (l.types.includes('administrator') ? 2 : 1), 0)
}

/** An empire's leaders as an event card counts them: an Administrator is two of them (Leader Types; rules version 55, RULES.md AMBIG-80). */
export function eventLeaders(ctx: Ctx, empireId: EmpireId): number {
  return ctx.g.printedEvents ? leaderWeight(ctx, empireId) : leadersOf(ctx, empireId).length
}

// ---------------------------------------------------------------- artefacts (option 16)

const AREA_ENTRIES = new WeakMap<GameData['areas'], [AreaId, AreaState][]>()

/**
 * Every area with its state, listed once for each copy of the game, for
 * whatever asks about the artefacts on the map: those checks (holds,
 * hasEffect) go through all areas thousands of times a move, and walking the
 * record itself was most of their time. The list holds the states themselves,
 * so changes made to one show. A game never gains or loses an area, and
 * nothing may replace a state: the rules don't, and the computer player's
 * trial copies (ai/goals/prize.ts) change theirs in place too.
 */
export function areaEntries(g: GameData): readonly [AreaId, AreaState][] {
  let list = AREA_ENTRIES.get(g.areas)
  if (!list) AREA_ENTRIES.set(g.areas, (list = Object.entries(g.areas)))
  return list
}

/** The artefact markers an empire holds (card + its map areas), whatever option 16 says. */
export function artefactMarkers(ctx: Ctx, empireId: EmpireId): string[] {
  const e = ctx.g.empires[empireId]
  if (!e) return []
  const out = [...e.cardArtefacts]
  for (const [, st] of areaEntries(ctx.g)) {
    const markers = st.artefacts
    for (let i = 0; i < markers.length; i++) if (markers[i].empireId === empireId) out.push(markers[i].id)
  }
  return out
}

/** Where the markers of an artefact lie on the map, on a sorted context, where they are looked up once for all; else undefined. */
export function markersOf(ctx: Ctx, id: string): readonly { area: AreaId; empireId: unknown }[] | undefined {
  const kept = ctx.unitsByArea && ctx.known?.markers
  if (!kept) return undefined
  if (kept.of !== ctx.g.areas) {
    kept.of = ctx.g.areas
    kept.by = new Map()
    for (const [area, st] of areaEntries(ctx.g)) for (const mk of st.artefacts) {
      const all = kept.by.get(mk.id)
      if (all) all.push({ area, empireId: mk.empireId })
      else kept.by.set(mk.id, [{ area, empireId: mk.empireId }])
    }
  }
  return kept.by.get(id) ?? []
}

/** Whether `artefactMarkers(ctx, e.id)` includes `id`, without building the list. */
function holdsMarker(ctx: Ctx, e: Empire, id: string): boolean {
  if (e.cardArtefacts.includes(id)) return true
  const kept = markersOf(ctx, id)
  if (kept) return kept.some((x) => x.empireId === e.id)
  const areas = areaEntries(ctx.g)
  for (let k = 0; k < areas.length; k++) {
    const markers = areas[k][1].artefacts
    for (let i = 0; i < markers.length; i++) if (markers[i].id === id && markers[i].empireId === e.id) return true
  }
  return false
}

/** Whether an empire holds an artefact marker (for prerequisites and glory). Blue benefits count (08.023). */
export function holds(ctx: Ctx, empireId: EmpireId, id: string): boolean {
  const e = ctx.g.empires[empireId]
  if (e && holdsMarker(ctx, e, id)) return true
  const blue = ctx.g.blueMarkers[id]
  return Boolean(e && ctx.opts.artefactEffects && blue !== undefined && e.level >= blue)
}

/**
 * Whether an artefact's EFFECTS apply to an empire: only with option 16
 * (08.021). Religions: only the dominant one (08.022), not under Religious
 * strife (13.016 — penalties still apply, see `religionPenalty`), and never
 * for a Socialist (13.015).
 */
export function hasEffect(ctx: Ctx, empireId: EmpireId, id: string): boolean {
  if (!ctx.opts.artefactEffects) return false
  const def = ARTEFACT_BY_ID[id]
  if (def?.kind === 'religion') {
    const e = ctx.g.empires[empireId]
    if (!e || dominantReligion(ctx, e) !== def.religion) return false
    if (e.religiousStrife) return false
    if (holds(ctx, empireId, 'socialism') && id !== 'socialism') return false
    return true
  }
  // Only a Capitalist, Democratic or Socialist empire with Renaissance has suffrage, wherever the marker is (rules version 46).
  if (id === 'universalSuffrage' && ctx.g.printedArtefacts) return holds(ctx, empireId, id) && holds(ctx, empireId, 'renaissance') && ['capitalism', 'democracy', 'socialism'].some((x) => holds(ctx, empireId, x))
  return holds(ctx, empireId, id)
}

/** A religion's penalty applies to its (dominant) empire even under strife, but not to Socialists (13.015). */
export function religionPenalty(ctx: Ctx, empireId: EmpireId, religion: Religion): boolean {
  if (!ctx.opts.artefactEffects) return false
  const e = ctx.g.empires[empireId]
  if (!e || dominantReligion(ctx, e) !== religion) return false
  return !holds(ctx, empireId, 'socialism')
}

export function religionsOf(e: Empire): Religion[] {
  return e.cardArtefacts.map((id) => ARTEFACT_BY_ID[id]).filter((a) => a?.kind === 'religion').map((a) => a.religion!)
}

export function dominantReligion(_ctx: Ctx, e: Empire): Religion | null {
  return religionsOf(e)[0] ?? null
}

export function governmentOf(e: Empire): string | null {
  return e.cardArtefacts.find((id) => ARTEFACT_BY_ID[id]?.kind === 'government') ?? null
}

/** Hindu empires ignore adverse powers of other religions (13.014); Socialists ignore all (13.015). */
export function immuneToReligion(ctx: Ctx, target: EmpireId): boolean {
  return hasEffect(ctx, target, 'hinduism') || hasEffect(ctx, target, 'socialism')
}

// ---------------------------------------------------------------- numbers on the card

/** One line of a number's make-up: where it comes from and what it adds. */
export interface NumberPart {
  label: string
  amount: number
}

/**
 * The empire's trade number and where it comes from: the card's (for its age,
 * when the card gives one per age), then each modifier. tradeNumber is the
 * sum, so an explanation built from this always adds up to what the rules use.
 */
export function tradeNumberParts(ctx: Ctx, e: Empire): NumberPart[] {
  // A Free / Successor State's trade number is that of the empire it started from (c99, c162).
  const from = inheritedCard(ctx, e)
  const card = (from && specialsOf(ctx, e).inherit?.trade ? from : cardOf(e)).empire
  const age = ageOfEmpire(e)
  const byAge = card.tradeByAge?.[age]
  const parts: NumberPart[] = [{ label: byAge !== undefined ? `Empire card (age ${age})` : 'Empire card', amount: byAge ?? card.trade }]
  if (religionPenalty(ctx, e.id, 'confucianism')) parts.push({ label: 'Confucianism', amount: -1 })
  if (hasEffect(ctx, e.id, 'pharos')) parts.push({ label: 'Pharos lighthouse', amount: 1 })
  if (hasEffect(ctx, e.id, 'printing')) parts.push({ label: 'Printing', amount: 1 })
  if (actionEffect(ctx, e, 'sweetDeal')) parts.push({ label: 'Sweet Deal', amount: 1 })
  const unis = universities(ctx, e.id)
  if (unis) parts.push({ label: `Great Universit${unis === 1 ? 'y' : 'ies'}${unis > 1 ? ` ×${unis}` : ''}`, amount: unis })
  // Special: a fort in the homeland (Zimbabweans, c42).
  const homelandFort = specialsOf(ctx, e).tradeWithHomelandFort
  if (homelandFort && e.homeland && ctx.g.areas[e.homeland]?.fort && controller(ctx, e.homeland) === e.id) parts.push({ label: 'Fort in the homeland (special)', amount: homelandFort })
  return parts
}

export function tradeNumber(ctx: Ctx, e: Empire): number {
  return tradeNumberParts(ctx, e).reduce((n, p) => n + p.amount, 0)
}

export function universities(ctx: Ctx, empireId: EmpireId): number {
  if (!ctx.opts.artefactEffects) return 0
  let n = 0
  for (const [, a] of areaEntries(ctx.g)) for (const m of a.artefacts) if (m.id === 'greatUniversity' && m.empireId === empireId) n++
  return n
}

/** The named leaders a card gives in this game: before rules version 61 without the ones it read past (`late`). */
export function namedLeadersOf(g: GameData, card: Card): NonNullable<Card['empire']['namedLeaders']> {
  return (card.empire.namedLeaders ?? []).filter((l) => !l.late || g.printedStarts)
}

export function leaderNumber(ctx: Ctx, e: Empire): number {
  // Cabinet Reshuffle (c148, rules version 9): +1 for the action it is played in.
  return cardOf(e).empire.leaders + (hasEffect(ctx, e.id, 'democracy') ? 1 : 0) + (actionEffect(ctx, e, 'cabinetReshuffle') ? 1 : 0)
}

/** Range in areas (05.002): the empire's age, +1 Judaism, +1 Railways. Satellites: everything (05.033). */
export function rangeOf(ctx: Ctx, e: Empire): number {
  if (hasEffect(ctx, e.id, 'satellites')) return 999
  return ageOfEmpire(e) + (hasEffect(ctx, e.id, 'judaism') ? 1 : 0) + (hasEffect(ctx, e.id, 'railways') ? 1 : 0) + (specialsOf(ctx, e).range ?? 0) + (actionEffect(ctx, e, 'sweetDeal') ? 1 : 0)
}

export function canCountIntoOcean(ctx: Ctx, e: Empire): boolean {
  const sotl = e.level >= 23 || hasEffect(ctx, e.id, 'rutters')
  if (!sotl || e.noShips) return false
  return ctx.opts.artefactEffects ? hasEffect(ctx, e.id, 'rutters') : true
}

/**
 * Who controls each area, from one pass over the units: the same answer as
 * `controller(ctx, area)` for any area, without walking every unit again per
 * area. Built per call by the range checks below, never kept between calls:
 * the engine changes `ctx.g` in place while it applies a move.
 */
function controllerLookup(ctx: Ctx): (area: AreaId) => EmpireId | 'kingdom' | null {
  const present = new Map<AreaId, (EmpireId | 'kingdom')[]>()
  for (const u of Object.values(ctx.g.units)) {
    const list = present.get(u.area)
    if (!list) present.set(u.area, [u.empireId])
    else if (!list.includes(u.empireId)) list.push(u.empireId)
  }
  return (area) => controllerOf(present.get(area) ?? [], ctx.g.areas[area]?.heldBy)
}

/** What a Range count needs to know about the counting empire, worked out once per check. */
interface RangeRules {
  controllerAt: (area: AreaId) => EmpireId | 'kingdom' | null
  oceans: boolean
  radio: boolean
}

function rangeRules(ctx: Ctx, e: Empire): RangeRules {
  return { controllerAt: controllerLookup(ctx), oceans: canCountIntoOcean(ctx, e), radio: hasEffect(ctx, e.id, 'radio') || Boolean(specialsOf(ctx, e).rangeThrough) }
}

/**
 * Smallest number of areas from `from` to any of `targets` (05.002): you may
 * count into, but not through, another empire's areas (unless Radio), and into
 * oceans only if the empire may (05.003). Returns Infinity when unreachable.
 */
export function distance(ctx: Ctx, e: Empire, from: AreaId, targets: Set<AreaId>, limit: number): number {
  if (targets.has(from)) return 0
  return distanceWith(ctx, e, rangeRules(ctx, e), from, targets, limit)
}

function distanceWith(ctx: Ctx, e: Empire, rules: RangeRules, from: AreaId, targets: Set<AreaId>, limit: number): number {
  if (targets.has(from)) return 0
  return countOut(ctx, e, rules, from, limit, (n) => targets.has(n))
}

/** Counts areas outwards from `from` (05.002), up to `limit`, showing each one reached to `stop`; the distance at which it says so, else Infinity. */
function countOut(ctx: Ctx, e: Empire, rules: RangeRules, from: AreaId, limit: number, stop: (area: AreaId) => boolean): number {
  const m = ix(ctx)
  const seen = new Set<AreaId>([from])
  let frontier = [from]
  for (let d = 1; d <= limit && frontier.length; d++) {
    const next: AreaId[] = []
    for (const a of frontier) {
      for (const n of m.neighbours.get(a) ?? []) {
        if (seen.has(n)) continue
        if (isOcean(m, n) && !rules.oceans) continue
        seen.add(n)
        if (stop(n)) return d
        const c = rules.controllerAt(n)
        const blocked = c !== null && c !== 'kingdom' && c !== e.id && !rules.radio
        if (!blocked) next.push(n)
      }
    }
    frontier = next
  }
  return Infinity
}

/** Whether any of `targets` is within Range of the empire (Explorer doubles Range from its area, 05.004). */
export function inRangeOfAreas(ctx: Ctx, e: Empire, targets: AreaId[]): boolean {
  if (hasEffect(ctx, e.id, 'satellites')) return true
  const set = new Set(targets)
  const base = rangeOf(ctx, e)
  const rules = rangeRules(ctx, e)
  for (const a of areasOf(ctx, e.id)) {
    const limit = hasLeaderIn(ctx, e.id, 'explorer', a) ? base * 2 : base
    if (distanceWith(ctx, e, rules, a, set, limit) <= limit) return true
  }
  return false
}

/** Every area within Range of the empire: those `inRangeOfAreas` says yes to, counted once from each area it holds instead of once more for every area asked about. */
export function areasInRange(ctx: Ctx, e: Empire): Set<AreaId> {
  if (hasEffect(ctx, e.id, 'satellites')) return new Set(ctx.g.map.areas.map((a) => a.id))
  const base = rangeOf(ctx, e)
  const rules = rangeRules(ctx, e)
  const out = new Set<AreaId>()
  for (const a of areasOf(ctx, e.id)) {
    out.add(a)
    countOut(ctx, e, rules, a, hasLeaderIn(ctx, e.id, 'explorer', a) ? base * 2 : base, (n) => (out.add(n), false))
  }
  return out
}

export function inRangeOfEmpire(ctx: Ctx, e: Empire, other: EmpireId): boolean {
  return inRangeOfAreas(ctx, e, areasOf(ctx, other))
}

/** Those of `among` within Range of the empire: the same answers as `inRangeOfEmpire` for each, but Range is counted out once for all of them. */
export function empiresInRange(position: Ctx, e: Empire, among: Empire[]): Empire[] {
  if (!among.length || hasEffect(position, e.id, 'satellites')) return among
  const ctx = sorted(position)
  const reach = areasInRange(ctx, e)
  return among.filter((x) => areasOf(ctx, x.id).some((a) => reach.has(a)))
}

/** The same for an empire that may still be being set up: with no area of its own to count from until its first unit is built, it counts from its start areas (rules version 55, RULES.md AMBIG-80). */
export function empiresNear(ctx: Ctx, e: Empire, among: Empire[]): Empire[] {
  if (areasOf(ctx, e.id).length) return empiresInRange(ctx, e, among)
  return among.filter((x) => startsOf(e).some((a) => distance(ctx, e, a, new Set(areasOf(ctx, x.id)), rangeOf(ctx, e)) !== Infinity))
}

/** Range from a single area (an artefact or leader) using the owning empire's Range (Oracle, Pharos, Temple of Diana, Scientists/Artists). */
export function inRangeFrom(ctx: Ctx, e: Empire, from: AreaId, targets: AreaId[]): boolean {
  if (hasEffect(ctx, e.id, 'satellites')) return true
  const limit = rangeOf(ctx, e)
  return distance(ctx, e, from, new Set(targets), limit) <= limit
}

// ---------------------------------------------------------------- unit pool

/**
 * The biggest city the empire may build now (08.044): its age's, a Builder's
 * the next age's (08.046). A capital with the special of c57 and c107 is one
 * level higher than its age allows, 5 in age 2 as the card says; before rules
 * version 56 it was the next age's, still 3 in age 2.
 */
export function cityLimit(ctx: Ctx, e: Empire, capital: boolean, builder = false): number {
  const age = ageOfEmpire(e)
  const higher = capital && Boolean(specialsOf(ctx, e).capitalOneHigher)
  if (higher && ctx.g.printedSpecials) return Math.max(nextCityValue(maxCityValue(age)), maxCityValue(age + (builder ? 1 : 0)))
  return maxCityValue(age + (builder || higher ? 1 : 0))
}

/** How many counters of a line a counter set has. */
export function poolSize(g: Pick<GameData, 'manifestUnits'>, set: string, line: string): number {
  const { colour, shade } = parseCounterSet(set)
  return (g.manifestUnits ? undefined : COLOUR_MIX_OVERRIDES[`${colour}-${shade}`]?.[line]) ?? COUNTER_MIX[shade][line] ?? 0
}

export function poolLeft(ctx: Ctx, e: Empire, line: string): number {
  const kept = ctx.unitsByArea && ctx.known?.pools
  const key = `${e.counterSet}|${line}`
  let left = kept?.get(key)
  if (left === undefined) {
    left = poolSize(ctx.g, e.counterSet, line)
    const { units } = ctx.g
    for (const id in units) if (units[id].set === e.counterSet && UNIT_TYPE[units[id].type]?.line === line) left--
    kept?.set(key, left)
  }
  return left
}

/**
 * Black kingdom counters of a line not on the map (Option 10, data/units.ts
 * KINGDOM_MIX). Unlimited (Infinity) in a game from before rules version 20
 * (`GameData.kingdomPool`, RULES.md AMBIG-32). Lines with no kingdom counter
 * (elephants, nukes, Star Wars) have none.
 */
export function kingdomPoolLeft(ctx: Ctx, line: string): number {
  if (!ctx.g.kingdomPool) return Infinity
  const used = Object.values(ctx.g.units).filter((u) => u.empireId === 'kingdom' && UNIT_TYPE[u.type]?.line === line).length
  return (KINGDOM_MIX[line] ?? 0) - used
}

/** Highest progress level whose units the empire may build (Great University +1 each, 04.038; Mechanica Miraculum c61 +4 for one action). */
export function buildLevel(ctx: Ctx, e: Empire): number {
  return e.level + universities(ctx, e.id) + (actionEffect(ctx, e, 'mechanica') ? 4 : 0)
}

/** The argument of a card effect named `<prefix>:<arg>` in force this action (Breakthrough's empire, Cyberthief's thief...), or null. */
export function actionEffectArg(ctx: Ctx, e: Empire, prefix: string): string | null {
  const step = ctx.g.step as { marker?: string | null }
  if (!step.marker || !e.eventEffects?.length) return null
  const hit = e.eventEffects.find((x) => x.marker === step.marker && x.effect.startsWith(`${prefix}:`))
  return hit ? hit.effect.slice(prefix.length + 1) : null
}

/** La Belle Alliance (c77, rules version 13): the two empires are allied this turn. */
export function allied(ctx: Ctx, a: string, b: string): boolean {
  const tc = ctx.g.turnCards
  if (!tc?.alliances || tc.turn !== ctx.g.turn || a === b) return false
  return tc.alliances.some(([x, y]) => (x === a && y === b) || (x === b && y === a))
}

/**
 * Whether a card event played for this action is in force for the empire
 * (`Empire.eventEffects`, rules version 7): Mercenaries, Mechanica
 * Miraculum, Mass Mobilisation, Patrie en Danger. It lasts while the step is
 * the action of the marker it was played in.
 */
export function actionEffect(ctx: Ctx, e: Empire, effect: string): boolean {
  if (!e.eventEffects?.length) return false
  const step = ctx.g.step as { marker?: string | null }
  return Boolean(step.marker) && e.eventEffects.some((x) => x.effect === effect && x.marker === step.marker)
}

/** Mercenaries (c3): the empires in Range whose builds this empire may copy this action (itself included). */
function mercenaryModels(ctx: Ctx, e: Empire): Empire[] {
  if (!actionEffect(ctx, e, 'mercenaries')) return [e]
  // Range is counted out once for all the unit types and areas asked about.
  const kept = ctx.unitsByArea && ctx.known?.models
  let models = kept?.get(e.id)
  if (!models) {
    const others = Object.values(ctx.g.empires).filter((x) => x.id !== e.id)
    models = [e, ...(ctx.g.printedEvents ? empiresNear(ctx, e, others) : empiresInRange(ctx, e, others))]
    kept?.set(e.id, models)
  }
  return models
}

/**
 * Why the empire can't build a type now, split in two: `never` — out of its
 * reach for now (its progress level), so the view doesn't offer it at all —
 * and `blocked`, every other reason, which the view shows on a disabled button.
 * The type is buildable exactly when both are empty (mayBuildType).
 */
export interface Problems {
  never: string | null
  blocked: string[]
}

/** The class the printed unit chart counts a type in: Elephants are cavalry, Nukes and Star Wars aircraft (from rules version 60, AMBIG-180). */
export function chartClass(ctx: Ctx, type: UnitType): UnitClass {
  if (!ctx.g.printedProduction) return type.cls
  return type.cls === 'elephant' ? 'cavalry' : type.cls === 'nuke' || type.cls === 'starwars' ? 'aircraft' : type.cls
}

/** The kinds of unit an empire can't build for now: its card's icons until a trade lifts them (04.028), and specials in its starting age. */
export function bannedKind(ctx: Ctx, e: Empire, type: UnitType): string[] {
  const out: string[] = []
  const cls = chartClass(ctx, type)
  // Mercenaries (c3): any empire in Range may lend its cavalry and ships.
  const models = mercenaryModels(ctx, e)
  if (specialsOf(ctx, e).noInitial?.includes(cls) && inStartingAge(e)) out.push(`${e.name} can't build ${cls} in their starting age (special).`)
  if (cls === 'cavalry' && models.every((x) => x.noCavalry)) out.push(`${e.name} can't build cavalry until it trades with an empire that can (04.028).`)
  if (cls === 'ship' && models.every((x) => x.noShips)) out.push(`${e.name} can't build ships until it trades with an empire that can (04.028).`)
  return out
}

export function typeProblems(ctx: Ctx, e: Empire, type: UnitType): Problems {
  const out: Problems = { never: null, blocked: [] }
  if (type.cls === 'elephant' || type.cls === 'nuke' || type.cls === 'starwars') return out // common units: see production.ts
  const sotlByRutters = type.shipOfTheLine && hasEffect(ctx, e.id, 'rutters')
  const sp = specialsOf(ctx, e)
  // Specials: some units from a lower level, some not in the starting age.
  const level = Math.min(type.level, ...(sp.buildFrom ?? []).filter((b) => unitMatches(b.units, type)).map((b) => b.level))
  // Mercenaries (c3): any empire in Range may lend its reach (its progress level; bannedKind for its cavalry and ships).
  const models = mercenaryModels(ctx, e)
  const reach = Math.max(buildLevel(ctx, e), ...models.slice(1).map((x) => buildLevel(ctx, x)))
  if (level > reach && !sotlByRutters) out.never = `${type.name} needs progress level ${level}.`
  out.blocked.push(...bannedKind(ctx, e, type))
  if (poolLeft(ctx, e, type.line) < 1) out.blocked.push(`No ${type.name} counters left in the ${e.counterSet} unit pool.`)
  return out
}

export function mayBuildType(ctx: Ctx, e: Empire, type: UnitType): string | null {
  const p = typeProblems(ctx, e, type)
  return p.never ?? p.blocked[0] ?? null
}

// ---------------------------------------------------------------- mutations shared by every action

export function addMoney(e: Empire, amount: number): void {
  e.money = Math.max(0, Math.min(MONEY_CAP, e.money + amount))
}

/** Glory for a player (can't go below 0, 11.006). Option 11: comes out of the glory bank. */
export function addGlory(ctx: Ctx, player: PlayerId, amount: number, why: string, empire?: Empire): void {
  if (amount === 0) return
  const p = ctx.g.players[player]
  if (!p) return
  let delta = amount
  if (delta < 0) delta = -Math.min(p.glory, -delta)
  if (ctx.g.gloryBank !== null && delta > 0) {
    // "If a player earns glory and there is none remaining available, the game ends"; before rules version 57 it did as the last marker was taken.
    const short = ctx.g.printedGlory ? delta > ctx.g.gloryBank : delta >= ctx.g.gloryBank
    delta = Math.min(delta, ctx.g.gloryBank)
    ctx.g.gloryBank -= delta
    if (short && !ctx.g.ended) ctx.g.ended = { reason: 'The glory markers ran out (Option 11).' }
  } else if (ctx.g.gloryBank !== null && delta < 0) {
    ctx.g.gloryBank -= delta
  }
  p.glory += delta
  if (delta === 0) return
  // Glory won or lost outside the Harvest (whose own event tells it), as a chronicle event (Lior, 11 Dec 2026).
  if (why !== 'Harvest glory') chronicle(ctx, { kind: 'glory', text: `${empire ? `The ${empire.name}` : playerName(ctx, player)} ${delta > 0 ? (empire ? 'win' : 'wins') : empire ? 'lose' : 'loses'} ${Math.abs(delta)} glory (${why.replace(/^immediate glory: /, '')}).`, players: [player], ...(empire ? { empires: [empire.id] } : {}), data: { glory: delta, why } })
  say(ctx, `${playerName(ctx, player)} ${delta > 0 ? 'gains' : 'loses'} ${Math.abs(delta)} glory (${empire ? `${empire.name}: ` : ''}${why}).`)
  // A record for the Harvest report (engine/harvest.ts); the rules never read it.
  const entry: GloryEntry = { turn: ctx.g.turn, when: whenOf(ctx), player, n: delta, why, ...(empire ? { empireId: empire.id } : {}) }
  ctx.g.turnGlory = [...(ctx.g.turnGlory ?? []), entry]
}

export function empireGlory(ctx: Ctx, e: Empire, amount: number, why: string): void {
  // Ride to Glory / Glory Now! (c135, c136; rules version 12): immediate glory doubled (tripled with both) until the end of the turn.
  const gm = ctx.g.gloryMods?.turn === ctx.g.turn ? ctx.g.gloryMods : null
  const now = Boolean(gm?.now?.includes(e.id))
  const f = gm && amount > 0 ? (now ? (gm.ride ? 3 : 2) : gm.ride ? 2 : 1) : 1
  addGlory(ctx, e.owner, amount * f, f > 1 ? `${why} (×${f})` : why, e)
}

/**
 * Disorder a land area (13.007). Neutral areas can't be; Pantheist leaders
 * protect their areas (13.011); Just rule and Confucianism may avoid it with a
 * card pick (13.012-13.013). Returns whether the area is now disordered.
 */
export function disorder(ctx: Ctx, area: AreaId, why: string): boolean {
  const a = ctx.g.areas[area]
  const m = ix(ctx)
  if (!a || !isLand(m, area) || a.disordered) return false
  const c = controller(ctx, area)
  if (c === null || c === 'kingdom') return false
  const e = ctx.g.empires[c]
  if (hasEffect(ctx, c, 'pantheism') && leadersIn(ctx, area, c).length > 0) {
    power(ctx, 'pantheism', { text: `Pantheism spares ${m.area.get(area)!.name} of the ${e.name} from disorder: a leader is there.`, empires: [c], areas: [area], data: { why } })
    return false
  }
  if (ctx.opts.artefactEffects && e.cardArtefacts.includes('justRule')) {
    const pick = drawCheck(ctx)
    const max = leadersOf(ctx, c).length
    if (pick <= max) {
      power(ctx, 'justRule', { text: `Just rule spares ${m.area.get(area)!.name} of the ${e.name} from disorder (picked ${pick}, needed ${max} or less).`, empires: [c], areas: [area], data: { why, pick, needed: max } })
      return false
    }
    say(ctx, `Just rule doesn’t spare ${m.area.get(area)!.name}: picked ${pick}, needed ${max} or less.`)
  }
  if (hasEffect(ctx, c, 'confucianism')) {
    const pick = drawCheck(ctx)
    const min = ageOfEmpire(e)
    if (pick >= min) {
      power(ctx, 'confucianism', { text: `Confucian order spares ${m.area.get(area)!.name} of the ${e.name} from disorder (picked ${pick}, needed ${min} or more).`, empires: [c], areas: [area], data: { why, pick, needed: min } })
      return false
    }
    say(ctx, `Confucian order doesn’t spare ${m.area.get(area)!.name}: picked ${pick}, needed ${min} or more.`)
  }
  a.disordered = true
  chronicle(ctx, { kind: 'disorder', text: `${m.area.get(area)!.name} of the ${e.name} falls into disorder: ${why}.`, players: [e.owner], empires: [c], areas: [area], data: { why } })
  return true
}

/** Pick the top card of the deck for a check and discard it (08.004). Returns its value. */
export function drawCheck(ctx: Ctx): number {
  // Intervention (c138, rules version 12): a card put in place of the pick an event makes.
  const sub = ctx.g.intervention
  if (sub) {
    delete ctx.g.intervention
    const hand = ctx.g.players[sub.player]?.hand ?? []
    if (hand.includes(sub.cardId)) hand.splice(hand.indexOf(sub.cardId), 1)
    if (!ctx.g.discard.includes(sub.cardId)) ctx.g.discard.push(sub.cardId)
    say(ctx, `Intervention: ${cardById(sub.cardId).event.name} (${cardById(sub.cardId).value}) is used in place of the card picked.`)
    return cardById(sub.cardId).value
  }
  const id = drawCard(ctx)
  if (id === null) return 0
  ctx.g.discard.push(id)
  return cardById(id).value
}

/** The deck: every card of the game not in a hand, the discard pile, play or out of the game (13.005: an empty deck reshuffles the discards). */
export function deck(ctx: Ctx): number[] {
  const g = ctx.g
  const out = new Set<number>([...g.discard, ...g.removed, ...g.table])
  for (const p of Object.values(g.players)) for (const c of p.hand) out.add(c)
  for (const e of Object.values(g.empires)) out.add(e.cardId)
  for (const prompt of Object.values(g.secrets)) for (const v of Object.values(prompt)) collectCards(v, out)
  return g.cardIds.filter((c) => !out.has(c))
}

function collectCards(v: unknown, out: Set<number>): void {
  if (typeof v === 'number') out.add(v)
  else if (Array.isArray(v)) for (const x of v) collectCards(x, out)
  else if (v && typeof v === 'object' && 'cards' in v) collectCards((v as { cards: unknown }).cards, out)
}

/**
 * Draw one card at random from the deck (reshuffling the discards when it runs
 * out), or null if there are no cards at all. `wanted` narrows the draw to the
 * cards it holds for, while the deck has any.
 */
export function drawCard(ctx: Ctx, wanted?: (cardId: number) => boolean): number | null {
  let pool = deck(ctx)
  if (pool.length === 0 && ctx.g.discard.length > 0) {
    ctx.g.discard = []
    pool = deck(ctx)
    say(ctx, 'The deck ran out; the discard pile is shuffled into a new deck.')
  }
  if (pool.length === 0) return null
  const fit = wanted ? pool.filter(wanted) : pool
  return ctx.rng.pick(fit.length ? fit : pool)
}

export function drawInto(ctx: Ctx, player: PlayerId, count: number, wanted?: (cardId: number) => boolean): number[] {
  const drawn: number[] = []
  for (let i = 0; i < count; i++) {
    const c = drawCard(ctx, wanted)
    if (c === null) break
    ctx.g.players[player].hand.push(c)
    drawn.push(c)
  }
  // Nine Lives (c43, rules version 13) may send the last of them back.
  if (ctx.g.deepReactions && drawn.length) ctx.g.drawn = { player, cardId: drawn[drawn.length - 1], turn: ctx.g.turn }
  return drawn
}

export function takeFromHand(ctx: Ctx, player: PlayerId, cardId: number): void {
  const hand = ctx.g.players[player].hand
  const i = hand.indexOf(cardId)
  if (i < 0) fail('That card is not in your hand.')
  hand.splice(i, 1)
}

/** Remove a unit to its pool (lost, disbanded, discarded). Socialists gain 1 money (04.022). Elephants return to the common pool (04.019). */
export function removeUnit(ctx: Ctx, unitId: string): void {
  const u = ctx.g.units[unitId]
  if (!u) return
  delete ctx.g.units[unitId]
  for (const other of Object.values(ctx.g.units)) if (other.aboard === unitId) delete other.aboard
  if (u.empireId !== 'kingdom') {
    const e = ctx.g.empires[u.empireId]
    if (e && hasEffect(ctx, e.id, 'socialism')) addMoney(e, 1)
  }
  removeLoneLeaders(ctx)
}

/** A leader is lost when no unit of its empire is in its area (13.004). */
export function removeLoneLeaders(ctx: Ctx): void {
  const { units } = ctx.g
  const alone = new Set(Object.values(ctx.g.leaders))
  for (const id in units) {
    if (!alone.size) return
    const { area, empireId } = units[id]
    for (const l of alone) if (l.area === area && l.empireId === empireId) alone.delete(l)
  }
  for (const l of alone) loseLeader(ctx, l.id, 'left without troops')
}

/** Named leaders leave the game; unnamed go back to the cup (06.041, 08.024). */
export function loseLeader(ctx: Ctx, leaderId: string, why: string, died = true): void {
  const l = ctx.g.leaders[leaderId]
  if (!l) return
  delete ctx.g.leaders[leaderId]
  const e = ctx.g.empires[l.empireId]
  // Miracle Cure (c87, rules version 13) may keep it on the map: kept for this turn.
  const lost = ctx.g.deepReactions ? { leader: { ...l }, turn: ctx.g.turn } as NonNullable<GameData['lostLeaders']>[number] : null
  if (lost) ctx.g.lostLeaders = [...(ctx.g.lostLeaders ?? []).filter((x) => x.turn === ctx.g.turn), lost]
  // Special (Romans, c12): an elite marker is lost each time a leader dies.
  if (e && died && e.elites > 0 && specialsOf(ctx, e).elitesFromLiberation) {
    if (lost) lost.elite = true
    e.elites -= 1
    power(ctx, 'elitesFromLiberation', { text: `The ${e.name} lose an elite marker with ${l.name}.`, empires: [e.id], data: { leader: l.name } })
  }
  chronicle(ctx, { kind: 'leaderLost', text: `${l.name}${l.named ? '' : ` (${e?.name ?? 'an empire'})`} is gone: ${why}.`, empires: [l.empireId], areas: [l.area], data: { leader: l.name, named: l.named, types: l.types } })
  // Just rule is removed when the empire has no leaders (13.013); Defender of the faith too (13.018).
  if (e && leadersOf(ctx, e.id).length === 0) {
    if (e.cardArtefacts.includes('justRule')) {
      e.cardArtefacts = e.cardArtefacts.filter((x) => x !== 'justRule')
      say(ctx, `${e.name} lose Just rule: they have no leader left.`)
    }
    if (e.defenderOfFaith) discardDefender(ctx, e)
  }
}

/**
 * A religion or government leaves an empire's card. From rules version 46
 * (`GameData.printedArtefacts`) what lies on a religion goes with it: the
 * Defender of the faith, a holy war won, and a Heresy or Religious strife when
 * it was the dominant one; and Socialists gain from a government given up.
 */
export function dropFaith(ctx: Ctx, e: Empire, id: string): void {
  const def = ARTEFACT_BY_ID[id]
  const dominant = dominantReligion(ctx, e)
  if (!e.cardArtefacts.includes(id)) return
  e.cardArtefacts = e.cardArtefacts.filter((x) => x !== id)
  if (!ctx.g.printedArtefacts || !ctx.opts.artefactEffects) return
  if (def?.religion) {
    if (e.defenderOfFaith === def.religion) discardDefender(ctx, e)
    if (e.holyWarOnCard === def.religion) delete e.holyWarOnCard
    if (dominant === def.religion) {
      e.heresy = false
      e.religiousStrife = false
      e.cardArtefacts = e.cardArtefacts.filter((x) => x !== 'heresy' && x !== 'religiousStrife')
    }
  }
  if (def?.kind === 'government' && id !== 'socialism') socialistsGain(ctx, e, `${def.name} falls among the ${e.name}`)
}

/** Socialism: each other Socialist empire with `e` within its Range gains 1 glory, as `e` turns Socialist or gives up another government (rules version 46). */
export function socialistsGain(ctx: Ctx, e: Empire, why: string): void {
  if (!ctx.g.printedArtefacts || !ctx.opts.artefactEffects) return
  for (const x of Object.values(ctx.g.empires)) if (x.id !== e.id && hasEffect(ctx, x.id, 'socialism') && inRangeOfEmpire(ctx, x, e.id)) empireGlory(ctx, x, 1, why)
}

/** Whether the area counts as fortified for the empire: a fort, or its Great Wall's area and the land areas next to it (06.051). */
export function fortifiedFor(ctx: Ctx, area: AreaId, empireId: EmpireId | 'kingdom'): boolean {
  if (ctx.g.areas[area].fort) return true
  if (!ctx.opts.artefactEffects || empireId === 'kingdom') return false
  const m = ix(ctx)
  for (const [id, a] of areaEntries(ctx.g)) {
    if (!a.artefacts.length || !a.artefacts.some((mk) => mk.id === 'greatWall' && mk.empireId === empireId)) continue
    if (id === area || ((m.neighbours.get(id) ?? []).includes(area) && isLand(m, area))) return true
  }
  return false
}

export function discardDefender(ctx: Ctx, e: Empire): void {
  if (!e.defenderOfFaith) return
  const religion = e.defenderOfFaith
  e.defenderOfFaith = undefined
  e.cardArtefacts = e.cardArtefacts.filter((x) => x !== 'defenderOfFaith')
  ctx.g.holyWars = ctx.g.holyWars.filter((h) => h.religion !== religion)
  say(ctx, `${e.name} is no longer Defender of the faith.`)
}

/**
 * Move an empire along the Progress track (05.008, 10.001). Beyond 49 it
 * stays (05.014). Changing age clears its leaders (05.015) and the
 * artefacts that end with the age; entering age 7 removes all elephants
 * (04.031).
 */
export function setLevel(ctx: Ctx, e: Empire, target: number, why: string): void {
  const before = e.level
  if (before >= BEYOND && target < before) return
  let level = Math.max(1, Math.min(BEYOND, target))
  if (level === before) return
  e.level = level
  const oldAge = ageOf(before)
  const newAge = ageOf(level)
  const delta = level - before
  if (level > LAST_LEVEL && before <= LAST_LEVEL) {
    ctx.g.progressSeq += 1
    e.passed49At = ctx.g.progressSeq
    chronicle(ctx, { kind: 'pastHistory', text: `${e.name} pass beyond the last level of history.`, empires: [e.id] })
  }
  say(ctx, `${e.name} ${delta > 0 ? 'advance' : 'fall back'} ${Math.abs(delta)} level${Math.abs(delta) === 1 ? '' : 's'} to ${Math.min(level, LAST_LEVEL)}${level > LAST_LEVEL ? '+' : ''} (${why}).`)
  if (delta > 0) immediateGlory(ctx, e, 'progress', delta)
  if (newAge !== oldAge) onAgeChange(ctx, e, oldAge, newAge)
  level = e.level
}

/** All Elephants leave the map (04.031); from rules version 60 for good, those waiting in a Unit pool too. */
export function elephantsLeave(ctx: Ctx, why: string): void {
  const gone = Object.values(ctx.g.units).filter((u) => u.type === 'elephant')
  for (const u of gone) delete ctx.g.units[u.id]
  if (ctx.g.printedProduction) {
    ctx.g.elephantsGone = true
    for (const e of Object.values(ctx.g.empires)) delete e.elephants
  }
  if (gone.length) chronicle(ctx, { kind: 'unitsLost', text: `The age of elephants is over: ${gone.length === 1 ? 'an Elephant leaves' : `${gone.length} Elephants leave`} the map (${why}).`, areas: [...new Set(gone.map((u) => u.area))], data: { units: gone.length, types: gone.map((u) => u.type), why: 'age 7' } })
}

/** Whether the time of Elephants is over: an empire is in age 7 or, from rules version 60, any ever was. */
export const elephantsOver = (ctx: Ctx): boolean => Boolean(ctx.g.elephantsGone) || Object.values(ctx.g.empires).some((x) => ageOfEmpire(x) >= 7)

/** Whether the empire controls an area with an elephant symbol: its elephants are then in the empire's Unit pool, from level 10. */
export const hasElephantArea = (ctx: Ctx, e: Empire): boolean => areasOf(ctx, e.id).some((a) => ix(ctx).area.get(a)!.resources?.includes('elephant'))

/** Elephants nobody has on the map or, from rules version 60, in their own Unit pool from a trade. */
export function commonElephants(ctx: Ctx): number {
  return COMMON_POOL.elephant - Object.values(ctx.g.units).filter((u) => u.type === 'elephant').length - Object.values(ctx.g.empires).reduce((n, x) => n + (x.elephants ?? 0), 0)
}

function onAgeChange(ctx: Ctx, e: Empire, oldAge: number, newAge: number): void {
  chronicle(ctx, { kind: 'newAge', text: `${e.name} enter age ${newAge}.`, empires: [e.id], data: { from: oldAge, to: newAge } })
  for (const l of leadersOf(ctx, e.id)) loseLeader(ctx, l.id, `${e.name} left age ${oldAge}`, false)
  if (newAge >= 7 && ctx.opts.kingdomsUnits) {
    elephantsLeave(ctx, `${e.name} enter age ${newAge}`)
  }
  // Artefacts that end with the age (those on the map tell their own loss below; the world war's end too).
  const held = [...e.cardArtefacts]
  const printed = Boolean(ctx.g.printedArtefacts && ctx.opts.artefactEffects)
  const drop = (id: string) => (e.cardArtefacts = e.cardArtefacts.filter((x) => x !== id))
  if (ctx.opts.artefactEffects) {
    drop('concentratedOwnership')
    drop('revolution')
    e.religiousStrife = false
    drop('religiousStrife')
    if (e.holyWarOnCard) e.holyWarOnCard = undefined
    // A holy war on the map ends as the empire it is declared on leaves its age.
    if (printed) ctx.g.holyWars = ctx.g.holyWars.filter((h) => controller(ctx, h.area) !== e.id)
    const treaties = ctx.g.peaceTreaties.filter((t) => t.a === e.id || t.b === e.id)
    ctx.g.peaceTreaties = ctx.g.peaceTreaties.filter((t) => !treaties.includes(t))
    for (const t of treaties) say(ctx, `The peace treaty of the ${e.name} with the ${ctx.g.empires[t.a === e.id ? t.b : t.a]?.name ?? 'other side'} ends with their age.`)
    // World war ends when an empire enters a higher age than the black marker (13.020).
    if (ctx.g.worldWar !== null && newAge > ageOf(ctx.g.worldWar)) endWorldWar(ctx, e.id)
  } else {
    // Without option 16 red artefacts may be discarded when the empire leaves its age (08.021).
    e.cardArtefacts = e.cardArtefacts.filter((id) => ARTEFACT_BY_ID[id]?.colour !== 'red')
  }
  // Green artefacts outside their age range are discarded (08.020); from rules version 46 those of a religion, a government and a blue artefact too, as an empire falls back.
  const inAge = (id: string) => {
    const ages = ARTEFACT_BY_ID[id]?.ages
    return !ages || ages.includes(newAge) || (id === 'industrialRevolution' && newAge === 5 && holds(ctx, e.id, 'printing'))
  }
  for (const [areaId, a] of Object.entries(ctx.g.areas)) {
    a.artefacts = a.artefacts.filter((m) => {
      if (m.empireId !== e.id) return true
      const keep = inAge(m.id) || (ARTEFACT_BY_ID[m.id]?.colour === 'blue' && !printed)
      if (!keep) chronicle(ctx, { kind: 'artefactLost', text: `${ARTEFACT_BY_ID[m.id]?.name ?? m.id} of the ${e.name} in ${ix(ctx).area.get(areaId)!.name} passes into history with age ${newAge}.`, players: [e.owner], empires: [e.id], areas: [areaId], data: { artefact: m.id } })
      return keep
    })
  }
  if (printed) {
    for (const id of [...e.cardArtefacts]) if (ARTEFACT_BY_ID[id]?.kind && !inAge(id)) dropFaith(ctx, e, id)
    if (e.defenderOfFaith && !inAge('defenderOfFaith')) discardDefender(ctx, e)
  }
  e.cardArtefacts = e.cardArtefacts.filter((id) => {
    const def = ARTEFACT_BY_ID[id]
    if (!def || def.colour !== 'green' || def.kind) return true
    return !def.ages || def.ages.includes(newAge)
  })
  const gone = held.filter((id) => id !== 'worldWar' && !e.cardArtefacts.includes(id)).map((id) => ARTEFACT_BY_ID[id]?.name ?? id)
  if (gone.length) say(ctx, `${e.name} leave behind with age ${oldAge}: ${gone.join(', ')}.`)
}

export function endWorldWar(ctx: Ctx, endedBy: EmpireId | null): void {
  if (ctx.g.worldWar === null) return
  ctx.g.worldWar = null
  for (const e of Object.values(ctx.g.empires)) e.cardArtefacts = e.cardArtefacts.filter((x) => x !== 'worldWar')
  chronicle(ctx, { kind: 'worldWarEnds', text: 'The world war ends.' })
  const m = ix(ctx)
  for (const e of Object.values(ctx.g.empires)) {
    if (e.id === endedBy) continue
    const fertile = landAreasOf(ctx, e.id).filter((a) => m.area.get(a)!.terrain === 'fertile').length
    if (fertile) empireGlory(ctx, e, fertile, 'peace dividend')
  }
}

const CLASSIC_IMMEDIATE = new Set<string>(['progress', 'winTrade', 'tieTrade', 'liberateCity', 'takeArea', 'buildCity', 'artefact'])

const IMMEDIATE_WORDS: Partial<Record<ImmediateGlory['on'], string>> = {
  liberateLandAdvanced: 'land liberated from a more advanced empire',
  liberateLandAdvancedOther: 'land liberated from a more advanced empire',
  liberateCityAdvancedOther: 'city liberated from a more advanced empire',
  liberateLastArea: 'the last area of an empire liberated',
  landConflictWon: 'land conflict won',
  seaConflictWon: 'conflict won at sea',
  winTradeAdvanced: 'trade won against a more advanced empire',
  tradeProgress: 'progress gained in trade',
  liberateCityValue: 'city liberated',
  adjacentDiscard: 'a neighbouring empire discarded',
  assassinate: 'leader assassinated',
}

/** Immediate glory conditions on the empire's card (13.001). Never during Harvest glory. */
export function immediateGlory(ctx: Ctx, e: Empire, on: ImmediateGlory['on'], times = 1): void {
  if (ctx.g.step.kind === 'buyGlory' || ctx.g.step.kind === 'hocking') return
  for (const ig of gloryCardOf(ctx, e).empire.immediateGlory ?? []) {
    if (ig.on !== on || times <= 0) continue
    // The CE boxes beyond the original vocabulary score from rules version 8 (data/cards/ce/index.ts IMMEDIATE).
    if (!ctx.g.moreSpecials && !CLASSIC_IMMEDIATE.has(on)) continue
    empireGlory(ctx, e, ig.glory * times, `immediate glory: ${IMMEDIATE_WORDS[on] ?? on}`)
  }
}

export function homelandOf(e: Empire): AreaId | null {
  return e.homeland
}
