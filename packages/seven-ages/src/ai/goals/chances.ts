// What each of the player's empires could do next to earn more: land to take,
// cities to build, order to restore, trades to win. Each comes with its chance
// and what it would change (glory, income, progress), for the opportunities
// goal (./opportunities.ts) and an empire's life (./life.ts).
//
// Land is judged as a rival's strike is (./strike.ts), the other way round: a
// force no stronger than the defence has no chance, and a defender with a full
// hand counts as a little stronger. Moves the rules refuse are left out.

import { sorted, type Ctx } from '../../engine/context.ts'
import { disorderCost, fertileToUrbanise, improvedValue } from '../../engine/civilise.ts'
import { checkMove } from '../../engine/manoeuvre.ts'
import { areasOf, ix, isBarbarian, landAreasOf } from '../../engine/query.ts'
import { rankedTradePartners } from '../../engine/trade.ts'
import type { AreaId, Empire, EmpireId, PlayerId } from '../../types.ts'
import { edge, type Evaluator } from '../evaluate.ts'
import { tradeOdds } from '../trades.ts'
import { WEIGHTS } from '../weights.ts'
import type { Change } from './life.ts'
import { Trial } from './prize.ts'
import { bestStrike, bound, capacityOf, defenceAgainst, stacksOf, strikeOf, surprise, type Party, type Stacks } from './strike.ts'

export interface Chance {
  empireId: EmpireId
  how: 'take' | 'city' | 'order' | 'trade'
  /** What it would do, as a sentence. */
  text: string
  areas: AreaId[]
  /** The other empire it is about. */
  rival?: EmpireId
  /** How likely it is to work, and why. */
  chance: number
  sum: string
  change: Change
  /** Glory over the empire's life if it works (./life.ts). */
  worth: number
  /** The forces that would take the land. */
  parties?: Party[]
  /** What taking the land adds to the player's position at once (../evaluate.ts). */
  gain?: number
}

const CITY_CANDIDATES = 8
const tenth = (x: number) => String(Math.round(10 * x) / 10)

export function chancesOf(ctx: Ctx, me: PlayerId, ev: Evaluator, rates: ReadonlyMap<EmpireId, number>): Chance[] {
  const trial = new Trial(ctx)
  const stacks = stacksOf(ctx)
  const now = ev.value(ctx)
  return Object.values(ctx.g.empires)
    .filter((e) => e.owner === me)
    .flatMap((e) => {
      const more = () => effectOf(ctx, me, ev, e, rates, ev.harvest(trial.ctx))
      return [...land(ctx, me, ev, e, stacks.get(e.id) ?? new Map(), trial, more, now), ...cities(ctx, e, trial, more), ...order(ctx, e, trial, more), ...trades(e, trial, more)]
    })
}

/** What a change does to the glory at a Harvest: the empire's own, and what it keeps rivals from (whether it scores there itself or not). */
interface Effect {
  glory: number
  /** Less what it costs the player's other empires. */
  block: number
  /** The rival's empire that loses most. */
  blocked?: EmpireId
}

/** "There is also the ability to shut down other empires from scoring, even if current empire doesn't score" (Lior, 27 Dec 2026). */
function effectOf(ctx: Ctx, me: PlayerId, ev: Evaluator, e: Empire, before: ReadonlyMap<EmpireId, number>, after: ReadonlyMap<EmpireId, number>): Effect {
  let block = 0
  let most = 0.05
  let blocked: EmpireId | undefined
  for (const [id, rate] of before) {
    if (id === e.id) continue
    const lost = rate - (after.get(id) ?? 0)
    if (ctx.g.empires[id].owner === me) block -= lost
    else {
      block += lost * ev.rivalry
      if (lost > most) [most, blocked] = [lost, id]
    }
  }
  return { glory: (after.get(e.id) ?? 0) - (before.get(e.id) ?? 0), block, ...(blocked ? { blocked } : {}) }
}

const nameOf = (ctx: Ctx, a: AreaId) => ix(ctx).area.get(a)!.name

/** Areas next to where the empire stands that it could take with its next Manoeuvre. */
function land(ctx: Ctx, me: PlayerId, ev: Evaluator, e: Empire, own: Stacks, trial: Trial, more: () => Effect, now: number): Chance[] {
  const { g } = ctx
  const m = ix(ctx)
  const legal = mayGo(ctx, me, e, own)
  const out: Chance[] = []
  for (const area of new Set([...own.keys()].flatMap((a) => m.neighbours.get(a) ?? []))) {
    const holder = g.areas[area]?.heldBy ?? null
    const defender = holder && holder !== 'kingdom' ? g.empires[holder] : undefined
    if (own.has(area) || (defender && (defender.owner === me || bound(ctx, e.id, defender.id)))) continue
    const parties = strikeOf(ctx, area, own, true).filter((p) => legal(p, area))
    if (!parties.length) continue
    const strike = bestStrike(ctx, parties, e, defender)
    const attack = strike.attack + edge(e, defender)
    const defence = holder ? defenceAgainst(ctx, area, holder, strike, e, me) + (defender ? surprise(ctx, defender) : 0) : 0
    const chance = holder ? capacityOf(attack - defence) : 1
    if (!chance) continue
    const [effect, income, gain] = trial.taking(e.id, area, strike.parties[0].from, () => [more(), trial.income(e, area), ev.value(trial.ctx) - now])
    const units = holder ? strike.parties.reduce((n, p) => n + p.units, 0) : 1
    const from = (holder ? strike.parties : strike.parties.slice(0, 1)).map((p) => nameOf(ctx, p.from))
    out.push({
      empireId: e.id,
      how: 'take',
      text: `Take ${nameOf(ctx, area)}${holder ? ` from ${defender ? defender.name : 'its kingdom'}` : ', which nobody holds,'} with ${units} unit${units === 1 ? '' : 's'} from ${from.join(', ')}.`,
      areas: [area, ...strike.parties.map((p) => p.from)],
      ...(defender ? { rival: defender.id } : {}),
      chance,
      sum: holder ? `attack ${tenth(attack)} against defence ${tenth(defence)}` : 'nobody to fight',
      change: { ...effect, income },
      worth: 0,
      parties: strike.parties,
      gain,
    })
  }
  return out
}

/** Whether the rules would let a unit of a party into the area, were the empire to move now. Those a ship would carry are taken to be let in. */
function mayGo(ctx: Ctx, me: PlayerId, e: Empire, own: Stacks): (p: Party, area: AreaId) => boolean {
  const units = { ...ctx.g.units }
  for (const stack of own.values()) for (const u of stack) units[u.id] = { ...u, mp: 0, landed: undefined }
  const at = sorted({ ...ctx, unitsByArea: undefined, g: { ...ctx.g, units, disorderRemovedThisPass: false, step: { kind: 'move', marker: 'ai-now', player: me, empireId: e.id, pass: 1, strategistOnly: false, specialLeft: 0, startControl: [...own.keys()], invaded: [], crossed: [], censured: false } } })
  return (p, area) => {
    if (p.over === 'sea') return true
    try {
      checkMove(at, me, [own.get(p.from)![0].id], [], p.via === p.from ? [area] : [p.via, area])
      return true
    } catch {
      return false
    }
  }
}

/** The best city to found or enlarge with a Civilise: one, or two on fertile land. */
function cities(ctx: Ctx, e: Empire, trial: Trial, more: () => Effect): Chance[] {
  if (isBarbarian(ctx, e)) return []
  const { areas } = ctx.g
  const ideas = landAreasOf(ctx, e.id)
    .filter((a) => !areas[a].disordered)
    .map((a) => ({ a, before: areas[a].city, after: improvedValue(ctx, e, areas[a].city, false, a) }))
    .filter((x) => x.after > x.before)
    .slice(0, CITY_CANDIDATES)
    .map((x) => {
      const income = trial.income(e, x.a)
      return { ...x, fertile: fertileToUrbanise(ctx, e, x.a), ...trial.changed(x.a, { city: x.after }, () => ({ ...more(), income: trial.income(e, x.a) - income })) }
    })
    .sort((x, y) => y.glory + y.block - x.glory - x.block || y.income - x.income)
  const pair = ideas.filter((x) => x.fertile).slice(0, 2)
  const best = [ideas.slice(0, 1), pair].map((some) => ({ some, blocked: some.find((x) => x.blocked)?.blocked, glory: some.reduce((n, x) => n + x.glory, 0), block: some.reduce((n, x) => n + x.block, 0), income: some.reduce((n, x) => n + x.income, 0) })).sort((x, y) => y.glory + y.block - x.glory - x.block || y.income - x.income)[0]
  if (!best.some.length) return []
  const each = best.some.map((x) => `${nameOf(ctx, x.a)} (${x.before ? `${x.before} to ${x.after}` : `a new city of ${x.after}`})`)
  return [{ empireId: e.id, how: 'city', text: `Build in ${each.join(' and ')}.`, areas: best.some.map((x) => x.a), chance: 1, sum: 'it takes a Civilise', change: { glory: best.glory, block: best.block, blocked: best.blocked, income: best.income }, worth: 0 }]
}

/** The disordered area it would pay most to calm. */
function order(ctx: Ctx, e: Empire, trial: Trial, more: () => Effect): Chance[] {
  return areasOf(ctx, e.id)
    .filter((a) => ctx.g.areas[a].disordered)
    .map((a) => ({ a, cost: disorderCost(ctx, e, [a]), ...trial.changed(a, { disordered: false }, () => ({ ...more(), income: trial.income(e, a) })) }))
    .filter((x) => x.cost <= e.money)
    .sort((x, y) => y.glory + y.block - x.glory - x.block || y.income - x.income)
    .slice(0, 1)
    .map((x) => ({ empireId: e.id, how: 'order', text: `Restore order in ${nameOf(ctx, x.a)} for $${x.cost}.`, areas: [x.a], chance: 1, sum: 'it takes a Civilise', change: { glory: x.glory, block: x.block, blocked: x.blocked, income: x.income, money: -x.cost }, worth: 0 }))
}

/** The trade most likely to bring it forward, with an average card on both sides: everybody at the table sees this, and the player's hand is its own. */
function trades(e: Empire, trial: Trial, more: () => Effect): Chance[] {
  const { ctx } = trial
  const own = ctx.g.empires[e.id]
  const at = sorted(ctx)
  return rankedTradePartners(at, own)
    .map((id) => ({ id, ...tradeOdds(at, e.id, id, WEIGHTS.averageCard) }))
    .sort((a, b) => b.win * b.levels - a.win * a.levels)
    .slice(0, 1)
    .map((x) => {
      own.level += x.levels
      const effect = more()
      own.level -= x.levels
      return { empireId: e.id, how: 'trade', text: `Trade with ${ctx.g.empires[x.id].name}.`, areas: [], rival: x.id, chance: x.win, sum: `trade value ${x.mine} against ${x.theirs}, an average card on each side`, change: { ...effect, levels: x.levels }, worth: 0 }
    })
}
