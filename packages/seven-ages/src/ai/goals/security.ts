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
// desire and what losing the area would cost the empire over its life (`worth`), so a small danger
// counts for little and a great one for much. Kingdoms don't attack, and neither do empires under a
// peace treaty or an alliance, or the player's own other empires.

import type { Ctx } from '../../engine/context.ts'
import { ix, stackOf } from '../../engine/query.ts'
import type { AreaId, Empire, EmpireId } from '../../types.ts'
import { winChance, winOdds } from '../evaluate.ts'
import type { Danger } from './dangers.ts'
import type { Desire } from './desire.ts'
import type { Finding, Goal, Reason } from './goal.ts'
import { prospectsOf } from './life.ts'
import { capacityOf, defenceAgainst, edgeOf, Muster, surprise } from './strike.ts'
import { WEIGHTS } from '../weights.ts'

/** How many dangers a decision keeps in view. */
const WATCHED = 12
/** And how many that only marching away would call up. */
const EXPOSED = 8

/**
 * How likely a danger is to come true within a few turns, by capacity times desire. Counted in 12 games of the computer
 * player with itself (2,831 dangers, 27 Dec 2026): of those at 0.2 to 0.4 it lost the area in 2%, at 0.4 to 0.6 in 10%,
 * at 0.6 to 0.8 in 11%, above that in 38%. The plain product feared four to seven times too much, and held back its attacks.
 */
const likelihood = (danger: number) => (WEIGHTS.calm ? 0.4 * danger * danger : danger)

/**
 * The same for a force no stronger than the defence, which is no threat but not nothing either: more units may come, or a good card. Counted in 9 games
 * (28 Dec 2026): of 192 capitals whom nobody was strong enough to take, 7% fell within three turns where a rival was just short, 2% where it was far from it.
 */
const slight = (lead: number, home: boolean) => (lead > 0 ? 0 : Math.max(WEIGHTS.nearly, home && WEIGHTS.purpose ? AT_HOME : 0) * winOdds(lead))
/** That chance for a homeland or capital where units are worth what they do: "security of the homeland may want to have units as well" (Lior, 28 Dec 2026). */
const AT_HOME = 0.12

/** Glory likely to be lost to these dangers. `chance`: that of one too weak to be a threat (`slight`). */
function expectedLoss(dangers: { rival: EmpireId; capacity: number; desire: Pick<Desire, 'value'>; loss: number; chance?: number }[]): number {
  let total = 0
  const byRival = new Map<EmpireId, number[]>()
  for (const d of dangers) byRival.set(d.rival, [...(byRival.get(d.rival) ?? []), Math.max(d.chance ?? 0, likelihood(d.capacity * d.desire.value)) * d.loss])
  for (const list of byRival.values()) list.sort((a, b) => b - a).forEach((x, i) => (total += x * WEIGHTS.nextTarget ** i))
  return total * WEIGHTS.threat
}

const isThreat = (d: Danger) => d.capacity > 0 && d.desire.value >= WEIGHTS.likely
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
  stake: 'glory at stake',
  verdicts: [
    { id: 'threat', label: 'Threat', tone: 'alarm', means: `A rival has both the capacity to take an area (a force stronger than its defence) and the desire (${percent(WEIGHTS.likely)} or more, by the glory and income it would gain, how thin the defence is, and what else it could take).` },
    { id: 'none', label: 'No threat', tone: 'calm', means: 'No rival has both.' },
  ],
  assess(ctx, me, ev) {
    const { dangers, exposed } = prospectsOf(ctx, me, ev)
    // The weightiest only: this is asked thousands of times.
    const known = dangers.slice(0, WATCHED)
    const watched = [...known, ...exposed.slice(0, EXPOSED)]
    const raiders = new Muster(watched.flatMap((d) => d.strike.parties.map((p): [EmpireId, AreaId] => [d.rival, p.from])))
    const mine = Object.values(ctx.g.empires).filter((e) => e.owner === me).map((e) => e.id)
    const places = [...new Set(watched.flatMap((d) => [d.area, ...d.strike.parties.map((p) => p.from)]))]
    /** How many of the player's own stand where a danger is. */
    const home = new Map(watched.map((d) => [d.area, stackOf(ctx.g, d.area, d.empireId).length]))
    const own = new Muster(mine.flatMap((e) => places.map((a): [EmpireId, AreaId] => [e, a])))
    return {
      findings: Object.values(ctx.g.empires)
        .filter((e) => e.owner === me)
        .map((e) => findingOf(ctx, e, dangers.filter((d) => d.empireId === e.id))),
      // A stack may march to where a threat is, in the empire's own land too.
      ...(WEIGHTS.reinforce ? { towards: new Set(known.map((d) => d.area)) } : {}),
      worth(next) {
        if (!watched.length) return 0
        // What is left of each party: fewer where units fell, and those the player's own have moved in on only if they win that battle: a lone unit sent against an army stops nobody.
        raiders.count(next)
        own.count(next)
        const standing = (rival: EmpireId, a: AreaId) => mine.reduce((n, e) => (own.at(e, a).length ? n * (1 - winChance(next, a, e, rival, me)) : n), 1)
        const left = watched.flatMap((d) => {
          const [rival, holder] = [next.g.empires[d.rival], next.g.empires[d.empireId]]
          // An area given up is no longer there to lose: its worth went with it.
          if (!rival || !holder || !own.at(holder.id, d.area).length) return []
          const attack = d.strike.parties.reduce((n, p) => n + standing(d.rival, p.from) * p.strength * Math.min(1, Math.max(0, raiders.at(d.rival, p.from).length - 1) / p.units), 0)
          if (!attack) return []
          // What a march wins is judged a few Harvests ahead, so what it risks is too, not over the empire's whole life.
          const loss = d.soon === undefined ? d.loss : d.loss + (Math.min(d.loss, d.soon) - d.loss) * WEIGHTS.alike
          const defence = defenceAgainst(next, d.area, holder.id, d.strike, rival, me)
          const lead = attack + edgeOf(next, rival, holder) - defence
          const [capacity, chance] = [capacityOf(lead), slight(lead, d.area === holder.homeland || d.area === holder.capital)]
          if (!WEIGHTS.tempted) return [{ rival: d.rival, capacity, chance, desire: d.desire, loss }]
          // With fewer at home the area tempts the rival more, but those who left aren't lost with it.
          const gone = d.ifLeft ? 0 : home.get(d.area)! - own.at(holder.id, d.area).length
          return [{ rival: d.rival, capacity, chance, desire: { value: d.desire.against(defence) }, loss: Math.max(0, loss - ev.unitsLost(d.empireId, gone)) }]
        })
        return -expectedLoss(left)
      },
    }
  },
}
