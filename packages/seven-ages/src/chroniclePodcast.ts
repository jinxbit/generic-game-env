// Podcasts from the annals (Lior, 9 Dec 2026: "Another medium to consume the
// annals should be a podcast. Start with the ability to ask for a podcast
// subject, and creating its text using all the required annals.").
//
// A player asks for a subject ("the Minoan raids on Egypt", "Rhadamys and
// the founding of Utana"); the episode is written from the annals and their
// sources only, never from the game record. Which annals (`podcastPick`), as
// agreed with Lior in this thread:
//
//   1. The subjects: the request is matched against the names and ids of
//      every subject of the annals (empires, people, places), and against
//      any years (c. 1740 BC) or turns it gives; the player may also name
//      subjects outright. Done in code, not by Claude: free and repeatable.
//   2. Their meta-annals: every entry about them, with all their sources
//      (whoever's pass found them: one graph joins them).
//   3. One step out: entries the core follows from or leads to (ranked by
//      what they share with it: a person or place, an empire, or nothing),
//      and the entries of the subjects most linked to them (by the world
//      graph's weights). Weak links are offered but not picked.
//   4. A budget: the lowest-ranked items go until the brief fits.
//   5. The player edits the list (adds or removes entries and sources)
//      before the script is written (`podcastBrief` takes the final ids).
//
// The reply is a script for two hosts (JSON: title, description, lines,
// references to the ids it used), checked (no game words, references only
// to the picked items) and kept with CHRONICLE_PODCAST. Audio comes later.
//
// Pure — no React, no I/O.

import { gameWords } from './chronicleAnnals.ts'
import { sourceLost } from './chronicleRecords.ts'
import { annalSubjects, sourceCitation, subjectAnnals, subjectSources, worldGraph, type AnnalSubject } from './chronicleSources.ts'
import type { GameState } from './rules.ts'
import type { AnnalEntry, AnnalSource, GameAction } from './types.ts'

export const PODCAST_GUIDE_VERSION = 'podcast-1'
/** The default size of what an episode is written from, in tokens (about four characters each). */
export const PODCAST_BUDGET = 24_000
export const MAX_PODCAST_LINES = 200
/** Below this rank an item is offered in the list but not picked. */
const MIN_PICKED = 25

export interface PodcastItem {
  /** `annal:N` or `source:N`. */
  id: string
  type: 'entry' | 'source'
  /** core: about a matched subject; linked: one step out. */
  why: 'core' | 'linked'
  score: number
  tokens: number
  turn: number
  label: string
  /** Within the budget: picked unless the player removes it. */
  picked: boolean
}

export interface PodcastPick {
  request: string
  subjects: AnnalSubject[]
  /** The turns the request names (years or turns), or null for all. */
  turns: [number, number] | null
  /** Ranked items, picked ones first by date, then the ones the budget left out (the player may add them). */
  items: PodcastItem[]
  budget: number
}

const tokensOf = (text: string) => Math.ceil(text.length / 4)

/** The turns a request names: "turn 3", "turns 2-4", or years BC matched to the annals' calendar. */
function turnsNamed(state: GameState, request: string): [number, number] | null {
  const turns: number[] = []
  for (const m of request.matchAll(/\bturns?\s+(\d+)(?:\s*(?:-|to|–)\s*(\d+))?/gi)) {
    turns.push(Number(m[1]))
    if (m[2]) turns.push(Number(m[2]))
  }
  const years = [...request.matchAll(/\b(\d{3,4})\s*BC\b/gi)].map((m) => Number(m[1]))
  if (years.length) {
    for (const a of state.game.annals ?? []) {
      const y = [...a.year.matchAll(/(\d{3,4})\s*BC/g)].map((m) => Number(m[1]))
      if (y.some((v) => years.some((w) => Math.abs(v - w) <= 10))) turns.push(a.turn)
    }
  }
  return turns.length ? [Math.min(...turns), Math.max(...turns)] : null
}

/** The subjects a request names (by name or id), most specific (longest name) first. */
export function subjectsNamed(state: GameState, request: string): AnnalSubject[] {
  const text = request.toLowerCase()
  const words = (name: string) => new RegExp(`(^|[^\\p{L}])${name.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^\\p{L}])`, 'u')
  return annalSubjects(state)
    .filter((x) => text.includes(x.id) || (x.name.length >= 3 && words(x.name).test(text)) || (x.kind === 'empire' && x.name.split(/\s+/).some((w) => w.length >= 4 && words(w.replace(/s$/, '')).test(text))))
    .sort((a, b) => b.name.length - a.name.length)
}

/**
 * Pick the annals and sources for an episode: the subjects' meta-annals
 * (core), one step out (linked), ranked and cut to the budget. `subjects`
 * adds subjects by id to those the request names.
 */
export function podcastPick(state: GameState, request: string, options: { subjects?: string[]; budget?: number } = {}): PodcastPick {
  const budget = options.budget ?? PODCAST_BUDGET
  const all = annalSubjects(state)
  const named = subjectsNamed(state, request)
  const subjects = [...named, ...all.filter((x) => options.subjects?.includes(x.id) && !named.includes(x))]
  const turns = turnsNamed(state, request)
  const inSpan = (a: AnnalEntry) => !turns || (a.turn >= turns[0] && a.turn <= turns[1])
  const annals = new Map((state.game.annals ?? []).map((a) => [a.id, a]))
  const score = new Map<string, { why: 'core' | 'linked'; score: number }>()
  const raise = (id: string, why: 'core' | 'linked', s: number) => {
    const was = score.get(id)
    if (!was || was.score < s) score.set(id, { why: was?.why === 'core' ? 'core' : why, score: s })
  }
  // 2. The subjects' meta-annals: the entries about them (a turn span narrows them).
  for (const x of subjects) for (const { entry, about } of subjectAnnals(state, x.id)) if (about && inSpan(entry)) raise(entry.id, 'core', 100 + entry.entities.filter((e) => subjects.some((y) => y.id === e)).length * 10)
  const core = [...score.keys()]
  // 3. One step out: what the core follows from and leads to, and the entries of the subjects most linked to them.
  // The subjects most linked to the request's (by the world graph's weights).
  const world = worldGraph(state)
  const near = new Map<string, number>()
  for (const e of world.edges) {
    for (const [a, b] of [[e.a, e.b], [e.b, e.a]]) if (subjects.some((x) => x.id === a) && !subjects.some((x) => x.id === b)) near.set(b, (near.get(b) ?? 0) + e.entries + 2 * e.sources)
  }
  const neighbours = [...near.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5)
  // A follows-from link counts for whom the linked entry is about: one of the request's subjects (50), one of their closest neighbours (35), neither (20: offered, not picked).
  const linkScore = (b: AnnalEntry) => (b.entities.some((e) => subjects.some((x) => x.id === e)) ? 50 : b.entities.some((e) => neighbours.some(([n]) => n === e)) ? 35 : 20)
  for (const id of core) {
    const a = annals.get(id)!
    for (const f of a.followsFrom) if (annals.has(f) && inSpan(annals.get(f)!)) raise(f, 'linked', linkScore(annals.get(f)!))
    for (const b of annals.values()) if (b.followsFrom.includes(id) && inSpan(b)) raise(b.id, 'linked', linkScore(b))
  }
  for (const [id, w] of neighbours) for (const { entry, about } of subjectAnnals(state, id)) if (about && inSpan(entry)) raise(entry.id, 'linked', Math.min(45, 10 + w * 5))
  // The sources of every entry in play, ranked just under their entry.
  const items: PodcastItem[] = []
  const seen = new Set<string>()
  for (const [id, s] of score) {
    const a = annals.get(id)!
    items.push({ id, type: 'entry', why: s.why, score: s.score, tokens: tokensOf(a.text) + 20, turn: a.turn, label: `${a.year}, ${a.place}`, picked: false })
    for (const src of (state.game.annalSources ?? []).filter((x) => x.attachesTo.includes(id))) {
      if (seen.has(src.id)) continue
      seen.add(src.id)
      // Only what survives (chronicleRecords.ts): a lost record's sources are not for the podcast.
      if (sourceLost(state, src)) continue
      const ownSubject = subjects.some((x) => subjectSources(state, x.id).includes(src))
      items.push({ id: src.id, type: 'source', why: s.why, score: s.score - (ownSubject ? 1 : 5), tokens: tokensOf(src.text) + 30, turn: a.turn, label: sourceCitation(src), picked: false })
    }
  }
  // 4. The budget, best first; weak links (nothing shared but a follows-from) are offered, not picked.
  let used = 0
  for (const it of [...items].sort((a, b) => b.score - a.score || a.turn - b.turn)) {
    if (it.score < MIN_PICKED || used + it.tokens > budget) continue
    used += it.tokens
    it.picked = true
  }
  // A source left without its entry reads as nothing: drop it.
  for (const it of items) if (it.type === 'source' && it.picked && !items.some((e) => e.type === 'entry' && e.picked && (state.game.annalSources ?? []).find((s) => s.id === it.id)?.attachesTo.includes(e.id))) it.picked = false
  const order = (a: PodcastItem, b: PodcastItem) => Number(b.picked) - Number(a.picked) || a.turn - b.turn || (a.type === b.type ? 0 : a.type === 'entry' ? -1 : 1) || b.score - a.score
  return { request, subjects, turns, items: items.sort(order), budget }
}

export const PODCAST_GUIDE = `# Your task: a podcast episode

Write the script of one episode of a history podcast about this world, on the subject the listener asked for. Two hosts talk it through: **the Host**, who leads, tells and keeps the thread, and **the Historian**, who knows the sources, weighs them, and says what is known, what is only told, and what is disputed.

**Only what is below.** The episode is made from these annals and sources and nothing else. The annals are the record: never change an outcome, a date, a number or who held what, and never invent an event they don't have. The sources explain the annals; when they disagree, say so and say who claims what. A disputed source is told as disputed; an oral tradition as what is sung or said. You may explain what a listener needs (what a word means, where a place is, how long ago), but invent no new names, people or events.

**A story, not a list.** Open with a hook: a moment, a question, an object from the sources. Follow one thread through the entries in date order, with the hosts asking each other the questions a listener would. Let the sources' voices be heard (quote a line of a song, a tally, a rival's claim). Close on what it meant, and what is still unknown.

**Spoken.** Short sentences, plain words, no headings or lists in the lines, no stage directions beyond a speaker's name. About 12 to 30 lines; each line one turn of speech, up to a short paragraph. Never mention a game, players, turns, cards or rules: this is history.

**References.** List every annal entry and source you drew on, by id, in \`references\`.`

export const PODCAST_SHAPE = `\`\`\`json
{
  "title": "<the episode's title>",
  "description": "<one or two sentences for the episode list>",
  "lines": [
    { "speaker": "Host", "text": "<what they say>" },
    { "speaker": "Historian", "text": "<what they say>" }
  ],
  "references": ["annal:<id>", "source:<id>"]
}
\`\`\``

function entryBlock(a: AnnalEntry, sources: AnnalSource[]): string[] {
  const out = [`### \`${a.id}\` ${a.year}, ${a.place}`, '', a.text, '']
  for (const s of sources) out.push(`> \`${s.id}\` ${sourceCitation(s)}: ${s.text}`, '')
  return out
}

/** The episode's brief: the guide, the request, and the picked entries with their picked sources, in date order. */
export function podcastBrief(state: GameState, request: string, itemIds: string[]): { prompt: string; items: string[] } | null {
  const q = request.trim().slice(0, 600)
  const ids = new Set(itemIds)
  const entries = (state.game.annals ?? []).filter((a) => ids.has(a.id)).sort((x, y) => x.turn - y.turn || x.events[0] - y.events[0])
  if (!q || !entries.length) return null
  const sources = (state.game.annalSources ?? []).filter((s) => ids.has(s.id))
  const out = [PODCAST_GUIDE, '', '# The listener asked for', '', q, '', '# The annals and sources (all the episode may use)', '']
  for (const a of entries) out.push(...entryBlock(a, sources.filter((s) => s.attachesTo.find((x) => ids.has(x)) === a.id)))
  out.push('# Reply', '', 'Reply with one JSON object only, in this shape:', '', PODCAST_SHAPE)
  return { prompt: out.join('\n'), items: [...entries.map((a) => a.id), ...sources.map((s) => s.id)] }
}

/** A reply as a CHRONICLE_PODCAST move, checked: lines with speakers, no game words, references only to the items given. */
export function podcastAction(reply: string, request: string, items: string[], playerId: string): { ok: true; action: GameAction; problems: string[] } | { ok: false; error: string } {
  let data: Record<string, unknown>
  try {
    const block = /```(?:json)?[^\n]*\n([\s\S]*?)\n?```/.exec(reply)?.[1] ?? reply.slice(reply.indexOf('{'), reply.lastIndexOf('}') + 1)
    data = JSON.parse(block) as Record<string, unknown>
  } catch {
    return { ok: false, error: 'The reply is not valid JSON.' }
  }
  const str = (x: unknown, max: number) => (typeof x === 'string' ? x.trim().slice(0, max) : '')
  const lines = (Array.isArray(data.lines) ? data.lines : []).slice(0, MAX_PODCAST_LINES).map((l: Record<string, unknown>) => ({ speaker: str(l?.speaker, 40) || 'Host', text: str(l?.text, 3000) })).filter((l) => l.text)
  if (!lines.length) return { ok: false, error: 'The script has no lines.' }
  const words = gameWords(lines.map((l) => l.text).join('\n'))
  if (words.length) return { ok: false, error: `The script uses game words (${words.join(', ')}); tell it as history.` }
  const given = new Set(items)
  const refs = [...new Set((Array.isArray(data.references) ? data.references : []).filter((x): x is string => typeof x === 'string'))]
  const problems = refs.filter((x) => !given.has(x)).map((x) => `${x} was not among the annals given; dropped.`)
  return {
    ok: true,
    problems,
    action: { type: 'CHRONICLE_PODCAST', playerId, request: request.trim().slice(0, 600), title: str(data.title, 200) || request.trim().slice(0, 80), description: str(data.description, 600), lines, items, references: refs.filter((x) => given.has(x)) },
  }
}

/** An episode as plain text (for reading, copying, or a voice later). */
export function podcastText(p: { title: string; description: string; lines: { speaker: string; text: string }[] }): string {
  return [`# ${p.title}`, '', p.description, '', ...p.lines.map((l) => `**${l.speaker}:** ${l.text}`)].join('\n\n')
}
