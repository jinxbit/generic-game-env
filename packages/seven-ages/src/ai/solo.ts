// An empire's own moves played out several turns deep while the map stands
// still (Lior, 2 Jan 2027: "I wonder if the ai can be super tactical - play
// out their moves alone, assuming the map stays the same", and "The idea that
// each turn it recalculates based on the board position").
//
// A combination was never found one action at a time: a build, two marches and
// a battle for a rival's best land brought nothing until the last of them. Here
// whole combinations are played by the rules. At each turn the empire may do
// what it would do anyway with each action, or build for and march on one of the
// areas that pay its rivals most (./analysis/prepare.ts `marksOf`), and the best
// few lines are played on. Each is worth the glory its player gains and rivals
// lose at the Harvests on the way, and what that comes to afterwards.
//
// Rivals do move, so a line is never followed blindly: only its next step is
// taken, and the search starts anew from the board as it is then, before the
// markers are placed and again when a march or a build is made.
//
// With WEIGHTS.jointly the best lines of all of a player's empires are then played
// side by side (`soloTogether`), as one may take what another was going for.
//
// ./ahead.ts is the simple version of 28 Dec: one line for each first action,
// each step as its one look ahead would have it.

import { createRandom } from '@game-platform/sdk'
import type { Ctx } from '../engine/context.ts'
import { ix, landAreasOf, statsOf, unitType } from '../engine/query.ts'
import { contextFor, gameDefinition, pendingOf, readingContext, type GameState } from '../rules.ts'
import type { ActionKind, AreaId, BuildPlanPart, EmpireId, GameAction, PlayerId, Unit } from '../types.ts'
import { ACTIONS } from '../engine/turn.ts'
import { buildOptions } from '../view/buildOptions.ts'
import { movableUnits } from '../view/movePlanner.ts'
import { alone, FIRST, type Outcome, type Player } from './ahead.ts'
import { firstMarch, hostsOf, setOut, strengthBy } from './analysis/campaign.ts'
import { type Mark, prepared } from './analysis/prepare.ts'
import { sorted, turnsLeft, winOdds } from './evaluate.ts'
import { glance } from './events.ts'
import { lasting } from './goals/life.ts'
import { after, type PlanMove } from './plans.ts'
import { imagined } from './rehearse.ts'
import { tuned, WEIGHTS } from './weights.ts'

/** What ./player.ts gives it, which goes by this file. */
export interface Table extends Player {
  /** Glory at a Harvest that the player gains and its rivals lose from one position to another. */
  gain: (from: Ctx, me: PlayerId, turns: number) => (then: Ctx) => number
  marks: (ctx: Ctx, me: PlayerId, id: EmpireId, turns: number) => Mark[]
}

/** One turn of a line: what it does, and the area that is for, if any. */
export interface Step { action: ActionKind; aim: AreaId | null }

/** A line played so far, and what it is worth: with what its army promises on the way (`hope`) for which lines are played on. */
interface Line { state: GameState; steps: Step[]; paid: number[]; /** What it leaves the player for later (`means`). */ has: number; total: number; hope: number; first: GameAction | null }

/** So many lines are played on from each turn to the next, and so many areas are gone for from each. */
const WIDE = 4
const AIMS = 2
/** Moves a turn of one empire never needs. */
const MOST_MOVES = 60
/** An army that isn't likely to win goes on no attack. */
const LIKELY = 0.5
/** Units an empire builds for an attack at once, at most, and places it tries in vain. */
const LEVY = 8
const IN_VAIN = 4
/** Areas further than that from its own are nothing an empire goes for. */
const REACH = 8
const DELAY = 0.75

/**
 * What else an empire does on the way goes by its first plan for each action: with the best of all ways worked out as at the table, lines came out worth the
 * same to a glory (4 empires of a game of two, 2 Jan 2027) and took five times as long.
 */
const lighter = <T>(think: () => T): T => tuned({ greedy: 0 }, think)

/** Everything that stays the same while one empire's lines are searched. */
interface Search { me: PlayerId; id: EmpireId; table: Table; marks: Mark[]; gain: (then: Ctx) => number; /** What the Harvests bring if it does nothing: rivals lose and win places by themselves. */ idle: number[]; left: number; seed: number }

const THEN: ActionKind[] = ['production', 'manoeuvre', 'civilise', 'trade']
const ours = (s: GameState, me: PlayerId) => pendingOf(s.game)[0] === me && !s.game.window && !s.game.reaction
/** Where an action is given its aim. */
const deciding = (s: GameState, me: PlayerId) => ours(s, me) && (s.game.step.kind === 'move' || s.game.step.kind === 'build' || s.game.step.kind === 'maintain')

/** The game goes on until the turn is over, or up to a position asked for. The others only do what they are asked, and play no cards. */
function goOn(from: GameState, { me, table, seed }: Search, i: number, turn: number, until: (s: GameState) => boolean = () => false): GameState {
  const random = createRandom('seven-ages-solo', seed + i)
  let s = from
  for (let k = 0; k < MOST_MOVES && s.status === 'active' && s.game.turn === turn && !until(s); k++) {
    const g = s.game
    const who = pendingOf(g)[0]
    if (!who) break
    const idle: GameAction | null = g.reaction ? { type: 'REACT', playerId: who } : g.window ? { type: 'PASS_WINDOW', playerId: who } : g.step.kind === 'buyGlory' ? { type: 'BUY_GLORY', playerId: who, purchases: {} }
      : who === me && g.step.kind === 'move' && g.step.moved?.length ? { type: 'END_MOVEMENT', playerId: me } : null
    try {
      const r = gameDefinition.applyAction(s, idle ?? lighter(() => table.choose(s, who, seed + k)), random)
      if (!r.ok) break
      s = r.state as GameState
    } catch {
      break
    }
  }
  return s
}

/** The march on an area: everybody who can come there, all but a guard each, the others as `usual`. Who is there before the rest stops next to it. */
function marchOn(s: GameState, me: PlayerId, id: EmpireId, { area, holder }: Mark, usual: GameAction): GameAction | null {
  const ctx = sorted(readingContext(s))
  const e = ctx.g.empires[id]
  const hosts = hostsOf(ctx, e).filter((h) => h.way.has(area))
  if (!hosts.length) return null
  const by = strengthBy(ctx, e, hosts, area, holder).findIndex((x) => x.units && winOdds(x.lead) >= LIKELY) + 1
  const going = hosts.flatMap((h): PlanMove[] => {
    const path = firstMarch(h, area)
    const way = by !== 1 && path[path.length - 1] === area ? path.slice(0, -1) : path
    const able = new Set(movableUnits(s.game, h.from).map((u) => u.id))
    const unitIds = h.units.filter((u) => able.has(u.id)).map((u) => u.id)
    return setOut(ctx, id, unitIds, way)
  })
  if (!going.length) return null
  const gone = new Set(going.flatMap((x) => x.unitIds))
  const rest = usual.type === 'MOVES' ? usual.moves.filter((x) => !x.unitIds.some((u) => gone.has(u))) : []
  for (const moves of rest.length ? [[...rest, ...going], going] : [going]) {
    const move: GameAction = { type: 'MOVES', playerId: me, moves }
    if (after(s, move)) return move
  }
  return null
}

/** Land areas by how many steps they are from any of these. */
function steps(ctx: Ctx, from: AreaId[], most: number): Map<AreaId, number> {
  const m = ix(ctx)
  const far = new Map(from.map((a) => [a, 0]))
  for (let [border, n] = [from, 1]; border.length && n <= most; n++) {
    border = border.flatMap((a) => (m.neighbours.get(a) ?? []).filter((b) => m.area.get(b)!.kind === 'land' && !far.has(b) && far.set(b, n)))
  }
  return far
}

/** A Production for an attack: the strongest units there is money for, as near to the area as they may be built, after the upkeep it would do anyway. */
function armFor(s: GameState, me: PlayerId, id: EmpireId, { area }: Mark, usual: GameAction): GameAction | null {
  if (usual.type !== 'BUILD_PLAN') return null
  let parts: BuildPlanPart[] = usual.parts.filter((x) => x.type !== 'BUILD' && x.type !== 'BUILD_FORT' && x.type !== 'BUILD_ELITE')
  const base = parts.length ? after(s, { ...usual, parts, end: false }) : s
  const options = base && buildOptions(base, me)
  if (!options) return null
  const far = steps(sorted(readingContext(base)), [area], REACH)
  const set = base.game.empires[id].counterSet
  const strength = (type: string, at: AreaId) => { const { front, support } = statsOf({ id: '', empireId: id, type, area: at, set, mp: 0 } as Unit); return front + support }
  const places = options.areas.filter((x) => far.has(x.id)).sort((a, b) => far.get(a.id)! - far.get(b.id)!)
    .map((x) => ({ area: x.id, types: x.choices.filter((c) => c.kind === 'unit' && !['ship', 'nuke'].includes(unitType(c.id).cls)).sort((a, b) => strength(b.id, x.id) - strength(a.id, x.id) || a.cost - b.cost).map((c) => c.id).slice(0, 3) }))
  let [built, vain] = [0, 0]
  for (const { area: at, types } of places) {
    for (const type of types) {
      while (built < LEVY) {
        const more: BuildPlanPart[] = [...parts, { type: 'BUILD', unitType: type, area: at }]
        if (!after(s, { ...usual, parts: more })) break
        parts = more
        built++
      }
    }
    if (built >= LEVY || (built && ++vain >= IN_VAIN)) break
  }
  return built ? { ...usual, parts } : null
}

/** The marks an empire could go for from here, the most promising first: by what they are worth and how far they are. */
function aims(ctx: Ctx, { id, marks }: Search): Mark[] {
  const e = ctx.g.empires[id]
  if (!e) return []
  const far = steps(ctx, landAreasOf(ctx, id), REACH)
  return marks.filter((x) => ctx.g.areas[x.area].heldBy === x.holder && far.has(x.area))
    .map((x) => ({ x, n: x.worth * DELAY ** Math.ceil(far.get(x.area)! / 2) })).sort((a, b) => b.n - a.n).slice(0, AIMS).map(({ x }) => x)
}

/** Turns played out so far in any search, and the best line at each depth of the last one with the turns played by then, for measuring it. */
export const played: { turns: number; by: { turns: number; at: number; steps: Step[]; total: number }[] } = { turns: 0, by: [] }

/**
 * What an empire's position told of its next ten Harvests (each counting for 15% less than the one before, nothing once it is gone) beyond those it was paid for
 * already: 16,961 empires at the start of turns 2 to 20 in 110 games of two players, turn and age held fixed, 2 Jan 2027, with one standard error. A glory a
 * Harvest brought 2.6 ± 0.1 where it would have come to 5.3 had it stayed; each of its first five areas 1.0 ± 0.1 and those after them nothing, -0.1 ± 0.1;
 * a unit 0.35 ± 0.06, a level 0.6 ± 0.07, 10 money 0.8 ± 0.2.
 */
const STAYS = 0.49
const MEANS = { unit: 0.35, area: 1, level: 0.6, money: 0.08 }
const ROOTS = 5
const SOON = 10

/** What the player's empires have for the Harvests after a line. */
function means(ctx: Ctx, me: PlayerId): number {
  const own = new Map(Object.values(ctx.g.empires).filter((e) => e.owner === me).map((e) => [e.id, { land: 0, units: 0 }]))
  for (const { heldBy } of Object.values(ctx.g.areas)) { const x = heldBy && own.get(heldBy as EmpireId); if (x) x.land++ }
  for (const { area, empireId } of Object.values(ctx.g.units)) { const x = area && own.get(empireId as EmpireId); if (x) x.units++ }
  return [...own].reduce((n, [id, { land, units }]) => { const { level, money } = ctx.g.empires[id]; return n + MEANS.area * Math.min(ROOTS, land) + MEANS.unit * units + MEANS.level * level + MEANS.money * money }, 0)
}

/** What these Harvests and those after them come to, by the last two of them, as places in Money come and go, and by what is there to go on with. */
function worthOf(paid: number[], left: number, has: number): number {
  const more = Math.max(0, left - paid.length)
  if (!more || !paid.length) return paid.reduce((a, b) => a + b, 0)
  const rate = (paid[paid.length - 1] + (paid[paid.length - 2] ?? paid[paid.length - 1])) / 2
  return paid.reduce((a, b) => a + b, 0) + STAYS * lasting(more) * rate + Math.min(1, more / SOON) * has
}

/** What the line comes to once this turn is over. */
function told(s: GameState, line: Line, step: Step, first: GameAction | null, q: Search): Line {
  played.turns++
  const ctx = sorted(contextFor(s, null))
  const paid = [...line.paid, q.gain(ctx) - (q.idle[line.paid.length] ?? 0)]
  const more = Math.max(0, q.left - paid.length)
  const has = means(ctx, q.me)
  const total = worthOf(paid, q.left, has)
  return { state: s, steps: [...line.steps, step], paid, has, total, hope: total + prepared(ctx, q.id, q.marks, more), first: line.first ?? first }
}

/** Each way this step could be taken: as usual, or for one of the aims, `only` that one where it can. */
function ways(s: GameState, q: Search, only?: AreaId | null, made?: GameAction): { aim: AreaId | null; move: GameAction }[] {
  const usual = made ?? lighter(() => q.table.choose(s, q.me, q.seed))
  const make = s.game.step.kind === 'move' ? marchOn : armFor
  const goals = only === undefined ? aims(sorted(readingContext(s)), q) : q.marks.filter((x) => x.area === only && s.game.areas[only].heldBy === x.holder)
  const found = [{ aim: null, move: usual }, ...goals.flatMap((x) => { const move = make(s, q.me, q.id, x, usual); return move ? [{ aim: x.area, move }] : [] })]
  return only === undefined ? found : found.slice(-1)
}

/** The lines one turn further. */
function grown(line: Line, actions: ActionKind[], q: Search, only?: AreaId | null): Line[] {
  const i = line.steps.length + 1
  const { turn } = line.state.game
  if (!line.state.game.empires[q.id] || line.state.status !== 'active') return [line]
  return glance(true, () => actions.flatMap((action) => {
    const start = alone(line.state, q.me, q.id, action)
    const at = goOn(start, q, i, turn, (s) => deciding(s, q.me))
    if (at.game.turn !== turn || !deciding(at, q.me)) return [told(at, line, { action, aim: null }, null, q)]
    return ways(at, q, only).flatMap(({ aim, move }) => { const next = after(at, move, q.seed + i); return next ? [told(goOn(next, q, i, turn), line, { action, aim }, null, q)] : [] })
  }))
}

const alike = ({ state: { game: g } }: Line): string => JSON.stringify([Object.values(g.units).map((u) => [u.empireId, u.type, u.area]).sort(), Object.entries(g.areas).map(([a, x]) => [a, x.heldBy, x.temple?.religion, x.city, x.disordered]), Object.values(g.empires).map((e) => [e.id, e.level, e.cardArtefacts])])

/** The best few lines, no two of them in the same position. */
function best(lines: Line[], n: number): Line[] {
  const seen = new Set<string>()
  const out: Line[] = []
  for (const x of [...lines].sort((a, b) => b.hope - a.hope)) {
    if (out.length === n) break
    const k = alike(x)
    if (!seen.has(k) && seen.add(k)) out.push(x)
  }
  return out
}

/** Played on from these to the depth asked for: every line there was on the way. */
function deep(from: Line[], q: Search): Line[] {
  const all = [...from]
  const deepest = Math.min(WEIGHTS.solo, q.left)
  const note = () => { const { steps, total } = top(all); played.by.push({ turns: played.turns, at: performance.now(), steps, total }) }
  played.by = []
  note()
  for (let [lines, n] = [from, 1]; n < deepest; n++) {
    all.push(...(lines = best(lines, WIDE).flatMap((x) => grown(x, THEN, q))))
    note()
  }
  return all
}

/** The turn goes on without the action under way. */
const still = (s: GameState): GameState => {
  const { step } = s.game
  return 'player' in step && 'empireId' in step ? alone({ ...s, game: { ...s.game, markers: [] } }, step.player, step.empireId as EmpireId, 'destiny') : s
}

function searchFor(state: GameState, me: PlayerId, id: EmpireId, table: Table, seed: number): { q: Search; root: Line } {
  const now = sorted(contextFor(state, null))
  const left = turnsLeft(now)
  const own = seed * 7919 + state.actionHistory.length * 31
  const q: Search = { me, id, table, left, seed: own, idle: [], marks: table.marks(now, me, id, left), gain: table.gain(now, me, left) }
  const root: Line = { state: imagined(state, me, own), steps: [], paid: [], has: 0, total: 0, hope: 0, first: null }
  const idle: number[] = []
  glance(true, () => {
    for (let [s, i] = [root.state, 1]; i <= Math.min(WEIGHTS.solo + THEREAFTER, left) && s.status === 'active'; i++) {
      s = goOn(i === 1 && s.game.step.kind !== 'markers' ? still(s) : alone(s, me, id, 'destiny'), q, i, s.game.turn)
      idle.push(q.gain(sorted(contextFor(s, null))))
    }
  })
  q.idle = idle
  return { q, root }
}

/** The line ends where it has the most glory: one that was the best early on isn't judged by what it never played. */
const top = (lines: Line[]): Line => {
  const deepest = Math.max(...lines.map((x) => x.steps.length))
  return lines.filter((x) => x.steps.length === deepest).sort((a, b) => b.total - a.total)[0]
}

const RESTS: Step = { action: 'destiny', aim: null }

/**
 * Each line is judged by deals it wasn't found with: the best of fifty lines owes much to the cards and dice of the one deal it was found with (the same
 * empire's Civilise came to 0, 11, 11 and 40 glory in four deals, 2 Jan 2027).
 */
const AFRESH = 4

/** Turns the empire rests after the longest line, so that a line that gets there a turn later has its last two Harvests after that too. */
const THEREAFTER = 2

/** What a line comes to in the `deal`th other deal, counted up to the same Harvest as all others. It starts with the `move`, if one is to be made now. */
function replayed(steps: Step[], q: Search, root: Line, move: GameAction | null, deal: number): { paid: number[]; has: number } {
  const other = { ...q, seed: q.seed + 101 * deal }
  let line: Line = { ...root, state: move ? root.state : imagined(root.state, q.me, other.seed) }
  for (let i = 0; i < Math.min(WEIGHTS.solo + THEREAFTER, q.left); i++) {
    const { action, aim } = steps[i] ?? RESTS
    line = (move && !i ? made(move, { action, aim }, line, other) : grown(line, [action], other, aim)[0]) ?? line
    // An empire that is gone, or a game that is over, has nothing more to bring.
    if (line.paid.length <= i) line = { ...line, paid: [...line.paid, line.paid[i - 1] ?? 0] }
  }
  return line
}

/** The line that this march or build starts. */
function made(move: GameAction, step: Step, root: Line, q: Search): Line | null {
  const next = after(root.state, move, q.seed + 1)
  return next && glance(true, () => told(goOn(next, q, 1, root.state.game.turn), root, step, move, q))
}

/** The best way on from a start: as it was found, or with the whole of the best line a turn later, which costs what the turn costs and not the plan. */
function judged(own: Line, leader: Line, later: Step[], q: Search, root: Line, move: GameAction | null): { steps: Step[]; paid: number[]; each: number[]; total: number } {
  const ways = own === leader ? [own.steps] : [own.steps, [own.steps[0], ...later]]
  const [{ steps, deal }] = ways.map((steps) => ({ steps, deal: replayed(steps, q, root, move, 1) })).sort((x, y) => worthOf(y.deal.paid, q.left, y.deal.has) - worthOf(x.deal.paid, q.left, x.deal.has))
  const deals = [deal, ...Array.from({ length: AFRESH - 1 }, (_, n) => replayed(steps, q, root, move, n + 2))]
  const paid = deal.paid.map((_, i) => deals.reduce((n, x) => n + x.paid[i], 0) / deals.length)
  const each = deals.map((x) => worthOf(x.paid, q.left, x.has))
  return { steps, paid, each, total: mean(each) }
}

const mean = (x: number[]) => x.reduce((a, b) => a + b, 0) / x.length

/**
 * How far each is behind the best, as far as that is more than luck. Between two searches from the same position the differences had next to nothing in common
 * (77 empires of 10 games, 2 Jan 2027: half of them moved by more than 12 glory), so the plans were mostly noise where the markers were placed. The deals
 * are the same for all, so each difference tells by itself how sure it is: what its own scatter explains is taken off it.
 */
function surely<T extends { each: number[]; total: number }>(found: T[]): T[] {
  const best = [...found].sort((a, b) => b.total - a.total)[0]
  return found.map((x) => {
    const lags = x.each.map((n, i) => best.each[i] - n)
    const lag = mean(lags)
    if (lag <= 0) return { ...x, total: best.total }
    const luck = lags.reduce((n, l) => n + (l - lag) ** 2, 0) / (lags.length - 1) / lags.length
    return { ...x, total: best.total - Math.max(0, lag - luck / lag) }
  }).sort((a, b) => b.total - a.total)
}

/** What each action would bring now as the start of its best line, and that line, before the markers are placed. */
export function soloPlans(state: GameState, me: PlayerId, id: EmpireId, table: Table, seed = 0): (Outcome & { steps: Step[] })[] {
  const { q, root } = searchFor(state, me, id, table, seed)
  const firsts = grown(root, FIRST, q)
  const all = deep(firsts, q)
  const leader = top(all)
  const plans = surely(FIRST.flatMap((action) => {
    const lines = all.filter((x) => x.steps[0].action === action)
    if (!lines.length) return []
    const found = judged(top(lines), leader, leader.steps, q, root, null)
    return [{ actions: found.steps.map((x) => x.action), others: [], ...found }]
  }))
  // What takes one action at a time the usual look judges better, as it knows what rivals do and what pays later: in 15 deals of two players plans for all of it
  // lost 22 ± 21 glory a seat (2 Jan 2027). What it can't see is an attack of several turns, so only the plan for one counts.
  return plans[0]?.steps.some((x) => x.aim) ? plans : []
}

/** What another march or build has to bring more than the usual one to be made instead. */
const CLEARLY = 1

/** The march or the build to make now, each way it could be made played on: the best first. */
export function soloMoves(state: GameState, me: PlayerId, id: EmpireId, table: Table, seed = 0): { move: GameAction; aim: AreaId | null; total: number; steps: Step[] }[] {
  const { step } = state.game
  if (!deciding(state, me) || !('marker' in step)) return []
  const { q, root } = searchFor(state, me, id, table, seed)
  // The rest of the turn is the empire's own action only.
  const g = root.state.game
  const start = { ...root.state, game: { ...g, markers: g.markers.filter((x) => x.id === step.marker) } }
  const action: ActionKind = step.kind === 'move' ? 'manoeuvre' : 'production'
  const base = { ...root, state: start }
  const firsts = ways(start, q, undefined, table.choose(state, me, seed)).flatMap(({ aim, move }) => made(move, { action, aim }, base, q) ?? [])
  if (firsts.length < 2) return firsts.map((x) => ({ move: x.first!, aim: null, total: x.total, steps: x.steps }))
  const all = deep(firsts, q)
  const leader = top(all)
  // A march not made now can be made the next time round, and what follows it after that.
  return surely(firsts.map((x) => {
    const { steps, total, each } = judged(top(all.filter((y) => y.first === x.first)), leader, leader.steps, q, base, x.first)
    return { move: x.first!, aim: x.steps[0].aim, total, steps, each }
  })).sort((a, b) => b.total + (b.aim ? 0 : CLEARLY) - a.total - (a.aim ? 0 : CLEARLY))
}

// ---------------------------------------------------------------- all empires of one player

/** One empire's line in a plan for all of the player's empires. */
export interface Part { empireId: EmpireId; steps: Step[] }

/** Deals the plans of all empires are played side by side for. */
const BESIDE_DEALS = 2

/**
 * Where all of the player's empires follow their lines side by side, and what that comes to: each line was found as if the others stood still, so two may
 * want the same land, or the same place in a category. Counted from the position as it is, so only the differences between such plans tell anything.
 */
export function soloTogether(state: GameState, me: PlayerId, parts: Part[], table: Table, seed = 0): number {
  const now = sorted(contextFor(state, null))
  const left = turnsLeft(now)
  const own = seed * 7919 + state.actionHistory.length * 31
  const gain = table.gain(now, me, left)
  const searches = new Map(parts.map(({ empireId: id }): [EmpireId, Search] => [id, { me, id, table, left, seed: own, idle: [], marks: table.marks(now, me, id, left), gain }]))
  const lines = new Map(parts.map((x) => [x.empireId, x.steps]))
  const longest = Math.min(WEIGHTS.solo + THEREAFTER, left)
  return glance(true, () => {
    const totals = Array.from({ length: BESIDE_DEALS }, (_, n) => {
      const paid: number[] = []
      /** Turns each has waited for a marker. */
      const behind = new Map(parts.map((x) => [x.empireId, 0]))
      let s = imagined(state, me, own + 101 * (n + 1))
      for (let i = 1; i <= longest && s.status === 'active'; i++) {
        const there = [...behind.keys()].filter((id) => s.game.empires[id])
        if (!there.length) break
        // Who waited for a marker comes first, and goes on with its plan where it was: a march after a build that never was brings nothing.
        const acts = shared(there.sort((a, b) => behind.get(b)! - behind.get(a)!).flatMap((id) => { const step = lines.get(id)![i - 1 - behind.get(id)!]; return step ? [{ empireId: id, step }] : [] }))
        for (const id of there) if (lines.get(id)![i - 1 - behind.get(id)!] && !acts.some((x) => x.empireId === id)) behind.set(id, behind.get(id)! + 1)
        s = side(s, acts.length ? acts : [{ empireId: there[0], step: RESTS }], searches, i, s.game.turn)
        paid.push(gain(sorted(contextFor(s, null))))
      }
      return worthOf(paid, left, means(contextFor(s, null), me))
    })
    return totals.reduce((x, y) => x + y, 0) / totals.length
  })
}

/** There is one marker of each action and a Wild one: whoever comes after the second of a kind, or after another pair, has none for its action this turn. */
function shared(acts: { empireId: EmpireId; step: Step }[]): { empireId: EmpireId; step: Step }[] {
  const used = new Set<ActionKind>()
  let wild = true
  return acts.flatMap((x) => {
    if (!used.has(x.step.action)) return used.add(x.step.action) && [x]
    return wild ? ((wild = false), [x]) : []
  })
}

/** One turn with all of these actions, each march and build for what it is meant for. */
function side(from: GameState, acts: { empireId: EmpireId; step: Step }[], searches: Map<EmpireId, Search>, i: number, turn: number): GameState {
  const inTurn = [...acts].sort((a, b) => ACTIONS.indexOf(a.step.action) - ACTIONS.indexOf(b.step.action))
  const [{ empireId, step }] = inTurn
  const q = searches.get(empireId)!
  const one = alone(from, q.me, empireId, step.action)
  let s: GameState = { ...one, game: { ...one.game, markers: inTurn.map((x, n) => ({ ...one.game.markers[0], id: `ai-now-${n}`, face: x.step.action, empireId: x.empireId })) } }
  const aims = new Map(acts.flatMap((x) => (x.step.aim ? [[x.empireId, x.step.aim] as const] : [])))
  const aimed = (at: GameState) => ('empireId' in at.game.step && at.game.step.empireId ? (at.game.step.empireId as EmpireId) : null)
  while (true) {
    s = goOn(s, q, i, turn, (at) => deciding(at, q.me) && aims.has(aimed(at)!))
    const id = s.game.turn === turn && deciding(s, q.me) ? aimed(s) : null
    if (!id || !aims.has(id)) return s
    const way = ways(s, searches.get(id)!, aims.get(id))[0]
    aims.delete(id)
    s = after(s, way.move, q.seed + i) ?? s
  }
}
