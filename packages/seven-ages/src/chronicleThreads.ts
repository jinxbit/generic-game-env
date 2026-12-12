// The relations pass, looking back (Lior's "Chronicle pipeline: implementation
// notes", 11 Dec 2026, section 3): a second implementation next to the live
// one (chronicleRelations.ts), picked per lab run, so the two can be compared.
//
// The live pass writes every pair's story every period, as it happens. This
// one writes nothing while two peoples are at peace. Each quiet period the
// engine rolls one beat for the pair, in code and for free: a seed planted (a
// marriage proposed, tribute asked, a border marked), a seed's next step (the
// marriage made, an heir born), a seed that goes nowhere (the proposal
// forgotten, the heir who never matters), or nothing. Seeds come from a table
// keyed by what the two peoples prize and by their identities
// (data/chronicleThreads.ts).
//
// The pair's thread is written once, looking back:
// - **When war breaks out** (the period they first clash after peace). The
//   seed that grew furthest is the war's cause; the others went nowhere. A
//   betrayal in the record forces the cause, and a pair that never had a
//   quiet period gets one rolled from the causes any bond can break into.
//   The cause is known before that period's annals are written, from the
//   record alone, so the annals can name it in one plain line
//   (`annalsCauseSection`); the thread, written after them, tells how the
//   peace became that war.
// - **When the rivalry ends without war**: one of the two falls, or the record
//   (or the lab run's slice) ends. It is told as a story of peace.
//
// After a war the relationship goes on: the aftermath (its shape rolled as in
// the live pass) is the first beat of the next thread.
//
// Pairs are the live pass's (two peoples that have met in the record), so a
// lab Compare differs only in how the story is written. Looking back, a
// pair's first thread starts in the first period both peoples stood, not at
// their first meeting in the record: they were already within reach, and a
// war at first contact would otherwise have no peace behind it. Whether a pair stops
// sharing a border is not read: the record has no borders per period.
//
// The annals never read the threads; only the one cause line goes into the
// annals brief, and only when the lab recipe asks for it. Entries are kept in
// `game.relations` like the live pass's, with the periods they cover.
//
// Pure — no React, no I/O.

import { gameWords } from './chronicleAnnals.ts'
import { identitiesOn, rolledIdentities } from './chronicleIdentities.ts'
import { pairKey, weightedPick } from './chronicleReadings.ts'
import { age, phases, prizes, relationPairs, stands, type RelationPhase } from './chronicleRelations.ts'
import { empireName } from './chronicleSources.ts'
import { AFTERMATHS, CRISES_ANY, CRISIS_BETRAYAL, eraOf, ERAS } from './data/chronicleRelations.ts'
import { BEAT_WEIGHTS, IDENTITY_TAGS, THREAD_SEEDS, type ThreadSeed } from './data/chronicleThreads.ts'
import type { GameState } from './rules.ts'
import type { AnnalEntry, RelationEntry } from './types.ts'

/** One quiet period's beat, as the engine rolled it. */
export interface ThreadBeat {
  turn: number
  kind: 'plant' | 'grow' | 'nowhere' | 'quiet' | 'aftermath'
  /** The seed it plants, grows or ends. */
  seed?: string
  /** Which people the seed came from (whose prizes and identities it fits best). */
  by?: string
  text: string
}

/** A seed as the thread leaves it: how far it grew, and whether it went nowhere. */
export interface ThreadSeedState {
  id: string
  by: string
  /** Steps taken (1 = planted). */
  grown: number
  /** How it went nowhere, if it did. */
  nowhere?: string
  /** Grew into the war (its crisis is the cause). */
  cause?: boolean
}

/** A pair's thread, due to be written this period. */
export interface ThreadCue {
  pair: string
  empires: [string, string]
  turn: number
  /** `war`: written as war breaks out; `peace`: the rivalry ended without one. */
  ending: 'war' | 'peace'
  /** The quiet periods it covers (may be none: a pair that clashed the period it met). */
  covers: number[]
  beats: ThreadBeat[]
  seeds: ThreadSeedState[]
  /** The war's cause, the engine's (ending `war`). */
  cause?: string
  /** The record's events between them this period. */
  events: number[]
  era: string
  met: number
}

/** A people's identity tags, from the words of its two rolled identities. */
export function identityTags(state: GameState, empire: string): string[] {
  if (!identitiesOn(state)) return []
  const e = state.game.empires[empire] ?? state.game.fallen.find((f) => f.id === empire)
  if (!e) return []
  const words = rolledIdentities(state.gameId, e.cardId, e.id).map((x) => `${x.name} ${x.life} ${x.contradiction}`).join(' ')
  return Object.entries(IDENTITY_TAGS).filter(([, re]) => re.test(words)).map(([tag]) => tag)
}

/** How well a seed fits each side: the weight of what it prizes that the seed suits, and its identity tags. */
function fit(state: GameState, seed: ThreadSeed, side: string): number {
  const prized = prizes(state, side).filter((p) => seed.kinds.includes(p.kind)).reduce((t, p) => t + p.weight, 0)
  const tags = identityTags(state, side).filter((t) => seed.tags.includes(t)).length
  return prized + 1.5 * tags
}

/** A seed's step in words, told another way for a people whose identity asks for it. */
function stepText(state: GameState, seed: ThreadSeed, step: number, a: string, b: string): string {
  for (const side of [a, b]) for (const tag of identityTags(state, side)) {
    const other = seed.instead?.[tag]?.[step]
    if (other) return other
  }
  return seed.steps[step]
}

const seedOf = (id: string) => THREAD_SEEDS.find((s) => s.id === id)!

/** Roll the beats of one stretch of peace: `turns` in order, the first of them the epoch's start. */
function rollBeats(state: GameState, a: string, b: string, turns: { turn: number; phase: RelationPhase }[]): { beats: ThreadBeat[]; seeds: ThreadSeedState[] } {
  const pair = pairKey(a, b)
  const beats: ThreadBeat[] = []
  const seeds: ThreadSeedState[] = []
  const live = () => seeds.filter((s) => !s.nowhere)
  const plant = (turn: number) => {
    const used = new Set(seeds.map((s) => s.id))
    const options = THREAD_SEEDS.filter((s) => !used.has(s.id)).map((s) => ({ item: s.id, weight: (s.kinds.length ? 0.5 : 1) + fit(state, s, a) + fit(state, s, b) }))
    const id = weightedPick(options, `${state.gameId}:seed:${turn}:${pair}`)
    if (!id) return
    const seed = seedOf(id)
    const by = fit(state, seed, b) > fit(state, seed, a) ? b : a
    seeds.push({ id, by, grown: 1 })
    beats.push({ turn, kind: 'plant', seed: id, by, text: stepText(state, seed, 0, a, b) })
  }
  for (const [i, t] of turns.entries()) {
    if (i === 0 && t.phase === 'aftermath') {
      beats.push({ turn: t.turn, kind: 'aftermath', text: weightedPick(AFTERMATHS.map((s) => ({ item: s.id, weight: s.weight })), `${state.gameId}:aftermath:${t.turn}:${pair}`) ?? AFTERMATHS[0].id })
      continue
    }
    if (i === 0) {
      plant(t.turn)
      continue
    }
    type Choice = { kind: ThreadBeat['kind']; seed?: string }
    const choices: { item: Choice; weight: number }[] = [
      { item: { kind: 'plant' }, weight: live().length < 2 ? BEAT_WEIGHTS.plant : BEAT_WEIGHTS.plantCrowded },
      ...live().filter((s) => s.grown < seedOf(s.id).steps.length).map((s) => ({ item: { kind: 'grow' as const, seed: s.id }, weight: BEAT_WEIGHTS.grow })),
      ...live().map((s) => ({ item: { kind: 'nowhere' as const, seed: s.id }, weight: BEAT_WEIGHTS.deadEnd })),
      { item: { kind: 'quiet' }, weight: BEAT_WEIGHTS.quiet },
    ]
    // The roll's record shows each choice by its words, not as an object.
    const words = (c: Choice) => (c.seed ? `${c.kind} ${c.seed}` : c.kind)
    const picked = weightedPick(choices.map((c) => ({ item: words(c.item), weight: c.weight })), `${state.gameId}:beat:${t.turn}:${pair}`)
    const choice = choices.find((c) => words(c.item) === picked)?.item ?? { kind: 'quiet' }
    if (choice.kind === 'plant') plant(t.turn)
    else if (choice.kind === 'grow') {
      const s = seeds.find((x) => x.id === choice.seed)!
      beats.push({ turn: t.turn, kind: 'grow', seed: s.id, by: s.by, text: stepText(state, seedOf(s.id), s.grown, a, b) })
      s.grown++
    } else if (choice.kind === 'nowhere') {
      const s = seeds.find((x) => x.id === choice.seed)!
      const ends = seedOf(s.id).deadEnds
      s.nowhere = weightedPick(ends.map((x) => ({ item: x, weight: 1 })), `${state.gameId}:nowhere:${t.turn}:${pair}`) ?? ends[0]
      beats.push({ turn: t.turn, kind: 'nowhere', seed: s.id, by: s.by, text: s.nowhere })
    } else beats.push({ turn: t.turn, kind: 'quiet', text: 'nothing between them worth telling' })
  }
  return { beats, seeds }
}

/** The pair's thread as it stands at `turn`, or null when none is due this period. `last`: the last period of the record (or of the run). */
function threadCue(state: GameState, a: string, b: string, turn: number, last: number): ThreadCue | null {
  const ps = phases(state, a, b, turn)
  if (!ps.length) return null
  const now = ps.at(-1)!
  let ending: ThreadCue['ending'] | null = null
  if (now.phase === 'crisis') ending = 'war'
  else if (now.phase === 'peace' || now.phase === 'aftermath') {
    if (turn >= last) ending = 'peace'
    else {
      // The rivalry ends when either people is gone by the next period, unless they clash in it (then that war is told).
      const next = phases(state, a, b, turn + 1).at(-1)
      if (next?.phase !== 'crisis' && !(stands(state, a, turn + 1) && stands(state, b, turn + 1))) ending = 'peace'
    }
  }
  if (!ending) return null
  const since = [...ps].reverse().find((p) => p.phase === 'aftermath' && p.turn <= turn)?.turn ?? ps[0].turn
  // Looking back, the first thread reaches past their first meeting in the record to the first period both peoples stood: they were already within reach of each other.
  const before: { turn: number; phase: RelationPhase }[] = []
  if (since === ps[0].turn) for (let t = 1; t < ps[0].turn; t++) if (stands(state, a, t) && stands(state, b, t)) before.push({ turn: t, phase: 'peace' })
  const quiet = [...before, ...ps.filter((p) => p.turn >= since && (p.phase === 'peace' || p.phase === 'aftermath') && (ending === 'peace' || p.turn < turn))]
  const { beats, seeds } = rollBeats(state, a, b, quiet)
  const pair = pairKey(a, b)
  let cause: string | undefined
  if (ending === 'war') {
    const live = seeds.filter((s) => !s.nowhere)
    if (now.betrayal) cause = CRISIS_BETRAYAL
    else {
      // The seed that grew furthest is likeliest to become the war; the rest went nowhere.
      const id = weightedPick(live.map((s) => ({ item: s.id, weight: s.grown * s.grown })), `${state.gameId}:cause:${turn}:${pair}`)
      if (id) {
        seeds.find((s) => s.id === id)!.cause = true
        cause = seedOf(id).crisis
      } else cause = weightedPick(CRISES_ANY.map((c) => ({ item: c, weight: 1 })), `${state.gameId}:cause:${turn}:${pair}`) ?? CRISES_ANY[0]
    }
  }
  return { pair, empires: [a, b], turn, ending, covers: quiet.map((p) => p.turn), beats, seeds, ...(cause ? { cause } : {}), events: now.events, era: ERAS[eraOf(age(state, quiet[0]?.turn ?? turn))].name, met: ps[0].turn }
}

/** The threads due this period: pairs whose war breaks out, or whose rivalry ends. */
export function threadsDue(state: GameState, turn: number, last = lastTurn(state)): ThreadCue[] {
  return relationPairs(state, turn).map(([a, b]) => threadCue(state, a, b, turn, last)).filter((c): c is ThreadCue => c !== null)
}

/** The record's last period. */
export function lastTurn(state: GameState): number {
  return Math.max(0, ...state.game.chronicle.map((e) => e.turn))
}

/**
 * The lines the annals brief gets in the looking-back mode: each war that
 * breaks out this period, with its cause, to be named in one plain line.
 * Empty when none does (`only`: a pass's events, for a run by empire
 * action). Built from the record alone, before the annals; the lab appends it
 * to the end of the annals brief.
 */
export function annalsCauseSection(state: GameState, turn: number, last = lastTurn(state), only?: number[]): string {
  const wars = threadsDue(state, turn, last).filter((c) => c.ending === 'war' && c.cause && (!only || c.events.some((s) => only.includes(s))))
  if (!wars.length) return ''
  const name = (id: string) => `the ${empireName(state, id)}`
  return [
    '# Why the wars of this stretch began',
    '',
    '_The cause of each war that breaks out here, as later historians found it. In the entry that tells the first clash between the two, name the cause in one plain line, as a fact. Say no more about it: what led to it is told elsewhere._',
    '',
    ...wars.map((c) => `- ${name(c.empires[0])} and ${name(c.empires[1])} (events ${c.events.map((s) => `#${s}`).join(', ')}): ${c.cause}`),
    '',
  ].join('\n')
}

const BEAT_WORDS: Record<ThreadBeat['kind'], string> = {
  plant: 'a seed planted',
  grow: 'the seed grows',
  nowhere: 'a seed goes nowhere',
  quiet: 'quiet',
  aftermath: 'the last war’s aftermath',
}

const LENGTH: Record<ThreadCue['ending'], string> = { war: '120 to 260 words', peace: '100 to 220 words' }
const WORDS_CAP: Record<ThreadCue['ending'], number> = { war: 360, peace: 300 }

export const THREADS_SYSTEM = `You are a historian writing, long afterwards, what lay between two peoples in the years of peace the annals pass over. The annals are a dry record of what happened (marches, battles, harvests); they are the truth of this world. You write the layer over them: what later historians found in letters, treaties, temple records and court gossip.

- **You write with hindsight.** You know how it ended: in war, or in a peace that lasted until one of them was gone. Tell the quiet years as the road to that end. Foreshadow; let the reader see what the people then could not.
- **The engine decides; you tell.** Each pair comes with its beats, one per quiet period, rolled by the engine: seeds planted, seeds that grew, seeds that went nowhere. Tell every beat, in order. A seed that went nowhere really went nowhere: tell it, and let it lie. Do not make it lead to the war. Not every marriage leads to war.
- **The cause is fixed.** When the thread ends in war, the engine names its cause, and the annals name it too. Tell how the peace grew into exactly that cause, and end where the fighting begins. Do not retell the battles.
- **The annals' facts are fixed.** Who fought, where, who prevailed, what changed hands: never change or contradict them. The politics, the people at court and the texture are yours.
- **One story per pair.** An earlier thread of theirs may be given: continue from it, keep the names and facts it fixed.
- **Written as history, never as a game.** No turns, periods, levels, glory, points, cards, players or units; no numbers but years and, rarely, a sum that is the story.
- **Plain and concrete.** One or two paragraphs per pair, in the past tense.`

/** The looking-back brief for one period, or null when no thread is due. */
export function threadsBrief(state: GameState, turn: number, last = lastTurn(state)): { prompt: string; system: string; cues: ThreadCue[] } | null {
  const cues = threadsDue(state, turn, last)
  if (!cues.length) return null
  const name = (id: string) => `the ${empireName(state, id)}`
  const cap = (s: string) => s[0].toUpperCase() + s.slice(1)
  const annals = state.game.annals ?? []
  const yearOf = (t: number) => annals.filter((x) => x.turn === t).map((x) => x.year).find(Boolean) ?? ''
  const year = yearOf(turn)
  const entryLine = (x: AnnalEntry, cut = 0) => {
    const text = x.text.replace(/\s+/g, ' ')
    return `  - \`${x.id}\` (${x.year}${x.place ? `, ${x.place}` : ''}): ${cut && text.length > cut ? `${text.slice(0, cut).replace(/\s\S*$/, '')} …` : text}`
  }
  const out = [
    `# Looking back: the threads that end in period ${turn}${year ? ` (${year})` : ''}`,
    '',
    '## Your task',
    '',
    'For each pair of peoples below, write their thread once, looking back over the quiet years between them:',
    '',
    `- **ending in war** (${LENGTH.war}): from the first beat to the cause the engine gives, ending where the fighting the annals tell begins.`,
    `- **ending in peace** (${LENGTH.peace}): the rivalry ended without a war (one people is gone, or the record ends). Tell it as a story of peace: what each sought, what came of it, what was left unfinished.`,
    '',
    '## How to reply',
    '',
    'One JSON object in a ```json block, and nothing else:',
    '',
    '```json',
    JSON.stringify({ threads: [{ pair: cues[0].pair, year: year || 'c. 1790 BC', text: 'the thread', facts: ['a fact this thread fixed, for later threads: a treaty, a marriage, a name, a debt, a grievance'] }] }, null, 2),
    '```',
    '',
    '- `pair`: as each heading gives it; one thread per pair, every pair.',
    '- `year`: the year the thread ends.',
    '- `facts`: what this thread fixed (none is fine).',
    '',
  ]
  const relations = state.game.relations ?? []
  for (const c of cues) {
    const [a, b] = c.empires
    out.push(`## ${cap(name(a))} and ${name(b)} (\`${c.pair}\`): ending in ${c.ending}`, '')
    for (const id of [a, b]) {
      const tags = identityTags(state, id)
      out.push(`- what ${name(id)} prize: ${prizes(state, id).map((p) => p.word).join('; ') || 'nothing the record shows'}${tags.length ? `; their identities lean to ${tags.join(', ')}` : ''}`)
    }
    out.push(`- the era: ${c.era}`)
    if (c.covers.length) {
      out.push('- the beats, one per quiet period (the engine\'s rolls; tell each, in order):')
      for (const beat of c.beats) {
        const seed = c.seeds.find((s) => s.id === beat.seed)
        const note = seed?.cause && beat.kind !== 'nowhere' ? ' (this seed grows into the war)' : seed?.nowhere && beat.kind !== 'nowhere' ? ' (this seed later goes nowhere)' : ''
        out.push(`  - ${yearOf(beat.turn) || `period ${beat.turn}`}: ${BEAT_WORDS[beat.kind]}${beat.by ? `, from ${name(beat.by)}` : ''}: ${beat.text}${note}`)
      }
      const open = c.seeds.filter((s) => !s.nowhere && !s.cause)
      if (open.length) out.push(`- seeds left as they were at the end, leading nowhere: ${open.map((s) => s.id).join(', ')}`)
    } else out.push('- they had no quiet years: they clashed in the first period both stood')
    if (c.cause) out.push(`- **the cause of the war** (the engine's; the annals name it): ${c.cause}`)
    // What the annals tell of the two together over the years the thread covers, and the clash that ends it.
    const told = annals.filter((x) => (c.covers.includes(x.turn) || x.turn === turn) && x.events.some((s) => state.game.chronicle.some((e) => e.seq === s && (e.empires ?? []).includes(a) && (e.empires ?? []).includes(b))))
    if (told.length) out.push('- what the annals tell of them together in these years:', ...told.map((x) => entryLine(x, x.turn === turn ? 0 : 400)))
    else out.push('- the annals tell nothing of them together in these years')
    const before = relations.filter((r) => r.pair === c.pair && r.turn < turn)
    if (before.length) out.push('- their earlier threads:', ...before.map((r) => `  - ${r.covers ? `to period ${r.turn}` : `period ${r.turn}`}: ${r.text.replace(/\s+/g, ' ')}`))
    const facts = before.flatMap((r) => r.facts)
    if (facts.length) out.push('- the facts fixed so far:', ...facts.map((f) => `  - ${f}`))
    out.push('')
  }
  return { prompt: out.join('\n'), system: THREADS_SYSTEM, cues }
}

export interface ParsedThreads {
  entries: RelationEntry[]
  errors: string[]
  /** Not fatal: game words, threads past their length. */
  problems: string[]
}

/** A looking-back reply, checked: one thread per pair the brief gave, in the world's words. */
export function parseThreadsReply(reply: string, state: GameState, turn: number, last = lastTurn(state)): ParsedThreads {
  const cues = threadsDue(state, turn, last)
  const m = /```json\s*([\s\S]*?)```/.exec(reply)
  let data: { threads?: unknown }
  try {
    data = JSON.parse((m ? m[1] : reply).trim())
  } catch {
    return { entries: [], errors: ['The reply is not one JSON object in a ```json block.'], problems: [] }
  }
  const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '')
  const errors: string[] = []
  const problems: string[] = []
  const entries: RelationEntry[] = []
  for (const r of Array.isArray(data.threads) ? (data.threads as Record<string, unknown>[]) : []) {
    const pair = str(r.pair)
    const c = cues.find((x) => x.pair === pair)
    if (!c) {
      errors.push(`"${pair}" is not a thread of this period (${cues.map((x) => x.pair).join(', ')}).`)
      continue
    }
    if (entries.some((e) => e.pair === pair)) {
      errors.push(`${pair}: two threads; one per pair.`)
      continue
    }
    const text = str(r.text)
    if (!text) errors.push(`${pair}: no text.`)
    const words = text.split(/\s+/).filter(Boolean).length
    if (words > WORDS_CAP[c.ending]) problems.push(`${pair}: ${words} words, long for a thread ending in ${c.ending} (${LENGTH[c.ending]}).`)
    const game = gameWords(text)
    if (game.length) problems.push(`${pair}: game words (${game.join(', ')}).`)
    entries.push({ id: `relation:${turn}:${pair}`, turn, pair, empires: c.empires, phase: c.ending === 'war' ? 'crisis' : 'peace', year: str(r.year), text, facts: (Array.isArray(r.facts) ? r.facts : []).map(str).filter(Boolean), events: c.events, bond: c.seeds.map((s) => s.id).join(', '), covers: c.covers, ...(c.cause ? { cause: c.cause } : {}) })
  }
  for (const c of cues) if (!entries.some((e) => e.pair === c.pair) && !errors.some((x) => x.startsWith(`${c.pair}:`))) errors.push(`${c.pair}: no thread.`)
  return { entries, errors, problems }
}

/** The fix request for a looking-back reply that can't be kept, or null. */
export function threadsFixRequest(parsed: ParsedThreads): string | null {
  return parsed.errors.length ? `Your reply can't be kept:\n${parsed.errors.map((e) => `- ${e}`).join('\n')}\nReply again with the whole JSON object, fixed.` : null
}
