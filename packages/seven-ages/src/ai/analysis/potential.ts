// An empire's glory potential (Lior, 28 Dec 2026: "My first and foremost
// questions is always: what's the glory potential"): what it earns at a Harvest
// now, what is coming if it goes on as empires usually do, and the most it
// could realistically earn from here, by when and by which actions.
//
// The computer player goes by it where WEIGHTS.foresee is more than 0 (../player.ts).
//
// The potential is found by playing the empire on in the abstract: not unit by
// unit on the map, but by what each action brings. A Manoeuvre puts every unit
// it can spare into an area worth having, further off with each march; a
// Production builds what the areas still open would take; a Civilise restores
// order, builds cities and temples and may take up a religion; a trade brings
// levels. All orders of these are tried some turns ahead, while everybody else
// grows as they have room to (../room.ts). So Start is followed by a Manoeuvre
// where units have somewhere to go, and by something else where they don't.
//
// What counts is what the player's empires earn together (Lior, same day: an
// empire paid 2 for a category and another paid 1 "don't nessaserily compete"):
// a place taken from an empire of the same player costs what that one loses.
// Places count everybody's areas, wanted or not, so an empire can also push a
// sister down in a category that isn't on its own card.

import { ARTEFACT_BY_ID, templeGlory } from '../../data/artefacts.ts'
import { cardById } from '../../data/cards/index.ts'
import { isDark, LAST_LEVEL } from '../../data/progress.ts'
import { artefactProblem, disorderCost, fertileToUrbanise, improvedValue } from '../../engine/civilise.ts'
import { areasToTry, nothingKnown, type Ctx } from '../../engine/context.ts'
import { ambitionContest, categoryGlory, categoryValue, faithExtras, gloryCategoriesOf, shareTemples } from '../../engine/harvest.ts'
import { areaIncome, productionBuilds, productionOutlook } from '../../engine/production.ts'
import { ageOfEmpire, areasOf, hasEffect, inRangeOfEmpire, isBarbarian, ix, landAreasOf, leadersOf, religionsOf, statsOf, unitType } from '../../engine/query.ts'
import { rankedTradePartners } from '../../engine/trade.ts'
import type { AreaId, Empire, EmpireId, GloryCategory, PlayerId, Religion } from '../../types.ts'
import { paidThen } from '../ahead.ts'
import { joining } from './newcomers.ts'
import { defences, edge, expectedPlaces, sorted, stackStrength, turnsLeft, winOdds } from '../evaluate.ts'
import { faithGlory, gloryNow } from '../goals/sources.ts'
import { Trial } from '../goals/prize.ts'
import { hostsOf, MARCHES, strengthBy } from './campaign.ts'
import { conquestPrice, INCOME, MEASURED, paysUpkeep } from './governments.ts'
import { paces } from './paces.ts'
import { Room } from '../room.ts'
import { tradeOdds, warStops } from '../trades.ts'
import { counts } from '../units.ts'
import { tally } from '../tally.ts'
import { WEIGHTS } from '../weights.ts'

/** Turns ahead that are played, and those within which a potential counts as near. */
export const FAR_OFF = 6
export const NEAR = 3
/** The numbers the study is fitted by: see analysis.test.ts and the thread of 28 Dec 2026. */
export const MODEL = {
  /** The chance to take and keep a free area with no rival beside it, and with one. */
  alone: 0.85,
  contested: 0.55,
  /**
   * The chance each turn that a free area is taken by somebody else, by how many rival empires hold land beside it, and an empire's own homeland: 60 of
   * its own games, 29 Dec 2026 (50,000 cases). Of the homelands that fell empty with its own units next door half were never seen again.
   */
  goes: [0.01, 0.08, 0.17, 0.28],
  homeGoes: [0.01, 0.2, 0.2, 0.6],
  /** That enough units to beat its defence bring in an area somebody holds. */
  fought: 0.5,
  /** How many areas further off each Manoeuvre reaches; with WEIGHTS.paces what the movement points allow, up to this. */
  march: 2,
  /** What a crossing leaves of a chance. */
  crossing: 0.6,
  /** An artefact that counts, for each Civilise. */
  artefact: 0.2,
  /** What is left of the glory a religion promises, as others may take it up later, beside the temples the present ones have room for (../room.ts). */
  outbuilt: 0.9,
  /**
   * What each turn it is off leaves of a gain. In the first round played by it (18 games, 29 Dec 2026) goals one turn off brought 0.9 of the 1.2 they
   * promised, those two or three turns off half, those five or six a quarter: rivals, wars and other goals come in between. Religion kept its promises.
   */
  each: 0.75,
}

/** `wait` is any action that does nothing for the empire itself, such as a Destiny: tried only as the first. */
export type Act = 'manoeuvre' | 'production' | 'civilise' | 'trade' | 'wait'

export interface Holder { name: string; empireId: EmpireId; value: number; sister: boolean }

export interface CategoryPotential {
  id: string
  label: string
  now: number
  coming: number
  /** What the best way found brings here, near and in all; `most` is what the card pays. */
  near: number
  potential: number
  most: number
  value: number
  /** What it would have then. */
  reach: number
  /** Those that stay ahead of it. */
  ahead: Holder[]
  /** Areas that count, not its own, that it could get to: free, held by rivals it could or couldn't beat, held by sisters. */
  areas?: { free: number; beatable: number; strong: number; sisters: number }
}

export interface Potential {
  empireId: EmpireId
  now: number
  /** At a Harvest three turns from now, all things going on as they do. */
  coming: number
  /** The most at a Harvest within three turns, and within six. */
  near: number
  potential: number
  by: number
  /** The way there that pays most over the turns left, and what it pays at each Harvest, for this empire alone. */
  acts: Act[]
  curve: number[]
  /** Glory over the turns left by that way, less what sisters lose; the same if it only stood still. */
  value: number
  idle: number
  /** By the first action. */
  first: { act: Act; value: number }[]
  /** Glory at a Harvest its sisters lose by it, once there. */
  sisters: number
  /** The religion that way takes up or builds temples for. */
  religion?: {
    religion: Religion
    adopt: boolean
    leave: boolean
    glory: number
    /** Its costs (Lior, 28 Dec 2026): the glory it hands to all rivals at a Harvest; what it pays only if they build no more temples; the Civilises it takes; the income its temples take away each turn. */
    hands: number
    risk: number
    civilises: number
    income: number
  }
  categories: CategoryPotential[]
  /** What it could go for, the best first (Lior, 28 Dec 2026: "Maybe the greed should choose a goal"): for each source of glory the way that raises it most of all. */
  aims: Aim[]
}

/** One goal an empire could go for, with the way there that pays most over the turns left. */
export interface Aim {
  id: string
  label: string
  /** The glory at a Harvest it adds once there, by how many turns from now, and by which actions. */
  gain: number
  by: number
  acts: Act[]
  /** Glory over the turns left by this way, less what sisters lose. */
  value: number
}

/** `steps`: from any area of its own, where new units may come up; `far`: from the nearest with a unit to spare now. */
/** `force`: with WEIGHTS.campaign, or WEIGHTS.homes for its homeland, what it could bring against who holds it by its first, second, … march (./campaign.ts); `way`: what a crossing leaves of the chance. */
/** `goes`: the chance each turn that somebody else takes it first. */
interface Target { area: AreaId; steps: number; far: number; units: number; chance: number; goes: number; worth: number; land: boolean; income: number; holder?: EmpireId | 'kingdom'; sister?: boolean; force?: { lead: number; units: number }[]; way?: number; /** Glory it costs a Democracy to take it. */ price?: number }

interface Contest {
  category: GloryCategory
  alone: boolean
  out: boolean
  now: number
  most: number
  value: number
  places: number
  rivals: { empire: Empire; value: number; then: number[] }[]
  /** Rivals yet to come, by turns from now (./newcomers.ts). */
  joining: [number, number][][]
  /** Whose category it is: the empire's own, or a sister's it stands in the way of. */
  of: Empire
  /** What values were found to be worth, by turns from now: `placesAt`. */
  known: Map<number, number>[]
}

/** Its state a few turns on, in the abstract. */
interface Sketch {
  marches: number
  land: number
  ships: number
  budget: number
  surplus: number
  got: Target[]
  built: { land: number; cavalry: number; ship: number }
  civilised: number
  trades: number
  /** Glory it paid once on the way there: a Democracy for areas taken from others, less what a Capitalist won by trades. */
  paid: number
  /** Actions taken before it, so turns gone by. */
  age: number
}

/** What there is to build of a kind at a level: what each costs, cheapest first, as far as the counters go. */
interface Goods { foot: number[]; horse: number[]; ship: number[] }

/** Fewer counters left to build than this, and it matters what the next levels unlock. */
const SHORT = 5

const LABEL: Partial<Record<GloryCategory['kind'], string>> = { cities: 'Cities', ships: 'Ships', cavalry: 'Cavalry', landUnits: 'Land units', artefacts: 'Artefacts', progress: 'Progress', money: 'Money', homeland: 'Homeland' }

export function labelOf(ctx: Ctx, c: GloryCategory): string {
  if (c.kind === 'resource') return `${c.resource!.charAt(0).toUpperCase()}${c.resource!.slice(1)} areas`
  if (c.kind === 'areas' || c.kind === 'nonEuropean') {
    const what = c.areaKind === 'land' ? 'Land' : c.areaKind === 'sea' ? 'Seas' : 'Areas'
    return `${what} ${c.kind === 'nonEuropean' ? 'outside Europe' : c.region && c.region !== 'world' ? `in ${ctx.g.map.regions.find((r) => r.id === c.region)?.name ?? c.region}` : 'in the world'}`
  }
  return LABEL[c.kind] ?? c.kind
}

const holderOf = (ctx: Ctx, a: AreaId): EmpireId | 'kingdom' | null => ctx.g.areas[a]?.heldBy ?? ctx.unitsByArea?.get(a)?.[0]?.empireId ?? null

/** The areas an empire could go for, further and further off, over those nobody holds. */
function targetsOf(ctx: Ctx, e: Empire, wants: (a: AreaId) => number, front: number, afloat: boolean, spare: AreaId[]): Target[] {
  const m = ix(ctx)
  const land = (a: AreaId) => m.area.get(a)!.kind === 'land'
  const own = areasOf(ctx, e.id)
  const away = new Map<AreaId, number>(spare.map((a) => [a, 0]))
  let walk: ReturnType<typeof paces> | undefined
  for (let [border, n] = [spare, 1]; border.length && n <= MODEL.march * 4; n++) {
    border = border.flatMap((from) => (m.neighbours.get(from) ?? []).filter((a) => {
      if (away.has(a) || (!land(a) && !afloat)) return false
      away.set(a, n)
      const holder = holderOf(ctx, a)
      return !holder || holder === e.id
    }))
  }
  if (WEIGHTS.paces) {
    const free = (a: AreaId) => !holderOf(ctx, a)
    const may = (a: AreaId) => land(a) || afloat
    const spared = paces(ctx, e, spare, (a) => free(a) || holderOf(ctx, a) === e.id, may)
    away.clear()
    for (const [a, x] of spared) away.set(a, x.steps)
    walk = paces(ctx, e, own, free, may)
  }
  // By how it is come to: a way over water is less sure.
  const seen = new Map<AreaId, number>(own.map((a) => [a, land(a) ? 1 : MODEL.crossing]))
  const out: Target[] = []
  let hosts: ReturnType<typeof hostsOf> | undefined
  /** Takes an area for a target, come to from another; true where one could go on from it. */
  const add = (a: AreaId, from: AreaId, steps: number): boolean => {
    const way = land(a) ? seen.get(from)! : MODEL.crossing
    seen.set(a, way)
    const holder = holderOf(ctx, a)
    const base = { area: a, steps, far: Math.max(steps, away.get(a) ?? Infinity), land: land(a), worth: wants(a), income: land(a) ? areaIncome(ctx, e, a) : 0 }
    if (!holder) {
      const near = new Set<EmpireId>()
      for (const b of m.neighbours.get(a) ?? []) {
        const h = holderOf(ctx, b)
        // Whoever only stands ashore doesn't keep a ship from the sea.
        if (h && h !== 'kingdom' && ctx.g.empires[h] && ctx.g.empires[h].owner !== e.owner && !(WEIGHTS.sense && !land(a) && land(b))) near.add(h)
      }
      const goes = (a === e.homeland ? MODEL.homeGoes : MODEL.goes)[Math.min(near.size, 3)]
      // Ships sail there by themselves: only what they carry ashore has a crossing before it.
      out.push({ ...base, units: 1, chance: (WEIGHTS.sense && !land(a) ? 1 : way) * (near.size ? MODEL.contested : MODEL.alone), goes })
      return true
    }
    const other = holder === 'kingdom' ? undefined : ctx.g.empires[holder]
    if (other?.owner === e.owner) out.push({ ...base, units: Infinity, chance: 0, goes: 0, holder, sister: true })
    else {
      const defence = stackStrength(ctx, a, holder, e.owner) + defences(ctx, a, holder, ageOfEmpire(other ?? e)) - (other ? edge(e, other) : 0)
      out.push({ ...base, units: Math.max(1, Math.ceil((defence + 2) / front)), chance: way * MODEL.fought, goes: 0, holder, ...(WEIGHTS.govern && land(a) ? { price: conquestPrice(ctx, e, holder) } : {}), ...((WEIGHTS.campaign || (WEIGHTS.homes && a === e.homeland)) && land(a) && base.worth > 0.02 ? { force: strengthBy(ctx, e, (hosts ??= hostsOf(ctx, e)), a, holder), way } : {}) })
    }
    return false
  }
  if (walk) {
    for (const [a, x] of walk) if (x.steps && !seen.has(a)) add(a, x.via, x.steps)
    return out
  }
  let border = own
  for (let steps = 1; steps <= MODEL.march * 4; steps++) {
    const next: AreaId[] = []
    for (const from of border) {
      for (const a of m.neighbours.get(from) ?? []) {
        if (seen.has(a) || (!land(a) && !afloat)) continue
        if (add(a, from, steps)) next.push(a)
      }
    }
    border = next
  }
  return out
}

/** What so many Civilises add to its cities. */
function citiesAfter(ctx: Ctx, e: Empire, times: number): number[] {
  const at = new Map(isBarbarian(ctx, e) ? [] : landAreasOf(ctx, e.id).map((a) => [a, ctx.g.areas[a].city]))
  const out = [0]
  let gained = 0
  for (let i = 0; i < times; i++) {
    const steps = [...at].map(([a, v]) => ({ a, v, by: improvedValue(ctx, e, v, false, a) - v, fertile: fertileToUrbanise(ctx, e, a) })).filter((x) => x.by > 0).sort((x, y) => y.by - x.by)
    const pair = steps.filter((x) => x.fertile).slice(0, 2)
    for (const x of pair.length === 2 ? pair : steps.slice(0, 1)) {
      gained += x.by
      at.set(x.a, x.v + x.by)
    }
    out.push(gained)
  }
  return out
}

/** Cities that could grow under temples of a religion, the one that brings its area the most income first: temples count by that (11.016). */
function grownUnder(ctx: Ctx, e: Empire, r: Religion): { area: AreaId; to: number; by: number }[] {
  return landAreasOf(ctx, e.id).flatMap((area) => {
    const st = ctx.g.areas[area]
    if (st.temple?.religion !== r || st.disordered) return []
    const was = st.city
    const to = improvedValue(ctx, e, was, false, area)
    if (to <= was) return []
    const before = areaIncome(ctx, e, area)
    st.city = to
    const by = areaIncome(ctx, e, area) - before
    st.city = was
    return by > 0 ? [{ area, to, by }] : []
  }).sort((a, b) => b.by - a.by)
}

/**
 * What its religions are likely to pay an empire `turns` from now if it did nothing more for them while the others who follow them built temples and grew
 * the cities under them. In 72 of its own games (29 Dec 2026, 4,667 cases) what temples count for grew within three turns by about half of the room for new ones and
 * 0.7 of what the cities under them could still bring. Close values are told apart by how far apart they are: a small lead is soon gone.
 * `cities` keeps what each other empire's cities could bring from one position to the next: only what `e` has may differ between them.
 */
function faithLikely(ctx: Ctx, e: Empire, turns: number, room: Room, cities: Map<string, number[]>): number {
  let n = 0
  for (const x of faithExtras(ctx, e)) {
    const own = x.rows.find((r) => r.empireId === e.id)?.value ?? 0
    if (!x.what.startsWith('temples of ') || !own) {
      n += x.glory
      continue
    }
    const blur = Math.max(0.35, 0.1 * own)
    let ahead = 0
    for (const rival of x.rows) {
      if (rival.empireId === e.id) continue
      const who = ctx.g.empires[rival.empireId]
      const key = `${who.id}|${x.what}`
      let grown = cities.get(key)
      if (!grown) cities.set(key, (grown = grownUnder(ctx, who, x.what.slice('temples of '.length) as Religion).map((c) => c.by)))
      const then = rival.value + 0.5 * room.temples(who, turns) + 0.7 * Math.min(1, turns / 3) * grown.slice(0, Math.ceil(turns)).reduce((sum, by) => sum + by, 0)
      if (then > 0) ahead += 1 / (1 + Math.exp((own - then) / blur))
    }
    const place = Math.floor(ahead)
    n += templeGlory(x.rows.length, place) + (ahead - place) * (templeGlory(x.rows.length, place + 1) - templeGlory(x.rows.length, place))
  }
  return n
}

/** `hands`: glory at a Harvest that all rivals together gain by it; `sure`: what it would pay if they built no more temples; `income`: what its new temples cost it a turn. */
interface Faith { hands: number; sure: number; income: number; glory: number; sisters: number; rivals: number; religion?: Religion; adopt: boolean; leave?: boolean }

/**
 * What each glory of another player's empires counts against one of the player's own: that of the player who is ahead for more, since "an empire can serve as
 * a weapon against a high performer" (Lior, 28 Dec 2026), whoever else gains by it. Who is ahead is told by the glory in hand and what is coming.
 */
export function sharesOf(ctx: Ctx, me: PlayerId): Map<PlayerId, number> {
  const others = ctx.seats.filter((p) => p !== me)
  const standing = new Map(others.map((p) => [p, ctx.g.players[p]?.glory ?? 0]))
  const left = turnsLeft(ctx)
  for (const x of Object.values(ctx.g.empires)) if (standing.has(x.owner)) standing.set(x.owner, standing.get(x.owner)! + left * gloryNow(ctx, x))
  const first = [...others].sort((a, b) => standing.get(b)! - standing.get(a)!)[0]
  const usual = WEIGHTS.rivals / Math.max(1, others.length)
  const most = WEIGHTS.whole ? 1 : HIGH_PERFORMER
  if (!WEIGHTS.sense) return new Map(others.map((p) => [p, p === first ? most : usual]))
  // Who is nearly level with the first counts nearly as much: a glory more or less for one of two such players made the same move look cheap, and taking it back a gain.
  const top = standing.get(first) ?? 0
  return new Map(others.map((p) => [p, usual + (most - usual) * Math.max(0, 1 - (top - standing.get(p)!) / Math.max(1, NEARLY * top))]))
}
/** With `whole` it counts in full: "whoever else gains by it". */
const HIGH_PERFORMER = 0.6
/** Behind the first by this part of its glory a player is like any other. */
const NEARLY = 0.15
/** Glory at a Harvest a new religion has to bring on balance: in doubt an empire rather stays out. What else religions let their followers do isn't counted yet. */
const DOUBT = 0.3

/** A position in which one empire's land and cards may be changed, for its religions to be tried: nobody moves or takes anything, so who stands and holds what is as it was. */
function ownWay(ctx: Ctx, id: EmpireId): Ctx {
  const { g, known } = ctx
  const areas = areasToTry(g.areas, id)
  const markers = known!.markers.of === g.areas ? { of: areas, by: known!.markers.by } : { of: null, by: new Map() }
  return { ...ctx, g: { ...g, areas, empires: { ...g.empires, [id]: { ...g.empires[id] } } }, known: { ...nothingKnown(), areas: known!.areas, units: known!.units, markers } }
}

/**
 * What its religions pay after so many Civilises, by the one that brings most, its sisters' part of the change counted and what it hands to rivals taken
 * off: "the glory gain from them is dependent on the number of followers. That means that incorrect followers are contributing a lot to other
 * empires" (Lior, 28 Dec 2026).
 *
 * It was about half of a late decision (29 Dec 2026), so each way is carried on from one Civilise to the next, and what the others have, which none of
 * them changes, is worked out once.
 */
function faithAfter(ctx: Ctx, e: Empire, times: number, room: Room): Faith[] {
  const cities = new Map<string, number[]>()
  // Doing nothing more for it, a lead shrinks as the others build: what a Civilise brings is told against that.
  const now = Math.min(faithGlory(ctx, e), faithLikely(ctx, e, 2, room, cities))
  const share = sharesOf(ctx, e.owner)
  const before = new Map(Object.values(ctx.g.empires).filter((x) => x.id !== e.id).map((x) => [x, faithGlory(ctx, x)]))
  /** What the others who follow the religion get more than now. */
  const others = (at: Ctx, r: Religion): Pick<Faith, 'hands' | 'sisters' | 'rivals'> => {
    const more = { hands: 0, sisters: 0, rivals: 0 }
    for (const [x, was] of before) {
      if (!religionsOf(x).includes(r)) continue
      const by = faithGlory(at, at.g.empires[x.id]) - was
      if (x.owner === e.owner) more.sisters += by
      else {
        more.hands += by
        more.rivals += share.get(x.owner)! * by
      }
    }
    return more
  }
  const earns = (at: Ctx) => landAreasOf(at, e.id).reduce((n, a) => n + (at.g.areas[a].disordered ? 0 : areaIncome(at, at.g.empires[e.id], a)), 0)
  const still: Faith = { hands: 0, sure: faithGlory(ctx, e), income: 0, glory: now, sisters: 0, rivals: 0, adopt: false }
  const unrest = areasOf(ctx, e.id).filter((a) => ctx.g.areas[a].disordered)
  const sites = landAreasOf(ctx, e.id).filter((a) => !ctx.g.areas[a].temple).sort((a, b) => areaIncome(ctx, e, b) - areaIncome(ctx, e, a))
  /** What a religion pays after one Civilise for it, two, …: each time it is asked, after one more. */
  const paying = (r: Religion, artefact?: string): (() => Faith) => {
    const trial = ownWay(ctx, e.id)
    const me = trial.g.empires[e.id]
    if (artefact) me.cardArtefacts = [...me.cardArtefacts, artefact]
    // Order comes back only where it can be paid for.
    if (!WEIGHTS.whole || !WEIGHTS.creed || !unrest.length || disorderCost(ctx, e, unrest) <= Math.max(e.money, productionOutlook(ctx, e).remaining)) for (const a of unrest) trial.g.areas[a].disordered = false
    const work = trial
    let [n, income] = [0, 0]
    /** Its temples to other religions next door, which one here puts in disorder (08.047). In 40 deals of the iPad (29 Dec 2026) such a temple came 77 times, and the area it cost mostly stayed in disorder to the end. */
    const torn = (a: AreaId) => (WEIGHTS.whole && WEIGHTS.creed ? (ix(ctx).neighbours.get(a) ?? []).filter((b) => ctx.g.areas[b]?.heldBy === e.id && ctx.g.areas[b].temple && ctx.g.areas[b].temple!.religion !== r) : [])
    const places = WEIGHTS.whole ? [...sites.filter((a) => !torn(a).length), ...sites.filter((a) => torn(a).length)] : sites
    return () => {
      const site = ctx.opts.deusVult ? places[n] : undefined
      n++
      if (site) {
        const before = areaIncome(work, me, site)
        trial.g.areas[site].temple = { religion: r, empireId: e.id }
        income += before - areaIncome(work, me, site)
        for (const a of torn(site)) trial.g.areas[a].disordered = true
      }
      // A temple counts by the income of its area, so the same Civilise also grows a city under one.
      const city = grownUnder(work, me, r)[0]
      if (city) trial.g.areas[city.area].city = city.to
      // Nobody has moved, but what was asked of the position before this Civilise no longer holds.
      const at = shareTemples(ctx, { ...work, known: { ...work.known!, contests: new Map(), categories: new Map() } }, e.id)
      const sure = faithGlory(at, me)
      const then = faithLikely(at, me, n + (artefact ? 1 : 0) + 1, room, cities)
      return { ...others(at, r), sure, income, glory: then > now ? now + MODEL.outbuilt * (then - now) : then, religion: r, adopt: Boolean(artefact) }
    }
  }
  const ways: { r: Religion; artefact?: string; from: number }[] = religionsOf(e).filter((r) => !e.renouncedReligions.includes(r)).map((r) => ({ r, from: 0 }))
  for (const def of Object.values(ARTEFACT_BY_ID)) {
    if (def.kind !== 'religion' || !def.religion || religionsOf(e).includes(def.religion) || artefactProblem(ctx, def, e, { adopting: true })) continue
    // An empire with an area in disorder may not adopt (08.031): order first.
    if (Object.values(ctx.g.empires).some((o) => o.id !== e.id && religionsOf(o).includes(def.religion!) && inRangeOfEmpire(ctx, e, o.id))) ways.push({ r: def.religion, artefact: def.id, from: unrest.length ? 1 : 0 })
  }
  // A Religious leader starts one that nobody has to follow yet (08.011). Without this the forecast missed most of what the Israelites (Moses) and the
  // Sumerians earn: 1.6 and 2.7 glory a Harvest said over their first six, 4.5 and 4.4 came (73 games of 29 Dec 2026, 35 and 31 starts).
  if (WEIGHTS.whole && leadersOf(ctx, e.id).some((l) => l.types.includes('religious'))) {
    for (const def of Object.values(ARTEFACT_BY_ID)) {
      if (def.kind !== 'religion' || !def.religion || ways.some((w) => w.r === def.religion) || artefactProblem(ctx, def, e)) continue
      ways.push({ r: def.religion, artefact: def.id, from: 0 })
    }
  }
  // Leaving one that mostly pays the others. What the rest pays shrinks as well: counted whole, taking up a religion to leave it again looked like a gain.
  const faithStays = (at: Ctx, me: Empire) => (WEIGHTS.sense && WEIGHTS.fades ? Math.min(faithGlory(at, me), faithLikely(at, me, 2, room, cities)) : faithGlory(at, me))
  const leaving = religionsOf(e).map((r): Faith => {
    const trial = ownWay(ctx, e.id)
    const me = trial.g.empires[e.id]
    me.cardArtefacts = me.cardArtefacts.filter((id) => ARTEFACT_BY_ID[id]?.religion !== r)
    for (const a of areasOf(ctx, e.id)) if (trial.g.areas[a].temple?.religion === r) trial.g.areas[a].temple = null
    const at = shareTemples(ctx, trial, e.id)
    return { ...others(at, r), sure: faithGlory(at, me), income: earns(ctx) - earns(at), glory: faithStays(at, me), religion: r, adopt: false, leave: true }
  })
  const out = [still]
  const tried = ways.map((w) => ({ from: w.from, next: paying(w.r, w.artefact) }))
  for (let k = 1; k <= times; k++) {
    let best = out[k - 1]
    for (const x of leaving) if (x.glory + x.sisters - x.rivals > best.glory + best.sisters - best.rivals + 0.05) best = x
    for (const w of tried) if (k > w.from) {
      const x = w.next()
      if (x.glory + x.sisters - x.rivals > best.glory + best.sisters - best.rivals + (x.adopt && !best.adopt ? DOUBT : 1e-9)) best = x
    }
    out.push(best)
  }
  return out
}

const AREAS: GloryCategory['kind'][] = ['areas', 'nonEuropean']

/** What a value is worth among the rivals of `t` turns from now. */
function placesAt(x: Contest, v: number, t: number): number {
  // A forecast asks for the same few values again and again.
  const known = (x.known[t] ??= new Map())
  let n = known.get(v)
  if (n === undefined) known.set(v, (n = expectedPlaces(v, x.rivals.map((r) => r.then[t]), x.places, x.joining[t])))
  return n
}

/**
 * `turns`: Harvests left, this turn's included. `hand`: whether its owner's cards may be looked at. `only`: try no other first action than this one, which
 * takes a fraction of the time; then only `first`, `value` and `idle` mean anything.
 */
export function potentialOf(position: Ctx, empireId: EmpireId, turns: number, hand = true, only?: Act): Potential {
  tally.forecasts++
  const ctx = sorted(position)
  const { empires } = ctx.g
  const e = empires[empireId]
  const room = new Room(ctx)
  const far = Math.max(1, Math.min(FAR_OFF, turns))
  const barbarian = isBarbarian(ctx, e)
  // Its government sets the way it plays (./governments.ts).
  const governed = (x: string) => WEIGHTS.govern > 0 && hasEffect(ctx, e.id, x)
  const [feeds, halved, capitalist] = [paysUpkeep(ctx, e, WEIGHTS.govern > 0), governed('autocracy'), governed('capitalism')]

  // ---- whom it stands against
  const contestOf = (of: Empire, category: GloryCategory): Contest => {
    const alone = category.kind === 'homeland' || category.kind === 'resource'
    const { line, rows } = alone ? { line: null, rows: [] } : ambitionContest(ctx, of, category)
    const { glory: now, most } = categoryGlory(ctx, of, category)
    const grown = (x: Empire, v: number) => Array.from({ length: far + 1 }, (_, t) => (v > 0 ? v + room.growth(x, category, t) : 0))
    return {
      category, alone, of, now, most, out: !alone && !line, places: category.n ?? 1,
      value: alone ? now : (rows.find((r) => r.empireId === of.id)?.value ?? 0),
      rivals: rows.filter((r) => r.empireId !== of.id).map((r) => ({ empire: empires[r.empireId], value: r.value, then: grown(empires[r.empireId], r.value) })),
      known: [],
      joining: WEIGHTS.whole && !alone && line ? joining(ctx, category, Object.keys(empires).length - 1 - rows.filter((r) => r.empireId !== of.id && r.value > 0).length, far) : [],
    }
  }
  const cats = gloryCategoriesOf(ctx, e).filter((c) => c.kind !== 'religion')
  const contests = cats.map((c) => contestOf(e, c))
  const sisters = Object.values(empires).filter((x) => x.owner === e.owner && x.id !== e.id)
  // Its sisters' contests that more areas, cities or units of its own would bear on.
  const besides = sisters.flatMap((x) => gloryCategoriesOf(ctx, x).filter((c) => !['religion', 'homeland', 'resource', 'artefacts'].includes(c.kind)).map((c) => contestOf(x, c))).filter((x) => !x.out)

  // ---- what an area is worth to it
  const soon = Math.min(NEAR, far)
  const wants = contests.map((x) => (AREAS.includes(x.category.kind) && !x.out ? Math.max(0, placesAt(x, x.value + 6, soon) - placesAt(x, x.value, soon)) : 0))
  const worth = (a: AreaId) => contests.reduce((n, x, i) => {
    if (!counts(ctx, e, x.category, a)) return n
    return n + (x.category.kind === 'homeland' ? 2 : x.category.kind === 'resource' ? 1 : wants[i])
  }, 0)
  const units = Object.values(ctx.g.units).filter((u) => u.empireId === e.id)
  const cls = (type: string) => unitType(type).cls
  const strength = units.filter((u) => cls(u.type) !== 'ship')
  const front = Math.max(1, strength.length ? strength.reduce((n, u) => n + (statsOf(u).front + statsOf(u).support) / 2, 0) / strength.length : 1)
  const m = ix(ctx)
  const afloat = units.some((u) => cls(u.type) === 'ship')
  const crowd = new Map<AreaId, number>()
  for (const u of units) crowd.set(u.area, (crowd.get(u.area) ?? 0) + 1)
  const targets = targetsOf(ctx, e, worth, front, afloat, [...crowd].filter(([, n]) => n > 1).map(([a]) => a))
  const uses = new Map(targets.map((t) => [t.area, contests.map((x) => counts(ctx, e, x.category, t.area))]))
  const blocks = new Map(targets.map((t) => [t.area, besides.map((x) => (AREAS.includes(x.category.kind) && !t.sister ? countsFor(ctx, e, x.category, t.area) : false))]))

  // ---- what it has to work with
  const { remaining, income, upkeep } = productionOutlook(ctx, e)
  // An empire that has its last Spear and Archer on the map builds nothing until it knows better units: "unlocking new units means it is possible to
  // expand more" (Lior, 28 Dec 2026). Two of its own stood still for years with 50 money because this wasn't seen (29 Dec 2026).
  const goodsOf = (at: Ctx): Goods => {
    const builds = productionBuilds(at, at.g.empires[e.id]).filter((b) => b.id !== 'fort' && !b.blocked.length && (b.pool?.left ?? 0) > 0)
    const list = (classes: string[]) => {
      const some = builds.filter((b) => classes.includes(cls(b.id)))
      // Roughly: as many of the cheapest as the kind with most counters has left.
      if (!WEIGHTS.unlocks) return some.length ? Array<number>(Math.max(...some.map((b) => b.pool!.left))).fill(Math.max(1, Math.min(...some.map((b) => b.cost)))) : []
      return some.flatMap((b) => Array<number>(Math.min(12, b.pool!.left)).fill(Math.max(1, b.cost))).sort((x, y) => x - y)
    }
    return { foot: list(['infantry', 'missile', 'cavalry']), horse: list(['cavalry', 'elephant']), ship: list(['ship']) }
  }
  const goodsNow = goodsOf(ctx)
  const scarce = Boolean(WEIGHTS.unlocks) && goodsNow.foot.length < SHORT
  const known = new Map<number, Goods>()
  /** The same some turns and trades on, if it is short of counters now: a level comes by itself each turn but in a Dark age, more by trading. */
  const goodsAt = (s: Sketch): Goods => {
    if (!scarce || (!s.age && !s.trades)) return goodsNow
    let level = Math.min(LAST_LEVEL, e.level + Math.round(levels * s.trades))
    for (let t = 0; !warStops(ctx) && t < s.age && !isDark(level) && level < LAST_LEVEL; t++) level++
    const key = level + (s.trades ? 1000 : 0)
    let goods = known.get(key)
    if (!goods) {
      const { ctx: trial } = new Trial(ctx)
      const me = trial.g.empires[e.id]
      me.level = level
      // Trading with one that can teaches it cavalry and ships as well.
      if (s.trades && partner) {
        if (!empires[partner.id].noCavalry) me.noCavalry = false
        if (!empires[partner.id].noShips) me.noShips = false
      }
      goods = goodsOf(sorted(trial))
      known.set(key, goods)
    }
    return goods
  }
  const stacks = new Map<AreaId, { land: number; ships: number }>()
  for (const u of units) {
    const s = stacks.get(u.area) ?? { land: 0, ships: 0 }
    if (cls(u.type) === 'ship') s.ships++
    else s.land++
    stacks.set(u.area, s)
  }
  let [spareLand, spareShips] = [0, 0]
  for (const [a, s] of stacks) {
    if (m.area.get(a)!.kind !== 'land') spareShips += Math.max(0, s.ships - 1)
    else {
      spareLand += Math.max(0, s.land - 1)
      spareShips += s.land ? s.ships : Math.max(0, s.ships - 1)
    }
  }
  /** Artefacts in hand it could take now: not left to the draw. */
  const ready = hand ? ctx.g.players[e.owner].hand.filter((id) => {
    const def = ARTEFACT_BY_ID[cardById(id).artefact]
    return def && def.kind !== 'religion' && def.colour !== 'red' && (def.placement === 'map' ? landAreasOf(ctx, e.id) : [undefined]).some((area) => !artefactProblem(ctx, def, e, { area }))
  }).length : 0
  const cities = citiesAfter(ctx, e, far)
  const faith = faithAfter(ctx, e, far, room)
  const partner = barbarian ? undefined : rankedTradePartners(ctx, e).map((id) => ({ id, ...tradeOdds(ctx, e.id, id, WEIGHTS.averageCard) })).sort((a, b) => b.win * b.levels - a.win * a.levels)[0]
  const levels = partner ? partner.win * partner.levels : 0
  const unrest = areasOf(ctx, e.id).filter((a) => ctx.g.areas[a].disordered)
  const calm = unrest.length > 0 && disorderCost(ctx, e, unrest) <= Math.max(e.money, remaining)
  const has = (kind: GloryCategory['kind']) => contests.some((x) => x.category.kind === kind && !x.out)

  // ---- its values once so much is done
  const valueOf = (x: Contest, i: number, s: Sketch): number => {
    const own = x.of.id === e.id
    const { category: c } = x
    // In a sister's contest it is one of the rivals: what counts is by how much its value goes up.
    const base = own ? x.value : 0
    switch (c.kind) {
      case 'areas':
      case 'nonEuropean':
      case 'resource': {
        let n = base + (own && s.civilised && calm ? unrest.filter((a) => counts(ctx, e, c, a)).length : 0)
        for (const t of s.got) if ((own ? uses : blocks).get(t.area)![i]) n += t.chance
        return n
      }
      case 'homeland':
        return Math.max(base, -1 + 2 * (s.got.find((t) => t.area === e.homeland)?.chance ?? 0), calm && s.civilised && e.homeland && unrest.includes(e.homeland) ? 1 : -1)
      case 'cities':
        // Areas come by meanwhile take a first city each.
        return base + cities[s.civilised] + (barbarian ? 0 : Math.min(Math.max(0, s.civilised - 1), 0.5 * s.got.length))
      case 'landUnits':
        return base + s.built.land + s.built.cavalry
      case 'cavalry':
        return base + s.built.cavalry
      case 'ships':
        return base + s.built.ship
      case 'progress':
        return base + s.trades * levels
      case 'money':
        return own ? s.budget - Math.max(0, income.total - upkeep) + 0 : 0
      case 'artefacts':
        return base + Math.min(ready, s.civilised) + Math.max(0, s.civilised - ready) * MODEL.artefact
      default:
        return base
    }
  }
  const gloryOf = (x: Contest, i: number, s: Sketch, t: number): number => {
    if (x.out) return 0
    const v = x.category.kind === 'money' && !s.trades && !s.civilised && !s.marches && !s.built.land && !s.built.ship && !s.built.cavalry && s.budget === start.budget ? x.value : valueOf(x, i, s)
    if (x.category.kind === 'homeland') return v
    if (x.alone) return Math.min(x.most, v)
    // A chance of one more is only a chance of what one more would win.
    if (x.category.kind === 'artefacts') return placesAt(x, Math.floor(v), t) + (v % 1 ? (v % 1) * (placesAt(x, Math.floor(v) + 1, t) - placesAt(x, Math.floor(v), t)) : 0)
    return placesAt(x, v, t)
  }
  /** What a sister loses as this empire's value in one of the sister's contests goes up. */
  const costs = (s: Sketch, t: number): number => {
    let n = 0
    besides.forEach((x, i) => {
      const more = valueOf(x, i, s)
      if (more <= 0) return
      const known = (taken[i][t] ??= new Map())
      let by = known.get(more)
      if (by === undefined) known.set(more, (by = cost(x, more, t)))
      n += by
    })
    return n
  }
  const taken: Map<number, number>[][] = besides.map(() => [])
  const cost = (x: Contest, more: number, t: number): number => {
    const others = x.rivals.map((r) => r.then[t])
    const mine = x.rivals.findIndex((r) => r.empire.id === e.id)
    const own = mine >= 0 ? others[mine] : 0
    const grown = x.value + room.growth(x.of, x.category, t)
    const without = expectedPlaces(grown, others, x.places, x.joining[t])
    const value = (categoryValue(ctx, e, x.category) ?? 0) + more
    if (value <= own) return 0
    if (mine >= 0) others[mine] = value
    else others.push(value)
    return without - expectedPlaces(grown, others, x.places, x.joining[t])
  }

  // ---- one action more
  const start: Sketch = { marches: 0, land: spareLand, ships: spareShips, budget: Math.max(0, remaining), surplus: income.total - upkeep, got: [], built: { land: 0, cavalry: 0, ship: 0 }, civilised: 0, trades: 0, paid: 0, age: 0 }
  /** An area somebody holds, with the units it takes and the chance by who can be there with this march. What is built since comes from the nearest area of its own. */
  const armed = (s: Sketch, t: Target, marches: number): Target => {
    if (!t.force) return t
    const there = t.force[Math.min(marches, MARCHES) - 1]
    const more = Math.ceil(t.steps / 2) <= marches ? s.built.land + s.built.cavalry : 0
    const lead = there.lead + more * front
    const chance = there.units + more ? winOdds(lead) : 0
    // Of many who could come only as many go as should do.
    return { ...t, units: Math.max(1, there.units + more - Math.floor(Math.max(0, lead - AMPLE) / front)), chance: chance >= LIKELY ? chance * (t.way ?? 1) : 0 }
  }
  const reached = (s: Sketch, t: Target, marches: number) => (t.force ? armed(s, t, marches).chance > 0 : (s.built.land + s.built.ship + s.built.cavalry ? t.steps : t.far) <= MODEL.march * marches - (t.holder ? 1 : 0))
  /** Units still to build before an attack is likely to win. */
  const missing = (t: Target) => (t.force ? Math.max(0, Math.ceil((WEIGHTS.battleTie - t.force[MARCHES - 1].lead) / front)) : t.units)
  const took = (s: Sketch, t: Target) => s.got.some((x) => x.area === t.area)
  // What brings the most for the units it takes comes first, sorted once for all sketches.
  const wanted = targets.filter((t) => !t.sister && t.worth > 0.02 && t.worth * turns > (t.price ?? 0)).sort((a, b) => (b.worth * b.chance) / b.units - (a.worth * a.chance) / a.units || a.steps - b.steps)
  const open = (s: Sketch, marches: number) => wanted.filter((t) => reached(s, t, marches) && !took(s, t))
  const fights = targets.filter((t) => t.force).sort((a, b) => b.worth - a.worth)
  /** The place most worth fighting for that it hasn't got, and by how many marches it could be there. */
  const goalOf = (s: Sketch, marches: number): { t: Target; at: number } | null => {
    for (const t of fights) if (!took(s, t)) for (let at = marches; at <= MARCHES; at++) if (reached(s, t, at)) return { t, at }
    return null
  }
  // Land without glory still feeds more units.
  const poor = targets.filter((t) => !t.sister && t.worth <= 0.02 && t.land && !t.holder && t.income > 1).sort((a, b) => a.steps - b.steps || b.income - a.income)
  const act = (s: Sketch, what: Act): Sketch | null => {
    if (what === 'wait') return s
    if (what === 'manoeuvre') {
      if (!s.land && !s.ships) return null
      const next = { ...s, marches: s.marches + 1, got: [...s.got] }
      // Whoever is on the way to a place worth more doesn't settle by the road.
      const goal = goalOf(s, next.marches)
      const kept = goal && goal.at > next.marches ? { worth: goal.t.worth, units: armed(s, goal.t, goal.at).units } : null
      // A homeland to be won now comes before free land, though it takes more units, if it brings more than all the land those could settle.
      const near = open(s, next.marches)
      const home = WEIGHTS.homes ? near.find((t) => t.force && t.area === e.homeland) : undefined
      if (home) {
        const { units: n, chance } = armed(s, home, next.marches)
        const instead = near.filter((t) => t !== home && t.land && !t.force).slice(0, n).reduce((x, t) => x + t.worth * t.chance, 0)
        if (home.worth * chance >= instead) near.unshift(...near.splice(near.indexOf(home), 1))
      }
      for (const plain of [...near, ...poor.filter((t) => reached(s, t, next.marches) && !took(s, t))]) {
        const t = armed(s, plain, next.marches)
        const left = t.land ? next.land : next.ships
        if (t.units > left - (kept && t.land && t.worth < kept.worth && next.land >= kept.units ? kept.units : 0)) continue
        // One stays; the others go on, those that won.
        const used = 1 + Math.round((1 - t.chance) * (t.units - 1))
        if (t.land) next.land -= used
        else next.ships -= used
        const chance = WEIGHTS.fleeting ? t.chance * (1 - t.goes) ** s.age : t.chance
        next.got.push(chance === t.chance ? t : { ...t, chance })
        next.surplus += (halved ? 0.5 : 1) * chance * t.income
        next.paid += chance * (t.price ?? 0)
      }
      // A march that only brings an army nearer counts as one if it has somewhere to come to.
      return next.got.length > s.got.length || (kept && next.land >= kept.units) ? next : null
    }
    if (what === 'production') {
      const next = { ...s, built: { ...s.built } }
      let money = s.budget
      const { foot, horse, ship } = goodsAt(s)
      const buy = (kind: 'land' | 'cavalry' | 'ship', prices: number[], n: number) => {
        let k = 0
        // Cavalry comes out of the same counters.
        for (let i = next.built[kind] + (WEIGHTS.unlocks && kind === 'land' ? next.built.cavalry : 0); k < n && i < prices.length && prices[i] <= money; i++, k++) money -= prices[i]
        if (!k) return
        next.built[kind] += k
        if (kind === 'ship') next.ships += k
        else next.land += k
        if (feeds) next.surplus -= k
      }
      if (has('cavalry')) buy('cavalry', horse, 4)
      if (has('ships')) buy('ship', ship, 4)
      const aims = wanted.filter((t) => !took(s, t) && t.steps <= MODEL.march * (s.marches + 2))
      let [forLand, forShips] = [-s.land, -s.ships]
      for (const t of aims) if (missing(t) < 6) { if (t.land) forLand += missing(t); else forShips += missing(t) }
      buy('land', foot, Math.max(0, forLand))
      buy('ship', ship, Math.max(0, forShips))
      if (has('landUnits')) buy('land', foot, 8)
      if (!aims.length) buy('land', foot, Math.max(0, Math.min(3, poor.length - s.land)))
      next.budget = money + Math.max(0, next.surplus)
      return next
    }
    if (what === 'civilise') return s.civilised < far ? { ...s, civilised: s.civilised + 1, surplus: s.surplus - (faith[s.civilised + 1].income - faith[s.civilised].income) } : null
    return (levels > 0.1 && (has('progress') || s.trades < 2)) || (capitalist && partner) ? { ...s, trades: s.trades + 1, paid: s.paid - (capitalist ? partner!.win : 0) } : null
  }
  /** Glory by source, religion last. */
  const partsOf = (s: Sketch, t: number) => [...contests.map((x, i) => gloryOf(x, i, s, t)), faith[s.civilised].glory]
  const sumOf = (parts: number[]) => parts.reduce((a, b) => a + b, 0)
  const total = (s: Sketch, t: number) => sumOf(partsOf(s, t))
  const net = (s: Sketch, t: number, all = total(s, t)) => all - costs(s, t) + faith[s.civilised].sisters - faith[s.civilised].rivals
  /** A gain further off is less sure (`MODEL.each`), a loss isn't, nor what religion pays. */
  const hoped = (likely: number, more: number, t: number) => likely + (more > 0 ? more * MODEL.each ** (t - 1) : more)

  // ---- every order of them
  const kinds: Act[] = ['manoeuvre', 'production']
  if (has('cities') || has('artefacts') || calm || faith[far] !== faith[0]) kinds.push('civilise')
  if (has('progress') || (capitalist && partner) || (scarce && levels > 0.5 && goodsAt({ ...start, trades: 1 }).foot.length > goodsNow.foot.length)) kinds.push('trade')
  /** At a Harvest: what the sketch says beside religion, and what of it is likely with religion, for the empire alone and on balance. */
  interface Rate { worldly: number; worldlyNet: number; likely: number; likelyNet: number; creed: number; creedNet: number }
  const rated = ({ all, worldly, worldlyNet, creed, creedNet }: Point, steps: number, was?: Rate): Rate =>
    !was ? { worldly, worldlyNet, creed, creedNet, likely: all, likelyNet: worldlyNet + creedNet }
      : { worldly, worldlyNet, creed, creedNet, likely: hoped(was.likely, worldly - was.worldly, steps) + creed - was.creed, likelyNet: hoped(was.likelyNet, worldlyNet - was.worldlyNet, steps) + creedNet - was.creedNet }
  /** A sketch at a Harvest. Actions in another order often come to the same one, so each is worked out once: three in five of them came up again in a late turn. */
  interface Point { sketch: Sketch; parts: number[]; all: number; worldly: number; worldlyNet: number; creed: number; creedNet: number; next?: { what: Act; point: Point }[] }
  const points = new Map<string, Point>()
  const pointOf = (s: Sketch, t: number): Point => {
    let key = `${t} ${s.age} ${s.marches} ${s.land} ${s.ships} ${s.budget} ${s.surplus} ${s.built.land} ${s.built.cavalry} ${s.built.ship} ${s.civilised} ${s.trades} ${s.paid}`
    for (const x of s.got) key += ` ${x.area} ${x.chance}`
    let point = points.get(key)
    if (!point) {
      const f = faith[s.civilised]
      const parts = partsOf(s, t)
      const all = sumOf(parts)
      const [creed, creedNet] = [f.glory, f.glory + f.sisters - f.rivals]
      points.set(key, (point = { sketch: s, parts, all, creed, creedNet, worldly: all - creed, worldlyNet: net(s, t, all) - creedNet }))
    }
    return point
  }
  interface Way { acts: Act[]; point: Point; rates: Rate[]; sum: number; parts: number[][] }
  const still = Array.from({ length: far }, (_, t) => partsOf(start, t + 1))
  /** By the source of glory that each way raises most. */
  const aims = new Map<number, { way: Way; rise: number }>()
  const after = turns - far
  const finish = (w: Way) => w.sum + after * w.rates[w.rates.length - 1].likelyNet - w.point.sketch.paid
  const best = new Map<Act, Way>()
  let [near, potential, by] = [0, 0, 1]
  let top: Sketch = start
  const note = (rate: number, t: number, s: Sketch) => {
    if (t <= NEAR && rate > near) near = rate
    if (rate > potential + 0.05) [potential, by, top] = [rate, t, s]
  }
  const walk = (w: Way) => {
    const t = w.acts.length + 1
    if (t > far) {
      const had = best.get(w.acts[0])
      if (!had || finish(w) > finish(had) + 1e-6) best.set(w.acts[0], w)
      let [main, rise] = [-1, 0.3]
      for (let i = 0; i <= contests.length; i++) {
        const more = w.parts.reduce((n, p, k) => n + p[i] - still[k][i], 0)
        if (more > rise) [main, rise] = [i, more]
      }
      const known = aims.get(main)
      if (main >= 0 && (!known || finish(w) > finish(known.way) + 1e-6)) aims.set(main, { way: w, rise })
      return
    }
    for (const { what, point } of nextOf(w.point, t)) {
      const rate = rated(point, stepsTo(what, w.acts[t - 2], t), w.rates[t - 2] ?? outset)
      note(rate.likely, t, point.sketch)
      walk({ acts: [...w.acts, what], point, rates: [...w.rates, rate], parts: [...w.parts, point.parts], sum: w.sum + rate.likelyNet })
    }
  }
  /** The same where only what the best way comes to is asked for. */
  let most: number | null = null
  const run = (from: Point, t: number, was: Rate, before: Act | undefined, sum: number) => {
    if (t > far) {
      const n = sum + after * was.likelyNet - from.sketch.paid
      if (most === null || n > most + 1e-6) most = n
      return
    }
    for (const { what, point } of nextOf(from, t)) {
      const rate = rated(point, stepsTo(what, before, t), was)
      run(point, t + 1, rate, what, sum + rate.likelyNet)
    }
  }
  /** What each action leads to. */
  const nextOf = (from: Point, t: number): { what: Act; point: Point }[] => {
    if (from.next) return from.next
    const next = (t > 1 ? kinds : only ? [only] : [...kinds, 'wait' as const]).flatMap((what) => {
      const done = act(from.sketch, what)
      return done ? [{ what, point: pointOf({ ...done, age: t }, t) }] : []
    })
    return (from.next = next.length ? next : [{ what: 'production', point: pointOf(from.sketch, t) }])
  }
  // Building and then marching is one step: a Production brings no glory by itself.
  const stepsTo = (what: Act, before: Act | undefined, t: number) => t - (what === 'manoeuvre' && before === 'production' ? 1 : 0)
  const origin = pointOf(start, 1)
  const outset = rated(origin, 1)
  let idle = 0
  for (let t = 1; t <= far; t++) idle += net(start, t)
  idle += after * net(start, far)
  // Whoever asks about one action alone reads no more than what it comes to.
  if (only) {
    run(origin, 1, outset, undefined, 0)
    return { empireId, now: 0, coming: 0, near, potential, by, acts: [only], curve: [], value: most!, idle, first: [{ act: only, value: most! }], sisters: 0, categories: [], aims: [] }
  }
  walk({ acts: [], point: origin, rates: [], parts: [], sum: 0 })
  const first = [...best].map(([what, w]) => ({ act: what, value: finish(w) })).sort((a, b) => b.value - a.value)
  const way = best.get(first[0].act)!

  // ---- told by category
  const later = Math.min(NEAR, far)
  const categories = contests.map((x, i): CategoryPotential => {
    const reach = valueOf(x, i, top)
    const near = targets.filter((t) => uses.get(t.area)![i])
    const area = [...AREAS, 'resource', 'homeland'].includes(x.category.kind)
    const grown = x.alone ? x.now : placesAt(x, x.value + (x.value > 0 ? room.growth(e, x.category, later) : 0), later)
    return {
      id: idOf(x.category),
      label: labelOf(ctx, x.category), now: x.now, coming: x.out ? 0 : grown, near: gloryOf(x, i, way.point.sketch, later), potential: gloryOf(x, i, top, by), most: x.most, value: x.value, reach,
      ahead: x.rivals.filter((r) => r.then[by] >= reach && r.value > 0).sort((a, b) => b.value - a.value).slice(0, 4).map((r) => ({ name: r.empire.name, empireId: r.empire.id, value: r.value, sister: r.empire.owner === e.owner })),
      ...(area ? { areas: { free: near.filter((t) => !t.holder).length, beatable: near.filter((t) => t.holder && !t.sister && t.units <= units.length + 3).length, strong: near.filter((t) => t.holder && !t.sister && t.units > units.length + 3).length, sisters: near.filter((t) => t.sister).length } } : {}),
    }
  })
  const creed = faith[way.point.sketch.civilised]
  if (faith[0].glory || creed.glory) categories.push({ id: 'religion', label: 'Religion', now: faithGlory(ctx, e), coming: faith[0].glory, near: faith[Math.min(way.point.sketch.civilised, later)].glory, potential: creed.glory, most: Math.max(creed.glory, faith[far].glory), value: 0, reach: top.civilised, ahead: [] })
  return {
    empireId, now: gloryNow(ctx, e), coming: paidThen(ctx, e, later, room), near, potential, by, acts: way.acts, curve: way.rates.map((x) => x.likely), value: finish(way), idle, first, sisters: costs(top, by) - creed.sisters,
    ...(creed.religion ? { religion: { religion: creed.religion, adopt: creed.adopt, leave: Boolean(creed.leave), glory: creed.glory - faith[0].glory, hands: creed.hands, risk: creed.sure - creed.glory, civilises: faith.indexOf(creed), income: creed.income } } : {}),
    categories,
    aims: [...aims].map(([i, { way: w }]): Aim => {
      const mine = w.parts.map((p, k) => p[i] - still[k][i])
      const by = mine.findIndex((x) => x >= 0.8 * Math.max(...mine)) + 1
      const gain = Math.max(...mine) * (i < contests.length ? MODEL.each ** (by - 1) : 1)
      return { id: i < contests.length ? idOf(contests[i].category) : 'religion', label: i < contests.length ? labelOf(ctx, contests[i].category) : 'Religion', gain, by, acts: w.acts, value: finish(w) }
    }).filter((x) => x.gain >= A_GOAL).sort((a, b) => b.value - a.value),
  }
}
/** Odds below which an attack isn't part of a plan. */
const LIKELY = 0.5
/** By how much stronger an army is sent that is sure to win. */
const AMPLE = 4
/** A gain too small to be a goal: there is nothing to go for, and the empire may as well build, strike or make way. */
const A_GOAL = 0.25
const idOf = (c: GloryCategory): string => `${c.kind}|${c.areaKind ?? ''}|${c.region ?? ''}|${c.resource ?? ''}`

/**
 * What an empire is likely to earn over the turns left, from what `potentialOf` finds for it (`value`) and what it stands on. Fitted to 99 finished
 * games of its own (29 Dec 2026, 4,536 empires a turn).
 */
export function forecast(ctx: Ctx, id: EmpireId, value: number, turns: number, young: boolean): number {
  const hoped = foothold(ctx, id, turns) * (young ? 1.05 * turns + 0.46 * value : 0.4 * turns + SETTLES * value) + footing(ctx, id, turns)
  // Of its own record an old empire is the best judge, in a game without a last turn.
  const usual = goesByRecord(ctx, id) ? record(ctx, id) : null
  if (usual === null) return hoped
  const old = ageIn(ctx, id) >= SEASONED
  if (old && !WEIGHTS.earned) return usual * turns + STEPS * (hoped - usual * turns)
  const each = usual + (old ? STEPS : YOUNG_STEPS) * (hoped / turns - usual)
  // An old empire that earns next to nothing goes on so; from 2 a Harvest on it grows like the young ones.
  // So do few of the poorest young ones: of 235 with under 0.5 a Harvest 70 were still there six turns later, of 2,332 with 1.5 to 2.5 two in three (1 Jan 2027).
  const grows = Math.min(1, Math.max(0, old ? each - 1 : each / 1.5))
  return each * Math.min(NEXT, turns) + (each + grows * (GROWN - 0.5 * each)) * Math.max(0, turns - NEXT)
}
/**
 * What an empire earned at its last few Harvests, once it has been in play for long enough. In a game of 55 turns (29 Dec 2026) empires of eight turns or
 * more that had earned up to 1, 2 or 4 went on to earn 0.7, 1.9 and 3.2 a Harvest over the next ten, where the forecast hoped for 3.2, 4.4 and 4.9. In
 * games of 14 turns it was the other way round: poor empires of four to six turns earned more than the forecast said (9,886 cases).
 */
function record(ctx: Ctx, id: EmpireId): number | null {
  const last: number[] = []
  for (let i = ctx.g.chronicle.length - 1; i >= 0 && last.length < 3; i--) {
    const event = ctx.g.chronicle[i]
    if (event.kind === 'harvest') last.push((event.data as { lines: { empireId: string; glory: number }[] }).lines.reduce((n, l) => n + (l.empireId === id ? l.glory : 0), 0))
  }
  return last.length ? last.reduce((a, b) => a + b, 0) / last.length : null
}
const SEASONED = 8
/**
 * The same with `earned`: in the first 30 turns of 8 full games (31 Dec 2026, 331 empires of four to seven turns) the forecast said 3.9 a Harvest and 2.5
 * came; those that had earned under 0.5 were promised 2.8 and got 0.8. Their own Harvests with 0.3 of what is hoped for beyond them came nearest: a mean
 * square error of 1.0, against 3.5 for the forecast.
 */
const EARNED = 4
const YOUNG_STEPS = 0.3
/**
 * Over the next ten turns a young empire goes on much as it did, and after that poor and rich ones come nearer to each other: where 1, 2 and 3 a Harvest had been
 * earned, 2.2, 2.8 and 3.5 came in the next ten and 2.8, 3.4 and 3.9 from then on (40 games of 30 turns, 954 empires, 31 Dec 2026).
 * The few old ones that came up again are no reason to keep the Amazons, 32 turns old with 1 glory in three Harvests. But of 328 empires given up in 48 full
 * games 121 had earned 2 or more, as if they stood still while the next one grew: what came after them earned 2.1 over ten Harvests, those kept 2.4.
 */
const NEXT = 10
const GROWN = 2.3
const ageIn = (ctx: Ctx, id: EmpireId): number => ctx.g.turn - ctx.g.empires[id].startedTurn
/** Whether an empire is judged by that record: in a long game, once it is old. */
export const goesByRecord = (ctx: Ctx, id: EmpireId): boolean => Boolean(WEIGHTS.whole) && ctx.opts.endAfterTurn <= 0 && ageIn(ctx, id) >= (WEIGHTS.earned ? EARNED : SEASONED)
/** How much of what the forecast hopes for beyond that record came. */
const STEPS = 0.1
/**
 * What is left of an empire's glory ahead, as it could be wiped out first. One battle does it for an empire with a single area: in 76 of its own games (29
 * Dec 2026, 7,771 empires a turn) 12 to 16% of those older than a turn were gone within three turns, against 1% of those with two areas or more. Most
 * have spread some turns later, so only the next few count.
 */
export function foothold(ctx: Ctx, id: EmpireId, turns: number): number {
  // With `beside` it is judged by who stands next to it (player.ts `survives`).
  return WEIGHTS.beside || areasOf(ctx, id).length > 1 ? 1 : 1 - WIPED_OUT * Math.min(turns, 4)
}
/** The chance each turn that an empire's only area falls. */
const WIPED_OUT = 0.04

/**
 * Glory a thinly held homeland is likely to cost: held it earns 1 at each Harvest, lost it costs 1, and it takes some turns to win back. How often one
 * fell within a turn, by its guards and the biggest rival stack a step away (108 games of the computer player with itself, 29 Dec 2026): from turn 7 on a
 * single unit beside five or more in 26%, two or three in 12%, more in 6%; beside three or four 12, 9 and 5%; up to turn 6 only 2 to 7%; with less beside
 * it about 1%. Rivals came for them whatever they stood to win there, so this doesn't ask who would want it (../goals/security.ts does).
 */
export function homeless(ctx: Ctx, id: EmpireId, turns: number): number {
  const e = ctx.g.empires[id]
  const home = e?.homeland
  if (!home || ctx.g.areas[home]?.heldBy !== id) return 0
  const beside = new Set(ix(ctx).neighbours.get(home) ?? [])
  const stacks = new Map<string, number>()
  let guards = 0
  for (const u of Object.values(ctx.g.units)) {
    if (u.area === home && u.empireId === id) guards++
    else if (beside.has(u.area) && ctx.g.empires[u.empireId] && ctx.g.empires[u.empireId].owner !== e.owner) stacks.set(`${u.empireId} ${u.area}`, (stacks.get(`${u.empireId} ${u.area}`) ?? 0) + 1)
  }
  const most = Math.max(0, ...stacks.values())
  const [one, few, many] = ctx.g.turn < 7 ? (most >= 5 ? [0.07, 0.05, 0.03] : [0, 0, 0]) : most >= 5 ? [0.26, 0.12, 0.06] : most >= 3 ? [0.12, 0.09, 0.05] : [0, 0, 0]
  const risk = guards < 2 ? one : guards < 4 ? few : many
  return risk * 2 * Math.min(turns, REGAINED)
}
/** Turns until a homeland lost is won back, if ever. */
const REGAINED = 4

/** What a glory more by that way is worth in glory earned, once an empire has settled. */
export const SETTLES = 0.67

/**
 * What an empire's army and income lead to beyond the goals in sight. No fixed price: the longer the game still goes on the more they come to, by the
 * square of the turns left, and a unit that finds no land to feed it takes away in upkeep most of what it brings (Lior, 28 Dec 2026: "there is no one
 * number for the value of units"). With both counted, how long there is left made no other difference in those games. They lasted 14 turns; beyond that the
 * square runs away (with 28 turns left, as in a game without an end, units outweighed all glory in sight), so further turns only count one by one.
 */
export function footing(ctx: Ctx, id: EmpireId, turns: number): number {
  const e = ctx.g.empires[id]
  const { income, upkeep } = productionOutlook(ctx, e)
  const units = Object.values(ctx.g.units).filter((u) => u.empireId === id).length
  return turns * (WEIGHTS.sense ? Math.min(turns, MEASURED) : turns) * (ARMY * Math.min(units, 15) + INCOME * Math.max(-3, Math.min(income.total - upkeep, 12)))
}
const ARMY = 0.0095

/** Whether an area held by `e` would add to its value in somebody else's category. */
export const countsFor = (ctx: Ctx, e: Empire, c: GloryCategory, a: AreaId): boolean => counts(ctx, e, c, a)
