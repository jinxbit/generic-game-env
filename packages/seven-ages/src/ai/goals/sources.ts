// Where an empire's glory comes from, one category at a time (Lior, 28 Dec 2026:
// "breaking it down to the different glory categories, and for each one assessing
// threats and opportunities"): what each pays now and at most, what could take
// that away, and the action that would raise it, with its chance, how many of
// the empire's actions it takes, and what it would then pay at each Harvest.
//
// The glory is the rules' own count (engine/harvest.ts), not the smoothed one
// the moves are compared by (../evaluate.ts), since it is what a player reads
// on the board. Its religion counts as one category, whatever it pays by: the
// card's icon, its temples, its holy sites.
//
// Nothing here looks at a hand: an artefact card that could come is taken as a
// chance, the same for everybody.
//
// A category it is behind in also says how far (Lior, 28 Dec 2026, on the Early
// Finns: "it would have taken them at least several of building and moving to
// catch up. They also had no means to put pressure on their competition"): how
// much more the next place takes, how many of its turns, and whether it could
// reach any of those ahead of it to push them down instead.

import type { Ctx } from '../../engine/context.ts'
import { artefactProblem, disorderCost, fertileToUrbanise, improvedValue } from '../../engine/civilise.ts'
import { ambitionContest, ambitionExtras, ambitionStanding, categoriesGlory, categoryGlory, countsAsArea, extrasGlory, gloryCategoriesOf, harvestWhat, religionGlory, religionIconsOf, resourceCounts } from '../../engine/harvest.ts'
import { inRegion } from '../../engine/map.ts'
import { areaIncome, productionBuilds, productionOutlook } from '../../engine/production.ts'
import { areasOf, inRangeOfEmpire, isBarbarian, ix, landAreasOf, religionsOf, unitType } from '../../engine/query.ts'
import { ARTEFACT_BY_ID } from '../../data/artefacts.ts'
import type { ActionKind, AreaId, Empire, EmpireId, GloryCategory, PlayerId, Religion, UnitClass } from '../../types.ts'
import { sorted, type Evaluator } from '../evaluate.ts'
import { Reach } from '../reach.ts'
import type { Chance } from './chances.ts'
import type { Danger } from './dangers.ts'
import { prospectsOf } from './life.ts'
import { Trial } from './prize.ts'

/** What could raise a category. */
export interface Step {
  /** The first action it takes, and how many of the empire's actions in all. */
  action: Extract<ActionKind, 'production' | 'trade' | 'manoeuvre' | 'civilise'>
  actions: number
  /** What comes after the first kind of action, if another does. */
  then?: 'manoeuvre'
  text: string
  chance: number
  /** Glory at each Harvest, once done. */
  gain: number
  areas: AreaId[]
  rival?: EmpireId
}

/** What could lower it: an area taken from the empire, or another empire passing it. */
export interface Threat {
  text: string
  chance: number
  /** Glory at each Harvest it would cost. */
  loss: number
  areas: AreaId[]
  rival?: EmpireId
}

export interface Source {
  /** `religion` for all that its religion pays. */
  id: string
  label: string
  /** Glory at a Harvest now, and the most the category pays. */
  glory: number
  most: number
  value?: number
  rank?: number
  /** Where another place would pay more: how much more it needs for it, the turns that takes (null: no way in sight), and whether it could take an area from any empire ahead. */
  behind?: { more: string; turns: number | null; reaches: boolean }
  /** The best way to raise it first. */
  steps: Step[]
  /** The likeliest loss first. */
  threats: Threat[]
}

/** How many actions ahead a plan may reach. */
export const FAR = 4
/**
 * The chance that a march still works for each turn it comes later than one that
 * could start now: its rivals move on too. In 56 of its own games (28 Dec 2026)
 * an empire that got nothing from a category scored in it within four turns in
 * half the cases when it was one turn away, in 30% at two, 14% at three and 9%
 * further off.
 */
const UNBUILT = 0.6
/**
 * The chance that one more temple moves an empire up among those of its
 * religion: they build as well, and a temple counts by what its area yields. In
 * 32 of its own games (28 Dec 2026) such temples brought 1.1 glory where 1.9
 * was to be had, the Early Finns of one 1 with five of them; adopting a religion
 * brought what it promised.
 */
const OUTBUILT = 0.6
/** How many areas further off a Manoeuvre brings on average. */
const SPREAD = 2
/** The chance that a Civilise brings an artefact that counts. */
const ARTEFACT = 0.2
/** The chance that an empire level with it, or a step behind, passes it in the next turns: half of such places were lost within three turns in 32 of its own games. */
const PASSED = 0.5
/** A step less likely than this is no plan. */
const LIKELY = 0.1

const cap = (x: string) => x.charAt(0).toUpperCase() + x.slice(1)
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

/** Glory for `v` among `rivals` in a category of `places`: a tie is won half the time. */
export function placed(v: number, rivals: readonly number[], places: number): number {
  if (v <= 0) return 0
  return Math.max(0, places - rivals.reduce((n, r) => n + (r > v ? 1 : r === v ? 0.5 : 0), 0))
}

/** All that its religions pay at a Harvest: the icon on the card, temples, holy sites. */
export function faithGlory(ctx: Ctx, e: Empire): number {
  return religionIconsOf(ctx, e).reduce((n, c) => n + categoryGlory(ctx, e, c).glory, 0) + religionGlory(ctx, e)
}

/** What an empire would be paid at a Harvest now, by the rules' own count. */
export function gloryNow(ctx: Ctx, e: Empire): number {
  const { religion, hinduism } = extrasGlory(ctx, e)
  return categoriesGlory(ctx, e) + religion + hinduism
}

const gloryBy = (kind: GloryCategory['kind']) => (ctx: Ctx, e: Empire): number => gloryCategoriesOf(ctx, e).filter((c) => c.kind === kind).reduce((n, c) => n + categoryGlory(ctx, e, c).glory, 0)
/** What the money it holds pays an empire at a Harvest now. */
export const moneyGlory = gloryBy('money')
/** What its artefacts pay an empire at a Harvest now. */
export const artefactsGlory = gloryBy('artefacts')

const LABEL: Partial<Record<GloryCategory['kind'], string>> = { cities: 'Cities', ships: 'Ships', cavalry: 'Cavalry', landUnits: 'Land units', artefacts: 'Artefacts', progress: 'Progress', money: 'Money', homeland: 'Homeland' }

function labelOf(ctx: Ctx, c: GloryCategory): string {
  if (c.kind === 'resource') return `${cap(c.resource!)} areas`
  if (c.kind === 'areas' || c.kind === 'nonEuropean') {
    const what = c.areaKind === 'land' ? 'Land areas' : c.areaKind === 'sea' ? 'Sea areas' : 'Areas'
    if (c.kind === 'nonEuropean') return `${what} outside Europe`
    const region = c.region && c.region !== 'world' ? (ctx.g.map.regions.find((r) => r.id === c.region)?.name ?? c.region) : null
    return region ? `${what} in ${region}` : what
  }
  return LABEL[c.kind] ?? cap(c.kind)
}

/** Whether an area would count in the category, were it the empire's and in order. */
function countsIn(ctx: Ctx, e: Empire, c: GloryCategory, a: AreaId): boolean {
  const m = ix(ctx)
  if (c.kind === 'homeland') return a === e.homeland
  if (c.kind === 'resource') return resourceCounts(ctx, e, c.resource!, a)
  if (c.kind !== 'areas' && c.kind !== 'nonEuropean') return false
  const land = m.area.get(a)!.kind === 'land'
  if ((c.areaKind === 'land' && !land) || (c.areaKind === 'sea' && land) || !countsAsArea(ctx, e, a)) return false
  const { europe } = ctx.g.map
  return c.kind === 'nonEuropean' ? !(europe && inRegion(m, a, europe)) : inRegion(m, a, c.region ?? 'world')
}

/** What the steps are worked out from, once for an empire. */
interface Means {
  ctx: Ctx
  e: Empire
  held: AreaId[]
  chances: Chance[]
  reach: Reach
  /** What it can spend in its next Production, and what each one after that adds. */
  purse: number
  surplus: number
  builds: ReturnType<typeof productionBuilds>
  /** To see what a category would be with an area taken from a rival. */
  trial: Trial
}

type Way = Omit<Step, 'gain'>
/** How to raise a value by `k`, or null where there is none. */
type Ways = (k: number) => Way | null

const nameOf = (ctx: Ctx, a: AreaId) => ix(ctx).area.get(a)!.name

/** Productions it takes to build `n` units of these classes, or Infinity. */
function productionsFor(x: Means, classes: UnitClass[], n: number): number {
  const types = x.builds.filter((b) => b.id !== 'fort' && !b.blocked.length && (b.pool?.left ?? 0) >= n && classes.includes(unitType(b.id).cls))
  if (!types.length) return Infinity
  const cost = Math.max(1, Math.min(...types.map((b) => b.cost))) * n
  if (cost <= x.purse) return 1
  return x.surplus > 0 ? 1 + Math.ceil((cost - x.purse) / x.surplus) : Infinity
}

/** More areas of a kind: those it could march into, calm, or fight for now, then those further off that nobody holds. */
function moreAreas(x: Means, c: GloryCategory): Ways {
  const { ctx, e } = x
  const m = ix(ctx)
  const counts = (a: AreaId) => countsIn(ctx, e, c, a)
  const free = x.reach.within(ctx, e, x.held, (a) => (counts(a) ? 1 : 0))
  const unrest = x.held.filter((a) => ctx.g.areas[a].disordered && a !== e.homeland && counts(a) && disorderCost(ctx, e, [a]) <= e.money)
  const calm: AreaId[] = []
  for (const a of unrest) if (disorderCost(ctx, e, [...calm, a]) <= e.money) calm.push(a)
  const fights = x.chances.filter((f) => f.how === 'take' && f.change && ctx.g.areas[f.areas[0]]?.heldBy && counts(f.areas[0])).sort((a, b) => b.chance - a.chance)
  // Free ones further on, through free ones, for units still to be built.
  const beyond = new Set<AreaId>()
  const sea = c.areaKind === 'sea'
  let edge = x.held
  const seen = new Set(x.held)
  for (let i = 0; i < 3; i++) {
    edge = edge.flatMap((a) => m.neighbours.get(a) ?? []).filter((a) => !seen.has(a) && seen.add(a) && !ctx.g.areas[a]?.heldBy && !ctx.unitsByArea?.get(a)?.length && (m.area.get(a)!.kind !== 'land') === sea)
    for (const a of edge) if (counts(a) && !free.includes(a)) beyond.add(a)
  }
  return (k) => {
    const names = (list: AreaId[]) => list.map((a) => nameOf(ctx, a)).join(', ')
    const marched = free.slice(0, k)
    if (marched.length === k) return { action: 'manoeuvre', actions: 1, text: `March into ${names(marched)}, which nobody holds`, chance: 0.9, areas: marched }
    const calmed = calm.slice(0, k)
    if (calmed.length === k) return { action: 'civilise', actions: 1, text: `Restore order in ${names(calmed)}`, chance: 1, areas: calmed }
    const rest = k - marched.length
    const taken = fights.slice(0, rest)
    const ways: Way[] = []
    if (taken.length === rest) {
      const [first] = taken
      const text = `${marched.length ? `March into ${names(marched)} and take` : 'Take'} ${taken.map((f) => `${nameOf(ctx, f.areas[0])} from ${f.rival ? ctx.g.empires[f.rival].name : 'its kingdom'}`).join(', ')}`
      ways.push({ action: 'manoeuvre', actions: 1, text, chance: taken.reduce((p, f) => p * f.chance, marched.length ? 0.9 : 1), areas: [...marched, ...taken.map((f) => f.areas[0])], ...(first.rival ? { rival: first.rival } : {}) })
    }
    const far = [...beyond].slice(0, rest)
    const built = productionsFor(x, sea ? ['ship'] : ['infantry', 'missile', 'cavalry'], rest)
    if (far.length === rest && Number.isFinite(built)) ways.push({ action: 'production', actions: built + Math.ceil(k / SPREAD), then: 'manoeuvre', text: `Build ${plural(rest, sea ? 'ship' : 'unit')} and march on into ${names([...marched, ...far])}, which nobody holds`, chance: UNBUILT ** (built + Math.ceil(k / SPREAD) - 1), areas: [...marched, ...far] })
    return ways.sort((a, b) => b.chance / b.actions - a.chance / a.actions)[0] ?? null
  }
}

function moreCities(x: Means): Ways {
  const { ctx, e } = x
  if (isBarbarian(ctx, e)) return () => null
  const { areas } = ctx.g
  const grow = landAreasOf(ctx, e.id)
    .filter((a) => !areas[a].disordered)
    .map((a) => ({ a, by: improvedValue(ctx, e, areas[a].city, false, a) - areas[a].city, fertile: fertileToUrbanise(ctx, e, a) }))
    .filter((c) => c.by > 0)
    .sort((a, b) => b.by - a.by)
  return (k) => {
    // Each Civilise builds in one area, or in two that are fertile.
    const left = [...grow]
    const built: typeof grow = []
    let [n, times] = [0, 0]
    while (n < k && left.length && times < FAR) {
      const pair = left.filter((c) => c.fertile).slice(0, 2)
      const now = pair.length === 2 ? pair : left.slice(0, 1)
      for (const c of now) {
        n += c.by
        built.push(c)
        left.splice(left.indexOf(c), 1)
      }
      times++
    }
    return n >= k ? { action: 'civilise', actions: times, text: `Build in ${built.map((c) => nameOf(ctx, c.a)).join(', ')}`, chance: 1, areas: built.map((c) => c.a) } : null
  }
}

const moreUnits = (x: Means, classes: UnitClass[], one: string, many?: string): Ways => (k) => {
  const actions = productionsFor(x, classes, k)
  return Number.isFinite(actions) ? { action: 'production', actions, text: `Build ${plural(k, one, many)}`, chance: 1, areas: [] } : null
}

function moreProgress(x: Means): Ways {
  const trade = x.chances.find((c) => c.how === 'trade')
  const levels = trade?.change.levels ?? 0
  return (k) => {
    if (!trade || !levels || trade.chance < 0.05) return null
    const actions = Math.ceil(k / levels)
    return { action: 'trade', actions, text: `Win ${actions === 1 ? 'a trade' : `${actions} trades`}, first with ${x.ctx.g.empires[trade.rival!].name}`, chance: trade.chance ** actions, areas: [], rival: trade.rival }
  }
}

const moreMoney = (x: Means): Ways => (k) => (x.surplus > 0 ? { action: 'production', actions: Math.max(1, Math.ceil(k / x.surplus)), text: `Save ${plural(k, 'money', 'money')} from Production`, chance: 0.9, areas: [] } : null)

const moreArtefacts = (): Ways => (k) => ({ action: 'civilise', actions: k, text: k === 1 ? 'Play an artefact, if a card for it comes' : `Play ${k} artefacts, if cards for them come`, chance: ARTEFACT ** k, areas: [] })

function waysOf(x: Means, c: GloryCategory): Ways {
  switch (c.kind) {
    case 'areas':
    case 'nonEuropean':
    case 'resource':
    case 'homeland':
      return moreAreas(x, c)
    case 'cities':
      return moreCities(x)
    case 'ships':
      return moreUnits(x, ['ship'], 'ship')
    case 'cavalry':
      return moreUnits(x, ['cavalry'], 'cavalry unit')
    case 'landUnits':
      return moreUnits(x, ['infantry', 'missile', 'cavalry'], 'land unit')
    case 'progress':
      return moreProgress(x)
    case 'money':
      return moreMoney(x)
    case 'artefacts':
      return moreArtefacts()
    default:
      return () => null
  }
}

/** What a step promises at each Harvest against the actions it takes: what the best one is chosen by. */
export const yieldOf = (s: Step): number => (s.gain * s.chance) / s.actions

/** How the category would stand with an area taken from a rival: one more for the empire where it counts, one fewer for the rival. */
function pushes(x: Means, c: GloryCategory, value: number, glory: number): Step[] {
  const { ctx, e, trial } = x
  const areaKind = c.kind === 'areas' || c.kind === 'nonEuropean'
  return x.chances.flatMap((f): Step[] => {
    const [a] = f.areas
    const rival = f.how === 'take' && f.rival && ctx.g.areas[a]?.heldBy === f.rival ? f.rival : null
    if (!rival) return []
    const others = trial.without(a, () => ambitionContest(trial.ctx, trial.ctx.g.empires[e.id], c).rows).filter((r) => r.empireId !== e.id)
    const gain = placed(value + (areaKind && countsIn(ctx, e, c, a) ? 1 : 0), others.map((r) => r.value), c.n ?? 1) - glory
    return gain > 0 ? [{ action: 'manoeuvre', actions: 1, text: `Take ${nameOf(ctx, a)} from ${ctx.g.empires[rival].name}`, chance: f.chance, gain, areas: [a], rival }] : []
  })
}

/** Turns until `k` more of the category are there, a plan or not. */
function turnsFor(x: Means, c: GloryCategory, ways: Ways, k: number): number | null {
  const way = ways(k)
  if (way) return way.actions
  if (c.kind !== 'areas' && c.kind !== 'nonEuropean') return null
  const built = productionsFor(x, c.areaKind === 'sea' ? ['ship'] : ['infantry', 'missile', 'cavalry'], k)
  return Number.isFinite(built) ? built + Math.ceil(k / SPREAD) : null
}

const best = (steps: (Step | null)[]): Step[] => steps.filter((s): s is Step => s !== null && s.gain > 0 && s.actions <= FAR && s.chance >= LIKELY).sort((a, b) => yieldOf(b) - yieldOf(a))

/** One of the card's categories but religion. */
function categoryOf(x: Means, c: GloryCategory): Source {
  const { ctx, e } = x
  const { glory, most, value = 0, rank } = ambitionStanding(ctx, e, c)
  const source: Source = { id: harvestWhat(e, c), label: labelOf(ctx, c), glory, most, value, ...(rank ? { rank } : {}), steps: [], threats: [] }
  const ways = waysOf(x, c)
  const step = (k: number, gain: number): Step | null => {
    const way = gain > 0 ? ways(k) : null
    return way && { ...way, gain }
  }
  if (c.kind === 'homeland') source.steps = best([value ? null : step(1, 2)])
  else if (c.kind === 'resource') source.steps = best([1, 2, 3].map((k) => step(k, Math.min(k, most - glory))))
  else {
    const { line, rows } = ambitionContest(ctx, e, c)
    if (!line) return source
    const rivals = rows.filter((r) => r.empireId !== e.id)
    const values = rivals.map((r) => r.value)
    const places = c.n ?? 1
    // One more than each of those ahead of it, or level, has.
    const targets = new Set([...rivals.filter((r) => r.value >= value).map((r) => Math.floor(r.value) + 1 - value), ...(value ? [] : [1])])
    const more = [...targets].filter((k) => k > 0 && placed(value + k, values, places) > glory).sort((a, b) => a - b)
    source.steps = best([...more.map((k) => step(k, placed(value + k, values, places) - glory)), ...pushes(x, c, value, glory)])
    if (more.length) {
      const ahead = new Set(rivals.filter((r) => r.value >= value).map((r) => r.empireId))
      source.behind = { more: `${more[0]} more`, turns: turnsFor(x, c, ways, more[0]), reaches: x.chances.some((f) => f.how === 'take' && f.rival !== undefined && ahead.has(f.rival)) }
    }
    // Whoever is level with it or a step behind could pass it.
    if (glory > 0) {
      const margin = Math.max(1, 0.15 * value)
      for (const r of rivals) {
        const lead = value - r.value
        if (!r.value || lead < 0 || lead > margin || (lead === 0 && (r.rank ?? 0) < (rank ?? 0))) continue
        source.threats.push({ text: `${ctx.g.empires[r.empireId].name} could pass it, ${r.value} against ${value}`, chance: PASSED, loss: Math.min(1, glory), areas: [], rival: r.empireId })
      }
    }
  }
  return source
}

/** All that its religion pays, or could: following one that an empire in Range has, and temples. */
function religion(x: Means): Source {
  const { ctx, e } = x
  const own = religionsOf(e)
  const now = faithGlory(ctx, e)
  const out: Source = { id: 'religion', label: 'Religion', glory: now, most: now, steps: [], threats: [] }
  const { deusVult } = ctx.opts
  const income = (a: AreaId) => (ctx.g.areas[a].disordered ? 0 : areaIncome(ctx, e, a))
  const sites = landAreasOf(ctx, e.id).filter((a) => !ctx.g.areas[a].temple && !ctx.g.areas[a].disordered).sort((a, b) => income(b) - income(a))
  /** What its religions would pay with this one as well, and temples of it in these areas. */
  const paid = (r: Religion, temples: AreaId[], artefact?: string): number => {
    const { ctx: at } = new Trial(ctx)
    const me = at.g.empires[e.id]
    if (artefact) me.cardArtefacts = [...me.cardArtefacts, artefact]
    for (const a of areasOf(at, e.id)) if (artefact) at.g.areas[a].disordered = false
    for (const a of temples) at.g.areas[a].temple = { religion: r, empireId: e.id }
    return faithGlory(at, me)
  }
  const steps: (Step | null)[] = []
  const more = (gain: number, step: Omit<Step, 'gain'>) => {
    out.most = Math.max(out.most, now + gain)
    steps.push({ ...step, gain })
  }
  if (deusVult) {
    for (const r of own) {
      if (e.renouncedReligions.includes(r)) continue
      for (const n of [1, 2]) if (sites.length >= n) more(paid(r, sites.slice(0, n)) - now, { action: 'civilise', actions: n, text: `Build ${n === 1 ? 'a temple' : 'temples'} of ${cap(r)} in ${sites.slice(0, n).map((a) => nameOf(ctx, a)).join(', ')}`, chance: OUTBUILT, areas: sites.slice(0, n) })
    }
  }
  // No empire with an area in disorder may adopt (08.031), and it pays for order only after that part of a Civilise.
  const unrest = x.held.filter((a) => ctx.g.areas[a].disordered)
  const cost = unrest.length ? disorderCost(ctx, e, unrest) : 0
  const waits = cost <= e.money ? 0 : x.surplus > 0 ? Math.ceil((cost - e.money) / x.surplus) : Infinity
  for (const def of Object.values(ARTEFACT_BY_ID)) {
    if (def.kind !== 'religion' || !def.religion || own.includes(def.religion) || artefactProblem(ctx, def, e, { adopting: true })) continue
    const from = Object.values(ctx.g.empires).find((o) => o.id !== e.id && religionsOf(o).includes(def.religion!) && inRangeOfEmpire(ctx, e, o.id))
    if (!from || !Number.isFinite(waits)) continue
    const temple = deusVult ? landAreasOf(ctx, e.id).filter((a) => !ctx.g.areas[a].temple).sort((a, b) => areaIncome(ctx, e, b) - areaIncome(ctx, e, a)).slice(0, 1) : []
    const actions = 1 + (unrest.length ? 1 + waits : 0)
    const calm = unrest.length ? `Restore order in ${unrest.map((a) => nameOf(ctx, a)).join(', ')}${waits ? ` once it has the $${cost}` : ''}, then adopt` : 'Adopt'
    more(paid(def.religion, temple, def.id) - now, { action: waits ? 'production' : 'civilise', actions, text: `${calm} ${def.name} from ${from.name}${temple.length ? ` and build a temple in ${nameOf(ctx, temple[0])}` : ''}`, chance: 0.95 ** actions, areas: [...unrest, ...temple], rival: from.id })
  }
  out.steps = best(steps)
  // Its place among the faithful, by what the areas with their temples yield.
  const temples = ambitionExtras(ctx, e).find((extra) => extra.what.startsWith('temples of '))
  if (!temples) return out
  const value = temples.value ?? 0
  const ahead = temples.rows.filter((row) => row.empireId !== e.id && row.value >= value)
  Object.assign(out, { value, ...(temples.rank ? { rank: temples.rank } : {}), most: Math.max(out.most, now + (temples.most ?? 0) - temples.glory) })
  if (ahead.length) {
    const short = Math.min(...ahead.map((row) => row.value)) + 1 - value
    let sum = 0
    const needed = sites.findIndex((a) => (sum += income(a)) >= short)
    out.behind = { more: `$${short} more from areas with its temples`, turns: needed < 0 ? null : needed + 1, reaches: x.chances.some((f) => f.how === 'take' && ahead.some((row) => row.empireId === f.rival)) }
  }
  return out
}

/** What each of the areas a rival could take would cost, category by category. */
function losses(x: Means, sources: Source[], cats: GloryCategory[], dangers: Danger[]): void {
  const { ctx, e } = x
  const trial = new Trial(ctx)
  const likeliest = new Map<AreaId, Danger>()
  const odds = (d: Danger) => 0.4 * (d.capacity * d.desire.value) ** 2
  for (const d of dangers) if (odds(d) > (likeliest.has(d.area) ? odds(likeliest.get(d.area)!) : 0.02)) likeliest.set(d.area, d)
  for (const [area, d] of likeliest) {
    const then = trial.without(area, () => {
      const me = trial.ctx.g.empires[e.id]
      return new Map<string, number>([['religion', faithGlory(trial.ctx, me)], ...cats.map((c): [string, number] => [harvestWhat(e, c), categoryGlory(trial.ctx, me, c).glory])])
    })
    for (const s of sources) {
      const loss = s.glory - (then.get(s.id) ?? 0)
      if (loss > 0) s.threats.push({ text: `${ctx.g.empires[d.rival].name} could take ${nameOf(ctx, area)}`, chance: odds(d), loss, areas: [area, ...d.strike.parties.map((p) => p.from)], rival: d.rival })
    }
  }
  for (const s of sources) s.threats.sort((a, b) => b.chance * b.loss - a.chance * a.loss)
}

/** Every category of each of the player's empires. */
export function sourcesOf(position: Ctx, me: PlayerId, ev: Evaluator): Map<EmpireId, Source[]> {
  const ctx = sorted(position)
  const { chances, dangers } = prospectsOf(position, me, ev)
  const reach = new Reach()
  const out = new Map<EmpireId, Source[]>()
  for (const e of Object.values(ctx.g.empires)) {
    if (e.owner !== me) continue
    const { remaining, income, upkeep } = productionOutlook(ctx, e)
    const x: Means = { ctx, e, held: areasOf(ctx, e.id), chances: chances.filter((c) => c.empireId === e.id), reach, purse: Math.max(0, remaining), surplus: income.total - upkeep, builds: productionBuilds(ctx, e), trial: new Trial(ctx) }
    const cats = gloryCategoriesOf(ctx, e).filter((c) => c.kind !== 'religion')
    const sources = [...cats.map((c) => categoryOf(x, c)), religion(x)]
    losses(x, sources, cats, dangers.filter((d) => d.empireId === e.id))
    out.set(e.id, sources)
  }
  return out
}
