// The chronicle: the history of the world and the political and personal
// stories that emerge from a game, written by Claude (or a player) chapter by
// chapter. It never affects the rules.
//
// What the game keeps (GameData):
//   - `chronicle`         structured events the engine records as they happen
//                         (an empire rises, a battle, a city founded, a leader
//                         dies, a harvest...), each numbered (`seq`);
//   - `chronicleEntries`  the chapters written so far — persistent for the
//                         whole game, each saying which event it covers up to;
//   - `journal`           notes the players write for the narrative: strategy
//                         deliberations, speeches, in-character letters.
//                         Private ones stay hidden from the others until the game ends.
//
//   - `chronicleNotebook` the game's notebook: cast (which leader is which
//                         character), places, objects, nicknames, how each
//                         empire keeps its records, threads, table preferences.
//
// To write the next chapter, `chronicleExport` builds one Markdown document
// in layers (see its doc comment): the instructions and the JSON reply shape,
// the world pack (chronicleWorldPack.ts: the chronicler's standing
// instructions, cards, units, leaders, artefacts, map) — whole, or only what
// is new since the last chapter (chronicleRelevance.ts), the notebook, the
// story so far (chapter summaries, the last chapters in full, the latest
// scenes of whoever the new record touches), every event since the last
// chapter and the full record of play behind them (chronicleFeed.ts, rebuilt
// by replay), the journal notes since then, the moves players took back
// (undos say a lot about what players feared), the table chat, and a snapshot
// of the world. Paste it to Claude, then post its reply back with the
// CHRONICLE action (the "Chronicle" tab in the game view does both;
// `parseChronicleReply`, chronicleReply.ts, reads the reply: the chapter's
// tagged scenes and summary, and the updated notebook).
//
// Pure — no React, no I/O — so the platform's "Copy chronicle export" can call
// it through `GameDefinition.chronicle`.

import { resolveHistory, type ChronicleChatLine, type LoggedAction } from '@game-platform/sdk'
import { listEntities } from './chronicleEntities.ts'
import { feedNames, narrativeFeed, recordsForViewer, recordsSince, renderBattle, renderBattleSequels, renderFeedJsonl, type FeedRecord, type NarrativeFeed } from './chronicleFeed.ts'
import { annalsLedger, annalsMarkdown, storyAnnals, storyInstructions } from './chronicleAnnals.ts'
import { fortuneLines } from './chronicleFortunes.ts'
import { annalWeight, closingsFor } from './chronicleReadings.ts'
import { CHRONICLE_GUIDE, NOTEBOOK_TEMPLATE } from './chronicleGuide.ts'
import { segmentsByEntity, type SegmentRef } from './chronicleIndex.ts'
import { NOTEBOOK_HEADING } from './chronicleReply.ts'
import { planOccasion } from './notePlan.ts'
import { referenceDelta } from './chronicleRelevance.ts'
import { standingsNow, turnByTurn } from './chronicleTurns.ts'
import { worldPack, worldPackEntries } from './chronicleWorldPack.ts'
import { cardById } from './data/cards/index.ts'
import { ageOf } from './data/progress.ts'
import { identitySection } from './chronicleIdentities.ts'
import type { GameState } from './rules.ts'
import type { ChronicleEvent, GameAction, GameData, JournalNote } from './types.ts'

export type ChatLine = ChronicleChatLine

export interface ChronicleDigest {
  title: string
  turn: number
  notebook: string
  previousChapters: GameData['chronicleEntries']
  /** Events after the last chapter. */
  newEvents: ChronicleEvent[]
  /** Journal notes written since the last chapter (all notes when there is none). */
  notes: JournalNote[]
  /** Moves made and then taken back, oldest first. */
  undone: string[]
  world: string[]
  /** The event number the next chapter will cover up to. */
  coversThroughEvent: number
}

function name(state: GameState, id: string): string {
  return state.players.find((p) => p.id === id)?.displayName ?? id
}

function describeUndone(state: GameState, entry: LoggedAction): string {
  const a = entry.action as GameAction
  const who = name(state, a.playerId)
  const g = state.game
  switch (a.type) {
    case 'MOVE':
      return `${who} moved units toward ${g.map.areas.find((x) => x.id === a.path[a.path.length - 1])?.name ?? a.path[a.path.length - 1]}, then thought better of it`
    case 'MOVES':
      if (!a.moves.length) return `${who} played ${(a.events ?? []).map((x) => cardById(x.cardId).event.name).join(' and ')}, then thought better of it`
      return `${who} moved ${a.moves.length === 1 ? 'a stack' : `${a.moves.length} stacks`}, then thought better of it`
    case 'START_EMPIRE':
      return `${who} began to raise the ${cardById(a.cardId).empire.name}, then changed their mind`
    case 'PLAY_ARTEFACT':
      return `${who} played ${cardById(a.cardId).artefact} on ${g.empires[a.empireId]?.name ?? 'an empire'}, then took it back`
    case 'TRADE_WITH':
      return `${who} proposed trade with ${a.partner === 'deck' ? 'the deck' : g.empires[a.partner]?.name ?? 'an empire'}, then withdrew`
    case 'NOTE':
    case 'STANCE':
    case 'CHRONICLE':
    case 'NOTEBOOK':
    case 'CHRONICLE_ARTICLE':
    case 'CHRONICLE_IMAGE':
    case 'CHRONICLE_ANNALS':
    case 'CHRONICLE_ARCS':
    case 'CHRONICLE_SOURCES':
    case 'CHRONICLE_SOURCES_DELETE':
    case 'CHRONICLE_PODCAST':
    case 'CHRONICLE_PODCAST_DELETE':
    case 'CHRONICLE_STORY':
    case 'CHRONICLE_STORY_DELETE':
      return `${who} withdrew something they had written`
    case 'CHRONICLE_CLEAR':
      const only = (entry.action as { only?: string }).only
      return only === 'chapters' ? `${who} cleared the chapters, then took it back` : only === 'annals' ? `${who} cleared the annals, then took it back` : `${who} cleared the chronicle, then took it back`
    case 'CHRONICLE_SETTINGS':
      return `${who} changed the chronicle’s settings, then took it back`
    default:
      return `${who}: ${a.type.toLowerCase().replace(/_/g, ' ')} (taken back, turn ${entry.turn})`
  }
}

/** Gameplay entries that are no longer in effect because they were undone. */
export function undoneEntries(history: LoggedAction[]): LoggedAction[] {
  const effective = new Set(resolveHistory(history).effective)
  return history.filter((e) => !effective.has(e) && !['UNDO_ACTION', 'REDO_ACTION', 'SET_ADMIN_MODE', 'CHANGE_RULES'].includes(e.action.type))
}

function world(state: GameState): string[] {
  const g = state.game
  const area = (id: string | null) => (id ? g.map.areas.find((a) => a.id === id)?.name ?? id : 'none')
  const lines: string[] = []
  for (const p of state.turnOrder) {
    const pd = g.players[p]
    lines.push(`- ${name(state, p)} (${pd.colour ?? 'no colour'}), glory ${pd.glory < 0 ? 'secret' : pd.glory}`)
    for (const e of Object.values(g.empires).filter((x) => x.owner === p)) {
      const held = Object.entries(g.areas).filter(([, a]) => a.heldBy === e.id).map(([id]) => area(id))
      const leaders = Object.values(g.leaders).filter((l) => l.empireId === e.id).map((l) => `${l.name} [${l.id}] in ${area(l.area)}`)
      lines.push(`  - the ${e.name}: level ${e.level} (age ${ageOf(e.level)}), money ${e.money}, capital ${area(e.capital)}, printed Leader number ${cardById(e.cardId).empire.leaders}, ${held.length} areas (${held.join(', ')})${e.cardArtefacts.length ? `, artefacts: ${e.cardArtefacts.join(', ')}` : ''}${leaders.length ? `, leaders: ${leaders.join('; ')}` : ''}`)
    }
  }
  if (g.fallen.length) lines.push(`- Fallen empires: ${g.fallen.map((e) => e.name).join(', ')}`)
  return lines
}

/** `through`: the chapter stops at this event (a backlog written chapter by chapter); the latest event otherwise. */
export function chronicleDigest(state: GameState, through?: number): ChronicleDigest {
  const g = state.game
  const last = g.chronicleEntries[g.chronicleEntries.length - 1]
  const from = last?.coversThroughEvent ?? 0
  const lastTurn = last?.turn ?? 0
  const end = through ?? g.chronicle[g.chronicle.length - 1]?.seq ?? 0
  const endTurn = through === undefined ? Number.POSITIVE_INFINITY : (g.chronicle.find((e) => e.seq === through)?.turn ?? Number.POSITIVE_INFINITY)
  return {
    title: '7 Ages',
    turn: g.turn,
    notebook: g.chronicleNotebook ?? NOTEBOOK_TEMPLATE,
    previousChapters: g.chronicleEntries,
    newEvents: g.chronicle.filter((e) => e.seq > from && e.seq <= end),
    notes: g.journal.filter((n) => (!last || n.turn >= lastTurn) && n.turn <= endTurn),
    undone: undoneEntries(state.actionHistory).filter((e) => (!last || e.turn >= lastTurn) && e.turn <= endTurn).map((e) => describeUndone(state, e)),
    world: world(state),
    coversThroughEvent: end,
  }
}

export interface ChronicleExportExtras {
  /** The room's chat, oldest first. */
  chat?: ChatLine[]
  /**
   * 'inline' (default): the whole world pack goes in. 'omit': the reader has
   * it separately — only its key is named. 'delta' (the Chronicle tab): only
   * the reference entries new since the last chapter go in, in full, and the
   * ones given before are listed by id (chronicleRelevance.ts). 'relevant':
   * the whole reference so far, in full — for a new Claude chat.
   */
  worldPack?: 'inline' | 'omit' | 'delta' | 'relevant'
  /** The narrative feed, when the caller has it already (it is rebuilt by replay otherwise; a view keeps a feedBuilder). */
  feed?: NarrativeFeed
  /**
   * Stop the chapter at this event: a backlog of several rounds is written
   * one chapter per round (chronicleAI.ts chapterRequest), so no single
   * request has to tell them all. The record, notes and moves taken back stop
   * at its turn; the world and standings still show the board now.
   */
  through?: number
  /**
   * Who the brief is for. Kept for callers; the brief no longer depends on
   * it: every note goes in, private ones marked, because players who use the
   * chronicle aren't playing competitively (Lior, 7 Dec 2026: hidden
   * information is not a concern; competitive groups turn the feature off).
   */
  viewer?: string | null
}

/** How many of the latest chapters go in whole; earlier ones go in as their summaries. */
const FULL_CHAPTERS = 2
/** Per entity in the new record: its latest scenes from earlier chapters. */
const SCENES_PER_ENTITY = 2
/** At most this many earlier scenes in all. */
const MAX_EARLIER_SCENES = 40

const REPLY_EXAMPLE = `\`\`\`json
{
  "title": "The Year of Holding On",
  "summary": "Three to six sentences: what happened in this chapter and which threads it leaves open.",
  "segments": [
    {
      "id": "c4-s1",
      "anchor": { "turn": 5, "age": 2, "events": [57, 58] },
      "dateline": "c. 1240 BC, Mtskheta",
      "entities": ["empire:e5", "leader:l23", "area:rome", "char:aelia-the-scribe", "thread:the-succession"],
      "text": "The scene itself, in Markdown."
    }
  ],
  "notebook": "The whole updated notebook (Markdown), not only the changes.",
  "imagePrompts": ["Optional: a prompt for an illustration of this chapter."]
}
\`\`\``

/** How to reply with a chapter: its JSON shape and the rules for segments and ids (the one-pass brief and the story brief). */
function chapterReplyInstructions(nextChapter: number): string[] {
  return [
    '## How to reply',
    '',
    'Reply with one JSON object in exactly this shape, in a ```json block, and nothing else, so the Chronicle tab can store the chapter, its scenes and the notebook:',
    '',
    REPLY_EXAMPLE,
    '',
    `- Cut the chapter into **segments** (scenes), in reading order. Give each an \`id\` (\`c${nextChapter}-s1\`, \`c${nextChapter}-s2\`...), an \`anchor\` in game time — the turn, the age, and the numbers of the events it narrates (#N below) — and the \`entities\` it is about, by the ids this export uses (\`empire:\`, \`leader:\`, \`area:\`, \`artefact:\`, \`card:\`, \`player:\`, and your \`char:\` and \`thread:\` ids). In the text, you may link a name to its id as Markdown, \`[Tamar](leader:l7)\`. The anchor orders the scenes; the \`dateline\` is in-world flavour and optional. Put the empire whose perspective the scene takes **first** among its \`empire:\` tags: that is how the game counts whose turn in the light it was (“Standings now”).`,
    '- The shape is strict: `title`, `summary`, `segments`, `notebook` and `imagePrompts` at the top level (no wrapping object); `anchor.events` a list of event numbers; `notebook` the **whole** notebook as one Markdown string (it replaces the old one); `imagePrompts` a list of strings.',
    '- Anything new you bring in gets an id (lower case, dashes): a character, place or object `char:<slug>`; a story thread, motif or world-wide theme that runs across scenes (a feud, a succession, an omen) `thread:<slug>`. On its first mention link it in the text as `[Name](char:slug)`, give it a notebook line that contains the id, tag every scene it appears in, and reuse the same id ever after.',
    '- Every id you link in the text (`[Name](id)`) is also in that scene’s `entities`, and every `char:` or `thread:` id you use has a line in the notebook. The Chronicle tab checks this and asks for a fix before storing.',
    '- The `summary` is what later exports send instead of the whole chapter: make it enough to remember the chapter by.',
    `- If you can't produce JSON, reply in free text: the chapter with its title on the first line as \`# Title\`, then a line \`${NOTEBOOK_HEADING}\` followed by the whole updated notebook.`,
    '',
  ]
}

/**
 * The Markdown document to give Claude for the next chapter, in layers, the
 * most stable first so a cache covers as much as possible: the instructions
 * and the reply shape; the world pack (chronicleWorldPack.ts — whole, or just
 * its key when the reader has it, or the reference new since the last chapter); the notebook; the story so far (each
 * earlier chapter's summary, its whole text when it has none); the last
 * chapters in full; the latest earlier scenes of everyone and everything the
 * new record touches; the new headline events and the full record since the
 * last chapter (chronicleFeed.ts, JSON lines); the rulers' notes; the moves
 * taken back; the table talk; the world now and the ids in play. Every
 * note goes in, private ones marked (`extras.viewer`).
 * Deterministic: the same state and extras give the same text.
 */
export function chronicleExport(state: GameState, extras: ChronicleExportExtras = {}): string {
  const d = chronicleDigest(state, extras.through)
  const g = state.game
  const feed = extras.feed ?? narrativeFeed(state)
  const endTurn = extras.through === undefined ? Number.POSITIVE_INFINITY : (g.chronicle.find((e) => e.seq === extras.through)?.turn ?? Number.POSITIVE_INFINITY)
  const laterEvents = g.chronicle.filter((e) => e.seq > d.coversThroughEvent).length
  const nextChapter = (g.chronicleEntries[g.chronicleEntries.length - 1]?.seq ?? 0) + 1
  const out: string[] = []
  out.push(`# 7 Ages — chronicle export (turn ${d.turn})`)
  out.push('')
  out.push('You are the chronicler of this world. Write the next chapter of its history, covering everything below “What happened since”: the rise and fall of empires, and the political and personal stories behind them. Build on the earlier chapters and the notebook: keep their names, voices and running threads, and pick up what they left unresolved. Use the players’ chat, their notes and the moves they took back as the inner life of the world’s rulers (a move taken back is a decision almost made). Don’t contradict the events.')
  out.push('')
  out.push(...chapterReplyInstructions(nextChapter))
  out.push(`The chapter covers events up to #${d.coversThroughEvent}.`)
  if (laterEvents) {
    out.push('')
    out.push(`**This chapter covers turn ${endTurn} only.** The game has moved on since (${laterEvents} later events), and those turns get chapters of their own, written next. Tell this turn as if its future were still open: “The world now” and the standings below show the board after the later turns, for orientation only; don’t narrate anything after event #${d.coversThroughEvent}.`)
  }
  out.push('')
  const pack = worldPack(state)
  if (extras.worldPack === 'delta' || extras.worldPack === 'relevant') {
    const found = referenceDelta(state, feed)
    const delta = extras.worldPack === 'relevant' ? { ...found, given: [], fresh: found.now } : found
    out.push('# Reference')
    out.push('')
    out.push(`The reference given so far and the new entries below are all you need: the parts of the world pack \`${pack.key}\` (the chronicler’s instructions, how to read the record, cards, units, leaders, artefacts, map areas) that the game has brought into play. If you need a card, area, unit or artefact that isn’t given, ask for it by id (\`card:12\`, \`area:rome\`) instead of guessing.`)
    out.push('')
    if (delta.given.length) {
      out.push(`_Given with earlier chapters (${delta.given.length} entries, assumed known): ${delta.given.map((id) => `\`${id}\``).join(', ')}. If you don’t have them, ask for “the reference so far”._`)
      out.push('')
    }
    out.push(delta.given.length ? '## New reference since the last chapter' : '## The reference so far')
    out.push('')
    out.push(delta.fresh.length ? worldPackEntries(state, delta.fresh) : '_Nothing new since the last chapter._')
  } else if (extras.worldPack === 'omit') {
    out.push('# The world pack')
    out.push('')
    out.push(`_Given separately: the rules and cards pack \`${pack.key}\` (the chronicler’s instructions, how to read the record, the cards, units, leaders, artefacts and map), attached once to this project or chat. If you don’t have that pack, or its key differs, ask for it before writing._`)
  } else {
    out.push(pack.markdown.trimEnd())
  }
  out.push('')
  out.push('# This game')
  out.push('')
  out.push('## The notebook')
  out.push(d.notebook)
  out.push('')
  out.push(...identitySection(state))
  const chapters = d.previousChapters
  const full = chapters.slice(Math.max(0, chapters.length - FULL_CHAPTERS))
  const older = chapters.slice(0, chapters.length - full.length)
  out.push('## The story so far')
  if (!chapters.length) out.push('_Nothing has been written yet: this is the first chapter._')
  for (const c of older) {
    out.push(`### ${c.title} (chapter ${c.seq}, turn ${c.turn}${c.summary ? ', summary' : ''})`)
    out.push(c.summary ?? c.text)
    out.push('')
  }
  if (full.length) {
    out.push('')
    out.push('## The last chapters, in full')
    for (const c of full) {
      out.push(`### ${c.title} (chapter ${c.seq}, turn ${c.turn})`)
      out.push(c.text)
      out.push('')
    }
  }
  // Every private note goes in, its text too, marked private (see `viewer`).
  const since = feed.problem && !feed.records.length ? [] : recordsForViewer(recordsSince(feed, chapters[chapters.length - 1]?.coversThroughEvent ?? 0), null, true).filter((r) => r.turn <= endTurn)
  const earlier = earlierScenes(chapters.filter((c) => !full.includes(c)), since)
  if (earlier.length) {
    out.push('## Earlier scenes of who and what appears now')
    out.push('_The latest scenes, from older chapters, of the people, places and things the new record touches._')
    for (const { ref, about } of earlier) {
      const s = ref.segment
      out.push(`### ${s.id} (chapter ${ref.chapter}, turn ${s.anchor.turn}${s.dateline ? `, “${s.dateline}”` : ''}) — ${about.join(', ')}`)
      out.push(s.text)
      out.push('')
    }
  }
  out.push('## What happened since')
  if (!d.newEvents.length) out.push('_No new events._')
  for (const e of d.newEvents) out.push(`- #${e.seq} (turn ${e.turn}, ${e.when}) ${e.text}`)
  out.push('')
  out.push('## The full record since the last chapter')
  if (feed.problem) out.push(`_The record is incomplete here: ${feed.problem}_`)
  if (since.length) {
    out.push('_One JSON object per logged action, as described in the world pack._')
    out.push('```jsonl')
    out.push(renderFeedJsonl(since))
    out.push('```')
  } else if (!feed.problem) {
    out.push('_Nothing has been played since._')
  }
  out.push('')
  const battles = since.filter((r) => !r.takenBack).flatMap((r) => r.battles ?? [])
  if (battles.length) {
    const names = feedNames(state, feed)
    out.push('## Battles, round by round')
    out.push('_Every battle since the last chapter, in full: the two armies unit by unit (front/support strength), each round’s cards and how lucky they were, the front line and support with what each counted for, every bonus (terrain, fort, city, river, invasion, age, elites, conflict disorder), who was held back, the margin, what the round turned on, what was lost, and what came of it. Material for the page from history (see the guide’s “Telling a battle”)._')
    for (const b of battles) out.push(...renderBattle(b, names))
    out.push('')
  }
  const sequels = since.length ? renderBattleSequels(feed.records, since, feedNames(state, feed)) : []
  if (sequels.length) {
    out.push('## Earlier battles, continued')
    out.push('_Battles told in earlier chapters, and what has happened since to their place and people. The annals carry a battle on: what became of the field, the survivors and the dead, how each side remembers it (see the guide’s “After the battle”)._')
    out.push(...sequels)
    out.push('')
  }
  out.push(...turnByTurn(state, feed, since))
  const notes = d.notes
  if (notes.length) {
    out.push('## The rulers’ notes')
    for (const n of notes) {
      const empire = n.empireId ? g.empires[n.empireId]?.name ?? g.fallen.find((f) => f.id === n.empireId)?.name : null
      out.push(`- ${name(state, n.author)}${empire ? ` (as the ${empire}${planOccasion(n)})` : ''}${n.private ? ' [private]' : ''}, turn ${n.turn}: ${n.text}`)
    }
    out.push('')
  }
  if (d.undone.length) {
    out.push('## Moves taken back')
    for (const u of d.undone) out.push(`- ${u}`)
    out.push('')
  }
  if (extras.chat?.length) {
    out.push('## Table talk')
    for (const c of extras.chat) out.push(`- [${c.at}] ${c.author}: ${c.text}`)
    out.push('')
  }
  out.push(...standingsNow(state, feed, chapters))
  out.push('## The world now')
  out.push(...d.world)
  out.push('')
  out.push('## Ids in play')
  out.push(extras.worldPack === 'delta' || extras.worldPack === 'relevant' ? '_Areas, cards and artefacts are in the reference (ask for any other by id)._' : '_Areas, cards and artefacts are listed in the world pack._')
  for (const e of listEntities(state, feed.leaders).filter((x) => x.kind === 'player' || x.kind === 'empire' || x.kind === 'leader' || x.kind === 'char')) {
    out.push(`- \`${e.id}\` ${e.name}${e.note ? ` (${e.note})` : ''}`)
  }
  return out.join('\n')
}

/**
 * The story brief: the second of two passes (chronicleAnnals.ts). The annal
 * entries after the last chapter are the only source of what happened; there
 * is no game record, battle report, turn-by-turn or table talk, so nothing
 * gamey can leak into the chapter. With the annals' ledger, the notebook, the
 * identities (the why), the rulers' notes for those turns, the chapter's
 * reply shape and the ids in play. `full` (a new Claude chat) adds the
 * chronicler's guide and the story so far. Null when no annals are waiting.
 */
export function storyExport(state: GameState, options: { full?: boolean; oneTurn?: boolean } = {}): string | null {
  const { entries, through } = storyAnnals(state, { oneTurn: options.oneTurn })
  if (!entries.length) return null
  const g = state.game
  const chapters = g.chronicleEntries
  const nextChapter = (chapters[chapters.length - 1]?.seq ?? 0) + 1
  const firstTurn = entries[0].turn
  const lastTurn = entries[entries.length - 1].turn
  const out: string[] = []
  out.push(`# 7 Ages — the story, chapter ${nextChapter}`)
  out.push('')
  out.push(...storyInstructions(through))
  out.push('')
  out.push(...chapterReplyInstructions(nextChapter))
  if (options.full) {
    out.push('# The chronicler’s guide')
    out.push('')
    out.push(CHRONICLE_GUIDE.trimEnd())
    out.push('')
  }
  out.push('# This game')
  out.push('')
  out.push('## The notebook')
  out.push(g.chronicleNotebook ?? NOTEBOOK_TEMPLATE)
  out.push('')
  out.push(...identitySection(state))
  const fortunes = fortuneLines(state, firstTurn, lastTurn, (id) => g.empires[id]?.name ?? g.fallen.find((e) => e.id === id)?.name ?? id)
  if (fortunes.length) {
    out.push('## How the peoples fared')
    out.push('_The engine’s reading of each harvest (what each people prizes is its core, above): more or less of what it prizes (story points: read backwards from them, as historians do, so earlier building becomes the preparations), which of the four stories it is living, its standing moving while it stayed the same, and new or lost sources of renown (together, its arc). Renown sees peoples through much later eyes, as world history weighs them: where the annals show no direct link, tell it from that later vantage. Never in game words._')
    out.push(...fortunes)
    out.push('')
  }
  if (options.full) {
    const full = chapters.slice(Math.max(0, chapters.length - FULL_CHAPTERS))
    out.push('## The story so far')
    if (!chapters.length) out.push('_Nothing has been written yet: this is the first chapter._')
    for (const c of chapters.slice(0, chapters.length - full.length)) {
      out.push(`### ${c.title} (chapter ${c.seq}, turn ${c.turn}${c.summary ? ', summary' : ''})`)
      out.push(c.summary ?? c.text)
      out.push('')
    }
    for (const c of full) {
      out.push(`### ${c.title} (chapter ${c.seq}, turn ${c.turn})`)
      out.push(c.text)
      out.push('')
    }
  } else if (chapters.length) {
    const last = chapters[chapters.length - 1]
    out.push('## The last chapter')
    out.push(`### ${last.title} (chapter ${last.seq})`)
    out.push(last.summary ?? last.text)
    out.push('')
  }
  out.push('## The annals’ ledger')
  out.push('_The calendar, names, translations, origins, contests, threads and links the annals keep: the story keeps them too._')
  out.push(annalsLedger(state))
  out.push('')
  out.push('## The annals to tell')
  out.push(annalsMarkdown(entries, (a) => annalWeight(state, a)))
  out.push('')
  const peoples = [...new Set(entries.flatMap((a) => a.entities.filter((id) => id.startsWith('empire:')).map((id) => id.slice(7))))]
  const closings = closingsFor(state.gameId, nextChapter, peoples, g.chronicleNotebook ?? '')
  if (closings.size) {
    out.push('## How each story ends')
    out.push('_Rolled by the engine for this chapter, away from the closings the notebook recorded recently._')
    for (const [e, c] of closings) out.push(`- the ${g.empires[e]?.name ?? g.fallen.find((f) => f.id === e)?.name ?? e} (\`empire:${e}\`): ${c}`)
  }
  out.push('')
  const notes = g.journal.filter((n) => n.turn >= firstTurn && n.turn <= lastTurn)
  if (notes.length) {
    out.push('## The rulers’ notes')
    out.push('_What the rulers wrote down in those years: the first source of their motives._')
    for (const n of notes) {
      const empire = n.empireId ? g.empires[n.empireId]?.name ?? g.fallen.find((f) => f.id === n.empireId)?.name : null
      out.push(`- ${name(state, n.author)}${empire ? ` (as the ${empire}${planOccasion(n)})` : ''}${n.private ? ' [private]' : ''}: ${n.text}`)
    }
    out.push('')
  }
  out.push('## Ids in play')
  out.push('_The ids the annals link, and every player, empire and leader._')
  for (const e of listEntities(state).filter((x) => x.kind === 'player' || x.kind === 'empire' || x.kind === 'leader' || x.kind === 'char')) {
    out.push(`- \`${e.id}\` ${e.name}${e.note ? ` (${e.note})` : ''}`)
  }
  return out.join('\n')
}

/** For each entity the new records touch, its latest scenes in `chapters`, newest entities' scenes first; each scene once. */
function earlierScenes(chapters: GameData['chronicleEntries'], since: FeedRecord[]): { ref: SegmentRef; about: string[] }[] {
  if (!chapters.length || !since.length) return []
  const byEntity = segmentsByEntity(chapters)
  const wanted: string[] = []
  for (const r of since) if (!r.takenBack) for (const id of r.entities) if (!wanted.includes(id) && byEntity.has(id)) wanted.push(id)
  const picked = new Map<string, { ref: SegmentRef; about: string[] }>()
  for (const id of wanted) {
    for (const ref of (byEntity.get(id) ?? []).slice(-SCENES_PER_ENTITY)) {
      const key = `${ref.chapter}:${ref.index}`
      const hit = picked.get(key)
      if (hit) {
        if (!hit.about.includes(id)) hit.about.push(id)
      } else if (picked.size < MAX_EARLIER_SCENES) {
        picked.set(key, { ref, about: [id] })
      }
    }
  }
  return [...picked.values()].sort((a, b) => a.ref.chapter - b.ref.chapter || a.ref.index - b.ref.index)
}

export { NOTEBOOK_HEADING, splitChronicleReply, parseChronicleReply, fixRequest } from './chronicleReply.ts'
