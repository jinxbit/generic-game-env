// How the computer player (./player.ts) works out a whole action: the builds
// of a Production, the moves of a Manoeuvre, the parts of a Civilise, the
// empire to start. Each looks for the next step that is worth most to the
// player (./evaluate.ts), carries it out on a copy with the rules
// themselves, and looks again, until nothing is worth doing.
//
// The parts are sent together (BUILD_PLAN, MOVES, CIVILISE), as a person
// plans them on the table, so that an action is one entry in the history.

import { createRandom, type Random } from '@game-platform/sdk'
import { ARTEFACT_BY_ID } from '../data/artefacts.ts'
import { ALL_CARDS, cardById } from '../data/cards/index.ts'
import { UNIT_TYPES } from '../data/units.ts'
import { leaderOutlook, STAGES } from '../engine/civilise.ts'
import { sorted, type Ctx } from '../engine/context.ts'
import { marchToll } from '../engine/conflict.ts'
import { gloryCategoriesOf } from '../engine/harvest.ts'
import { areaIncome, eliteCost, maintenanceCost, moneyForUpkeep } from '../engine/production.ts'
import { areasOf, empiresOf, gameAge, isDowngrade, ix, landAreasOf, leaderNumber, leadersOf, religionsOf, statsOf, unitsOf, unitType } from '../engine/query.ts'
import { mayVacate } from '../engine/manoeuvre.ts'
import { picksStart, startAge, startBeside, startOptions } from '../engine/start.ts'
import { maxEmpires } from '../engine/turn.ts'
import { contextFor, gameDefinition, pendingOf, readingContext, type GameState } from '../rules.ts'
import { buildOptions } from '../view/buildOptions.ts'
import { destinations, movableUnits } from '../view/movePlanner.ts'
import type { ActionMarker, AreaId, BuildPlanPart, CivilisePart, Empire, EmpireId, GameAction, LeaderId, PlayerId, Unit, UnitId } from '../types.ts'
import { matchingCounterSet } from './colours.ts'
import { Evaluator, turnsLeft } from './evaluate.ts'
import { eventWorth } from './analysis/eventWorth.ts'
import { A_CARD } from './trades.ts'
import { wayIn } from './goals/strike.ts'
import { goesByRecord } from './analysis/potential.ts'
import { WEIGHTS } from './weights.ts'
import { changeOf, compared, listening, options as optionsOf, quietly, said, type Idea } from './thoughts.ts'

/** A step must be worth at least this much glory to be taken. */
const WORTHWHILE = 0.02
/** How many stacks may join in one attack. */
const JOINING = 4
/** How many units of one kind are tried at once where a new empire has to fight for its land. */
const ARMIES = [2, 3, 4, 5, 6, 8, 10, 12]

/** Randomness for looking ahead: never the game's own, so the player can't foresee a draw. */
export function guess(seed: number): Random {
  return createRandom('seven-ages-ai', seed)
}

/** The position after an action, or null where the rules refuse it. */
export function after(state: GameState, action: GameAction, seed = 1): GameState | null {
  try {
    const r = gameDefinition.applyAction(state, action, guess(seed))
    return r.ok ? (r.state as GameState) : null
  } catch {
    // A position the engine can't carry on from is one not to go to.
    return null
  }
}

/** Whether what an action leads to is partly up to chance. */
export function drawsFor(state: GameState, action: GameAction): boolean {
  let drew = false
  const random = guess(1)
  const counting: Random = {
    next: () => ((drew = true), random.next()),
    int: (min, max) => ((drew = true), random.int(min, max)),
    pick: (items) => ((drew = true), random.pick(items)),
    shuffle: (items) => ((drew = true), random.shuffle(items)),
  }
  try {
    gameDefinition.applyAction(state, action, counting)
  } catch {
    // Refused or not, it had begun to draw by then or it hadn't.
  }
  return drew
}

/** Whether the rules accept an action whatever is drawn, as far as a few draws can tell. */
export const holds = (state: GameState, action: GameAction): boolean =>
  after(state, action) !== null && (!drawsFor(state, action) || [2, 3, 4, 5, 6, 7].every((seed) => after(state, action, seed) !== null))

/** Passes the card windows other players are asked at, so that a plan can look past them; null when something else is asked. */
export function pastWindows(state: GameState | null, seed = 1): GameState | null {
  let s = state
  for (let i = 0; s && i < 12; i++) {
    const g = s.game
    const playerId = pendingOf(g)[0]
    if (g.reaction) s = after(s, { type: 'REACT', playerId }, seed)
    else if (g.window) s = after(s, { type: 'PASS_WINDOW', playerId }, seed)
    else return s
  }
  return s
}

// ---------------------------------------------------------------- builds

/**
 * The builds of a Production or of an empire's set-up, best value for money first: units, forts where a neighbour could strike, elites.
 * Where a new empire has to win its land from someone, a unit or two would only be lost, so whole armies are tried too.
 */
export function planBuilds(start: GameState, me: PlayerId, ev: Evaluator): { parts: BuildPlanPart[]; state: GameState } {
  const parts: BuildPlanPart[] = []
  let state = start
  const take = (part: BuildPlanPart): boolean => {
    const next = after(state, { ...part, playerId: me } as GameAction)
    if (!next) return false
    parts.push(part)
    state = next
    return true
  }
  const first = state.game.step
  if (first.kind === 'maintain') {
    const upkeep = planUpkeep(state, ev)
    if (!upkeep || !take(upkeep)) return { parts, state }
  }
  const [chosen, others]: Idea[][] = [[], []]
  const refused = new Set<string>()
  // How many of a kind an area could still be given, once the rules have refused more.
  const room = new Map<string, number>()
  for (let i = 0; i < 40; i++) {
    const step = state.game.step
    if (step.kind !== 'build' && !(step.kind === 'setup' && step.stage === 'build')) break
    const options = buildOptions(state, me)
    if (!options) break
    const leader = options.areas.flatMap((a) => a.choices.filter((c) => c.kind === 'leader').map((c) => ({ name: c.id, area: a.id }))).find((l) => !refused.has(`${l.name}|${l.area}`))
    if (leader) {
      if (!take({ type: 'SETUP_LEADER', ...leader })) refused.add(`${leader.name}|${leader.area}`)
      continue
    }
    const ctx = contextFor(state, null)
    const e = ctx.g.empires[step.empireId]
    const now = ev.value(ctx)
    let best: BuildIdea | null = null
    // The best there is, worth it or not: an empire that ends its set-up without a unit is gone.
    let army: BuildIdea | null = null
    for (const area of options.areas) {
      const contested = step.kind === 'setup' && Object.values(ctx.g.units).some((u) => u.area === area.id && u.empireId !== e.id)
      for (const c of area.choices) {
        const key = `${c.id}|${area.id}`
        if (c.kind !== 'unit' || refused.has(key) || unitType(c.id).cls === 'nuke') continue
        // Tried by hand on the copy: the rules are asked only about the one chosen.
        ctx.g.units.ai = { id: 'ai', empireId: e.id, type: c.id, set: e.counterSet, area: area.id, mp: 0 }
        e.money -= c.cost
        const gain = ev.value(ctx) - now
        e.money += c.cost
        delete ctx.g.units.ai
        const score = gain / Math.max(1, c.cost)
        const text = `${unitType(c.id).name} in ${area.name}`
        if (listening()) others.push({ text, worth: gain })
        if (gain > WORTHWHILE && (!best || score > best.score)) best = { part: { type: 'BUILD', unitType: c.id, area: area.id }, key, score, text, gain }
        if (step.kind !== 'setup') continue
        for (const count of contested ? [1, ...ARMIES] : [1]) {
          if (count * c.cost > e.money || count > (room.get(key) ?? Infinity)) break
          const raised = count === 1 ? gain : withArmy(ctx, ev, e, c.id, area.id, count, c.cost) - now
          const idea = { part: { type: 'BUILD' as const, unitType: c.id, area: area.id }, key, score: raised / Math.max(1, count * c.cost), count, text: count === 1 ? text : `${count} ${text}`, gain: raised }
          if (listening() && count > 1) others.push({ text: idea.text, worth: raised, key: text })
          if (raised > WORTHWHILE && (!best || idea.score > best.score)) best = idea
          if (!army || raised > army.score) army = { ...idea, score: raised }
        }
      }
      const fort = area.choices.find((c) => c.kind === 'fort')
      if (!fort || refused.has(`fort|${area.id}`)) continue
      ctx.g.areas[area.id].fort = true
      e.money -= fort.cost
      const gain = ev.value(ctx) - now
      e.money += fort.cost
      ctx.g.areas[area.id].fort = false
      if (listening()) others.push({ text: `A fort in ${area.name}`, worth: gain })
      if (gain > WORTHWHILE && (!best || gain / fort.cost > best.score)) best = { part: { type: 'BUILD_FORT', area: area.id }, key: `fort|${area.id}`, score: gain / fort.cost, text: `A fort in ${area.name}`, gain }
    }
    if (step.kind === 'build' && !step.eliteBuilt && e.elites < 3 && !refused.has('elite')) {
      const price = eliteCost(ctx, e)
      if (price <= e.money) {
        e.elites += 1
        e.money -= price
        const gain = ev.value(ctx) - now
        e.money += price
        e.elites -= 1
        if (listening()) others.push({ text: 'An elite marker', worth: gain })
        if (gain > WORTHWHILE && (!best || gain / price > best.score)) best = { part: { type: 'BUILD_ELITE' }, key: 'elite', score: gain / price, text: 'An elite marker', gain }
      }
    }
    if (!best && !Object.values(ctx.g.units).some((u) => u.empireId === e.id)) best = army
    if (!best) break
    if (!best.count || best.count === 1) {
      if (take(best.part)) chosen.push({ text: best.text, worth: best.gain })
      else refused.add(best.key)
      continue
    }
    // All of it or none: the rules may have fewer counters left than money buys.
    const before = { state, parts: parts.length }
    let raised = 0
    while (raised < best.count && take(best.part)) raised++
    if (raised === best.count) {
      chosen.push({ text: best.text, worth: best.gain, key: best.text.replace(/^\d+ /, '') })
      continue
    }
    state = before.state
    parts.length = before.parts
    room.set(best.key, raised)
    if (!raised) refused.add(best.key)
  }
  compared(() => {
    const [from, to] = [readingContext(start), readingContext(state)]
    const { empireId } = first as { empireId: EmpireId }
    return { about: first.kind === 'setup' ? 'What to land with' : 'What to build', empireId, options: optionsOf(chosen, others), because: changeOf(ev, from, to) }
  })
  return { parts, state }
}

interface BuildIdea {
  part: BuildPlanPart
  key: string
  /** Worth for money. */
  score: number
  /** How many of it. */
  count?: number
  /** What it is, and the glory it brings. */
  text: string
  gain: number
}

/** The position's worth with `count` more units of a kind in an area, paid for. */
function withArmy(ctx: Ctx, ev: Evaluator, e: Empire, type: string, area: AreaId, count: number, cost: number): number {
  const ids = Array.from({ length: count }, (_, i) => `ai${i}`)
  for (const id of ids) ctx.g.units[id] = { id, empireId: e.id, type, set: e.counterSet, area, mp: 0 }
  e.money -= count * cost
  const worth = ev.value(ctx)
  e.money += count * cost
  for (const id of ids) delete ctx.g.units[id]
  return worth
}

/** The units to give up when the treasury can't keep them all: those worth least. */
function planUpkeep(state: GameState, ev: Evaluator): BuildPlanPart | null {
  const step = state.game.step
  if (step.kind !== 'maintain') return null
  const ctx = contextFor(state, null)
  const e = ctx.g.empires[step.empireId]
  const units = unitsOf(ctx, e.id)
  const lost: UnitId[] = []
  while (lost.length < units.length && maintenanceCost(ctx, e, new Set(lost)) > moneyForUpkeep(ctx, e, lost.length)) {
    let best: { id: UnitId; value: number } | null = null
    for (const u of units) {
      if (lost.includes(u.id)) continue
      delete ctx.g.units[u.id]
      const value = ev.value(ctx)
      ctx.g.units[u.id] = u
      if (!best || value > best.value) best = { id: u.id, value }
    }
    if (!best) break
    lost.push(best.id)
    delete ctx.g.units[best.id]
  }
  for (const u of units) ctx.g.units[u.id] = u
  // The rules let none go that could be kept: one given up early may be affordable again after the others.
  for (const id of [...lost]) {
    const fewer = lost.filter((x) => x !== id)
    if (maintenanceCost(ctx, e, new Set(fewer)) <= moneyForUpkeep(ctx, e, fewer.length)) lost.splice(lost.indexOf(id), 1)
  }
  // None at all where a card has brought the money since: that has to be said too.
  return { type: 'DISBAND', unitIds: lost }
}

// ---------------------------------------------------------------- moves

export interface PlanMove {
  unitIds: UnitId[]
  leaderIds?: LeaderId[]
  path: AreaId[]
}

interface MoveIdea extends PlanMove {
  gain: number
  /** Others who set out with them, or nobody does: a joint attack. */
  others?: PlanMove[]
}

/**
 * The leaders of an area that could go with units from it: none, or those who
 * are of use on the way or in a battle at the end of it. In a Strategist's
 * own movement only units with a Strategist go (06.074).
 */
function escorts(state: GameState, area: AreaId, empireId: EmpireId): LeaderId[][] {
  const step = state.game.step
  const here = Object.values(state.game.leaders).filter((l) => l.area === area && l.empireId === empireId)
  const strategist = here.find((l) => l.types.includes('strategist'))
  if (step.kind === 'move' && step.strategistOnly) return strategist ? [[strategist.id]] : []
  const useful = here.filter((l) => l.types.some((t) => t === 'tactician' || t === 'strategist' || t === 'explorer'))
  return [[], ...useful.map((l) => [l.id])]
}

/**
 * Units carried over the sea to where they can't march, a ship for each
 * (06.010). No unit of these goes anywhere by itself, so they have to be
 * looked for as a load: until 28 Dec 2026 they weren't, and in 2,868 moves of
 * its own games the computer player never once took a unit across.
 */
function crossings(state: GameState, me: PlayerId, empireId: EmpireId, quick: boolean): PlanMove[] {
  const step = state.game.step
  if (step.kind !== 'move' || step.strategistOnly) return []
  const ctx = readingContext(state)
  const m = ix(ctx)
  const out: PlanMove[] = []
  const strength = (u: Unit) => statsOf(u).front + statsOf(u).support / 2
  for (const area of new Set(unitsOf(ctx, empireId).map((u) => u.area))) {
    const stack = movableUnits(state.game, area).filter((u) => u.empireId === empireId)
    const [ships, army] = [stack.filter((u) => unitType(u.type).cls === 'ship'), stack.filter((u) => CARRIED.has(unitType(u.type).cls))]
    if (!ships.length || !army.length) continue
    army.sort((a, b) => strength(b) - strength(a) || a.type.localeCompare(b.type))
    // A few of the weakest to settle, the strongest to fight, as many as there are ships.
    const most = Math.min(ships.length, army.length)
    const loads = [...new Set(quick ? [1, most] : [1, 2, most - 1, most])].filter((n) => n >= 1 && n <= most)
      .map((n) => [...ships.slice(0, n), ...(n < 2 ? army.slice(-1) : army.slice(0, n))].map((u) => u.id))
    for (const unitIds of loads) {
      const riders = unitIds.slice(unitIds.length / 2)
      const marching = destinations(state, state.game, me, [riders[0]], [])
      for (const [to, path] of destinations(state, state.game, me, unitIds, [])) {
        const holder = state.game.areas[to]?.heldBy
        if (m.area.get(to)!.kind !== 'land' || marching.has(to) || (holder && state.game.empires[holder]?.owner === me)) continue
        out.push({ unitIds, path })
      }
    }
  }
  return out
}

/** What a ship can carry. */
const CARRIED = new Set(['infantry', 'missile', 'cavalry', 'elephant'])

/**
 * Judges a position as it will be once an event in play has taken its units from the areas the empire marched into (engine/conflict.ts `marchToll`).
 * Where units come to is judged before the rules end the movement, so five Aryan Spears once marched into five areas under Guerillas, and the empire was
 * gone (29 Dec 2026).
 */
export function afterToll<T>(ctx: Ctx, id: EmpireId, judge: () => T): T {
  const e = ctx.g.empires[id]
  const toll = e?.eventEffects?.length ? marchToll(ctx, e) : []
  if (!toll.length) return judge()
  const { units, areas } = ctx.g
  const lost = new Set(toll.map((u) => u.id))
  ctx.g.units = Object.fromEntries(Object.entries(units).filter(([, u]) => !lost.has(u.id)))
  const held = new Set(Object.values(ctx.g.units).filter((u) => u.empireId === id).map((u) => u.area))
  ctx.g.areas = Object.fromEntries(Object.entries(areas).map(([a, st]) => [a, st.heldBy === id && !held.has(a) ? { ...st, heldBy: null } : st]))
  try {
    return judge()
  } finally {
    Object.assign(ctx.g, { units, areas })
  }
}

/** A march in words. */
export function marchText(start: GameState, idea: PlanMove & { others?: PlanMove[] }): string {
  const [from, to] = [start.game.units[idea.unitIds[0]].area, idea.path[idea.path.length - 1]]
  const names = ix(readingContext(start)).area
  const type = (id: UnitId) => unitType(start.game.units[id].type)
  // A load is told by what lands, not by its ships.
  const landing = idea.unitIds.filter((id) => type(id).cls !== 'ship')
  const sailing = landing.length > 0 && landing.length < idea.unitIds.length
  const told = sailing ? landing : idea.unitIds
  const kind = new Set(told.map(type)).size > 1 ? 'units' : type(told[0]).name
  const leaders = (idea.leaderIds ?? []).map((id) => start.game.leaders[id]?.name).filter(Boolean)
  const joined = idea.others?.reduce((n, x) => n + x.unitIds.length, 0) ?? 0
  return `${told.length} ${kind} from ${names.get(from)!.name}${sailing ? ' by ship' : ''}${joined ? ` and ${joined} more units` : ''} to ${names.get(to)!.name}${leaders.length ? ` with ${leaders.join(' and ')}` : ''}`
}

/** The moves of a Manoeuvre, each worth more than staying put once the ones before it are made. */
export function planMoves(start: GameState, me: PlayerId, ev: Evaluator, quick = false): { moves: PlanMove[]; state: GameState } {
  const moves: PlanMove[] = []
  let state = start
  const step = state.game.step
  if (step.kind !== 'move') return { moves, state }
  const empireId = step.empireId
  let ctx = contextFor(state, null)
  let now = afterToll(ctx, empireId, () => ev.value(ctx))
  /** What a position is with units come in this way, from where they start: a landing or a river helps the defender. */
  const entering = (way: AreaId[], judge: () => number): number => {
    const { step } = ctx.g
    if (step.kind !== 'move') return judge()
    const { invaded, crossed, crossedBy } = step
    const [last, to] = way.slice(-2)
    const over = wayIn(ctx, last, to)
    if (over === 'sea') step.invaded = [...step.invaded, to]
    else if (over !== 'land') {
      step.crossed = [...step.crossed, to]
      step.crossedBy = { ...step.crossedBy, [to]: [...new Set([...(step.crossedBy?.[to] ?? []), over])] }
    }
    const v = judge()
    Object.assign(step, { invaded, crossed, crossedBy })
    return v
  }
  /** What a move would be worth: the units are put where they'd go, without asking the rules. */
  const worth = (unitIds: UnitId[], leaderIds: LeaderId[], path: AreaId[], others: PlanMove[] = []): number => {
    const to = path[path.length - 1]
    const pieces = [...unitIds.map((id) => ctx.g.units[id]), ...leaderIds.map((id) => ctx.g.leaders[id])]
    if (pieces.some((u) => !u)) return -Infinity
    const from = pieces.map((u) => u.area)
    for (const u of pieces) u.area = to
    const v = entering([from[0], ...path], () => (others.length ? worth(others[0].unitIds, others[0].leaderIds ?? [], others[0].path, others.slice(1)) : afterToll(ctx, empireId, () => ev.value(ctx)) - now))
    pieces.forEach((u, i) => (u.area = from[i]))
    return v
  }
  /**
   * What units with a Strategist could win on top by marching on: units with one move again once everybody has (06.074). One stays to hold where
   * they came to.
   */
  const marchingOn = (unitIds: UnitId[], leaderIds: LeaderId[], path: AreaId[], gain: number): number => {
    if (!WEIGHTS.marshal || step.strategistOnly || unitIds.length < 2 || !leaderIds.some((id) => state.game.leaders[id]?.types.includes('strategist'))) return 0
    const m = ix(ctx)
    const to = path[path.length - 1]
    let most = 0
    for (const next of m.neighbours.get(to) ?? []) {
      const holder = state.game.areas[next]?.heldBy
      if (m.area.get(next)!.kind !== 'land' || wayIn(ctx, to, next) === 'sea' || (holder && state.game.empires[holder]?.owner === me)) continue
      most = Math.max(most, worth(unitIds.slice(0, 1), [], path, [{ unitIds: unitIds.slice(1), leaderIds, path: [...path, next] }]) - gain)
    }
    return WEIGHTS.marshal * most
  }
  // Every way to send part of a stack somewhere, as the map stands before anyone moves.
  const ideas: MoveIdea[] = []
  const standing = sorted(readingContext(state)).unitsByArea!
  /** Who could come to an area held by an enemy: from where, all the units of a type, and by what way. */
  const arrivals = new Map<AreaId, { from: AreaId; unitIds: UnitId[]; path: AreaId[] }[]>()
  /**
   * Attacks with units of several types, or from several areas: each by itself often looks hopeless where together they
   * would win. The strongest stack goes first, then the next one joins, and so on; one unit stays where the area would be left empty (06.021).
   */
  const jointAttacks = (): MoveIdea[] => {
    const strength = (id: UnitId) => statsOf(ctx.g.units[id]).front + statsOf(ctx.g.units[id]).support / 2
    return [...arrivals].flatMap(([, coming]) => {
      const stacks = [...new Set(coming.map((x) => x.from))].map((from) => {
        const parts = coming.filter((x) => x.from === from)
        const ids = parts.flatMap((x) => x.unitIds).sort((a, b) => strength(b) - strength(a))
        const stay = ids.length === unitsOf(ctx, empireId).filter((u) => u.area === from).length && !mayVacate(ctx, ctx.g.empires[empireId]) ? ids[ids.length - 1] : null
        return { might: ids.reduce((n, id) => n + (id === stay ? 0 : strength(id)), 0), moves: parts.map(({ unitIds, path }): PlanMove => ({ unitIds: unitIds.filter((id) => id !== stay), path })).filter((x) => x.unitIds.length) }
      }).filter((x) => x.moves.length).sort((a, b) => b.might - a.might)
      return stacks.slice(0, JOINING).flatMap((_, i): MoveIdea[] => {
        const [first, ...others] = stacks.slice(0, i + 1).flatMap((x) => x.moves)
        // Units of one type from one area are looked at anyway.
        if (!others.length) return []
        // A leader beside the strongest of them goes along where that is better: until 30 Dec 2026 none was looked at, and a Tactician stayed at home in 156 of 231 such attacks.
        const led = WEIGHTS.led ? escorts(state, ctx.g.units[first.unitIds[0]].area, empireId) : [[]]
        return led.map((leaderIds) => ({ ...first, ...(leaderIds.length ? { leaderIds } : {}), others, gain: worth(first.unitIds, leaderIds, first.path, others) }))
      })
    })
  }
  /**
   * Units moving up: one with nothing free in its reach takes the place of the only unit of an area nearer to free land, which marches on. Each of the
   * two moves by itself is worth nothing or gives an area away, so an empire with its spare units at the back stayed as it was: the Hittites, beside
   * their empty homeland, for five turns (28 Dec 2026).
   */
  const relays = (): MoveIdea[] => {
    const m = ix(ctx)
    const stacks = new Map<AreaId, Unit[]>()
    for (const u of unitsOf(ctx, empireId)) stacks.set(u.area, [...(stacks.get(u.area) ?? []), u])
    const ways = (area: AreaId, wanted: (to: AreaId) => boolean) => {
      const stack = movableUnits(state.game, area).filter((u) => u.empireId === empireId)
      return [...new Set(stack.map((u) => u.type))].flatMap((type) => {
        const { id } = stack.find((u) => u.type === type)!
        return [...destinations(state, state.game, me, [id], [])].filter(([to]) => wanted(to)).map(([to, path]) => ({ id, to, path }))
      })
    }
    const single = (a: AreaId) => m.area.get(a)?.kind === 'land' && state.game.areas[a]?.heldBy === empireId && stacks.get(a)?.length === 1
    const [front, back] = [[...stacks.keys()].filter(single), [...stacks].filter(([, us]) => us.length > 1).map(([a]) => a)]
    const free = front.flatMap((from) => ways(from, (to) => m.area.get(to)!.kind === 'land' && !state.game.areas[to]?.heldBy && !stacks.has(to) && !standing.get(to)?.length).map((x) => ({ ...x, from })))
    const relief = back.flatMap((from) => ways(from, (to) => free.some((x) => x.from === to)))
    return free.flatMap((x) => {
      const y = relief.find((r) => r.to === x.from)
      return y ? [{ unitIds: [y.id], path: y.path, others: [{ unitIds: [x.id], path: x.path }], gain: worth([y.id], [], y.path, [{ unitIds: [x.id], path: x.path }]) }] : []
    })
  }
  for (const area of new Set(unitsOf(ctx, empireId).map((u) => u.area))) {
    const stack = movableUnits(state.game, area)
    const all = unitsOf(ctx, empireId).filter((u) => u.area === area).length
    for (const type of new Set(stack.map((u) => u.type))) {
      const alike = stack.filter((u) => u.type === type).map((u) => u.id)
      const sizes = quick ? [1, all - 1] : [1, 2, 3, all - 1, all]
      for (const leaderIds of quick ? escorts(state, area, empireId).slice(0, 1) : escorts(state, area, empireId)) {
        for (const [to, path] of destinations(state, state.game, me, [alike[0]], leaderIds)) {
          // Marching about in one's own land wins nothing, but where a threat is to be met (./goals/security.ts), or on the way to somewhere (./goals/runaway.ts).
          // Nor in the land of another empire of one's own, which it never attacks (Lior, 27 Dec 2026).
          const holder = state.game.areas[to]?.heldBy
          // Who has marched already stays: it would only go to and fro.
          if (holder && state.game.empires[holder]?.owner === me && !(holder === empireId && ev.onTheWay(to) && alike.every((id) => !state.game.units[id].mp))) continue
          // All of them, where they'd have to fight.
          const foes = WEIGHTS.together && standing.get(to)?.some((u) => u.empireId !== empireId)
          if (foes && !leaderIds.length) arrivals.set(to, [...(arrivals.get(to) ?? []), { from: area, unitIds: alike, path }])
          for (const n of new Set(foes ? [...sizes, all] : sizes)) {
            if (n < 1 || n > alike.length) continue
            const unitIds = alike.slice(0, n)
            const gain = worth(unitIds, leaderIds, path)
            ideas.push({ unitIds, ...(leaderIds.length ? { leaderIds } : {}), path, gain: gain + marchingOn(unitIds, leaderIds, path, gain) })
          }
        }
      }
    }
  }
  if (WEIGHTS.together) ideas.push(...jointAttacks())
  if (WEIGHTS.relay) ideas.push(...relays())
  if (WEIGHTS.ferry) ideas.push(...crossings(state, me, empireId, quick).map((x) => ({ ...x, gain: worth(x.unitIds, [], x.path) })))
  // The best first; the gain of the rest only ever needs working out again when it comes to the top.
  const named = (idea: MoveIdea | PlanMove, worth: number): Idea => ({ text: marchText(start, idea), worth, key: `${start.game.units[idea.unitIds[0]].area}|${idea.path[idea.path.length - 1]}` })
  const chosen: Idea[] = []
  let left = ideas.filter((i) => i.gain > WORTHWHILE).sort((a, b) => b.gain - a.gain)
  for (let tries = 0; left.length && tries < 200 && moves.length < 30; tries++) {
    const [idea, ...rest] = left
    left = rest
    // Units already sent are replaced by others of their stack; a leader goes once.
    const gone = new Set(moves.flatMap((m) => m.unitIds))
    const { leaderIds = [], others = [] } = idea
    if (others.some((x) => x.unitIds.some((id) => gone.has(id)))) continue
    if (leaderIds.some((id) => moves.some((m) => m.leaderIds?.includes(id)))) continue
    let unitIds = idea.unitIds
    if (unitIds.some((id) => gone.has(id))) {
      if (idea.others) continue
      const spare = state.game.units[unitIds[0]] ? movableUnits(state.game, start.game.units[unitIds[0]].area).filter((x) => x.empireId === empireId && !gone.has(x.id)) : []
      const others = unitIds.map((id) => {
        const at = spare.findIndex((x) => x.type === start.game.units[id].type)
        return at < 0 ? null : spare.splice(at, 1)[0].id
      })
      if (others.includes(null)) continue
      unitIds = others as UnitId[]
    }
    const plain = worth(unitIds, leaderIds, idea.path, others)
    const gain = plain + (others.length ? 0 : marchingOn(unitIds, leaderIds, idea.path, plain))
    if (gain <= WORTHWHILE) continue
    if (left.length && gain < left[0].gain - 1e-9) {
      left = [...left, { ...idea, unitIds, gain }].sort((a, b) => b.gain - a.gain)
      continue
    }
    const part: PlanMove = { unitIds, ...(leaderIds.length ? { leaderIds } : {}), path: idea.path }
    const next = [part, ...others].reduce<GameState | null>((s, x) => s && after(s, { type: 'MOVE', playerId: me, ...x }), state)
    // A move can end the movement (a stop, a special): the plan ends with it.
    if (!next) continue
    moves.push(part, ...others)
    chosen.push(named(others.length ? idea : part, gain))
    state = next
    if (state.game.step.kind !== 'move') break
    ctx = contextFor(state, null)
    now = afterToll(ctx, empireId, () => ev.value(ctx))
  }
  // The rules have the last word on the whole plan: what the end of the movement does to it can't be worse than staying put.
  if (moves.length && state.game.step.kind === 'move') {
    const [stayed, went] = [start, state].map((s) => after(s, { type: 'END_MOVEMENT', playerId: me }))
    if (stayed && went && ev.value(readingContext(went)) < ev.value(readingContext(stayed)) - 1e-6) {
      moves.length = 0
      chosen.length = 0
      state = start
    }
  }
  compared(() => ({ about: 'Where to move', empireId, options: optionsOf(chosen, ideas.map((i) => named(i, i.gain)), undefined, 'Stay put'), because: changeOf(ev, readingContext(start), readingContext(state)) }))
  return { moves, state }
}

// ---------------------------------------------------------------- civilise

/**
 * The parts of a Civilise. The stages go one way (engine/civilise.ts STAGES),
 * so each is emptied of what is worth doing before the next. A leader drawn
 * from the cup can't be foreseen, nor anything else that is up to chance: the
 * plan stops there (`draw`), and the rest is planned once it is seen.
 */
export function planCivilise(start: GameState, me: PlayerId, ev: Evaluator, quick = false): { parts: CivilisePart[]; draw: boolean; state: GameState } {
  const parts: CivilisePart[] = []
  let state = start
  const step = state.game.step
  if (step.kind !== 'civilise') return { parts, draw: false, state }
  const empireId = step.empireId
  const [chosen, others]: Idea[][] = [[], []]
  const tell = () => compared(() => {
    const fresh = new Set(empireId ? [empireId] : [])
    return { about: 'What to do with its Civilise', ...(empireId ? { empireId } : {}), options: optionsOf(chosen, others), because: changeOf(ev, readingContext(start), readingContext(state), fresh) }
  })
  // The religion it goes for (./player.ts `WAYS`): its temples are worth building for the place they lead to, most where the income they count by is highest,
  // though the first may pay nothing. In game 12 of the eighth round (29 Dec 2026) an empire promised itself 3 glory by its third temple for six turns
  // and never built the second.
  const goal = WEIGHTS.greedy && WEIGHTS.devout > 1 && empireId ? ev.potentialOf(empireId).religion : undefined
  const devout = (part: CivilisePart, next: GameState): number => {
    if (!goal || goal.leave || !empireId) return 0
    if (part.type === 'BUILD_TEMPLE' && part.religion === goal.religion) return 2 + 0.2 * areaIncome(readingContext(next), next.game.empires[empireId], part.area)
    return part.type === 'ADOPT' && ARTEFACT_BY_ID[part.artefact]?.religion === goal.religion ? 3 : 0
  }
  for (const stage of STAGES.slice(step.stage)) {
    if (stage === 'leaders' && empireId && !quick) {
      // A Philosopher or an Artist is worth having whoever they are; the cup's are free.
      const s = state.game.step
      const ctx = readingContext(state)
      // One of its own by name first: who they are is known, and the cup's are still there next time.
      const named = leaderOutlook(ctx, ctx.g.empires[empireId]).named.flatMap(({ name }) => landAreasOf(ctx, empireId).sort((a, b) => ctx.g.areas[b].city - ctx.g.areas[a].city).slice(0, 5).map((area): CivilisePart => ({ type: 'PROMOTE_NAMED', name, area })))
        .flatMap((part) => {
          const next = after(state, { ...part, playerId: me } as GameAction)
          return next ? [{ part, next, value: ev.value(readingContext(next), new Set([empireId])) }] : []
        })
        .sort((a, b) => b.value - a.value)[0]
      if (named) {
        const gain = named.value - ev.value(ctx, new Set([empireId]))
        parts.push(named.part)
        if (listening()) chosen.push({ text: partText(state, named.part).text, worth: gain })
        state = named.next
        continue
      }
      if (s.kind === 'civilise' && !s.used.includes('promote') && leaderNumber(ctx, ctx.g.empires[empireId]) > s.leaderDraws && after(state, { type: 'DRAW_LEADER', playerId: me })) {
        parts.push({ type: 'DRAW_LEADER' })
        tell()
        said(() => 'It always draws the leaders it may: the cup’s are free.')
        return { parts, draw: true, state }
      }
    }
    for (let i = 0; i < 6; i++) {
      const ctx = readingContext(state)
      const plain = ev.value(ctx, new Set(empireId ? [empireId] : []))
      // The temple to come counts on both sides: a religion isn't given up right after it was adopted for one, nor adopted for a temple of the faith it
      // already follows (the Celts took up Judaism for a Pantheism temple in Hungary, 29 Dec 2026).
      const now = (stage === 'adopt' || stage === 'discard') && (WEIGHTS.foresee || WEIGHTS.greedy) ? Math.max(plain, ...withTemple(state, me, ev, new Set(empireId ? [empireId] : []))) : plain
      let best: { part: CivilisePart; next: GameState; gain: number } | null = null
      for (const part of civiliseIdeas(state, me, empireId, stage, quick)) {
        const next = after(state, { ...part, playerId: me } as GameAction)
        if (!next || next.game.step.kind !== 'civilise') continue
        const fresh = new Set([...(empireId ? [empireId] : []), ...('empireId' in part ? [part.empireId] : []), ...('secondEmpireId' in part && part.secondEmpireId ? [part.secondEmpireId] : [])])
        const then = Math.max(ev.value(readingContext(next), fresh), ...((WEIGHTS.foresee || WEIGHTS.greedy) && stage === 'adopt' ? withTemple(next, me, ev, fresh) : []))
        const gain = then - (fresh.size > 1 ? ev.value(ctx, fresh) : now) + devout(part, next)
        if (listening()) others.push({ ...partText(state, part), worth: gain })
        if (gain > WORTHWHILE && (!best || gain > best.gain)) best = { part, next, gain }
      }
      if (!best) break
      parts.push(best.part)
      if (listening()) chosen.push({ text: partText(state, best.part).text, worth: best.gain })
      // What it draws decides what can come after it, so the plan ends there and goes on once that is seen.
      const drew = drawsFor(state, { ...best.part, playerId: me } as GameAction)
      state = best.next
      if (drew || state.game.reaction || state.game.window || state.game.choices?.length) {
        tell()
        return { parts, draw: true, state }
      }
    }
  }
  tell()
  return { parts, draw: false, state }
}

/** What a religion just adopted is worth with a first temple too, the best few areas tried: that comes at a later stage of the same action, and by itself a new faith may only feed the others who follow it. */
function withTemple(state: GameState, me: PlayerId, ev: Evaluator, fresh: ReadonlySet<EmpireId>): number[] {
  const step = state.game.step
  if (step.kind !== 'civilise' || !step.empireId) return []
  return civiliseIdeas(state, me, step.empireId, 'temples', true).flatMap((part) => {
    const next = after(state, { ...part, playerId: me } as GameAction)
    return next ? [ev.value(readingContext(next), fresh)] : []
  })
}

/** A part of a Civilise in words, for ./thoughts.ts. */
function partText(state: GameState, part: CivilisePart): Omit<Idea, 'worth'> {
  const g = state.game
  const area = (a: AreaId) => ix(readingContext(state)).area.get(a)!.name
  const empire = (id: EmpireId) => g.empires[id]?.name ?? 'an empire'
  switch (part.type) {
    case 'PLAY_ARTEFACT': {
      const own = 'area' in part && part.area ? ` in ${area(part.area)}` : ` on the ${empire(part.empireId)}`
      return { text: `${ARTEFACT_BY_ID[cardById(part.cardId).artefact]?.name ?? 'An artefact'}${own}`, openly: `An artefact${own}` }
    }
    case 'ADOPT':
      return { text: `Adopt ${ARTEFACT_BY_ID[part.artefact]?.name ?? 'a religion'} from the ${empire(part.fromEmpireId)}` }
    case 'DISCARD_FAITH':
      return { text: `Give up ${ARTEFACT_BY_ID[part.artefact]?.name ?? 'a religion'}` }
    case 'PROMOTE_NAMED':
      return { text: `Promote ${part.name} in ${area(part.area)}` }
    case 'FOUND_RELIGION':
      return { text: `Start ${ARTEFACT_BY_ID[part.artefact]?.name ?? 'a religion'}` }
    case 'MODERNISE':
      return { text: `Modernise ${unitType(g.units[part.unitIds[0]]?.type ?? part.toType).name} to ${unitType(part.toType).name}` }
    case 'FREE_DISORDER':
      return { text: `Restore order in ${area(part.area)} for free` }
    case 'PAY_DISORDER':
      return { text: `Restore order in ${part.areas.map(area).join(' and ')}` }
    case 'URBANISE':
      return { text: `Build a city in ${part.areas.map(area).join(' and ')}` }
    case 'BUILDER':
      return { text: `A Builder’s city in ${area(part.area)}` }
    case 'BUILD_TEMPLE':
      return { text: `A temple in ${area(part.area)}` }
    default:
      return { text: 'Draw a leader' }
  }
}

/** What could be done at one stage; the rules sort out what may. */
function civiliseIdeas(state: GameState, me: PlayerId, empireId: EmpireId | null, stage: (typeof STAGES)[number], quick: boolean): CivilisePart[] {
  const ctx = readingContext(state)
  const g = ctx.g
  const e = empireId ? g.empires[empireId] : null
  const lands = e ? landAreasOf(ctx, e.id).sort((a, b) => g.areas[b].city - g.areas[a].city) : []
  const out: CivilisePart[] = []
  switch (stage) {
    case 'cards':
      for (const cardId of g.players[me].hand) {
        // The quick plan looks at a religion the empire's own card scores: it can be worth the action by itself.
        // By the glory alone an artefact counts too, where its card scores them.
        if (quick && !(e && scoredReligions(ctx, e).includes(ARTEFACT_BY_ID[cardById(cardId).artefact]?.religion ?? 'none')) && !(e && WEIGHTS.greedy && ARTEFACT_BY_ID[cardById(cardId).artefact]?.kind !== 'religion' && gloryCategoriesOf(ctx, e).some((c) => c.kind === 'artefacts'))) continue
        const colour = ARTEFACT_BY_ID[cardById(cardId).artefact]?.colour
        // Red ones cost whoever holds them glory (11.009): for the others.
        if (colour === 'red') for (const x of Object.values(g.empires)) { if (x.owner !== me) out.push({ type: 'PLAY_ARTEFACT', cardId, empireId: x.id }) }
        // The Egyptians went for Just rule and 1 glory with a place free that nobody else in the hand could fill (31 Dec 2026).
        else if (e && !(WEIGHTS.thrift && toStart(state, me, cardId))) for (const area of [undefined, ...lands.slice(0, 3)]) out.push({ type: 'PLAY_ARTEFACT', cardId, empireId: e.id, ...(area ? { area } : {}) })
      }
      break
    case 'adopt':
      // A government as well (08.031). In two full games (30 Dec 2026) 172 of 543 Civilises could have taken one up from an empire in Range, and as only religions were tried none did.
      if (e) for (const x of Object.values(g.empires)) for (const artefact of x.id === e.id ? [] : WEIGHTS.govern ? adoptable(x) : religionsOf(x)) out.push({ type: 'ADOPT', artefact, fromEmpireId: x.id })
      // A Religious leader can start one with no card and nobody else's.
      if (e && leadersOf(ctx, e.id).some((l) => l.types.includes('religious'))) for (const x of Object.values(ARTEFACT_BY_ID)) if (x.kind === 'religion') out.push({ type: 'FOUND_RELIGION', artefact: x.id })
      break
    case 'discard':
      // One it follows without leading may only feed the others. With its card in hand, in peace.
      if (e && WEIGHTS.fed) for (const artefact of religionsOf(e)) for (const cardId of [undefined, g.players[me].hand.find((c) => cardById(c).artefact === artefact)]) out.push({ type: 'DISCARD_FAITH', artefact, ...(cardId === undefined ? {} : { cardId }) })
      break
    case 'modernise':
      if (!e) break
      for (const from of new Set(unitsOf(ctx, e.id).map((u) => u.type))) {
        const unitIds = unitsOf(ctx, e.id).filter((u) => u.type === from).map((u) => u.id)
        for (const to of UNIT_TYPES) if (to.id !== from && to.line === unitType(from).line && !isDowngrade(from, to.id)) out.push({ type: 'MODERNISE', unitIds, toType: to.id })
      }
      break
    case 'disorder':
      if (e) {
        const areas = areasOf(ctx, e.id).filter((a) => g.areas[a].disordered)
        for (const a of areas) out.push({ type: 'FREE_DISORDER', via: 'greatPyramid', area: a }, { type: 'FREE_DISORDER', via: 'summerPalace', area: a }, { type: 'PAY_DISORDER', areas: [a] })
        // All at once too: only an empire without any can adopt a religion.
        if (areas.length > 1) out.push({ type: 'PAY_DISORDER', areas })
      }
      break
    case 'urbanise': {
      const some = quick ? lands.slice(0, 5) : lands
      for (const a of some) out.push({ type: 'URBANISE', areas: [a] }, { type: 'BUILDER', area: a, what: 'city' })
      // Two fertile areas go together (08.044).
      if (!quick) some.forEach((a, i) => some.slice(i + 1).forEach((b) => out.push({ type: 'URBANISE', areas: [a, b] })))
      break
    }
    case 'temples':
      if (e && ctx.opts.deusVult) for (const religion of religionsOf(e)) for (const area of quick ? lands.slice(0, 5) : lands) out.push({ type: 'BUILD_TEMPLE', area, religion })
      break
  }
  return out
}

/** What others can take up from an empire: its religions and its government. */
const adoptable = (x: Empire): string[] => x.cardArtefacts.filter((id) => ARTEFACT_BY_ID[id]?.kind)

/** The religions that score on an empire's card. */
const scoredReligions = (ctx: Ctx, e: Empire): string[] => gloryCategoriesOf(ctx, e).flatMap((c) => (c.kind === 'religion' && c.religion ? [c.religion] : []))

// ---------------------------------------------------------------- starting an empire

export interface StartIdea {
  action: Extract<GameAction, { type: 'START_EMPIRE' }>
  value: number
  /** The empire it makes, and the position with its first units on the map. */
  id: EmpireId | null
  built: GameState
}

/** The empires that could be started from the hand, the one with the most glory in it first, each judged with its units on the map. */
export function rankStarts(state: GameState, me: PlayerId, ev: Evaluator, quick = false): StartIdea[] {
  const ctx = readingContext(state)
  const ideas: { action: StartIdea['action']; next: GameState; id: EmpireId | null; value: number }[] = []
  const counterSet = matchingCounterSet(state, me)
  if (!counterSet) return []
  for (const cardId of new Set(ctx.g.players[me].hand)) {
    const card = cardById(cardId)
    try {
      if ('problem' in startAge(ctx, card)) continue
      const starts = picksStart(ctx, card) ? startOptions(ctx, card) : [undefined]
      const beside = startBeside(ctx, card)[0]?.empireId
      // Spread over the choices rather than the first few, which lie side by side.
      const every = Math.max(1, Math.floor(starts.length / (quick ? 3 : 8)))
      for (const [i, areas] of starts.entries()) {
        if (i % every) continue
        const plain: StartIdea['action'] = { type: 'START_EMPIRE', playerId: me, cardId, counterSet, ...(areas ? { starts: areas } : {}) }
        const choices = beside ? [plain, { ...plain, beside }] : [plain]
        for (const action of choices) {
          const next = pastWindows(after(state, action))
          if (!next) continue
          const id = Object.keys(next.game.empires).find((x) => !ctx.g.empires[x]) ?? null
          ideas.push({ action, next, id, value: ev.value(readingContext(next), new Set(), id) })
          break
        }
      }
    } catch {
      // A start the engine can't list isn't offered.
    }
  }
  ideas.sort((a, b) => b.value - a.value)
  // By the glory alone (./player.ts `bestStart`) any card may turn out the best, so none is left out for looking worse at first.
  // Nor any place of a card that offers several: the one with the most units is seldom the one nearest to the land the card pays for. So the best place
  // of each card first, then the second best of each, and so on.
  const nth = (x: (typeof ideas)[number]) => ideas.slice(0, ideas.indexOf(x)).filter((y) => y.action.cardId === x.action.cardId).length
  const looked = WEIGHTS.greedy ? ideas.map((x) => ({ x, n: nth(x) })).filter(({ n }) => !quick || n < 1).sort((a, b) => a.n - b.n).map(({ x }) => x) : ideas
  const ranked = looked
    .slice(0, WEIGHTS.greedy ? (quick ? 8 : 16) : quick ? 3 : 8)
    .map(({ action, next, id }) => ({ action, id, built: quietly(() => planBuilds(next, me, ev)).state }))
    // One that would end its set-up without a unit is wiped out at once.
    .filter(({ id, built }) => Object.values(built.game.units).some((u) => u.empireId === id))
    .map(({ action, id, built }) => ({ action, id, built, value: ev.value(readingContext(built)) }))
    .sort((a, b) => b.value - a.value)
  compared(() => {
    const now = ev.value(ctx)
    const names = ranked.map(({ action, value }): Idea => {
      const { name } = cardById(action.cardId).empire
      const at = action.starts?.length ? ` in ${action.starts.map((a) => ix(ctx).area.get(a)!.name).join(' and ')}` : ''
      return { text: `Start the ${name}${at}`, openly: 'Start another empire', key: String(action.cardId), worth: value - now }
    })
    const [first] = ranked
    const start = first && first.value > now ? names[0] : null
    const nothing: Idea = { text: 'Start none', worth: 0 }
    return { about: 'Which empire to start', options: optionsOf(start ? [{ ...start, openly: undefined }] : [nothing], start ? [...names, nothing] : names), because: start ? changeOf(ev, ctx, readingContext(first.built)) : [] }
  })
  return ranked
}

/** Whether the empire on a card could be started now. */
export function startable(ctx: Ctx, cardId: number): boolean {
  try {
    return !('problem' in startAge(ctx, cardById(cardId)))
  } catch {
    return false
  }
}

/** The cards in the hand whose empire would be worth starting now, worked out once per decision. */
export function promising(state: GameState, me: PlayerId, ev: Evaluator): ReadonlySet<number> {
  let known = ev.promising
  if (!known) {
    const full = readingContext(state)
    const [old] = empiresOf(full, me).length < maxEmpires(full) ? [] : [...ev.futures.keys()].filter((id) => ev.doneFor(id))
    const ctx = old ? without(state, old) : full
    const marker: ActionMarker = { id: 'ai-start', owner: me, face: 'start', empireId: null, flipped: true, usedAs: 'start' }
    const { window: _, ...g } = ctx.g
    const starting: GameState = { ...state, pendingPlayerIds: [me], game: { ...g, markers: [marker], step: { kind: 'startEmpire', marker: marker.id, player: me } } }
    const now = ev.value(ctx)
    known = new Set(roomFor(ctx, me, ev) ? quietly(() => rankStarts(starting, me, ev, true)).filter((x) => x.value > now).map((x) => x.action.cardId) : [])
    ev.promising = known
  }
  return known
}

/** How much a card is worth keeping: to trade with, and for the empire on it if it could be started now or soon. */
export function cardWorth(state: GameState, me: PlayerId, cardId: number): number {
  const ctx = readingContext(state)
  const card = cardById(cardId)
  const age = gameAge(ctx)
  const glory = card.empire.glory.reduce((n, c) => n + (c.n ?? 1), 0)
  const soon = startable(ctx, cardId) ? 1 : card.empire.ages.includes(age + 1) ? 0.5 : 0
  // With every place taken a card may wait long, but not where an old empire could make way: in the long game (29 Dec 2026) Turkey and Saudi Arabia were given
  // up on turn 44, with their modern units, a turn before a place would have been free.
  const chance = freePlaces(ctx, me) > 0 ? soon : empiresOf(ctx, me).some((e) => goesByRecord(ctx, e.id)) ? Math.max(0.3, 0.7 * soon) : 0.3
  return card.value / 7 + chance * (0.5 + glory / 12)
}

/** The same with its event, on the same scale, where the card would leave the hand for good. */
export const cardWithEvent = (state: GameState, me: PlayerId, cardId: number): number =>
  cardWorth(state, me, cardId) + (WEIGHTS.thrift ? eventWorth(cardId, turnsLeft(readingContext(state))) / A_CARD : 0)

/**
 * Places the player has for another empire, with those that are about to be: of the empires whose Discard marker is down. The Irish and the Mauryans were spent
 * with the Hittites' already placed, and the place then stayed empty for two turns.
 */
export const freePlaces = (ctx: Ctx, me: PlayerId): number =>
  maxEmpires(ctx) - empiresOf(ctx, me).filter((e) => !(WEIGHTS.thrift && ctx.g.markers.some((m) => m.owner === me && m.empireId === e.id && m.face === 'discard'))).length

/** Whether a card is needed to fill a free place: no other in the hand could start in its stead. The Akkadians were once played for a small event with the Start marker already down for them. */
export function toStart(state: GameState, me: PlayerId, cardId: number): boolean {
  const ctx = readingContext(state)
  const free = freePlaces(ctx, me)
  return free > 0 && startable(ctx, cardId) && ctx.g.players[me].hand.filter((id) => startable(ctx, id)).length <= free
}

/** Whether the player could take another empire: there is room, or one done for to give up for it. */
const roomFor = (ctx: Ctx, me: PlayerId, ev: Evaluator): boolean => empiresOf(ctx, me).length < maxEmpires(ctx) || [...ev.futures.keys()].some((id) => ev.doneFor(id))

/** The position with an empire given up. */
export function without(state: GameState, empireId: EmpireId): Ctx {
  const ctx = contextFor(state, null)
  const { g } = ctx
  for (const u of Object.values(g.units)) if (u.empireId === empireId) delete g.units[u.id]
  for (const l of leadersOf(ctx, empireId)) delete g.leaders[l.id]
  // Its land is free. Left in the hands of an empire that is no more, every thought about the one to follow broke off there and the plain bot set it up.
  for (const a of Object.values(g.areas)) if (a.heldBy === empireId) a.heldBy = null
  delete g.empires[empireId]
  return ctx
}

/** Whether the player wants an empire that no card in hand gives, though there is room for one. */
export function searchesEmpire(state: GameState, me: PlayerId, ev: Evaluator): boolean {
  const ctx = readingContext(state)
  return roomFor(ctx, me, ev) && !promising(state, me, ev).size
}

/**
 * The cards to give up at a Destiny: with room for another empire and none in
 * the hand worth starting, all of them; else only the useless, and the best few
 * stay to trade with. In 114 of its own games players with one or two empires
 * kept their hand in four of ten such turns though none of it could be started
 * (28 Dec 2026).
 */
export function unwanted(state: GameState, me: PlayerId, ev: Evaluator): number[] {
  const ctx = readingContext(state)
  const hand = ctx.g.players[me].hand
  const searching = searchesEmpire(state, me, ev)
  if (searching && (WEIGHTS.redraw >= 2 || (WEIGHTS.redraw && !empiresOf(ctx, me).length))) return [...hand]
  // A Destiny with a full hand draws only for what is given up, so any card worth less than one from the deck goes: in a full game six Destinies with
  // cards of the third and fourth age in the hand changed nothing.
  const usual = WEIGHTS.sense && !searching ? ALL_CARDS.reduce((n, c) => n + cardWithEvent(state, me, c.id), 0) / ALL_CARDS.length : 0
  const least = searching ? 0.8 : usual || 0.35
  return hand
    // An empire that could be started but had better not be is no reason to keep its card.
    .map((id) => ({ id, worth: searching && startable(ctx, id) ? cardById(id).value / 7 : cardWithEvent(state, me, id) }))
    .sort((a, b) => b.worth - a.worth)
    .slice(searching ? 2 : usual ? 0 : 3)
    .filter((c) => c.worth < least && !(WEIGHTS.thrift && !searching && toStart(state, me, c.id)))
    .map((c) => c.id)
}

/** The chance that a card the player hasn't seen carries an empire that could be started now. */
export function startChance(state: GameState, me: PlayerId): number {
  const ctx = readingContext(state)
  const g = ctx.g
  const seen = new Set([...g.players[me].hand, ...g.discard, ...Object.values(g.empires).map((e) => e.cardId)])
  const unseen = g.cardIds.filter((id) => !seen.has(id))
  return unseen.length ? unseen.filter((id) => startable(ctx, id)).length / unseen.length : 0
}
