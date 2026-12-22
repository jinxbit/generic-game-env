// Storylines told: from a pattern the engine found (chronicleStorylines.ts)
// to the brief for one story about it. The chain is Sift, Cast, Tell, Keep:
//
// - **Sift** (storylinesOf): the patterns that run through many turns.
// - **Pick** (pickStorylines): the best of them, kept from being all of one
//   kind or all about the same events.
// - **Cast** (castStoryline, seeded, no AI): the teller, their people, form,
//   listener, what they stand to lose, one thing that passes through the
//   events, the event the story turns on (the hinge), and the event the
//   teller does not know though the reader does.
// - **Brief** (storylineBrief): the pattern's own events and nothing else,
//   about 400 tokens. A richer context is a better chosen one, not a longer
//   one: more constraints made worse stories in every model tested (CS4,
//   2024).
//
// Orders taken back (recalledOrders) are what nearly happened: a march
// planned, undone, and another one made in its place. The narrative feed
// flags them and every other step of the pipeline drops them. They read as a
// ruler's second thoughts, never as a player's undo.
//
// Private until the game ends (`secretTo`): a storyline built on a people's
// stances, or told with its recalled orders, shows what its player kept to
// themselves, so only that player may read it while the game goes on.
//
// Lab only (packages/chronicle-lab, the `storylines` recipes); the game does
// not call it. Pure: no I/O, no AI; every roll is seeded.

import { gameWords } from './chronicleAnnals.ts'
import type { FeedRecord, NarrativeFeed } from './chronicleFeed.ts'
import { eventText } from './chronicleHappenings.ts'
import { identityLine, rolledIdentities } from './chronicleIdentities.ts'
import { hash, weightedPick, yearText, type TurnSpan } from './chronicleReadings.ts'
import { plainName, type Storyline, type StorylineKind } from './chronicleStorylines.ts'
import { aRole, rulerOf, witnessPlan, type WitnessEntry } from './chronicleWitnesses.ts'
import { AT_STAKE, PASSING, TELLINGS, THEME } from './data/chronicleTellings.ts'
import type { GameState } from './rules.ts'
import type { AreaId, EmpireId, GameAction } from './types.ts'

const nameOf = (state: GameState, id: string) => plainName(state.game.empires[id]?.name ?? state.game.fallen.find((e) => e.id === id)?.name ?? id)
const the = (state: GameState, id: string) => `the ${nameOf(state, id)}`
const areaName = (state: GameState, id: string) => state.game.map?.areas.find((a) => a.id === id)?.name ?? id
const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

// ---------------------------------------------------------------- orders taken back

/** An order a ruler gave and took back, and what they did in its place. */
export interface RecalledOrder {
  turn: number
  empire: EmpireId
  kind: 'march' | 'plan'
  /** How many times it was given and taken back. */
  times: number
  /** `the Babylonians were ordered to march to Alamut, and called back` */
  what: string
  /** What they did instead, when the record shows it. */
  instead: string | null
  areas: AreaId[]
}

type Of<T extends GameAction['type']> = Extract<GameAction, { type: T }>

/** What an action marker stands for in the world; the faces that say nothing of an empire's intent are left out. */
const PLAN_WORDS: Partial<Record<string, string>> = { production: 'gather its wealth and raise troops', trade: 'send out its merchants', manoeuvre: 'set its armies moving', civilise: 'put its own house in order' }

/** Where a march led: each group's last area, sorted, and the people marching (from the units it moved). */
function marchOf(r: FeedRecord): { empire: string; to: AreaId[] } | null {
  const action = r.action as Partial<Of<'MOVES'>>
  const empire = r.diff.moved?.[0]?.empire
  if (!empire || !Array.isArray(action.moves)) return null
  const to = [...new Set(action.moves.flatMap((m) => m.path.slice(-1)))].sort()
  return to.length ? { empire, to } : null
}

/**
 * The orders that were taken back and not simply given again. `feed` must be
 * read from the log as played, undone moves and all: a state replayed from
 * the effective moves alone has none (the lab keeps the export's own feed
 * for this).
 */
export function recalledOrders(state: GameState, feed: NarrativeFeed): RecalledOrder[] {
  const out: RecalledOrder[] = []
  const add = (o: Omit<RecalledOrder, 'times'>) => {
    const same = out.find((x) => x.turn === o.turn && x.empire === o.empire && x.what === o.what)
    if (same) same.times++
    else out.push({ ...o, times: 1 })
  }
  const list = (ids: AreaId[]) => ids.map((a) => areaName(state, a)).join(' and ')
  // A people taken back with its own rise never was: it gave no orders.
  const known = (id: string) => nameOf(state, id) !== id
  for (const [k, r] of feed.records.entries()) {
    if (!r.takenBack) continue
    // What stood in its place: the same ruler's next such order that turn, not itself taken back.
    const later = feed.records.slice(k + 1).filter((x) => !x.takenBack && x.turn === r.turn && x.actor === r.actor && x.action.type === r.action.type)
    if (r.action.type === 'MOVES') {
      const march = marchOf(r)
      if (!march || !known(march.empire)) continue
      const kept = later.map(marchOf).filter((m) => m?.empire === march.empire)
      const reached = new Set(kept.flatMap((m) => m!.to))
      // Only the places they never marched to: the rest was given again.
      const dropped = march.to.filter((a) => !reached.has(a))
      if (!dropped.length) continue
      const instead = [...reached].filter((a) => !march.to.includes(a))
      add({ turn: r.turn, empire: march.empire, kind: 'march', what: `the army of ${the(state, march.empire)} was ordered to ${list(dropped)}, and called back`, instead: instead.length ? `it marched to ${list(instead)}` : null, areas: [...dropped, ...instead] })
    } else if (r.action.type === 'PLACE_MARKERS') {
      const plans = (x: FeedRecord) => (x.action as Partial<Of<'PLACE_MARKERS'>>).placements ?? []
      const next = later[0] ? plans(later[0]) : []
      for (const p of plans(r)) {
        const now = next.find((x) => x.empireId === p.empireId)
        if (!p.empireId || !known(p.empireId) || !now || now.face === p.face || !PLAN_WORDS[p.face] || !PLAN_WORDS[now.face]) continue
        add({ turn: r.turn, empire: p.empireId, kind: 'plan', what: `the ruler of ${the(state, p.empireId)} meant to ${PLAN_WORDS[p.face]!.replace('its', 'their')}, and thought better of it`, instead: `they chose to ${PLAN_WORDS[now.face]!.replace(/\bits\b/g, 'their')}`, areas: [] })
      }
    }
  }
  return out
}

// ---------------------------------------------------------------- picking

/** Kinds that only fill a list no better story fills. */
const LAST_RESORT: StorylineKind[] = ['fearUnmet']

/**
 * The `count` storylines to tell, best first: by score, less for each one of
 * its kind and for each event already picked, so the six best are not six
 * tellings of one war. `told`: only those touching one of these events (a
 * slice).
 */
export function pickStorylines(all: Storyline[], count: number, told?: Set<number>): Storyline[] {
  const pool = all.filter((s) => s.beats.length >= 2 && (!told || s.beats.some((b) => told.has(b.seq))))
  const out: Storyline[] = []
  while (out.length < count && pool.length) {
    const seen = new Set(out.flatMap((s) => s.beats.map((b) => b.seq)))
    const worth = (s: Storyline) => s.score - 2.5 * out.filter((x) => x.kind === s.kind).length - (4 * s.beats.filter((b) => seen.has(b.seq)).length) / s.beats.length - (LAST_RESORT.includes(s.kind) ? 100 : 0)
    const best = pool.reduce((a, b) => (worth(b) > worth(a) ? b : a))
    out.push(best)
    pool.splice(pool.indexOf(best), 1)
  }
  return out
}

// ---------------------------------------------------------------- casting

export interface CastStoryline extends Storyline {
  /** The event it turns on: after it there was no going back. */
  hinge: number
  /** The teller's people. */
  people: EmpireId
  role: string
  form: string
  listener: string
  words: number
  /** The one thing that passes through the events. */
  passing: string
  /** What the teller stands to lose, and would hide. */
  stake: string
  /** The beat the teller does not know (its event), or null: the reader is told of it, the teller is not. */
  unknown: number | null
  /** Orders taken back in the turns of its events, by its peoples. */
  almost: RecalledOrder[]
  /** The peoples whose players alone may read it until the game ends; empty: anyone may. */
  secretTo: EmpireId[]
  /** Told as history in motion (chronicleProcess.ts castHistories): its shape, who or what carries it, the slow change under it. */
  history?: { shape: string; of: string; slow: string }
  /** A world's turning points and who is there (chronicleWorlds.ts scenesOf); its brief then gives bare facts and these. */
  scenes?: Scene[]
}

/** One moment a history stops at. */
export interface Scene {
  /** The event it is about. */
  seq: number
  who: { people: EmpireId; work: string; wants: string }[]
  thing: string
  hour: string
}

/** The storylines that rest on what a ruler believed: private while the game goes on. */
const ON_STANCES: StorylineKind[] = ['fearBorneOut', 'fearUnmet', 'friendStruck']

/** Which beat a storyline turns on: the last deed of the one about to be answered for it, else the last. */
function hingeOf(state: GameState, s: Storyline): number {
  const real = s.beats.filter((b) => state.game.chronicle.some((e) => e.seq === b.seq && e.kind !== 'turn'))
  const beats = real.length ? real : s.beats
  const beforeLast: StorylineKind[] = ['ring', 'conquerorConquered', 'faithWar', 'emptyCapital', 'struckBack', 'leaderLife']
  return (beforeLast.includes(s.kind) ? beats.at(-2) ?? beats.at(-1)! : beats.at(-1)!).seq
}

/** The peoples with a part in an event. */
const partOf = (state: GameState, seq: number) => state.game.chronicle.find((e) => e.seq === seq)?.empires ?? []

/** Whether a people still stood once the storyline was complete. */
const stood = (state: GameState, id: EmpireId, at: number) => !state.game.chronicle.some((e) => e.kind === 'empireFalls' && e.empires?.[0] === id && e.seq <= at)

/** Every storyline cast, in order: no form, stake or passing thing used twice while others are left. */
export function castStorylines(state: GameState, storylines: Storyline[], recalled: RecalledOrder[] = []): CastStoryline[] {
  const out: CastStoryline[] = []
  for (const s of storylines) out.push(castStoryline(state, s, recalled, out))
  return out
}

/** The teller and the frame of the telling, rolled (seeded by the game and the storyline), off what `others` already have. */
export function castStoryline(state: GameState, s: Storyline, recalled: RecalledOrder[] = [], others: CastStoryline[] = []): CastStoryline {
  const seed = `${state.gameId}:telling:${s.id}`
  const one = <T>(items: T[], salt: string, weight: (x: T) => number = () => 1): T => weightedPick(items.map((item) => ({ item, weight: weight(item) })), `${seed}:${salt}`) ?? items[0]
  const theme = THEME[s.kind]
  const fresh = <T>(items: T[], used: (x: T) => boolean): T[] => {
    const left = items.filter((x) => !used(x))
    return left.length ? left : items
  }
  const telling = one(fresh(TELLINGS.filter((t) => t.themes.includes(theme)), (t) => others.some((o) => o.form === t.form)), 'form')
  // The teller lived through the last event, so is of a people that had a part in it; those who still stood after it tell it more often.
  const last = s.beats.at(-1)!.seq
  const inLast = s.empires.filter((id) => partOf(state, last).includes(id))
  const people = one(inLast.length ? inLast : s.empires, 'people', (id) => (stood(state, id, last) ? 2 : 1))
  const involves = (seq: number) => partOf(state, seq).includes(people)
  // The first event the teller's own people had no part in, and never the last: that one they lived through.
  const unknown = s.beats.slice(0, -1).find((b) => !involves(b.seq))?.seq ?? null
  const turns = new Set(s.beats.map((b) => b.turn))
  const almost = recalled.filter((o) => turns.has(o.turn) && s.empires.includes(o.empire)).slice(0, 3)
  const private_ = [...(ON_STANCES.includes(s.kind) ? [s.empires[0]] : []), ...almost.map((o) => o.empire)]
  return { ...s, hinge: hingeOf(state, s), people, role: telling.role, form: telling.form, listener: telling.listener, words: telling.words, passing: one(fresh(PASSING[theme], (x) => others.some((o) => o.passing === x)), 'passing'), stake: one(fresh(AT_STAKE, (x) => others.some((o) => o.stake === x)), 'stake'), unknown, almost, secretTo: [...new Set(private_)] }
}

/** Reads an edited threads.json: each still names real events and peoples. Throws with what is wrong. */
export function checkCast(state: GameState, cast: unknown): CastStoryline[] {
  if (!Array.isArray(cast)) throw new Error('threads.json is a list of storylines.')
  const problems: string[] = []
  const ids = new Set<string>()
  for (const s of cast as CastStoryline[]) {
    const at = `storyline "${s?.id ?? '?'}"`
    if (typeof s?.id !== 'string' || !s.id || ids.has(s.id)) problems.push(`${at}: an id, used once`)
    ids.add(s?.id)
    if (!Array.isArray(s?.beats) || !s.beats.length || s.beats.some((b) => typeof b.seq !== 'number' || typeof b.turn !== 'number' || typeof b.what !== 'string')) {
      problems.push(`${at}: beats, each with seq, turn and what`)
      continue
    }
    for (const f of ['gist', 'role', 'form', 'listener', 'passing', 'stake'] as const) if (typeof s[f] !== 'string' || !s[f].trim()) problems.push(`${at}: ${f} is text`)
    if (typeof s.words !== 'number') problems.push(`${at}: words is a number`)
    if (!THEME[s.kind]) problems.push(`${at}: no kind "${s.kind}"`)
    if (!Array.isArray(s.empires) || !s.empires.length || [...s.empires, s.people].some((e) => nameOf(state, e) === e)) problems.push(`${at}: its peoples are empires of the game`)
    if (!s.beats.some((b) => b.seq === s.hinge)) problems.push(`${at}: the hinge is one of its beats`)
    if (s.unknown !== null && !s.beats.some((b) => b.seq === s.unknown)) problems.push(`${at}: unknown is one of its beats, or null`)
    if (s.history !== undefined && (['shape', 'of', 'slow'] as const).some((f) => typeof s.history?.[f] !== 'string' || !s.history[f].trim())) problems.push(`${at}: history has a shape, of and slow, each text`)
    if (s.scenes !== undefined && (!Array.isArray(s.scenes) || s.scenes.some((x) => !state.game.chronicle.some((e) => e.seq === x?.seq) || !Array.isArray(x.who) || x.who.some((w) => nameOf(state, w?.people) === w?.people || !w.work?.trim() || !w.wants?.trim()) || !x.thing?.trim() || !x.hour?.trim()))) problems.push(`${at}: each scene has a real event (seq), who (people, work, wants), a thing and an hour`)
    if (!Array.isArray(s.almost) || !Array.isArray(s.secretTo)) problems.push(`${at}: almost and secretTo are lists`)
  }
  if (problems.length) throw new Error(`threads.json can't be used: ${problems.join('; ')}.`)
  return cast as CastStoryline[]
}

// ---------------------------------------------------------------- briefs

export const STORYLINE_SYSTEM = `You write one piece about one thread of an invented ancient world's history. The brief gives the thread: its events in order, a teller, a listener and a form. The events are the whole of public history, and they are fixed. Private life is yours to invent.

Find the turn: the moment after which the people in it could not go back. Bring the reader into the room shortly before it, while it could still go the other way, and let it come past the middle of the piece.

Peoples act only through persons. Give the teller something to lose and something to hide. Let the reader see further than the teller does.

Let one object or place pass through the events and mean something different at the end.

Speak in the form the brief names, at its length, in the words of that world. Close on an act, a thing seen or a line spoken, and leave its meaning to the reader. Begin with a short title on its own line, then the piece, and nothing after it.`

const yearOf = (spans: TurnSpan[], turn: number) => {
  const s = spans.find((x) => x.turn === turn)
  return s ? `about ${yearText(Math.round((s.from + s.to) / 2 / 10) * 10)}` : `period ${turn}`
}

/** A beat as a line of history: its year, who led, and what happened. */
function beatLine(state: GameState, b: Storyline['beats'][number], spans: TurnSpan[]): string {
  const doer = state.game.chronicle.find((e) => e.seq === b.seq)?.empires ?? []
  const leaders = doer.slice(0, 2).flatMap((id) => {
    const r = rulerOf(state, id, b.turn)
    return r && !b.what.includes(r) ? [`${r} led ${the(state, id)}`] : []
  })
  return `- **${capital(yearOf(spans, b.turn))}:** ${b.what}.${leaders.length ? ` ${leaders.map(capital).join('; ')}.` : ''}`
}

/** An order taken back, as a line of a brief. */
export const orderLine = (o: RecalledOrder) => `- ${capital(o.what)}${o.times === 2 ? ', twice' : o.times > 2 ? `, ${o.times} times` : ''}${o.instead ? `; ${o.instead}` : ''}.`
const almostLines = (s: CastStoryline) => s.almost.map(orderLine)

/** The gist with its turns as years: a turn is the game's word, and tellers repeated it. */
export function gistInYears(s: Storyline, spans: TurnSpan[]): string {
  const middle = (turn: number) => {
    const x = spans.find((y) => y.turn === turn)
    return x ? (x.from + x.to) / 2 : null
  }
  const [from, to] = [middle(s.beats[0].turn), middle(s.beats.at(-1)!.turn)]
  const years = from === null || to === null ? 0 : Math.round((to - from) / 10) * 10
  return s.gist.replace(/\b\d+ turns?\b/, years >= 10 ? `some ${years} years` : 'a while')
}

/** Rulers' names the record spreads over more years than one life has (a turn is generations long). */
export function longNamed(state: GameState, s: Storyline, spans: TurnSpan[]): string[] {
  const seen = new Map<string, number[]>()
  for (const b of s.beats) {
    const span = spans.find((x) => x.turn === b.turn)
    if (!span) continue
    const names = partOf(state, b.seq).slice(0, 2).flatMap((id) => rulerOf(state, id, b.turn) ?? [])
    if (s.kind === 'leaderLife') names.push(s.id.split(':').slice(2).join(':'))
    for (const n of new Set(names)) seen.set(n, [...(seen.get(n) ?? []), (span.from + span.to) / 2])
  }
  return [...seen].filter(([, ys]) => Math.max(...ys) - Math.min(...ys) > 60).map(([n]) => n)
}

/** The thread's history: the same for every way of telling it, so the judge holds them all to it. */
export function storylineRecord(state: GameState, s: CastStoryline, spans: TurnSpan[]): string {
  const seqs = new Set(s.beats.map((b) => b.seq))
  const hingeTurn = s.beats.find((b) => b.seq === s.hinge)!.turn
  // What else came about with the hinge, in the engine's words: the deed's circumstances.
  const near = state.game.chronicle.filter((e) => !seqs.has(e.seq) && e.turn === hingeTurn && ['battle', 'unitsDisbanded', 'leaderLost', 'disorder', 'areaLost', 'kingdomRises'].includes(e.kind) && (e.empires ?? []).some((x) => s.empires.includes(x)) && Math.abs(e.seq - s.hinge) <= 4)
  const out = ['## The thread', '', `${gistInYears(s, spans)}.`, '', '## Its events, in order (all fixed)', '', ...s.beats.map((b) => beatLine(state, b, spans)), '']
  for (const name of longNamed(state, s, spans)) out.push(`More than a lifetime lies between the first and the last mention of ${name}: heirs bore the name after the first.`, '')
  if (near.length) out.push('## Around the turn', '', ...near.slice(0, 4).map((e) => `- ${eventText(e, state)}`), '')
  if (s.almost.length) out.push('## What almost happened (few knew of it)', '', ...almostLines(s), '')
  return out.join('\n')
}

/** The brief for one storyline's story: its record (storylineRecord, as it is or as edited), then the cast. */
export function storylineBrief(state: GameState, s: CastStoryline, record: string): { prompt: string; system: string } {
  const last = s.beats.at(-1)!
  const fallen = !stood(state, s.people, last.seq)
  const hinge = s.beats.find((b) => b.seq === s.hinge)!
  const unknown = s.beats.find((b) => b.seq === s.unknown)
  const card = state.game.empires[s.people] ?? state.game.fallen.find((e) => e.id === s.people)
  const ids = card ? rolledIdentities(state.gameId, card.cardId, card.id).slice(0, 2).map(identityLine) : []
  const out = [record.trimEnd(), '', '## Where it turns', '', `${capital(hinge.what)}.`, '']
  out.push('## The teller', '', `${fallen ? `One of those left of ${the(state, s.people)}` : `One of ${the(state, s.people)}`}: ${aRole(s.role)}, speaking soon after the last event, which they saw. The others are older, or were heard of from far off.`, '', `- What they stand to lose, and would hide: ${s.stake}.`)
  if (unknown) out.push(`- What the reader knows and the teller has never been told: ${unknown.what}.`)
  if (ids.length) out.push('', 'Their people\'s character, as others tell it (how they are; the events above are all that has happened):', '', ...ids.map((l) => `- ${l}`))
  out.push('', '## The listener', '', `${capital(s.listener)}.`, '', '## What passes through the events', '', `${capital(s.passing)}.`, '', '## The form', '', `${capital(s.form)}, about ${s.words} words.`, '')
  return { prompt: out.join('\n'), system: STORYLINE_SYSTEM }
}

/**
 * The account today's witnesses would give of the thread's hinge (the
 * comparison's other side): the entry their plan makes for that event when
 * it plans every action of the period. Null when no action holds it.
 */
export function witnessOfHinge(state: GameState, s: CastStoryline, told: number[], lastTurn: number): WitnessEntry | null {
  const at = (seq: number) => {
    const turn = state.game.chronicle.find((e) => e.seq === seq)?.turn
    return turn === undefined ? null : witnessPlan(state, turn, { accounts: 99, told, lastTurn }).entries.find((e) => e.events.includes(seq)) ?? null
  }
  // A hinge no account tells (a belief, a rise folded away) falls to the thread's nearest event that one does.
  for (const b of [...s.beats].sort((a, b) => Math.abs(a.seq - s.hinge) - Math.abs(b.seq - s.hinge))) {
    const e = at(b.seq)
    if (e) return e
  }
  return null
}

/** The storylines picked, as people read them (threads.md). Edit threads.json, not this. */
export function castMarkdown(state: GameState, cast: CastStoryline[], all: Storyline[]): string {
  const out = ['# Storylines', '', `_The engine found ${all.length} and picked ${cast.length}. Edit threads.json beside this file and resume: only the stories you changed are written again._`, '']
  for (const s of cast) {
    out.push(`## ${s.gist}`, '', `\`${s.id}\`, score ${s.score}, first known at event #${s.knownAt}${s.secretTo.length ? `. **Private until the game ends:** only the player of ${s.secretTo.map((e) => the(state, e)).join(' and ')} may read it` : ''}`, '', ...s.beats.map((b) => `- turn ${b.turn}, #${b.seq}${b.seq === s.hinge ? ' **(the turn)**' : ''}${b.seq === s.unknown ? ' _(the teller does not know)_' : ''}: ${b.what}`))
    if (s.almost.length) out.push('', 'Almost:', ...almostLines(s))
    if (s.history) out.push('', `Told as history (${s.history.shape}): ${s.history.of}, about ${s.words} words. Under it: ${s.history.slow}.`, '')
    else out.push('', `Told by one of ${the(state, s.people)}, ${aRole(s.role)}: ${s.form}, to ${s.listener}. Through it all: ${s.passing}. At stake: ${s.stake}.`, '')
  }
  const rest = all.filter((s) => !cast.some((c) => c.id === s.id))
  if (rest.length) out.push('## Found, not picked', '', ...rest.map((s) => `- ${s.score}: ${s.gist} (\`${s.id}\`, turns ${s.beats[0].turn} to ${s.beats.at(-1)!.turn})`), '')
  return out.join('\n')
}

/** A story reply split into its title and text, with what is wrong with it. */
export function readStorylineReply(reply: string, words: number): { title: string; text: string; words: number; gameWords: string[]; problems: string[]; errors: string[] } {
  const lines = reply.trim().split('\n')
  const title = (lines[0] ?? '').replace(/^#+\s*/, '').replace(/^\*\*(.*)\*\*$/, '$1').trim()
  const text = lines.slice(1).join('\n').trim()
  const n = text.split(/\s+/).filter(Boolean).length
  const errors = !text ? ['The reply is a title line, then the piece.'] : []
  const problems: string[] = []
  if (text && title.length > 120) problems.push('the first line is not a short title')
  if (text && (n < words * 0.6 || n > words * 1.8)) problems.push(`${n} words, where about ${words} were asked`)
  return { title, text, words: n, gameWords: gameWords(`${title}\n${text}`), problems, errors }
}

/** A storyline's folder name: `ring-e37-e26-1a2b`, short and stable. */
export const storylineSlug = (s: Pick<Storyline, 'id' | 'kind'>) => `${s.kind.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}-${hash(s.id).toString(36)}`
