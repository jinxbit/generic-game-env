// Short stories of single events (Lior, 9 Dec 2026: "I want another form of
// story telling: a personal story of someone who participated in a specific
// event. The style and voice should be randomized from known authors who
// write this kind of historical drama prose. The person doesn't have to be
// one with an annal. Following the style of the author, it can be an
// invented character that stays anonymous beyond the book. Let's start with
// short stories.").
//
// A third medium beside the wiki and the podcast (chroniclePodcast.ts is the
// model), and like them made from the annals and their surviving sources
// only, never from the game record:
//
//   1. The event: one annal entry (`storyEvents` finds candidates for a
//      request by the subjects, places, years and words it names). An entry
//      can tell several things; an optional focus says which.
//   2. The roll: a style (data/storyStyles.ts: a manner modelled on a known
//      author of historical fiction, described in our own words), and a
//      narrator — an invented participant from a rolled vantage (a common
//      fighter, a bearer, a woman of the household, someone of the other
//      side…), or now and then a person the entry names. Seeded by the
//      game, the event and a roll number, so the same roll gives the same
//      choice and "Reroll" moves to the next; the player may also pick any
//      style or narrator outright.
//   3. The material (`storyPick`): the entry with its sources, the entries
//      it follows from and earlier ones about the same people (what the
//      narrator lived through), and the entries that follow from it (only a
//      teller looking back years later may know them). The player edits the
//      list like the podcast's.
//   4. The checks (`storyAction`): the same canon checks as sources (no game
//      words, no numbers the annals don't have, no year outside what the
//      material reached), plus problems for a known name or a change of
//      control from outside the material. The reply lists its liberties
//      (what it invented), shown with the story.
//
// An invented narrator stays inside the story: stories never feed the
// annals, the graph, the wiki or the podcasts. Kept with CHRONICLE_STORY.
//
// Pure — no React, no I/O.

import { STORY_STYLES, STORY_VANTAGES, type StoryStyle } from './data/storyStyles.ts'
import { gameWords } from './chronicleAnnals.ts'
import { sourceLost } from './chronicleRecords.ts'
import { subjectsNamed } from './chroniclePodcast.ts'
import { annalSubjects, sourceCitation, subjectKind, subjectName } from './chronicleSources.ts'
import type { GameState } from './rules.ts'
import type { AnnalEntry, GameAction, StoryNarrator } from './types.ts'

export { STORY_STYLES, STORY_VANTAGES, type StoryNarrator, type StoryStyle }

export const STORY_GUIDE_VERSION = 'story-1'
/** The default size of what a story is written from, in tokens (about four characters each). */
export const STORY_BUDGET = 14_000
export const MAX_STORY_TEXT = 24_000
/** How many earlier entries about the same people the material offers. */
const EARLIER = 6

/** What a story is written from and how: the event, the focus, the roll, the style, the narrator and the material. */
export interface StorySetup {
  event: string
  focus?: string
  style: string
  narrator: StoryNarrator
  roll?: number
  items: string[]
}

export interface StoryMaterial {
  /** `annal:N` or `source:N`. */
  id: string
  type: 'entry' | 'source'
  /** event: the entry itself; before: what led to it; after: what came of it. */
  why: 'event' | 'before' | 'after'
  tokens: number
  turn: number
  label: string
  picked: boolean
}

const tokensOf = (text: string) => Math.ceil(text.length / 4)

const entryLabel = (a: AnnalEntry) => `${a.year}, ${a.place}`

/** FNV-1a: a string to 32 bits. */
function hash(text: string): number {
  let h = 0x811c9dc5
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return h >>> 0
}

/** The people an entry names whom a story could be told by: not those it says had died before it. */
export function storyPeople(state: GameState, entry: AnnalEntry): { id: string; name: string }[] {
  const dead = (name: string) => new RegExp(`\\b${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b[^.;]{0,30}\\b(had died|was long dead|had been killed|was dead)\\b`).test(entry.text)
  return entry.entities
    .filter((id) => (id.startsWith('char:') || id.startsWith('leader:')) && subjectKind(state, id) === 'person')
    .map((id) => ({ id, name: subjectName(state, id) }))
    .filter((x) => !dead(x.name))
}

/**
 * The roll for an event: a style, and a narrator (invented with a vantage,
 * or one in four times a person the entry names, when it names any). The
 * same game, event and roll number give the same roll.
 */
export function storyRoll(state: GameState, event: string, roll = 0): { style: StoryStyle; narrator: StoryNarrator } {
  const seed = (what: string) => hash(`${state.gameId}|${event}|${roll}|${what}`)
  const style = STORY_STYLES[seed('style') % STORY_STYLES.length]
  const entry = (state.game.annals ?? []).find((a) => a.id === event)
  const people = entry ? storyPeople(state, entry) : []
  if (people.length && seed('named') % 4 === 0) return { style, narrator: { kind: 'named', id: people[seed('person') % people.length].id } }
  return { style, narrator: { kind: 'invented', vantage: STORY_VANTAGES[seed('vantage') % STORY_VANTAGES.length].id } }
}

export function styleById(id: string): StoryStyle | undefined {
  return STORY_STYLES.find((s) => s.id === id)
}

/** A narrator in words, for the picker and the list. */
export function narratorLabel(state: GameState, n: StoryNarrator): string {
  if (n.kind === 'named' && n.id) return subjectName(state, n.id)
  return `invented: ${STORY_VANTAGES.find((v) => v.id === n.vantage)?.label ?? 'a participant'}`
}

/**
 * The entries a request could mean, best first: those about the subjects it
 * names (empires, people, places), in the years it gives, with the most of
 * its words. An annal id picks that entry.
 */
export function storyEvents(state: GameState, request: string): { entry: AnnalEntry; score: number }[] {
  const annals = state.game.annals ?? []
  const asked = /annal:\d+/.exec(request)?.[0]
  if (asked) return annals.filter((a) => a.id === asked).map((entry) => ({ entry, score: 1000 }))
  const subjects = subjectsNamed(state, request)
  const years = [...request.matchAll(/\b(\d{3,4})\s*BC\b/gi)].map((m) => Number(m[1]))
  const words = [...new Set(request.toLowerCase().match(/\p{L}{4,}/gu) ?? [])].filter((w) => !STOP.has(w))
  return annals
    .map((entry) => {
      const text = `${entry.place} ${entry.text}`.toLowerCase()
      let score = subjects.filter((x) => entry.entities.includes(x.id)).length * 20
      if (years.length && [...entry.year.matchAll(/(\d{3,4})/g)].some((m) => years.some((y) => Math.abs(Number(m[1]) - y) <= 15))) score += 30
      score += words.filter((w) => text.includes(w)).length * 4
      return { entry, score }
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score || a.entry.turn - b.entry.turn)
    .slice(0, 12)
}

const STOP = new Set(['about', 'story', 'stories', 'tell', 'tale', 'with', 'from', 'that', 'this', 'when', 'where', 'there', 'their', 'them', 'they', 'what', 'which', 'some', 'someone', 'participant', 'event', 'short', 'write', 'please'])

/**
 * The material for a story of one entry: the entry and its surviving
 * sources; the entries it follows from and the latest earlier ones about
 * its people (and their sources); the entries that follow from it (picked
 * only when the style looks back). Cut to the budget, latest-first for the
 * earlier entries.
 */
export function storyPick(state: GameState, event: string, options: { style?: string; budget?: number } = {}): { entry: AnnalEntry; items: StoryMaterial[]; budget: number } | null {
  const annals = state.game.annals ?? []
  const entry = annals.find((a) => a.id === event)
  if (!entry) return null
  const budget = options.budget ?? STORY_BUDGET
  const looksBack = styleById(options.style ?? '')?.looksBack ?? false
  const order = (a: AnnalEntry, b: AnnalEntry) => a.turn - b.turn || a.events[0] - b.events[0]
  const before = new Map<string, AnnalEntry>()
  for (const f of entry.followsFrom) {
    const a = annals.find((x) => x.id === f)
    if (a) before.set(a.id, a)
  }
  const people = new Set(entry.entities.filter((e) => e.startsWith('empire:') || e.startsWith('char:') || e.startsWith('area:')))
  const earlier = annals.filter((a) => order(a, entry) < 0 && !before.has(a.id) && a.entities.some((e) => people.has(e)))
  earlier.sort((a, b) => b.entities.filter((e) => people.has(e)).length - a.entities.filter((e) => people.has(e)).length || order(b, a))
  for (const a of earlier.slice(0, EARLIER)) before.set(a.id, a)
  const after = annals.filter((a) => a.followsFrom.includes(entry.id))
  const surviving = (a: AnnalEntry) => (state.game.annalSources ?? []).filter((s) => s.attachesTo[0] === a.id && !sourceLost(state, s))
  const items: StoryMaterial[] = []
  const add = (a: AnnalEntry, why: StoryMaterial['why'], withSources: boolean) => {
    items.push({ id: a.id, type: 'entry', why, tokens: tokensOf(a.text) + 20, turn: a.turn, label: entryLabel(a), picked: false })
    if (withSources) for (const s of surviving(a)) items.push({ id: s.id, type: 'source', why, tokens: tokensOf(s.text) + 30, turn: a.turn, label: sourceCitation(s), picked: false })
  }
  add(entry, 'event', true)
  for (const a of [...before.values()].sort(order)) add(a, 'before', true)
  for (const a of after.sort(order)) add(a, 'after', false)
  // The budget: the event and its sources first, then what led to it (nearest first), then what came after (a teller looking back).
  const rank = (i: StoryMaterial) => (i.why === 'event' ? 0 : i.why === 'before' ? (entry.followsFrom.includes(i.id) || items.find((e) => e.type === 'entry' && e.why === 'before' && (state.game.annalSources ?? []).find((s) => s.id === i.id)?.attachesTo[0] === e.id && entry.followsFrom.includes(e.id)) ? 1 : 2) : 3)
  let used = 0
  for (const it of [...items].sort((a, b) => rank(a) - rank(b) || b.turn - a.turn)) {
    if (it.why === 'after' && !looksBack) continue
    if (it.why !== 'event' && used + it.tokens > budget) continue
    used += it.tokens
    it.picked = true
  }
  return { entry, items, budget }
}

export const STORY_GUIDE = `# Your task: a short story

Write a short story of one event in the history of this world, told by someone who was there. About 1,500 to 2,500 words. It is historical fiction: the event is history, and everything around it — the narrator, the people beside them, what was said, the weather, the smell of it — is yours to imagine.

**The annals are what happened.** The event happens in the story exactly as the entry tells it: where and when, who came and who led, how many (as the annals give it, never a new count), who was killed, who won, who lost, who held what afterwards. Never change an outcome, a date, a number or the fate of a person the annals name, and never add an event they don't have. Write numbers in words, and only those the annals give. Where the annals say a question was never settled, the story does not settle it: the narrator may be sure, but the reader must be able to doubt. The sources are what was told afterwards; the narrator may believe one of them, overhear another, or never hear of them.

**Invented people stay small.** Your narrator and the people around them are ordinary: no ruler, captain, chief or heir the annals don't name, and nobody whose deeds would have reached the annals. They leave no trace in history; they may have a name inside the story, or none. A person the annals name may appear, true to what the annals say of them, seen from where the narrator stands.

**One event, one person.** Stay inside the hours or days of the event and the narrator's place in it: what they want, what stands in the way, what they choose, what it costs. Open in a moment, not with background; let the history come through what the narrator sees and knows. End on an image or a silence, not a moral or a summary.

**This world only.** The names, places and peoples are those below. Never mention a game, players, turns, cards, dice or rules; never compare this world with ours. An explanation the reader needs comes through the story, never as a lecture.

**The manner.** Write in the manner described under *The style*: its frame, point of view, rhythm and what it dwells on. It is modelled on a known author; write in that manner only. Never reproduce, quote or closely paraphrase their books, and never borrow their characters, places, coined words or catchphrases.

**Liberties and references.** List what you invented that a reader might take for history (the narrator, people, places, customs, happenings at the edge of the event) in \`liberties\`, and every annal entry and source you drew on, by id, in \`references\`.`

export const STORY_SHAPE = `\`\`\`json
{
  "title": "<the story's title>",
  "narrator": { "name": "<their name in the story, or null>", "who": "<one line: who they are and where they stood>" },
  "text": "<the story, in Markdown paragraphs separated by blank lines, no headings>",
  "liberties": ["<something you invented>"],
  "references": ["annal:<id>", "source:<id>"]
}
\`\`\``

function styleBlock(style: StoryStyle): string[] {
  return [
    `In the manner of **${style.after}**: ${style.label}.`,
    '',
    `- **Frame:** ${style.frame}`,
    `- **Voice:** ${style.voice}`,
    `- **Rhythm:** ${style.rhythm}`,
    `- **Dwells on:** ${style.dwells}`,
    `- **Avoid:** ${style.avoid}`,
  ]
}

function narratorBlock(state: GameState, n: StoryNarrator, style: StoryStyle): string[] {
  const later = style.looksBack ? 'Told years later, the narrator may know what the [LATER] entries tell, and only that.' : 'The story ends with the event: the narrator knows nothing of what came after.'
  if (n.kind === 'named' && n.id) {
    return [`**${subjectName(state, n.id)}** (\`${n.id}\`), a person the annals name, tells it (or, in a third-person style, is the one we follow). They are who the annals say: keep every fact the annals give about them, and give them no deed the annals don't. ${later}`]
  }
  const v = STORY_VANTAGES.find((x) => x.id === n.vantage) ?? STORY_VANTAGES[0]
  return [`An **invented participant**: ${v.text}. Choose who exactly, and which side they are on, from what the event offers. They stay anonymous to history (a name inside the story at most). ${later}`]
}

function ledgerLine(state: GameState, id: string): string | null {
  const ledger = state.game.annalsLedger ?? ''
  const at = ledger.indexOf(`\`${id}\``)
  if (at < 0) return null
  const end = ledger.indexOf('\n', at)
  return ledger.slice(ledger.lastIndexOf('\n', at) + 1, end < 0 ? undefined : end).trim()
}

/** The story's brief: the guide, the style, the narrator, the event and its material, the names, and the reply shape. */
export function storyBrief(state: GameState, setup: StorySetup): { prompt: string; items: string[] } | null {
  const annals = state.game.annals ?? []
  const entry = annals.find((a) => a.id === setup.event)
  const style = styleById(setup.style)
  if (!entry || !style) return null
  const ids = new Set([entry.id, ...setup.items])
  const picked = annals.filter((a) => ids.has(a.id))
  const sources = (state.game.annalSources ?? []).filter((s) => ids.has(s.id))
  const order = (a: AnnalEntry, b: AnnalEntry) => a.turn - b.turn || a.events[0] - b.events[0]
  const before = picked.filter((a) => a !== entry && order(a, entry) < 0).sort(order)
  const after = picked.filter((a) => a !== entry && order(a, entry) > 0).sort(order)
  const block = (a: AnnalEntry, tag: string) => {
    const out = [`### ${tag} \`${a.id}\` ${a.year}, ${a.place}`, '', a.text, '']
    for (const s of sources.filter((x) => x.attachesTo.find((y) => ids.has(y)) === a.id)) out.push(`> \`${s.id}\` ${sourceCitation(s)}: ${s.text}`, '')
    return out
  }
  const focus = setup.focus?.trim().slice(0, 400)
  const names = [...new Set(picked.flatMap((a) => a.entities))].map((id) => ledgerLine(state, id)).filter((x): x is string => !!x)
  const out = [STORY_GUIDE, '', '# The style', '', ...styleBlock(style), '', '# The narrator', '', ...narratorBlock(state, setup.narrator, style), '']
  out.push('# The event', '', `The story is of the event told in \`${entry.id}\`${focus ? `, and of this part of it: ${focus}` : ''}. An entry may tell a long affair, or several things in the same years: the story takes the stretch of it the narrator lived, and keeps the rest true in the background.`, '', ...block(entry, '[EVENT]'))
  if (before.length) out.push('# What came before (what the narrator may have lived through or heard of)', '', ...before.flatMap((a) => block(a, '[BEFORE]')))
  if (after.length) out.push('# What came after', '', ...after.flatMap((a) => block(a, '[LATER]')))
  if (names.length) out.push('# Who and what is who', '', ...names.map((l) => (l.startsWith('-') ? l : `- ${l}`)), '')
  out.push('# Reply', '', 'Reply with one JSON object only, in this shape:', '', STORY_SHAPE)
  return { prompt: out.join('\n'), items: [entry.id, ...picked.filter((a) => a !== entry).map((a) => a.id), ...sources.map((s) => s.id)] }
}

const NUMERAL = /\b\d[\d,.]*\b/g
const YEAR = /\b(\d{3,4})\s*BC\b/g
const CONTROL = /\b(conquer(?:ed|s)?|seiz(?:ed|es)|annex(?:ed|es)|captur(?:ed|es)|ruled|rules|held|holds|subdued|overran)\b/i

/**
 * A reply as a CHRONICLE_STORY move, checked like a source: errors for game
 * words, numerals the annals don't have, and years outside what the
 * material reached; problems (kept) for a known person or place from
 * outside the material, a change of control over a place the material
 * doesn't name, a named narrator the story never names, and references
 * outside the material (dropped).
 */
export function storyAction(reply: string, state: GameState, setup: StorySetup, playerId: string): { ok: true; action: GameAction; problems: string[] } | { ok: false; error: string } {
  const brief = storyBrief(state, setup)
  if (!brief) return { ok: false, error: 'The story needs an entry of the annals and a style.' }
  let data: Record<string, unknown>
  try {
    const block = /```(?:json)?[^\n]*\n([\s\S]*?)\n?```/.exec(reply)?.[1] ?? reply.slice(reply.indexOf('{'), reply.lastIndexOf('}') + 1)
    data = JSON.parse(block) as Record<string, unknown>
  } catch {
    return { ok: false, error: 'The reply is not valid JSON.' }
  }
  const str = (x: unknown, max: number) => (typeof x === 'string' ? x.trim().slice(0, max) : '')
  const text = str(data.text, MAX_STORY_TEXT)
  if (text.length < 200) return { ok: false, error: 'The story is missing or too short.' }
  const words = gameWords(text)
  if (words.length) return { ok: false, error: `The story uses game words (${words.join(', ')}); tell it as history.` }
  const annals = state.game.annals ?? []
  const annalText = annals.map((a) => `${a.year} ${a.text}`).join('\n') + '\n' + (state.game.annalsLedger ?? '')
  const known = new Set([...annalText.matchAll(NUMERAL)].map((m) => m[0].replace(/[.,]$/, '')))
  const fresh = [...text.replace(YEAR, '').matchAll(NUMERAL)].map((m) => m[0].replace(/[.,]$/, '')).filter((x) => !known.has(x))
  if (fresh.length) return { ok: false, error: `The story gives numbers the annals don't have (${[...new Set(fresh)].join(', ')}); numbers stay the annals' own.` }
  const used = annals.filter((a) => brief.items.includes(a.id))
  const yearsOf = (s: string) => [...s.matchAll(YEAR)].map((m) => Number(m[1]))
  const earliest = Math.max(0, ...yearsOf(annalText))
  const latest = Math.min(...used.flatMap((a) => yearsOf(a.year)))
  for (const y of yearsOf(text)) {
    if (y > earliest) return { ok: false, error: `${y} BC is before the annals' calendar begins.` }
    if (y < latest) return { ok: false, error: `${y} BC is later than anything the story was given.` }
  }
  const problems: string[] = []
  const usedSources = (state.game.annalSources ?? []).filter((x) => brief.items.includes(x.id))
  const inMaterial = new Set([...used.flatMap((a) => a.entities), ...usedSources.flatMap((x) => [...x.entities, ...(x.newNames ?? []).map((n) => n.id)])])
  const usedText = [...used.map((a) => `${a.place} ${a.text}`), ...usedSources.map((x) => x.text)].join(' ')
  for (const x of annalSubjects(state)) {
    if (x.kind === 'record' || inMaterial.has(x.id) || x.name.length < 4 || usedText.includes(x.name)) continue
    if (new RegExp(`(^|[^\\p{L}])${x.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^\\p{L}])`, 'u').test(text)) problems.push(`It names ${x.name}, who is not in the material it was given.`)
  }
  const areaNames = state.game.map.areas.map((a) => a.name).filter((n) => n.length > 3)
  for (const sentence of text.split(/(?<=[.;!?])\s+/)) {
    if (!CONTROL.test(sentence)) continue
    const other = areaNames.filter((a) => sentence.includes(a) && !usedText.includes(a))
    if (other.length) problems.push(`It may change who holds ${other.join(', ')}: “${sentence.slice(0, 120)}”.`)
  }
  if (setup.narrator.kind === 'named' && setup.narrator.id) {
    const name = subjectName(state, setup.narrator.id)
    if (!text.includes(name.split(/\s+/)[0])) problems.push(`The narrator was to be ${name}, whom the story never names.`)
  }
  const given = new Set(brief.items)
  const refs = [...new Set((Array.isArray(data.references) ? data.references : []).filter((x): x is string => typeof x === 'string'))]
  for (const r of refs) if (!given.has(r)) problems.push(`${r} was not in the material; dropped.`)
  const teller = (data.narrator && typeof data.narrator === 'object' ? data.narrator : {}) as Record<string, unknown>
  const liberties = (Array.isArray(data.liberties) ? data.liberties : []).map((x) => str(x, 300)).filter(Boolean).slice(0, 30)
  return {
    ok: true,
    problems,
    action: {
      type: 'CHRONICLE_STORY',
      playerId,
      event: setup.event,
      ...(setup.focus?.trim() ? { focus: setup.focus.trim().slice(0, 400) } : {}),
      style: setup.style,
      narrator: setup.narrator,
      ...(setup.roll ? { roll: setup.roll } : {}),
      title: str(data.title, 200) || 'Untitled',
      teller: { name: str(teller.name, 80) || null, who: str(teller.who, 300) },
      text,
      liberties,
      items: brief.items,
      references: refs.filter((x) => given.has(x)),
    },
  }
}

/** A story as plain Markdown (for reading or copying). */
export function storyText(s: { title: string; style: string; teller: { name: string | null; who: string }; text: string }): string {
  const style = styleById(s.style)
  return [`# ${s.title}`, '', `_${s.teller.name ? `${s.teller.name}: ` : ''}${s.teller.who}${style ? ` · in the manner of ${style.after}` : ''}_`, '', s.text].join('\n')
}
