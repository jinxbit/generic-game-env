// 2. Production (04.001-04.042): income, maintenance, then building.
//
// Rounding follows Modifiers (04.008): per-area doubling (Populist,
// Industrial Revolution's cities) and halving (temples) are applied to each
// area's value unrounded; total halvings (no capital, Autocracy,
// Environmental sustainability, climate collapse) are applied to the total;
// one rounding at the very end, .5 up.

import { tributeIncome } from './cardEventsMore.ts'
import { ARTEFACT_BY_ID } from '../data/artefacts.ts'
import { FORT_COST, UNIT_COST } from '../data/progress.ts'
import { effectiveTerrain, GRAIN_INCOME, grainPays, OCEAN_INCOME, OIL_INCOME, oilPays, SEA_INCOME, terrainRow } from '../data/terrain.ts'
import { COMMON_POOL } from '../data/units.ts'
import type { ActionMarker, AreaId, Empire, EmpireSpecials, PlayerId, Step, UnitType } from '../types.ts'
import { askArtefact, printedArtefacts } from './artefactChoices.ts'
import { irrigated } from './rivers.ts'
import { chronicle, fail, halve, list, newId, say, unitsLost, type Ctx } from './context.ts'
import { borderBetween, isLand, isOcean, isWater } from './map.ts'
import {
  cityLimit,
  actionEffect,
  addMoney,
  ageOfEmpire,
  areasOf,
  arrived,
  bannedKind,
  cardOf,
  chartClass,
  commonElephants,
  elephantsOver,
  startsOf,
  controller,
  disorder,
  empireGlory,
  hasEffect,
  hasElephantArea,
  hasLeaderIn,
  inRangeFrom,
  empiresInRange,
  inRangeOfEmpire,
  inStartingAge,
  isBarbarian,
  ix,
  leaderWeight,
  leadersIn,
  kingdomPoolLeft,
  poolLeft,
  poolSize,
  type Problems,
  religionsOf,
  removeUnit,
  specialsOf,
  unitMatches,
  unitsIn,
  unitsOf,
  typeProblems,
  unitType,
  UNIT_TYPE,
} from './query.ts'
import { finishMarker } from './turn.ts'

// ---------------------------------------------------------------- income

export interface IncomeBreakdown {
  areas: { area: AreaId; value: number }[]
  halvings: string[]
  total: number
}

/** One thing in an area's income, in the order it counts: money added, or what the sum so far is multiplied by. */
export type IncomePart = { label: string; add: number } | { label: string; times: number }

const sumParts = (parts: IncomePart[]): number => parts.reduce((v, p) => ('add' in p ? v + p.add : v * p.times), 0)

/**
 * One land area's income for an empire before total halvings (04.003-04.013),
 * unrounded. `ignoreLeaders` serves the cost of removing disorder (08.039:
 * "undisordered net income, ignoring leaders").
 */
export function areaIncome(ctx: Ctx, e: Empire, id: AreaId, opts: { ignoreLeaders?: boolean; production?: boolean } = {}): number {
  const kept = opts.ignoreLeaders || opts.production ? undefined : ctx.unitsByArea && ctx.known?.incomes
  if (!kept) return addUp(ctx, e, id, opts)
  const { areas, leaders } = ctx.g
  let known = kept.get(e)
  // Good for the same empire on the same map; what stands in the area itself may have been changed meanwhile (ai/analysis/potential.ts), so it is part of the question.
  if (!known || known.areas !== areas || known.leaders !== leaders || known.level !== e.level || known.artefacts !== e.cardArtefacts) kept.set(e, (known = { areas, leaders, level: e.level, artefacts: e.cardArtefacts, by: new Map() }))
  let own = known.by.get(id)
  if (!own) known.by.set(id, (own = []))
  const at = 2 * areas[id].city + (areas[id].temple ? 1 : 0)
  return (own[at] ??= addUp(ctx, e, id, opts))
}

type IncomeOpts = { ignoreLeaders?: boolean; production?: boolean }

function addUp(ctx: Ctx, e: Empire, id: AreaId, opts: IncomeOpts): number {
  let v = 0
  eachIncomePart(ctx, e, id, opts, (_label, n) => (v += n), (_label, n) => (v *= n))
  return v
}

/** What `areaIncome` adds up, part by part, so the breakdown the views show is the sum Production pays. */
function areaIncomeParts(ctx: Ctx, e: Empire, id: AreaId, opts: IncomeOpts = {}): IncomePart[] {
  const parts: IncomePart[] = []
  eachIncomePart(ctx, e, id, opts, (label, add) => parts.push({ label, add }), (label, times) => parts.push({ label, times }))
  return parts
}

function eachIncomePart(ctx: Ctx, e: Empire, id: AreaId, opts: IncomeOpts, add: (label: string, n: number) => void, times: (label: string, n: number) => void): void {
  const g = ctx.g
  const m = ix(ctx)
  const age = ageOfEmpire(e)
  const collapsed = g.climateCollapsed
  const def = m.area.get(id)!
  const st = g.areas[id]
  const row = terrainRow(def.terrain!, age, collapsed)
  const terrain = effectiveTerrain(def.terrain!, age, collapsed)
  const sp: EmpireSpecials = opts.production ? specialsOf(ctx, e) : {}
  // Specials pay some terrain differently during Production (desert, tundra, mountain).
  add(terrain, sp.terrainIncome?.[terrain] ?? row.income)
  if (sp.homelandIncome && id === e.homeland) add('homeland', sp.homelandIncome)
  if (sp.cityIncome && st.city > 0) add('city special', sp.cityIncome)
  if (sp.riverCityIncome && st.city > 0 && (m.neighbours.get(id) ?? []).some((n) => borderBetween(m, id, n)?.river)) add('river city', sp.riverCityIncome)
  if (def.resources?.includes('grain') && grainPays(terrain, age, collapsed)) add('grain', GRAIN_INCOME)
  if (def.resources?.includes('oil') && oilPays(age, collapsed)) add('oil', OIL_INCOME)
  if (st.city > 0) {
    add('city', st.city)
    if (hasEffect(ctx, e.id, 'industrialRevolution')) add('Industrial Revolution', st.city)
  }
  // Irrigation (04.013): +1 next to an irrigated river, at most +1; before rules version 46 only the two areas of one border.
  if (ctx.opts.artefactEffects && g.printedArtefacts ? irrigated(ctx, id) : ctx.opts.artefactEffects && g.irrigatedRivers.some((r) => (r.a === id || r.b === id) && borderBetween(m, r.a, r.b)?.river)) add('irrigation', 1)
  if (!opts.ignoreLeaders && hasLeaderIn(ctx, e.id, 'populist', id)) times('Populist', 2)
  if (templeHalves(ctx, id)) times('temple', 0.5)
}

/** Whether a temple halves this area's income (option 12, Deus Vult!): already in `areaIncome`'s figure, so the views ask this to say so. */
export function templeHalves(ctx: Ctx, id: AreaId): boolean {
  return Boolean(ctx.opts.deusVult && ctx.g.areas[id]?.temple)
}

/** A sea or ocean area's income to the empire controlling it (rules version 10): sea 3, ocean 2 (New Zealand 3, c140), plus oil in age 7. */
export function waterIncome(ctx: Ctx, e: Empire, id: AreaId): number {
  return sumParts(waterIncomeParts(ctx, e, id))
}

function waterIncomeParts(ctx: Ctx, e: Empire, id: AreaId): IncomePart[] {
  const def = ix(ctx).area.get(id)!
  const parts: IncomePart[] = [{ label: def.kind, add: def.kind === 'ocean' ? specialsOf(ctx, e).oceanIncome ?? OCEAN_INCOME : SEA_INCOME }]
  if (def.resources?.includes('oil') && oilPays(ageOfEmpire(e), ctx.g.climateCollapsed)) parts.push({ label: 'oil', add: OIL_INCOME })
  // A Populist doubles every area he is in, also at sea (rules version 60).
  if (ctx.g.printedProduction && hasLeaderIn(ctx, e.id, 'populist', id)) parts.push({ label: 'Populist', times: 2 })
  return parts
}

/** Drought and Something's Fishy (c100, c25; rules version 12) on this Production, played before its income: what they multiply land and water income by. */
function eventFactors(ctx: Ctx, e: Empire, marker?: string | null): { land: number; water: number } {
  const at = marker !== undefined ? marker : ((ctx.g.step as { marker?: string | null }).marker ?? null)
  const mod = (name: string) => Boolean(at) && Boolean(e.eventEffects?.some((x) => x.effect === name && x.marker === at))
  return { land: mod('drought') ? 0.5 : 1, water: mod('somethingsFishy') ? 0.5 : 1 }
}

/** `forClimate`: the empire chooses to halve its income for the climate (rules version 46). */
export function incomeOf(ctx: Ctx, e: Empire, marker?: string | null, forClimate = false): IncomeBreakdown {
  const g = ctx.g
  const m = ix(ctx)
  const factor = eventFactors(ctx, e, marker)
  const diana = Object.entries(g.areas).find(([, a]) => a.artefacts.some((mk) => mk.id === 'templeOfDiana' && mk.empireId === e.id))?.[0]
  const areas: { area: AreaId; value: number }[] = []
  for (const id of areasOf(ctx, e.id)) {
    const def = m.area.get(id)!
    if (def.kind !== 'land') {
      // Sea and ocean areas pay the map's chart income from rules version 10 (RULES.md AMBIG-17).
      if (g.lateSpecials) areas.push({ area: id, value: waterIncome(ctx, e, id) * factor.water })
      continue
    }
    const st = g.areas[id]
    if (st.disordered && !(diana && hasEffect(ctx, e.id, 'templeOfDiana') && inRangeFrom(ctx, e, diana, [id]))) continue
    areas.push({ area: id, value: areaIncome(ctx, e, id, { production: true }) * factor.land })
  }
  // Tribute (c27, rules version 9): neutral areas paying the empire tribute.
  if (g.tributes?.length) areas.push(...tributeIncome(ctx, e))
  const halvings: string[] = []
  if (!e.capital) halvings.push('no capital')
  if (hasEffect(ctx, e.id, 'autocracy')) halvings.push('Autocracy')
  if (g.climateClock !== null && hasEffect(ctx, e.id, 'environmentalSustainability')) halvings.push('Environmental sustainability')
  else if (forClimate) halvings.push('for the climate')
  if (g.climateCollapsed) halvings.push('climate collapse')
  const sum = areas.reduce((a, b) => a + b.value, 0)
  return { areas, halvings, total: halve(sum, halvings.length) }
}

/** How many areas pay something: "from N areas" in the views. */
export const payingAreas = (income: IncomeBreakdown): number => income.areas.filter((a) => a.value > 0).length

/** One line of an empire's income by area (`incomeByArea`). */
export interface AreaIncomeLine {
  area: AreaId
  /** What it pays before the empire's total halvings: 0 for an area without income. */
  value: number
  /** What makes up its income; for a disordered area, what it would pay in order. */
  parts: IncomePart[]
  /** Why `parts` don't pay: the area is disordered, or this game's rules version has no income at sea (before 10). */
  unpaid: null | 'disordered' | 'water'
  /** What `parts` come to: `value`, unless unpaid. */
  full: number
}

/**
 * An empire's income area by area with what makes it up, best first, and
 * with the areas that pay nothing, which `incomeOf` partly leaves out (Lior,
 * 27 Dec 2026). A list of its own rather than more fields on `incomeOf`,
 * whose areas are written to the chronicle's income event.
 */
export function incomeByArea(ctx: Ctx, e: Empire): AreaIncomeLine[] {
  const m = ix(ctx)
  const factor = eventFactors(ctx, e)
  const paid = new Map(incomeOf(ctx, e).areas.map((x) => [x.area, x.value]))
  const own = new Set(areasOf(ctx, e.id))
  return [...new Set([...paid.keys(), ...own])]
    .map((area): AreaIncomeLine => {
      const land = m.area.get(area)!.kind === 'land'
      const parts = land ? areaIncomeParts(ctx, e, area, { production: true }) : waterIncomeParts(ctx, e, area)
      // The events count for the empire's own areas, not for tribute.
      if (own.has(area) && (land ? factor.land : factor.water) !== 1) parts.push(land ? { label: 'Drought', times: factor.land } : { label: 'Something’s Fishy', times: factor.water })
      return { area, value: paid.get(area) ?? 0, parts, unpaid: paid.has(area) ? null : land ? 'disordered' : 'water', full: sumParts(parts) }
    })
    .sort((a, b) => b.value - a.value)
}

/** What one area pays at the next Production (./HoverCard.tsx's Income line), or null when it pays nobody. */
export interface AreaPays {
  empireId: string
  /** Before the empire's total halvings and the one rounding at the end (04.008); 0 when disordered. */
  value: number
  /** A temple there has already halved `value` (option 12). */
  temple: boolean
  /** Paid as tribute (c27) by a neutral area rather than by an area the empire controls. */
  tribute: boolean
  disordered: boolean
  /** The empire's total halvings, which this area's share is cut by too. */
  halvings: string[]
}

/**
 * One area's share of its controller's income, read off the same
 * `incomeOf` Production runs, so the figure matches what the action pays —
 * or, for a neutral area under tribute, what it pays the empire holding the
 * tribute. Null for an area nobody draws income from (no controller, the
 * kingdom, a sea before rules version 10).
 */
export function areaPays(ctx: Ctx, area: AreaId): AreaPays | null {
  const g = ctx.g
  const who = controller(ctx, area)
  const e = who && who !== 'kingdom' ? g.empires[who] : undefined
  if (e) {
    const income = incomeOf(ctx, e)
    const land = ix(ctx).area.get(area)?.kind === 'land'
    const entry = income.areas.find((x) => x.area === area)
    const disordered = land && Boolean(g.areas[area]?.disordered) && !entry
    if (!entry && !disordered) return null
    return { empireId: e.id, value: entry?.value ?? 0, temple: land && templeHalves(ctx, area), tribute: false, disordered, halvings: income.halvings }
  }
  for (const t of g.tributes ?? []) {
    const payee = t.neutral === area ? g.empires[t.empireId] : undefined
    if (!payee) continue
    const income = incomeOf(ctx, payee)
    const entry = income.areas.find((x) => x.area === area)
    if (entry) return { empireId: payee.id, value: entry.value, temple: templeHalves(ctx, area), tribute: true, disordered: false, halvings: income.halvings }
  }
  return null
}

/**
 * A Production's income as a chronicle event, in relative words only: the
 * figures mean nothing to a reader (Lior, 11 Dec 2026). It says which lands
 * paid well against the empire's own, how its income stands against every
 * empire within its range, and how the treasury stood when it came in. The
 * figures stay in `data`.
 */
function chronicleIncome(ctx: Ctx, e: Empire, income: IncomeBreakdown, before: number): void {
  const g = ctx.g
  const name = (a: AreaId) => ix(ctx).area.get(a)?.name ?? a
  const paying = income.areas.filter((x) => x.value > 0).sort((a, b) => b.value - a.value)
  const mean = paying.reduce((n, x) => n + x.value, 0) / Math.max(1, paying.length)
  // Lands that paid well against the empire's own: well above its average, or its best when they pay alike.
  const rich = paying.filter((x) => x.value >= mean * 1.5).slice(0, 3)
  const best = (rich.length ? rich : paying.slice(0, 1)).map((x) => `${name(x.area)}${g.areas[x.area]?.city ? ' and its city' : ''}`)
  const their = `the ${e.name}${e.name.endsWith('s') ? "'" : "'s"}`
  const from = !paying.length ? `No land pays the ${e.name}` : rich.length ? `Most of ${their} wealth comes from ${list(best)}` : paying.length > 1 ? `${their[0].toUpperCase()}${their.slice(1)} wealth comes evenly from their lands, most from ${best[0]}` : `${their[0].toUpperCase()}${their.slice(1)} wealth comes from ${best[0]}`
  // Against every living empire within its range, at this Production.
  const rivals = empiresInRange(ctx, e, Object.values(g.empires).filter((o) => o.id !== e.id && areasOf(ctx, o.id).length)).map((o) => ({ id: o.id, name: o.name, total: incomeOf(ctx, o, null).total }))
  const near = (a: number, b: number) => Math.abs(a - b) <= Math.max(1, Math.round(Math.max(a, b) * 0.1))
  const richer = rivals.filter((r) => r.total > income.total && !near(r.total, income.total))
  const even = rivals.filter((r) => near(r.total, income.total))
  const the = (rs: { name: string }[]) => list(rs.map((r) => `the ${r.name}`))
  const standing = !rivals.length
    ? 'no other people is within their reach'
    : !richer.length && !even.length
      ? 'they are the richest people within their reach'
      : richer.length === rivals.length
        ? 'they are the poorest people within their reach'
        : richer.length && richer.length <= 2
          ? `only ${the(richer)} within their reach are richer`
          : !richer.length
            ? `within their reach, only ${the(even.slice(0, 2))} are as rich`
            : `they are middling among the ${rivals.length + 1} peoples within their reach`
  const treasury = before <= 0 ? 'it fills an empty treasury' : before >= income.total ? 'it adds to a treasury already full' : 'it adds to some savings'
  chronicle(ctx, {
    kind: 'income',
    text: `${from}${income.halvings.length ? ` (cut down by ${list(income.halvings.map((h) => h.toLowerCase()))})` : ''}; ${standing}; ${treasury}.`,
    players: [e.owner],
    empires: [e.id],
    areas: paying.map((x) => x.area),
    data: { total: income.total, before, areas: income.areas, rich: rich.map((x) => x.area), cities: Object.fromEntries(paying.filter((x) => g.areas[x.area]?.city).map((x) => [x.area, g.areas[x.area].city])), rivals, halvings: income.halvings },
  })
}

/** `forClimate`: the answer when any empire may halve its income while the climate clock runs (rules version 46); absent = not asked yet. */
export function beginProduction(ctx: Ctx, marker: ActionMarker, e: Empire, forClimate?: boolean): void {
  const g = ctx.g
  const pathfinder = hasEffect(ctx, e.id, 'environmentalSustainability')
  if (forClimate === undefined && printedArtefacts(ctx) && g.climateClock !== null && !g.climateCollapsed && !pathfinder) {
    return askArtefact(ctx, { kind: 'climate', player: e.owner, empireId: e.id, marker: marker.id })
  }
  const income = incomeOf(ctx, e, marker.id, forClimate)
  const before = e.money
  addMoney(e, income.total)
  chronicleIncome(ctx, e, income, before)
  say(ctx, `${e.name} earn ${income.total} income${income.halvings.length ? ` (halved: ${income.halvings.join(', ')})` : ''}.`)
  // Environmental sustainability (04.015).
  // Once the climate has collapsed the clock stays where it is (from rules version 46).
  if (g.climateClock !== null && !(g.climateCollapsed && printedArtefacts(ctx))) {
    if (pathfinder || forClimate) {
      if (pathfinder) empireGlory(ctx, e, 1, 'environmental pathfinder')
      g.climateStreak += 1
      if (g.climateStreak % 2 === 0) g.climateClock += 1
    } else {
      g.climateStreak = 0
      g.climateClock -= 1
    }
    if (g.climateClock >= 10) {
      g.climateClock = null
      chronicle(ctx, { kind: 'climate', text: 'The climate is restored: environmental stability returns.' })
    } else if (g.climateClock <= 0) {
      g.climateClock = 0
      if (!g.climateCollapsed) {
        g.climateCollapsed = true
        chronicle(ctx, { kind: 'climate', text: 'The climate collapses: forests become desert and every empire’s income is halved for ever.' })
      }
    }
  } else if (pathfinder) empireGlory(ctx, e, 1, 'environmental pathfinder')
  payTithes(ctx, e)
  const cost = maintenanceCost(ctx, e)
  if (cost <= e.money) {
    addMoney(e, -cost)
    if (cost) say(ctx, `${e.name} pay ${cost} to maintain their units.`)
    g.step = { kind: 'build', marker: marker.id, player: marker.owner, empireId: e.id, eliteBuilt: false, commonBuilt: 0, placed: {} }
    return
  }
  g.step = { kind: 'maintain', marker: marker.id, player: marker.owner, empireId: e.id }
}

/** Special (Papal States, c89): an empire of its religion producing within its Range pays it 1 money, before maintenance. */
function payTithes(ctx: Ctx, e: Empire): void {
  for (const other of tithesOwed(ctx, e, e.money)) {
    addMoney(e, -1)
    addMoney(other, 1)
    chronicle(ctx, { kind: 'tithe', text: `The ${e.name} pay a tithe to the ${other.name}.`, empires: [e.id, other.id], data: { money: 1 } })
    say(ctx, `${e.name} pay 1 money to the ${other.name}.`)
  }
}

/** Who a producing empire with `money` in hand pays a tithe of 1 to (Papal States, c89) — 1 each, while the money lasts. */
function tithesOwed(ctx: Ctx, e: Empire, money: number): Empire[] {
  const out: Empire[] = []
  for (const other of Object.values(ctx.g.empires)) {
    const religion = other.id === e.id ? undefined : specialsOf(ctx, other).tithe
    if (!religion || !religionsOf(e).includes(religion) || money - out.length < 1 || !inRangeOfEmpire(ctx, other, e.id)) continue
    out.push(other)
  }
  return out
}

export interface ProductionOutlook {
  /** The treasury now. */
  money: number
  /** What Production would pay (per area, any halvings — incomeOf). */
  income: IncomeBreakdown
  /** Tithes to other empires (Papal States), paid before maintenance. */
  tithes: { empireId: string; name: string }[]
  /** 1 per unit, as the rules count it (Autocracy, Barbarians, Universal suffrage). */
  maintenance: number
  /** What Universal suffrage takes off that, by city area (already out of `maintenance`). */
  suffrage: { area: AreaId; saved: number }[]
  units: number
  /** Everything Production takes back: maintenance plus 1 per tithe. */
  upkeep: number
  /** Left to build with after income, tithes and maintenance; negative when units can't all be paid. */
  remaining: number
}

/**
 * What a Production would do to an empire's treasury if it began now, from
 * the same functions beginProduction runs (incomeOf, the tithes,
 * maintenanceCost) — for a summary before the action is chosen. Reads only.
 */
export function productionOutlook(ctx: Ctx, e: Empire): ProductionOutlook {
  const income = incomeOf(ctx, e)
  const afterIncome = e.money + income.total
  const tithes = tithesOwed(ctx, e, afterIncome).map((x) => ({ empireId: x.id, name: x.name }))
  const maintenance = maintenanceCost(ctx, e)
  const upkeep = maintenance + tithes.length
  return { money: e.money, income, tithes, maintenance, suffrage: suffrageSavings(ctx, e), units: unitsOf(ctx, e.id).length, upkeep, remaining: afterIncome - upkeep }
}

/** 1 money per unit (04.016); Barbarians and Autocracies pay nothing (13.009, 04.020); Universal suffrage discounts by city (04.021). */
export function maintenanceCost(ctx: Ctx, e: Empire, without: Set<string> = new Set()): number {
  if (paysNoUpkeep(ctx, e)) return 0
  const units = unitsOf(ctx, e.id).filter((u) => !without.has(u.id)).length
  return units - suffrageSavings(ctx, e, without).reduce((n, x) => n + x.saved, 0)
}

const paysNoUpkeep = (ctx: Ctx, e: Empire) => isBarbarian(ctx, e) || hasEffect(ctx, e.id, 'autocracy')

/** What Universal suffrage saves an empire (04.021): in each undisordered city area the city's value, but its units there still cost 1. */
function suffrageSavings(ctx: Ctx, e: Empire, without: Set<string> = new Set()): { area: AreaId; saved: number }[] {
  if (paysNoUpkeep(ctx, e) || !hasEffect(ctx, e.id, 'universalSuffrage')) return []
  const perArea = new Map<AreaId, number>()
  for (const u of unitsOf(ctx, e.id)) if (!without.has(u.id)) perArea.set(u.area, (perArea.get(u.area) ?? 0) + 1)
  return [...perArea].flatMap(([area, n]) => {
    const st = ctx.g.areas[area]
    const saved = st.disordered ? 0 : Math.min(st.city, n - 1)
    return saved > 0 ? [{ area, saved }] : []
  })
}

/** What an empire has to pay its upkeep with if it leaves these units unpaid: its money, and for Socialists 1 for each of them (04.022, from rules version 53). */
export const moneyForUpkeep = (ctx: Ctx, e: Empire, unpaid: number): number => e.money + (ctx.g.printedFaiths && hasEffect(ctx, e.id, 'socialism') ? unpaid : 0)

/** Choose units not to maintain (04.016-04.018). They go back to the pool and disorder their land areas. */
export function disband(ctx: Ctx, player: PlayerId, unitIds: string[]): void {
  const g = ctx.g
  const step = g.step
  if (step.kind !== 'maintain' || step.player !== player) fail('You have no units to disband now.')
  const e = g.empires[step.empireId]
  const drop = new Set(unitIds)
  for (const id of drop) if (g.units[id]?.empireId !== e.id) fail('Disband only your own units.')
  const cost = maintenanceCost(ctx, e, drop)
  const money = moneyForUpkeep(ctx, e, drop.size)
  if (cost > money) fail(`Maintaining the rest still costs ${cost}; ${e.name} have ${money}.`)
  // If you can maintain them, you must (04.016): no disbanding more than needed.
  for (const id of drop) {
    const fewer = new Set(drop)
    fewer.delete(id)
    if (maintenanceCost(ctx, e, fewer) <= moneyForUpkeep(ctx, e, fewer.size)) fail('You can afford to maintain more of those units; you must.')
  }
  const m = ix(ctx)
  const touched = new Map<AreaId, number>()
  for (const id of drop) {
    const u = g.units[id]
    touched.set(u.area, (touched.get(u.area) ?? 0) + 1)
  }
  const removedTypes = new Map<AreaId, string[]>()
  for (const id of drop) {
    const u = g.units[id]
    removedTypes.set(u.area, [...(removedTypes.get(u.area) ?? []), u.type])
    removeUnit(ctx, id)
  }
  // After the units are gone: a Socialist empire pays with what they bring.
  addMoney(e, -cost)
  unitsLost(ctx, { empireId: e.id, area: [...removedTypes.keys()], types: [...removedTypes.values()].flat(), why: 'they can’t pay their upkeep, so the troops are disbanded (04.016)', kind: 'unitsDisbanded' })
  for (const [area, types] of removedTypes) {
    if (!isLand(m, area)) continue
    const left = unitsIn(ctx, area, e.id).length
    // From rules version 20 a kingdom gets only the black kingdom counters still in the box (RULES.md AMBIG-32).
    const placed = types.filter((t) => kingdomPoolLeft(ctx, UNIT_TYPE[t].line) > 0)
    if (left === 0 && ctx.opts.neutralKingdoms && placed.length) {
      // Option 10 (04.018): the area becomes a neutral kingdom.
      const st = g.areas[area]
      st.fort = false
      st.artefacts = []
      st.disordered = false
      // A capital there is only a city now (rules version 60).
      if (g.printedProduction && st.capitalOf === e.id) {
        st.capitalOf = null
        if (e.capital === area) e.capital = null
      }
      for (const t of placed) {
        if (kingdomPoolLeft(ctx, UNIT_TYPE[t].line) <= 0) continue
        const id = newId(ctx, 'k')
        g.units[id] = { id, empireId: 'kingdom', type: t, set: 'kingdom', area, mp: 0 }
      }
      st.heldBy = 'kingdom'
      chronicle(ctx, { kind: 'kingdomRises', text: `${m.area.get(area)!.name} breaks away from the ${e.name} as a neutral kingdom.`, empires: [e.id], areas: [area] })
    } else if (left > 0) disorder(ctx, area, 'unpaid troops')
  }
  g.step = { kind: 'build', marker: step.marker, player, empireId: e.id, eliteBuilt: false, commonBuilt: 0, placed: {} }
}

// ---------------------------------------------------------------- building

/** Unit cost (04.024-04.041) before any total halving. */
export function unitCost(ctx: Ctx, e: Empire, type: UnitType, area: AreaId, setup = false): number {
  // Elephants are cavalry and Nukes and Star Wars aircraft on the chart (rules version 60).
  const cls = chartClass(ctx, type)
  let cost = UNIT_COST[type.cls]
  // Specials replace the printed cost: always, only in the starting age ('initial'), or only in some ages.
  const age = ageOfEmpire(e)
  const special = (specialsOf(ctx, e).costs ?? []).filter((c) => (unitMatches(c.units, type) || c.units.includes(cls)) && (!c.initial || setup || inStartingAge(e)) && (!c.ages || c.ages.includes(age))).map((c) => c.cost)
  if (special.length) cost = Math.min(...special)
  const card = cardOf(e).empire
  if ((setup || ageOfEmpire(e) === e.startAge) && card.initialCostModifier?.[cls] !== undefined) cost += card.initialCostModifier[cls]!
  const admin = hasLeaderIn(ctx, e.id, 'administrator', area)
  if (admin && (type.cls !== 'infantry' || (!setup && e.capital === area))) cost -= 1
  if (hasEffect(ctx, e.id, 'autocracy') && (cls === 'infantry' || cls === 'cavalry')) cost -= 1
  if (hasEffect(ctx, e.id, 'concentratedOwnership')) cost += 1
  if (hasEffect(ctx, e.id, 'revolution')) {
    if (type.cls === 'infantry') cost -= 1
    if (cls === 'ship' || cls === 'aircraft') cost += 1
  }
  if (type.cls === 'ship' && ctx.g.areas[area]?.artefacts.some((mk) => mk.id === 'greatShipyard' && mk.empireId === e.id) && ctx.opts.artefactEffects) cost = Math.max(2, cost - 1)
  return Math.max(1, cost)
}

/** What halves the total cost of an empire's units. */
export type CostHalving = 'democracy' | 'worldWar' | 'patrieEnDanger'

/** Total-cost halvings, each halving again: Democracy after losing an area (04.036), World war (04.041), Patrie en Danger. */
export function costHalvingReasons(ctx: Ctx, e: Empire): CostHalving[] {
  const why: CostHalving[] = []
  if (hasEffect(ctx, e.id, 'democracy') && e.lostAreaTurn >= ctx.g.turn - 1 && e.lostAreaTurn > 0) why.push('democracy')
  if (ctx.opts.artefactEffects && ctx.g.worldWar !== null) why.push('worldWar')
  // Patrie en Danger (c145, rules version 7): half cost this Production.
  if (actionEffect(ctx, e, 'patrieEnDanger')) why.push('patrieEnDanger')
  return why
}

export const costHalvings = (ctx: Ctx, e: Empire): number => costHalvingReasons(ctx, e).length

/** Whether the empire's Great Shipyard is in this area (Trade expansion, artefact effects on). */
const atShipyard = (ctx: Ctx, e: Empire, area: AreaId): boolean =>
  ctx.opts.artefactEffects && ctx.g.areas[area]?.artefacts.some((mk) => mk.id === 'greatShipyard' && mk.empireId === e.id)

/** Units built in the area this Production that count toward its limit: not the ships of its Great Shipyard, of which any number may be built. */
export const placedToLimit = (step: Extract<Step, { kind: 'build' }>, area: AreaId): number => (step.placed[area] ?? 0) - (step.shipyard?.[area] ?? 0)

/** Placement limit per area this Production (04.027). */
export function placementLimit(ctx: Ctx, e: Empire, area: AreaId, type: UnitType): number {
  if (hasLeaderIn(ctx, e.id, 'administrator', area)) return Infinity
  // Mass Mobilisation (c97, rules version 7): no limit this Production.
  if (actionEffect(ctx, e, 'massMobilisation')) return Infinity
  if (ctx.opts.artefactEffects && ctx.g.worldWar !== null) return Infinity
  if (type.cls === 'ship' && atShipyard(ctx, e, area)) return Infinity
  const city = ctx.g.areas[area]?.city ?? 0
  return city > 0 ? city : 1
}

/** Where a unit may be built (04.026): ships in own coastal land or sea areas (not ocean); the rest in own land areas. */
export function buildAreaProblem(ctx: Ctx, e: Empire, type: UnitType, area: AreaId, allowed?: AreaId[]): string | null {
  const m = ix(ctx)
  if (!m.area.has(area)) return 'Unknown area.'
  if (allowed && !allowed.includes(area)) return 'Build in your start areas.'
  if (!allowed && controller(ctx, area) !== e.id) return 'Build only in areas the empire controls.'
  if (type.cls === 'ship') {
    if (isOcean(m, area)) return 'Ships can’t be built in ocean areas.'
    if (isLand(m, area) && !m.coastal.has(area)) return 'Ships can only be built in coastal areas.'
    return null
  }
  if (!isLand(m, area)) return 'Only ships may be built at sea.'
  return null
}

/** The counters a type is built from: how many are left, out of how many. Common units share one pool among all empires; the rest come from the empire's counter set, by line. */
export function counterPool(ctx: Ctx, e: Empire, type: UnitType): { left: number; total: number } {
  const common = type.cls === 'elephant' || type.cls === 'nuke' || type.cls === 'starwars' ? COMMON_POOL[type.cls] : null
  if (common === null) return { left: Math.max(0, poolLeft(ctx, e, type.line)), total: poolSize(ctx.g, e.counterSet, type.line) }
  if (type.cls === 'elephant' && ctx.g.printedProduction) {
    // Those of its elephant areas come from the common pool; without such an area only those its trades brought (rules version 60).
    const own = e.elephants ?? 0
    return { left: Math.max(0, hasElephantArea(ctx, e) ? commonElephants(ctx) + own : own), total: common }
  }
  return { left: Math.max(0, common - Object.values(ctx.g.units).filter((u) => u.type === type.id).length), total: common }
}

/** Why a common unit (elephants, nukes, Star Wars) can't be built now, split as typeProblems (query.ts) does. */
export function commonProblems(ctx: Ctx, e: Empire, type: UnitType, commonBuilt: number): Problems {
  const out: Problems = { never: null, blocked: [] }
  if (!ctx.opts.kingdomsUnits) out.never = 'Common units need the Kingdoms expansion option.'
  else if (e.level < type.level) out.never = `${type.name} needs progress level ${type.level}.`
  else if (type.cls === 'elephant' && elephantsOver(ctx)) out.never = 'Elephants left the game when an empire entered age 7.'
  if (ctx.g.printedProduction) out.blocked.push(...bannedKind(ctx, e, type))
  if (type.cls === 'elephant' && !hasElephantArea(ctx, e) && !e.elephants) out.blocked.push('Elephants need an elephant area in your pool (control one at level 10+).')
  else if (counterPool(ctx, e, type).left < 1) out.blocked.push(`No ${type.name} left in the common pool.`)
  if (commonBuilt + 1 > leaderWeight(ctx, e.id)) out.blocked.push('Build no more elephants, nukes and Star Wars than your leaders (Administrator counts 2) per Production (04.033).')
  return out
}

/**
 * Whether the empire building now could build one more `type` in `area`, and
 * what it would cost — the per-unit checks `build` makes (04.024-04.041). The
 * view asks this to offer only legal builds.
 */
export function nextBuild(ctx: Ctx, typeId: string, area: AreaId): { cost: number } | { problem: string } {
  const check = buildCheck(ctx, typeId, area)
  const problem = check.never ?? check.blocked[0]
  return problem ? { problem } : { cost: check.cost! }
}

/**
 * Every reason the empire building now can't build one more `type` in `area`
 * (not just the first, as nextBuild gives), split as typeProblems does:
 * `never` — not here or not at its level, so not worth offering — and
 * `blocked` — money, counters left, the area's placement limit, a trade it
 * still needs… — for a disabled button that says why. `cost` is what one
 * more would cost here (null when `never`). nextBuild is this, so the two
 * can't disagree.
 */
export function buildCheck(ctx: Ctx, typeId: string, area: AreaId): Problems & { cost: number | null } {
  const g = ctx.g
  const step = g.step
  const inSetup = step.kind === 'setup' && step.stage === 'build'
  if (!(step.kind === 'build' || inSetup)) return { never: 'You can’t build now.', blocked: [], cost: null }
  const e = g.empires[step.empireId]
  const type = unitType(typeId)
  const where = buildAreaProblem(ctx, e, type, area, inSetup ? startsOf(e) : undefined)
  if (where) return { never: where, blocked: [], cost: null }
  const common = type.cls === 'elephant' || type.cls === 'nuke' || type.cls === 'starwars'
  const out = common ? commonProblems(ctx, e, type, step.kind === 'build' || g.printedStarts ? step.commonBuilt ?? 0 : 0) : typeProblems(ctx, e, type)
  if (out.never) return { ...out, cost: null }
  if (step.kind === 'build') {
    if (placedToLimit(step, area) + 1 > placementLimit(ctx, e, area, type)) out.blocked.push(`Place at most ${placementLimit(ctx, e, area, type)} unit(s) in ${ix(ctx).area.get(area)!.name} this Production (04.027).`)
  }
  const full = unitCost(ctx, e, type, area, inSetup)
  const halvings = costHalvings(ctx, e)
  // The total is halved, not each unit's price (rules version 52, AMBIG-61): one more costs what it adds to the halved total.
  const before = g.halvedTotals && (step.kind === 'build' || g.printedStarts) ? step.fullCost ?? 0 : 0
  const cost = halve(before + full, halvings) - halve(before, halvings)
  if (cost > e.money) out.blocked.push(`${type.name} costs ${cost}; ${e.name} have ${e.money}.`)
  return { ...out, cost }
}

export function build(ctx: Ctx, player: PlayerId, typeId: string, area: AreaId, count: number): void {
  const g = ctx.g
  const step = g.step
  const inSetup = step.kind === 'setup' && step.stage === 'build'
  if (!(step.kind === 'build' || inSetup) || step.player !== player) fail('You can’t build now.')
  const e = g.empires[step.empireId]
  const type = unitType(typeId)
  if (!Number.isInteger(count) || count < 1 || count > 50) fail('Build between 1 and 50 units at a time.')
  const common = type.cls === 'elephant' || type.cls === 'nuke' || type.cls === 'starwars'
  let spent = 0
  const made: string[] = []
  for (let i = 0; i < count; i++) {
    const next = nextBuild(ctx, typeId, area)
    if ('problem' in next) fail(next.problem)
    addMoney(e, -next.cost)
    spent += next.cost
    if (g.halvedTotals && (step.kind === 'build' || g.printedStarts) && costHalvings(ctx, e)) step.fullCost = (step.fullCost ?? 0) + unitCost(ctx, e, type, area, inSetup)
    const id = newId(ctx, 'u')
    made.push(id)
    g.units[id] = { id, empireId: e.id, type: type.id, set: common ? 'common' : e.counterSet, area, mp: 0 }
    // One its trades brought is used up first where it has no elephant area.
    if (type.cls === 'elephant' && e.elephants && !hasElephantArea(ctx, e)) e.elephants -= 1
    // Secret Mobilisation (c79, rules version 13): kept in reserve on the empire's card.
    if (g.deepReactions && step.kind === 'build' && actionEffect(ctx, e, 'secretMobilisation')) {
      e.reserve = [...(e.reserve ?? []), g.units[id]]
      delete g.units[id]
      step.placed[area] = (step.placed[area] ?? 0) + 1
      if (type.cls === 'ship' && atShipyard(ctx, e, area)) step.shipyard = { ...step.shipyard, [area]: (step.shipyard?.[area] ?? 0) + 1 }
      if (common) step.commonBuilt += 1
      continue
    }
    arrived(g, id)
    if (!g.areas[area].heldBy || unitsIn(ctx, area).every((u) => u.empireId === e.id)) g.areas[area].heldBy = e.id
    if (step.kind === 'build') {
      step.placed[area] = (step.placed[area] ?? 0) + 1
      if (type.cls === 'ship' && atShipyard(ctx, e, area)) step.shipyard = { ...step.shipyard, [area]: (step.shipyard?.[area] ?? 0) + 1 }
      if (common) step.commonBuilt += 1
    } else if (common && g.printedStarts) step.commonBuilt = (step.commonBuilt ?? 0) + 1
  }
  if (step.kind === 'build') noteBuilt(step, type.id, area, count, made)
  say(ctx, `${e.name} build ${count} ${type.name}${count === 1 ? '' : 's'} in ${ix(ctx).area.get(area)!.name} for ${spent} (treasury ${e.money}).`)
}

type BuildStep = Extract<Ctx['g']['step'], { kind: 'build' }>

function noteBuilt(step: BuildStep, type: string, area: AreaId, count: number, ids: string[]): void {
  const built = [...(step.built ?? [])]
  const same = built.findIndex((b) => b.type === type && b.area === area)
  if (same >= 0) built[same] = { ...built[same], count: built[same].count + count, ids: [...(built[same].ids ?? []), ...ids] }
  else built.push({ type, area, count, ids })
  step.built = built
}

/**
 * What a Production raised (units, forts, an elite), as one chronicle event
 * when it ends: before this a build was only a log line, so the annals never
 * saw the fort an army later held behind (Lior, 11 Dec 2026). Told for every
 * rules version; it adds events (and so renumbers later ones) in a replayed
 * older game.
 */
function chronicleBuilt(ctx: Ctx, step: BuildStep): void {
  const built = step.built ?? []
  const forts = step.forts ?? []
  if (!built.length && !forts.length && !step.eliteBuilt) return
  const e = ctx.g.empires[step.empireId]
  if (!e) return
  const where = (a: AreaId) => ix(ctx).area.get(a)?.name ?? a
  const areas = [...new Set([...forts, ...built.map((b) => b.area)])]
  const parts: string[] = []
  for (const a of forts) parts.push(`a fort in ${where(a)}`)
  for (const a of [...new Set(built.map((b) => b.area))]) {
    const here = built.filter((b) => b.area === a).map((b) => `${b.count} ${unitType(b.type).name.toLowerCase()}${b.count === 1 ? '' : 's'}`)
    parts.push(`${here.join(', ')} in ${where(a)}`)
  }
  if (step.eliteBuilt) parts.push('an elite marker')
  // What is left in the treasury after building, against what came in (the Production's income event).
  const came = ctx.g.chronicle.findLast((x) => x.kind === 'income' && x.turn === ctx.g.turn && x.empires?.[0] === e.id)?.data?.total as number | undefined
  const left = e.money
  const kept = left <= 0 ? 'spending every coin' : came !== undefined && left >= came ? 'keeping more than a season\'s income back' : 'keeping a little back'
  chronicle(ctx, {
    kind: 'built',
    text: `The ${e.name} build ${parts.join('; ')}, ${kept}.`,
    players: [step.player],
    empires: [e.id],
    areas,
    data: { units: built.map((b) => ({ type: b.type, name: unitType(b.type).name, area: b.area, count: b.count, ids: b.ids ?? [] })), forts, elite: step.eliteBuilt, left, came },
  })
}

/** Whether the empire building now could fortify `area`, and the cost. */
export function nextFort(ctx: Ctx, area: AreaId): { cost: number } | { problem: string } {
  const check = fortCheck(ctx, area)
  const problem = check.never ?? check.blocked[0]
  return problem ? { problem } : { cost: FORT_COST }
}

/** Every reason a fort can't go in `area` now, split as buildCheck does (a fort there already: `never`). */
export function fortCheck(ctx: Ctx, area: AreaId): Problems {
  const g = ctx.g
  const step = g.step
  const inSetup = step.kind === 'setup'
  if (!(step.kind === 'build' || inSetup)) return { never: 'You can’t build a fort now.', blocked: [] }
  const e = g.empires[step.empireId]
  if (inSetup && !startsOf(e).includes(area)) return { never: 'Fortify only start areas during set-up.', blocked: [] }
  if (controller(ctx, area) !== e.id || !isLand(ix(ctx), area)) return { never: 'Build forts only in your land areas.', blocked: [] }
  if (g.areas[area].fort) return { never: 'There is already a fort there.', blocked: [] }
  const blocked: string[] = []
  if (isBarbarian(ctx, e)) blocked.push('Barbarians can’t build forts (13.009).')
  if (e.money < FORT_COST) blocked.push(`A fort costs ${FORT_COST}; ${e.name} have ${e.money}.`)
  return { never: null, blocked }
}

export function buildFort(ctx: Ctx, player: PlayerId, area: AreaId): void {
  const g = ctx.g
  const step = g.step
  if (!(step.kind === 'build' || step.kind === 'setup') || step.player !== player) fail('You can’t build a fort now.')
  const e = g.empires[step.empireId]
  const next = nextFort(ctx, area)
  if ('problem' in next) fail(next.problem)
  addMoney(e, -next.cost)
  g.areas[area].fort = true
  if (step.kind === 'build') step.forts = [...(step.forts ?? []), area]
  say(ctx, `${e.name} fortify ${ix(ctx).area.get(area)!.name} for ${next.cost} (treasury ${e.money}).`)
}

/** Elite marker (04.030): one per Production, max 3, cost max(3, units on the map not with a Tactician). */
export function eliteCost(ctx: Ctx, e: Empire): number {
  const units = unitsOf(ctx, e.id).filter((u) => !leadersIn(ctx, u.area, e.id).some((l) => l.types.includes('tactician'))).length
  return Math.max(3, units)
}

export function buildElite(ctx: Ctx, player: PlayerId): void {
  const g = ctx.g
  const step = g.step
  if (step.kind !== 'build' || step.player !== player) fail('You can’t build an elite marker now.')
  const e = g.empires[step.empireId]
  if (step.eliteBuilt) fail('Only one elite marker per Production.')
  if (e.elites >= 3) fail('An empire may have at most 3 elite markers.')
  const cost = eliteCost(ctx, e)
  if (cost > e.money) fail(`An elite marker costs ${cost}.`)
  addMoney(e, -cost)
  e.elites += 1
  step.eliteBuilt = true
  say(ctx, `${e.name} train an elite (${cost}).`)
}

export function endProduction(ctx: Ctx, player: PlayerId): void {
  const step = ctx.g.step
  if (step.kind !== 'build' || step.player !== player) fail('You are not producing.')
  chronicleBuilt(ctx, step)
  finishMarker(ctx, ctx.g.markers.find((m) => m.id === step.marker)!)
}

export function capitalValue(ctx: Ctx, e: Empire, area: AreaId): number {
  // Special (Teotihuacán, Babylonians: c57, c107): one level above the age's limit.
  return Math.max(ctx.g.areas[area].city, cityLimit(ctx, e, true))
}

export function isWaterArea(ctx: Ctx, area: AreaId): boolean {
  return isWater(ix(ctx), area)
}

/** One kind of thing a Production could build, as productionBuilds forecasts it. */
export interface BuildForecast {
  /** Unit type id, or 'fort'. */
  id: string
  name: string
  /** Cheapest and dearest it would cost in the areas it may go (an Administrator makes one area cheaper), after total halvings. */
  cost: number
  maxCost: number
  /** How many of the empire's areas it could be built in. */
  areas: number
  /** Units: counters left to build from, out of how many. */
  pool?: { left: number; total: number }
  /** Why none could be built, beyond money (no counters left, a trade it still needs…); empty when it can. */
  blocked: string[]
}

/**
 * What an empire could build if a Production began now (Lior, 15 Dec 2026:
 * "in the production action selection pop up, show which units can be
 * produced"): every unit type within its reach and a fort, each with its
 * cost, its counters left and why it can't be built at all. The same checks
 * buildCheck and fortCheck make once the Production is under way —
 * typeProblems / commonProblems, buildAreaProblem, unitCost and costHalvings —
 * but read outside a Production step, and leaving money to the caller (the
 * treasury then is productionOutlook's `remaining`). Types the empire can
 * never build at its level, or has no area for (ships with no coast), are left
 * out. A forecast: a Production's own effects (Patrie en Danger) aren't known
 * yet. Reads only.
 */
export function productionBuilds(ctx: Ctx, e: Empire): BuildForecast[] {
  const m = ix(ctx)
  const own = areasOf(ctx, e.id)
  const halvings = costHalvings(ctx, e)
  const out: BuildForecast[] = []
  for (const type of Object.values(UNIT_TYPE)) {
    const common = type.cls === 'elephant' || type.cls === 'nuke' || type.cls === 'starwars'
    const p = common ? commonProblems(ctx, e, type, 0) : typeProblems(ctx, e, type)
    if (p.never) continue
    const costs = own.filter((a) => buildAreaProblem(ctx, e, type, a) === null).map((a) => halve(unitCost(ctx, e, type, a), halvings))
    if (!costs.length) continue
    out.push({ id: type.id, name: type.name, cost: Math.min(...costs), maxCost: Math.max(...costs), areas: costs.length, pool: counterPool(ctx, e, type), blocked: p.blocked })
  }
  const fortAreas = own.filter((a) => isLand(m, a) && !ctx.g.areas[a]?.fort).length
  if (fortAreas) out.push({ id: 'fort', name: 'Fort', cost: FORT_COST, maxCost: FORT_COST, areas: fortAreas, blocked: isBarbarian(ctx, e) ? ['Barbarians can’t build forts (13.009).'] : [] })
  return out
}

export function artefactName(id: string): string {
  return ARTEFACT_BY_ID[id]?.name ?? id
}
