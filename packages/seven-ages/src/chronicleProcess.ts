// A thread's history in motion (Lior, 22 Dec 2026, on the first storylines:
// "There are little details to each story and there is nothing of the process
// of history felt in them").
//
// The first brief (chronicleTellings.ts storylineBrief) gave a thread as four
// or five one-line events, centuries apart, and asked for one scene of 350
// words round the last of them. What joined the events was never handed over,
// though the engine knew it: the Babylonians' unpaid troops disbanded, then
// Parthia breaking away, then the capital falling reached the writer as "the
// Sumerians take Mesopotamia".
//
// So a thread is given here step by step, each step with
// - the years since the step before, and what had been building in them: how
//   each people's lands and strength changed, and the happenings of those
//   years that bear on it (unpaid troops, unrest, a land breaking away, a
//   ruler lost, a city founded, sudden wealth);
// - the place: its land, what it yields, whose it was, what stood there;
// - the event itself: who led, from where, how strong against whom, how it
//   went, what decided it, what it cost;
// - the orders given and taken back in those years;
// - what it set going, up to the next step.
// And across all of them, how each people's lands and fortunes moved. All of
// it is the record's; the engine names what lay side by side and leaves the
// causes to the teller, who is asked to make each step grow out of the last.
//
// The telling is longer (it has centuries to cross) and is built to carry
// them: successive hands of one record, an inquiry, or a house through its
// generations (data/chronicleProcess.ts, rolled), over one slow change.
//
// Lab only (the `storylines-history` recipe). Pure: no I/O, no AI, seeded.

import { proportion, renderBattleSheet } from './chronicleBattleSheet.ts'
import { feedNames, type BattleRecord, type NarrativeFeed, type TurnStart } from './chronicleFeed.ts'
import { eventText } from './chronicleHappenings.ts'
import { identityLine, rolledIdentities } from './chronicleIdentities.ts'
import { weightedPick, yearText, type TurnSpan } from './chronicleReadings.ts'
import { age } from './chronicleRelations.ts'
import { plainName } from './chronicleStorylines.ts'
import { rulerOf } from './chronicleWitnesses.ts'
import { HISTORY_SHAPES, SLOW_CHANGES } from './data/chronicleProcess.ts'
import { eraOf, ERAS } from './data/chronicleRelations.ts'
import { gistInYears, longNamed, orderLine, type CastStoryline } from './chronicleTellings.ts'
import type { GameState } from './rules.ts'
import type { AreaId, ChronicleEvent, EmpireId } from './types.ts'

/** The most steps told in full; a longer thread's others are one line each. */
export const FULL_STEPS = 5
/** The most happenings given for one people between two steps, and after a step. */
const BUILDING = 4
const FOLLOWED = 4

const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
const list = (xs: string[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs.at(-1)}`)
const cardName = (state: GameState, id: string) => plainName(state.game.empires[id]?.name ?? state.game.fallen.find((e) => e.id === id)?.name ?? id).replace(/, /g, ' and ').replace(/^The /, '')
/** A people's name, to follow "the"; one that rose after another of its name had is "later". */
export function nameOf(state: GameState, id: string): string {
  const name = cardName(state, id)
  const rises = state.game.chronicle.filter((e) => e.kind === 'empireRises' && e.empires?.[0] && cardName(state, e.empires[0]) === name)
  return rises.length > 1 && rises[0].empires![0] !== id && name !== id ? `later ${name}` : name
}
const the = (state: GameState, id: string) => `the ${nameOf(state, id)}`
const areaOf = (state: GameState, id: AreaId) => state.game.map.areas.find((a) => a.id === id)

/** What bears on a people's fate, heaviest first; the kinds left out say nothing of why. */
const BEARING: Record<string, number> = {
  capitalFalls: 9, empireFalls: 9, kingdomRises: 8, unitsDisbanded: 8, disorder: 7, battle: 6, leaderLost: 6, power: 6, lostAtSea: 6, adopt: 5, artefact: 5, leaderRises: 5, eventMoney: 4, newAge: 4, cityFounded: 3, cityGrows: 3, trade: 3, temple: 3, leaderDeclined: 2, movement: 2, built: 1,
}

/** An unnamed leader's calling, as a word of the world. */
const roleOf = (leader: string | undefined) => (/religious/i.test(leader ?? '') ? 'religious teacher' : (leader ?? 'leader').split(/[-,]/)[0].toLowerCase())

/** The cards' own way of naming peoples, made plain: `the The Shogunate`, `Zhou (Chou)`, `Toltecs, Aztecs`. */
export const tidyNames = (text: string, state: GameState) => [...Object.values(state.game.empires), ...state.game.fallen]
  .reduce((t, { name }) => (name.includes(', ') ? t.replaceAll(name, name.replaceAll(', ', ' and ')) : t), text)
  .replace(/\bThe The\b/g, 'The').replace(/\bthe The\b/g, 'the').replace(/ \([A-Z][\w’'-]*\)/g, '')

/** An event for a reader who has never seen the board: eventText, with the last of the game taken out. */
export function plainEvent(e: ChronicleEvent, state: GameState): string {
  const people = e.empires?.[0] ? the(state, e.empires[0]) : 'a people'
  const d = (e.data ?? {}) as { winner?: 'active' | 'defender' | null; leader?: string; why?: string }
  const where = areaOf(state, e.areas?.[0] ?? '')?.name
  if (e.kind === 'battle' && e.empires?.[0]) {
    const other = !e.empires[1] || e.empires[1] === 'kingdom' ? 'local rulers' : the(state, e.empires[1])
    const by = e.empires[0] === 'kingdom' ? 'independent rulers' : people
    return `${capital(by)} fought ${other}${where ? ` in ${where}` : ''}, and ${d.winner === 'active' ? 'won' : d.winner === 'defender' ? 'were beaten' : 'both armies were destroyed'}.`
  }
  if (e.kind === 'leaderRises' && (e.data as { named?: boolean } | undefined)?.named === false && d.leader) return `${/^[aeiou]/.test(roleOf(d.leader)) ? 'An' : 'A'} ${roleOf(d.leader)} of note rose among ${people}.`
  if (e.kind === 'newAge') return `${capital(people)} learned new crafts and new ways of ruling.`
  if (e.kind === 'eventMoney') return /\bgain \d+/.test(e.text) ? `${capital(people)} came into sudden wealth${d.why ? ` (${d.why.replace(/ \(.*\)$/, '').replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase()})` : ''}.` : `${capital(people)} lost much of their saved wealth.`
  if (e.kind === 'trade') return tidyNames(eventText(e, state).split(/(?<=\.)\s/)[0].replace(/; .*$/, '.'), state) // The cards that changed hands are the players' own.
  // The record's own name for the change is the rules'; its reason is not always in it.
  if (e.kind === 'cityGrows' && where) return `${capital(people)} enlarged their city in ${where}.`
  if (e.kind === 'leaderLost' && (e.data as { named?: boolean } | undefined)?.named === false) return `${capital(people)} lost a ${roleOf(d.leader)}.`
  if (e.kind === 'leaderLost') return `${capital(d.leader ?? 'their leader')} of ${people} was gone.`
  // A second people of the same name keeps its "later" here too, unless both are in the one event.
  const later = (text: string) => (e.empires ?? []).reduce((t, id) => {
    const name = nameOf(state, id)
    const card = name.replace(/^later /, '')
    return name === card || e.empires!.some((x) => x !== id && nameOf(state, x) === card) ? t : t.replace(new RegExp(`\\b([Tt])he ${card}\\b`, 'g'), `$1he ${name}`)
  }, text)
  return later(tidyNames(eventText(e, state)
    // Troops lost to a cause: how many of what is the game's, the cause is history's.
    .replace(/ lose (?:(?:\d+|an?) [A-Z][\w-]*(?:, | and )?)+ in /g, ' lost troops in ')
    .replace(/ as a state outside the tracked empires/, ' under its own rulers').replace(/\ba state outside the tracked empires\b/g, 'local rulers')
    .replace(/^[A-Z][\w-]*, an? [A-Z][\w-]* of (the [^,]+), /, (_, who: string) => `A great builder among ${who} `)
    .replace(/ gain a free [A-Z][\w-]* in /, ' found new soldiers among the people of ')
    .replace(/, with \d+ units?\b/, '').replace(/; their [A-Z][\w-]* goes in from ([^.;]+)/, ', sending people in from $1').replace(/ \(doubled in Civilise\)/i, '').replace(/ \(\d+ → \d+\)/, '').replace(/\ba captured [A-Z][\w-]*/, 'captured soldiers'), state))
}

/** One moment of the thread: its beats of one turn, told together. */
interface Step { turn: number; beats: CastStoryline['beats']; peoples: EmpireId[]; areas: AreaId[] }

const eventAt = (state: GameState, seq: number) => state.game.chronicle.find((e) => e.seq === seq)

/** The thread's beats, a step per turn. */
export function stepsOf(state: GameState, s: CastStoryline): Step[] {
  const out: Step[] = []
  for (const b of s.beats) {
    const e = eventAt(state, b.seq)
    // A belief's event is only the last one before it: what it is about is the thread's own peoples.
    const own = b.what && e && (e.empires ?? []).some((x) => s.empires.includes(x))
    const peoples = (own ? e!.empires! : s.empires).filter((x) => x !== 'kingdom')
    const last = out.at(-1)
    const step = last?.turn === b.turn ? last : (out.push({ turn: b.turn, beats: [], peoples: [], areas: [] }), out.at(-1)!)
    step.beats.push(b)
    step.peoples = [...new Set([...step.peoples, ...peoples])].slice(0, 3)
    step.areas = [...new Set([...step.areas, ...(own ? e!.areas ?? [] : [])])]
  }
  return out
}

/** The steps told in full: the first, the last, the hinge's, then the richest in peoples. */
function fullSteps(s: CastStoryline, steps: Step[]): Set<Step> {
  const must = [steps[0], steps.at(-1)!, steps.find((x) => x.beats.some((b) => b.seq === s.hinge)) ?? steps[0]]
  const rest = steps.filter((x) => !must.includes(x)).sort((a, b) => b.peoples.length - a.peoples.length || a.turn - b.turn)
  return new Set([...new Set([...must, ...rest])].slice(0, FULL_STEPS))
}

const midYear = (spans: TurnSpan[], turn: number) => {
  const s = spans.find((x) => x.turn === turn)
  return s ? Math.round((s.from + s.to) / 2 / 10) * 10 : null
}

/** What a place is: its land, what it yields, what stood there. */
function placeLine(state: GameState, id: AreaId, held: string | null | undefined): string | null {
  const a = areaOf(state, id)
  if (!a) return null
  if (a.kind !== 'land') return `- **${a.name}:** open water${held ? `, worked by ${the(state, held)}` : ''}.`
  const next = state.game.map.borders.filter((b) => b.a === id || b.b === id)
  const river = next.some((b) => b.river)
  const sea = next.some((b) => areaOf(state, b.a === id ? b.b : b.a)?.kind !== 'land')
  const parts = [`${a.terrain ?? 'open'} land`, river && 'a river along its edge', sea && 'a coast', a.resources?.length && `known for its ${list(a.resources.map((r) => (r === 'elephant' ? 'elephants' : r)))}`].filter(Boolean)
  return `- **${a.name}:** ${parts.join(', ')}${held && held !== 'kingdom' ? `; until then ${the(state, held)} held it` : ''}.`
}

/** The battle a step turns on, in the sheet's words, without its ids. */
function battleLines(state: GameState, b: BattleRecord, feed: NarrativeFeed): string[] {
  const from = b.context?.approach?.from.map((a) => areaOf(state, a)?.name ?? a) ?? []
  const names = { ...feedNames(state, feed), empire: (id: string) => (id === 'kingdom' ? 'local rulers' : nameOf(state, id)) }
  // The sheet's first line says where, which the place says already.
  const sheet = renderBattleSheet(b, names, false, state.gameId).slice(1).map((l) => l.replace(/ \[l[\w-]*\]/g, '').replace(/ How long it took is yours to judge from the place and the forces\./, '').trim())
  return [...(from.length ? [`- They came from ${list(from)}${b.context?.approach?.bySea ? ', by sea' : ''}${b.context?.approach?.acrossRiver ? ', across a river' : ''}.`] : []), ...sheet]
}

/** Each people's lands as a turn began, from the feed. */
function startsOf(feed: NarrativeFeed): Map<number, TurnStart> {
  const out = new Map<number, TurnStart>()
  for (const r of feed.records) if (r.start && !out.has(r.turn)) out.set(r.turn, r.start)
  return out
}

/** The thread's whole record as history in motion: what the writer is given, and the judge holds every telling to. */
export function storylineHistory(state: GameState, s: CastStoryline, spans: TurnSpan[], feed: NarrativeFeed): string {
  const steps = stepsOf(state, s)
  const full = fullSteps(s, steps)
  const starts = startsOf(feed)
  const battles = new Map(feed.records.filter((r) => !r.takenBack).flatMap((r) => (r.battles ?? []).map((b) => [b.event, b] as const)))
  const inThread = new Set(s.beats.map((b) => b.seq))
  const told = new Set(inThread)
  const landsOnly = (ids: string[]) => ids.filter((a) => areaOf(state, a)?.kind === 'land')
  const held = (id: EmpireId, turn: number) => landsOnly(starts.get(turn)?.[id]?.held ?? [])
  const strength = (id: EmpireId, turn: number) => { const x = starts.get(turn)?.[id]; return x ? x.front + x.support : 0 }
  const named = (ids: string[]) => list(ids.map((a) => areaOf(state, a)?.name ?? a))
  const out: string[] = ['## The thread', '', `${gistInYears(s, spans)}.`, '']

  /** The happenings between two points that bear on a people, heaviest kept, in order. */
  const bearing = (ids: EmpireId[], after: number, before: number, most: number, areas: AreaId[] = []) => {
    const own = (e: ChronicleEvent) => (e.empires ?? []).slice(0, e.kind === 'battle' || e.kind === 'capitalFalls' ? 2 : 1).some((x) => ids.includes(x))
    return state.game.chronicle
      .filter((e) => e.seq > after && e.seq < before && !told.has(e.seq) && BEARING[e.kind] && (own(e) || (areas.length > 0 && ['battle', 'disorder', 'kingdomRises'].includes(e.kind) && (e.areas ?? []).some((a) => areas.includes(a)))))
      // A battle that took a capital is told by the fall.
      .filter((e, _, all) => !(e.kind === 'battle' && all.some((x) => x.kind === 'capitalFalls' && x.turn === e.turn && x.areas?.[0] === e.areas?.[0])))
      .sort((a, b) => BEARING[b.kind] - BEARING[a.kind] || b.seq - a.seq)
      .slice(0, most)
      .sort((a, b) => a.seq - b.seq)
  }
  const dated = (e: ChronicleEvent) => { const y = midYear(spans, e.turn); return `- ${y === null ? '' : `About ${yearText(y)}: `}${plainEvent(e, state)}` }

  for (const [k, step] of steps.entries()) {
    const year = midYear(spans, step.turn)
    const before = steps[k - 1]
    const gap = before && year !== null ? year - (midYear(spans, before.turn) ?? year) : 0
    const first = Math.min(...step.beats.map((b) => b.seq))
    const last = Math.max(...step.beats.map((b) => b.seq))
    const from = before ? Math.max(...before.beats.map((b) => b.seq)) : -1
    out.push(`## Step ${k + 1}: ${year === null ? '' : `about ${yearText(year)}`}${gap ? `, ${gap} years after the last` : ''}`, '')
    if (!full.has(step)) {
      out.push(...step.beats.map((b) => `${capital(b.what)}.`), '')
      continue
    }

    const building: string[] = []
    const seen: ChronicleEvent[] = []
    for (const id of step.peoples) {
      const now = held(id, step.turn)
      const since = before ? before.turn : step.turn - 2
      const then = held(id, since)
      const [won, lost] = [now.filter((a) => !then.includes(a)), then.filter((a) => !now.includes(a))]
      if (now.length) building.push(`- ${capital(the(state, id))} held ${named(now)}${then.length && (won.length || lost.length) ? `:${won.length ? ` ${named(won)} new since then` : ''}${won.length && lost.length ? ',' : ''}${lost.length ? ` ${named(lost)} lost` : ''}` : ''}.`)
      const events = bearing([id], from, first, BUILDING)
      for (const e of events) told.add(e.seq)
      seen.push(...events)
    }
    const [a, b] = step.peoples
    if (a && b && strength(a, step.turn) && strength(b, step.turn)) building.push(`- ${capital(the(state, a))} were in all ${proportion(strength(a, step.turn), strength(b, step.turn)).replace('the other side', the(state, b))}.`)
    building.push(...[...new Set(seen)].sort((x, y) => x.seq - y.seq).map(dated))
    const almost = s.almost.filter((o) => o.turn === step.turn || (o.turn < step.turn && o.turn > (before?.turn ?? -1)))
    building.push(...almost.map(orderLine))
    if (building.length) out.push('**What had been building**', '', ...building, '')

    out.push('**What happened**', '', ...step.beats.map((b) => `- **${capital(b.what)}.**`))
    for (const id of step.peoples) { const r = rulerOf(state, id, step.turn); if (r && !step.beats.some((b) => b.what.includes(r))) out.push(`- ${r} led ${the(state, id)}.`) }
    const contest = step.beats.flatMap((b) => battles.get(b.seq) ?? battles.get(state.game.chronicle.findLast((e) => e.seq < b.seq && e.kind === 'battle' && e.turn === b.turn && e.areas?.[0] === eventAt(state, b.seq)?.areas?.[0])?.seq ?? -1) ?? []).at(-1)
    const main = contest?.area ?? step.areas.at(-1)
    const place = main && placeLine(state, main, contest?.context?.heldBy)
    if (place) out.push(place)
    if (contest) {
      told.add(contest.event)
      out.push(...battleLines(state, contest, feed))
    }
    out.push('')

    const next = steps[k + 1]
    const after = bearing(step.peoples, last, next ? Math.min(...next.beats.map((x) => x.seq)) : Infinity, FOLLOWED, step.areas).filter((e) => e.turn <= step.turn + 1)
    for (const e of after) told.add(e.seq)
    if (after.length) out.push('**What it set going**', '', ...after.map(dated), '')
  }

  out.push('## The long view', '')
  for (const id of s.empires.slice(0, 5)) {
    const points = steps.flatMap((x) => { const h = held(id, x.turn); const y = midYear(spans, x.turn); return h.length && y !== null ? [`${h.length} ${h.length === 1 ? 'land' : 'lands'} about ${yearText(y)}`] : [] })
    const fall = state.game.chronicle.find((e) => e.kind === 'empireFalls' && e.empires?.[0] === id)
    const fell = fall && midYear(spans, fall.turn)
    if (points.length || fall) out.push(`- ${capital(the(state, id))}: ${[...points, ...(fall ? [`gone from history${typeof fell === 'number' ? ` about ${yearText(fell)}` : ''}`] : [])].join('; ')}.`)
  }
  const eras = [...new Set(steps.map((x) => ERAS[eraOf(age(state, x.turn))].name))]
  out.push(`- The world went ${eras.length > 1 ? `from ${eras[0]} to ${eras.at(-1)}` : `on in ${eras[0]}`}.`)
  for (const name of longNamed(state, s, spans)) out.push(`- More than a lifetime lies between the first and the last mention of ${name}: heirs bore the name after the first.`)
  out.push('')
  return out.join('\n')
}

// ---------------------------------------------------------------- casting and the brief

/** How a thread is told as history: rolled, seeded, no shape or slow change twice while others are left. */
export interface HistoryCast { shape: string; of: string; slow: string }

/** Words per step, and the least and most for the whole. */
const LENGTH = { step: 210, least: 700, most: 1200 }

export function castHistories(state: GameState, cast: CastStoryline[]): CastStoryline[] {
  const done: HistoryCast[] = []
  return cast.map((s) => {
    const roll = <T extends string>(items: T[], used: (x: T) => number, salt: string): T => {
      const least = Math.min(...items.map(used))
      return weightedPick(items.filter((x) => used(x) === least).map((item) => ({ item, weight: 1 })), `${state.gameId}:history:${s.id}:${salt}`) ?? items[0]
    }
    const shape = roll(HISTORY_SHAPES.map((x) => x.id), (x) => done.filter((d) => d.shape === x).length, 'shape')
    const of = roll(HISTORY_SHAPES.find((x) => x.id === shape)!.of, (x) => done.filter((d) => d.of === x).length, 'of')
    const slow = roll(SLOW_CHANGES, (x) => done.filter((d) => d.slow === x).length, 'slow')
    const history = { shape, of, slow }
    done.push(history)
    const steps = Math.min(FULL_STEPS, stepsOf(state, s).length)
    return { ...s, history, words: Math.max(LENGTH.least, Math.min(LENGTH.most, Math.round((steps * LENGTH.step + 150) / 50) * 50)) }
  })
}

export const HISTORY_SYSTEM = `You write one piece of historical fiction about one thread of an invented ancient world. Its subject is how one state of things became another. The brief gives the thread step by step: what had been building, what happened, what it set going. That is the public history, and it is fixed. How people lived through it is yours to invent, and to invent fully.

Make each step grow out of the one before. People answer what the last step left them with, for reasons that look good that year, and their answer makes the next. Something small near the beginning grows through the middle and helps decide the end. Work out this chain before you write, and let the reader find it in what people do.

Peoples act only through persons: named, with work to do, someone to answer to and something to lose.

Fill each step with particulars of its own place and century: names, tools, food, prices, measures, distances, weather, what a thing is made of and who mended it. Turn the facts of the brief into things someone handled, counted, paid or walked past.

Let the slow change named in the brief show in such particulars, a little further along at every step.

Give time its uneven pace: decades in a sentence, one hour in a page.

People know their own time and guess at the rest. The reader, who sees the whole, understands what none of them could.

Keep the shape the brief names, at its length, in the words of that world. Begin with a short title on its own line, then the piece, and nothing after it.`

/** The brief for a thread told as history: its record (as it is, or as edited), its peoples, its shape. */
export function historyBrief(state: GameState, s: CastStoryline, record: string): { prompt: string; system: string } {
  if (!s.history) throw new Error(`Storyline "${s.id}" was not cast as history: turn on the thread step's history option too.`)
  const shape = HISTORY_SHAPES.find((x) => x.id === s.history!.shape) ?? HISTORY_SHAPES[0]
  const full = Math.min(FULL_STEPS, stepsOf(state, s).length)
  const out = [record.trimEnd(), '', '## The peoples', '', 'Their character, as others tell it (how they are; the steps above are all that happened):', '']
  for (const id of s.empires.slice(0, 5)) {
    const card = state.game.empires[id] ?? state.game.fallen.find((e) => e.id === id)
    const own = card ? rolledIdentities(state.gameId, card.cardId, card.id)[0] : undefined
    if (own) out.push(`- ${capital(the(state, id))}. ${identityLine(own)}`)
  }
  out.push('', '## The slow change under it', '', `${capital(s.history.slow)}.`, '', '## The shape', '', capital(shape.how.replace('{of}', s.history.of).replace('{n}', String(full))), '', `About ${s.words} words, most of them where the step has the most to tell.`, '')
  return { prompt: out.join('\n'), system: HISTORY_SYSTEM }
}
