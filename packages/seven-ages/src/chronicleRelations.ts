// The relations pass: the story between two peoples, laid over the annals
// (Lior, 12 Dec 2026). "Empires coexist in a state of competition, either in
// peace or war. The game describes armed warfare in detail, while peace-time
// manoeuvring doesn't exist." The annals tell only what the simulation shows;
// after each period's annals, this pass reads every interaction between two
// peoples so far and tells what lay between them: a rolled "means to an end"
// in peace (a treaty, a marriage, a debt, a shared shrine), the crisis that
// breaks it into the war the annals tell, the war, and its aftermath.
//
// The engine decides, the pass words:
// - **Pairs**: two peoples that have met in the record (a march on the other,
//   a battle, a trade, a betrayal), told every period from their first
//   meeting while both stand.
// - **Phase** per period, from the record: war breaks out (the crisis) the
//   first period they clash after peace; war while the clashes go on; the
//   aftermath the period after the last clash; peace otherwise.
// - **The bond**: one means to an end per pair, rolled from what the two
//   peoples prize (their cards' glory categories) and the era
//   (data/chronicleRelations.ts MEANS), kept until a war ends it; the
//   aftermath brings a new one.
// - **Rolls per period**: the step the bond takes in peace, the cause of the
//   crisis (a betrayal in the record forces it), the shape of the aftermath.
//
// The annals never read the relations: they stay a record of what happened.
// Entries are kept apart, in `game.relations` (the chronicle lab keeps them;
// the game does not write them yet). Two lab options, both off by default,
// tie the layers and the periods closer (13 Dec 2026, after the live-relations
// run, where the annals had a lord vow to finish the people his son was being
// betrothed into):
// - Standing bonds (`standingBonds`, frameBrief.standingBonds): the Frame of a
//   people's action gets the facts its relations fixed in earlier periods, so
//   its motives can rest on them and Tell does not contradict them. Only
//   earlier periods: the relations of a period are written after its annals.
// - Pick up the thread (relationsBrief.continuity): each entry opens from the
//   pair's last entry's key fact and says what became of it.
//
// Pure — no React, no I/O.

import { gameWords } from './chronicleAnnals.ts'
import { gloryWord } from './chronicleIdentities.ts'
import { isBetrayal, pairKey, weightedPick } from './chronicleReadings.ts'
import { empireName } from './chronicleSources.ts'
import { cardById, hasCard } from './data/cards/index.ts'
import { AFTERMATHS, CRISES_ANY, CRISIS_BETRAYAL, eraOf, ERAS, MEANS, PEACE_STEPS } from './data/chronicleRelations.ts'
import type { GameState } from './rules.ts'
import type { AnnalEntry, ChronicleEvent, RelationEntry } from './types.ts'

export type RelationPhase = 'peace' | 'crisis' | 'war' | 'aftermath'

/** Kinds of event that are not a meeting of two peoples, though they name several. */
const NOT_A_MEETING = new Set(['harvest', 'setup', 'start', 'age'])

/** Kinds of event that are a clash: the record's fighting. */
const CLASHES = new Set(['battle'])

/** One pair's period, as the engine reads it. */
export interface RelationCue {
  /** `e14|e21`, ids sorted (chronicleReadings.ts pairKey). */
  pair: string
  empires: [string, string]
  turn: number
  phase: RelationPhase
  /** The bond between them (the means to an end), whose end it serves, and since when. */
  bond: { means: string; seeker: string; prize: string; since: number; era: string }
  /** The rolled step (peace), cause (crisis) or shape (aftermath); empty in war. */
  roll: string
  /** The record's events between them this period. */
  events: number[]
  /** Their first period together. */
  met: number
}

export function age(state: GameState, turn: number): number {
  const harvest = state.game.chronicle.find((e) => e.turn === turn && e.kind === 'harvest') ?? [...state.game.chronicle].reverse().find((e) => e.turn <= turn && e.kind === 'harvest')
  return Number(/\(age (\d+)\)/.exec(harvest?.text ?? '')?.[1] ?? 1)
}

const meeting = (e: ChronicleEvent) => !NOT_A_MEETING.has(e.kind) && (e.empires ?? []).length >= 2

function between(state: GameState, a: string, b: string, upTo: number): ChronicleEvent[] {
  return state.game.chronicle.filter((e) => e.turn <= upTo && meeting(e) && (e.empires ?? []).includes(a) && (e.empires ?? []).includes(b))
}

/** Whether the empire stands in this period: in its harvest (the roll of every standing people), else in any event of it. */
export function stands(state: GameState, empire: string, turn: number): boolean {
  const harvest = state.game.chronicle.find((e) => e.turn === turn && e.kind === 'harvest')
  if (harvest) return (harvest.empires ?? []).includes(empire)
  return state.game.chronicle.some((e) => e.turn === turn && (e.empires ?? []).includes(empire))
}

/** Every pair that has met by this period and still has a story in it. */
export function relationPairs(state: GameState, turn: number): [string, string][] {
  const out = new Map<string, [string, string]>()
  for (const e of state.game.chronicle) {
    if (e.turn > turn || !meeting(e)) continue
    const ids = [...new Set(e.empires ?? [])]
    for (let i = 0; i < ids.length; i++)
      for (let j = i + 1; j < ids.length; j++) {
        const [a, b] = [ids[i], ids[j]].sort()
        out.set(pairKey(a, b), [a, b])
      }
  }
  return [...out.values()].filter(([a, b]) => (stands(state, a, turn) && stands(state, b, turn)) || between(state, a, b, turn).some((e) => e.turn === turn))
}

/** What each period was between them, from their first meeting through `turn`. */
export function phases(state: GameState, a: string, b: string, turn: number): { turn: number; phase: RelationPhase; events: number[]; betrayal: boolean }[] {
  const all = between(state, a, b, turn)
  if (!all.length) return []
  const met = Math.min(...all.map((e) => e.turn))
  const clash = (t: number) => all.some((e) => e.turn === t && (CLASHES.has(e.kind) || isBetrayal(e)))
  const out: { turn: number; phase: RelationPhase; events: number[]; betrayal: boolean }[] = []
  for (let t = met; t <= turn; t++) {
    const now = clash(t)
    const before = t > met && clash(t - 1)
    const phase: RelationPhase = now ? (before ? 'war' : 'crisis') : before ? 'aftermath' : 'peace'
    out.push({ turn: t, phase, events: all.filter((e) => e.turn === t).map((e) => e.seq), betrayal: all.some((e) => e.turn === t && isBetrayal(e)) })
  }
  return out
}

/** A people's prizes, weightiest first, as glory kinds with their words filled in (region, resource). */
export function prizes(state: GameState, empire: string): { kind: string; weight: number; fill: (s: string) => string; word: string }[] {
  const e = state.game.empires[empire]
  if (!e || !hasCard(e.cardId)) return []
  return cardById(e.cardId).empire.glory.map((c) => ({
    kind: c.kind,
    weight: c.n ?? 1,
    fill: (s: string) => s.replace('{region}', c.region === 'world' ? 'the borderlands' : c.region ? c.region[0].toUpperCase() + c.region.slice(1) : 'the borderlands').replace('{resource}', c.resource ?? 'a precious good'),
    word: gloryWord(c),
  })).filter((p) => MEANS[p.kind]).sort((x, y) => y.weight - x.weight)
}

/** The bond of the pair's epoch that starts at `since`: one means to an end, rolled from both peoples' prizes and the era. */
function bondOf(state: GameState, a: string, b: string, since: number): RelationCue['bond'] {
  const era = eraOf(age(state, since))
  const pool = [a, b].flatMap((side) => prizes(state, side).map((p) => ({ side, p })))
  const seed = `${state.gameId}:bond:${since}:${pairKey(a, b)}`
  const pick = weightedPick(pool.map((x, i) => ({ item: i, weight: x.p.weight })), `${seed}:prize`)
  if (pick === null) return { means: 'envoys and gifts between the courts', seeker: a, prize: '', since, era: ERAS[era].name }
  const { side, p } = pool[pick]
  const options = MEANS[p.kind].means[era].map((m) => p.fill(m))
  const means = weightedPick(options.map((m) => ({ item: m, weight: 1 })), `${seed}:means`) ?? options[0]
  return { means, seeker: side, prize: p.word, since, era: ERAS[era].name }
}

/** The kind of the bond's means: what its crises are drawn from. */
function bondKind(state: GameState, bond: RelationCue['bond']): string | null {
  for (const p of prizes(state, bond.seeker)) if (MEANS[p.kind].means.some((era) => era.some((m) => p.fill(m) === bond.means))) return p.kind
  return null
}

/** Each pair's period, as the engine reads it: phase, bond and the period's roll. */
export function relationCues(state: GameState, turn: number): RelationCue[] {
  return relationPairs(state, turn).map(([a, b]) => {
    const ps = phases(state, a, b, turn)
    // A war's aftermath ends the old bond: the epoch that brings a new one starts there.
    const since = [...ps].reverse().find((p) => p.phase === 'aftermath' && p.turn <= turn)?.turn ?? ps[0].turn
    const bond = bondOf(state, a, b, since)
    const now = ps.at(-1)!
    const seed = `${state.gameId}:${now.phase}:${turn}:${pairKey(a, b)}`
    let roll = ''
    // Two peoples that first meet in peace begin with the bond sought; later periods roll its step.
    if (now.phase === 'peace') roll = ps[0].turn === turn ? PEACE_STEPS[0].id : (weightedPick(PEACE_STEPS.map((s) => ({ item: s.id, weight: s.weight })), seed) ?? '')
    else if (now.phase === 'aftermath') roll = weightedPick(AFTERMATHS.map((s) => ({ item: s.id, weight: s.weight })), seed) ?? ''
    else if (now.phase === 'crisis') {
      const kind = bondKind(state, bond)
      const fill = prizes(state, bond.seeker).find((p) => p.kind === kind)?.fill ?? ((s: string) => s)
      roll = now.betrayal ? CRISIS_BETRAYAL : (weightedPick([...(kind ? MEANS[kind].crises.map(fill) : []).map((c) => ({ item: c, weight: 2 })), ...CRISES_ANY.map((c) => ({ item: c, weight: 1 }))], seed) ?? CRISES_ANY[0])
    }
    return { pair: pairKey(a, b), empires: [a, b], turn, phase: now.phase, bond, roll, events: now.events, met: ps[0].turn }
  })
}

const PHASE_WORDS: Record<RelationPhase, string> = {
  peace: 'peace',
  crisis: 'war breaks out (the crisis)',
  war: 'war (the fighting goes on)',
  aftermath: 'the aftermath (the period after the fighting)',
}

const PHASE_TASK: Record<RelationPhase, string> = {
  peace: 'Move the bond one step, as the roll says. Show it in what people did: envoys, a wedding, a payment, a quarrel at a feast. The two peoples are rivals even in peace: each uses the bond toward what it prizes.',
  crisis: 'Tell the explosion: how the bond broke, from the rolled cause, and how that brought the clash the annals tell. Do not retell the battle; end where the fighting begins.',
  war: 'The fighting goes on, as the annals tell it. Tell what lies behind it: what each court wants now, what the bond has become, who at court is for peace and who for war. Do not retell the battles.',
  aftermath: 'Tell what followed the fighting, from the roll and from how the war went in the annals (who prevailed decides who sets terms). It makes the next bond: say what it is.',
}

const LENGTH: Record<RelationPhase, string> = { peace: '40 to 90 words; a quiet period one sentence', crisis: '80 to 150 words', war: '50 to 110 words', aftermath: '60 to 120 words' }

export const RELATIONS_SYSTEM = `You are the chronicler of what lay between two peoples: the politics the annals leave untold. The annals are a dry record of what happened (marches, battles, harvests); they are the truth of this world. Your entries lie over them: treaties, royal marriages, debts, envoys, oaths, shrines shared, and the crises that turned them into the wars the annals tell.

- **The annals' facts are fixed.** Who fought, where, who prevailed, what changed hands: never change or contradict them. The politics, the people at court and the bond are yours, within what the engine gives.
- **The engine decides; you tell.** Each pair comes with its bond (the means to an end, rolled from what the peoples prize and the era), its phase this period, and a roll (the bond's step in peace, the cause of a crisis, the shape of an aftermath). Tell exactly those.
- **One story per pair, from period to period.** Read their story so far and continue it. Keep the names you gave (a princess, an envoy, a merchant house) and the facts you fixed; a later entry may echo an earlier one on purpose.
- **Written as history, never as a game.** No turns, levels, glory, points, cards, players or units; no numbers but years and, rarely, a sum that is the story.
- **Plain and concrete.** One short paragraph per pair, in the past tense, in the voice of the annals.`

/** The rule the continuity option adds to the relations brief's task. */
export const CONTINUITY_RULE = '**Pick up the thread.** Where a pair has a story so far, open this period from its last entry\'s key fact (given as "the thread to pick up") and say what became of it: kept, used, broken or forgotten, and by whom. A fact may only be dropped by telling how it ended.'

/**
 * The facts the relations fixed between `empire` and each people it has a
 * story with, before `turn`: per pair, its latest phase and its last few
 * facts (the latest entry's text when no fact was given), one line each.
 */
export function standingBonds(state: GameState, empire: string, turn: number, most = 3): string[] {
  const before = (state.game.relations ?? []).filter((r) => r.turn < turn && r.empires.includes(empire as never))
  const pairs = [...new Set(before.map((r) => r.pair))]
  return pairs.map((pair) => {
    const own = before.filter((r) => r.pair === pair).sort((x, y) => x.turn - y.turn)
    const last = own.at(-1)!
    const other = last.empires.find((e) => e !== empire) ?? last.empires[1]
    const facts = own.flatMap((r) => r.facts).slice(-most)
    const told = facts.length ? facts.join(' ') : last.text.replace(/\s+/g, ' ').replace(/^(.{0,240}[.!?])\s.*$/, '$1')
    return `- with the ${empireName(state, other)} (period ${last.turn}, ${PHASE_WORDS[last.phase]}): ${told}`
  })
}

export interface RelationsBriefOptions {
  /** Each entry picks up its pair's last key fact (CONTINUITY_RULE). */
  continuity?: boolean
}

/** The relations brief for one period, or null when no pair has a story in it. */
export function relationsBrief(state: GameState, turn: number, o: RelationsBriefOptions = {}): { prompt: string; system: string; cues: RelationCue[] } | null {
  const cues = relationCues(state, turn)
  if (!cues.length) return null
  const name = (id: string) => `the ${empireName(state, id)}`
  const annals = state.game.annals ?? []
  const year = annals.filter((x) => x.turn === turn).map((x) => x.year).find(Boolean) ?? ''
  const entryLine = (x: AnnalEntry, cut = 0) => {
    const text = x.text.replace(/\s+/g, ' ')
    return `  - \`${x.id}\` (${x.year}${x.place ? `, ${x.place}` : ''}): ${cut && text.length > cut ? `${text.slice(0, cut).replace(/\s\S*$/, '')} …` : text}`
  }
  // Who an entry is about (not who heard of it); each entry once, under the first of the pair it is about.
  const about = (x: AnnalEntry, id: string) => x.entities.includes(`empire:${id}`)
  const out = [`# Relations brief: period ${turn}${year ? ` (${year})` : ''}`, '', '## Your task', '', `For each pair of peoples below, write one entry for this period: what lay between them, laid over what the annals tell. Phase by phase:`, '']
  for (const p of ['peace', 'crisis', 'war', 'aftermath'] as RelationPhase[]) out.push(`- **${PHASE_WORDS[p]}** (${LENGTH[p]}): ${PHASE_TASK[p]}`)
  if (o.continuity) out.push('', CONTINUITY_RULE)
  out.push('', '## How to reply', '', 'One JSON object in a ```json block, and nothing else:', '', '```json', JSON.stringify({ relations: [{ pair: cues[0].pair, year: year || 'c. 1790 BC', text: 'the entry', facts: ['a fact this entry fixed, for later periods: a treaty, a marriage, a name, a debt, a grievance'] }] }, null, 2), '```', '', `- \`pair\`: as each heading gives it; one entry per pair, every pair.`, '- `facts`: only what this entry adds (none is fine); the facts so far are given under each pair.', '')
  const relations = state.game.relations ?? []
  for (const c of cues) {
    const [a, b] = c.empires
    out.push(`## ${name(a)[0].toUpperCase()}${name(a).slice(1)} and ${name(b)} (\`${c.pair}\`)`, '')
    for (const id of [a, b]) out.push(`- what ${name(id)} prize: ${prizes(state, id).map((p) => p.word).join('; ') || 'nothing the record shows'}`)
    out.push(`- the bond (the engine's roll${c.phase === 'aftermath' ? ': the new bond this aftermath makes' : c.bond.since === c.met ? ', since they met' : `, since the war's end in period ${c.bond.since}`}): ${c.bond.means}, sought by ${name(c.bond.seeker)}${c.bond.prize ? ` for ${c.bond.prize.split(':')[0]}` : ''}. The era: ${c.bond.era}.`)
    out.push(`- this period: **${PHASE_WORDS[c.phase]}**${c.roll ? `; the engine's roll: ${c.roll}` : ''}`)
    if (c.met === turn) out.push('- they meet in the record for the first time this period')
    const told = annals.filter((x) => x.turn === turn && x.events.some((s) => c.events.includes(s)))
    if (told.length) out.push('- what the annals tell of them together this period:', ...told.map((x) => entryLine(x)))
    else out.push('- the annals tell nothing of them together this period')
    const shown = new Set(told)
    for (const id of [a, b]) {
      const own = annals.filter((x) => x.turn === turn && !shown.has(x) && about(x, id)).slice(0, 4)
      for (const x of own) shown.add(x)
      if (own.length) out.push(`- what the annals tell of ${name(id)} otherwise this period (the opening of each entry):`, ...own.map((x) => entryLine(x, 320)))
    }
    const before = relations.filter((r) => r.pair === c.pair && r.turn < turn)
    if (before.length) out.push('- their story so far:', ...before.map((r) => `  - period ${r.turn} (${PHASE_WORDS[r.phase]}): ${r.text.replace(/\s+/g, ' ')}`))
    const facts = before.flatMap((r) => r.facts)
    if (facts.length) out.push('- the facts fixed so far:', ...facts.map((f) => `  - ${f}`))
    const last = before.at(-1)
    if (o.continuity && last) out.push(`- the thread to pick up (period ${last.turn}): ${last.facts.at(-1) ?? last.text.replace(/\s+/g, ' ').replace(/^(.{0,240}[.!?])\s.*$/, '$1')}`)
    out.push('')
  }
  return { prompt: out.join('\n'), system: RELATIONS_SYSTEM, cues }
}

export interface ParsedRelations {
  entries: RelationEntry[]
  errors: string[]
  /** Not fatal: game words, entries past their length. */
  problems: string[]
}

const WORDS_CAP: Record<RelationPhase, number> = { peace: 135, crisis: 225, war: 165, aftermath: 180 }

/** A relations reply, checked: one entry per pair the brief gave, in the world's words. */
export function parseRelationsReply(reply: string, state: GameState, turn: number): ParsedRelations {
  const cues = relationCues(state, turn)
  const m = /```json\s*([\s\S]*?)```/.exec(reply)
  let data: { relations?: unknown }
  try {
    data = JSON.parse((m ? m[1] : reply).trim())
  } catch {
    return { entries: [], errors: ['The reply is not one JSON object in a ```json block.'], problems: [] }
  }
  const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '')
  const errors: string[] = []
  const problems: string[] = []
  const entries: RelationEntry[] = []
  const given = Array.isArray(data.relations) ? (data.relations as Record<string, unknown>[]) : []
  for (const r of given) {
    const pair = str(r.pair)
    const c = cues.find((x) => x.pair === pair)
    if (!c) {
      errors.push(`"${pair}" is not a pair of this period (${cues.map((x) => x.pair).join(', ')}).`)
      continue
    }
    if (entries.some((e) => e.pair === pair)) {
      errors.push(`${pair}: two entries; one per pair.`)
      continue
    }
    const text = str(r.text)
    if (!text) errors.push(`${pair}: no text.`)
    const words = text.split(/\s+/).filter(Boolean).length
    if (words > WORDS_CAP[c.phase]) problems.push(`${pair}: ${words} words, long for ${PHASE_WORDS[c.phase]} (${LENGTH[c.phase]}).`)
    const game = gameWords(text)
    if (game.length) problems.push(`${pair}: game words (${game.join(', ')}).`)
    entries.push({ id: `relation:${turn}:${pair}`, turn, pair, empires: c.empires, phase: c.phase, year: str(r.year), text, facts: (Array.isArray(r.facts) ? r.facts : []).map(str).filter(Boolean), events: c.events, bond: c.bond.means, ...(c.roll ? { roll: c.roll } : {}) })
  }
  for (const c of cues) if (!entries.some((e) => e.pair === c.pair) && !errors.some((x) => x.startsWith(`${c.pair}:`))) errors.push(`${c.pair}: no entry.`)
  return { entries, errors, problems }
}

/** The fix request for a relations reply that can't be kept, or null. */
export function relationsFixRequest(parsed: ParsedRelations): string | null {
  return parsed.errors.length ? `Your reply can't be kept:\n${parsed.errors.map((e) => `- ${e}`).join('\n')}\nReply again with the whole JSON object, fixed.` : null
}

/** The state with a period's relation entries kept (replacing that period's, if any). */
export function withRelations(state: GameState, turn: number, entries: RelationEntry[]): GameState {
  const kept = (state.game.relations ?? []).filter((r) => r.turn !== turn)
  return { ...state, game: { ...state.game, relations: [...kept, ...entries].sort((x, y) => x.turn - y.turn || x.pair.localeCompare(y.pair)) } }
}

/** Every relation entry as Markdown, by pair, for reading. */
export function relationsMarkdown(state: GameState): string {
  const all = state.game.relations ?? []
  const out = ['# Relations', '']
  for (const pair of [...new Set(all.map((r) => r.pair))]) {
    const [a, b] = pair.split('|')
    out.push(`## The ${empireName(state, a)} and the ${empireName(state, b)}`, '')
    for (const r of all.filter((x) => x.pair === pair)) out.push(`**${r.covers ? `Periods ${r.covers[0] ?? r.turn} to ${r.turn}, looking back ${r.phase === 'crisis' ? 'from the war' : 'on a peace'}` : `Period ${r.turn}, ${PHASE_WORDS[r.phase]}`}${r.year ? `, ${r.year}` : ''}.** ${r.text}`, '', ...(r.facts.length ? [r.facts.map((f) => `- ${f}`).join('\n'), ''] : []))
  }
  return out.join('\n')
}
