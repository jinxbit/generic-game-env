// 6. Civilise (08.001-08.050). The acting empire works through the parts of
// the action in the rulebook's order; each part may be skipped, but the
// engine won't go back to an earlier part (`step.stage`):
//
//   0 cards      play events and artefacts (08.001-08.023)
//   1 leaders    remove one, promote one (named, or drawn from the cup) (08.024-08.030)
//   2 adopt      adopt a religion/government in Range, or place a holy war (08.031-08.034)
//   3 discard    discard a religion/government, or vote against the defender (08.035-08.037)
//   4 modernise  (08.038)
//   5 disorder   pay to remove it, or Great Pyramid / Summer Palace (08.039-08.041)
//   6 urbanise   cities, Builder (08.042-08.046, 08.048)
//   7 temples    Option 12 (08.047)
//   8 homeland   (08.049)
//
// A Civilise marker not on an empire (the non-empire marker, or a discarded
// empire's, 02.003) can only play cards.

import { ARTEFACT_BY_ID, GREEN_COUNTERS, RELIGION_ARTEFACT } from '../data/artefacts.ts'
import { cardById } from '../data/cards/index.ts'
import { LEADER_CUP } from '../data/leaders.ts'
import { CE_ID_BASE } from '../data/cards/ce/index.ts'
import { CANAL_BANKS } from '../data/rivers.ts'
import { DISORDER_MIN_COST, isDark, nextCityValue } from '../data/progress.ts'
import { effectiveTerrain } from '../data/terrain.ts'
import type { ActionMarker, AreaId, ArtefactDef, Empire, EmpireId, Leader, LeaderType, PlayerId, ReactionPlay, Religion, Step } from '../types.ts'
import { openReaction } from './reactions.ts'
import { chronicle, fail, newId, playerName, power, say, type Ctx } from './context.ts'
import { playEvent } from './events.ts'
import { borderBetween, isLand, siteReligions } from './map.ts'
import { areaIncome, buildAreaProblem } from './production.ts'
import {
  cityLimit,
  addGlory,
  addMoney,
  ageOfEmpire,
  areasOf,
  cardOf,
  controller,
  disorder,
  discardDefender,
  drawCheck,
  dropFaith,
  empireGlory,
  endWorldWar,
  governmentOf,
  hasEffect,
  hasLeaderIn,
  workingLeaders,
  holds,
  goldenBuilder,
  immediateGlory,
  inRangeFrom,
  inRangeOfAreas,
  inRangeOfEmpire,
  isBarbarian,
  ix,
  landAreasOf,
  leaderNumber,
  leadersIn,
  leadersOf,
  loseLeader,
  mayBuildType,
  actionEffect,
  poolLeft,
  UNIT_TYPE,
  religionsOf,
  setLevel,
  socialistsGain,
  specialsOf,
  claimSpecialOnce,
  takeFromHand,
  unitsIn,
  unitsOf,
  unitType,
  typesOfNamed,
  namedLeadersOf,
  markersOf,
} from './query.ts'
import { finishGame, finishMarker } from './turn.ts'

type CiviliseStep = Extract<Step, { kind: 'civilise' }>

export const STAGES = ['cards', 'leaders', 'adopt', 'discard', 'modernise', 'disorder', 'urbanise', 'temples', 'homeland'] as const
export type Stage = (typeof STAGES)[number]

export function beginCivilise(ctx: Ctx, marker: ActionMarker, e: Empire | null): void {
  ctx.g.step = { kind: 'civilise', marker: marker.id, player: marker.owner, empireId: e?.id ?? null, stage: 0, used: [], leaderDraws: 0, drawnLeader: null, urbanised: [] }
  if (e && hasEffect(ctx, e.id, 'moonLanding')) empireGlory(ctx, e, 1, 'Moon landing (08.050)')
}

/** How a Civilise past its cards refuses an event or artefact, whatever its target (view/eventTargets.ts reads it). */
export const TOO_LATE_FOR_CARDS = 'Too late to cards'

/** The Civilise step for this player, moved on to `stage` (never back). */
function enter(ctx: Ctx, player: PlayerId, stage: Stage, needsEmpire = true): { step: CiviliseStep; e: Empire } {
  const step = ctx.g.step
  if (step.kind !== 'civilise' || step.player !== player) fail('You are not civilising.')
  const n = STAGES.indexOf(stage)
  if (n < step.stage) fail(`Too late to ${stage} — Civilise goes cards, leaders, adopt, discard, modernise, disorder, urbanise, temples, homeland.`)
  if (step.drawnLeader && stage !== 'leaders') fail('Keep or return the leader you drew first.')
  // Gods' Favourite (c108, rules version 9): a Destiny that plays cards as if Civilising, and only that.
  if (step.favour && n > 0) fail('Gods’ Favourite lets you play events and artefacts only, before filling your hand.')
  if (step.assassination) fail('Finish the assassination first.')
  const e = step.empireId ? ctx.g.empires[step.empireId] : null
  if (needsEmpire && !e) fail('This Civilise marker is not on an empire: it can only play cards (02.003).')
  step.stage = n
  return { step, e: e! }
}

function once(step: CiviliseStep, key: string, message: string): void {
  if (step.used.includes(key)) fail(message)
  step.used.push(key)
}

function areaName(ctx: Ctx, area: AreaId): string {
  return ix(ctx).area.get(area)?.name ?? area
}

// ---------------------------------------------------------------- cards

export function civiliseEvent(ctx: Ctx, player: PlayerId, cardId: number, target: string | undefined, choice?: string): void {
  if (ctx.g.step.kind === 'civilise') enter(ctx, player, 'cards', false)
  playEvent(ctx, player, cardId, target, choice)
}

/** How many markers of an artefact are in play (08.015). */
export function markersInPlay(ctx: Ctx, id: string): number {
  let n = 0
  for (const e of Object.values(ctx.g.empires)) n += e.cardArtefacts.filter((x) => x === id).length
  const kept = markersOf(ctx, id)
  if (kept) return n + kept.length
  for (const a of Object.values(ctx.g.areas)) n += a.artefacts.filter((m) => m.id === id).length
  return n
}

/**
 * How many counters of an artefact there are in this game (08.015, RULES.md
 * AMBIG-2): from rules version 33 one of each blue artefact, and more
 * governments and religions than can run out; from 34 the green counts of the
 * box (`GREEN_COUNTERS`), and from 35 one of each red artefact. A corrected count for another artefact goes here too,
 * behind a rules version of its own: changing `markers` itself would change
 * what games under way allow.
 */
export function artefactCounters(ctx: Pick<Ctx, 'g'>, def: ArtefactDef): number {
  if (ctx.g.greenCounters && GREEN_COUNTERS[def.id] !== undefined) return GREEN_COUNTERS[def.id]
  if (ctx.g.oneRedCounter && def.colour === 'red') return 1
  if (!ctx.g.boxCounters) return def.markers
  return def.colour === 'blue' ? 1 : def.kind ? Infinity : def.markers
}

/** The canals beside an area. */
function canalsBeside(ctx: Ctx, area: AreaId): string[] {
  const m = ix(ctx)
  const near = m.neighbours.get(area)!
  // The land the canal runs through, not any on one of its two seas (rules version 46).
  if (ctx.g.printedArtefacts) return m.map.borders.filter((b) => b.canal && near.includes(b.a) && near.includes(b.b) && (!m.area.has(CANAL_BANKS[b.canal]?.[0] ?? '') || CANAL_BANKS[b.canal].includes(area))).map((b) => b.canal!)
  return m.map.borders.filter((b) => b.canal && near.some((n) => b.a === n || b.b === n)).map((b) => b.canal!)
}

/** Whether a canal's own counter is on the map (each canal has one). */
function canalTaken(ctx: Ctx, canal: string): boolean {
  return ctx.g.canals.some((c) => c.canal === canal && ctx.g.areas[c.area].artefacts.some((m) => m.id === 'greatCanal'))
}

/**
 * Why no counter of an artefact is free (08.015) for this empire and area, or
 * null. Black artefacts have none to run out of (08.018). From rules version 34
 * a Peace treaty takes two counters, one for each empire, and each religion's
 * Great Temple and each canal has a counter of its own.
 */
export function countersProblem(ctx: Ctx, def: ArtefactDef, e?: Empire, area?: AreaId): string | null {
  if (def.colour === 'black') return null
  const all = artefactCounters(ctx, def)
  const own = ctx.g.greenCounters && ctx.opts.artefactEffects
  // The treaties in force, not the markers: before rules version 37 only the first empire's was on the map, and before 36 it stayed there when a new age ended the treaty.
  const [used, takes] = own && def.id === 'peaceTreaty' ? [2 * ctx.g.peaceTreaties.length, 2] : [markersInPlay(ctx, def.id), 1]
  if (used + takes > all) {
    if (all > 1) return `All ${def.name} markers are in play (08.015).`
    const at = Object.keys(ctx.g.areas).find((a) => ctx.g.areas[a].artefacts.some((m) => m.id === def.id))
    const on = ctx.g.oneRedCounter && Object.values(ctx.g.empires).find((x) => x.cardArtefacts.includes(def.id))
    return `The only ${def.name} marker is in play${at ? `, in ${areaName(ctx, at)}` : on ? `, on the ${on.name}` : ''} (08.015).`
  }
  if (own && def.id === 'greatTemple' && e) {
    const r = religionsOf(e)[0]
    const at = r && Object.keys(ctx.g.areas).find((a) => ctx.g.areas[a].greatTemple === r && ctx.g.areas[a].artefacts.some((m) => m.id === 'greatTemple'))
    if (at) return `The Great Temple of ${ARTEFACT_BY_ID[RELIGION_ARTEFACT[r]].name} is already in ${areaName(ctx, at)} (08.015).`
  }
  if (own && def.id === 'greatCanal' && area) {
    const beside = canalsBeside(ctx, area)
    if (beside.length && beside.every((c) => canalTaken(ctx, c))) return 'That canal is already open (08.015).'
  }
  return null
}

/** Whether the empire's age allows the artefact (08.010); '†' artefacts may come early with option 16. */
function ageAllows(ctx: Ctx, def: ArtefactDef, e: Empire): boolean {
  const age = ageOfEmpire(e)
  if (!def.ages || def.ages.includes(age)) return true
  if (exoticAllows(ctx, def, e)) return true
  if (ctx.opts.artefactEffects && def.id === 'industrialRevolution' && age === 5 && holds(ctx, e.id, 'printing')) return true
  if (ctx.opts.artefactEffects && def.id === 'worldWar' && holds(ctx, e.id, 'industrialRevolution')) return true
  return false
}

/** Exotic Artefact (c6, rules version 9): this Civilise, a green artefact may come one age earlier or later than its range. */
function exoticAllows(ctx: Ctx, def: ArtefactDef, e: Empire): boolean {
  const step = ctx.g.step
  if (step.kind !== 'civilise' || !step.used.includes('exotic') || def.colour !== 'green' || !def.ages) return false
  const age = ageOfEmpire(e)
  return def.ages.includes(age - 1) || def.ages.includes(age + 1)
}

/** Whether an artefact may come only by Exotic Artefact (c6): green, out of its age by one. */
export function exoticOnly(ctx: Ctx, def: ArtefactDef, e: Empire): boolean {
  return Boolean(def.ages) && !def.ages!.includes(ageOfEmpire(e)) && exoticAllows(ctx, def, e)
}

function religionCap(ctx: Ctx, e: Empire): number {
  const { twoReligions, glory } = cardOf(e).empire
  if (twoReligions || ctx.opts.deusVult) return 2
  // The card's religious glory categories (from rules version 53, RULES.md AMBIG-62); a card without any still has room for one.
  return ctx.g.printedFaiths ? Math.max(1, glory.filter((c) => c.kind === 'religion').length) : 1
}

function controlsRegionLand(ctx: Ctx, e: Empire, regions: string[]): boolean {
  const m = ix(ctx)
  return landAreasOf(ctx, e.id).some((a) => regions.some((r) => m.area.get(a)!.regions.includes(r)))
}

function siteArea(ctx: Ctx, religion: Religion): AreaId[] {
  return ix(ctx).map.areas.filter((a) => siteReligions(a).includes(religion)).map((a) => a.id)
}

/**
 * Whether a religion's set-up condition holds (core in age 1, 08.011; every
 * age with option 16, 08.021). Adopting ignores area conditions (08.032).
 */
function religionConditionProblem(ctx: Ctx, def: ArtefactDef, e: Empire, adopting: boolean): string | null {
  const age = ageOfEmpire(e)
  const religion = def.religion!
  if (age === 1 && !['pantheism', 'hinduism', 'judaism'].includes(religion)) return 'In age 1 only Pantheism, Hinduism and Judaism can be played (08.011).'
  if (!ctx.opts.artefactEffects && age !== 1) return null
  if (adopting && ctx.opts.artefactEffects) return null
  switch (religion) {
    case 'hinduism':
      return controlsRegionLand(ctx, e, ['india']) ? null : 'Hinduism needs an Indian land area.'
    case 'confucianism':
      return controlsRegionLand(ctx, e, ['china', 'seAsia']) ? null : 'Confucianism needs a Chinese or S.E. Asian land area.'
    case 'judaism':
    case 'christianity':
      return inRangeOfAreas(ctx, e, siteArea(ctx, 'christianity').concat(siteArea(ctx, 'judaism'))) ? null : `${def.name} needs Range of Palestine.`
    case 'islam':
      return inRangeOfAreas(ctx, e, siteArea(ctx, 'islam')) ? null : 'Islam needs Range of Mecca.'
    case 'buddhism':
      return inRangeOfAreas(ctx, e, ix(ctx).map.areas.filter((a) => a.regions.includes('india')).map((a) => a.id)) ? null : 'Buddhism needs Range of India.'
    default:
      return null
  }
}

/** Option 16 conditions that aren't ages or prerequisites (the 'Only on ...' line). */
function conditionProblem(ctx: Ctx, def: ArtefactDef, e: Empire, area: AreaId | undefined): string | null {
  if (!ctx.opts.artefactEffects) return null
  const m = ix(ctx)
  const st = area ? ctx.g.areas[area] : null
  switch (def.id) {
    case 'colossus':
    case 'pharos':
      return area && m.coastal.has(area) ? null : `${def.name} goes on a coastal area.`
    case 'forum':
      return st && st.city > 0 && !st.disordered ? null : 'The Forum goes on an undisordered area with a city.'
    case 'greatShipyard': {
      if (!area || !m.coastal.has(area)) return 'The Great Shipyard goes on a coastal area.'
      // Any empire's coast, from rules version 46.
      if (ctx.g.printedArtefacts) {
        const all = (a: AreaId) => unitsIn(ctx, a).filter((u) => unitType(u.type).cls === 'ship').length
        return all(area) >= Math.max(0, ...[...m.coastal].map(all)) ? null : 'The Great Shipyard goes where there are at least as many ships as on any other coast of the map.'
      }
      const ships = (a: AreaId) => unitsOf(ctx, e.id).filter((u) => u.area === a && unitType(u.type).cls === 'ship').length
      return ships(area) >= Math.max(0, ...[...m.coastal].map(ships)) ? null : 'The Great Shipyard goes where the empire has the most ships.'
    }
    case 'greatTemple': {
      const r = religionsOf(e)[0]
      if (!r) return 'The Great Temple needs a Religious empire.'
      if (Object.values(ctx.g.empires).filter((x) => religionsOf(x).includes(r)).length < 2) return 'Its religion must be shared by 2+ empires.'
      return area && !siteReligions(m.area.get(area)!).length ? null : 'Not on a religious site.'
    }
    case 'irrigation':
      return area && m.neighbours.get(area)!.some((n) => borderBetween(m, area, n)?.river) ? null : 'Irrigation goes on a River area.'
    case 'machuPichu': {
      const t = area ? effectiveTerrain(m.area.get(area)!.terrain!, ageOfEmpire(e), ctx.g.climateCollapsed) : null
      return t && ['forest', 'jungle', 'mountain'].includes(t) ? null : 'Machu Pichu goes on forest, jungle or mountain.'
    }
    case 'greatCanal':
      if (ctx.g.printedArtefacts) return area && canalsBeside(ctx, area).length ? null : 'The Great Canal goes next to a canal.'
      return area && m.neighbours.get(area)!.some((n) => m.map.borders.some((b) => b.canal && (b.a === n || b.b === n))) ? null : 'The Great Canal goes next to a canal.'
    case 'defenderOfFaith': {
      const r = religionsOf(e)[0]
      if (!r || leadersOf(ctx, e.id).length === 0) return 'Defender of the faith needs a religion and a leader.'
      return Object.values(ctx.g.empires).some((x) => x.defenderOfFaith === r) ? 'That religion already has a defender.' : null
    }
    case 'justRule':
      return leadersOf(ctx, e.id).length ? null : 'Just rule needs a leader.'
    case 'heresy':
      return religionsOf(e).length ? null : 'Heresy goes on a Religious empire.'
    case 'religiousStrife':
      return religionsOf(e).length && leadersOf(ctx, e.id).every((l) => !l.types.includes('religious')) ? null : 'Religious strife needs a religion and no Religious leader.'
    case 'revolution':
      return areasOf(ctx, e.id).some((a) => ctx.g.areas[a].disordered) ? null : 'Revolution needs a disordered area.'
    case 'worldWar':
      return ctx.g.unitedNations ? 'Not while the United Nations is in play.' : null
    case 'unitedNations':
      return ctx.g.worldWar !== null ? null : 'Only while there is a world war.'
    case 'environmentalSustainability':
      return ctx.g.printedArtefacts && ctx.g.climateClock !== null ? 'Not while the climate clock is on its track.' : null
    case 'rutters':
      return e.noShips ? 'Only on an empire that may build ships.' : null
    case 'generalAI':
      return !ctx.g.lastArtefacts || Object.values(ctx.g.empires).every((x) => x.id === e.id || x.level < e.level) ? null : 'General AI needs the empire to be alone the most advanced.'
    case 'internet':
      return ctx.g.lastArtefacts && Object.values(ctx.g.areas).some((a) => a.artefacts.some((x) => x.id === 'socialMedia')) ? 'Not while Social Media is on the map.' : null
    case 'universalSuffrage':
      return ['capitalism', 'democracy', 'socialism'].some((x) => holds(ctx, e.id, x)) ? null : 'Only on a Capitalist, Democratic or Socialist empire.'
    default:
      return null
  }
}

/** Why the artefact can't go on this empire now, or null (shared by playing and adopting). `counterTaken`: it was played, and passed this check, before the others were asked. */
export function artefactProblem(ctx: Ctx, def: ArtefactDef, e: Empire, opts: { area?: AreaId; adopting?: boolean; counterTaken?: boolean } = {}): string | null {
  if (!ageAllows(ctx, def, e)) return `${def.name} can only be played on an empire in age ${def.ages!.join('/')} (08.010).`
  // Without option 16 black artefacts (and the rules that need option 16) aren't used (08.021).
  if (!ctx.opts.artefactEffects && (def.colour === 'black' || def.id === 'unitedNations' || def.id === 'worldWar')) return `${def.name} is only used with option 16.`
  const counters = opts.counterTaken ? null : countersProblem(ctx, def, e, opts.area)
  if (counters) return counters
  if (ctx.opts.artefactEffects && def.requires?.some((r) => !holds(ctx, e.id, r))) return `${def.name} needs ${def.requires.map((r) => ARTEFACT_BY_ID[r]?.name ?? r).join(' and ')} first (08.022).`
  if (def.kind === 'religion') {
    if (religionsOf(e).includes(def.religion!)) return `${e.name} already follow ${def.name}.`
    if (ctx.opts.deusVult && e.renouncedReligions.includes(def.religion!)) return `${e.name} renounced ${def.name}.`
    if (religionsOf(e).length >= religionCap(ctx, e)) return `${e.name} can’t take another religion (08.014).`
    const p = religionConditionProblem(ctx, def, e, Boolean(opts.adopting))
    if (p) return p
  }
  if (def.kind === 'government' && governmentOf(e)) return `${e.name} already have a government (08.013).`
  if (def.kind !== 'religion' && def.colour !== 'black' && e.cardArtefacts.includes(def.id) && def.placement === 'card') return `${e.name} already have ${def.name}.`
  return conditionProblem(ctx, def, e, opts.area)
}

/**
 * Why an empire can't be the second to sign a Peace treaty with `e`, or can't
 * take its marker in this area; null when it can (p.22, from rules version 37,
 * RULES.md AMBIG-46). It is another player's, within Range of the first, and
 * the marker needs an area free for it like any other (08.019).
 */
export function treatyProblem(ctx: Ctx, e: Empire, other: Empire, area?: AreaId): string | null {
  if (!ctx.g.printedTreaty) return null
  if (other.owner === e.owner) return 'A Peace treaty is signed with another player’s empire.'
  if (!inRangeOfEmpire(ctx, e, other.id)) return `The ${other.name} are out of the ${e.name}’s Range.`
  if (area && ctx.g.areas[area].artefacts.length && !hasLeaderIn(ctx, other.id, 'artist', area)) return `${areaName(ctx, area)} already has an artefact; another green one needs an Artist there (08.019).`
  return null
}

/** Whether the empire is the first with a religion or government: ever, or from rules version 46 whenever no other empire has it. */
function firstWith(ctx: Ctx, id: string, e: Empire): boolean {
  if (ctx.g.printedArtefacts) return !Object.values(ctx.g.empires).some((x) => x.id !== e.id && x.cardArtefacts.includes(id))
  return !ctx.g.chronicle.some((ev) => (ev.kind === 'artefact' || ev.kind === 'adopt') && ev.data?.artefact === id)
}

/** 08.016-08.017, 08.023: glory and markers for an artefact arriving on an empire. */
/** An empire special's starting artefact (Soviet Union, Crusaders: c134, c146): placed with its glory, as if played. */
export function startWithArtefact(ctx: Ctx, e: Empire, artefactId: string): void {
  const def = ARTEFACT_BY_ID[artefactId]
  if (!def || e.cardArtefacts.includes(artefactId)) return
  placeArtefact(ctx, def, e, undefined, 'artefact')
}

/** Whether the empire may take one more religion (08.014). */
export function religionRoom(ctx: Ctx, e: Empire): boolean {
  return religionsOf(e).length < religionCap(ctx, e)
}

/**
 * An empire that took a Confucian area adopts Confucianism at once (06.068,
 * rules version 46), in place of `instead` if it has no room for one more.
 * From rules version 48 giving that up is a discard like any other, with
 * unrest unless its artefact card (`cardId`) is played.
 */
export function adoptConfucianism(ctx: Ctx, e: Empire, instead: string | null, cardId?: number): void {
  if (instead && ctx.g.swapUnrest) abandonFaith(ctx, e, instead, cardId)
  else if (instead) {
    dropFaith(ctx, e, instead)
    chronicle(ctx, { kind: 'abandon', text: `The ${e.name} give up ${ARTEFACT_BY_ID[instead].name}.`, empires: [e.id], data: { artefact: instead, withCard: false } })
  }
  placeArtefact(ctx, ARTEFACT_BY_ID.confucianism, e, undefined, 'adopt')
}

function placeArtefact(ctx: Ctx, def: ArtefactDef, e: Empire, area: AreaId | undefined, how: 'artefact' | 'adopt'): void {
  const g = ctx.g
  const first = (def.kind === 'religion' || def.kind === 'government') && firstWith(ctx, def.id, e)
  const onMap = def.placement === 'map' || (!ctx.opts.artefactEffects && def.colour !== 'red' && def.colour !== 'black' && !def.kind && def.id !== 'defenderOfFaith' && def.id !== 'justRule')
  const printed = Boolean(g.printedArtefacts && ctx.opts.artefactEffects)
  // Revolution first throws the empire back, so a new age takes only what it had before (rules version 46).
  if (printed && def.id === 'revolution') setLevel(ctx, e, e.level - 3, def.name)
  // The United Nations end the world war, and every empire has its peace glory.
  if (printed && def.id === 'unitedNations') endWorldWar(ctx, null)
  if (def.colour === 'black') e.cardArtefacts.push(def.id)
  else if (onMap) {
    if (!area) fail(`Choose a land area of the ${e.name} for ${def.name}.`)
    g.areas[area].artefacts.push({ id: def.id, empireId: e.id })
  } else if (def.kind === 'religion' || def.kind === 'government') e.cardArtefacts.push(def.id)
  else e.cardArtefacts.push(def.id)
  // Option 16: special state the artefact sets up.
  if (ctx.opts.artefactEffects) {
    if (def.colour === 'blue' && g.blueMarkers[def.id] === undefined) g.blueMarkers[def.id] = Math.min(50, e.level + (7 - ageOfEmpire(e)))
    if (def.id === 'heresy') e.heresy = true
    if (def.id === 'religiousStrife') e.religiousStrife = true
    if (def.id === 'defenderOfFaith') e.defenderOfFaith = religionsOf(e)[0]
    if (def.id === 'worldWar') g.worldWar = e.level
    if (def.id === 'unitedNations') g.unitedNations = e.id
    if (def.id === 'greatTemple' && area) g.areas[area].greatTemple = religionsOf(e)[0] ?? null
    if (def.id === 'irrigation' && area && !printed) {
      const m = ix(ctx)
      const other = m.neighbours.get(area)!.find((n) => borderBetween(m, area, n)?.river)
      if (other) g.irrigatedRivers.push({ a: area, b: other })
    }
    if (def.id === 'greatCanal' && area) {
      const beside = canalsBeside(ctx, area)
      const canal = (g.greenCounters && beside.find((c) => !canalTaken(ctx, c))) || beside[0]
      if (canal) g.canals.push({ canal, area, empireId: e.id })
    }
    if (def.id === 'environmentalSustainability' && g.climateClock === null && !g.climateCollapsed) g.climateClock = 5
  }
  // Glory.
  if (def.colour === 'red') empireGlory(ctx, e, -1, `${def.name} (08.017)`)
  else if (def.colour !== 'black') {
    empireGlory(ctx, e, 1, how === 'adopt' ? `adopting ${def.name}` : def.name)
    if (first) empireGlory(ctx, e, 1, `first with ${def.name}`)
    // 08.016, Artist/Scientist: only a marker placed on the map pays the
    // leaders in Range; one on the empire card (a religion, a government,
    // Just Rule...) pays them nothing.
    if (onMap && area) {
      const helper = def.colour === 'blue' ? 'scientist' : 'artist'
      for (const l of Object.values(g.leaders)) {
        if (!l.types.includes(helper)) continue
        const owner = g.empires[l.empireId]
        if (owner && workingLeaders(ctx, owner.id, helper).includes(l) && inRangeFrom(ctx, owner, l.area, [area])) empireGlory(ctx, owner, 1, `${l.name} near ${def.name}`)
      }
    }
    immediateGlory(ctx, e, 'artefact')
  }
  chronicle(ctx, {
    kind: how,
    text: how === 'adopt' ? `The ${e.name} adopt ${def.name}.` : `${def.name} ${def.colour === 'red' ? 'befalls' : 'arises among'} the ${e.name}${area ? ` in ${areaName(ctx, area)}` : ''}.`,
    empires: [e.id],
    areas: area ? [area] : undefined,
    data: { artefact: def.id, colour: def.colour, first },
  })
  if (printed) arrivalEffects(ctx, def, e)
  // However it is gained (RULES.md AMBIG-53); a Socialist empire takes no religious penalty (13.015).
  if (def.id === 'christianity' && g.christianityUnrest && ctx.opts.artefactEffects && e.capital && !holds(ctx, e.id, 'socialism')) disorder(ctx, e.capital, 'the coming of Christianity')
}

/** What an artefact does once, as it arrives, in whatever way (option 16, from rules version 46, RULES.md AMBIG-55). Christianity's disorder is older (`placeArtefact`). */
function arrivalEffects(ctx: Ctx, def: ArtefactDef, e: Empire): void {
  const g = ctx.g
  switch (def.id) {
    case 'islam':
      if (e.elites < 3) {
        e.elites += 1
        power(ctx, 'islam', { text: `Islam gives the ${e.name} an elite marker.`, empires: [e.id], players: [e.owner] })
      }
      break
    case 'socialism':
      for (const a of landAreasOf(ctx, e.id)) if (g.areas[a].city > 0 && !leadersIn(ctx, a, e.id).length) disorder(ctx, a, 'the coming of Socialism')
      socialistsGain(ctx, e, `Socialism spreads to the ${e.name}`)
      break
    case 'justRule': {
      const calmed = areasOf(ctx, e.id).filter((a) => g.areas[a].disordered)
      for (const a of calmed) g.areas[a].disordered = false
      if (calmed.length) power(ctx, 'justRule', { text: `Just rule brings order to ${calmed.map((a) => areaName(ctx, a)).join(', ')} of the ${e.name}.`, empires: [e.id], players: [e.owner], areas: calmed })
      break
    }
    case 'revolution':
      if (e.capital) disorder(ctx, e.capital, 'revolution')
      for (const r of religionsOf(e)) dropFaith(ctx, e, RELIGION_ARTEFACT[r])
      e.religiousStrife = false
      e.cardArtefacts = e.cardArtefacts.filter((x) => x !== 'concentratedOwnership' && x !== 'religiousStrife')
      break
    case 'marsLanding':
      empireGlory(ctx, e, 7, 'Mars landing')
  }
  if ((def.kind === 'religion' || def.id === 'socialism') && e.cardArtefacts.includes('revolution')) {
    e.cardArtefacts = e.cardArtefacts.filter((x) => x !== 'revolution')
    chronicle(ctx, { kind: 'artefactLost', text: `The revolution among the ${e.name} ends as they turn to ${def.name}.`, empires: [e.id], data: { artefact: 'revolution' } })
  }
  // A holy war for this religion on one of the empire's areas is over.
  if (def.religion) g.holyWars = g.holyWars.filter((h) => h.religion !== def.religion || controller(ctx, h.area) !== e.id)
}

export function playArtefact(ctx: Ctx, player: PlayerId, cardId: number, empireId: EmpireId, area: AreaId | undefined, secondEmpireId: EmpireId | undefined, secondArea: AreaId | undefined, answered: false | 'trying' | 'stands' = false): void {
  const g = ctx.g
  const { step } = enter(ctx, player, 'cards', false)
  const acting = step.empireId ? g.empires[step.empireId] ?? null : null
  // Hidden Treasure (c133, rules version 9): another empire's card artefact, played as if from the hand; the card stays where it is.
  const borrowed = step.used.includes(`borrow:${cardId}`)
  if (!borrowed && !g.players[player].hand.includes(cardId)) fail('That card is not in your hand.')
  // Strange Omen (c84, rules version 12): an involved player may discard the artefact card before it is played.
  if (!answered && !borrowed && g.moreReactions) {
    const play: ReactionPlay = { player, cardId, moment: 'civilise', acting: acting?.id ?? null, marker: step.marker, artefact: { empireId, ...(area ? { area } : {}), ...(secondEmpireId ? { secondEmpireId } : {}), ...(secondArea ? { secondArea } : {}) } }
    if (openReaction(ctx, play, (c) => playArtefact(c, player, cardId, empireId, area, secondEmpireId, secondArea, 'trying'))) {
      const hand = g.players[player].hand
      hand.splice(hand.indexOf(cardId), 1)
      return
    }
  }
  const card = cardById(cardId)
  const def = ARTEFACT_BY_ID[card.artefact]
  if (!def) fail('This card has no artefact.')
  const e = g.empires[empireId]
  if (!e) fail('Play the artefact on an empire on the map.')
  if (def.kind === 'religion') once(step, 'religion', 'Only one religion may be played each Civilise (08.011).')
  if (def.kind === 'government') once(step, 'government', 'Only one government may be played each Civilise (08.013).')
  // Option 8 (08.009).
  if (ctx.opts.takeThat !== 'off' && e.owner !== player) {
    if (!acting || !inRangeOfEmpire(ctx, acting, e.id)) fail('Take that!: the target empire is out of the acting empire’s Range.')
    if (ctx.opts.takeThat === 'strict' && def.colour !== 'red') fail('Take that! (strict): black, blue and green artefacts only on your own empires.')
  }
  const onMap = artefactOnMap(ctx, def)
  if (onMap) {
    if (!area || !landAreasOf(ctx, e.id).includes(area)) fail(`Put ${def.name} in a land area of the ${e.name} (08.016).`)
    const st = g.areas[area]
    // 08.019: one artefact per area, unless a Scientist (blue) or Artist (green) is there.
    if (st.artefacts.length) {
      const helper = def.colour === 'blue' ? 'scientist' : 'artist'
      if (!hasLeaderIn(ctx, e.id, helper, area)) fail(`${areaName(ctx, area)} already has an artefact; another ${def.colour} one needs a${helper === 'artist' ? 'n Artist' : ' Scientist'} there (08.019).`)
    }
    // 08.023: a blue artefact on an empire in a Dark age needs a Scientist, in the Scientist's area.
    if (ctx.opts.artefactEffects && def.colour === 'blue' && isDark(e.level) && !hasLeaderIn(ctx, e.id, 'scientist', area)) fail('In a Dark age a blue artefact needs a Scientist, in the Scientist’s area (08.023).')
  }
  // Newer rules with fewer counters may have come in while the others were asked: the artefact still arrives as it was played.
  const problem = artefactProblem(ctx, def, e, { area, counterTaken: answered === 'stands' })
  if (problem) fail(problem)
  let signs: Empire | null = null
  if (def.id === 'peaceTreaty' && ctx.opts.artefactEffects) {
    const other = secondEmpireId ? g.empires[secondEmpireId] : null
    if (!other || other.id === e.id || !secondArea || !landAreasOf(ctx, other.id).includes(secondArea)) fail('A peace treaty needs a second empire and one of its land areas.')
    const refused = answered === 'stands' ? null : treatyProblem(ctx, e, other, secondArea)
    if (refused) fail(refused)
    g.peaceTreaties.push({ a: e.id, b: other.id, areaA: area!, areaB: secondArea })
    signs = other
  }
  if (exoticOnly(ctx, def, e)) step.used.splice(step.used.indexOf('exotic'), 1)
  if (borrowed) step.used.splice(step.used.indexOf(`borrow:${cardId}`), 1)
  else {
    takeFromHand(ctx, player, cardId)
    g.discard.push(cardId)
  }
  placeArtefact(ctx, def, e, onMap ? area : undefined, 'artefact')
  // The treaty's second marker is an artefact arriving on the other empire (RULES.md AMBIG-46).
  if (signs && g.printedTreaty) placeArtefact(ctx, def, signs, secondArea, 'artefact')
  if (artefactEndsGame(ctx, def.id)) endByArtefact(ctx, def, e)
}

/** Whether playing the artefact ends the game at once (General AI and Internet, option 16, rules version 29). */
export function artefactEndsGame(ctx: Pick<Ctx, 'g' | 'opts'>, id: string | undefined): boolean {
  return Boolean(ctx.g.lastArtefacts && ctx.opts.artefactEffects && (id === 'generalAI' || id === 'internet'))
}

/** General AI: its owner wins, whatever the glory. Internet: its owner picks cards for the players ahead of them, for glory. Either way the game is over (RULES.md AMBIG-41). */
function endByArtefact(ctx: Ctx, def: ArtefactDef, e: Empire): void {
  const g = ctx.g
  if (def.id === 'generalAI') g.winnerOverride = [e.owner]
  else {
    const ahead = ctx.seats.filter((p) => g.players[p].glory > g.players[e.owner].glory).length
    const picks = Array.from({ length: ahead * (ctx.seats.length <= 4 ? 2 : 1) }, () => drawCheck(ctx))
    if (picks.length) {
      say(ctx, `Internet: ${playerName(ctx, e.owner)} picked ${picks.join(', ')}.`)
      addGlory(ctx, e.owner, picks.reduce((n, v) => n + v, 0), 'Internet', e)
    }
  }
  if (hasEffect(ctx, e.id, 'moonLanding')) empireGlory(ctx, e, 7, 'Moon landing ends the game')
  g.ended = { reason: def.id === 'generalAI' ? `General AI arose among the ${e.name}, and ${playerName(ctx, e.owner)} wins.` : `The Internet arose among the ${e.name}.` }
  finishGame(ctx)
}

/** Whether an artefact is placed in an area on the map (rather than on the empire card, 08.016). */
export function artefactOnMap(ctx: Ctx, def: ArtefactDef): boolean {
  return def.placement === 'map' || (!ctx.opts.artefactEffects && def.colour === 'green' && !def.kind && def.id !== 'defenderOfFaith' && def.id !== 'justRule') || def.colour === 'blue'
}

// ---------------------------------------------------------------- leaders

export function removeLeader(ctx: Ctx, player: PlayerId, leaderId: string): void {
  const { step, e } = enter(ctx, player, 'leaders')
  const l = ctx.g.leaders[leaderId]
  if (!l || l.empireId !== e.id) fail('Remove one of this empire’s leaders.')
  // Cabinet Reshuffle (c148, rules version 9): any number this action.
  if (!actionEffect(ctx, e, 'cabinetReshuffle')) once(step, 'removeLeader', 'Only one leader may be removed each Civilise (08.024).')
  loseLeader(ctx, leaderId, `retired by the ${e.name}`, false)
}

/**
 * How many leaders the empire may promote this Civilise: one (08.025); its
 * Leader number with Cabinet Reshuffle (c148); one more for each Official
 * Enquiry (c4) played on it this action (rules version 9).
 */
export function promotionsAllowed(ctx: Ctx, step: CiviliseStep, e: Empire): number {
  const base = actionEffect(ctx, e, 'cabinetReshuffle') ? leaderNumber(ctx, e) : 1
  return base + step.used.filter((u) => u === 'enquiry').length
}

export function promoteRoom(ctx: Ctx, step: CiviliseStep, e: Empire): void {
  const allowed = promotionsAllowed(ctx, step, e)
  if (step.used.filter((u) => u === 'promote').length >= allowed) fail(allowed === 1 ? 'Only one leader may be promoted each Civilise (08.025).' : `The ${e.name} may promote ${allowed} leaders this Civilise.`)
  if (leadersOf(ctx, e.id).length >= leaderNumber(ctx, e)) fail(`${e.name} already have as many leaders as their Leader number (08.025).`)
}

function placeLeaderArea(ctx: Ctx, e: Empire, area: AreaId | undefined): AreaId {
  if (!area || !areasOf(ctx, e.id).includes(area)) fail('Place the leader in an area the empire controls (08.028).')
  if (!unitsOf(ctx, e.id).some((u) => u.area === area)) fail('A leader needs the empire’s units in its area (13.004).')
  return area
}

export function promoteNamed(ctx: Ctx, player: PlayerId, name: string, area: AreaId): void {
  const g = ctx.g
  const { step, e } = enter(ctx, player, 'leaders')
  promoteRoom(ctx, step, e)
  const named = namedLeadersOf(ctx.g, cardOf(e)).find((l) => l.name === name && l.age === ageOfEmpire(e))
  if (!named) fail(`${name} isn’t a leader of the ${e.name} in age ${ageOfEmpire(e)} (08.026).`)
  const why = namedUnavailable(ctx, e, name)
  if (why) fail(why)
  const at = placeLeaderArea(ctx, e, area)
  step.used.push('promote')
  if (specialsOf(ctx, e).repromote === name) claimSpecialOnce(e, repromoteKey(e, name))
  const id = newId(ctx, 'l')
  g.leaders[id] = { id, counter: name, name, types: typesOfNamed(ctx, named), named: true, empireId: e.id, area: at }
  if (!g.namedUsed.includes(name)) g.namedUsed.push(name)
  chronicle(ctx, { kind: 'leaderRises', text: `${name} rises among the ${e.name} in ${areaName(ctx, at)}.`, empires: [e.id], areas: [at], data: { leader: name, types: typesOfNamed(ctx, named), named: true } })
}

/** Il Papa, the Dalai Lama (c89, c148; rules version 10): promoted at most once per age of the empire. */
function repromoteKey(e: Empire, name: string): string {
  return `repromote:${name}:age${ageOfEmpire(e)}`
}

/**
 * Why a named leader can't be promoted now: it appeared already this game
 * (08.026), unless the empire's special lets it be promoted again once per
 * age while it isn't on the map (Papal States, Tibet: c89, c148).
 */
export function namedUnavailable(ctx: Ctx, e: Empire, name: string): string | null {
  if (specialsOf(ctx, e).repromote === name) {
    if (Object.values(ctx.g.leaders).some((l) => l.named && l.name === name)) return `${name} is already on the map.`
    if ((e.specialsUsed ?? []).includes(repromoteKey(e, name))) return `${name} may be promoted only once per age (special).`
    return null
  }
  // Alaric is the Goths' only while the Visigoths aren't on the map (rules version 61).
  const l = ctx.g.printedStarts ? cardOf(e).empire.namedLeaders?.find((x) => x.name === name && x.unlessOnMap) : undefined
  const other = l && Object.values(ctx.g.empires).find((x) => l.unlessOnMap!.includes(x.cardId - CE_ID_BASE))
  if (other) return `${name} belongs to the ${other.name} while they are on the map.`
  return ctx.g.namedUsed.includes(name) ? `${name} has already appeared in this game (08.026).` : null
}

/**
 * The leaders an empire could still bring on, for the table to show: its
 * named leaders of the current age that haven't appeared in this game
 * (08.026), how many leaders it has, and its Leader number (08.025) — the
 * room left is the difference. A query only: no rule reads it.
 */
export function leaderOutlook(ctx: Ctx, e: Empire): { named: { name: string; types: LeaderType[] }[]; have: number; number: number } {
  const age = ageOfEmpire(e)
  const named = namedLeadersOf(ctx.g, cardOf(e)).filter((l) => l.age === age && !namedUnavailable(ctx, e, l.name)).map((l) => ({ name: l.name, types: typesOfNamed(ctx, l) }))
  return { named, have: leadersOf(ctx, e.id).length, number: leaderNumber(ctx, e) }
}

/** Unnamed leaders in the cup: every cup counter not on the map (08.027). */
export function cupContents(ctx: Ctx): string[] {
  const out = new Set(Object.values(ctx.g.leaders).map((l) => l.counter))
  return LEADER_CUP.map((c) => c.id).filter((id) => !out.has(id))
}

export function drawLeader(ctx: Ctx, player: PlayerId): void {
  const { step, e } = enter(ctx, player, 'leaders')
  if (step.drawnLeader) fail('Keep or return the leader you drew first.')
  promoteRoom(ctx, step, e)
  const draws = leaderNumber(ctx, e) * promotionsAllowed(ctx, step, e)
  if (step.leaderDraws >= draws) fail(`${e.name} may draw at most ${draws} times (08.027).`)
  const cup = cupContents(ctx)
  if (!cup.length) fail('The Leader cup is empty.')
  step.drawnLeader = ctx.rng.pick(cup)
  step.leaderDraws += 1
  const c = LEADER_CUP.find((x) => x.id === step.drawnLeader)!
  say(ctx, `The ${e.name} draw ${c.types.length ? article(c.name) : '“no leader”'} from the Leader cup.`)
}

/** 'a Builder', 'an Explorer'. */
function article(name: string): string {
  return `${/^[AEIOU]/i.test(name) ? 'an' : 'a'} ${name}`
}

function capitalise(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1)
}

export function keepLeader(ctx: Ctx, player: PlayerId, keep: boolean, area: AreaId | undefined): void {
  const g = ctx.g
  const step = g.step
  if (step.kind !== 'civilise' || step.player !== player || !step.drawnLeader) fail('You haven’t drawn a leader.')
  const e = g.empires[step.empireId!]
  if (step.drawnLeader.startsWith('named:')) return keepNamed(ctx, step, e, step.drawnLeader.slice('named:'.length), keep, area)
  const c = LEADER_CUP.find((x) => x.id === step.drawnLeader)!
  if (!keep) {
    step.drawnLeader = null
    chronicle(ctx, { kind: 'leaderDeclined', text: c.types.length ? `The ${e.name} pass over ${article(c.name)}: no leader rises.` : `The ${e.name} find no leader.`, empires: [e.id], data: { leader: c.types.length ? c.name : null } })
    say(ctx, `The ${e.name} return the ${c.types.length ? c.name : '“no leader”'} to the cup.`)
    return
  }
  if (!c.types.length) fail('A “no leader” marker must be returned (08.027).')
  const at = placeLeaderArea(ctx, e, area)
  step.drawnLeader = null
  step.used.push('promote')
  const id = newId(ctx, 'l')
  g.leaders[id] = { id, counter: c.id, name: c.name, types: c.types, named: false, empireId: e.id, area: at }
  chronicle(ctx, { kind: 'leaderRises', text: `${capitalise(article(c.name))} rises among the ${e.name} in ${areaName(ctx, at)}.`, empires: [e.id], areas: [at], data: { leader: c.name, types: c.types, named: false } })
}

/** Maestro (c53, rules version 9): a named leader of the age before or after, placed like a drawn one. */
function keepNamed(ctx: Ctx, step: CiviliseStep, e: Empire, name: string, keep: boolean, area: AreaId | undefined): void {
  const g = ctx.g
  if (!keep) {
    step.drawnLeader = null
    chronicle(ctx, { kind: 'leaderDeclined', text: `The ${e.name} let ${name} go: no leader rises.`, empires: [e.id], data: { leader: name, named: true } })
    say(ctx, `The ${e.name} let ${name} go.`)
    return
  }
  const named = namedLeadersOf(ctx.g, cardOf(e)).find((l) => l.name === name)
  if (!named || g.namedUsed.includes(name)) fail(`${name} can’t join the ${e.name}.`)
  const at = placeLeaderArea(ctx, e, area)
  step.drawnLeader = null
  step.used.push('promote')
  const id = newId(ctx, 'l')
  g.leaders[id] = { id, counter: name, name, types: typesOfNamed(ctx, named), named: true, empireId: e.id, area: at }
  g.namedUsed.push(name)
  chronicle(ctx, { kind: 'leaderRises', text: `${name} rises among the ${e.name} in ${areaName(ctx, at)}, out of their time.`, empires: [e.id], areas: [at], data: { leader: name, types: typesOfNamed(ctx, named), named: true, maestro: true } })
}

// ---------------------------------------------------------------- adopt / holy war

/**
 * Iran (c154, rules version 10): the religions it may adopt at the end of
 * set-up — as in Civilise (08.031): one another empire in Range has, that it
 * could adopt, with none of its areas disordered.
 */
export function adoptableAtSetup(ctx: Ctx, e: Empire): { artefact: string; from: EmpireId }[] {
  if (areasOf(ctx, e.id).some((a) => ctx.g.areas[a].disordered)) return []
  const out: { artefact: string; from: EmpireId }[] = []
  for (const x of Object.values(ctx.g.empires)) {
    if (x.id === e.id || !inRangeOfEmpire(ctx, e, x.id)) continue
    for (const id of x.cardArtefacts) {
      const def = ARTEFACT_BY_ID[id]
      if (def?.kind !== 'religion' || e.cardArtefacts.includes(id) || out.some((o) => o.artefact === id)) continue
      if (!artefactProblem(ctx, def, e, { adopting: true })) out.push({ artefact: id, from: x.id })
    }
  }
  return out
}

/** Iran adopts at the end of set-up (c154): no Civilise step. */
export function adoptAtSetup(ctx: Ctx, e: Empire, artefact: string, fromEmpireId: EmpireId): void {
  const ok = adoptableAtSetup(ctx, e).some((o) => o.artefact === artefact) && ctx.g.empires[fromEmpireId]?.cardArtefacts.includes(artefact) && inRangeOfEmpire(ctx, e, fromEmpireId)
  if (!ok) fail('Adopt a religion an empire in Range has (08.031).')
  placeArtefact(ctx, ARTEFACT_BY_ID[artefact], e, undefined, 'adopt')
}

export function adopt(ctx: Ctx, player: PlayerId, artefact: string, fromEmpireId: EmpireId, order: string[] | undefined): void {
  const g = ctx.g
  const { step, e } = enter(ctx, player, 'adopt')
  const def = ARTEFACT_BY_ID[artefact]
  if (!def || (def.kind !== 'religion' && def.kind !== 'government')) fail('Only a religion or a government can be adopted (08.031).')
  const from = g.empires[fromEmpireId]
  if (!from || from.id === e.id || !from.cardArtefacts.includes(artefact)) fail(`The ${from?.name ?? 'other empire'} don’t have ${def.name}.`)
  if (!inRangeOfEmpire(ctx, e, from.id)) fail(`The ${from.name} are out of Range.`)
  if (areasOf(ctx, e.id).some((a) => g.areas[a].disordered)) fail('No area of the adopting empire may be disordered (08.031).')
  if (def.kind === 'religion' && step.used.includes('religion')) fail('You already played a religion this Civilise (08.031).')
  once(step, 'adopt', 'Only one adoption each Civilise (08.031).')
  const problem = artefactProblem(ctx, def, e, { adopting: true })
  if (problem) fail(problem)
  placeArtefact(ctx, def, e, undefined, 'adopt')
  if (order && ctx.opts.artefactEffects) {
    if (g.printedArtefacts && e.defenderOfFaith && order[0] !== e.defenderOfFaith) fail('A Defender of the faith can’t change the order of its religions.')
    reorderReligions(e, order)
  }
}

/**
 * Religious leader (living rules, Leaders: Religious): during its Civilise the
 * empire may start a religion as if it played that religion's artefact card,
 * provided it could have played it. Same checks, glory and markers as the
 * card; it is the Civilise's one religion (08.011).
 */
export function foundReligion(ctx: Ctx, player: PlayerId, artefact: string): void {
  const { step, e } = enter(ctx, player, 'adopt')
  const def = ARTEFACT_BY_ID[artefact]
  if (!def || def.kind !== 'religion') fail('A Religious leader can start a religion only.')
  if (!leadersOf(ctx, e.id).some((l) => l.types.includes('religious'))) fail(`The ${e.name} need a Religious leader to start a religion.`)
  const problem = artefactProblem(ctx, def, e)
  if (problem) fail(problem)
  once(step, 'religion', 'Only one religion may be played each Civilise (08.011).')
  placeArtefact(ctx, def, e, undefined, 'artefact')
}

/** 08.033: reorder religions (the leftmost is dominant). */
function reorderReligions(e: Empire, order: string[]): void {
  const religions = e.cardArtefacts.filter((id) => ARTEFACT_BY_ID[id]?.kind === 'religion')
  if (order.length !== religions.length || !order.every((r) => religions.includes(r))) fail('Reorder exactly the empire’s religions.')
  const others = e.cardArtefacts.filter((id) => ARTEFACT_BY_ID[id]?.kind !== 'religion')
  e.cardArtefacts = [...order, ...others]
}

export function placeHolyWar(ctx: Ctx, player: PlayerId, area: AreaId): void {
  const g = ctx.g
  const { step, e } = enter(ctx, player, 'adopt')
  if (!ctx.opts.artefactEffects || !e.defenderOfFaith) fail('Only the Defender of the faith may declare a holy war (08.034).')
  if (ageOfEmpire(e) > 6) fail('No holy wars in age 7.')
  const target = controller(ctx, area)
  const victim = target && target !== 'kingdom' ? g.empires[target] : null
  if (!victim || !isLand(ix(ctx), area) || !religionsOf(victim).length || religionsOf(victim)[0] === e.defenderOfFaith) fail('A holy war goes in a land area of a Religious empire of another religion.')
  if (g.printedArtefacts && religionsOf(victim).includes(e.defenderOfFaith)) fail(`The ${victim.name} follow ${e.defenderOfFaith} too: no holy war there.`)
  once(step, 'adopt', 'Declaring a holy war replaces adopting (08.034).')
  g.holyWars = g.holyWars.filter((h) => h.religion !== e.defenderOfFaith).concat({ religion: e.defenderOfFaith, area })
  chronicle(ctx, { kind: 'holyWar', text: `The ${e.name}, defenders of ${e.defenderOfFaith}, declare a holy war on ${areaName(ctx, area)} of the ${victim.name}.`, empires: [e.id, victim.id], areas: [area], data: { religion: e.defenderOfFaith } })
}

// ---------------------------------------------------------------- discard religion / government

export function discardFaith(ctx: Ctx, player: PlayerId, artefact: string, cardId: number | undefined): void {
  const { step, e } = enter(ctx, player, 'discard')
  const def = ARTEFACT_BY_ID[artefact]
  if (!def || (def.kind !== 'religion' && def.kind !== 'government') || !e.cardArtefacts.includes(artefact)) fail('Discard one of the empire’s religions or its government.')
  once(step, 'discard', 'Only one religion or government may be discarded each Civilise (08.035).')
  abandonFaith(ctx, e, artefact, cardId)
}

/** The areas of an empire that giving up a religion or government without its artefact card disorders. */
export function unrestAreas(ctx: Ctx, e: Empire, artefact: string): AreaId[] {
  const g = ctx.g
  const { religion } = ARTEFACT_BY_ID[artefact]
  // 08.036: each area with that religion's temple and no Religious leader.
  if (ctx.opts.deusVult && religion) return areasOf(ctx, e.id).filter((a) => g.areas[a].temple?.religion === religion && !hasLeaderIn(ctx, e.id, 'religious', a))
  // 08.035: every land area with a city but no leader, or a leader but no city.
  return landAreasOf(ctx, e.id).filter((a) => g.areas[a].city > 0 !== leadersIn(ctx, a, e.id).length > 0)
}

/** An empire gives up a religion or government: peacefully with its artefact card, else with unrest (08.035-08.036). */
function abandonFaith(ctx: Ctx, e: Empire, artefact: string, cardId: number | undefined): void {
  const g = ctx.g
  const def = ARTEFACT_BY_ID[artefact]
  let unrest = false
  dropFaith(ctx, e, artefact)
  if (cardId !== undefined) {
    if (cardById(cardId).artefact !== artefact) fail(`That card isn’t ${def.name}.`)
    takeFromHand(ctx, e.owner, cardId)
    g.discard.push(cardId)
  } else {
    const renounced = ctx.opts.deusVult && def.religion
    for (const a of unrestAreas(ctx, e, artefact)) unrest = disorder(ctx, a, `${def.name} ${renounced ? 'renounced' : 'abandoned'}`) || unrest
    // It stops counting for that religion's glory.
    if (renounced) e.renouncedReligions.push(renounced)
  }
  if (def.religion && e.defenderOfFaith === def.religion) discardDefender(ctx, e)
  chronicle(ctx, { kind: 'abandon', text: `The ${e.name} abandon ${def.name}${cardId !== undefined ? ' peacefully' : unrest ? ', and unrest follows' : ''}.`, empires: [e.id], data: { artefact, withCard: cardId !== undefined } })
}

/**
 * 08.037: instead of discarding, an empire of the defender's religion calls a
 * vote. Votes are cast automatically (RULES.md AMBIG-16): every empire of that
 * religion except the defender votes against, the defender for; each
 * undisordered religious site of the religion adds a vote for its controller's side.
 */
export function voteDefender(ctx: Ctx, player: PlayerId): void {
  const g = ctx.g
  const { step, e } = enter(ctx, player, 'discard')
  const religion = religionsOf(e)[0]
  const defender = Object.values(g.empires).find((x) => x.defenderOfFaith && x.defenderOfFaith === religion)
  if (!ctx.opts.artefactEffects || !religion || !defender || defender.id === e.id) fail('There is no Defender of your faith to vote against.')
  once(step, 'discard', 'Calling the vote replaces discarding (08.037).')
  let against = 0
  let support = 0
  for (const x of Object.values(g.empires)) {
    if (religionsOf(x)[0] !== religion) continue
    if (x.id === defender.id) support += 1
    else against += 1
  }
  for (const site of siteArea(ctx, religion)) {
    const c = controller(ctx, site)
    if (!c || c === 'kingdom' || g.areas[site].disordered) continue
    if (c === defender.id) support += 1
    else if (religionsOf(g.empires[c])[0] === religion) against += 1
  }
  if (against > support) {
    chronicle(ctx, { kind: 'defenderDeposed', text: `The faithful of ${religion} depose the ${defender.name} as their defender (${against}–${support}).`, empires: [e.id, defender.id] })
    discardDefender(ctx, defender)
  } else {
    chronicle(ctx, { kind: 'defenderUpheld', text: `The ${e.name} fail to depose the ${defender.name} (${against}–${support}).`, empires: [e.id, defender.id] })
    empireGlory(ctx, e, -1, 'failed vote against the defender')
  }
}

// ---------------------------------------------------------------- modernise

export function modernise(ctx: Ctx, player: PlayerId, unitIds: string[], toType: string): void {
  const g = ctx.g
  const { e } = enter(ctx, player, 'modernise')
  const to = unitType(toType)
  for (const id of unitIds) {
    const u = g.units[id]
    if (!u || u.empireId !== e.id) fail('Modernise only this empire’s units.')
    const from = unitType(u.type)
    if (from.line !== to.line) fail(`${from.name} can’t become ${to.name}: not the same kind of counter (08.038).`)
  }
  // The pool is counted per line, and flipping keeps the counter: only the level matters.
  if (to.level > e.level && !(to.shipOfTheLine && hasEffect(ctx, e.id, 'rutters'))) {
    const problem = mayBuildType(ctx, e, to)
    if (problem) fail(problem)
  }
  for (const id of unitIds) g.units[id].type = toType
  chronicleRearmed(ctx, e, unitIds, to.name, 'modernise')
  say(ctx, `The ${e.name} modernise ${unitIds.length} unit${unitIds.length === 1 ? '' : 's'} to ${to.name}.`)
}

// ---------------------------------------------------------------- disorder

/** 08.039: each area's undisordered net income ignoring leaders, at least 5 each; totalled, then rounded. */
export function disorderCost(ctx: Ctx, e: Empire, areas: AreaId[]): number {
  let sum = 0
  for (const a of areas) sum += Math.max(DISORDER_MIN_COST, areaIncome(ctx, e, a, { ignoreLeaders: true }))
  return Math.floor(sum + 0.5)
}

export function payDisorder(ctx: Ctx, player: PlayerId, areas: AreaId[]): void {
  const g = ctx.g
  const { e } = enter(ctx, player, 'disorder')
  if (new Set(areas).size !== areas.length || !areas.length) fail('Choose disordered areas, each once.')
  for (const a of areas) if (!areasOf(ctx, e.id).includes(a) || !g.areas[a].disordered) fail(`${areaName(ctx, a)} isn’t a disordered area of the ${e.name}.`)
  const cost = disorderCost(ctx, e, areas)
  if (cost > e.money) fail(`Removing that disorder costs ${cost}; the ${e.name} have ${e.money}.`)
  addMoney(e, -cost)
  for (const a of areas) g.areas[a].disordered = false
  chronicle(ctx, { kind: 'orderRestored', text: `The ${e.name} pay ${cost} to restore order in ${areas.map((a) => areaName(ctx, a)).join(', ')}.`, empires: [e.id], areas, data: { paid: cost } })
  say(ctx, `The ${e.name} pay ${cost} to restore order in ${areas.map((a) => areaName(ctx, a)).join(', ')}.`)
}

export function freeDisorder(ctx: Ctx, player: PlayerId, via: 'greatPyramid' | 'summerPalace', area: AreaId): void {
  const g = ctx.g
  const { step, e } = enter(ctx, player, 'disorder')
  if (!hasEffect(ctx, e.id, via)) fail(`The ${e.name} don’t have the ${via === 'greatPyramid' ? 'Great Pyramid' : 'Summer Palace'}.`)
  once(step, via, 'Already used this Civilise.')
  const at = Object.entries(g.areas).find(([, a]) => a.artefacts.some((m) => m.id === via && m.empireId === e.id))?.[0]
  if (!at) fail('Its marker isn’t on the map.')
  if (via === 'greatPyramid') {
    // 08.040: its area and every adjacent area.
    for (const a of [at, ...ix(ctx).neighbours.get(at)!]) if (areasOf(ctx, e.id).includes(a)) g.areas[a].disordered = false
    power(ctx, 'greatPyramid', { text: `The Great Pyramid calms the ${e.name}’ land around ${areaName(ctx, at)}.`, empires: [e.id], areas: [at] })
  } else {
    if (!areasOf(ctx, e.id).includes(area) || !g.areas[area].disordered || !inRangeFrom(ctx, e, at, [area])) fail('The Summer Palace calms one disordered area of yours within Range (08.041).')
    g.areas[area].disordered = false
    power(ctx, 'summerPalace', { text: `The Summer Palace of the ${e.name} calms ${areaName(ctx, area)}.`, empires: [e.id], areas: [area] })
  }
}

// ---------------------------------------------------------------- urbanise

/** The value a city here would reach (08.043-08.044, 08.048 Capitalism, 08.046 Builder one age early; a capital one level higher with the special of c57, c107). */
export function improvedValue(ctx: Ctx, e: Empire, current: number, builder: boolean, area?: AreaId): number {
  const limit = cityLimit(ctx, e, area !== undefined && e.capital === area, builder)
  let v = nextCityValue(current)
  if (hasEffect(ctx, e.id, 'capitalism')) v = nextCityValue(v)
  return Math.min(v, Math.max(limit, current))
}

function buildCity(ctx: Ctx, e: Empire, area: AreaId, builder: boolean): void {
  const st = ctx.g.areas[area]
  const before = st.city
  const after = improvedValue(ctx, e, before, builder, area)
  if (after <= before) fail(`The city in ${areaName(ctx, area)} can’t grow further in age ${ageOfEmpire(e)} (08.044).`)
  st.city = after
  if (!before) immediateGlory(ctx, e, 'buildCity')
  // 08.045: with no capital, the first city built becomes the capital.
  if (!e.capital) {
    e.capital = area
    st.capitalOf = e.id
  }
  chronicle(ctx, { kind: before ? 'cityGrows' : 'cityFounded', text: before ? `The ${e.name} enlarge their city in ${areaName(ctx, area)} (${before} → ${after}).` : `The ${e.name} found a city in ${areaName(ctx, area)}.`, empires: [e.id], areas: [area], data: { before, after } })
}

function urbanisable(ctx: Ctx, e: Empire, area: AreaId): void {
  const st = ctx.g.areas[area]
  if (!landAreasOf(ctx, e.id).includes(area)) fail(`${areaName(ctx, area)} isn’t a land area of the ${e.name}.`)
  if (st.disordered) fail(`${areaName(ctx, area)} is disordered (08.042).`)
}

/** Whether a land area counts as fertile when the empire urbanises, so it may be one of two (08.042): by its age (forest from age 6), or by a special that treats some terrain (or every land area) as fertile. */
export function fertileToUrbanise(ctx: Ctx, e: Empire, area: AreaId): boolean {
  const asFertile = specialsOf(ctx, e).urbaniseFertile
  const t = effectiveTerrain(ix(ctx).area.get(area)!.terrain!, ageOfEmpire(e), ctx.g.climateCollapsed)
  return t === 'fertile' || asFertile === 'all' || Boolean(asFertile?.includes(t))
}

export function urbanise(ctx: Ctx, player: PlayerId, areas: AreaId[]): void {
  const { step, e } = enter(ctx, player, 'urbanise')
  if (isBarbarian(ctx, e)) fail('Barbarians don’t build cities (08.042).')
  once(step, 'urbanise', 'The empire has already urbanised this Civilise.')
  if (new Set(areas).size !== areas.length) fail('One city per area (08.042).')
  const ok = (areas.length === 1) || (areas.length === 2 && areas.every((a) => fertileToUrbanise(ctx, e, a)))
  if (!ok) fail('Urbanise either 2 fertile areas or 1 other land area (08.042).')
  for (const a of areas) {
    urbanisable(ctx, e, a)
    // The Builder may work first (rules version 68, AMBIG-340).
    if (ctx.g.oneCityStep && step.urbanised.includes(a)) fail(`The city in ${areaName(ctx, a)} was already built or improved this action (08.046).`)
  }
  for (const a of areas) {
    buildCity(ctx, e, a, false)
    step.urbanised.push(a)
  }
  // 08.045: with no capital, a city it controls becomes one.
  ensureCapital(ctx, e)
}

function ensureCapital(ctx: Ctx, e: Empire): void {
  if (e.capital) return
  const best = landAreasOf(ctx, e.id).filter((a) => ctx.g.areas[a].city > 0).sort((a, b) => ctx.g.areas[b].city - ctx.g.areas[a].city)[0]
  if (!best) return
  e.capital = best
  ctx.g.areas[best].capitalOf = e.id
  chronicle(ctx, { kind: 'capitalMoved', text: `${areaName(ctx, best)} becomes the capital of the ${e.name}.`, empires: [e.id], areas: [best] })
  say(ctx, `${areaName(ctx, best)} becomes the capital of the ${e.name} (08.045).`)
}

/**
 * The Builder who can still build in an area this Civilise. From rules version
 * 56 one Builder works in an area however many are there (08.029), and
 * Alexander "may build his city in an adjacent area" (c15's leader box).
 */
export function builderFor(ctx: Ctx, e: Empire, area: AreaId, what: 'fort' | 'city', used: string[]): Leader | undefined {
  const g = ctx.g
  const free = (l: Leader) => l.types.includes('builder') && !used.includes(`builder:${l.id}`)
  const golden = goldenBuilder(ctx, e.id)
  const here = [...leadersIn(ctx, area, e.id), ...(golden?.area === area ? [golden] : [])]
  if (!g.printedSpecials) return here.find(free)
  const working = here.some((l) => used.includes(`builder:${l.id}`)) ? undefined : here.find(free)
  if (working || what === 'fort') return working
  return leadersOf(ctx, e.id).find((l) => l.named && l.name === 'Alexander' && free(l) && ix(ctx).neighbours.get(area)?.includes(l.area))
}

export function builder(ctx: Ctx, player: PlayerId, area: AreaId, what: 'fort' | 'city'): void {
  const g = ctx.g
  const { step, e } = enter(ctx, player, 'urbanise')
  const b = builderFor(ctx, e, area, what, step.used)
  if (!b) fail(`No unused Builder of the ${e.name} in ${areaName(ctx, area)} (08.046).`)
  urbanisable(ctx, e, area)
  if (what === 'fort') {
    if (g.areas[area].fort) fail('There is already a fort there.')
    g.areas[area].fort = true
    power(ctx, 'builder', { text: `${b.name}, a Builder of the ${e.name}, raises a fort in ${areaName(ctx, area)}.`, empires: [e.id], areas: [area], data: { leader: b.name, what: 'fort' } })
  } else {
    if (step.urbanised.includes(area)) fail('That city was already built or improved this action (08.046).')
    const before = g.areas[area].city
    buildCity(ctx, e, area, true)
    power(ctx, 'builder', { text: `${b.name}, a Builder of the ${e.name}, ${before ? `enlarges the city in ${areaName(ctx, area)} (${before} → ${g.areas[area].city})` : `founds a city in ${areaName(ctx, area)}`}.`, empires: [e.id], areas: [area], data: { leader: b.name, what: 'city', before, after: g.areas[area].city } })
    step.urbanised.push(area)
    ensureCapital(ctx, e)
  }
  step.used.push(`builder:${b.id}`)
}

// ---------------------------------------------------------------- temples (option 12)

export function buildTemple(ctx: Ctx, player: PlayerId, area: AreaId, religion: Religion): void {
  const g = ctx.g
  const { step, e } = enter(ctx, player, 'temples')
  if (!ctx.opts.deusVult) fail('Temples are Option 12 (Deus Vult!).')
  if (!religionsOf(e).includes(religion)) fail(`The ${e.name} don’t follow ${religion}.`)
  if (!landAreasOf(ctx, e.id).includes(area)) fail('Build a temple in one of the empire’s land areas.')
  if (g.areas[area].temple) fail('Only one temple per area (08.047).')
  const built = step.used.filter((u) => u === 'temple').length
  const religiousLeader = leadersOf(ctx, e.id).some((l) => l.types.includes('religious') && l.area !== area)
  const extra = actionEffect(ctx, e, 'kingIsDead') ? 1 : 0
  // The second is for the area of a Religious leader (option 12: "you may then build a second temple there"), whichever is built first.
  if (g.printedSpecials) {
    const led = (a: AreaId) => hasLeaderIn(ctx, e.id, 'religious', a)
    const areas = [area, ...step.used.filter((u) => u.startsWith('temple:')).map((u) => u.slice('temple:'.length))]
    if (areas.length > (areas.some(led) ? 2 : 1) + extra) fail(`The ${e.name} may build one temple this Civilise, and a second only where they have a Religious leader (08.047).`)
  } else if (built >= 1 + (religiousLeader ? 1 : 0) + extra) fail(`The ${e.name} may build ${religiousLeader ? 'two temples (a Religious leader elsewhere)' : 'one temple'} this Civilise (08.047).`)
  step.used.push('temple', ...(g.printedSpecials ? [`temple:${area}`] : []))
  g.areas[area].temple = { religion, empireId: e.id }
  chronicle(ctx, { kind: 'temple', text: `The ${e.name} raise a temple of ${religion} in ${areaName(ctx, area)}.`, empires: [e.id], areas: [area], data: { religion } })
  for (const n of ix(ctx).neighbours.get(area)!) {
    const t = g.areas[n]?.temple
    if (t && t.religion !== religion && areasOf(ctx, e.id).includes(n)) disorder(ctx, n, 'a rival temple next door')
  }
}

export function destroyTemple(ctx: Ctx, player: PlayerId, area: AreaId): void {
  const g = ctx.g
  const { step, e } = enter(ctx, player, 'temples')
  if (!ctx.opts.deusVult) fail('Temples are Option 12 (Deus Vult!).')
  const t = g.areas[area]?.temple
  if (!t || !areasOf(ctx, e.id).includes(area)) fail('Destroy a temple in one of the empire’s areas.')
  const done = step.used.filter((u) => u === 'destroyTemple').length
  if (done >= 1 + (actionEffect(ctx, e, 'kingIsDead') ? 1 : 0) + (hasLeaderIn(ctx, e.id, 'religious', area) && done >= 1 ? 1 : 0)) fail('Only one temple may be destroyed (a second needs a Religious leader there, 08.047).')
  step.used.push('destroyTemple')
  razeTemple(ctx, e, area)
}

/** An empire destroys a temple of its own, in Civilise or as it takes the area: the area falls into disorder, and so does each area of it next door with a temple of that religion. */
export function razeTemple(ctx: Ctx, e: Empire, area: AreaId): void {
  const g = ctx.g
  const t = g.areas[area].temple
  if (!t) return
  g.areas[area].temple = null
  chronicle(ctx, { kind: 'templeDestroyed', text: `The ${e.name} tear down the temple of ${t.religion} in ${areaName(ctx, area)}.`, empires: [e.id], areas: [area], data: { religion: t.religion } })
  disorder(ctx, area, 'temple destroyed')
  for (const n of ix(ctx).neighbours.get(area)!) {
    const other = g.areas[n]?.temple
    if (other && other.religion === t.religion && areasOf(ctx, e.id).includes(n)) disorder(ctx, n, 'outrage at a destroyed temple')
  }
}

// ---------------------------------------------------------------- homeland, end

export function setHomeland(ctx: Ctx, player: PlayerId): void {
  const { step, e } = enter(ctx, player, 'homeland')
  if (!e.capital || !e.homeland || e.capital === e.homeland || !areasOf(ctx, e.id).includes(e.homeland)) fail('The capital can become the homeland only while the empire controls its homeland elsewhere (08.049).')
  once(step, 'homeland', 'Already done.')
  e.homeland = e.capital
  chronicle(ctx, { kind: 'homeland', text: `The ${e.name} make ${areaName(ctx, e.capital)} their new homeland.`, empires: [e.id], areas: [e.capital] })
}

export function endCivilise(ctx: Ctx, player: PlayerId): void {
  const step = ctx.g.step
  if (step.kind !== 'civilise' || step.player !== player) fail('You are not civilising.')
  if (step.drawnLeader) fail('Keep or return the leader you drew first.')
  // Gods' Favourite (c108): back to the Destiny it came from, to fill the hand.
  if (step.favour) {
    ctx.g.step = { kind: 'destiny', marker: step.favour.marker, player, limit: step.favour.limit, extra: step.favour.extra }
    return
  }
  finishMarker(ctx, ctx.g.markers.find((m) => m.id === step.marker)!)
}

/**
 * Reform the Army (c146, rules version 9): replace up to 5 of the empire's
 * units, at no cost, with units from its pool it may build where they stand
 * (a ship only at sea or in a port, a land unit only on land).
 */
export function reform(ctx: Ctx, player: PlayerId, unitIds: string[], toType: string): void {
  const g = ctx.g
  const { step, e } = enter(ctx, player, 'cards')
  if (!actionEffect(ctx, e, 'reformArmy')) fail('Reform the Army isn’t in play for this empire.')
  const done = step.used.filter((u) => u === 'reform').length
  if (!Array.isArray(unitIds) || !unitIds.length || done + unitIds.length > 5) fail(`Reform the Army replaces at most 5 units (${5 - done} left).`)
  const to = UNIT_TYPE[toType]
  if (!to || ['elephant', 'nuke', 'starwars'].includes(to.cls)) fail('Choose a unit type from the empire’s pool.')
  const problem = mayBuildType(ctx, e, to)
  if (problem) fail(problem)
  const sameLine = unitIds.filter((id) => g.units[id] && unitType(g.units[id].type).line === to.line).length
  if (poolLeft(ctx, e, to.line) + sameLine < unitIds.length) fail(`Not enough ${to.name} counters left in the pool.`)
  for (const id of unitIds) {
    const u = g.units[id]
    if (!u || u.empireId !== e.id) fail('Reform only this empire’s units.')
    if (u.type === toType) fail(`That unit already is a ${to.name}.`)
    const where = buildAreaProblem(ctx, e, to, u.area, [u.area])
    if (where) fail(`${to.name} in ${areaName(ctx, u.area)}: ${where}`)
    if (u.aboard || Object.values(g.units).some((x) => x.aboard === u.id)) fail('Units carried at sea, or carrying others, can’t be reformed.')
  }
  for (const id of unitIds) {
    g.units[id].type = toType
    step.used.push('reform')
  }
  chronicleRearmed(ctx, e, unitIds, to.name, 'reform')
  say(ctx, `The ${e.name} reform ${unitIds.length} unit${unitIds.length === 1 ? '' : 's'} as ${to.name} (Reform the Army).`)
}

/** Units modernised or reformed, as a chronicle event (`rearmed`; Lior, 11 Dec 2026: every rules version). */
function chronicleRearmed(ctx: Ctx, e: Empire, unitIds: string[], to: string, how: 'modernise' | 'reform'): void {
  const areas = [...new Set(unitIds.map((id) => ctx.g.units[id]?.area).filter(Boolean))] as AreaId[]
  const n = unitIds.length
  chronicle(ctx, { kind: 'rearmed', text: `The ${e.name} ${how === 'modernise' ? 'modernise' : 'reform'} ${n} unit${n === 1 ? '' : 's'} as ${to.toLowerCase()}${n === 1 ? '' : 's'}${areas.length ? ` in ${areas.map((a) => areaName(ctx, a)).join(', ')}` : ''}.`, empires: [e.id], areas, data: { how, to, count: n, unitIds } })
}

export function describeStage(n: number): string {
  return STAGES[n] ?? 'done'
}


/** An artefact that waited for reactions (rules version 12): played if it still stands, else its card is discarded unplayed (Strange Omen). */
export function artefactAfterReaction(ctx: Ctx, base: ReactionPlay, stands: boolean): void {
  if (!stands) {
    ctx.g.discard.push(base.cardId)
    return
  }
  ctx.g.players[base.player].hand.push(base.cardId)
  const a = base.artefact!
  playArtefact(ctx, base.player, base.cardId, a.empireId, a.area, a.secondEmpireId, a.secondArea, 'stands')
}
