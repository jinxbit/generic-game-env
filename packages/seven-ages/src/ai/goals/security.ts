// The first goal (Lior, 27 Dec 2026: "First goal: security. I want each ai to
// assess: threat, no threat"). "Threat is Capacity to Attack + Desire to
// Attack" (Lior, same day): each is judged by itself, for every area the empire
// holds and every rival empire, and a threat takes both.
//
// Capacity: the chance that the rival would win the area. The units it could
// send there (./strike.ts) are set against the defence as a battle would be:
// units, city, fort, terrain, elites, age. The defender keeps an area on a tie,
// so a force no stronger than the defence has none.
//
// Desire: the glory and the income the area would bring it, how thinly it is
// held, and whether there are easier targets elsewhere (./desire.ts).
//
// The verdict is for people to read; the moves weigh every danger by capacity,
// desire and what losing the area would cost (`worth`), so a small danger
// counts for little and a great one for much. Kingdoms don't attack, and neither do empires under a
// peace treaty or an alliance, or the player's own other empires.

import type { Ctx } from '../../engine/context.ts'
import { ix } from '../../engine/query.ts'
import type { AreaId, Empire, EmpireId, PlayerId } from '../../types.ts'
import { WEIGHTS, winOdds, type Evaluator } from '../evaluate.ts'
import { desiresOf, type Desire } from './desire.ts'
import type { Finding, Goal, Reason } from './goal.ts'
import { bestStrike, bound, capacityOf, defenceAgainst, edgeOf, stacksOf, strikeOf, surprise, type Strike } from './strike.ts'

/** Desire is at least this in a threat. */
const LIKELY = 0.25
/** A force weaker than this is not worth a look: one just short of the defence is, since moving units away could let it in. */
const REMOTE = -5
/** One rival has one Manoeuvre a turn: its second-best target counts for half, its third for a quarter, … */
const NEXT_TARGET = 0.5
/** How many dangers a decision keeps in view. */
const WATCHED = 12

/** One rival empire's strike at one area. */
interface Danger {
  area: AreaId
  empireId: EmpireId
  rival: EmpireId
  strike: Strike
  /** With what comes on top of its units. */
  attack: number
  defence: number
  /** From 0 to 1, as is `desire.value`. */
  capacity: number
  desire: Desire
  /** Glory losing the area would cost. */
  loss: number
}

/** What a danger weighs, one a little short of the defence included. */
const nearness = (d: Danger) => winOdds(d.attack - d.defence) * d.desire.value * d.loss

function dangersOf(ctx: Ctx, me: PlayerId, ev: Evaluator): Danger[] {
  const { empires } = ctx.g
  const stacks = stacksOf(ctx)
  const found: Omit<Danger, 'desire' | 'loss'>[] = []
  for (const own of Object.values(empires).filter((e) => e.owner === me)) {
    for (const area of stacks.get(own.id)?.keys() ?? []) {
      if (ctx.g.areas[area]?.heldBy !== own.id) continue
      for (const rival of Object.values(empires)) {
        if (rival.owner === me || !stacks.has(rival.id) || bound(ctx, own.id, rival.id)) continue
        const parties = strikeOf(ctx, area, stacks.get(rival.id)!)
        if (!parties.length) continue
        const strike = bestStrike(ctx, parties, rival, own)
        const attack = strike.attack + strike.edge
        const defence = defenceAgainst(ctx, area, own.id, strike, rival, me)
        if (attack - defence >= REMOTE) found.push({ area, empireId: own.id, rival: rival.id, strike, attack, defence, capacity: capacityOf(attack - defence) })
      }
    }
  }
  const asked = new Map<EmpireId, Set<AreaId>>()
  for (const d of found) asked.set(d.rival, (asked.get(d.rival) ?? new Set()).add(d.area))
  const desire = desiresOf(ctx, me, asked, stacks)
  const losses = new Map([...new Set(found.map((d) => d.area))].map((area) => [area, lossOf(ctx, area, ev)]))
  return found.map((d) => ({ ...d, desire: desire(d.rival, d.area), loss: losses.get(d.area)! })).sort((a, b) => nearness(b) - nearness(a))
}

/** What the player would be worse off by without an area of theirs and all who stand in it. */
function lossOf(ctx: Ctx, area: AreaId, ev: Evaluator): number {
  const { units, leaders } = ctx.g
  const without: Ctx = {
    ...ctx,
    unitsByArea: undefined,
    g: { ...ctx.g, units: Object.fromEntries(Object.entries(units).filter(([, u]) => u.area !== area)), leaders: Object.fromEntries(Object.entries(leaders).filter(([, l]) => l.area !== area)) },
  }
  return Math.max(0, ev.value(ctx) - ev.value(without))
}

/** Glory likely to be lost to these dangers. */
function expectedLoss(dangers: { rival: EmpireId; capacity: number; desire: Desire; loss: number }[]): number {
  let total = 0
  const byRival = new Map<EmpireId, number[]>()
  for (const d of dangers) byRival.set(d.rival, [...(byRival.get(d.rival) ?? []), d.capacity * d.desire.value * d.loss])
  for (const list of byRival.values()) list.sort((a, b) => b - a).forEach((x, i) => (total += x * NEXT_TARGET ** i))
  return total * WEIGHTS.threat
}

const isThreat = (d: Danger) => d.capacity > 0 && d.desire.value >= LIKELY
const percent = (x: number) => `${Math.round(100 * x)}%`
const tenth = (x: number) => String(Math.round(10 * x) / 10)

function reasonOf(ctx: Ctx, d: Danger, closest: boolean): Reason {
  const name = (a: AreaId) => ix(ctx).area.get(a)!.name
  const { parties, edge, entry } = d.strike
  const n = parties.reduce((sum, p) => sum + p.units, 0)
  const rival = ctx.g.empires[d.rival]
  const cards = surprise(ctx, rival)
  const extra = edge - cards
  const signed = (x: number) => `${x > 0 ? '+' : '−'}${Math.abs(x)}`
  const counted = [...(extra ? [`${signed(extra)} for elites and ages`] : []), ...(cards ? [`${signed(cards)} for its full hand`] : [])]
  const { gain, income, rather } = d.desire
  return {
    text: `${closest ? 'The nearest to one: ' : ''}${rival.name} could attack ${name(d.area)} with ${n} unit${n === 1 ? '' : 's'} from ${parties.map((p) => name(p.from)).join(', ')}.`,
    parts: [
      { label: 'Capacity', value: d.capacity, sum: `attack ${tenth(d.attack)}${counted.length ? ` (${counted.join(', ')})` : ''} against defence ${tenth(d.defence)}${entry ? ` (+${entry} for landing or crossing)` : ''}${d.capacity ? '' : ': not stronger, and the defender wins a tie'}` },
      { label: 'Desire', value: d.desire.value, sum: `it would gain ${tenth(gain)} glory and $${tenth(income)} income, against defence ${tenth(d.defence)}; ${rather ? `${name(rather)} is a better target` : 'no better target elsewhere'}` },
    ],
    areas: [d.area, ...parties.map((p) => p.from)],
    rival: d.rival,
  }
}

function findingOf(ctx: Ctx, e: Empire, dangers: Danger[]): Finding {
  const threats = dangers.filter(isThreat)
  // How near to a threat: by the part that is most lacking.
  const least = (d: Danger) => Math.min(winOdds(d.attack - d.defence), d.desire.value)
  const [closest] = [...dangers].sort((a, b) => least(b) - least(a))
  return {
    empireId: e.id,
    verdict: threats.length ? 'threat' : 'none',
    stake: expectedLoss(dangers),
    reasons: (threats.length ? threats : closest ? [closest] : []).map((d) => reasonOf(ctx, d, !threats.length)),
  }
}

export const security: Goal = {
  id: 'security',
  name: 'Security',
  question: 'Does another player have both the capacity and the desire to attack this empire?',
  verdicts: [
    { id: 'threat', label: 'Threat', tone: 'alarm', means: `A rival has both the capacity to take an area (a force stronger than its defence) and the desire (${percent(LIKELY)} or more, by the glory and income it would gain, how thin the defence is, and what else it could take).` },
    { id: 'none', label: 'No threat', tone: 'calm', means: 'No rival has both.' },
  ],
  assess(ctx, me, ev) {
    const dangers = dangersOf(ctx, me, ev)
    // The weightiest only: this is asked thousands of times.
    const watched = dangers.slice(0, WATCHED)
    const at = new Map<string, number>(watched.flatMap((d) => d.strike.parties.map((p) => [`${d.rival}|${p.from}`, 0])))
    return {
      findings: Object.values(ctx.g.empires)
        .filter((e) => e.owner === me)
        .map((e) => findingOf(ctx, e, dangers.filter((d) => d.empireId === e.id))),
      worth(next) {
        if (!watched.length) return 0
        // What is left of each party: fewer where units fell, less likely to come where the player's own have moved in on them.
        for (const key of at.keys()) at.set(key, 0)
        const invaded = new Set<AreaId>()
        const holding = new Set<string>()
        for (const u of Object.values(next.g.units)) {
          const key = `${u.empireId}|${u.area}`
          if (at.has(key)) at.set(key, at.get(key)! + 1)
          if (u.empireId === 'kingdom' || next.g.empires[u.empireId]?.owner !== me) continue
          invaded.add(u.area)
          holding.add(key)
        }
        const left = watched.flatMap((d) => {
          const [rival, own] = [next.g.empires[d.rival], next.g.empires[d.empireId]]
          // An area given up is no longer there to lose: its worth went with it.
          if (!rival || !own || !holding.has(`${own.id}|${d.area}`)) return []
          const attack = d.strike.parties.reduce((n, p) => n + (invaded.has(p.from) ? 0.5 : 1) * p.strength * Math.min(1, Math.max(0, at.get(`${d.rival}|${p.from}`)! - 1) / p.units), 0)
          return attack ? [{ rival: d.rival, capacity: capacityOf(attack + edgeOf(next, rival, own) - defenceAgainst(next, d.area, own.id, d.strike, rival, me)), desire: d.desire, loss: d.loss }] : []
        })
        return -expectedLoss(left)
      },
    }
  },
}
