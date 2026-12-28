// The sixth goal (Lior, 28 Dec 2026: "to be able to tell if the empire's glory
// yield is good enough, and if not whether it can be improved. To be improved,
// it needs to prioritize what to improve and come up with a plan to improve it.
// If no such plan is good, it should prioritize replacing the empire asap").
//
// Good enough is what empires usually earn: the average on the board, since an
// empire takes up one of its player's few places whatever its card is like. One
// below that is looked at category by category (./sources.ts): the steps that
// raise it most for the actions they take make up the plan. The plan is judged
// as a whole, since the categories compete for the one action the empire has a
// turn (Lior, 28 Dec 2026: temples take a Civilise, "which conflicts with the
// other categories (that required construction and manouvre)"): each step waits
// for those before it, and pays only at the Harvests left after it. If even then
// it would earn less than a new empire does, it is to be replaced; ./future.ts
// says when that can't wait.
//
// So far it only judges: no move hangs on it (./index.ts `judge` leaves it out),
// and only the Goals panel asks it.

import type { Ctx } from '../../engine/context.ts'
import { ordinal } from '../../engine/harvest.ts'
import type { EmpireId, PlayerId } from '../../types.ts'
import type { Evaluator } from '../evaluate.ts'
import type { Finding, Goal, Reason } from './goal.ts'
import { lasting } from './life.ts'
import { gloryNow, sourcesOf, yieldOf, type Source, type Step } from './sources.ts'

/** The share of the usual glory that is good enough. */
const ENOUGH = 0.9
/** What a new empire is worth against the usual. In 32 of its own games (28 Dec 2026) new ones went on to earn 2.5 at a Harvest, those that came out below this 1.7, and those with a plan 2.7. */
const NEWCOMER = 0.7
/** Turns before an empire is judged: a new one has yet to spread. */
const SETTLED = 3
/** Turns a new empire needs to be worth its start. */
const ROOM = 4
/** Harvests a plan is judged over: what it counts on doesn't hold much longer. */
const HORIZON = 6
/** Glory at a Harvest from which a plan is worth the name. */
const WORTHWHILE = 0.3

export interface Standing {
  verdict: 'good' | 'improve' | 'steady' | 'replace' | 'young' | 'late'
  /** Glory at a Harvest: now, what is likely to be lost, what the plan would bring on average until `HORIZON`, and what empires usually earn. */
  rate: number
  fears: number
  hopes: number
  usual: number
  sources: Source[]
  /** What to do, the first thing first, and the turn from now each is done in. */
  plan: { source: Source; step: Step; from: number; done: number }[]
  /** The Harvests it was judged over. */
  over: number
}

/** The steps worth most for the actions they take, one for each category, one after the other, as long as each still pays. */
function planOf(sources: Source[], over: number): Standing['plan'] {
  let turn = 0
  const plan: Standing['plan'] = []
  const ideas = sources.flatMap((source) => source.steps.slice(0, 1).map((step) => ({ source, step }))).sort((a, b) => yieldOf(b.step) - yieldOf(a.step))
  for (const idea of ideas) {
    // One march into the same areas serves several categories.
    const shared = plan.find((p) => p.step.action === idea.step.action && idea.step.areas.length > 0 && idea.step.areas.every((a) => p.step.areas.includes(a)))
    if (shared) plan.push({ ...idea, from: shared.from, done: shared.done })
    else if (turn + idea.step.actions <= over) {
      plan.push({ ...idea, from: turn + 1, done: turn + idea.step.actions })
      turn += idea.step.actions
    }
  }
  return plan
}

/** What a plan adds at a Harvest on average: a step done in its first turn pays at every one, a later one only at those after it. */
const brings = (plan: Standing['plan'], over: number): number => plan.reduce((n, { step, done }) => n + (step.chance * step.gain * (over - done + 1)) / over, 0)

function verdictOf(x: Omit<Standing, 'verdict'>, age: number, turns: number): Standing['verdict'] {
  const sure = x.rate - x.fears
  if (sure >= ENOUGH * x.usual) return 'good'
  if (age < SETTLED) return 'young'
  if (sure + x.hopes >= NEWCOMER * x.usual) return x.hopes >= WORTHWHILE ? 'improve' : 'steady'
  return turns <= ROOM ? 'late' : 'replace'
}

export function standingsOf(ctx: Ctx, me: PlayerId, ev: Evaluator): Map<EmpireId, Standing> {
  const { empires, turn } = ctx.g
  // New ones say little about what is usual, unless there are hardly any others.
  const settled = Object.values(empires).filter((e) => turn - e.startedTurn >= 2)
  const all = settled.length >= 3 ? settled : Object.values(empires)
  const usual = Math.max(1, all.reduce((n, e) => n + gloryNow(ctx, e), 0) / Math.max(1, all.length))
  return new Map(
    [...sourcesOf(ctx, me, ev)].map(([id, sources]) => {
      const over = Math.max(1, Math.min(HORIZON, ev.turns - 1))
      const plan = planOf(sources, over)
      const found = {
        rate: gloryNow(ctx, empires[id]),
        fears: sources.reduce((n, { threats: [first] }) => n + (first ? first.chance * first.loss : 0), 0),
        hopes: brings(plan, over),
        usual,
        sources,
        plan,
        over,
      }
      return [id, { ...found, verdict: verdictOf(found, turn - empires[id].startedTurn, ev.turns) }]
    }),
  )
}

const tenth = (x: number) => String(Math.round(10 * x) / 10 || 0)
const percent = (x: number) => `${Math.round(100 * x)}%`
const share = (x: number, usual: number) => Math.min(1, Math.max(0, x / (2 * usual)))
const ACTION = { production: 'Production', trade: 'Trade and progress', manoeuvre: 'Manoeuvre', civilise: 'Civilise' } as const

const inShort = (x: Standing): string => {
  const earns = `earns ${tenth(x.rate)} at a Harvest, where empires usually earn ${tenth(x.usual)}`
  switch (x.verdict) {
    case 'good':
      return `Good enough: it ${earns}.`
    case 'improve':
      return `Not good enough: it ${earns}. ${x.plan[0].source.label} first.`
    case 'steady':
      return `Too low and hard to improve: it ${earns}. ${x.plan.length ? 'Its best plan hardly raises that' : 'Nothing in reach would raise it'}, but a new empire would hardly do better.`
    case 'young':
      return `Too new to judge: it ${earns}.`
    case 'late':
      return `Not good enough: it ${earns}. Too few turns are left for a new empire to do better.`
    case 'replace':
      return `Not good enough: it ${earns}. ${x.plan.length ? 'Even with its best plan' : 'Nothing in reach would raise it:'}${x.fears >= 0.05 ? (x.plan.length ? ' and what threatens it' : ' with what threatens it') : ''} it comes to ${tenth(Math.max(0, x.rate - x.fears + x.hopes))}, where a new empire is likely to earn ${tenth(NEWCOMER * x.usual)}.`
  }
}

/** A category in a line: its place, what threatens it, what would raise it. */
function lineOf({ id, glory, most, rank, value, behind, threats: [threat], steps: [step] }: Source): string {
  return [
    rank ? `${ordinal(rank)} with ${id === 'religion' ? `$${tenth(value ?? 0)} from areas with its temples` : tenth(value ?? 0)}` : '',
    glory >= most && most > 0 ? 'all it can pay' : '',
    threat ? `threat: ${threat.text} (${percent(threat.chance)}, −${tenth(threat.loss)})` : '',
    step ? `chance: ${step.text} (${percent(step.chance)}, +${tenth(step.gain)})` : '',
    behind && !step ? `${behind.more} for the next place, ${behind.turns ? `about ${behind.turns} ${behind.turns === 1 ? 'turn' : 'turns'} of its actions` : 'and no way there in sight'}` : '',
    behind && !step && !behind.reaches ? 'none of those ahead in its reach' : '',
  ].filter(Boolean).join('; ') || 'nothing in reach'
}

function reasonsOf(x: Standing): Reason[] {
  const from = [...x.sources].sort((a, b) => b.glory - a.glory)
  return [
    {
      text: inShort(x),
      parts: [
        { label: 'Earns', value: share(x.rate, x.usual), shown: tenth(x.rate), sum: 'glory at a Harvest now' },
        { label: 'At risk', value: share(x.fears, x.usual), shown: tenth(x.fears), sum: 'likely to be lost in the next turns' },
        { label: 'Plan', value: share(x.hopes, x.usual), shown: `+${tenth(x.hopes)}`, sum: x.plan.length ? `on average over ${x.over === 1 ? 'the next Harvest' : `the next ${x.over} Harvests`}, by the chance of each step and the turns it takes` : 'nothing in reach' },
      ],
      areas: [],
    },
    ...x.plan.map(({ source, step, from, done }, i): Reason => ({
      text: `${i + 1}. ${source.label}: ${step.text}.`,
      parts: [
        { label: 'Adds', value: share(step.gain, x.usual), shown: `+${tenth(step.gain)}`, sum: `at each Harvest; it pays ${tenth(source.glory)} now` },
        { label: 'Chance', value: step.chance, sum: `${ACTION[step.action]}${step.then ? `, then ${ACTION[step.then]}` : ''}, ${from === done ? `${ordinal(done)} turn from now` : `${ordinal(from)} to ${ordinal(done)} turn from now`}` },
      ],
      areas: step.areas,
      ...(step.rival ? { rival: step.rival } : {}),
    })),
    { text: 'Where its glory comes from', parts: from.map((s) => ({ label: s.label, value: s.most ? Math.max(0, s.glory / s.most) : 0, shown: `${tenth(s.glory)} of ${tenth(s.most)}`, sum: lineOf(s) })), areas: [] },
  ]
}

function findingOf(empireId: EmpireId, x: Standing, turns: number): Finding {
  const over = lasting(Math.max(1, turns - 1))
  const missing = x.verdict === 'improve' ? x.hopes : x.verdict === 'replace' ? NEWCOMER * x.usual - (x.rate - x.fears) : 0
  return { empireId, verdict: x.verdict, stake: over * Math.max(0, missing), reasons: reasonsOf(x) }
}

export const standing: Goal = {
  id: 'standing',
  name: 'Glory',
  question: 'Does this empire earn enough glory, and if not, what should it improve first, or should another take its place?',
  stake: 'glory to win',
  verdicts: [
    { id: 'good', label: 'Good enough', tone: 'calm', means: `It earns about what empires on the board usually do (${percent(ENOUGH)} or more), what threatens it counted.` },
    { id: 'improve', label: 'Improve', tone: 'chance', means: 'It earns less than that, but a plan in its reach would raise it.' },
    { id: 'steady', label: 'Hard to improve', tone: 'calm', means: 'It earns less than that and has no plan worth the name, but a new empire would hardly do better.' },
    { id: 'replace', label: 'Replace', tone: 'alarm', means: `Even its best plan leaves it below what a new empire is likely to earn, ${percent(NEWCOMER)} of the usual.` },
    { id: 'young', label: 'Too new', tone: 'calm', means: `It is less than ${SETTLED} turns old.` },
    { id: 'late', label: 'Too late', tone: 'calm', means: `It earns too little, but with ${ROOM} turns or fewer left a new empire would no longer pay.` },
  ],
  assess(ctx, me, ev) {
    return { findings: [...standingsOf(ctx, me, ev)].map(([id, x]) => findingOf(id, x, ev.turns)), worth: () => 0 }
  },
}
