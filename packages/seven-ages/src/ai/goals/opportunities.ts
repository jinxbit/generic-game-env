// The second goal (Lior, 27 Dec 2026: "Like threats, there are opportunities: to
// increase glory, to increase income, to increase progress"). For each of the
// player's empires, the best chance of each kind (./chances.ts): how likely it
// is to work and what it would bring, weighed by the glory it means over the
// empire's life (./life.ts).
//
// In the moves, a chance still open counts for a share of what it would bring,
// so an empire gathers its units where there is something to win. Only land is
// watched that way: a city, a trade or a return to order is judged directly when
// its action comes up (../player.ts). It never counts for more than taking the
// land at once would, or the player would rather wait.

import { ix } from '../../engine/query.ts'
import type { AreaId, EmpireId } from '../../types.ts'
import { edge } from '../evaluate.ts'
import type { Chance } from './chances.ts'
import type { Finding, Goal, Reason, ReasonPart } from './goal.ts'
import { prospectsOf } from './life.ts'
import { best, bestStrike, capacityOf, defenceAgainst, forceOf, Muster, surprise, wayIn, type Party } from './strike.ts'
import { WEIGHTS } from '../weights.ts'

/** How many a decision keeps in view. */
const WATCHED = 8

const KINDS = [
  { name: 'glory', of: (c: Chance) => c.change.glory ?? 0 },
  { name: 'income', of: (c: Chance) => c.change.income ?? 0 },
  { name: 'progress', of: (c: Chance) => c.change.levels ?? 0 },
  { name: 'holding rivals back', of: (c: Chance) => (c.change.blocked ? (c.change.block ?? 0) : 0) },
] as const

const tenth = (x: number) => String(Math.round(10 * x) / 10)
const promise = (c: Chance) => c.chance * c.worth

/** The sum of a list where each next one counts for half. */
const inTurn = (list: number[]) => [...list].sort((a, b) => b - a).reduce((n, x, i) => n + x * WEIGHTS.nextChance ** i, 0)

function reasonOf(c: Chance, kinds: string[], nearest: boolean, nameOf: (id: EmpireId) => string): Reason {
  const { glory = 0, income = 0, levels = 0, block = 0, blocked } = c.change
  const gains: ReasonPart[] = [
    ...(glory >= 0.05 ? [{ label: 'Glory', value: Math.min(1, glory / 3), shown: `+${tenth(glory)}`, sum: 'at each Harvest' }] : []),
    ...(income > 0 ? [{ label: 'Income', value: Math.min(1, income / 10), shown: `+$${tenth(income)}`, sum: 'a turn' }] : []),
    ...(levels > 0 ? [{ label: 'Progress', value: Math.min(1, levels / 6), shown: `+${levels}`, sum: levels === 1 ? 'level' : 'levels' }] : []),
    ...(blocked && block >= 0.05 ? [{ label: 'Blocks', value: Math.min(1, block / 3), shown: `+${tenth(block)}`, sum: `counted at each Harvest, for glory rivals miss, ${nameOf(blocked)} most` }] : []),
  ]
  return {
    text: `${nearest ? 'The nearest to one: ' : `For ${kinds.join(' and ')}: `}${c.text}`,
    parts: [{ label: 'Chance', value: c.chance, sum: c.sum }, ...gains, { label: 'Worth', value: Math.min(1, c.worth / 10), shown: tenth(c.worth), sum: 'glory over the empire’s life, if it works' }],
    areas: c.areas,
    ...(c.rival ? { rival: c.rival } : {}),
  }
}

function findingOf(empireId: EmpireId, chances: Chance[], nameOf: (id: EmpireId) => string): Finding {
  // The best of each kind; one that is best for several is told once.
  const picked = new Map<Chance, string[]>()
  for (const kind of KINDS) {
    const [top] = chances.filter((c) => kind.of(c) > 0).sort((a, b) => b.chance * kind.of(b) - a.chance * kind.of(a) || promise(b) - promise(a))
    if (top) picked.set(top, [...(picked.get(top) ?? []), kind.name])
  }
  const all = [...picked].sort(([a], [b]) => promise(b) - promise(a))
  const good = all.filter(([c]) => promise(c) >= WEIGHTS.worthwhile)
  return {
    empireId,
    verdict: good.length ? 'opportunity' : 'none',
    stake: inTurn(all.map(([c]) => promise(c))),
    reasons: (good.length ? good : all.slice(0, 1)).map(([c, kinds]) => reasonOf(c, kinds, !good.length, nameOf)),
  }
}

export const opportunities: Goal = {
  id: 'opportunities',
  name: 'Opportunities',
  question: 'What could this empire do next to increase its glory, its income or its progress, or to hold rivals back?',
  stake: 'glory to win',
  verdicts: [
    { id: 'opportunity', label: 'Opportunity', tone: 'chance', means: `Something it could do promises ${WEIGHTS.worthwhile} glory or more over the empire’s life, its chance counted.` },
    { id: 'none', label: 'No opportunity', tone: 'calm', means: 'Nothing in reach promises that much.' },
  ],
  assess(ctx, me, ev) {
    const { chances } = prospectsOf(ctx, me, ev)
    const m = ix(ctx)
    const watched = chances
      .filter((c) => c.how === 'take' && (c.gain ?? 0) > 0)
      .slice(0, WATCHED)
      .map((c) => {
        const area = c.areas[0]
        // Next to it, wherever the empire may stand by then; and where it could come from now, over the water (as many as its ships carry) or two areas away.
        const beside = (m.neighbours.get(area) ?? []).filter((a) => m.area.get(a)!.kind === m.area.get(area)!.kind)
        const from = [
          ...beside.map((a) => ({ a, via: a, over: wayIn(ctx, a, area), most: Infinity })),
          ...(c.parties ?? []).filter((p) => !beside.includes(p.from)).map((p) => ({ a: p.from, via: p.via, over: p.over, most: p.over === 'sea' ? p.units : Infinity })),
        ]
        return { ...c, area, worth: Math.min(c.worth, c.gain!), from }
      })
    const muster = new Muster(watched.flatMap((c) => [c.area, ...c.from.map((f) => f.a)].map((a): [EmpireId, AreaId] => [c.empireId, a])))
    return {
      findings: Object.values(ctx.g.empires)
        .filter((e) => e.owner === me)
        .map((e) => findingOf(e.id, chances.filter((c) => c.empireId === e.id), (id) => ctx.g.empires[id].name)),
      worth(next) {
        if (!watched.length) return 0
        muster.count(next)
        const open = new Map<EmpireId, number[]>()
        const claimed = new Set<AreaId>()
        for (const c of watched) {
          const e = next.g.empires[c.empireId]
          // One taken, or being fought for, is no longer to be hoped for.
          if (!e || claimed.has(c.area) || muster.at(c.empireId, c.area).length) continue
          const parties = c.from.flatMap(({ a, via, over, most }): Party[] => {
            const stack = muster.at(c.empireId, a)
            const units = Math.min(stack.length - 1, most)
            return units > 0 ? [{ from: a, via, units, over, ...forceOf(next, c.area, best(stack, units)) }] : []
          })
          if (!parties.length) continue
          const holder = next.g.areas[c.area]?.heldBy ?? null
          const defender = holder && holder !== 'kingdom' ? next.g.empires[holder] : undefined
          const strike = bestStrike(next, parties, e, defender)
          const chance = holder ? capacityOf(strike.attack + edge(e, defender) - defenceAgainst(next, c.area, holder, strike, e, me) - (defender ? surprise(next, defender) : 0)) : 1
          if (!chance) continue
          claimed.add(c.area)
          open.set(c.empireId, [...(open.get(c.empireId) ?? []), chance * c.worth])
        }
        return WEIGHTS.opportunity * [...open.values()].reduce((n, list) => n + inTurn(list), 0)
      },
    }
  },
}
