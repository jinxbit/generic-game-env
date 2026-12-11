// The reasons behind a stretch's ventures, gathered before the annals are
// written (Lior, 10 Dec 2026: "Start with generating the why, then continue
// to the what happened"; "all the reasons are put together, and given as the
// input, and then the next step can decide how to form them into a
// narrative"). Lab-only for now: the chronicle lab's `reasons-then-write`
// recipe runs it beside the game's own chain, and the game moves to it only
// if a comparison says it reads better.
//
// A venture is a march or a sailing (with the contest it led to), or a
// contest of its own. For each, the reasons brief gives Claude what the
// engine can find for certain, and asks for every reason that fits:
// - earlier contests in the same place or a neighbouring one, or between
//   the same peoples, from the record (Lior: "one motive that is missing is
//   the previous battle in the same space"): an attack to answer, a defeat
//   to avenge, a border to make safe;
// - what the annals and the ledger already hold between these peoples and
//   about this place (a digest), so the shared history is in view;
// - what each people strove for: its ambitions in order, its customs.
// No roll and no single chosen why: every reason is kept with whose it was,
// what they wanted and expected, and how strongly the record bears it out,
// and the annals brief (`withReasons`) puts them all under their events for
// the writer to weave together, as which led, who pressed which, and which
// were fulfilled or came to nothing.
//
// Pure, no I/O.

import { annalsBrief, annalsEnd, annalsLedger, eventsToTell } from './chronicleAnnals.ts'
import { arcCues } from './chronicleArcs.ts'
import { narrativeFeed, type NarrativeFeed } from './chronicleFeed.ts'
import { eventText } from './chronicleHappenings.ts'
import type { GameState } from './rules.ts'
import type { AnnalEntry, ChronicleEvent } from './types.ts'

export const REASONS_SYSTEM = [
  'You gather the reasons behind what happened in an actor-driven historical simulation: for each venture, every reason that fits it, for the people that moved and the people that met them.',
  'The message is the reasons brief: what the record shows of each venture, what the engine found for certain, and the reply shape.',
  'Follow the brief. Reply in the JSON shape it asks for, in one ```json block, with nothing before or after it.',
].join('\n')

export interface Venture {
  /** The events it covers: a march or sailing and the contest it led to, or a contest alone. */
  events: number[]
  turn: number
  /** The empire that moved (or pressed, in a contest alone), and the one it met, if any. */
  mover: string
  met?: string
  /** Where it went from and to. */
  from: string[]
  to: string[]
}

/** The stretch's ventures: each march or sailing with the contests it led to, then contests of their own. */
export function venturesOf(events: ChronicleEvent[]): Venture[] {
  const out: Venture[] = []
  const used = new Set<number>()
  for (const e of events) {
    if (e.kind !== 'movement' || !e.empires?.length) continue
    const moves = (e.data?.moves as { from: string; to: string }[] | undefined) ?? []
    const to = moves.length ? [...new Set(moves.map((m) => m.to))] : (e.areas ?? []).slice(-1)
    const from = moves.length ? [...new Set(moves.map((m) => m.from))] : (e.areas ?? []).slice(0, 1)
    const battles = events.filter((b) => b.kind === 'battle' && !used.has(b.seq) && b.seq > e.seq && b.turn === e.turn && (b.areas ?? []).some((a) => to.includes(a)) && (b.empires ?? []).includes(e.empires![0]))
    for (const b of battles) used.add(b.seq)
    out.push({ events: [e.seq, ...battles.map((b) => b.seq)], turn: e.turn, mover: e.empires[0], met: e.empires[1] ?? battles[0]?.empires?.find((x) => x !== e.empires![0]), from, to })
  }
  for (const b of events) {
    if (b.kind !== 'battle' || used.has(b.seq) || !b.empires?.length) continue
    out.push({ events: [b.seq], turn: b.turn, mover: b.empires[0], met: b.empires[1], from: [], to: b.areas ?? [] })
  }
  return out.sort((a, b) => a.events[0] - b.events[0])
}

const neighbours = (state: GameState, areas: string[]) => {
  const out = new Set(areas)
  for (const b of state.game.map.borders) {
    if (areas.includes(b.a)) out.add(b.b)
    if (areas.includes(b.b)) out.add(b.a)
  }
  return out
}

/** Earlier contests in the venture's places (and next to them) that touched either people, or between the same two peoples anywhere. */
export function earlierContests(state: GameState, v: Venture): ChronicleEvent[] {
  const near = neighbours(state, [...v.to, ...v.from])
  const peoples = new Set([v.mover, v.met].filter(Boolean) as string[])
  return state.game.chronicle.filter((e) => {
    if (e.kind !== 'battle' || e.seq >= v.events[0]) return false
    const es = e.empires ?? []
    const pair = v.met !== undefined && es.includes(v.mover) && es.includes(v.met)
    return pair || ((e.areas ?? []).some((a) => near.has(a)) && es.some((x) => peoples.has(x)))
  })
}

const areaName = (state: GameState, id: string) => state.game.map.areas.find((a) => a.id === id)?.name ?? id
const empireName = (state: GameState, id: string) => state.game.empires[id]?.name ?? state.game.fallen.find((e) => e.id === id)?.name ?? id
const short = (t: string, n = 320) => (t.length > n ? `${t.slice(0, n).replace(/\s+\S*$/, '')}…` : t)

/** What the annals and the ledger already hold between these peoples and about these places, newest last. */
export function digestOf(state: GameState, v: Venture, entries = 6, lines = 8): { entries: AnnalEntry[]; ledger: string[] } {
  const ids = [v.mover, v.met].filter(Boolean).map((x) => `empire:${x}`)
  const places = [...v.to, ...v.from].map((a) => `area:${a}`)
  const both = (a: AnnalEntry) => ids.length > 1 && ids.every((id) => a.entities.includes(id))
  const here = (a: AnnalEntry) => places.some((p) => a.entities.includes(p)) && ids.some((id) => a.entities.includes(id))
  const told = (state.game.annals ?? []).filter((a) => a.events[0] < v.events[0] && (both(a) || here(a)))
  const words = [...ids, ...places, ...[v.mover, v.met].filter(Boolean).map((x) => empireName(state, x!)), ...[...v.to, ...v.from].map((a) => areaName(state, a))]
  const ledger = annalsLedger(state).split('\n').filter((l) => /^\s*-\s/.test(l) && words.some((w) => l.includes(w)) && !/^\s*-\s*`?Turn \d|^\s*-\s*`?Period \d/.test(l))
  return { entries: told.slice(-entries), ledger: ledger.slice(-lines) }
}

/** What a people strove for, in the engine's words: its ambitions in order, its customs. */
export function stroveFor(state: GameState, empire: string): { ambitions: string[]; customs: string[] } {
  const rose = state.game.chronicle.filter((e) => e.kind === 'empireRises' && (e.empires ?? []).includes(empire))
  const cues = arcCues(state, rose).filter((c) => c.people === `empire:${empire}`)
  return {
    ambitions: cues.filter((c) => c.kind === 'ambition').flatMap((c) => c.lines),
    customs: cues.filter((c) => c.kind === 'custom').flatMap((c) => c.lines),
  }
}

const TASK = `## Your task

You gather **why** each venture in this stretch happened: every reason that fits it, for the people that moved and for the people that met them. Keep them all; the annals writer weaves them together afterwards. History rarely has one reason: a king wants one thing, his captains another, the traders a third, and an old wound runs under all of them.

**Each reason fits the record.** Each venture comes with what the record shows of it (the stretch below); a reason that explains part of it is kept, with what it explains.

**Where reasons come from:** what already happened between the same peoples or in the same place (an attack to answer, a defeat to avenge, a border to make safe), a ruler's note for the period (stated as theirs), what the people strove for (its ambitions, its customs), the ledger's threads and motives (an old wound, a claim, an earlier want carried on), and your own reading of the place and the moment. Give each one in the world's words: whose reason it was (the king, a faction, the traders, the priests, the people) and what they expected.

**Strength** says how much of the record the reason carries: strong (it explains the venture on its own), partial (it explains part, or some of the people), faint (it was there, and mattered little). Every venture has at least one reason for the people that moved.`

const SHAPE = `\`\`\`json
{
  "reasons": [
    {
      "events": [59, 60],
      "people": "empire:e69",
      "whose": "who held this reason",
      "wanted": "what they wanted, in the world's words",
      "expected": "what they expected",
      "from": "contest | note | ambition | custom | thread | motive | reading",
      "strength": "strong | partial | faint",
      "explains": "what in the record this reason accounts for"
    }
  ],
  "motives": ["\`annal:59\` c. 1660 BC, the Kingdom of Kush: ... (strong); ... (partial)"]
}
\`\`\`

- \`events\`: the venture's events, as its heading lists them. \`people\`: an \`empire:\` id from the venture.
- \`motives\`: one line per venture and people, for the ledger's Motives: \`annal:\` and the venture's first event, the year, the people, and its reasons in a few words each with their strength.`

export interface ReasonsBriefOptions {
  through?: number
  only?: number[]
  feed?: NarrativeFeed
}

/** The ventures a brief covers: the events the annals brief would tell, in ventures. */
function stretchVentures(state: GameState, o: ReasonsBriefOptions): Venture[] {
  const tell = o.only ? state.game.chronicle.filter((e) => o.only!.includes(e.seq)) : eventsToTell(state, o.through ?? annalsEnd(state) ?? 0).tell
  return venturesOf(tell)
}

/** The reasons brief for a stretch, or null when it has no venture. */
export function reasonsBrief(state: GameState, o: ReasonsBriefOptions = {}): { prompt: string; ventures: Venture[] } | null {
  const feed = o.feed ?? narrativeFeed(state)
  const brief = annalsBrief(state, { only: o.only, through: o.through, feed })
  const ventures = stretchVentures(state, o)
  if (!brief || !ventures.length) return null
  const at = brief.prompt.indexOf('# This stretch')
  const end = brief.prompt.indexOf('# Ambitions, customs and results')
  const stretch = at >= 0 ? brief.prompt.slice(at, end > at ? end : brief.prompt.indexOf('## Ids in this stretch')).trim() : ''
  const name = (id: string) => `the ${empireName(state, id)}`
  const out: string[] = []
  const turns = [...new Set(ventures.map((v) => v.turn))]
  out.push(`# Reasons Brief (period ${turns.length === 1 ? turns[0] : `${turns[0]} to ${turns.at(-1)}`})`, '', TASK, '', '## How to reply', '', 'Reply with one JSON object in exactly this shape, in a ```json block, and nothing else:', '', SHAPE, '')
  out.push(stretch.replace(/^# This stretch/, '# What the record shows: this stretch'), '')
  out.push('# The ventures and what the engine found', '')
  for (const v of ventures) {
    out.push(`## ${name(v.mover)} into ${v.to.map((a) => areaName(state, a)).join(' and ')} (${v.events.map((n) => `#${n}`).join(', ')})`, '')
    if (v.met) out.push(`Met by ${name(v.met)}.`, '')
    const contests = earlierContests(state, v)
    out.push('Earlier contests in the same place or next to it, or between the same peoples (from the record):')
    out.push(...(contests.length ? contests.map((e) => `- #${e.seq}, period ${e.turn}, ${(e.areas ?? []).map((a) => areaName(state, a)).join(', ')}: ${eventText(e, state)}`) : ['- none']), '')
    const d = digestOf(state, v)
    out.push('Between these peoples and in this place, as the annals and the ledger hold it:')
    if (!d.entries.length && !d.ledger.length) out.push('- nothing yet')
    for (const a of d.entries) out.push(`- \`${a.id}\` ${a.year}, ${a.place}: ${short(a.text)}`)
    for (const l of d.ledger) out.push(`- ledger: ${l.replace(/^\s*-\s*/, '')}`)
    out.push('')
    for (const p of [v.mover, v.met].filter(Boolean) as string[]) {
      const s = stroveFor(state, p)
      out.push(`What ${name(p)} strove for (the engine's reading):`)
      out.push(s.ambitions.length ? `- ambitions (equals, none ranked above the others): ${s.ambitions.join('; ')}` : '- ambitions: none recorded')
      if (s.customs.length) out.push(`- customs: ${s.customs.join('; ')}`)
      out.push('')
    }
  }
  return { prompt: out.join('\n'), ventures }
}

export interface Reason {
  events: number[]
  people: string
  whose: string
  wanted: string
  expected: string
  from: string
  strength: 'strong' | 'partial' | 'faint'
  explains: string
}

export interface ParsedReasons {
  reasons: Reason[]
  motives: string[]
  errors: string[]
}

const STRENGTHS = ['strong', 'partial', 'faint']

/** A reasons reply, checked against the stretch's ventures: every venture has a reason for the people that moved. */
export function parseReasonsReply(reply: string, state: GameState, o: ReasonsBriefOptions = {}): ParsedReasons {
  const ventures = stretchVentures(state, o)
  const errors: string[] = []
  const m = /```json\s*([\s\S]*?)```/.exec(reply)
  let data: { reasons?: unknown; motives?: unknown }
  try {
    data = JSON.parse((m ? m[1] : reply).trim())
  } catch {
    return { reasons: [], motives: [], errors: ['The reply is not one JSON object in a ```json block.'] }
  }
  const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '')
  const reasons: Reason[] = []
  ;(Array.isArray(data.reasons) ? data.reasons : []).forEach((r: Record<string, unknown>, i: number) => {
    const at = `Reason ${i + 1}`
    const events = Array.isArray(r.events) ? r.events.map(Number).filter(Number.isInteger) : []
    const v = ventures.find((x) => events.length && events.every((e) => x.events.includes(e)))
    if (!v) return void errors.push(`${at}: its events (${events.join(', ') || 'none'}) are not one venture's (${ventures.map((x) => x.events.join(', ')).join('; ')}).`)
    const people = str(r.people)
    if (![v.mover, v.met].some((x) => x && `empire:${x}` === people)) return void errors.push(`${at}: people "${people}" is not ${[v.mover, v.met].filter(Boolean).map((x) => `empire:${x}`).join(' or ')}.`)
    const strength = str(r.strength)
    if (!STRENGTHS.includes(strength)) return void errors.push(`${at}: strength is strong, partial or faint.`)
    const reason: Reason = { events: v.events, people, whose: str(r.whose), wanted: str(r.wanted), expected: str(r.expected), from: str(r.from), strength: strength as Reason['strength'], explains: str(r.explains) }
    if (!reason.wanted) return void errors.push(`${at}: it says nothing of what they wanted.`)
    reasons.push(reason)
  })
  for (const v of ventures) if (!reasons.some((r) => r.events[0] === v.events[0] && r.people === `empire:${v.mover}`)) errors.push(`The venture ${v.events.map((n) => `#${n}`).join(', ')} has no reason for empire:${v.mover}, the people that moved.`)
  const motives = (Array.isArray(data.motives) ? data.motives : []).map(str).filter(Boolean)
  return { reasons, motives, errors }
}

/** A fix request for a reasons reply that can't be used, or null. */
export function reasonsFixRequest(parsed: ParsedReasons): string | null {
  return parsed.errors.length ? `Your reply can't be used yet:\n${parsed.errors.map((e) => `- ${e}`).join('\n')}\nReply again with the whole JSON object, fixed.` : null
}

const WHY_RULE = '- **No why beyond the record.**'
const REASONS_RULE = "- **The reasons come first.** Under each venture are the reasons its peoples had: whose they were, what they wanted and expected, how strongly the record bears them out. Tell the happening as those reasons playing out together: which one led, who pressed which, what was said aloud and what was kept quiet, which were fulfilled and which came to nothing. Every strong reason shows in the entry; partial and faint ones as the telling has room for them. A ruler's own note is quoted as theirs; rumour is for what the reasons leave open, such as blame and what was said afterwards."

/**
 * The annals brief with the reasons in it: the register's rule on motives
 * becomes "the reasons come first", every venture's reasons go under its
 * first event, strongest first, and the Motives lines go to the ledger.
 */
export function withReasons(prompt: string, state: GameState, parsed: ParsedReasons): string {
  const lines = prompt.split('\n')
  const out: string[] = []
  const order = (r: Reason) => STRENGTHS.indexOf(r.strength)
  for (const line of lines) {
    if (line.startsWith(WHY_RULE)) {
      out.push(REASONS_RULE)
      continue
    }
    out.push(line)
    const m = /^- #(\d+) /.exec(line)
    if (!m) continue
    const first = Number(m[1])
    const mine = parsed.reasons.filter((r) => r.events[0] === first)
    for (const people of [...new Set(mine.map((r) => r.people))]) {
      const rs = mine.filter((r) => r.people === people).sort((a, b) => order(a) - order(b))
      out.push(`  - reasons, the ${empireName(state, people.slice(7))}: ${rs.map((r) => `${r.whose ? `${r.whose}, ` : ''}${r.wanted}${r.expected ? `, expecting ${r.expected}` : ''} (${r.strength})`).join('; ')}`)
    }
  }
  let text = out.join('\n')
  if (parsed.motives.length) {
    const block = ['## Motives for the ledger', '', "_Add these to the ledger's Motives section (a section of its own), each with what became of its reasons: fulfilled, or came to nothing._", '', ...parsed.motives.map((l) => `- ${l}`), '', ''].join('\n')
    const at = text.indexOf('# Places and things in this stretch')
    const at2 = at >= 0 ? at : text.indexOf('# The annals so far')
    text = at2 >= 0 ? text.slice(0, at2) + block + text.slice(at2) : text + '\n\n' + block
  }
  return text
}
