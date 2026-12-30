// The questions artefacts ask (option 16, from rules version 46,
// `GameData.printedArtefacts`, RULES.md AMBIG-55): where the living rules leave
// something to a player that isn't the one acting, or that comes up in the
// middle of an action.
//
// Each question is an `ArtefactChoice` in `GameData.choices`, answered in order
// by its player with ANSWER_ARTEFACT; meanwhile nobody can do anything else
// (rules.ts). A question with no answer left (its empire is gone) falls away,
// and one with a single answer is never asked. What was interrupted carries on
// once the last is answered (`GameData.choiceThen`), except what a question
// itself holds up: a Production (climate) and an event (censure).

import { ARTEFACT_BY_ID, RELIGION_ARTEFACT } from '../data/artefacts.ts'
import { CE_ID_BASE } from '../data/cards/ce/index.ts'
import { cardById } from '../data/cards/index.ts'
import type { AreaId, ArtefactChoice, Empire, EmpireId, PlayerId, ReactionPlay } from '../types.ts'
import { adoptConfucianism, razeTemple, religionRoom, unrestAreas } from './civilise.ts'
import { setCoast } from './coasts.ts'
import { areaName, chronicle, fail, list, playerName, playerOrder, power, say, type Ctx } from './context.ts'
import { resumeCensuredEvent } from './events.ts'
import { isLand, isWater } from './map.ts'
import { endMovement } from './manoeuvre.ts'
import { beginProduction } from './production.ts'
import { addGlory, ageOfEmpire, areasInRange, controller, disorder, immuneToReligion, ix, landAreasOf, religionsOf, removeLoneLeaders, unitsIn, unitsOf, UNIT_TYPE } from './query.ts'
import { finishMarker } from './turn.ts'

export interface ChoiceOption {
  id: string
  label: string
  /** The answer is an area: the table shows it on the map. */
  area?: AreaId
}

/** Whether the printed artefact effects are in force. */
export function printedArtefacts(ctx: Ctx): boolean {
  return Boolean(ctx.g.printedArtefacts && ctx.opts.artefactEffects)
}

// ---------------------------------------------------------------- the answers

/** What the player may answer; none = the question has become pointless. */
export function choiceOptions(ctx: Ctx, c: ArtefactChoice): ChoiceOption[] {
  const g = ctx.g
  const e = c.empireId ? g.empires[c.empireId] : undefined
  if (c.kind !== 'censure' && !e) return []
  const area = (a: AreaId): ChoiceOption => ({ id: a, label: areaName(ctx, a), area: a })
  switch (c.kind) {
    case 'confucianism': {
      if (controller(ctx, c.area) !== e!.id) return []
      const adopt = confucianWays(ctx, e!).flatMap((w) => (w ? swapOptions(ctx, e!, w) : [{ id: 'adopt', label: 'Adopt Confucianism' }]))
      return [...adopt, { id: 'no', label: `Don’t: ${areaName(ctx, c.area)} is disordered` }]
    }
    case 'buddhism': {
      const areas = wrathAreas(ctx, e!, g.empires[c.against])
      return areas.length ? [...areas.map(area), { id: 'none', label: 'Leave them in peace' }] : []
    }
    case 'penance':
      return penanceAreas(ctx, e!).map(area)
    case 'monument':
      if (controller(ctx, c.area) !== e!.id || !g.areas[c.area].artefacts.some((mk) => mk.id === c.artefact)) return []
      return [
        { id: 'keep', label: 'Keep it' },
        { id: 'destroy', label: 'Destroy it' },
      ]
    case 'sack':
      return controller(ctx, c.area) === e!.id && g.areas[c.area].city > 0 ? [{ id: 'keep', label: 'Keep the city' }, { id: 'destroy', label: 'Destroy it' }] : []
    case 'temple':
      if (controller(ctx, c.area) !== e!.id || !g.areas[c.area].temple) return []
      return [
        { id: 'keep', label: 'Keep it' },
        { id: 'destroy', label: `Destroy it: disorder in ${list(templeUnrest(ctx, e!, c.area).map((a) => areaName(ctx, a)))}` },
      ]
    case 'climate':
      return [
        { id: 'halve', label: 'Halve the income' },
        { id: 'full', label: 'Take it all' },
      ]
    case 'censure':
      if (c.ask === 'call') return [{ id: 'call', label: 'Call a vote' }, { id: 'let', label: 'Let it be' }]
      if (c.ask === 'vote') return [{ id: 'yes', label: 'Censure them' }, { id: 'no', label: 'Vote against' }]
      return [
        { id: 'accept', label: c.event ? `Accept: ${cardById(c.event.cardId).event.name} has no effect` : 'Accept: the units go back' },
        { id: 'refuse', label: `Refuse and lose ${censurePrice(ctx, c)} glory` },
      ]
  }
}

/** What stands if the player doesn't answer: they left the game, or a bot plays them. */
export function defaultAnswer(ctx: Ctx, c: ArtefactChoice): string {
  if (c.kind === 'penance') return choiceOptions(ctx, c)[0]?.id ?? ''
  if (c.kind === 'censure') return { call: 'let', vote: 'no', accept: 'refuse' }[c.ask]
  return { confucianism: 'no', buddhism: 'none', monument: 'keep', temple: 'keep', climate: 'full', sack: 'keep' }[c.kind]
}

/** ANSWER_ARTEFACT. */
export function answerArtefact(ctx: Ctx, player: PlayerId, pick: string): void {
  const c = ctx.g.choices?.[0]
  if (!c) fail('There is no such question now.')
  if (c.player !== player) fail(`Waiting for ${playerName(ctx, c.player)} to answer.`)
  if (!choiceOptions(ctx, c).some((o) => o.id === pick)) fail('That is not one of the answers.')
  carryOut(ctx, c, pick)
  settleChoices(ctx)
}

function done(ctx: Ctx, c: ArtefactChoice): void {
  const left = (ctx.g.choices ?? []).filter((x) => x !== c)
  if (left.length) ctx.g.choices = left
  else delete ctx.g.choices
}

function carryOut(ctx: Ctx, c: ArtefactChoice, pick: string): void {
  const g = ctx.g
  if (c.kind === 'censure') return censureAnswer(ctx, c, pick)
  done(ctx, c)
  const e = g.empires[c.empireId]
  if (!e) return
  switch (c.kind) {
    case 'confucianism':
      if (pick === 'no') disorder(ctx, c.area, 'Confucian unrest')
      else {
        const [instead, card] = pick.split(':')
        adoptConfucianism(ctx, e, pick === 'adopt' ? null : instead, card ? Number(card) : undefined)
      }
      return
    case 'buddhism':
      if (pick === 'none') say(ctx, `The Buddhists of the ${e.name} leave the ${g.empires[c.against]?.name ?? 'conquerors'} in peace.`)
      else disorder(ctx, pick, 'Buddhist resistance')
      return
    case 'penance':
      disorder(ctx, pick, 'Christian penance for lost lands')
      return
    case 'monument': {
      if (pick === 'keep') return say(ctx, `The ${e.name} keep ${ARTEFACT_BY_ID[c.artefact].name} in ${areaName(ctx, c.area)}.`)
      const st = g.areas[c.area]
      st.artefacts = st.artefacts.filter((mk) => mk.id !== c.artefact)
      chronicle(ctx, { kind: 'artefactLost', text: `The ${e.name} destroy ${ARTEFACT_BY_ID[c.artefact].name} in ${areaName(ctx, c.area)}.`, players: [e.owner], empires: [e.id], areas: [c.area], data: { artefact: c.artefact } })
      return
    }
    case 'sack':
      if (pick === 'keep') return say(ctx, `The ${e.name} spare the city in ${areaName(ctx, c.area)}.`)
      g.areas[c.area].city = 0
      chronicle(ctx, { kind: 'citySacked', text: `The ${e.name} destroy the city in ${areaName(ctx, c.area)}.`, players: [e.owner], empires: [e.id], areas: [c.area] })
      return
    case 'temple':
      if (pick === 'destroy') razeTemple(ctx, e, c.area)
      return
    case 'climate': {
      const marker = g.markers.find((mk) => mk.id === c.marker)
      if (marker) beginProduction(ctx, marker, e, pick === 'halve')
    }
  }
}

// ---------------------------------------------------------------- asking

/** Ask a question, unless it has no answer (nothing happens) or only one (it happens). */
export function askArtefact(ctx: Ctx, c: ArtefactChoice): void {
  const options = choiceOptions(ctx, c)
  if (!options.length) return
  ctx.g.choices = [...(ctx.g.choices ?? []), c]
  if (options.length === 1) carryOut(ctx, c, options[0].id)
}

/** Drops questions that have no answer left and carries on with what waited for the last of them. Run after every answer, and when a player leaves. */
export function settleChoices(ctx: Ctx): void {
  const g = ctx.g
  for (let c = g.choices?.[0]; c; c = g.choices?.[0]) {
    const options = choiceOptions(ctx, c)
    if (options.length > 1) return
    if (options.length) carryOut(ctx, c, options[0].id)
    else done(ctx, c)
  }
  const then = g.choiceThen
  if (!then) return
  delete g.choiceThen
  const marker = g.markers.find((mk) => mk.id === then.marker)
  if (then.kind === 'finish') return marker && finishMarker(ctx, marker)
  if (g.step.kind === 'move' && g.step.marker === then.marker) endMovement(ctx, g.step.player)
}

/**
 * A question whose answers went with the end of an action falls away. An empire took Egypt from the last but one empire of Judaism: the Great Temple there was
 * discarded with that empire, the question whether to keep it stayed, and nobody could answer or do anything else (30 Dec 2026). A game never went on from
 * there, so this needs no rules version.
 */
export function dropPointlessChoices(ctx: Ctx): void {
  const c = ctx.g.choices?.[0]
  if (c && !choiceOptions(ctx, c).length) settleChoices(ctx)
}

/** Whether questions are open that `then` must wait for; if so, it carries on after them. */
export function waitForAnswers(ctx: Ctx, then: NonNullable<Ctx['g']['choiceThen']>): boolean {
  if (!ctx.g.choices?.length) return false
  ctx.g.choiceThen = then
  return true
}

/** Answers one question put to a player who leaves the game. Returns whether there was one. */
export function answerForLeaver(ctx: Ctx, player: PlayerId): boolean {
  const c = ctx.g.choices?.find((x) => x.player === player || (x.kind === 'censure' && (x.mover === player || x.waiting.includes(player))))
  if (!c) return false
  if (c.kind === 'censure' && c.mover === player) {
    // Nobody is left to censure: an event of theirs has no effect.
    done(ctx, c)
    if (c.event) resumeCensuredEvent(ctx, c.event, true)
  } else if (c.kind === 'censure' && c.ask === 'vote') {
    // The others' votes decide.
    c.waiting = c.waiting.filter((p) => p !== player)
    nextVoter(ctx, c)
  } else carryOut(ctx, c, defaultAnswer(ctx, c))
  settleChoices(ctx)
  return true
}

// ---------------------------------------------------------------- religions

/** How the empire could take up Confucianism at once: with it alone (null), or in place of one of its religions. Empty when it can't. */
function confucianWays(ctx: Ctx, e: Empire): (string | null)[] {
  const def = ARTEFACT_BY_ID.confucianism
  if (religionsOf(e).includes('confucianism') || (def.ages && !def.ages.includes(ageOfEmpire(e))) || (ctx.opts.deusVult && e.renouncedReligions.includes('confucianism'))) return []
  return religionRoom(ctx, e) ? [null] : religionsOf(e).map((r) => RELIGION_ARTEFACT[r])
}

/** Taking up Confucianism in place of a religion: with the unrest of giving that up, or without if its player plays that religion's artefact card (`<religion>:<card>`; both from rules version 48). */
function swapOptions(ctx: Ctx, e: Empire, religion: string): ChoiceOption[] {
  const label = `Adopt it instead of ${ARTEFACT_BY_ID[religion].name}`
  if (!ctx.g.swapUnrest) return [{ id: religion, label }]
  const areas = unrestAreas(ctx, e, religion)
  const cards = ctx.g.players[e.owner].hand.filter((c) => cardById(c).artefact === religion)
  return [
    { id: religion, label: `${label}: ${areas.length ? `unrest in ${list(areas.map((a) => areaName(ctx, a)))}` : 'no area to disorder'}` },
    // With nothing to disorder the card still keeps the religion's glory under Deus Vult!.
    ...(areas.length || ctx.opts.deusVult ? cards.map((c) => ({ id: `${religion}:${c}`, label: `${label}, playing ${cardById(c).event.name}: no unrest` })) : []),
  ]
}

/** 06.068: an empire that takes a Confucian area adopts Confucianism at once or has the area disordered; the same if it is Confucian already. */
export function confucianConquest(ctx: Ctx, winner: Empire, area: AreaId): void {
  if (immuneToReligion(ctx, winner.id)) return
  if (!confucianWays(ctx, winner).length) return void disorder(ctx, area, 'Confucian unrest')
  askArtefact(ctx, { kind: 'confucianism', player: winner.owner, empireId: winner.id, area })
}

/** The areas of an empire a Buddhist one it wronged may disorder: those within the Buddhists' Range. */
function wrathAreas(ctx: Ctx, buddhist: Empire, against: Empire | undefined): AreaId[] {
  if (!against || immuneToReligion(ctx, against.id)) return []
  const reach = areasInRange(ctx, buddhist)
  return landAreasOf(ctx, against.id).filter((a) => !ctx.g.areas[a].disordered && reach.has(a))
}

/** 06.066: land taken from a Buddhist empire in a Manoeuvre; it may answer once, at the end of the action. */
export function wrongBuddhists(ctx: Ctx, marker: string, buddhist: EmpireId): void {
  const g = ctx.g
  const before = g.buddhistsWronged?.marker === marker ? g.buddhistsWronged.empires : []
  if (!before.includes(buddhist)) g.buddhistsWronged = { marker, empires: [...before, buddhist] }
}

/** The end of a Manoeuvre: each Buddhist empire that lost land to it may disorder one of its areas. */
export function buddhistsAnswer(ctx: Ctx, marker: string, against: EmpireId): void {
  const wronged = ctx.g.buddhistsWronged
  delete ctx.g.buddhistsWronged
  if (wronged?.marker !== marker) return
  for (const id of wronged.empires) {
    const e = ctx.g.empires[id]
    if (e) askArtefact(ctx, { kind: 'buddhism', player: e.owner, empireId: id, against })
  }
}

/** 06.067: where a Christian empire's penance falls: its capital, else a city, else any area; only undisordered land. */
function penanceAreas(ctx: Ctx, e: Empire): AreaId[] {
  const calm = landAreasOf(ctx, e.id).filter((a) => !ctx.g.areas[a].disordered)
  if (e.capital && calm.includes(e.capital)) return [e.capital]
  const cities = calm.filter((a) => ctx.g.areas[a].city > 0)
  return cities.length ? cities : calm
}

// ---------------------------------------------------------------- temples (option 12)

/** Where destroying the temple in an area brings disorder: there, and next door where the empire has a temple of that religion. */
function templeUnrest(ctx: Ctx, e: Empire, area: AreaId): AreaId[] {
  const religion = ctx.g.areas[area].temple?.religion
  return [area, ...(ix(ctx).neighbours.get(area) ?? []).filter((n) => controller(ctx, n) === e.id && ctx.g.areas[n]?.temple?.religion === religion)]
}

/** 06.065: an empire that has just taken an area with a temple may destroy it (rules version 59). Asked once in an action. */
export function askAboutTemple(ctx: Ctx, marker: string, e: Empire, area: AreaId): void {
  const g = ctx.g
  if (!g.printedDisorder || !ctx.opts.deusVult || !g.areas[area].temple) return
  const asked = g.templesAsked?.marker === marker ? g.templesAsked.areas : []
  if (asked.includes(area)) return
  g.templesAsked = { marker, areas: [...asked, area] }
  askArtefact(ctx, { kind: 'temple', player: e.owner, empireId: e.id, area })
}

/** The end of movement: the same for vacant land it took without a battle. Returns whether the movement waits for an answer. */
export function askAboutTemples(ctx: Ctx, marker: string, e: Empire): boolean {
  const step = ctx.g.step
  if (step.kind !== 'move' || !ctx.g.printedDisorder) return false
  for (const a of landAreasOf(ctx, e.id)) if (!step.startControl.includes(a)) askAboutTemple(ctx, marker, e, a)
  return waitForAnswers(ctx, { kind: 'movementEnds', marker })
}

// ---------------------------------------------------------------- the United Nations

type Censure = Extract<ArtefactChoice, { kind: 'censure' }>

/** The events the United Nations may censure: New Dynasty (c1), Shooting Star (c37), Uprising (c45, c65) and Urban Riots (c59). */
const CENSURED_EVENTS = new Set([1, 37, 45, 59, 65].map((n) => CE_ID_BASE + n))

/** Whether the United Nations might be asked about this event of the player's: a plan sends it rather than going on past it. */
export function mayBeCensured(g: { printedArtefacts?: boolean; unitedNations?: EmpireId | null; empires?: Record<EmpireId, Empire> }, player: PlayerId, cardId: number): boolean {
  const un = g.printedArtefacts && g.unitedNations ? g.empires?.[g.unitedNations] : undefined
  return Boolean(un && un.owner !== player && CENSURED_EVENTS.has(cardId))
}

/** The player who may call a vote on `mover` in this action, or null: another player's empire has the United Nations, and nobody was asked yet this action. */
function mayCall(ctx: Ctx, mover: PlayerId, marker: string): PlayerId | null {
  const g = ctx.g
  const un = printedArtefacts(ctx) && g.unitedNations ? g.empires[g.unitedNations] : undefined
  return un && un.owner !== mover && g.censure?.marker !== marker ? un.owner : null
}

/** Whether the player has taken a censure in this action: no more of its units may end in another empire's area, and it plays none of the events. */
export function censuredNow(ctx: Ctx, player: PlayerId, marker: string | null): boolean {
  const c = ctx.g.censure
  return Boolean(c?.accepted && c.marker === marker && c.player === player)
}

/** The units of the empire that ended a move of this pass in another empire's area. */
function trespassers(ctx: Ctx, e: Empire): string[] {
  const from = ctx.g.leftFrom ?? {}
  return unitsOf(ctx, e.id).filter((u) => from[u.id] !== undefined && othersArea(ctx, e, u.area)).map((u) => u.id)
}

/** Whether another empire controls the area. */
export function othersArea(ctx: Ctx, e: Empire, area: AreaId): boolean {
  const c = controller(ctx, area)
  return c !== null && c !== 'kingdom' && c !== e.id
}

/** The end of movement: whether the United Nations are asked about units in another empire's area. */
export function censureMovement(ctx: Ctx, marker: string, e: Empire): boolean {
  const caller = mayCall(ctx, e.owner, marker)
  if (!caller || !trespassers(ctx, e).length) return false
  ctx.g.censure = { marker, player: e.owner, accepted: false }
  askArtefact(ctx, { kind: 'censure', player: caller, empireId: e.id, mover: e.owner, marker, ask: 'call', waiting: [], voted: [] })
  return waitForAnswers(ctx, { kind: 'movementEnds', marker })
}

/** An event being played: whether the United Nations are asked about it first. */
export function censureEvent(ctx: Ctx, play: ReactionPlay): boolean {
  if (!CENSURED_EVENTS.has(play.cardId) || !play.marker) return false
  const caller = mayCall(ctx, play.player, play.marker)
  if (!caller) return false
  ctx.g.censure = { marker: play.marker, player: play.player, accepted: false }
  const own = play.acting && ctx.g.empires[play.acting]?.owner === play.player ? play.acting : null
  askArtefact(ctx, { kind: 'censure', player: caller, empireId: own, mover: play.player, marker: play.marker, ask: 'call', waiting: [], voted: [], event: play })
  return true
}

/** Refuses an event of the censured kind for the rest of an action whose player took a censure. */
export function refuseCensuredEvent(ctx: Ctx, player: PlayerId, cardId: number, marker: string | null): void {
  if (CENSURED_EVENTS.has(cardId) && censuredNow(ctx, player, marker)) fail(`${cardById(cardId).event.name} can’t be played: you accepted the United Nations’ censure for this action.`)
}

/** What refusing costs: 1 glory for each voter, 2 with fewer than 4 players. */
function censurePrice(ctx: Ctx, c: Censure): number {
  return c.voted.length * (ctx.seats.length < 4 ? 2 : 1)
}

function nextVoter(ctx: Ctx, c: Censure): void {
  if (c.waiting.length) {
    c.player = c.waiting[0]
    return
  }
  c.ask = 'accept'
  c.player = c.mover
  chronicle(ctx, { kind: 'censure', text: `The United Nations censure ${c.empireId ? `the ${ctx.g.empires[c.empireId]?.name}` : playerName(ctx, c.mover)}.`, players: [...c.voted, c.mover], empires: c.empireId ? [c.empireId] : undefined })
}

function censureAnswer(ctx: Ctx, c: Censure, pick: string): void {
  const g = ctx.g
  if (pick === 'call') {
    c.voted = [c.player]
    c.waiting = playerOrder(ctx).filter((p) => p !== c.player && p !== c.mover)
    c.ask = 'vote'
    say(ctx, `${playerName(ctx, c.player)} calls a vote of the United Nations.`)
    return nextVoter(ctx, c)
  }
  if (pick === 'yes') {
    say(ctx, `${playerName(ctx, c.player)} votes for the censure.`)
    c.voted.push(c.player)
    c.waiting = c.waiting.slice(1)
    return nextVoter(ctx, c)
  }
  done(ctx, c)
  const mover = c.empireId ? g.empires[c.empireId] : undefined
  if (pick === 'no') {
    say(ctx, `${playerName(ctx, c.player)} votes against the censure: it fails.`)
    const un = g.unitedNations ? g.empires[g.unitedNations] : undefined
    if (un) addGlory(ctx, un.owner, -1, 'a failed vote of the United Nations', un)
  } else if (pick === 'refuse') addGlory(ctx, c.mover, -censurePrice(ctx, c), 'refusing the United Nations’ censure', mover)
  else if (pick === 'accept') {
    g.censure = { marker: c.marker, player: c.mover, accepted: true }
    say(ctx, `${playerName(ctx, c.mover)} accepts the censure.`)
    if (!c.event && mover) sendBack(ctx, mover)
  }
  if (c.event) resumeCensuredEvent(ctx, c.event, pick === 'accept')
}

/** The censure is accepted: every unit in another empire's area goes back to the last area of its own empire it left, and so do the leaders that came along. */
function sendBack(ctx: Ctx, e: Empire): void {
  const g = ctx.g
  const from = g.leftFrom ?? {}
  const m = ix(ctx)
  const out = trespassers(ctx, e)
  const lands = new Set(out.map((id) => g.units[id].area))
  const back = new Set<AreaId>()
  for (const l of Object.values(g.leaders)) if (l.empireId === e.id && lands.has(l.area) && from[l.id]) l.area = from[l.id]
  for (const id of out) {
    const u = g.units[id]
    u.area = from[id]
    delete u.aboard
    back.add(u.area)
  }
  for (const id of out) {
    const u = g.units[id]
    if (UNIT_TYPE[u.type].cls === 'ship') setCoast(ctx, u, undefined)
    else if (isWater(m, u.area)) {
      const ship = unitsIn(ctx, u.area, e.id).find((s) => UNIT_TYPE[s.type].cls === 'ship' && !unitsIn(ctx, u.area, e.id).some((x) => x.aboard === s.id))
      if (ship) u.aboard = ship.id
    }
  }
  for (const a of back) if (!g.areas[a].heldBy) g.areas[a].heldBy = e.id
  const step = g.step
  if (step.kind === 'move') {
    const here = (a: AreaId) => unitsIn(ctx, a, e.id).length > 0
    step.invaded = step.invaded.filter(here)
    step.crossed = step.crossed.filter(here)
  }
  removeLoneLeaders(ctx)
  power(ctx, 'unitedNations', { text: `The ${e.name} withdraw from ${list([...lands].map((a) => areaName(ctx, a)))} to ${list([...back].map((a) => areaName(ctx, a)))}.`, players: [e.owner], empires: [e.id], areas: [...lands, ...back] })
}

/** Units and leaders about to move along `path` from `from`: remember the last area of their empire each leaves, while the United Nations are in play (rules version 46). */
export function rememberDeparture(ctx: Ctx, e: Empire, ids: string[], path: AreaId[], landOnly: (id: string) => boolean): void {
  const g = ctx.g
  if (!printedArtefacts(ctx) || !g.unitedNations) return
  const m = ix(ctx)
  const own = path.filter((a, i) => i < path.length - 1 && controller(ctx, a) === e.id)
  g.leftFrom = { ...g.leftFrom }
  for (const id of ids) {
    const last = own.findLast((a) => !landOnly(id) || isLand(m, a)) ?? g.leftFrom[id] ?? path[0]
    g.leftFrom[id] = last
  }
}
