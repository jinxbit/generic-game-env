// Witnesses and compilers: the chronicle told by people who lived it, then
// gathered into histories by people who came after (Lior, 13 Dec 2026).
//
// "Local ongoing stories, told by someone who goes through the events, by
// definition don't require big context, but are still grounded by what is
// happening in the game. A person is telling with its limited knowledge. Big
// geopolitical stories require context, and are better told by a narrator
// that has the big picture in mind." "A witness writes like Thucydides; a
// compiler is like Tacitus."
//
// The engine decides; Claude writes. Per period:
// - **The plan** (witnessPlan, no AI, seeded): about ten accounts, picked
//   from the period's actions (Translate's split, chronicleFrame.ts
//   empireActions) weighted by how big they are (data/chronicleWitnesses.ts
//   EVENT_SIZE: a capital taken, a battle, a people rising or falling, a
//   founding, a betrayal, a crossing). Each gets a kind of account by what
//   it is about (a general's report, a soldier's letter, a victory stele or a
//   lament; a ruler's memoir, a court diary or a decree; a dedication or a
//   builder's record; a merchant's letter or a traveller's tale; an envoy's
//   report, an oath tablet or a rumour), a side (the winner's, the loser's, a
//   third people's looking on, or the people's own), an author's role and one
//   or two biases. The period's biggest decision is told by the ruler who
//   made it more often than not (RULER_AUTHOR). A series (a memoir, a diary)
//   goes on in later periods while its author lives; an author dies with
//   their people, or by roll. A big event may get two accounts from opposite
//   sides (option twoSides); a war always gets both, the winner's and the
//   loser's, before small events get any (a place is held for it). The
//   records survive or not: an account is kept at its people's seat as the
//   record stood then, and when that seat is taken after it was written (the
//   same period counts) it may be lost, or known only as once told
//   (CAPITAL_TAKEN_FATE); the fate is rolled when that happens and never read
//   ahead (recordsAsOf), as a live game would. The plan also names
//   what is compiled after the period: a people's fall, an age's end, the
//   game's end (compileTriggers).
// - **Settings** (cheap model): a culture sheet per people and age (rule and
//   titles, pride, wants, gods and oaths, naming), a setting per account (its
//   author: name, role, home, biases, where they stood, what they saw and
//   missed, mood, one concrete detail), and one per compile.
// - **Frame** (the annals' own, chronicleFrame.ts) only for the actions of
//   planned accounts whose author was near the decision: a ruler gets it as
//   their own reasons, a courtier or an enemy as reasons heard or guessed.
// - **The witness** (witnessBrief): one account per plan entry, free text,
//   from the entry's events only, in the author's people's words, with the
//   setting, the culture sheet, the name sheet and (for a series) the
//   author's earlier accounts.
// - **The compiler** (compileBrief): one history per trigger, from the
//   accounts that survived, the engine's skeleton (who held what and when;
//   each war's sides, years and winner, chronicleRelations.ts warOutcome) and
//   the relations cues as material.
// - **Names and check** (namesBrief): the names a history fixes join the name
//   sheet later witnesses get; a check against the skeleton only warns.
//
// The witnesses are a lab recipe (packages/chronicle-lab, recipe
// `witnesses`); the game does not run them. Pure: no React, no I/O.

import { ambitionWords } from './chronicleArcs.ts'
import { empireActions, type EmpireAction, type EventGroup, type ParsedFrame } from './chronicleFrame.ts'
import { eventText } from './chronicleHappenings.ts'
import { identityLine, rolledIdentities } from './chronicleIdentities.ts'
import { hash, isBetrayal, pairKey, weightedPick } from './chronicleReadings.ts'
import { age, landsNear, phases, relationCues, stands, warOutcome } from './chronicleRelations.ts'
import { eraOf, ERAS } from './data/chronicleRelations.ts'
import {
  ACCOUNT_KINDS,
  ACCOUNTS_PER_PERIOD,
  AUTHOR_DIES,
  BETRAYAL_WEIGHT,
  BIASES,
  BIG_EVENT,
  CAPITAL_TAKEN_FATE,
  COMPILER_DISTANCE,
  COMPILER_ROLES,
  COMPILER_VIEWS,
  CROSSING,
  EVENT_SIZE,
  PEOPLE_FALLS_FATE,
  RULER_AUTHOR,
  RULER_KIND,
  RULER_NOT,
  SERIES_GOES_ON,
  type AccountCategory,
  type WitnessSide,
} from './data/chronicleWitnesses.ts'
import type { GameState } from './rules.ts'
import type { ChronicleEvent } from './types.ts'

export type { AccountCategory, WitnessSide } from './data/chronicleWitnesses.ts'

/** What became of an account's record by the end of the game. */
export type RecordFate = 'kept' | 'lost' | 'once told'

/** One planned account. Everything here is the engine's; edit plan.json and resume to change it. */
export interface WitnessEntry {
  /** `w03-02`: period 3, the second account. */
  id: string
  turn: number
  /** The told events it covers (the action's group), in order. */
  events: number[]
  /** Its biggest event, in the engine story's words (for the plan only: the brief gives every event). */
  headline: string
  category: AccountCategory
  kind: string
  series: boolean
  side: WitnessSide
  /** The author's people (`e20`). */
  people: string
  role: string
  biases: string[]
  /** The author (`a03-02`): the same id in a later period continues a series. */
  author: string
  /** The author's earlier account this one continues (a series). */
  continues?: string
  /** Frame: the ruler's own reasons, reasons heard or guessed (near the decision), or none. */
  frame: 'own' | 'heard' | 'none'
  /** The people whose action it tells (null: no one's). */
  actor: string | null
  /** The action's told events, for its Frame (frameBrief's `only`); shared by every entry of the action. */
  frameEvents?: number[]
  /** Where the record is kept: its people's seat (an area id), if known. */
  keptAt: string | null
  fate: RecordFate
  /** The period its record was lost, or became known only as once told, and why. */
  lostTurn?: number
  lostWhy?: string
  /** How big its events are (EVENT_SIZE). */
  weight: number
}

/** A series author: they write in later periods while they live. */
export interface WitnessAuthor {
  id: string
  people: string
  role: string
  kind: string
  biases: string[]
  since: number
  /** Their accounts so far, in order. */
  accounts: string[]
  diedTurn?: number
  died?: string
}

/** A history to compile after a period: a people's fall, an age's end, the game's end. */
export interface CompileTrigger {
  /** `fall-e20`, `age-1`, `end`. */
  id: string
  kind: 'fall' | 'age' | 'end'
  turn: number
  people?: string
  age?: number
  title: string
}

export interface WitnessPlan {
  turn: number
  /** The accounts asked for this period (the plan may hold fewer, or more with two sides). */
  accounts: number
  entries: WitnessEntry[]
  /** The series authors after this period: the living ones go on, the dead are noted once. */
  authors: WitnessAuthor[]
  compiles: CompileTrigger[]
}

export interface WitnessPlanOptions {
  /** Accounts per period (ACCOUNTS_PER_PERIOD). */
  accounts?: number
  /** A big event gets two accounts from opposite sides. */
  twoSides?: boolean
  /** The told events (Translate's story): only these are planned. */
  told: number[]
  /** The run's last period: the game's end is compiled there. */
  lastTurn: number
}

const pad = (n: number) => String(n).padStart(2, '0')
const unit = (seed: string) => hash(seed) / 0x100000000
const nameOf = (state: GameState, id: string) => state.game.empires[id]?.name ?? state.game.fallen.find((e) => e.id === id)?.name ?? id
const the = (state: GameState, id: string) => `the ${nameOf(state, id)}`
/** "a scribe", "an exile", "the ruler's scribe": a role with its article. */
export const aRole = (role: string) => (/^the\b/i.test(role) ? role : /^[aeiou]/i.test(role) ? `an ${role}` : `a ${role}`)
const areaName = (state: GameState, id: string) => state.game.map?.areas.find((a) => a.id === id)?.name ?? id

/** How big an event is, and what it is about; null for one no account tells. */
export function eventSize(e: ChronicleEvent): { category: AccountCategory; weight: number } | null {
  if (isBetrayal(e)) return { category: 'diplomacy', weight: BETRAYAL_WEIGHT }
  if (e.kind === 'movement' && (e.empires ?? []).length < 2) {
    const bySea = ((e.data?.moves as { by?: string }[] | undefined) ?? []).some((m) => m.by === 'sea')
    return { category: CROSSING.category, weight: bySea ? CROSSING.bySea : CROSSING.weight }
  }
  if (e.kind === 'event' && !e.data?.target) return null
  return EVENT_SIZE[e.kind] ?? null
}

/** One account the period could have: an action's group of events, how big, what about, and who won. */
export interface WitnessCandidate {
  events: number[]
  actor: string | null
  met: string | null
  action: EmpireAction
  category: AccountCategory
  weight: number
  /** Its biggest event. */
  head: number
  winner: string | null
  loser: string | null
}

/** Who won a group's contest, from the record: the last battle's winner, a capital taken, a people fallen. */
function contestOf(events: ChronicleEvent[], actor: string | null, met: string | null): { winner: string | null; loser: string | null } {
  let winner: string | null = null
  let loser: string | null = null
  for (const e of events) {
    const [x, y] = e.empires ?? []
    if (e.kind === 'battle') {
      const w = (e.data as { winner?: 'active' | 'defender' | null } | undefined)?.winner
      if (w === 'active' && x && y) [winner, loser] = [x, y]
      else if (w === 'defender' && x && y) [winner, loser] = [y, x]
    } else if (e.kind === 'capitalFalls' && x && y) [winner, loser] = [y, x]
    else if (e.kind === 'empireFalls' && x) {
      loser = x
      if (!winner && actor && actor !== x) winner = actor
    }
  }
  if (!winner && !loser && met && actor && events.some((e) => e.kind === 'battle')) return { winner: null, loser: null }
  return { winner, loser }
}

/** The period's possible accounts: one per action group with something to tell, biggest first. */
export function witnessCandidates(state: GameState, turn: number, told: number[]): WitnessCandidate[] {
  const keep = new Set(told)
  const events = state.game.chronicle.filter((e) => e.turn === turn && keep.has(e.seq))
  const out: WitnessCandidate[] = []
  for (const action of empireActions(events)) {
    for (const g of action.groups as EventGroup[]) {
      const evs = g.events.map((s) => events.find((e) => e.seq === s)!).filter(Boolean)
      const sized = evs.map((e) => ({ e, size: eventSize(e) })).filter((x): x is { e: ChronicleEvent; size: { category: AccountCategory; weight: number } } => x.size !== null)
      if (!sized.length) continue
      const top = sized.reduce((a, b) => (b.size.weight > a.size.weight ? b : a))
      const others = sized.filter((x) => x !== top && x.size.weight >= 2).length
      const { winner, loser } = contestOf(evs, action.actor, g.met ?? null)
      out.push({ events: g.events, actor: action.actor, met: g.met ?? null, action, category: top.size.category, weight: Math.min(8, top.size.weight + 0.5 * others), head: top.e.seq, winner, loser })
    }
  }
  return out.sort((a, b) => b.weight - a.weight || a.events[0] - b.events[0])
}

/**
 * A people's seat as of an event (`atSeq`, the account's last), from the record alone
 * (never the board at the game's end, which would be hindsight): where it
 * rose, or where its capital moved; after its capital fell, its first city
 * founded since (08.045), else no seat (its records go with the people).
 */
export function seatOf(state: GameState, people: string, atSeq: number): string | null {
  let seat: string | null = null
  let fell = false
  for (const e of state.game.chronicle) {
    if (e.seq > atSeq || e.empires?.[0] !== people) continue
    if (e.kind === 'empireRises' || e.kind === 'capitalMoved') [seat, fell] = [e.areas?.[0] ?? seat, false]
    else if (e.kind === 'capitalFalls' && (e.areas ?? []).includes(seat ?? '')) [seat, fell] = [null, true]
    else if (fell && e.kind === 'cityFounded' && e.areas?.[0]) [seat, fell] = [e.areas[0], false]
  }
  return seat
}

/**
 * What has become of an account's record by the end of period `asOf`,
 * rolled when it happens (seeded by the account, so the lab and a live game
 * roll alike) and never read ahead: its seat taken after the account was
 * written (later the same period counts), or its people passed from history.
 */
export function recordFate(state: GameState, entry: Pick<WitnessEntry, 'id' | 'turn' | 'events' | 'people' | 'keptAt'>, asOf: number): Pick<WitnessEntry, 'fate' | 'lostTurn' | 'lostWhy'> {
  const seed = `${state.gameId}:witness:fate:${entry.id}`
  const written = Math.max(...entry.events)
  const after = (e: ChronicleEvent) => e.seq > written && e.turn <= asOf && e.empires?.[0] === entry.people
  const taken = entry.keptAt ? state.game.chronicle.find((e) => after(e) && e.kind === 'capitalFalls' && (e.areas ?? []).includes(entry.keptAt!)) : undefined
  if (taken) {
    const fate = weightedPick(CAPITAL_TAKEN_FATE.map((f) => ({ item: f.fate, weight: f.weight })), seed) ?? 'lost'
    const where = areaName(state, entry.keptAt!)
    if (fate === 'kept') return { fate, lostTurn: taken.turn, lostWhy: `carried off when ${where} fell to ${the(state, taken.empires![1])} (period ${taken.turn}), and kept` }
    return { fate, lostTurn: taken.turn, lostWhy: `${fate === 'lost' ? 'lost' : 'lost, known only as once told,'} when ${where} fell to ${the(state, taken.empires![1])} (period ${taken.turn})` }
  }
  const fell = state.game.chronicle.find((e) => after(e) && e.kind === 'empireFalls')
  if (fell) {
    const fate = weightedPick(PEOPLE_FALLS_FATE.map((f) => ({ item: f.fate, weight: f.weight })), seed) ?? 'kept'
    if (fate !== 'kept') return { fate, lostTurn: fell.turn, lostWhy: `${fate === 'lost' ? 'lost' : 'scattered, known only as once told,'} when ${the(state, entry.people)} passed from history (period ${fell.turn})` }
  }
  return { fate: 'kept' }
}

/**
 * The entries as they stand at the end of period `asOf`: each record's fate
 * rolled if it has happened by then. A fate the plan already holds (one that
 * happened in its own period, or one written into plan.json by hand) stays.
 */
export function recordsAsOf(state: GameState, entries: WitnessEntry[], asOf: number): WitnessEntry[] {
  return entries.map((e) => {
    if (e.fate !== 'kept' || e.lostWhy) return e.lostTurn !== undefined && e.lostTurn > asOf ? { ...e, fate: 'kept', lostTurn: undefined, lostWhy: undefined } : e
    const f = recordFate(state, e, asOf)
    return f.fate === 'kept' && !f.lostWhy ? e : { ...e, ...f }
  })
}

/** A leader the record names (Hammurabi), or null for an unnamed one (a Populist rises: a kind, not a name). */
const namedLeader = (e: ChronicleEvent): string | null => {
  const d = e.data as { leader?: string; named?: boolean } | undefined
  return e.kind === 'leaderRises' && d?.leader && d.named !== false ? d.leader : null
}

/** The ruler of a people in a period, as the record names one (a leader that rose and was not lost), else null. */
export function rulerOf(state: GameState, people: string, turn: number): string | null {
  let name: string | null = null
  for (const e of state.game.chronicle) {
    if (e.turn > turn || e.empires?.[0] !== people) continue
    const leader = (e.data as { leader?: string } | undefined)?.leader
    if (namedLeader(e)) name = namedLeader(e)
    if (e.kind === 'leaderLost' && leader === name) name = null
  }
  return name
}

/** The peoples standing in a period: its harvest's roll, else every people in its events. */
function standingIn(state: GameState, turn: number): string[] {
  const harvest = state.game.chronicle.find((e) => e.turn === turn && e.kind === 'harvest')
  return [...new Set(harvest ? harvest.empires ?? [] : state.game.chronicle.filter((e) => e.turn === turn).flatMap((e) => e.empires ?? []))].sort()
}

/** What is compiled after a period: each people that fell in it, the age that ended with it, the game at its end. */
export function compileTriggers(state: GameState, turn: number, lastTurn: number): CompileTrigger[] {
  const out: CompileTrigger[] = []
  for (const e of state.game.chronicle) if (e.turn === turn && e.kind === 'empireFalls' && e.empires?.[0]) out.push({ id: `fall-${e.empires[0]}`, kind: 'fall', turn, people: e.empires[0], title: `The fall of the ${nameOf(state, e.empires[0])}` })
  const now = age(state, turn)
  const next = turn < lastTurn ? age(state, turn + 1) : now
  if (turn === lastTurn) out.push({ id: 'end', kind: 'end', turn, title: 'The history of the known world' })
  else if (next > now) out.push({ id: `age-${now}`, kind: 'age', turn, age: now, title: `The end of ${ERAS[eraOf(now)].name.replace(/ \(.*\)$/, '')}, age ${now}` })
  return out
}

/** Picks `n` of the candidates, seeded, by size (bigger more likely), in the record's order. */
function pickCandidates(state: GameState, turn: number, all: WitnessCandidate[], n: number, must: WitnessCandidate[] = []): WitnessCandidate[] {
  if (all.length <= n) return [...all].sort((a, b) => a.events[0] - b.events[0])
  const out: WitnessCandidate[] = must.slice(0, n)
  const pool = all.filter((c) => !out.includes(c))
  for (let i = 0; out.length < n && pool.length; i++) {
    const k = weightedPick(pool.map((c, j) => ({ item: j, weight: c.weight ** 1.5 })), `${state.gameId}:witness:pick:${turn}:${i}`) ?? 0
    out.push(pool.splice(k, 1)[0])
  }
  return out.sort((a, b) => a.events[0] - b.events[0])
}

/** One or two biases, seeded; a ruler's never those of a subject (RULER_NOT). */
function biasesFor(seed: string, ruler = false): string[] {
  const list = ruler ? BIASES.filter((b) => !RULER_NOT.includes(b)) : BIASES
  const first = Math.floor(unit(`${seed}:b1`) * list.length)
  if (unit(`${seed}:b#`) < 0.5) return [list[first]]
  let second = Math.floor(unit(`${seed}:b2`) * (list.length - 1))
  if (second >= first) second++
  return [list[first], list[second]]
}

/** A third people looking on: standing, not in the contest, nearest first; null if none. */
function bystander(state: GameState, turn: number, c: WitnessCandidate, seed: string): string | null {
  const involved = new Set([c.actor, c.met, c.winner, c.loser].filter(Boolean) as string[])
  const others = standingIn(state, turn).filter((p) => !involved.has(p))
  if (!others.length) return null
  const near = c.actor ? others.filter((p) => landsNear(state, p, c.actor!, turn)) : []
  return weightedPick((near.length ? near : others).map((p) => ({ item: p, weight: 1 })), seed)
}

/**
 * The plan for one period (see the head of this file): which accounts, of
 * what kind, by whom, from which side; the series authors that go on or die;
 * what becomes of each record; what is compiled after the period. `earlier`:
 * the plans of the periods before, in order (the series and its authors
 * come from them; an edited earlier plan is read as it was edited).
 */
export function witnessPlan(state: GameState, turn: number, o: WitnessPlanOptions, earlier: WitnessPlan[] = []): WitnessPlan {
  const g = state.gameId
  const n = Math.max(1, Math.round(o.accounts ?? ACCOUNTS_PER_PERIOD))
  const before = earlier.at(-1)?.authors.filter((a) => a.diedTurn === undefined) ?? []
  // The series authors: those whose people stands go on, unless the roll ends them.
  const authors: WitnessAuthor[] = before.map((a) => {
    if (!stands(state, a.people, turn)) return { ...a, diedTurn: turn, died: `${the(state, a.people)} passed from history` }
    if (unit(`${g}:witness:dies:${a.id}:${turn}`) < AUTHOR_DIES) return { ...a, diedTurn: turn, died: 'died, or stopped writing' }
    return { ...a, accounts: [...a.accounts] }
  })
  const living = () => authors.filter((a) => a.diedTurn === undefined)
  // Only actions some people did or suffered (a world event with no one in it has no witness).
  const all = witnessCandidates(state, turn, o.told).filter((c) => c.actor || state.game.chronicle.find((x) => x.seq === c.head)?.empires?.length)
  // The period's wars (a big contest: a battle, a capital taken, a people
  // fallen): each gets an account from both sides before small events get
  // one. Its big actions are always picked; a war with only one is held a
  // place for its second side (at most a third of the period's accounts).
  const warOf = (c: WitnessCandidate) => (c.winner && c.loser ? [c.winner, c.loser].sort().join('|') : null)
  const big = all.filter((c) => warOf(c) && c.weight >= BIG_EVENT)
  const wars = new Map<string, WitnessCandidate>()
  for (const c of big) if (!wars.has(warOf(c)!)) wars.set(warOf(c)!, c)
  const held = Math.min([...wars.keys()].filter((w) => big.filter((c) => warOf(c) === w).length === 1).length, Math.floor(n / 3))
  const picked = pickCandidates(state, turn, all, n - held, big.slice(0, n - held))
  const sidesOf = new Map<string, Set<WitnessSide>>()
  const told = (c: WitnessCandidate, side: WitnessSide) => {
    const w = warOf(c)
    if (w && (side === 'winner' || side === 'loser')) sidesOf.set(w, new Set([...(sidesOf.get(w) ?? []), side]))
  }
  // The period's biggest decision: its biggest action with an actor.
  const biggest = all.find((c) => c.actor)
  const entries: WitnessEntry[] = []
  const used = new Set<string>()
  const add = (c: WitnessCandidate, base: Omit<WitnessEntry, 'id' | 'turn' | 'events' | 'headline' | 'category' | 'actor' | 'frameEvents' | 'keptAt' | 'fate' | 'weight' | 'frame' | 'author'> & { author?: string }) => {
    const id = `w${pad(turn)}-${pad(entries.length + 1)}`
    const author = base.author ?? `a${pad(turn)}-${pad(entries.length + 1)}`
    const near = c.actor !== null && (base.people === c.actor || base.people === c.met)
    const frame: WitnessEntry['frame'] = !c.actor ? 'none' : base.role.startsWith('ruler') && base.people === c.actor ? 'own' : near ? 'heard' : 'none'
    const keptAt = seatOf(state, base.people, Math.max(...c.events))
    const e: WitnessEntry = {
      id,
      turn,
      events: c.events,
      headline: eventText(state.game.chronicle.find((x) => x.seq === c.head)!, state),
      category: c.category,
      ...base,
      author,
      frame,
      actor: c.actor,
      ...(c.actor ? { frameEvents: c.action.events.filter((s) => o.told.includes(s)) } : {}),
      keptAt,
      fate: 'kept',
      weight: c.weight,
    }
    Object.assign(e, recordFate(state, e, turn))
    entries.push(e)
    used.add(base.people + ':' + c.events[0])
    return e
  }
  for (const c of picked) {
    const seed = `${g}:witness:${turn}:${c.events[0]}`
    const contest = Boolean(c.winner && c.loser)
    const involved = [c.actor, c.met, c.winner, c.loser].filter(Boolean) as string[]
    // A series goes on: a living author whose people is in this event, if the roll says so.
    const series = living().find((a) => involved.includes(a.people) && !a.accounts.some((x) => x.startsWith(`w${pad(turn)}-`)))
    if (series && unit(`${seed}:series`) < SERIES_GOES_ON) {
      const side: WitnessSide = contest ? (series.people === c.winner ? 'winner' : series.people === c.loser ? 'loser' : 'bystander') : series.people === (c.actor ?? '') ? 'own' : 'bystander'
      const e = add(c, { kind: series.kind, series: true, side, people: series.people, role: series.role, biases: series.biases, author: series.id, continues: series.accounts.at(-1) })
      series.accounts.push(e.id)
      told(c, side)
      continue
    }
    // The biggest decision, told by the ruler who made it.
    if (c === biggest && c.actor && unit(`${seed}:ruler`) < RULER_AUTHOR) {
      const ruler = rulerOf(state, c.actor, turn)
      const side: WitnessSide = contest ? (c.actor === c.winner ? 'winner' : 'loser') : 'own'
      const e = add(c, { kind: RULER_KIND, series: true, side, people: c.actor, role: ruler ? `ruler (${ruler})` : 'ruler', biases: biasesFor(seed, true) })
      authors.push({ id: e.author, people: e.people, role: e.role, kind: e.kind, biases: e.biases, since: turn, accounts: [e.id] })
      told(c, side)
      continue
    }
    const sides: WitnessSide[] = contest ? ['winner', 'loser', 'bystander'] : ['own', 'bystander']
    const one = (side: WitnessSide, salt: string) => {
      const people = side === 'winner' ? c.winner : side === 'loser' ? c.loser : side === 'own' ? (c.actor ?? state.game.chronicle.find((x) => x.seq === c.head)?.empires?.[0] ?? null) : bystander(state, turn, c, `${seed}:${salt}:by`)
      if (!people) return null
      const kinds = ACCOUNT_KINDS[c.category].filter((k) => k.sides.includes(side) && k.kind !== RULER_KIND)
      const kind = weightedPick(kinds.map((k) => ({ item: k, weight: k.weight })), `${seed}:${salt}:kind`) ?? ACCOUNT_KINDS[c.category][0]
      const role = weightedPick(kind.roles.map((r) => ({ item: r, weight: 1 })), `${seed}:${salt}:role`) ?? kind.roles[0]
      const e = add(c, { kind: kind.kind, series: Boolean(kind.series), side, people, role, biases: biasesFor(`${seed}:${salt}`) })
      if (kind.series) authors.push({ id: e.author, people, role, kind: kind.kind, biases: e.biases, since: turn, accounts: [e.id] })
      told(c, side)
      return e
    }
    // A war already told from one side: this account takes the other.
    const has = warOf(c) ? sidesOf.get(warOf(c)!) : undefined
    const missing: WitnessSide | null = has?.size === 1 ? (has.has('winner') ? 'loser' : 'winner') : null
    const side = missing ?? weightedPick(sides.map((s) => ({ item: s, weight: s === 'bystander' ? 0.6 : s === 'own' ? 2 : 1 })), `${seed}:side`) ?? sides[0]
    const first = one(side, 'a') ?? one(contest ? 'winner' : 'own', 'a2')
    // A big event, two sides: the other side's account too.
    if (first && o.twoSides && contest && c.weight >= BIG_EVENT && (first.side === 'winner' || first.side === 'loser')) one(first.side === 'winner' ? 'loser' : 'winner', 'b')
  }
  // A war still told from one side only (or none): its biggest action gets the other side's account, in the place held for it.
  for (const [w, c] of wars) {
    if (entries.length >= n) break
    const has = sidesOf.get(w) ?? new Set<WitnessSide>()
    if (has.size === 2) continue
    const side: WitnessSide = has.has('winner') ? 'loser' : 'winner'
    const seed = `${g}:witness:${turn}:${c.events[0]}:war`
    const kinds = ACCOUNT_KINDS.war.filter((k) => k.sides.includes(side) && k.kind !== RULER_KIND)
    const kind = weightedPick(kinds.map((k) => ({ item: k, weight: k.weight })), `${seed}:kind`) ?? kinds[0]
    const role = weightedPick(kind.roles.map((r) => ({ item: r, weight: 1 })), `${seed}:role`) ?? kind.roles[0]
    const people = side === 'winner' ? c.winner! : c.loser!
    const e = add(c, { kind: kind.kind, series: Boolean(kind.series), side, people, role, biases: biasesFor(seed) })
    if (kind.series) authors.push({ id: e.author, people, role, kind: kind.kind, biases: e.biases, since: turn, accounts: [e.id] })
    told(c, side)
  }
  // The authors that went on but wrote nothing this period stay alive; the dead are noted in this period's plan only.
  const kept = authors.filter((a) => a.diedTurn === undefined || a.diedTurn === turn)
  return { turn, accounts: n, entries, authors: kept, compiles: compileTriggers(state, turn, o.lastTurn) }
}

/** Reads an edited plan.json: the same shape, every entry's events in the period. Throws with what is wrong. */
export function checkWitnessPlan(state: GameState, plan: unknown, turn: number): WitnessPlan {
  const p = plan as WitnessPlan
  const problems: string[] = []
  if (!p || typeof p !== 'object' || !Array.isArray(p.entries) || !Array.isArray(p.authors) || !Array.isArray(p.compiles)) throw new Error('The plan is an object with entries, authors and compiles.')
  if (p.turn !== turn) problems.push(`its turn is ${p.turn}, not ${turn}`)
  const ids = new Set<string>()
  for (const e of p.entries) {
    if (!/^w\d+-\d+$/.test(e.id ?? '') || ids.has(e.id)) problems.push(`entry "${e.id}": an id like w03-02, used once`)
    ids.add(e.id)
    if (!Array.isArray(e.events) || !e.events.length || e.events.some((s) => state.game.chronicle.find((x) => x.seq === s)?.turn !== turn)) problems.push(`entry ${e.id}: its events must be events of period ${turn}`)
    if (!e.people || !nameOf(state, e.people) || nameOf(state, e.people) === e.people) problems.push(`entry ${e.id}: no people "${e.people}"`)
    for (const f of ['kind', 'role', 'author'] as const) if (typeof e[f] !== 'string' || !e[f]) problems.push(`entry ${e.id}: ${f} is text`)
    if (!Array.isArray(e.biases)) problems.push(`entry ${e.id}: biases is a list`)
    if (!['own', 'heard', 'none'].includes(e.frame)) problems.push(`entry ${e.id}: frame is own, heard or none`)
    if (!['kept', 'lost', 'once told'].includes(e.fate)) problems.push(`entry ${e.id}: fate is kept, lost or once told`)
  }
  if (problems.length) throw new Error(`The plan for period ${turn} can't be used: ${problems.join('; ')}.`)
  return p
}

/** The plan as people read it (plan.md). Edit plan.json, not this. */
export function planMarkdown(state: GameState, plan: WitnessPlan, years: string, earlier: WitnessPlan[] = []): string {
  const out = [`# The witnesses' plan: period ${plan.turn}${years ? ` (${years})` : ''}`, '', `_${plan.entries.length} accounts (${plan.accounts} asked). Edit plan.json beside this file and resume: only the accounts you changed, and what reads them, are written again._`, '']
  for (const e of plan.entries) {
    out.push(`## ${e.id}: ${e.kind}, by ${aRole(e.role)} of ${the(state, e.people)} (${e.side})`)
    out.push('', `- about: ${e.headline} (events ${e.events.map((s) => `#${s}`).join(', ')}; ${e.category}, size ${e.weight})`)
    out.push(`- author: \`${e.author}\`${e.series ? ', writing a series' : ''}${e.continues ? `, going on from ${e.continues}` : ''}; biases: ${e.biases.join('; ')}`)
    out.push(`- Frame: ${e.frame === 'own' ? 'their own reasons' : e.frame === 'heard' ? 'reasons heard or guessed' : 'none'}${e.actor ? ` (the action of ${the(state, e.actor)})` : ''}`)
    out.push(`- record: kept ${e.keptAt ? `at ${areaName(state, e.keptAt)}` : 'by its people (no seat)'}${e.lostWhy ? `; ${e.lostWhy}` : e.fate !== 'kept' ? `; ${e.fate}` : ''}`, '')
  }
  const dead = plan.authors.filter((a) => a.diedTurn === plan.turn)
  const going = plan.authors.filter((a) => a.diedTurn === undefined)
  if (going.length) out.push('## Series going on', '', ...going.map((a) => `- \`${a.id}\`: ${aRole(a.role)} of ${the(state, a.people)}, ${a.kind}, since period ${a.since} (${a.accounts.join(', ')})`), '')
  if (dead.length) out.push('## Authors who stop here', '', ...dead.map((a) => `- \`${a.id}\`: ${aRole(a.role)} of ${the(state, a.people)} (${a.kind}): ${a.died}`), '')
  const struck = recordsAsOf(state, earlier.flatMap((p) => p.entries), plan.turn).filter((e) => e.lostTurn === plan.turn)
  if (struck.length) out.push('## Earlier records struck this period', '', ...struck.map((e) => `- ${e.id} (${e.kind}, period ${e.turn}): ${e.lostWhy}`), '')
  if (plan.compiles.length) out.push('## Compiled after this period', '', ...plan.compiles.map((c) => `- \`${c.id}\`: ${c.title}`), '')
  return out.join('\n')
}

// ---------------------------------------------------------------- briefs

export const CULTURE_SYSTEM = 'You write short culture sheets for the peoples of an invented ancient world, so later writers can give each people its own voice. Plain words, concrete, no history of events (you are given none). Reply with the labelled lines asked for, and nothing else.'

export const SETTING_SYSTEM = 'You invent one person who will write an account of events in an invented ancient world: who they are, where they stood, what they could and could not know. Concrete and brief. Never add events: only the person, their place and their point of view. Reply with the labelled lines asked for, and nothing else.'

export const WITNESS_SYSTEM = `You write as a person who lived through the events you tell, in an invented ancient world. Your model is Thucydides: a participant writing about his own war, exact where he saw for himself, careful to say what he only heard, with his own blind spots and loyalties showing.

- **Only what you could know.** The events you are given are what happened; tell them from where you stood. What you did not see, you heard, guessed or got wrong: say which. Never add a battle, a death, a conquest or a treaty that is not in what you are given; small things (a meal, the weather, a rumour, your own fear) are yours to add.
- **Never contradict the events.** Who fought, who held the field, what fell to whom, where: as given, even when your account explains it away.
- **Your own voice**: your people's words for things, your biases, your mood. Written in the world, never as a game: no turns, levels, points, cards, players or units.
- **Free text**, about 250 to 400 words: the account itself, in the form your kind of account takes (a letter has a greeting, a stele speaks in the ruler's voice, a diary has days). A short title line first.`

export const COMPILE_SYSTEM = `You are a historian of an invented ancient world, writing decades after the events, from the accounts that survived. Your model is Tacitus: a moral view of power and its costs, sharp judgements of rulers, sources weighed and named ("a soldier's letter claims…", "the stele of the victors says…"), and where they disagree, you say so and judge between them.

- **The skeleton is fixed**: who held what and when, each war's sides, years and winner. Never contradict it; the accounts are partial and biased, the skeleton is not.
- **Weigh the sources**: who wrote each, from which side, with what interest. Say what is lost, or known only as once told.
- **Written as history in the world**, never as a game: no turns, levels, points, cards, players or units.
- **Free text**: a title, then the history, about 900 to 1,400 words.`

export const NAMES_SYSTEM = 'You read a history of an invented ancient world and list the names it fixes, then check it against the engine\'s skeleton. Reply in exactly the two sections asked for, and nothing else.'

/** The period's years, as the briefs give them (`c. 1500 to 1440 BC`). */
export type YearsOf = (turn: number) => string

/** The culture sheet's brief: a people in an age. Nothing from the period: it is cached per people and age. */
export function cultureBrief(state: GameState, people: string, ageNow: number): { prompt: string; system: string } {
  const e = state.game.empires[people] ?? state.game.fallen.find((x) => x.id === people)
  const rose = state.game.chronicle.find((x) => x.kind === 'empireRises' && x.empires?.[0] === people)
  const home = rose?.areas?.[0] ? areaName(state, rose.areas[0]) : null
  const region = rose?.areas?.[0] ? state.game.map?.areas.find((a) => a.id === rose.areas![0])?.regions.map((r) => state.game.map!.regions.find((x) => x.id === r)?.name).filter(Boolean).join(', ') : null
  const ids = e ? rolledIdentities(state.gameId, e.cardId, e.id).map(identityLine) : []
  const wants = e ? ambitionWords(e.cardId) : []
  const out = [`# Culture sheet: the ${nameOf(state, people)}, age ${ageNow}`, '', `The era: ${ERAS[eraOf(ageNow)].name}.`]
  if (home) out.push(`Their homeland: ${home}${region ? ` (${region})` : ''}.`)
  if (ids.length) out.push('', 'Who they are (fixed):', ...ids.map((l) => `- ${l}`))
  if (wants.length) out.push('', `What they strive for: ${wants.join('; ')}.`)
  out.push('', 'Write their culture sheet for this age, one line each, in these labels:', '', 'Rule and titles: (how they are ruled, what they call their ruler and officials)', 'Pride: (what they boast of)', 'Wants: (what they want from the world, in their own terms)', 'Gods and oaths: (whom they swear by, and how)', 'Naming: (how their names sound, with six example names of people and two of places)', 'Counting years: (how they date things: by a ruler, a flood, a festival)', '', 'About 150 words in all. No events.')
  return { prompt: out.join('\n'), system: CULTURE_SYSTEM }
}

/** The events of an entry, in the engine story's words (`told`: Translate's text by event), marked from the author's side. */
function eventLines(state: GameState, entry: WitnessEntry, told: Map<number, string>): string[] {
  return entry.events.map((s) => {
    const e = state.game.chronicle.find((x) => x.seq === s)
    return `- ${told.get(s) ?? (e ? eventText(e, state) : `event ${s}`)}`
  })
}

const sideWords = (state: GameState, e: WitnessEntry) => (e.side === 'winner' ? `the side that won: ${the(state, e.people)}` : e.side === 'loser' ? `the side that lost: ${the(state, e.people)}` : e.side === 'bystander' ? `${the(state, e.people)}, looking on from outside` : `${the(state, e.people)}, whose deed it was`)

/** The setting's brief: invent the author. `earlier`: the author's setting in their earlier account (a series), to keep. */
export function settingBrief(state: GameState, entry: WitnessEntry, o: { culture: string; years: string; told: Map<number, string>; earlier?: string }): { prompt: string; system: string } {
  const out = [`# Setting: the author of ${entry.id}`, '', `${aRole(entry.kind).replace(/^a/, 'A')}, written by ${aRole(entry.role)} of ${the(state, entry.people)}, in period ${entry.turn} (${o.years}). Their side: ${sideWords(state, entry)}. Their biases: ${entry.biases.join('; ')}.`, '', '## What happened (the account will tell this; do not add to it)', '', ...eventLines(state, entry, o.told), '', '## Their people', '', o.culture.trim(), '']
  if (o.earlier) out.push('## The same author, earlier', '', 'This author wrote before. Keep their name, home and biases; they are older now, and what happened since may have changed them.', '', o.earlier.trim(), '')
  out.push('## Your task', '', 'Invent this person, one line each, in these labels:', '', 'Name: (in their people\'s naming)', 'Role: (their place in the world)', 'Home: (a town or valley, named)', 'Biases: (in their own terms)', 'Where they stood: (where they were when it happened)', 'What they saw: (with their own eyes)', 'What they missed: (what they could not know, or got wrong)', 'Mood: (as they write)', 'Detail: (one concrete thing: an object, a smell, a wound, a debt)', '', 'About 120 to 180 words in all.')
  return { prompt: out.join('\n'), system: SETTING_SYSTEM }
}

/** What a Frame gives a witness: the ruler's own reasons, or the reasons heard or guessed by someone near. */
export function frameForWitness(state: GameState, entry: WitnessEntry, frame: ParsedFrame | null): string[] {
  if (!frame || entry.frame === 'none' || !entry.actor) return []
  const mine = frame.frames.filter((f) => entry.events.includes(f.event))
  const frames = mine.length ? mine : frame.frames.slice(0, 1)
  if (!frames.length) return []
  const actor = `empire:${entry.actor}`
  if (entry.frame === 'own') {
    const out = ['## Your own reasons (as you saw them then)', '', 'You made this decision. This is what you believed, wanted and meant; you may be wrong about any of it, and you do not know it.', '']
    for (const f of frames) {
      for (const b of f.beliefs[actor] ?? []) out.push(`- you believed: ${b.belief}`)
      for (const d of f.desires[actor] ?? []) out.push(`- you wanted: ${d}`)
      out.push(`- what you meant to do: ${f.intention.main}`, `- the risk you took: ${f.intention.risk}`)
      if (f.intention.tension) out.push(`- what pulled against it: ${f.intention.tension}`)
    }
    return [...out, '']
  }
  const out = [`## The reasons as you heard them (or guessed)`, '', `This is what was said of why ${the(state, entry.actor)} did it. You were near, not inside; believe it, doubt it or twist it as your biases lead you.`, '']
  for (const f of frames) {
    out.push(`- it was said they meant: ${f.intention.main}`)
    for (const b of (f.beliefs[actor] ?? []).slice(0, 2)) out.push(`- it was said they believed: ${b.belief}`)
  }
  return [...out, '']
}

/** The witness's brief: one account, from its events only. */
export function witnessBrief(state: GameState, entry: WitnessEntry, o: { setting: string; culture: string; names: string; years: string; told: Map<number, string>; frame?: ParsedFrame | null; earlier?: { id: string; text: string }[] }): { prompt: string; system: string } {
  const out = [`# Account ${entry.id}: ${aRole(entry.kind)}`, '', `Period ${entry.turn}, ${o.years}. You write as ${aRole(entry.role)} of ${the(state, entry.people)}; your side: ${sideWords(state, entry)}.`, '', '## Who you are', '', o.setting.trim(), '', '## Your people', '', o.culture.trim(), '', '## What happened (the facts you tell, from where you stood)', '', ...eventLines(state, entry, o.told), '']
  out.push(...frameForWitness(state, entry, o.frame ?? null))
  if (o.earlier?.length) out.push('## What you wrote before', '', 'Go on from it: the same voice, older; refer back where it fits.', '', ...o.earlier.map((x) => `### ${x.id}\n\n${x.text.trim()}\n`), '')
  out.push('## Names', '', o.names.trim(), '')
  out.push('## Your task', '', `Write your ${entry.kind}: about 250 to 400 words, free text, a short title line first. Tell what happened above from where you stood, with your biases; never contradict it, and add no event of your own.`)
  return { prompt: out.join('\n'), system: WITNESS_SYSTEM }
}

/** A name a history fixed: later witnesses get it in their name sheet. */
export interface KeptName {
  kind: 'person' | 'place' | 'event'
  name: string
  note: string
  /** The compile that fixed it, and its period. */
  from: string
  turn: number
}

/**
 * The name sheet a witness gets: the engine's fixed names so far (peoples,
 * rulers, regions, places, battle sites, period years) and the names the
 * histories have fixed. Names only: no event is told here.
 */
export function nameSheet(state: GameState, turn: number, years: YearsOf, kept: KeptName[] = []): string {
  const upTo = state.game.chronicle.filter((e) => e.turn <= turn)
  const peoples = [...new Set(upTo.filter((e) => e.kind === 'empireRises').map((e) => e.empires?.[0]).filter(Boolean) as string[])]
  const rulers = [...new Set(upTo.filter((e) => namedLeader(e)).map((e) => `${namedLeader(e)} (of ${the(state, e.empires![0])})`))]
  const areas = [...new Set(upTo.flatMap((e) => e.areas ?? []))]
  const sites = [...new Set(upTo.filter((e) => e.kind === 'battle').flatMap((e) => e.areas ?? []))]
  const regions = (state.game.map?.regions ?? []).filter((r) => !r.isContinent).map((r) => r.name)
  const out = ['- peoples: ' + peoples.map((p) => nameOf(state, p)).join(', ')]
  if (rulers.length) out.push('- rulers the record names: ' + rulers.join('; '))
  out.push('- places: ' + areas.map((a) => areaName(state, a)).join(', '))
  if (sites.length) out.push('- battle sites so far: ' + sites.map((a) => areaName(state, a)).join(', '))
  if (regions.length) out.push('- regions: ' + regions.join(', '))
  out.push('- the periods so far: ' + Array.from({ length: turn }, (_, i) => `${i + 1}: ${years(i + 1)}`).join('; '))
  // Only what a history compiled before this period fixed: a compile comes after its period's accounts.
  const fixed = kept.filter((k) => k.turn < turn)
  if (fixed.length) out.push('- names the histories have fixed (keep them as they are):', ...fixed.map((k) => `  - ${k.name} (${k.kind}): ${k.note}`))
  return out.join('\n')
}

/** The accounts a compile reads: for a fall, those by or about the fallen people; for an age, its periods'; at the end, all. */
export function compileMaterial(state: GameState, trigger: CompileTrigger, plans: WitnessPlan[]): { kept: WitnessEntry[]; onceTold: WitnessEntry[]; lost: WitnessEntry[] } {
  const firstOfAge = trigger.kind === 'age' ? Math.min(...plans.filter((p) => age(state, p.turn) === trigger.age).map((p) => p.turn)) : 1
  const about = (e: WitnessEntry) => {
    if (e.turn > trigger.turn) return false
    if (trigger.kind === 'fall') return e.people === trigger.people || e.events.some((s) => state.game.chronicle.find((x) => x.seq === s)?.empires?.includes(trigger.people!))
    if (trigger.kind === 'age') return e.turn >= firstOfAge
    return true
  }
  const all = recordsAsOf(state, plans.flatMap((p) => p.entries).filter(about), trigger.turn)
  const gone = (e: WitnessEntry) => e.fate !== 'kept' && e.lostTurn !== undefined && e.lostTurn <= trigger.turn
  return { kept: all.filter((e) => !gone(e)), onceTold: all.filter((e) => gone(e) && e.fate === 'once told'), lost: all.filter((e) => gone(e) && e.fate === 'lost') }
}

/** The peoples a compile is about: the fallen people and those it fought; for an age or the end, every people in its accounts. */
function compilePeoples(state: GameState, trigger: CompileTrigger, accounts: WitnessEntry[]): string[] {
  const out = new Set<string>()
  if (trigger.people) out.add(trigger.people)
  for (const e of accounts) {
    out.add(e.people)
    for (const s of e.events) for (const p of state.game.chronicle.find((x) => x.seq === s)?.empires ?? []) if (trigger.kind !== 'fall' || p === trigger.people || state.game.chronicle.some((x) => x.kind === 'battle' && x.empires?.includes(p) && x.empires?.includes(trigger.people!))) out.add(p)
  }
  return [...out].filter((p) => nameOf(state, p) !== p).sort()
}

/** The engine's skeleton for a compile: who rose, held, fell and when; each war's sides, years and winner. */
export function compileSkeleton(state: GameState, trigger: CompileTrigger, peoples: string[], years: YearsOf): string {
  const out: string[] = []
  const upTo = state.game.chronicle.filter((e) => e.turn <= trigger.turn)
  for (const p of peoples) {
    const rose = upTo.find((e) => e.kind === 'empireRises' && e.empires?.[0] === p)
    const fell = upTo.find((e) => e.kind === 'empireFalls' && e.empires?.[0] === p)
    const seats = upTo.filter((e) => e.kind === 'capitalFalls' && e.empires?.[0] === p)
    const rulers = upTo.filter((e) => namedLeader(e) && e.empires?.[0] === p).map((e) => `${namedLeader(e)} (period ${e.turn})`)
    const lines = [`- **the ${nameOf(state, p)}**: ${rose ? `rose in ${areaName(state, rose.areas?.[0] ?? '')}, period ${rose.turn} (${years(rose.turn)})` : 'there from before'}`]
    if (rulers.length) lines.push(`  - rulers the record names: ${rulers.join(', ')}`)
    for (const s of seats) lines.push(`  - their seat ${areaName(state, s.areas?.[0] ?? '')} fell to the ${nameOf(state, s.empires![1])}, period ${s.turn} (${years(s.turn)})`)
    const held = [...new Set(upTo.filter((e) => e.empires?.[0] === p && ['empireRises', 'movement', 'cityFounded', 'temple', 'built'].includes(e.kind)).flatMap((e) => (e.kind === 'movement' ? (e.areas ?? []).slice(1) : e.areas ?? [])))]
    if (held.length) lines.push(`  - lands it held or marched into: ${held.map((a) => areaName(state, a)).join(', ')}`)
    if (fell) lines.push(`  - passed from history, period ${fell.turn} (${years(fell.turn)})`)
    out.push(...lines)
  }
  const wars: string[] = []
  for (let i = 0; i < peoples.length; i++)
    for (let j = i + 1; j < peoples.length; j++) {
      const [a, b] = [peoples[i], peoples[j]].sort()
      const ps = phases(state, a, b, trigger.turn)
      for (const p of ps) {
        if (p.phase !== 'crisis') continue
        let end = p.turn
        while (ps.some((x) => x.turn === end + 1 && x.phase === 'war')) end++
        const outcome = warOutcome(state, a, b, end + 1, phases(state, a, b, Math.max(end + 1, trigger.turn)))
        wars.push(`- the ${nameOf(state, a)} against the ${nameOf(state, b)}, period ${p.turn}${end > p.turn ? ` to ${end}` : ''} (${years(p.turn)}): ${outcome.winner ? `won by the ${nameOf(state, outcome.winner)}` : 'neither side won outright'}; ${outcome.why}`)
      }
    }
  if (wars.length) out.push('', 'Wars:', ...wars)
  return out.join('\n')
}

/** The relations between the compile's peoples, period by period, as the engine reads them: material, not fact. */
export function compileRelations(state: GameState, trigger: CompileTrigger, peoples: string[]): string[] {
  const set = new Set(peoples)
  const out: string[] = []
  for (let t = 1; t <= trigger.turn; t++)
    for (const c of relationCues(state, t, { leadUp: true })) {
      if (!set.has(c.empires[0]) || !set.has(c.empires[1])) continue
      out.push(`- period ${t}, the ${nameOf(state, c.empires[0])} and the ${nameOf(state, c.empires[1])}: ${c.phase}; their bond: ${c.bond.means}${c.roll ? `; ${c.roll}` : ''}${c.outcome?.winner ? `; the war was won by the ${nameOf(state, c.outcome.winner)}` : ''}`)
    }
  return out
}

/** The compiler's setting: rolled by the engine (role, view, distance in years, people), worded by the cheap model. */
export function compileSettingBrief(state: GameState, trigger: CompileTrigger, o: { years: YearsOf; endYear: number | null }): { prompt: string; system: string } {
  const seed = `${state.gameId}:compiler:${trigger.id}`
  const role = weightedPick(COMPILER_ROLES.map((r) => ({ item: r, weight: 1 })), `${seed}:role`) ?? COMPILER_ROLES[0]
  const view = weightedPick(COMPILER_VIEWS.map((r) => ({ item: r, weight: 1 })), `${seed}:view`) ?? COMPILER_VIEWS[0]
  const distance = Math.round(COMPILER_DISTANCE.min + unit(`${seed}:years`) * (COMPILER_DISTANCE.max - COMPILER_DISTANCE.min))
  const standing = standingIn(state, trigger.turn).filter((p) => p !== trigger.people)
  const people = role.startsWith('exile') && trigger.people ? trigger.people : weightedPick(standing.map((p) => ({ item: p, weight: 1 })), `${seed}:people`) ?? trigger.people ?? null
  const when = o.endYear !== null ? `about ${distance} years after ${o.endYear <= 0 ? `${1 - o.endYear} BC` : `AD ${o.endYear}`}` : `about ${distance} years after the events`
  const out = [`# Setting: the compiler of "${trigger.title}"`, '', `A ${role}${people ? ` of the ${nameOf(state, people)}` : ''}, writing ${when}. Their view of history: ${view}.`, '', `They compile: ${trigger.title}, from the accounts that survived (letters, steles, diaries, laments; some lost, some known only as once told).`, '', 'Invent this historian, one line each, in these labels:', '', 'Name:', 'Role:', 'Where they write: (a named city, and whose it is now)', 'When:', 'Their people:', 'Their view: (in their own terms)', 'What they have to hand: (which archives, what state they are in)', 'What they distrust: (which kind of source, and why)', '', 'About 120 to 160 words in all. No events beyond these.']
  return { prompt: out.join('\n'), system: SETTING_SYSTEM }
}

/** The label line of a setting (`Name: …`), or null. */
export function settingLine(setting: string, label: string): string | null {
  const m = new RegExp(`^\\s*\\**${label}\\**\\s*:\\s*(.+)$`, 'im').exec(setting)
  return m ? m[1].trim().replace(/\*+$/, '') : null
}

/** The compile's brief: the surviving accounts, the skeleton, the relations, the compiler's setting, the name sheet. */
export function compileBrief(state: GameState, trigger: CompileTrigger, o: { setting: string; accounts: { entry: WitnessEntry; setting: string; text: string }[]; onceTold: { entry: WitnessEntry; setting: string }[]; names: string; years: YearsOf }): { prompt: string; system: string; peoples: string[]; skeleton: string } {
  const peoples = compilePeoples(state, trigger, [...o.accounts.map((a) => a.entry), ...o.onceTold.map((a) => a.entry)])
  const skeleton = compileSkeleton(state, trigger, peoples, o.years)
  const relations = compileRelations(state, trigger, peoples)
  const author = (x: { entry: WitnessEntry; setting: string }) => `${settingLine(x.setting, 'Name') ?? 'an unnamed author'}, ${aRole(x.entry.role)} of the ${nameOf(state, x.entry.people)} (${x.entry.side})`
  const out = [`# Compile: ${trigger.title}`, '', '## Who you are', '', o.setting.trim(), '', '## The skeleton (fixed: never contradict it)', '', skeleton, '']
  if (relations.length) out.push('## What lay between the peoples (the engine\'s reading, period by period: material to weigh, not fact)', '', ...relations, '')
  out.push(`## The accounts that survive (${o.accounts.length})`, '')
  for (const a of [...o.accounts].sort((x, y) => x.entry.turn - y.entry.turn || x.entry.id.localeCompare(y.entry.id))) out.push(`### ${a.entry.id}: ${aRole(a.entry.kind)}, period ${a.entry.turn} (${o.years(a.entry.turn)}), by ${author(a)}${a.entry.lostWhy && (a.entry.lostTurn ?? Infinity) <= trigger.turn ? `; ${a.entry.lostWhy}` : ''}`, '', a.text.trim(), '')
  if (o.onceTold.length) out.push('## Known only as once told', '', 'These are lost; later writers mention them, no more.', '', ...o.onceTold.map((a) => `- ${aRole(a.entry.kind)} by ${author(a)}, period ${a.entry.turn}: ${a.entry.lostWhy ?? 'lost'}`), '')
  out.push('## Names', '', o.names.trim(), '', '## Your task', '', `Write the history: ${trigger.title}. A title line, then about 900 to 1,400 words. Weigh the accounts as a historian; name them as sources; where they disagree, say so and judge. Keep to the skeleton.`)
  return { prompt: out.join('\n'), system: COMPILE_SYSTEM, peoples, skeleton }
}

/** The names-and-check brief: the names a history fixes, and where it strays from the skeleton (a warning only). */
export function namesBrief(history: string, skeleton: string, names: string): { prompt: string; system: string } {
  const out = ['# Names and check', '', '## The history', '', history.trim(), '', '## The skeleton (the engine\'s facts)', '', skeleton.trim(), '', '## Names already fixed', '', names.trim(), '', '## Your task', '', 'Reply in exactly these two sections:', '', 'NAMES', '(one line per name this history gives that is not already fixed above: a person, a place, or a named event, such as a battle or a treaty)', 'person | <name> | <who they were, in a few words>', 'place | <name> | <where or what>', 'event | <name> | <what happened>', '', 'WARNINGS', '(one line per place the history contradicts the skeleton: a war won by the wrong side, a year outside the period, a people present after it fell; "none" if there are none)', '- <the problem>']
  return { prompt: out.join('\n'), system: NAMES_SYSTEM }
}

/** The names-and-check reply, read: the names to keep, and the warnings. */
export function parseNamesReply(reply: string, from: string, turn: number): { names: KeptName[]; warnings: string[] } {
  const text = reply.replace(/\r/g, '')
  const at = text.search(/^\s*WARNINGS\s*$/m)
  const namesPart = at >= 0 ? text.slice(0, at) : text
  const warnPart = at >= 0 ? text.slice(at).replace(/^\s*WARNINGS\s*$/m, '') : ''
  const names: KeptName[] = []
  for (const line of namesPart.split('\n')) {
    const m = /^\s*[-*]?\s*(person|place|event)\s*\|\s*([^|]+?)\s*\|\s*(.+?)\s*$/i.exec(line)
    if (m && !/^<.*>$/.test(m[2])) names.push({ kind: m[1].toLowerCase() as KeptName['kind'], name: m[2], note: m[3], from, turn })
  }
  const warnings = warnPart.split('\n').map((l) => l.replace(/^\s*[-*]\s*/, '').trim()).filter((l) => l && !/^none\.?$/i.test(l) && !/^\(/.test(l))
  return { names, warnings }
}

/** Code's own check of a history: years it names outside the span it covers. Warnings only. */
export function yearWarnings(history: string, from: number, to: number): string[] {
  const out: string[] = []
  for (const m of history.matchAll(/\b(\d{3,4})\s*BC\b/g)) {
    const y = 1 - Number(m[1])
    if (y < from - 50 || y > to + 150) out.push(`names ${m[1]} BC, outside c. ${1 - from} BC to the compiler's own day`)
  }
  return [...new Set(out)]
}

/** The words of an account, and the game words in it (chronicleAnnals.ts gameWords), for its checks. */
export function accountChecks(text: string, gameWordsOf: (t: string) => string[]): { words: number; gameWords: string[]; problems: string[] } {
  const words = text.split(/\s+/).filter(Boolean).length
  const game = gameWordsOf(text)
  const problems: string[] = []
  if (words < 150) problems.push(`only ${words} words`)
  if (words > 600) problems.push(`${words} words, past the length asked`)
  if (game.length) problems.push(`game words: ${game.join(', ')}`)
  return { words, gameWords: game, problems }
}

/** The Frame key of an entry: one Frame per action (`e20-35`), shared by its entries. */
export const frameKey = (e: WitnessEntry) => (e.actor && e.frameEvents?.length ? `${e.actor}-${e.frameEvents[0]}` : null)

/** Two entries are one pair's story when they are about the same two peoples (for tests and the run page). */
export const entryPair = (state: GameState, e: WitnessEntry) => {
  const ev = state.game.chronicle.find((x) => x.seq === e.events[0])
  const [a, b] = ev?.empires ?? []
  return a && b ? pairKey(a, b) : null
}
