// 1. Start empire (03.001-03.022).
//
//   flip (non-empire marker) → START_EMPIRE (card, counter set) → set-up:
//   progress marker, money, convert, build initial units (BUILD into start
//   areas, SETUP_LEADER for a named leader, BUILD_FORT to fortify) →
//   END_ACTION → conflicts in start areas → capital (SETUP_CAPITAL when
//   there's a choice) → free forts → special manoeuvres → done.

import { ARTEFACT_BY_ID, ARTEFACTS } from '../data/artefacts.ts'
import { cardById } from '../data/cards/index.ts'
import { ageOf, firstLevelOf, FORT_COST } from '../data/progress.ts'
import { COLOURS, counterSetId, parseCounterSet, SHADES, UNIT_TYPES } from '../data/units.ts'
import { CE_ID_BASE } from '../data/cards/ce/index.ts'
import type { ActionMarker, AreaId, Card, ConvertRule, Empire, EmpireId, PlayerId, Religion, StartCondition, Unit, UnitId } from '../types.ts'
import { chronicle, fail, halve, laterDid, newId, playerName, playerOrder, power, say, type Ctx } from './context.ts'
import { involvedInAction, openWindow } from './windows.ts'
import { adoptableAtSetup, adoptAtSetup, cupContents, namedUnavailable, startWithArtefact } from './civilise.ts'
import { LEADER_CUP } from '../data/leaders.ts'
import { startConflicts } from './conflict.ts'
import { startSpecialManoeuvre } from './manoeuvre.ts'
import { buildFort, capitalValue, counterPool } from './production.ts'
import { inRegion, isLand, isOcean, isWater } from './map.ts'
import { addMoney, drawCheck, ageOfEmpire, cardOf, claimSpecialOnce, controller, disorder, distance, gameAge, isBarbarian, ix, leaderNumber, leadersIn, leadersOf, mostAdvancedLevel, presentIn, religionsOf, specialsOf, specialsOfCard, startsOf, takeFromHand, typeProblems, UNIT_TYPE, unitsIn, namedLeadersOf, typesOfNamed } from './query.ts'
import { finishMarker } from './turn.ts'
import { discardEmpire } from './upkeep.ts'

export function beginStart(ctx: Ctx, marker: ActionMarker): void {
  ctx.g.step = { kind: 'startEmpire', marker: marker.id, player: marker.owner }
}

/** The set-up number a card has while the game is in this age: some print another one for an age (rules version 61). */
function setupNumber(ctx: Ctx, side: Card['empire'], age: number): number {
  return (ctx.g.printedStarts ? side.startExtras?.setupByAge?.[age] : undefined) ?? side.setup
}

/**
 * The empires a card may start level with instead of using its set-up number
 * ("-2 or Goths"; rules version 61), and where that puts it. The player
 * chooses, as the rulebook's Byzantine example says.
 */
export function startBeside(ctx: Ctx, card: Card): { empireId: EmpireId; name: string; age: number; level: number }[] {
  const cards = ctx.g.printedStarts ? card.empire.startExtras?.beside ?? [] : []
  return Object.values(ctx.g.empires)
    .filter((x) => cards.includes(x.cardId - CE_ID_BASE))
    .map((x) => ({ empireId: x.id, name: x.name, age: ageOf(x.level), level: x.level }))
}

/** The age a card would start in now, or why it can't start (03.004-03.006, Option 1). `ripple`: Time Ripple (c24) widens the age range by one each way (by default, as played in this Start empire). */
export function startAge(ctx: Ctx, card: Card, ripple = ctx.g.step.kind === 'startEmpire' && Boolean(ctx.g.step.ripple)): { age: number; level: number } | { problem: string } {
  const g = ctx.g
  const e = card.empire
  const m = ix(ctx)
  if (e.startRule) {
    if (!startOptions(ctx, card).length) return { problem: `No area fits where the ${e.name} may start right now.` }
  } else {
    const missing = e.starts.filter((a) => !m.area.has(a))
    if (missing.length || e.starts.length === 0) return { problem: `${e.name}' start areas aren't on this map.` }
  }
  const top = mostAdvancedLevel(ctx)
  if (top === null) {
    const age = Math.min(...e.ages)
    if (!Number.isFinite(age)) return { problem: `${e.name} have no unconditional starting age.` }
    const neverStarted = g.fallen.length === 0
    if (ctx.opts.totalHistory && neverStarted && age !== 1) return { problem: 'The first empire of the game must start in age 1 (Option 1).' }
    const level = firstLevelOf(age) + Math.max(0, setupNumber(ctx, e, age))
    return { age: ageOf(level), level }
  }
  const age = gameAge(ctx)
  const names = Object.values(g.empires).map((x) => x.name)
  const conditional = (e.conditionalAges ?? []).some((c) => c.ages.includes(age) && (c.ifEmpireOnMap ?? []).every((n) => names.includes(n)) && (c.ifEmpireNotOnMap ?? []).every((n) => !names.includes(n)))
  const rippled = ripple && e.ages.some((a) => Math.abs(a - age) === 1)
  const byAreas = byStartAreaAge(ctx, card) && startOptions(ctx, card).length > 0
  // CE "& N if <empire> in play" and "only if <empire> not in play" (rules version 10).
  const sc = g.lateSpecials ? e.startConditions : undefined
  if (sc?.onlyIf && !startConditionHolds(ctx, sc.onlyIf)) return { problem: `${e.name} can't start while ${cardNames(sc.onlyIf.notOnMap ?? [])} ${(sc.onlyIf.notOnMap ?? []).length > 1 ? 'are' : 'is'} on the map.` }
  const printedExtra = (sc?.extra ?? []).some((x) => x.ages.includes(age) && startConditionHolds(ctx, x.when))
  if (!e.ages.includes(age) && !conditional && !printedExtra && !rippled && !byAreas) return { problem: `${e.name} can't start in age ${age} (ages ${e.ages.join(', ')}).` }
  const level = Math.max(1, top + setupNumber(ctx, e, age))
  return { age: ageOf(level), level }
}

/** Whether a CE start condition holds on the map now (`StartCondition`, rules version 10). */
export function startConditionHolds(ctx: Ctx, c: StartCondition): boolean {
  const g = ctx.g
  const onMap = (no: number) => Object.values(g.empires).some((x) => x.cardId === CE_ID_BASE + no)
  if (c.onMap && !c.onMap.every(onMap)) return false
  if (c.notOnMap && c.notOnMap.some(onMap)) return false
  if (c.heldBy) {
    const by = controller(ctx, c.heldBy.area)
    if (!by || by === 'kingdom' || !c.heldBy.cards.some((no) => g.empires[by]?.cardId === CE_ID_BASE + no)) return false
  }
  const vacant = (a: AreaId) => presentIn(ctx, a).length === 0
  const neutral = (a: AreaId) => presentIn(ctx, a).every((x) => x === 'kingdom')
  if (c.areas) {
    const m = ix(ctx)
    const ids = c.areas.ids.filter((a) => m.area.has(a))
    if (!ids.length) return false
    const ok = c.areas.state === 'vacant' ? vacant : c.areas.state === 'neutral' ? neutral : (a: AreaId) => !neutral(a)
    if (!ids.every(ok)) return false
  }
  if (c.lands) {
    const m = ix(ctx)
    const lands = m.map.areas.filter((a) => a.kind === 'land' && (!c.lands!.region || inRegion(m, a.id, c.lands!.region)) && (!c.lands!.terrain || a.terrain === c.lands!.terrain)).map((a) => a.id)
    if (c.lands.state === 'allVacant' ? !lands.every(vacant) : lands.every(vacant)) return false
  }
  return true
}

function cardNames(nos: number[]): string {
  const names = nos.map((no) => cardById(CE_ID_BASE + no)?.empire.name ?? `card ${no}`)
  return names.length > 1 ? `${names.slice(0, -1).join(', ')} or ${names[names.length - 1]}` : names[0] ?? ''
}

/** Counter sets not used by an empire in play (03.002). */
export function freeCounterSets(ctx: Ctx): string[] {
  const used = new Set(Object.values(ctx.g.empires).map((e) => e.counterSet))
  const out: string[] = []
  for (const colour of allColours(ctx)) for (const shade of SHADES) if (!used.has(counterSetId(colour, shade))) out.push(counterSetId(colour, shade))
  return out
}

function allColours(ctx: Ctx): string[] {
  return COLOURS.slice(0, ctx.opts.colours)
}

/**
 * Sets a player may choose: their dedicated colour if any is free (03.007),
 * else any free set not dedicated to someone else. From rules version 66
 * (RULES.md AMBIG-300) the first such set commits them to its colour: while an
 * empire of theirs wears it, they take its other shades before another colour,
 * so nobody collects the strong shade of one colour after another.
 */
export function allowedCounterSets(ctx: Ctx, player: PlayerId): string[] {
  const free = freeCounterSets(ctx)
  const mine = ctx.g.players[player].colour
  const dedicated = free.filter((s) => parseCounterSet(s).colour === mine)
  if (dedicated.length) return dedicated
  const others = new Set(Object.values(ctx.g.players).map((p) => p.colour).filter(Boolean))
  const spare = free.filter((s) => !others.has(parseCounterSet(s).colour))
  if (!ctx.g.secondColour || !mine) return spare
  const of = (sets: string[], colours: string[]) => sets.filter((s) => colours.includes(parseCounterSet(s).colour))
  const committed = of(spare, coloursWorn(ctx, (owner) => owner === player))
  if (committed.length) return committed
  const claimed = of(spare, coloursWorn(ctx, (owner) => owner !== player))
  // A colour another player is committed to is left to them, unless there is no other.
  return claimed.length < spare.length ? spare.filter((s) => !claimed.includes(s)) : spare
}

/** The colours of the empires of some of the players. */
function coloursWorn(ctx: Ctx, whose: (owner: PlayerId) => boolean): string[] {
  return Object.values(ctx.g.empires).filter((e) => whose(e.owner)).map((e) => parseCounterSet(e.counterSet).colour)
}

/** Why a player's choice of counters is what it is, once their own colour has run out (rules version 66); null while it hasn't. */
export function secondColourNote(ctx: Ctx, player: PlayerId): string | null {
  const own = ctx.g.players[player].colour
  const sets = allowedCounterSets(ctx, player).map(parseCounterSet)
  if (!ctx.g.secondColour || !own || !sets.length || sets[0].colour === own) return null
  const second = sets[0].colour
  if (coloursWorn(ctx, (owner) => owner === player).includes(second)) return `Your ${own} counters are all in use, and ${second} is your next colour until its three shades are used too.`
  return `Your ${own} counters are all in use. The colour you take now is yours to finish: your next empires get its other shades.`
}

/**
 * The start-area choices for a card (03.009): its named start areas as the one
 * choice, or — for a card with a start rule — every set of areas the rule
 * allows on this map now (one area each; India also adjacent pairs; Successor
 * State one set per leaderless empire with disordered areas). Readings in
 * RULES.md AMBIG-18.
 */
export function startOptions(ctx: Ctx, card: Card): AreaId[][] {
  const all = allStartOptions(ctx, card)
  // An early start that depends on who holds the start areas (United States, India…; rules version 10).
  const cond = card.empire.startAreaAges
  return cond && byStartAreaAge(ctx, card) ? all.filter((o) => startAreasQualify(ctx, cond.when, o)) : all
}

/** The card may start in this age only through its start-area condition (`EmpireSide.startAreaAges`, rules version 10). */
function byStartAreaAge(ctx: Ctx, card: Card): boolean {
  const cond = card.empire.startAreaAges
  if (!cond || !ctx.g.lateSpecials || mostAdvancedLevel(ctx) === null) return false
  const age = gameAge(ctx)
  return !card.empire.ages.includes(age) && cond.ages.includes(age)
}

/**
 * Whether start areas meet a start-area age condition: each is held by an
 * empire whose capital is outside North America; or by an empire with no
 * capital or a disordered one (a kingdom has none); or that, or neutral
 * (AMBIG-18).
 */
function startAreasQualify(ctx: Ctx, when: NonNullable<Card['empire']['startAreaAges']>['when'], areas: AreaId[]): boolean {
  const g = ctx.g
  return areas.every((a) => {
    const c = controller(ctx, a)
    if (c === null) return when === 'neutralOrWeakCapital' && presentIn(ctx, a).length === 0
    if (c === 'kingdom') return when !== 'capitalOutsideNorthAmerica'
    const cap = g.empires[c]?.capital
    if (when === 'capitalOutsideNorthAmerica') return Boolean(cap) && !inRegion(ix(ctx), cap!, 'northAmerica')
    return !cap || g.areas[cap].disordered
  })
}

function allStartOptions(ctx: Ctx, card: Card): AreaId[][] {
  const rule = card.empire.startRule
  if (!rule) return printedStartOptions(ctx, card)
  const g = ctx.g
  const m = ix(ctx)
  if (rule.pick === 'disorderedOfLeaderlessEmpire') {
    const out: AreaId[][] = []
    for (const x of Object.values(g.empires)) {
      if (leadersOf(ctx, x.id).length) continue
      const areas = m.map.areas.filter((a) => g.areas[a.id]?.disordered && controller(ctx, a.id) === x.id).map((a) => a.id)
      if (areas.length) out.push(areas)
    }
    return out
  }
  const near = rule.nearShipBuilder ? nearShipBuilders(ctx, rule.nearShipBuilder) : null
  const fits = (a: AreaId): boolean => {
    const def = m.area.get(a)
    if (!def || def.kind !== 'land') return false
    const st = g.areas[a]
    if (rule.terrain && def.terrain !== rule.terrain) return false
    if (rule.region && !inRegion(m, a, rule.region)) return false
    if (rule.coastal && !m.coastal.has(a)) return false
    if (rule.adjacentTo && !m.neighbours.get(a)?.includes(rule.adjacentTo)) return false
    if (rule.neutral && (st.heldBy || presentIn(ctx, a).length)) return false
    if (rule.leaderless && leadersIn(ctx, a).length) return false
    if (rule.notCapital && st.capitalOf) return false
    if (rule.disordered && !st.disordered) return false
    if (near && !near.has(a)) return false
    if (rule.heldFromAnotherContinent) {
      const owner = controller(ctx, a)
      const x = owner && owner !== 'kingdom' ? g.empires[owner] : null
      if (!x?.capital || sameContinent(ctx, x.capital, a)) return false
    }
    return true
  }
  const ok = m.map.areas.map((a) => a.id).filter(fits)
  const out: AreaId[][] = ok.map((a) => [a])
  if (rule.pick === 'upToTwoAdjacent') {
    const set = new Set(ok)
    for (const a of ok) for (const n of m.neighbours.get(a) ?? []) if (a < n && set.has(n)) out.push([a, n])
  }
  return out
}

/**
 * The choices named start areas leave (rules version 61, RULES.md AMBIG-200):
 * one of the areas printed with "or", and the areas of other empires a card
 * starts in instead or as well (French, Germans, Byzantines, Abbasid,
 * Ostrogoths, Soviet Union). An empire that isn't there adds nothing.
 */
function printedStartOptions(ctx: Ctx, card: Card): AreaId[][] {
  const { starts, startExtras: x } = card.empire
  if (!ctx.g.printedStarts || !x) return [starts]
  if (x.oneOf) return starts.map((a) => [a])
  const plus = x.plus
  if (!plus) return [starts]
  const m = ix(ctx)
  const theirs = m.map.areas
    .map((a) => a.id)
    .filter((a) => {
      const c = isLand(m, a) ? controller(ctx, a) : null
      if (!c || c === 'kingdom' || !plus.cards.includes(ctx.g.empires[c].cardId - CE_ID_BASE)) return false
      if (plus.disordered && !ctx.g.areas[a].disordered) return false
      if (plus.around && a !== plus.around && !m.neighbours.get(a)?.includes(plus.around)) return false
      return !plus.nextTo || Boolean(m.neighbours.get(a)?.includes(plus.nextTo))
    })
  const more = theirs.filter((a) => !starts.includes(a))
  if (plus.how === 'or') return theirs.length ? [starts, theirs] : [starts]
  if (!more.length) return [starts]
  return plus.how === 'all' ? [[...starts, ...more]] : more.map((a) => [...starts, a])
}

/** Whether the player picks where this card starts: it has a start rule, or its printed areas leave a choice now. */
export function picksStart(ctx: Ctx, card: Card): boolean {
  return Boolean(card.empire.startRule) || startOptions(ctx, card).length > 1
}

function continentsOf(ctx: Ctx, a: AreaId): string[] {
  const m = ix(ctx)
  return [...(m.regionsOf.get(a) ?? [])].filter((r) => m.map.regions.some((x) => x.id === r && x.isContinent))
}

function sameContinent(ctx: Ctx, a: AreaId, b: AreaId): boolean {
  const ca = continentsOf(ctx, a)
  return continentsOf(ctx, b).some((c) => ca.includes(c))
}

/** Areas within `n` steps of an area controlled by an empire that may build ships, never stepping through an ocean area. */
function nearShipBuilders(ctx: Ctx, n: number): Set<AreaId> {
  const g = ctx.g
  const m = ix(ctx)
  const builders = Object.values(g.empires).filter((e) => !e.noShips && UNIT_TYPES.some((t) => t.cls === 'ship' && typeProblems(ctx, e, t).never === null))
  let frontier = m.map.areas.map((a) => a.id).filter((a) => { const c = controller(ctx, a); return c !== null && c !== 'kingdom' && builders.some((e) => e.id === c) })
  const seen = new Set(frontier)
  for (let step = 0; step < n; step++) {
    const next: AreaId[] = []
    for (const a of frontier) {
      for (const b of m.neighbours.get(a) ?? []) {
        if (seen.has(b)) continue
        seen.add(b)
        // An ocean area isn't counted through, nor ends a count.
        if (isOcean(m, b)) continue
        next.push(b)
      }
    }
    frontier = next
  }
  return seen
}

/** Whether `starts` is one of the card's start choices (same areas, any order). */
function isStartOption(ctx: Ctx, card: Card, starts: AreaId[]): boolean {
  const want = [...new Set(starts)].sort().join('|')
  return startOptions(ctx, card).some((o) => [...o].sort().join('|') === want)
}

export function startEmpire(ctx: Ctx, player: PlayerId, cardId: number, counterSet: string, starts?: AreaId[], startsWith?: string, beside?: EmpireId): void {
  const g = ctx.g
  const step = g.step
  if (step.kind !== 'startEmpire' || step.player !== player) fail('You are not starting an empire now.')
  if (!g.players[player].hand.includes(cardId)) fail('That card is not in your hand.')
  const card = cardById(cardId)
  const when = startAge(ctx, card)
  if ('problem' in when) fail(when.problem)
  if (!allowedCounterSets(ctx, player).includes(counterSet)) fail('That counter set is not available to you (03.002, 03.007).')
  const rule = picksStart(ctx, card)
  if (rule && (!Array.isArray(starts) || !starts.length || starts.some((a) => typeof a !== 'string'))) fail(`Pick where the ${card.empire.name} start.`)
  if (rule && !isStartOption(ctx, card, starts!)) fail(`That isn't a start area the ${card.empire.name}' card allows.`)
  let chosen = rule ? [...new Set(starts!)] : startOptions(ctx, card)[0] ?? printedStartOptions(ctx, card)[0] // Time Ripple (c24) may start a card whose areas don't meet its early-start condition
  const c = card.empire
  const sp = specialsOfCard(g, card)
  // Visigoths (c125, rules version 10): they start in Alaric's area too; at sea, he and the units there go to Dacia first.
  const alaric = sp.startWithLeader ? Object.values(g.leaders).find((l) => l.named && l.name === sp.startWithLeader!.name) : undefined
  if (alaric && sp.startWithLeader) {
    if (isWater(ix(ctx), alaric.area)) {
      const at = alaric.area
      for (const u of Object.values(g.units)) if (u.area === at && u.empireId === alaric.empireId) {
        u.area = sp.startWithLeader.fromSea
        delete u.aboard
      }
      alaric.area = sp.startWithLeader.fromSea
      say(ctx, `${alaric.name} and his men come ashore in ${ix(ctx).area.get(sp.startWithLeader.fromSea)!.name}.`)
    } else if (!chosen.includes(alaric.area)) chosen = [...chosen, alaric.area]
  }
  // Hellenes, Novgorod (c5, c159; rules version 8): may start with democracy, with its glory.
  if (startsWith !== undefined && (sp.mayStartWith?.artefact !== startsWith || (sp.mayStartWith.ages && !sp.mayStartWith.ages.includes(when.age)))) fail(`The ${c.name} can't start with that${sp.mayStartWith ? ` (only ${artefactLabel(sp.mayStartWith.artefact)}${sp.mayStartWith.ages ? ` in age ${sp.mayStartWith.ages.join(' or ')}` : ''})` : ''}.`)
  // "-2 or Goths" (rules version 61): level with that empire instead of the set-up number.
  if (beside !== undefined) {
    const level = startBeside(ctx, card).find((x) => x.empireId === beside)
    if (!level) fail(`The ${c.name} can't start level with that empire.`)
    when.level = level.level
    when.age = level.age
  }
  // Rules version 18: the cards played on a player starting an empire (Shooting Star) wait until the empire is chosen; the choice waits on the step meanwhile.
  if (g.starAfterChoice && !step.picked) {
    step.picked = { cardId, counterSet, ...(starts ? { starts: [...starts] } : {}), ...(startsWith !== undefined ? { startsWith } : {}), ...(beside !== undefined ? { beside } : {}) }
    const marker = g.markers.find((m) => m.id === step.marker) ?? null
    say(ctx, `${playerName(ctx, player)} would raise the ${c.name} in ${chosen.map((a) => ix(ctx).area.get(a)!.name).join(', ')}.`)
    if (openWindow(ctx, 'startPicked', marker, null, playerOrder(ctx))) return
  }
  // Shooting Star (c37, rules version 12): pick a card; above the empire's leader number, it doesn't start and its card is discarded.
  const star = g.turnCards?.turn === g.turn ? g.turnCards.markerEffects?.find((x) => x.marker === step.marker && x.effect === 'shootingStar') : undefined
  if (star) {
    g.turnCards!.markerEffects = g.turnCards!.markerEffects!.filter((x) => x !== star)
    const pick = drawCheck(ctx)
    if (pick > card.empire.leaders) {
      takeFromHand(ctx, player, cardId)
      g.discard.push(cardId)
      const line = `Shooting Star: an ill omen (picked ${pick}) — the ${card.empire.name} never rise.`
      chronicle(ctx, { kind: 'event', text: line, players: [player] })
      laterDid(ctx, 'Shooting Star:', [line])
      return finishMarker(ctx, g.markers.find((m) => m.id === step.marker)!)
    }
    const line = `Shooting Star: picked ${pick}, not above the ${card.empire.name}’ leader number; they start.`
    say(ctx, line)
    laterDid(ctx, 'Shooting Star:', [line])
  }
  // Free State, Successor State (c99, c162; rules version 8): the empire controlling the start area(s) is the
  // one it takes after — its special and restrictions, and (per the card) its set-up and trade numbers and glory.
  const parent = sp.inherit ? controller(ctx, chosen[0]) : null
  const from = parent && parent !== 'kingdom' ? g.empires[parent] : null
  const inherits = from ? (from.inherits ?? from.cardId) : undefined
  const model = inherits ? cardById(inherits).empire : c
  if (inherits && sp.inherit?.setup) {
    const top = mostAdvancedLevel(ctx) ?? from!.level
    const level = Math.max(1, top + setupNumber(ctx, model, gameAge(ctx)))
    when.level = level
    when.age = ageOf(level)
  }
  const firstEmpireOfGame = Object.keys(g.empires).length === 0
  takeFromHand(ctx, player, cardId)
  const id = newId(ctx, 'e')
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
    // Elite markers (03.013): the special's, by starting age where it says so.
    elites: sp.elitesByAge?.[when.age] ?? sp.elites ?? 0,
    cardArtefacts: [],
    plusGo: 0,
    plusGoUsedTurn: 0,
    noCavalry: Boolean(model.noCavalry),
    noShips: Boolean(model.noShips),
    usedWildTurn: 0,
    tradedTurn: 0,
    startedTurn: g.turn,
    startAge: when.age,
    lostAreaTurn: 0,
    defendedAgainst: [],
    renouncedReligions: [],
    passed49At: null,
    ...(rule || chosen !== card.empire.starts ? { starts: chosen } : {}),
    ...(inherits ? { inherits } : {}),
  }
  g.empires[id] = e
  chronicle(ctx, { kind: 'empireRises', text: `${playerName(ctx, player)} raises the ${c.name} in ${chosen.map((a) => ix(ctx).area.get(a)!.name).join(', ')}, in age ${when.age}.`, players: [player], empires: [id], areas: chosen, data: { card: cardId, level: when.level } })
  takeTreasuries(ctx, e)
  if (firstEmpireOfGame && ctx.opts.artefactEffects) placeLateStartBlueMarkers(ctx, when.age)
  // Rules version 16: Friendly Natives and Loyal Satrap are played once the empire is known, so its start areas convert after that window.
  if (!g.chosenStart) convertAtStart(ctx, e, step.marker)
  if (inherits) power(ctx, 'inherits', { text: `The ${c.name} take after the ${from!.name}: their special${sp.inherit?.trade ? ', trade' : ''}${sp.inherit?.glory ? ', glory' : ''} and restrictions.`, empires: [id, from!.id], data: { card: inherits } })
  for (const artefact of sp.startsWith ?? []) startWithArtefact(ctx, e, artefact)
  if (startsWith) startWithArtefact(ctx, e, startsWith)
  g.step = { kind: 'setup', marker: step.marker, player, empireId: id, stage: 'build' }
  if (!g.chosenStart) return
  const marker = g.markers.find((m) => m.id === step.marker) ?? null
  if (openWindow(ctx, 'startChosen', marker, e, involvedInChosenStart(ctx, e))) return
  convertAtStart(ctx, e, step.marker)
}

/** Byzantines, Soviet Union (c54, c134; rules version 61): part of their money comes from the empires they grow out of. */
function takeTreasuries(ctx: Ctx, e: Empire): void {
  const from = ctx.g.printedStarts ? cardById(e.cardId).empire.startExtras?.money : undefined
  if (!from) return
  for (const x of Object.values(ctx.g.empires)) {
    if (x.id === e.id || !from.cards.includes(x.cardId - CE_ID_BASE)) continue
    const sum = from.share === 'all' ? x.money : halve(x.money)
    if (sum <= 0) continue
    addMoney(x, -sum)
    addMoney(e, sum)
    power(ctx, 'treasuryTaken', { text: `The ${e.name} take ${sum} money from the ${x.name}.`, empires: [e.id, x.id], data: { sum } })
  }
}

/**
 * The players asked once the empire to start is chosen (rules version 16):
 * those of its action's Range (as at the start of any action) and the owners
 * of units in its start areas, whose units it could win over.
 */
function involvedInChosenStart(ctx: Ctx, e: Empire): PlayerId[] {
  const out = new Set(involvedInAction(ctx, e))
  for (const a of startsOf(e)) for (const u of unitsIn(ctx, a)) if (u.empireId !== e.id && u.empireId !== 'kingdom') out.add(ctx.g.empires[u.empireId]?.owner ?? e.owner)
  return playerOrder(ctx).filter((p) => out.has(p))
}

/**
 * The window on the empire chosen to start has closed (rules version 18): it
 * starts now as chosen, Shooting Star first. If the card can no longer start
 * as chosen (it left the hand, or its start areas no longer fit), the player
 * chooses again.
 */
export function resumeStartPicked(ctx: Ctx): void {
  const step = ctx.g.step
  if (step.kind !== 'startEmpire' || !step.picked) return
  const { cardId, counterSet, starts, startsWith, beside } = step.picked
  const card = ctx.g.players[step.player]?.hand.includes(cardId) ? cardById(cardId) : null
  const fits = card && 'age' in startAge(ctx, card) && (starts ? !(card.empire.startRule || ctx.g.printedStarts) || isStartOption(ctx, card, starts) : !picksStart(ctx, card)) && (beside === undefined || startBeside(ctx, card).some((x) => x.empireId === beside))
  if (!fits) {
    delete step.picked
    say(ctx, `${playerName(ctx, step.player)} chooses again which empire to start.`)
    return
  }
  startEmpire(ctx, step.player, cardId, counterSet, starts, startsWith, beside)
}

/** The window once the empire to start is chosen has closed (rules version 16): its start areas convert now. */
export function resumeChosenStart(ctx: Ctx, markerId: string | null, empireId: EmpireId | null): void {
  const e = empireId ? ctx.g.empires[empireId] : null
  if (e && markerId) convertAtStart(ctx, e, markerId)
}

/** 03.014 with Friendly Natives / Loyal Satrap (c141, c140; rules version 12): the start areas whose units the new empire converts, or doesn't. */
function convertAtStart(ctx: Ctx, e: Empire, markerId: string): void {
  const g = ctx.g
  const sp = specialsOfCard(g, cardById(e.cardId))
  const cards = g.turnCards?.turn === g.turn ? (g.turnCards.markerEffects ?? []).filter((x) => x.marker === markerId) : []
  const areasFor = (name: string) => cards.filter((x) => x.effect.startsWith(`${name}:`)).map((x) => x.effect.slice(name.length + 1))
  const friendly = areasFor('friendlyNatives')
  const loyal = areasFor('loyalSatrap')
  const from = g.lastEvents.length
  if (sp.convert || friendly.length) convertStartAreas(ctx, e, sp.convert || null, friendly, loyal)
  if (friendly.length) laterDid(ctx, 'Friendly Natives:', g.lastEvents.slice(from))
}

/**
 * Friendly Natives (c141): the start areas it could be played on — land, no
 * capital, no leader in it — with the units there it would win over (anyone's
 * but the new empire's). Empty when no start area has units to win over.
 * `self`: the new empire, once it exists.
 */
export function nativesAreas(ctx: Ctx, starts: AreaId[], self?: EmpireId): { area: AreaId; units: number }[] {
  const g = ctx.g
  const m = ix(ctx)
  const out: { area: AreaId; units: number }[] = []
  for (const area of starts) {
    if (!isLand(m, area) || !g.areas[area] || g.areas[area].capitalOf) continue
    if (Object.values(g.leaders).some((l) => l.area === area)) continue
    const units = unitsIn(ctx, area).filter((u) => u.empireId !== self).length
    if (units) out.push({ area, units })
  }
  return out
}

/** 03.022: blue artefacts whose first age is already past go on the leftmost space of their next age. */
function placeLateStartBlueMarkers(ctx: Ctx, age: number): void {
  for (const a of ARTEFACTS) {
    if (a.colour !== 'blue' || !a.ages) continue
    const first = Math.min(...a.ages)
    if (first < age && ctx.g.blueMarkers[a.id] === undefined) ctx.g.blueMarkers[a.id] = firstLevelOf(first + 1)
  }
}

/**
 * Whether a converting empire takes over another empire's units in one of its
 * start areas: all of them, or only those its special names — by card,
 * religion, where their capital is, leaderless units, or a disordered area.
 */
export function convertible(ctx: Ctx, rule: true | ConvertRule, area: AreaId, owner: EmpireId | 'kingdom'): boolean {
  if (rule === true) return true
  if (rule.disordered && !ctx.g.areas[area].disordered) return false
  if (rule.leaderless && owner !== 'kingdom' && leadersIn(ctx, area, owner).length) return false
  const picky = rule.cards || rule.religion || rule.capitalOutside || rule.capitalIn
  if (owner === 'kingdom') return !picky
  const x = ctx.g.empires[owner]
  if (!x) return false
  if (rule.cards && !rule.cards.includes(x.cardId - CE_ID_BASE)) return false
  if (rule.religion && !religionsOf(x).includes(rule.religion)) return false
  const home = x.capital ?? x.homeland
  const m = ix(ctx)
  if (rule.capitalOutside && (!home || rule.capitalOutside.some((r) => inRegion(m, home, r)))) return false
  if (rule.capitalIn && (!home || !inRegion(m, home, rule.capitalIn))) return false
  return true
}

const count = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`
const and = (xs: string[]) => (xs.length < 2 ? (xs[0] ?? '') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`)

/** "1 spear, 2 galleys", of units. */
function unitNames(units: Unit[]): string {
  const by = new Map<string, number>()
  for (const u of units) by.set(u.type, (by.get(u.type) ?? 0) + 1)
  return and([...by].map(([type, n]) => count(n, UNIT_TYPE[type].name.toLowerCase())))
}

/** What makes an empire's units convertible, as a word before its name. */
const FAITHFUL: Partial<Record<Religion, string>> = { christianity: 'Christian', judaism: 'Jewish' }

/** Those converted, with what made them so: "the Christian Akkadians". A rule that names the empires themselves needs no more than the names. */
function convertedNames(ctx: Ctx, rule: true | ConvertRule, from: Iterable<string>): string {
  const why = rule === true ? '' : rule.religion ? `${FAITHFUL[rule.religion] ?? ''} ` : rule.leaderless ? 'leaderless ' : ''
  return and([...from].map((x) => (x === 'kingdom' ? 'the neutral kingdom' : `the ${why.trimStart()}${(ctx.g.empires[x]?.name ?? x).replace(/^The /, '')}`)))
}

/**
 * 03.014: convert other empires' units in the start areas — all of them, or
 * those the special names (`convertible`). Where nobody else is left, the
 * area's fort, city, artefacts, temple and unnamed leaders go with them.
 */
function convertStartAreas(ctx: Ctx, e: Empire, special: true | ConvertRule | null, friendly: AreaId[] = [], loyal: AreaId[] = []): void {
  const g = ctx.g
  const barbarian = isBarbarian(ctx, e)
  /** Whose each converted unit was. */
  const convertedFrom = new Map<UnitId, EmpireId | 'kingdom'>()
  const takeOver = (u: Unit, by: Empire, common: boolean) => {
    convertedFrom.set(u.id, u.empireId)
    u.empireId = by.id
    if (!common) u.set = by.counterSet
  }
  for (const area of startsOf(e)) {
    const rule = friendly.includes(area) ? true : special
    if (!rule || loyal.includes(area)) continue
    const others = unitsIn(ctx, area).filter((u) => u.empireId !== e.id && convertible(ctx, rule, area, u.empireId))
    if (!others.length) continue
    // "If available" (rules version 61): a unit whose type the new empire has no counter left for isn't replaced, and has to be fought.
    if (g.printedStarts) {
      const short = others.filter((u) => {
        const common = u.set === 'common'
        if (!common && counterPool(ctx, e, UNIT_TYPE[u.type]).left < 1) return true
        takeOver(u, e, common)
        return false
      })
      if (short.length) {
        say(ctx, `The ${e.name} have no counters left for ${short.length} unit${short.length === 1 ? '' : 's'} in ${ix(ctx).area.get(area)!.name}, which must be fought.`)
        for (const u of short) others.splice(others.indexOf(u), 1)
        if (!others.length) continue
      }
    }
    const from = new Set<string>(others.map((u) => convertedFrom.get(u.id) ?? u.empireId))
    if (!g.printedStarts) for (const u of others) takeOver(u, e, false)
    const where = `${rule !== true && rule.disordered ? 'disordered ' : ''}${ix(ctx).area.get(area)!.name}${friendly.includes(area) ? ' with Friendly Natives' : ''}`
    const changed = `${unitNames(others)} ${others.length === 1 ? 'is' : 'are'}`
    const st = g.areas[area]
    if (unitsIn(ctx, area).some((u) => u.empireId !== e.id)) {
      power(ctx, 'convertStart', { text: `The ${e.name} convert units of ${convertedNames(ctx, rule, from)} in ${where}: ${changed} now theirs. The units left there must be fought.`, empires: [e.id, ...[...from].filter((x) => x !== 'kingdom')], areas: [area], data: { units: others.length, from: [...from], whole: false } })
      continue
    }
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
    let joined = 0
    for (const l of leadersIn(ctx, area)) {
      if (l.empireId === e.id || (rule !== true && !from.has(l.empireId))) continue
      // A named leader the card takes over (Alaric for the Visigoths, c125) joins it.
      if (!l.named || specialsOf(ctx, e).startWithLeader?.name === l.name) {
        l.empireId = e.id
        joined++
      } else {
        // Named leaders move to the nearest area of their empire.
        const home = g.empires[l.empireId]
        const targets = new Set(Object.keys(g.areas).filter((a) => controller(ctx, a) === l.empireId))
        const nearest = [...targets].sort((a, b) => distance(ctx, home, area, new Set([a]), 99) - distance(ctx, home, area, new Set([b]), 99))[0]
        if (nearest) l.area = nearest
        else delete g.leaders[l.id]
      }
    }
    const gained = [
      ...(st.city ? ['the city'] : []),
      ...(st.fort ? ['the fort'] : []),
      ...(st.temple ? ['the temple'] : []),
      ...st.artefacts.map((mk) => ARTEFACT_BY_ID[mk.id]?.name ?? mk.id),
      ...(joined ? [count(joined, 'leader')] : []),
    ]
    power(ctx, 'convertStart', { text: `The ${e.name} convert ${convertedNames(ctx, rule, from)} in ${where} without a battle: ${changed} now theirs${gained.length ? `, with ${and(gained)}` : ''}.`, empires: [e.id, ...[...from].filter((x) => x !== 'kingdom')], areas: [area], data: { units: others.length, from: [...from], whole: true } })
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
  const named = namedLeadersOf(ctx.g, cardOf(e)).find((l) => l.name === name && l.age === ageOfEmpire(e))
  if (!named) fail(`${name} is not available to ${e.name} in age ${ageOfEmpire(e)}.`)
  if (g.namedUsed.includes(name)) fail(`${name} has already appeared in this game.`)
  const elsewhere = named.unlessOnMap ? namedUnavailable(ctx, e, name) : null
  if (elsewhere) fail(elsewhere)
  if (!startsOf(e).includes(area)) fail('Set the leader up in a start area.')
  const id = newId(ctx, 'l')
  g.leaders[id] = { id, counter: name, name, types: typesOfNamed(ctx, named), named: true, empireId: e.id, area }
  g.namedUsed.push(name)
  chronicle(ctx, { kind: 'leaderRises', text: `${name} leads the ${e.name}.`, empires: [e.id], areas: [area], data: { leader: name, types: typesOfNamed(ctx, named) } })
}

/**
 * Set-up choices a special offers (rules version 10): India and Pakistan
 * disorder one non-neutral area next to a start area — held by another
 * empire or a kingdom, not yet disordered (c151, c152); Iran may adopt a
 * religion (c154). Each is offered once.
 */
export function setupSpecialChoices(ctx: Ctx, e: Empire): { disorder: AreaId[]; adopt: { artefact: string; from: EmpireId }[] } {
  const sp = specialsOf(ctx, e)
  const used = e.specialsUsed ?? []
  const m = ix(ctx)
  const disorder: AreaId[] = []
  if (sp.disorderAdjacent && !used.includes('setupDisorder')) {
    for (const a of startsOf(e)) for (const n of m.neighbours.get(a) ?? []) {
      const c = controller(ctx, n)
      if (c && c !== e.id && !ctx.g.areas[n].disordered && !disorder.includes(n)) disorder.push(n)
    }
  }
  const adopt = sp.adoptAfterSetup && !used.includes('setupAdopt') ? adoptableAtSetup(ctx, e) : []
  return { disorder, adopt }
}

/** SETUP_SPECIAL: make one of the set-up choices; when none is left, the set-up goes on. */
export function setupSpecial(ctx: Ctx, player: PlayerId, area: AreaId | undefined, artefact: string | undefined, from: EmpireId | undefined): void {
  const g = ctx.g
  const step = g.step
  if (step.kind !== 'setup' || step.player !== player || step.stage !== 'special') fail('You have no set-up choice to make now.')
  const e = g.empires[step.empireId]
  const choices = setupSpecialChoices(ctx, e)
  if (area !== undefined) {
    if (!choices.disorder.includes(area)) fail('Disorder a non-neutral area next to a start area.')
    claimSpecialOnce(e, 'setupDisorder')
    disorder(ctx, area, `the rise of the ${e.name}`)
  } else if (artefact !== undefined && from !== undefined) {
    adoptAtSetup(ctx, e, artefact, from)
    claimSpecialOnce(e, 'setupAdopt')
  } else fail('Choose an area to disorder or a religion to adopt.')
  const left = setupSpecialChoices(ctx, e)
  if (!left.disorder.length && !left.adopt.length) afterSetupSpecial(ctx, step.marker, player, e)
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
    const contested = startsOf(e).filter((a) => presentIn(ctx, a).includes(e.id) && presentIn(ctx, a).length > 1)
    if (contested.length) return startConflicts(ctx, step.marker, player, e, contested, 'setup')
    return afterStartConflicts(ctx, step.marker, player, e.id)
  }
  if (step.stage === 'capital') fail('Choose where to put the capital (SETUP_CAPITAL).')
  if (step.stage === 'forts') return afterForts(ctx, step.marker, player, e)
  // Declining what is left of the set-up choices.
  if (step.stage === 'special') {
    // The disorder is part of the special, not a choice (c151, c152); adopting a religion is (c154).
    if (setupSpecialChoices(ctx, e).disorder.length) fail('Disorder one non-neutral area next to a start area first.')
    return afterSetupSpecial(ctx, step.marker, player, e)
  }
}

/** After conflicts in start areas: capital, homeland, free forts, special manoeuvres. */
export function afterStartConflicts(ctx: Ctx, markerId: string, player: PlayerId, empireId: string, fought = false): void {
  const g = ctx.g
  const e = g.empires[empireId]
  const marker = g.markers.find((m) => m.id === markerId)!
  if (!e) return finishMarker(ctx, marker)
  const held = startsOf(e).filter((a) => controller(ctx, a) === e.id)
  if (held.length === 0) {
    // Nothing held: the empire is wiped out at the end of the action.
    return finishMarker(ctx, marker)
  }
  if (held.length === 1) {
    placeCapital(ctx, e, held[0])
    return afterCapital(ctx, markerId, player, e, fought)
  }
  g.step = { kind: 'setup', marker: markerId, player, empireId, stage: 'capital', ...(fought && g.printedStarts ? { fought } : {}) }
}

export function setupCapital(ctx: Ctx, player: PlayerId, area: AreaId): void {
  const g = ctx.g
  const step = g.step
  if (step.kind !== 'setup' || step.player !== player || step.stage !== 'capital') fail('You aren’t placing a capital now.')
  const e = g.empires[step.empireId]
  if (!startsOf(e).includes(area) || controller(ctx, area) !== e.id) fail('Put the capital in a start area you hold.')
  placeCapital(ctx, e, area)
  afterCapital(ctx, step.marker, player, e, step.fought)
}

/** 03.016-03.017: a capital (non-Barbarian) replacing any city; it is also the homeland. Barbarians name a homeland. */
function placeCapital(ctx: Ctx, e: Empire, area: AreaId): void {
  const g = ctx.g
  e.homeland = area
  if (isBarbarian(ctx, e)) {
    say(ctx, `${e.name} are Barbarians: no capital; their homeland is ${ix(ctx).area.get(area)!.name}.`)
    return
  }
  const value = capitalValue(ctx, e, area)
  g.areas[area].city = value
  g.areas[area].capitalOf = e.id
  e.capital = area
  say(ctx, `${e.name} found their capital in ${ix(ctx).area.get(area)!.name} (value ${value}).`)
}

function afterCapital(ctx: Ctx, markerId: string, player: PlayerId, e: Empire, fought = false): void {
  const g = ctx.g
  const sp = specialsOf(ctx, e)
  const free = sp.freeForts ?? 0
  // Free forts (03.019), in start areas without one. No card has more start areas than free forts, so there is nothing to choose.
  for (const a of unfortified(ctx, e).slice(0, free)) g.areas[a].fort = true
  // Rules version 61: with its start areas fought over, the empire may pay for forts now that the battles are done.
  if (g.printedStarts && fought && canFortify(ctx, e)) {
    g.step = { kind: 'setup', marker: markerId, player, empireId: e.id, stage: 'forts' }
    return
  }
  afterForts(ctx, markerId, player, e)
}

/** Start areas the empire holds that have no fort. */
const unfortified = (ctx: Ctx, e: Empire): AreaId[] => startsOf(e).filter((a) => controller(ctx, a) === e.id && !ctx.g.areas[a].fort)

const canFortify = (ctx: Ctx, e: Empire): boolean => !isBarbarian(ctx, e) && e.money >= FORT_COST && unfortified(ctx, e).length > 0

/** BUILD_FORT once the capital stands (rules version 61), 5 money each. The set-up goes on by itself once no more can be built. */
export function setupFort(ctx: Ctx, player: PlayerId, area: AreaId): void {
  const step = ctx.g.step
  if (step.kind !== 'setup' || step.stage !== 'forts') fail('You can’t build a fort now.')
  const e = ctx.g.empires[step.empireId]
  buildFort(ctx, player, area)
  if (!canFortify(ctx, e)) afterForts(ctx, step.marker, player, e)
}

function afterForts(ctx: Ctx, markerId: string, player: PlayerId, e: Empire): void {
  const g = ctx.g
  const sp = specialsOf(ctx, e)
  // Free State (c99, rules version 8): an initial leader promotion — a leader drawn from the cup, placed in the
  // capital (or a held start area with units); a "no leader" draw is returned (AMBIG-17).
  if (sp.initialPromotion) initialPromotion(ctx, e)
  // India, Pakistan, Iran (c151, c152, c154; rules version 10): a set-up choice first.
  const choices = setupSpecialChoices(ctx, e)
  if (choices.disorder.length || choices.adopt.length) {
    g.step = { kind: 'setup', marker: markerId, player, empireId: e.id, stage: 'special' }
    return
  }
  afterSetupSpecial(ctx, markerId, player, e)
}

/** The set-up's last part: the special's free Manoeuvres, then the action ends. */
function afterSetupSpecial(ctx: Ctx, markerId: string, player: PlayerId, e: Empire): void {
  const g = ctx.g
  const sp = specialsOf(ctx, e)
  // Free Manoeuvres (03.021): the special's, by starting age where it says so.
  const manoeuvres = sp.manoeuvresByAge?.[e.startAge] ?? sp.manoeuvres ?? 0
  if (manoeuvres > 0) return startSpecialManoeuvre(ctx, markerId, player, e, manoeuvres)
  finishMarker(ctx, g.markers.find((m) => m.id === markerId)!)
}

function initialPromotion(ctx: Ctx, e: Empire): void {
  const g = ctx.g
  const at = [e.capital, ...startsOf(e)].find((a) => a && controller(ctx, a) === e.id && unitsIn(ctx, a, e.id).length > 0)
  if (!at || leadersOf(ctx, e.id).length >= leaderNumber(ctx, e)) return
  const cup = cupContents(ctx)
  if (!cup.length) return
  const draw = () => {
    const id = ctx.rng.pick(cup)
    return LEADER_CUP.find((x) => x.id === id)!
  }
  // Until rules version 55 a new counter was picked for each one looked at, and often none matched, which stopped the
  // game: a game on those rules draws the same way as before where that found a leader, so it replays as played.
  let drawn = (g.printedSpecials ? undefined : LEADER_CUP.find((x) => x.id === ctx.rng.pick(cup))) ?? draw()
  // Rules version 56: a promotion like any other (08.027), so after a "no leader" it draws again, up to its Leader number of times.
  for (let n = 1; g.printedSpecials && !drawn.types.length && n < leaderNumber(ctx, e); n++) {
    say(ctx, `The ${e.name} draw “no leader”, and draw again.`)
    drawn = draw()
  }
  if (!drawn.types.length) {
    say(ctx, `The ${e.name} draw “no leader” for their initial promotion.`)
    return
  }
  const id = newId(ctx, 'l')
  g.leaders[id] = { id, counter: drawn.id, name: drawn.name, types: drawn.types, named: false, empireId: e.id, area: at }
  chronicle(ctx, { kind: 'leaderRises', text: `A ${drawn.name} rises among the ${e.name} in ${ix(ctx).area.get(at)!.name}.`, empires: [e.id], areas: [at], data: { leader: drawn.name, types: drawn.types, named: false } })
}

export function artefactLabel(id: string): string {
  return ARTEFACT_BY_ID[id]?.name ?? id
}
