// The chronicle in two passes (Lior, 8 Dec 2026): first the annals, then the
// story.
//
//   1. The annals brief (chronicle.ts chronicleExport with `pass: 'annals'`)
//      carries the game record as before, and asks only for annals: the
//      record turned into plain historical fact, turn by turn, with every
//      "gamey" element replaced by what it stood for (the guide's "From the
//      game record to the annals"), readable by someone who doesn't know the
//      game. The reply is kept by CHRONICLE_ANNALS (GameData.chronicleAnnals).
//   2. The story brief (chronicle.ts storyExport) carries those annals as the
//      ONLY source of what happened, with the notebook, the identities and
//      the story so far, but no game record at all, so nothing gamey can leak
//      into the story. Its reply is a chapter as before (CHRONICLE), covering
//      the same events as its annals.
//
// A chapter and its annals are matched by `coversThroughEvent`. Annals newer
// than the last chapter are "pending": the story is written next, from the
// latest of them. Chapters written in one pass (before this, or by the
// server's automatic chapters, chronicleAI.ts) have no annals and stay as
// they are.
//
// Pure — no React, no I/O; part of the rules graph through chronicle.ts.

import { eventNumbers, jsonBlocks, MAX_CHAPTER, sanitizeAnnalsEntries } from './chronicleReply.ts'
import type { GameState } from './rules.ts'
import type { ChronicleAnnals, ChronicleAnnalsEntry, ChronicleEntry } from './types.ts'

/** The annals the story is written from next: the latest ones covering events after the last chapter, or null. */
export function pendingAnnals(state: GameState): ChronicleAnnals | null {
  const g = state.game
  const prev = g.chronicleEntries[g.chronicleEntries.length - 1]?.coversThroughEvent ?? 0
  const latest = g.chronicleAnnals?.at(-1)
  return latest && latest.coversThroughEvent > prev ? latest : null
}

/** A chapter's annals: the latest kept for the same events, or null (a chapter written in one pass). */
export function annalsOf(state: GameState, chapter: ChronicleEntry): ChronicleAnnals | null {
  return [...(state.game.chronicleAnnals ?? [])].reverse().find((a) => a.coversThroughEvent === chapter.coversThroughEvent) ?? null
}

/** Annals as Markdown: an entry per turn, headed by its turn, year and events. */
export function annalsMarkdown(a: ChronicleAnnals): string {
  return a.entries.map((e) => `### Turn ${e.turn || '?'}${e.year ? `, ${e.year}` : ''}${e.events.length ? ` (events ${e.events.map((n) => `#${n}`).join(', ')})` : ''}\n\n${e.text}`).join('\n\n')
}

export const ANNALS_REPLY_EXAMPLE = `\`\`\`json
{
  "title": "The Years of the Two Rivers",
  "annals": [
    { "turn": 2, "year": "c. 1780 BC", "events": [18, 19, 20, 21, 22, 23], "text": "The annals of this turn, in Markdown." }
  ],
  "notebook": "The whole updated notebook (Markdown), not only the changes."
}
\`\`\``

/** What the annals brief asks for (pass 1). `through` is the last event they cover. */
export function annalsInstructions(through: number): string[] {
  return [
    'You are the annalist of this world. **This is the first of two passes.** Turn everything below “What happened since” into **annals**: the game record told as plain historical fact, turn by turn, as a historian’s annals would record it. Follow the guide’s “From the game record to the annals”, “Telling a battle” and “Numbers from proportions”: every counter, card, round, bonus, level, action and point becomes what it stood for in the world, with real numbers kept in proportion. The test: **someone who has never seen the game reads them as history**, and they make full sense.',
    '',
    'Don’t write scenes, dialogue or personal stories yet. The story is the second pass, and it will be written **from these annals alone** (it never sees the game record), so everything it needs must be here: who did what, where, with how many, why (from the peoples’ identities, the rulers’ notes, the table talk and the moves taken back, turned into motives, councils and doubts), what it cost, and what followed. Leave nothing out: every empire’s doings each turn, quiet ones too, every battle in full, every rise and fall, every harvest of renown.',
    '',
    '## How to reply',
    '',
    'Reply with one JSON object in exactly this shape, in a ```json block, and nothing else, so the Chronicle tab can keep the annals and the notebook:',
    '',
    ANNALS_REPLY_EXAMPLE,
    '',
    '- One entry per game turn, in order. Give each its `turn`, its in-world `year` (keep the notebook’s Calendar), the numbers of the events it tells (`events`, #N below), and its `text`: dense, factual, past-tense prose, no game words.',
    '- Link people, peoples, places and things to their ids as Markdown, `[Name](id)`, with the ids this brief uses; anyone new gets a `char:<slug>` id, linked on first mention and given a notebook line.',
    '- `notebook` is the **whole** notebook (it replaces the old one): keep the Calendar, each people’s scale (men per force in each age), the places and the named events up to date.',
    `- The annals cover events up to #${through}.`,
  ]
}

/** What the story brief asks for (pass 2), before the chapter's reply shape. */
export function storyInstructions(a: ChronicleAnnals): string[] {
  return [
    'You are the chronicler of this world. **This is the second of two passes: the story.** The annals below (“The annals to tell”), written in the first pass, are your **only source** of what happened. Tell them as the next chapter of the chronicle, as the guide asks: the page from history, the political layer, a story for every empire, the people who decided. Don’t add events, change outcomes, places or numbers, or contradict the annals; invent only what the annals leave open (the people, their words and doubts, the texture of places). There is no game record in this pass, and the chapter must never read as a game.',
    '',
    `Anchor each scene to the events of the annals it tells (#N, as the annals give them). The chapter covers the same events as the annals: up to #${a.coversThroughEvent}.`,
  ]
}

export interface ParsedAnnalsReply {
  /** Whether the reply is annals (a JSON object with an `annals` list); false for anything else (a chapter, free text). */
  isAnnals: boolean
  title: string
  entries: ChronicleAnnalsEntry[]
  notebook: string | null
  /** Nothing can be kept as it stands. */
  errors: string[]
  /** Warnings: kept anyway. */
  problems: string[]
}

/** Read an annals reply (pass 1): one JSON object, fenced or bare, with an `annals` list. Lenient like the chapter reply. */
export function parseAnnalsReply(reply: string): ParsedAnnalsReply {
  const none: ParsedAnnalsReply = { isAnnals: false, title: '', entries: [], notebook: null, errors: [], problems: [] }
  for (const block of jsonBlocks(reply)) {
    let o: unknown
    try {
      o = JSON.parse(block.body)
    } catch {
      continue
    }
    if (!o || typeof o !== 'object' || Array.isArray(o)) continue
    const r = o as Record<string, unknown>
    const list = r.annals ?? r.entries
    if (!Array.isArray(list)) continue
    const problems: string[] = []
    list.forEach((x, i) => {
      const e = (x ?? {}) as Record<string, unknown>
      if (typeof e.text !== 'string' || !e.text.trim()) problems.push(`entry ${i + 1}: no \`text\`; skipped.`)
      else if (eventNumbers(e.events).bad.length) problems.push(`entry ${i + 1}: some \`events\` aren’t event numbers; ignored.`)
    })
    const entries = sanitizeAnnalsEntries(list)
    const errors: string[] = []
    if (!entries.length) errors.push('the annals have no entries with text.')
    const size = entries.reduce((n, e) => n + e.text.length, 0)
    if (size > MAX_CHAPTER) errors.push(`the annals are too long (${size} characters; at most ${MAX_CHAPTER}).`)
    const notebook = typeof r.notebook === 'string' && r.notebook.trim() ? r.notebook.trim() : null
    return { isAnnals: true, title: typeof r.title === 'string' ? r.title.trim().slice(0, 200) : '', entries, notebook, errors, problems }
  }
  return none
}
