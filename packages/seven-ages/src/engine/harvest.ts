// Harvest glory (11.002-11.022): every empire scores the glory icons on its
// card against every other empire on the map. Bought glory (11.001) and
// Hocking (11.019) are in turn.ts, around this.

import { ARTEFACT_BY_ID, templeGlory } from '../data/artefacts.ts'
import { effectiveTerrain } from '../data/terrain.ts'
import type { AreaId, Card, Empire, EmpireId, GloryCategory, GloryEntry, GloryKind, Leader, PlayerId, Religion, Resource, UnitClass } from '../types.ts'
import { chronicle, halve, playerOrder, sorted, type Ctx } from './context.ts'
import { inRegion, isLand, isWater, siteReligions } from './map.ts'
import { areaIncome } from './production.ts'
import { addGlory, ageOfEmpire, areasOf, gameAge, gloryCardOf, goldenAgeArea, greatTempleOf, specialsOf, hasEffect, hasLeaderIn, inRangeFrom, ix, leaderTypeCount, workingLeaders, religionPenalty, religionsOf, unitsOf, unitType } from './query.ts'

/** Areas an empire counts for glory: controlled and not disordered, except its homeland (11.004) and Temple of Diana's Range (11.022). */
export function gloryAreas(ctx: Ctx, e: Empire, held: AreaId[] = areasOf(ctx, e.id)): AreaId[] {
  const g = ctx.g
  const diana = hasEffect(ctx, e.id, 'templeOfDiana') ? Object.entries(g.areas).find(([, a]) => a.artefacts.some((m) => m.id === 'templeOfDiana' && m.empireId === e.id))?.[0] : undefined
  return held.filter((a) => !g.areas[a].disordered || a === e.homeland || (diana && inRangeFrom(ctx, e, diana, [a])))
}

/** What a Religious leader adds to a religion (11.014): 1 and the value of its city, but from rules version 57 not of a city in disorder, which counts for nothing. */
function religiousLeaderValue(ctx: Ctx, l: Leader, areas: AreaId[]): number {
  return 1 + (ctx.g.printedGlory && !areas.includes(l.area) ? 0 : ctx.g.areas[l.area].city)
}

export function countsAsArea(ctx: Ctx, e: Empire, area: AreaId): boolean {
  const m = ix(ctx)
  const def = m.area.get(area)!
  if (def.kind !== 'land') return true
  const t = effectiveTerrain(def.terrain!, ageOfEmpire(e), ctx.g.climateCollapsed)
  // Specials make desert and/or tundra count (11.012).
  return (t !== 'desert' && t !== 'tundra') || Boolean(specialsOf(ctx, e).harvestTerrains?.includes(t))
}

function inEurope(ctx: Ctx, area: AreaId): boolean {
  const m = ix(ctx)
  const europe = m.map.europe
  return Boolean(europe && inRegion(m, area, europe))
}

/** 04.008: a disordered area within the Range of the empire's Temple of Diana counts, its temple and holy site too from rules version 46. */
function calmedByDiana(ctx: Ctx, e: Empire, area: AreaId): boolean {
  if (!ctx.g.printedArtefacts || !hasEffect(ctx, e.id, 'templeOfDiana')) return false
  const diana = Object.keys(ctx.g.areas).find((a) => ctx.g.areas[a].artefacts.some((mk) => mk.id === 'templeOfDiana' && mk.empireId === e.id))
  return Boolean(diana && inRangeFrom(ctx, e, diana, [area]))
}

/** Holy war artefacts add to an empire's total (06.071, rules version 46): those in areas it controls, and one it won onto its card. */
function holyWarArtefacts(ctx: Ctx, e: Empire): number {
  if (!ctx.g.printedArtefacts) return 0
  const areas = areasOf(ctx, e.id)
  return ctx.g.holyWars.filter((h) => areas.includes(h.area)).length + (e.holyWarOnCard ? 1 : 0)
}

/** Hinduism at a Harvest that brings `n` glory (11.021): +1 at 1 or less, −1 at 7 or more; from rules version 46 the penalty stays under Religious strife. */
function hinduGlory(ctx: Ctx, e: Empire, n: number): number {
  if (n <= 1) return hasEffect(ctx, e.id, 'hinduism') ? 1 : 0
  return n >= 7 && (ctx.g.printedArtefacts ? religionPenalty(ctx, e.id, 'hinduism') : hasEffect(ctx, e.id, 'hinduism')) ? -1 : 0
}

/** Religious value under option 12 (11.016): income of undisordered temple areas of that religion; a Religious leader doubles its area. */
export function religiousValue(ctx: Ctx, e: Empire, religion: Religion): number {
  const contests = ctx.unitsByArea && ctx.known?.contests
  if (!contests) return templeIncome(ctx, e, religion)
  const key = `temples of ${religion}`
  let values = contests.get(key)
  if (!values) contests.set(key, (values = new Map()))
  let v = values.get(e.id)
  if (v === undefined) values.set(e.id, (v = templeIncome(ctx, e, religion)))
  return v
}

function templeIncome(ctx: Ctx, e: Empire, religion: Religion): number {
  let v = 0
  for (const a of areasOf(ctx, e.id)) {
    const st = ctx.g.areas[a]
    if ((st.disordered && !calmedByDiana(ctx, e, a)) || st.temple?.religion !== religion) continue
    const income = areaIncome(ctx, e, a)
    v += hasLeaderIn(ctx, e.id, 'religious', a) ? income * 2 : income
  }
  return v
}

/** The empire's Artists by name, a Golden Age (c161, rules version 12: an artist too) among them: each adds 1 to its artefact glory (11.009). */
function artistsOf(ctx: Ctx, e: Empire): string[] {
  const golden = goldenAgeArea(ctx, e.id)
  const names = workingLeaders(ctx, e.id, 'artist').filter((l) => !ctx.g.printedSpecials || l.area !== golden).map((l) => (l.name.startsWith('Artist') ? l.name : `Artist ${l.name}`))
  return golden ? [...names, 'Golden Age'] : names
}

/** Areas the religion category counts without option 12 (11.014): "land, sea and ocean"; before rules version 57 land only. */
function religionAreas(ctx: Ctx, e: Empire, areas: AreaId[]): AreaId[] {
  return areas.filter((a) => countsAsArea(ctx, e, a) && (ctx.g.printedGlory || isLand(ix(ctx), a)))
}

/** Categories that no area counts in. */
const LANDLESS: ReadonlySet<GloryKind> = new Set<GloryKind>(['ships', 'cavalry', 'landUnits', 'progress', 'money'])

/** An empire's value in a glory category, compared with every other empire (11.002-11.016). null = can't compete. */
export function categoryValue(ctx: Ctx, e: Empire, cat: GloryCategory): number | null {
  const g = ctx.g
  const m = ix(ctx)
  const areas = LANDLESS.has(cat.kind) ? [] : gloryAreas(ctx, e)
  const units = (...classes: UnitClass[]) => unitsOf(ctx, e.id).filter((u) => classes.includes(unitType(u.type).cls)).length
  switch (cat.kind) {
    case 'cities':
      return areas.reduce((n, a) => n + g.areas[a].city, 0)
    case 'ships':
      return units('ship')
    case 'cavalry':
      // The cost chart on the map lists Elephants under cavalry; they count from rules version 57.
      return g.printedGlory ? units('cavalry', 'elephant') : units('cavalry')
    case 'landUnits':
      // Infantry, cavalry (Elephants among them) and missile units (glossary, "Land units").
      return units('infantry', 'cavalry', 'missile', 'elephant')
    case 'artefacts': {
      // 11.009: green − red; double blue with a Scientist / other green with an Artist there; before
      // rules version 39 also +1 per Artist, which now raises the category instead (gloryCategoriesOf).
      let v = 0
      for (const a of areas) {
        for (const mk of g.areas[a].artefacts) {
          if (mk.empireId !== e.id) continue
          const def = ARTEFACT_BY_ID[mk.id]
          const helper = def?.colour === 'blue' ? 'scientist' : 'artist'
          v += hasLeaderIn(ctx, e.id, helper, a) ? 2 : 1
        }
      }
      for (const id of e.cardArtefacts) {
        const def = ARTEFACT_BY_ID[id]
        if (def?.colour === 'red') v -= 1
        else if (def?.colour === 'green') v += 1
      }
      v += holyWarArtefacts(ctx, e)
      return g.artistCategory ? v : v + artistsOf(ctx, e).length
    }
    case 'progress':
      return e.level
    case 'money':
      return e.money
    case 'areas':
      return areas.filter((a) => {
        if (!countsAsArea(ctx, e, a)) return false
        const def = m.area.get(a)!
        if (cat.areaKind === 'land' && def.kind !== 'land') return false
        if (cat.areaKind === 'sea' && def.kind === 'land') return false
        return inRegion(m, a, cat.region ?? 'world')
      }).length
    case 'nonEuropean': {
      if (!e.capital || !inEurope(ctx, e.capital)) return null
      return areas.filter((a) => {
        if (inEurope(ctx, a) || !countsAsArea(ctx, e, a)) return false
        if (cat.areaKind === 'land') return isLand(m, a)
        if (cat.areaKind === 'sea') return isWater(m, a)
        return true
      }).length
    }
    case 'religion': {
      const r = cat.religion ?? religionsOf(e)[0]
      if (!r || !religionsOf(e).includes(r) || e.renouncedReligions.includes(r)) return null
      if (ctx.opts.deusVult) return religiousValue(ctx, e, r)
      // Core (11.014): eligible areas, +1 per Religious leader (+ its city's value).
      let v = religionAreas(ctx, e, areas).length
      for (const l of workingLeaders(ctx, e.id, 'religious')) v += religiousLeaderValue(ctx, l, areas)
      return v
    }
    default:
      return null
  }
}

/** One piece of how a category value was made: "Roma 2", "land 3", "Scientist ×2". */
export interface ValuePart {
  what: string
  n: number
}

/**
 * How `categoryValue` came to its number, for the Harvest report's
 * Categories tab: the same sums, itemised. Empty where the value explains
 * itself (units, progress, money).
 */
export function valueParts(ctx: Ctx, e: Empire, cat: GloryCategory): ValuePart[] {
  const g = ctx.g
  const m = ix(ctx)
  const held = areasOf(ctx, e.id)
  const areas = gloryAreas(ctx, e, held)
  const name = (a: AreaId) => m.area.get(a)?.name ?? a
  const uncounted = held.length - areas.length
  const disordered: ValuePart[] = uncounted ? [{ what: 'disordered, not counted', n: uncounted }] : []
  const landSea = (list: AreaId[]): ValuePart[] => {
    const land = list.filter((a) => isLand(m, a)).length
    return [...(land ? [{ what: 'land', n: land }] : []), ...(list.length - land ? [{ what: 'sea', n: list.length - land }] : [])]
  }
  switch (cat.kind) {
    case 'cities':
      return [...areas.filter((a) => g.areas[a].city > 0).map((a) => ({ what: name(a), n: g.areas[a].city })), ...disordered]
    case 'areas': {
      const counted = areas.filter((a) => {
        if (!countsAsArea(ctx, e, a)) return false
        const def = m.area.get(a)!
        if (cat.areaKind === 'land' && def.kind !== 'land') return false
        if (cat.areaKind === 'sea' && def.kind === 'land') return false
        return inRegion(m, a, cat.region ?? 'world')
      })
      const barren = areas.filter((a) => !countsAsArea(ctx, e, a) && inRegion(m, a, cat.region ?? 'world')).length
      return [...landSea(counted), ...(barren ? [{ what: 'desert/tundra, not counted', n: barren }] : []), ...disordered]
    }
    case 'nonEuropean': {
      if (!e.capital || !inEurope(ctx, e.capital)) return []
      const counted = areas.filter((a) => !inEurope(ctx, a) && countsAsArea(ctx, e, a) && (cat.areaKind === 'land' ? isLand(m, a) : cat.areaKind === 'sea' ? isWater(m, a) : true))
      return [...landSea(counted), ...disordered]
    }
    case 'artefacts': {
      const out: ValuePart[] = []
      for (const a of areas) {
        for (const mk of g.areas[a].artefacts) {
          if (mk.empireId !== e.id) continue
          const def = ARTEFACT_BY_ID[mk.id]
          const helper = def?.colour === 'blue' ? 'scientist' : 'artist'
          const doubled = hasLeaderIn(ctx, e.id, helper, a)
          out.push({ what: `${def?.name ?? mk.id}${doubled ? ` (${helper === 'scientist' ? 'Scientist' : 'Artist'} ×2)` : ''}`, n: doubled ? 2 : 1 })
        }
      }
      for (const id of e.cardArtefacts) {
        const def = ARTEFACT_BY_ID[id]
        if (def?.colour === 'red') out.push({ what: `${def.name} (red)`, n: -1 })
        else if (def?.colour === 'green') out.push({ what: `${def.name} (green)`, n: 1 })
      }
      const holyWars = holyWarArtefacts(ctx, e)
      if (holyWars) out.push({ what: 'Holy war', n: holyWars })
      if (!g.artistCategory) for (const what of artistsOf(ctx, e)) out.push({ what, n: 1 })
      return out
    }
    case 'religion': {
      const r = cat.religion ?? religionsOf(e)[0]
      if (!r) return []
      if (ctx.opts.deusVult) return templeParts(ctx, e, r)
      const out: ValuePart[] = landSea(religionAreas(ctx, e, areas)).map((p) => ({ ...p, what: `${p.what} areas` }))
      for (const l of workingLeaders(ctx, e.id, 'religious')) {
        const n = religiousLeaderValue(ctx, l, areas)
        out.push({ what: `Religious ${l.name}${n > 1 ? ` + city ${n - 1}` : ''}`, n })
      }
      return [...out, ...disordered]
    }
    default:
      return []
  }
}

/** religiousValue, itemised: each undisordered temple area's income, doubled by a Religious leader there. */
function templeParts(ctx: Ctx, e: Empire, religion: Religion): ValuePart[] {
  const m = ix(ctx)
  const out: ValuePart[] = []
  for (const a of areasOf(ctx, e.id)) {
    const st = ctx.g.areas[a]
    if ((st.disordered && !calmedByDiana(ctx, e, a)) || st.temple?.religion !== religion) continue
    const income = areaIncome(ctx, e, a)
    const doubled = hasLeaderIn(ctx, e.id, 'religious', a)
    out.push({ what: `${m.area.get(a)?.name ?? a} temple${doubled ? ' (Religious leader ×2)' : ''}`, n: doubled ? income * 2 : income })
  }
  return out
}

/** Philosophers (in different areas) break ties, then seat order from the First player (11.005). */
function tieOrder(ctx: Ctx): (a: Empire, b: Empire) => number {
  const order = playerOrder(ctx)
  return (a, b) => leaderTypeCount(ctx, b.id, 'philosopher') - leaderTypeCount(ctx, a.id, 'philosopher') || order.indexOf(a.owner) - order.indexOf(b.owner)
}

/** Rank of `e` (0 = most) among the competitors with a value > 0, or null if it scores nothing. Level empires of one player rank in the order of `values` (ownOrder). */
function rankOf(ctx: Ctx, e: Empire, values: Map<EmpireId, number>): number | null {
  const mine = values.get(e.id)
  if (mine === undefined || mine <= 0) return null
  return ranked(ctx, values).findIndex((x) => x.id === e.id)
}

/** The competitors with a value > 0, most first. */
function ranked(ctx: Ctx, values: Map<EmpireId, number>): Empire[] {
  const ties = tieOrder(ctx)
  return [...values.keys()].map((id) => ctx.g.empires[id]).filter((x) => values.get(x.id)! > 0).sort((a, b) => values.get(b.id)! - values.get(a.id)! || ties(a, b))
}

/**
 * "If two of your own empires tie for a particular category (after taking
 * Philosophers into account), you choose which is higher" (11.005). From rules
 * version 57 the choice is made for the player: the empire whose card pays the
 * most for the category goes first, which never brings less glory (RULES.md
 * AMBIG-120). Before, whichever empire was older went first.
 */
function ownOrder(ctx: Ctx, what: string, values: Map<EmpireId, number>): Map<EmpireId, number> {
  const g = ctx.g
  const level = [...values].map(([id, v]) => `${g.empires[id].owner} ${v}`)
  if (!g.printedGlory || new Set(level).size === level.length) return values
  const pays = new Map([...values.keys()].map((id) => {
    const x = g.empires[id]
    return [id, gloryCategoriesOf(ctx, x).find((c) => harvestWhat(x, c) === what)?.n ?? 0]
  }))
  return new Map([...values].sort(([a], [b]) => pays.get(b)! - pays.get(a)!))
}

/**
 * Glory a tie-breaker (11.005) decides for an empire in a ranked category, and
 * the empires of the same value it is decided against: `philosophers` those
 * parted from it by the number of Philosophers, `turnOrder` those with as many,
 * parted by whose player comes first in the turn order (never two empires of
 * one player).
 */
export interface TieGlory {
  glory: number
  philosophers: EmpireId[]
  turnOrder: EmpireId[]
}

/** What the tie-breakers do for an empire: glory it would lose were every level empire ahead of it, and glory it would gain were they all behind. */
export interface TieOutcome {
  wonByTie?: TieGlory
  lostByTie?: TieGlory
}

/** `e`'s TieOutcome among `values`, `pays` being the glory of a place (0 = most). */
function tieOutcome(ctx: Ctx, e: Empire, values: Map<EmpireId, number>, pays: (rank: number) => number): TieOutcome {
  const rank = rankOf(ctx, e, values)
  if (rank === null) return {}
  const order = playerOrder(ctx)
  const mine = leaderTypeCount(ctx, e.id, 'philosopher')
  const level = Object.values(ctx.g.empires)
    .filter((x) => x.id !== e.id && values.get(x.id) === values.get(e.id))
    .map((x) => ({ id: x.id, philosophers: mine - leaderTypeCount(ctx, x.id, 'philosopher'), seats: order.indexOf(x.owner) - order.indexOf(e.owner) }))
  // side 1: the level empires behind it; -1: those ahead.
  const against = (side: 1 | -1): TieGlory => {
    const philosophers = level.filter((x) => x.philosophers * side > 0).map((x) => x.id)
    const turnOrder = level.filter((x) => x.philosophers === 0 && x.seats * side > 0).map((x) => x.id)
    return { glory: Math.abs(pays(rank) - pays(rank + side * (philosophers.length + turnOrder.length))), philosophers, turnOrder }
  }
  const won = against(1)
  const lost = against(-1)
  return { ...(won.glory ? { wonByTie: won } : {}), ...(lost.glory ? { lostByTie: lost } : {}) }
}

const BONUS: Partial<Record<GloryKind, string>> = { ships: 'colossus', artefacts: 'hangingGardens', progress: 'greatLibrary', money: 'greatZimbabwe', cities: 'forbiddenCity' }

/**
 * One reason an empire's harvest glory went up or down — or, with `missed`,
 * a category it competed in and scored nothing for. The detail fields are for
 * the chronicle and the Harvest report (view/table/HarvestReport.tsx); the
 * rules read only `glory`.
 */
export interface HarvestLine {
  empireId: EmpireId
  what: string
  glory: number
  /** The empire's value in the category (cities, units, areas, sites…). */
  value?: number
  /** Its place among the empires scoring > 0 (1 = most), for ranked categories. */
  rank?: number
  /** How many places score in the category (its icon count). */
  places?: number
  /** The other competing empires' values, by empire. */
  rivals?: Record<EmpireId, number>
  /** Competed, scored nothing: too low a place, or a value of 0. */
  missed?: boolean
  /** The HarvestContest this line was ranked in (its `what`), for ranked categories. */
  contest?: string
}

/**
 * One ranked category as every competing empire stood in it: each one's value,
 * how it was made, and its place. Several empires may score the same contest
 * (each by its own card's places); their HarvestLines name it in `contest`.
 */
export interface HarvestContest {
  what: string
  competitors: HarvestCompetitor[]
}

export interface HarvestCompetitor {
  empireId: EmpireId
  value: number
  /** Place among the empires with a value > 0 (1 = most); absent at 0. */
  rank?: number
  parts?: ValuePart[]
  /** Philosophers (in different areas), the first tie-breaker (11.005). */
  philosophers: number
  /** Seat from the First player (0 = First), the second tie-breaker. */
  seat: number
}

/** Collects the contests of one Harvest as scoreEmpire meets them. */
type ContestSink = (what: string, cat: GloryCategory, values: Map<EmpireId, number>) => void

/** A card's glory icons: as printed from rules version 14, as first transcribed (land and total areas swapped) in a game started before it. */
export function gloryIconsOf(ctx: Ctx, card: Card): GloryCategory[] {
  return ctx.g.printedAreaIcons ? card.empire.glory : (card.empire.gloryBeforeV14 ?? card.empire.glory)
}

/**
 * The glory categories an empire scores at Harvest — its ambitions: the icons
 * on its card, plus Heimat's homeland (c157), the +1 categories of the wonders
 * it holds (11.020) and, from rules version 39, +1 artefacts for each of its
 * Artists (11.009, RULES.md AMBIG-49). The view shows these (view/ambitions.tsx).
 */
export function gloryCategoriesOf(ctx: Ctx, e: Empire): GloryCategory[] {
  const kept = ctx.unitsByArea && ctx.known?.categories
  if (!kept) return categoriesOf(ctx, e)
  const { empires, areas, leaders, units, turn } = ctx.g
  let known = kept.get(e)
  // A context made from a sorted one may have another game in it: only what was read from the same one counts.
  if (!known || known.g.empires !== empires || known.g.areas !== areas || known.g.leaders !== leaders || known.g.units !== units || known.g.turn !== turn) kept.set(e, (known = { g: { empires, areas, leaders, units, turn }, cats: categoriesOf(ctx, e) }))
  return known.cats.slice()
}

function categoriesOf(ctx: Ctx, e: Empire): GloryCategory[] {
  const cats = [...gloryIconsOf(ctx, gloryCardOf(ctx, e))]
  // Heimat (c157): its new homeland scores even if homeland isn't a category.
  if (e.heimat && !cats.some((c) => c.kind === 'homeland')) cats.push({ kind: 'homeland' })
  // 11.020: +1 glory categories (value 1 if none), up to 4 from rules version 46.
  if (ctx.opts.artefactEffects) {
    for (const [kind, art] of Object.entries(BONUS)) {
      if (!hasEffect(ctx, e.id, art!)) continue
      const i = cats.findIndex((c) => c.kind === kind)
      if (i >= 0) cats[i] = { ...cats[i], n: Math.min(ctx.g.printedArtefacts ? 4 : 3, (cats[i].n ?? 1) + 1) }
      else cats.push({ kind: kind as GloryKind, n: 1 })
    }
  }
  // 11.009: each Artist adds 1 to the artefacts category, a new one where the
  // card has none (the rulebook's example: the Huns score 1 with an Artist).
  const artists = ctx.g.artistCategory ? artistsOf(ctx, e).length : 0
  if (artists) {
    const i = cats.findIndex((c) => c.kind === 'artefacts')
    if (i >= 0) cats[i] = { ...cats[i], n: (cats[i].n ?? 1) + artists }
    else cats.push({ kind: 'artefacts', n: artists })
  }
  return cats
}

/**
 * What added each of `gloryCategoriesOf(ctx, e)` to the card's printed icons,
 * in the same order: the wonders (11.020) and Artists (11.009) whose +1 made or raised it, and
 * Heimat (c157) for its homeland; empty for an icon as printed, untouched.
 */
export function gloryCategorySources(ctx: Ctx, e: Empire): string[][] {
  const printed = gloryIconsOf(ctx, gloryCardOf(ctx, e))
  return gloryCategoriesOf(ctx, e).map((c, i) => {
    if (i >= printed.length && c.kind === 'homeland') return ['Heimat']
    const out: string[] = []
    const art = BONUS[c.kind]
    if (ctx.opts.artefactEffects && art && hasEffect(ctx, e.id, art)) out.push(ARTEFACT_BY_ID[art]?.name ?? art)
    if (ctx.g.artistCategory && c.kind === 'artefacts') out.push(...artistsOf(ctx, e))
    return out
  })
}

/** Score one empire's categories (11.002-11.016, 11.020); returns the lines. */
export function scoreEmpire(ctx: Ctx, e: Empire, contest?: ContestSink): HarvestLine[] {
  const lines: HarvestLine[] = []
  for (const cat of gloryCategoriesOf(ctx, e)) {
    const line = scoreCategory(ctx, e, cat, contest)
    if (line) lines.push(line)
  }
  return lines
}

/** Areas with the resource that would score for `e` if it held them (11.011): the same tests as scoreCategory's. */
export function resourceCounts(ctx: Ctx, e: Empire, resource: Resource, a: AreaId): boolean {
  const g = ctx.g
  const def = ix(ctx).area.get(a)!
  if (!def.resources?.includes(resource)) return false
  const anyAge7 = Object.values(g.empires).some((x) => ageOfEmpire(x) >= 7)
  if (resource === 'elephant') return !anyAge7
  if (resource === 'oil') return ageOfEmpire(e) >= 7
  if (resource === 'grain') return effectiveTerrain(def.terrain!, ageOfEmpire(e), g.climateCollapsed) === 'fertile' || ageOfEmpire(e) >= 5
  return true
}

/** One category's Harvest line for `e`, or null where it can't compete (a religion it doesn't hold, non-European areas without a European capital). */
function scoreCategory(ctx: Ctx, e: Empire, cat: GloryCategory, contest?: ContestSink): HarvestLine | null {
  if (cat.kind === 'homeland') {
    const held = e.homeland !== null && areasOf(ctx, e.id).includes(e.homeland)
    return { empireId: e.id, what: 'homeland', glory: held ? 1 : -1, value: held ? 1 : 0 }
  }
  if (cat.kind === 'resource') {
    const n = gloryAreas(ctx, e).filter((a) => resourceCounts(ctx, e, cat.resource!, a)).length
    return { empireId: e.id, what: `${cat.resource}`, glory: n, value: n, ...(n ? {} : { missed: true }) }
  }
  const { scored, values, rank, n } = placeIn(ctx, e, cat)
  if (!values.has(e.id)) return null
  const what = label(scored)
  contest?.(what, scored, values)
  const detail = { value: values.get(e.id)!, places: n, rivals: Object.fromEntries([...values].filter(([id]) => id !== e.id)), ...(rank !== null ? { rank: rank + 1 } : {}), contest: what }
  if (rank !== null && rank < n) return { empireId: e.id, what, glory: n - rank, ...detail }
  return { empireId: e.id, what, glory: 0, missed: true, ...detail }
}

/** What `scoreCategory` and `ambitionStanding` say of a category as two numbers, without what is told of it: the computer player asks many thousand times a move. */
export function categoryGlory(ctx: Ctx, e: Empire, cat: GloryCategory): { glory: number; most: number } {
  if (cat.kind === 'homeland') return { glory: scoreCategory(ctx, e, cat)!.glory, most: 1 }
  if (cat.kind === 'resource') return { glory: scoreCategory(ctx, e, cat)!.glory, most: [...ix(ctx).area.keys()].filter((a) => resourceCounts(ctx, e, cat.resource!, a)).length }
  const { values, rank, n } = placeIn(ctx, e, cat)
  if (!values.has(e.id)) return { glory: 0, most: cat.n ?? 1 }
  return { glory: rank !== null && rank < n ? n - rank : 0, most: n }
}

/** What all of an empire's categories pay it at a Harvest now: the sum of `scoreEmpire`. */
export function categoriesGlory(ctx: Ctx, e: Empire): number {
  let sum = 0
  for (const cat of gloryCategoriesOf(ctx, e)) {
    if (cat.kind === 'homeland' || cat.kind === 'resource') sum += scoreCategory(ctx, e, cat)!.glory
    else {
      const { values, rank, n } = placeIn(ctx, e, cat)
      if (values.has(e.id) && rank !== null && rank < n) sum += n - rank
    }
  }
  return sum
}

/** A ranked category with everybody's values in it, the empire's place (0 = most, null with a value of 0) and how many places pay. */
function placeIn(ctx: Ctx, e: Empire, cat: GloryCategory): { scored: GloryCategory; values: Map<EmpireId, number>; rank: number | null; n: number } {
  const g = ctx.g
  // Religion names the empire's own (dominant) one when the card doesn't.
  const r = cat.kind === 'religion' ? (cat.religion ?? religionsOf(e)[0]) : undefined
  const scored = r ? { ...cat, religion: r } : cat
  // What everyone has in the category is the same whoever's card it is on.
  const key = `${scored.kind}|${scored.areaKind ?? ''}|${scored.region ?? ''}|${r ?? ''}`
  const kept = ctx.unitsByArea && ctx.known?.contests
  let values = kept?.get(key)
  if (!values) {
    values = new Map<EmpireId, number>()
    for (const x of Object.values(g.empires)) {
      // Only empires sharing the religion compete (11.014).
      if (cat.kind === 'religion' && (!r || !religionsOf(x).includes(r))) continue
      const v = categoryValue(ctx, x, scored)
      if (v !== null) values.set(x.id, v)
    }
    values = ownOrder(ctx, label(scored), values)
    kept?.set(key, values)
  }
  const rank = rankOf(ctx, e, values)
  // Glory Plus / Glory Wilt (c33, c134; rules version 12): every numbered category one more / less this Harvest.
  const gm = g.gloryMods?.turn === g.turn ? g.gloryMods : null
  const n = Math.max(0, (cat.n ?? 1) + (cat.n !== undefined ? gm?.plus ?? 0 : 0))
  return { scored, values, rank, n }
}

/**
 * How one of an empire's ambitions stands right now — what it would score if
 * Harvest came now (view/Ambitions.tsx colours the chip and fills its dots):
 * - `out`: it would score nothing (too low a place, a value of 0, a lost
 *   homeland, no area with the resource, or it can't compete at all);
 * - `scoring`: it would score, but not all it could;
 * - `maxed`: it would score the most the category pays — 1st place in a
 *   ranked one, the homeland held, every area of the map that would count
 *   for the resource.
 */
export interface AmbitionStanding extends TieOutcome {
  status: 'out' | 'scoring' | 'maxed'
  /** Glory it would score (−1 for a lost homeland). */
  glory: number
  /** The most it could score: the places of a ranked category, 1 for homeland, the map's counting areas for a resource. */
  most: number
  /** Its place (1 = most) in a ranked category, when it has a value above 0. */
  rank?: number
  value?: number
}

/** `gloryCategoriesOf(ctx, e)`, each with its standing (AmbitionStanding), in the same order. */
export function ambitionStandings(ctx: Ctx, e: Empire): AmbitionStanding[] {
  return gloryCategoriesOf(ctx, e).map((cat) => ambitionStanding(ctx, e, cat))
}

/** How one of `e`'s categories stands now (AmbitionStanding). */
export function ambitionStanding(ctx: Ctx, e: Empire, cat: GloryCategory): AmbitionStanding {
  let values = new Map<EmpireId, number>()
  const l = scoreCategory(ctx, e, cat, (_what, _cat, v) => {
    values = v
  })
  if (!l) return { status: 'out', glory: 0, most: cat.n ?? 1 }
  const most = cat.kind === 'homeland' ? 1 : cat.kind === 'resource' ? [...ix(ctx).area.keys()].filter((a) => resourceCounts(ctx, e, cat.resource!, a)).length : l.places ?? 0
  const ties = tieOutcome(ctx, e, values, (rank) => Math.max(0, (l.places ?? 0) - rank))
  const status = l.glory <= 0 ? 'out' : l.glory >= most ? 'maxed' : 'scoring'
  return { status, glory: l.glory, most, ...(l.rank ? { rank: l.rank } : {}), ...(l.value !== undefined ? { value: l.value } : {}), ...ties }
}

/**
 * How one of `e`'s categories stands now with every empire competing in it —
 * what a Harvest now would rank (the ambition tooltip, view/table/AmbitionTip.tsx).
 * `line` is `e`'s line (null where it can't compete); `rows` each competitor's
 * value and place, most first, as harvestScoring's contests order them; empty
 * for homeland and resources, which aren't ranked.
 */
export function ambitionContest(ctx: Ctx, e: Empire, cat: GloryCategory): { line: HarvestLine | null; rows: { empireId: EmpireId; value: number; rank?: number }[] } {
  let values: Map<EmpireId, number> | null = null
  const line = scoreCategory(ctx, e, cat, (_what, _cat, v) => {
    values = v
  })
  if (!values) return { line, rows: [] }
  const vs: Map<EmpireId, number> = values
  const order = playerOrder(ctx)
  const place = new Map(ranked(ctx, vs).map((x, i) => [x.id, i + 1]))
  const rows = [...vs].map(([id, value]) => {
    const rank = place.get(id)
    return { empireId: id, value, ...(rank !== undefined ? { rank } : {}), seat: order.indexOf(ctx.g.empires[id].owner) }
  })
  rows.sort((a, b) => (a.rank ?? Infinity) - (b.rank ?? Infinity) || b.value - a.value || a.seat - b.seat)
  return { line, rows: rows.map(({ seat: _seat, ...r }) => r) }
}

/**
 * Glory an empire would take at a Harvest now beyond its card's categories:
 * its religion's lines (+1 per religious site, 11.014; temple glory under
 * option 12, 11.016b — a ranked contest, with its rows) and Hinduism's
 * ±1 (11.021), when it would apply. Glory cards played this turn are left out: they apply
 * only on the turn they're played. The ambitions show these after the
 * categories (view/Ambitions.tsx), the ambition tooltip their detail.
 * An empire whose religion has a holy site it could score but doesn't gets the
 * religious sites too, at 0, though the Harvest writes no line for them.
 */
export interface AmbitionExtra extends TieOutcome {
  what: string
  glory: number
  /** The most it could pay now: 1st place among the faithful for temples, every site of the religion on the map; absent for Hinduism. */
  most?: number
  value?: number
  rank?: number
  rows: { empireId: EmpireId; value: number; rank?: number }[]
}

export function ambitionExtras(ctx: Ctx, e: Empire): AmbitionExtra[] {
  if (!religionsOf(e).length) return []
  const contests = new Map<string, Map<EmpireId, number>>()
  const rel = religionLines(ctx, (what, _cat, values) => contests.set(what, values), e)
  const order = playerOrder(ctx)
  const most = new Map<string, number>()
  const unscored: AmbitionExtra[] = []
  for (const r of religionsOf(e)) {
    if (e.renouncedReligions.includes(r)) continue
    most.set(`temples of ${r}`, templeGlory(faithfulTo(ctx, r).length, 0))
    const what = `religious sites of ${r}`
    const sites = [...ix(ctx).area.keys()].filter((a) => isSiteOf(ctx, a, r))
    most.set(what, sites.length)
    if (sites.length && sitesCountFor(ctx, e, r) && !rel.some((l) => l.what === what)) {
      const mine = areasOf(ctx, e.id)
      unscored.push({ what, glory: 0, most: sites.length, value: sites.filter((a) => mine.includes(a)).length, rows: [] })
    }
  }
  const scored: AmbitionExtra[] = rel.map((l) => {
    const vs = contests.get(l.what)
    // Only temples are ranked, among all the faithful (`vs` holds each of them).
    const ties = vs ? tieOutcome(ctx, e, vs, (rank) => templeGlory(vs.size, rank)) : {}
    const rows = vs
      ? [...vs]
          .map(([id, value]) => {
            const r = rankOf(ctx, ctx.g.empires[id], vs)
            return { empireId: id, value, ...(r !== null ? { rank: r + 1 } : {}), seat: order.indexOf(ctx.g.empires[id].owner) }
          })
          .sort((a, b) => (a.rank ?? Infinity) - (b.rank ?? Infinity) || b.value - a.value || a.seat - b.seat)
          .map(({ seat: _seat, ...r }) => r)
      : []
    return { what: l.what, glory: l.glory, most: most.get(l.what), ...(l.value !== undefined ? { value: l.value } : {}), ...(l.rank ? { rank: l.rank } : {}), ...ties, rows }
  })
  const out = [...scored, ...unscored]
  if (religionsOf(e)[0] === 'hinduism') {
    const n = [...scoreEmpire(ctx, e), ...rel].reduce((sum, l) => sum + l.glory, 0)
    const adj = hinduGlory(ctx, e, n)
    if (adj) out.push({ what: 'Hinduism', glory: adj, value: n, rows: [] })
  }
  return out
}

/** What `ambitionExtras` comes to, without the places and rivals told: the computer player asks for it many thousand times a move. */
export function extrasGlory(ctx: Ctx, e: Empire): { religion: number; hinduism: number } {
  const religion = religionGlory(ctx, e)
  return { religion, hinduism: religionsOf(e)[0] === 'hinduism' ? hinduGlory(ctx, e, categoriesGlory(ctx, e) + religion) : 0 }
}

/** Its temples and holy sites alone, without what Hinduism makes of the whole Harvest, for which everything has to be scored. */
export function religionGlory(ctx: Ctx, e: Empire): number {
  if (!religionsOf(e).length) return 0
  return religionLines(ctx, undefined, e).reduce((n, l) => n + (e.renouncedReligions.some((r) => l.what.endsWith(` of ${r}`)) ? 0 : l.glory), 0)
}

/**
 * The scored ones of `ambitionExtras` with what the computer player's forecast reads of them (ai/analysis/potential.ts), in the same order: the rows
 * only where the empire has a temple that counts, most first.
 */
export function faithExtras(ctx: Ctx, e: Empire): { what: string; glory: number; rows: { empireId: EmpireId; value: number }[] }[] {
  if (!religionsOf(e).length) return []
  const contests = new Map<string, Map<EmpireId, number>>()
  const rel = religionLines(ctx, (what, _cat, values) => contests.set(what, values), e)
  const order = playerOrder(ctx)
  const seat = (id: EmpireId) => order.indexOf(ctx.g.empires[id].owner)
  const out = rel.map((l) => {
    const vs = contests.get(l.what)
    if (!vs || !((vs.get(e.id) ?? 0) > 0)) return { what: l.what, glory: l.glory, rows: [] }
    const rest = [...vs].filter(([, v]) => v <= 0).sort(([a, v], [b, w]) => w - v || seat(a) - seat(b))
    return { what: l.what, glory: l.glory, rows: [...ranked(ctx, vs).map((x): [EmpireId, number] => [x.id, vs.get(x.id)!]), ...rest].map(([empireId, value]) => ({ empireId, value })) }
  })
  if (religionsOf(e)[0] === 'hinduism') {
    const adj = hinduGlory(ctx, e, [...scoreEmpire(ctx, e), ...rel].reduce((sum, l) => sum + l.glory, 0))
    if (adj) out.push({ what: 'Hinduism', glory: adj, rows: [] })
  }
  return out
}

/** Religion icons on an empire's card: the ones of `gloryCategoriesOf` of that kind, as nothing adds or raises one. */
export const religionIconsOf = (ctx: Ctx, e: Empire): GloryCategory[] => gloryIconsOf(ctx, gloryCardOf(ctx, e)).filter((c) => c.kind === 'religion')

/**
 * A position tried from `from`, in which only what `but` has differs: what the temples of all the others come to is taken over from there, not worked out
 * again. `at` is a sorted context (engine/context.ts) nothing has been asked of yet.
 */
export function shareTemples(from: Ctx, at: Ctx, but: EmpireId): Ctx {
  for (const [key, values] of from.known?.contests ?? []) if (key.startsWith('temples of ')) at.known!.contests.set(key, new Map([...values].filter(([id]) => id !== but)))
  return at
}

/** "cities 1st +2", "homeland lost −1", "grain +3". */
function reason(l: HarvestLine): string {
  const sign = l.glory > 0 ? `+${l.glory}` : `−${-l.glory}`
  if (l.what === 'homeland') return l.glory < 0 ? `homeland lost ${sign}` : `homeland ${sign}`
  return `${l.what}${l.rank ? ` ${ordinal(l.rank)}` : ''} ${sign}`
}

export function ordinal(n: number): string {
  const s = n % 100 >= 11 && n % 100 <= 13 ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th')
  return `${n}${s}`
}

/**
 * The `what` a Harvest writes for one of an empire's categories — on its
 * HarvestLine and, for a ranked one, its HarvestContest — so the view can
 * match a category to its line (view/table/AmbitionTip.tsx, the tests).
 */
export function harvestWhat(e: Empire, cat: GloryCategory): string {
  if (cat.kind === 'homeland') return 'homeland'
  if (cat.kind === 'resource') return `${cat.resource}`
  const r = cat.kind === 'religion' ? (cat.religion ?? religionsOf(e)[0]) : undefined
  return label(r ? { ...cat, religion: r } : cat)
}

function label(cat: GloryCategory): string {
  if (cat.kind === 'areas') return `${cat.areaKind ?? 'all'} areas in ${cat.region ?? 'the world'}`
  if (cat.kind === 'religion') return `${cat.religion ?? 'religion'}`
  if (cat.kind === 'nonEuropean') return 'non-European areas'
  return cat.kind
}

/** The empires a religion's glory is shared among: they hold it and haven't renounced it. */
function faithfulTo(ctx: Ctx, r: Religion): Empire[] {
  return Object.values(ctx.g.empires).filter((e) => religionsOf(e).includes(r) && !e.renouncedReligions.includes(r))
}

/** The area is a holy site of the religion: printed on the map, or made one by the Great Temple (11.014). */
function isSiteOf(ctx: Ctx, a: AreaId, r: Religion): boolean {
  return siteReligions(ix(ctx).area.get(a)!).includes(r) || greatTempleOf(ctx, a) === r
}

/**
 * Whether one of the faithful scores the religion's sites at all: option 16
 * counts the dominant religion only. "Each religious empire" does (11.014, p.13);
 * before rules version 57 it took a religion icon on the card without option 12.
 */
function sitesCountFor(ctx: Ctx, e: Empire, r: Religion): boolean {
  if (ctx.opts.artefactEffects && religionsOf(e)[0] !== r) return false
  return ctx.g.printedGlory || ctx.opts.deusVult || gloryIconsOf(ctx, gloryCardOf(ctx, e)).some((c) => c.kind === 'religion')
}

/** Option 12 temple glory (11.016b), and +1 per undisordered religious site (11.014). `only`: the lines of one empire, with the contests of its religions alone. */
function religionLines(ctx: Ctx, contest?: ContestSink, only?: Empire): HarvestLine[] {
  const g = ctx.g
  const lines: HarvestLine[] = []
  const religions = new Set<Religion>()
  for (const e of Object.values(g.empires)) for (const r of religionsOf(e)) religions.add(r)
  const own = only && religionsOf(only)
  for (const r of religions) {
    if (own && !own.includes(r)) continue
    const faithful = faithfulTo(ctx, r)
    if (ctx.opts.deusVult) {
      const values = new Map(faithful.map((e) => [e.id, religiousValue(ctx, e, r)]))
      contest?.(`temples of ${r}`, { kind: 'religion', religion: r }, values)
      for (const e of faithful) {
        if (only && e.id !== only.id) continue
        const rank = rankOf(ctx, e, values)
        const detail = { value: values.get(e.id)!, rivals: Object.fromEntries([...values].filter(([id]) => id !== e.id)), ...(rank !== null ? { rank: rank + 1 } : {}), contest: `temples of ${r}` }
        const glory = rank === null ? 0 : templeGlory(faithful.length, rank)
        lines.push({ empireId: e.id, what: `temples of ${r}`, glory, ...detail, ...(glory ? {} : { missed: true }) })
      }
    }
    // Religious sites, Great Temples included; under option 12 only with a temple that counts, until rules version 31 (RULES.md AMBIG-43).
    for (const e of faithful) {
      if (only && e.id !== only.id) continue
      if (!sitesCountFor(ctx, e, r)) continue
      if (ctx.opts.deusVult && !g.sitesWithoutTemple && religiousValue(ctx, e, r) === 0) continue
      const sites = areasOf(ctx, e.id).filter((a) => (!g.areas[a].disordered || calmedByDiana(ctx, e, a)) && isSiteOf(ctx, a, r)).length
      if (sites) lines.push({ empireId: e.id, what: `religious sites of ${r}`, glory: sites, value: sites })
    }
  }
  return lines
}

/** Every empire's lines at a Harvest as the game stands, and what they come to: categories, religion, Hinduism and the glory cards played this turn. Changes nothing. */
function scoreAll(ctx: Ctx, sink?: ContestSink): { lines: HarvestLine[]; perEmpire: Map<EmpireId, number> } {
  const g = ctx.g
  const lines: HarvestLine[] = []
  for (const e of Object.values(g.empires)) lines.push(...scoreEmpire(ctx, e, sink))
  lines.push(...religionLines(ctx, sink))
  const perEmpire = new Map<EmpireId, number>()
  for (const l of lines) perEmpire.set(l.empireId, (perEmpire.get(l.empireId) ?? 0) + l.glory)
  // 11.021 Hinduism: ≤1 → +1, ≥7 → −1.
  for (const e of Object.values(g.empires)) {
    const n = perEmpire.get(e.id) ?? 0
    const adj = hinduGlory(ctx, e, n)
    if (adj) {
      lines.push({ empireId: e.id, what: 'Hinduism', glory: adj })
      perEmpire.set(e.id, n + adj)
    }
  }
  // Glory cards played this turn (rules version 12, engine/cardEventsReact.ts).
  // They work on all an empire gets, the glory it bought included ("Event cards
  // and glory", p.13), from rules version 57: it joins the sums here and leaves
  // them at the end, as it reaches the player on its own (harvestScoring).
  const gm = g.gloryMods?.turn === g.turn ? g.gloryMods : null
  const bought = gm && g.printedGlory ? Object.entries(g.boughtBy ?? {}).filter(([id]) => g.empires[id]) : []
  for (const [id, n] of bought) perEmpire.set(id, (perEmpire.get(id) ?? 0) + n)
  const halvePlayers = Boolean(gm?.halve && g.printedGlory)
  if (gm) {
    for (const e of Object.values(g.empires)) {
      const n = perEmpire.get(e.id) ?? 0
      let v = 0
      let why = 'Glory? Humbug!'
      if (!gm.humbug) {
        const gloire = Boolean(gm.gloire?.includes(e.id))
        const f = gloire ? (gm.glorious ? 3 : 2) : gm.glorious ? 2 : 1
        // Ride to Glory doubles the categories, not what was bought.
        const paid = bought.find(([id]) => id === e.id)?.[1] ?? 0
        v = ((n - paid) * (gm.ride ? 2 : 1) + paid) * f
        if (gm.halve && !halvePlayers) v = halved(v)
        why = [gloire ? 'La Gloire pour moi!' : gm.glorious ? 'Glorious Glory!' : '', gm.ride ? 'Ride to Glory' : '', gm.halve && !halvePlayers ? 'Glory?' : ''].filter(Boolean).join(', ')
      }
      if (v !== n) {
        lines.push({ empireId: e.id, what: why, glory: v - n })
        perEmpire.set(e.id, v)
      }
    }
  }
  if (halvePlayers && !gm!.humbug) {
    // Glory? (c105) halves each player's glory, rounded once ("a total of 5 … rounded to 3"), shared out over the empires so that they add up to it.
    for (const p of Object.keys(g.players)) {
      let sum = 0
      for (const e of Object.values(g.empires).filter((x) => x.owner === p)) {
        const n = perEmpire.get(e.id) ?? 0
        const v = halved(sum + n) - halved(sum)
        sum += n
        if (v === n) continue
        lines.push({ empireId: e.id, what: 'Glory?', glory: v - n })
        perEmpire.set(e.id, v)
      }
    }
  }
  if (gm) {
    // Side Kick (c49): each scores the other's glory. Partner in Crime (c121): each adds half the other's.
    const now = new Map(perEmpire)
    for (const [a, b] of gm.sideKick ?? []) {
      if (!g.empires[a] || !g.empires[b]) continue
      const ga = now.get(a) ?? 0
      const gb = now.get(b) ?? 0
      if (ga !== gb) {
        lines.push({ empireId: a, what: 'Side Kick', glory: gb - ga }, { empireId: b, what: 'Side Kick', glory: ga - gb })
        perEmpire.set(a, (perEmpire.get(a) ?? 0) + gb - ga)
        perEmpire.set(b, (perEmpire.get(b) ?? 0) + ga - gb)
      }
    }
    const after = new Map(perEmpire)
    for (const [a, b] of gm.partners ?? []) {
      if (!g.empires[a] || !g.empires[b]) continue
      for (const [x, y] of [[a, b], [b, a]]) {
        const add = halve(after.get(y) ?? 0)
        if (!add) continue
        lines.push({ empireId: x, what: 'Partner in Crime', glory: add })
        perEmpire.set(x, (perEmpire.get(x) ?? 0) + add)
      }
    }
    // Bless the meek (c5): every empire scoring more than the player's best gives them 1 glory.
    for (const p of gm.meek ?? []) {
      const own = Object.values(g.empires).filter((e) => e.owner === p)
      if (!own.length) continue
      const best = own.reduce((b, e) => ((perEmpire.get(e.id) ?? 0) > (perEmpire.get(b.id) ?? 0) ? e : b), own[0])
      const top = perEmpire.get(best.id) ?? 0
      for (const e of Object.values(g.empires)) {
        if (e.owner === p || (perEmpire.get(e.id) ?? 0) <= top) continue
        lines.push({ empireId: e.id, what: 'Bless the meek', glory: -1 }, { empireId: best.id, what: 'Bless the meek', glory: 1 })
        perEmpire.set(e.id, (perEmpire.get(e.id) ?? 0) - 1)
        perEmpire.set(best.id, (perEmpire.get(best.id) ?? 0) + 1)
      }
    }
  }
  for (const [id, n] of bought) perEmpire.set(id, perEmpire.get(id)! - n)
  return { lines, perEmpire }
}

const halved = (n: number) => Math.sign(n) * halve(Math.abs(n))

/** An empire's place by glory income among the empires on the map: 1 = most, equal income shares the place. */
export interface GloryPlace {
  income: number
  rank: number
  of: number
}

/** Where each empire stands by the glory it would take if Harvest came now — for its card in the Empires dock (Lior, 25 Dec 2026: "the rank based on glory income, right now"). */
export function gloryIncomePlaces(ctx: Ctx): Map<EmpireId, GloryPlace> {
  const { perEmpire } = scoreAll(sorted(ctx))
  const ids = Object.keys(ctx.g.empires)
  const income = (id: EmpireId) => perEmpire.get(id) ?? 0
  return new Map(ids.map((id) => [id, { income: income(id), rank: 1 + ids.filter((x) => income(x) > income(id)).length, of: ids.length }]))
}

/** Harvest glory scoring (after any glory buying). */
export function harvestScoring(ctx: Ctx): void {
  const g = ctx.g
  // Each ranked category once, with every competitor's value itemised (the report's Categories tab).
  const order = playerOrder(ctx)
  const contests: HarvestContest[] = []
  // Nothing changes until all is scored.
  const now = sorted(ctx)
  const sink: ContestSink = (what, cat, values) => {
    if (contests.some((c) => c.what === what)) return
    const competitors = [...values].map(([id, value]): HarvestCompetitor => {
      const x = g.empires[id]
      const rank = rankOf(now, x, values)
      const parts = valueParts(now, x, cat)
      return { empireId: id, value, ...(rank !== null ? { rank: rank + 1 } : {}), ...(parts.length ? { parts } : {}), philosophers: leaderTypeCount(now, x.id, 'philosopher'), seat: order.indexOf(x.owner) }
    })
    competitors.sort((a, b) => (a.rank ?? Infinity) - (b.rank ?? Infinity) || b.value - a.value || a.seat - b.seat)
    contests.push({ what, competitors })
  }
  const { lines, perEmpire } = scoreAll(now, sink)
  const perPlayer: Record<PlayerId, number> = {}
  for (const p of Object.keys(g.players)) perPlayer[p] = g.boughtGlory?.[p] ?? 0
  for (const [id, n] of perEmpire) perPlayer[g.empires[id].owner] += n
  // What each player really gained: a loss can't go below 0 glory, and the glory bank (option 11) can run out.
  // Glory as it stood before this Harvest, and what moved it earlier this turn (addGlory's record).
  const before: Record<PlayerId, number> = Object.fromEntries(Object.keys(g.players).map((p) => [p, g.players[p].glory]))
  const turnGlory: GloryEntry[] = (g.turnGlory ?? []).filter((x) => x.turn === g.turn)
  const applied: Record<PlayerId, number> = {}
  for (const p of playerOrder(ctx)) {
    const before = g.players[p]?.glory ?? 0
    addGlory(ctx, p, perPlayer[p], 'Harvest glory')
    applied[p] = (g.players[p]?.glory ?? 0) - before
  }
  g.lastHarvest = perPlayer
  g.turnGlory = []
  const empires = Object.values(g.empires)
  const reasons = (e: Empire) => {
    const mine = lines.filter((l) => l.empireId === e.id && !l.missed && l.glory !== 0)
    return mine.length ? ` (${mine.map(reason).join(', ')})` : ''
  }
  chronicle(ctx, {
    kind: 'harvest',
    when: 'harvest',
    text: `Harvest of turn ${g.turn} (age ${gameAge(ctx)}): ${empires.map((e) => `${e.name} ${perEmpire.get(e.id) ?? 0}${reasons(e)}`).join(', ') || 'no empires'}.`,
    empires: empires.map((e) => e.id),
    players: Object.keys(perPlayer),
    data: { age: gameAge(ctx), lines, perPlayer, owners: Object.fromEntries(empires.map((e) => [e.id, e.owner])), bought: { ...(g.boughtGlory ?? {}) }, before, turnGlory, contests, firstPlayer: g.firstPlayer, ...(Object.keys(applied).some((p) => applied[p] !== perPlayer[p]) ? { applied } : {}) },
  })
}
