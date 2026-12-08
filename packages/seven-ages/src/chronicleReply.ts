// A chapter as structured data: what Claude is asked to return (one JSON
// object, fenced in ```json or bare), and how it is read back.
//
//   { "title": "...", "summary": "...",
//     "segments": [ { "id": "c3-s1",
//                     "anchor": { "turn": 4, "age": 2, "events": [57, 58] },
//                     "dateline": "c. 1240 BC, Mtskheta",
//                     "entities": ["empire:e5", "leader:l23", "char:aelia-the-scribe"],
//                     "text": "..." } ],
//     "notebook": "...the whole updated notebook...",
//     "imagePrompts": ["..."] }
//
// The anchor (turn, age, the event numbers the scene narrates) is what orders
// scenes in the follow views (chronicleIndex.ts); the dateline is in-world
// flavour only. Entity ids are checked against the game (chronicleEntities.ts):
// unknown ones are reported for the chronicler to fix, never fatal. A reply
// without JSON falls back to the free-text shape (splitChronicleReply).
//
// Reading is lenient, because a long reply drifts from the shape asked for:
// the JSON may be bare or fenced; title and summary may sit under a `chapter`
// object; the notebook may be the whole text (it replaces the old one) or
// `{ added, changed }` (appended to it); image prompts may be strings or
// `{ segment, prompt }`; event numbers may come as "57", "#57" or "6-10".
// What it can't use it says, with where (`segment c1-s4: ...`): `problems`
// are warnings, `errors` mean nothing can be stored as it stands.
//
// `sanitizeChapterParts` is what the CHRONICLE action stores: it only shapes
// and caps what it is given (AI text never affects the rules). Pure, no I/O:
// part of the rules graph through rules.ts.

import { entityExists, listEntities, type PastLeaders } from './chronicleEntities.ts'
import { canonicalId, entityLinks, inventedEntities, mentionsId } from './chronicleRegistry.ts'
import type { GameState } from './rules.ts'
import type { ChronicleAnnalsEntry, ChronicleSegment } from './types.ts'

export interface ChronicleChapter {
  title: string
  summary: string
  segments: ChronicleSegment[]
  notebook: string | null
  imagePrompts?: string[]
}

export interface ParsedChronicleReply {
  title: string
  /** The chapter's whole text (the segments joined, for a structured reply). */
  text: string
  notebook: string | null
  summary: string | null
  segments: ChronicleSegment[] | null
  imagePrompts: string[] | null
  /** True when the reply carried a usable JSON chapter. */
  structured: boolean
  /** Entity ids the reply used that the game doesn't know. */
  unknownEntities: string[]
  /** Warnings worth telling the chronicler (unknown ids, events out of range, parts skipped), each saying where. */
  problems: string[]
  /** Why nothing can be stored as it stands (JSON that doesn't parse, no scenes, too long). Empty when it can. */
  errors: string[]
  /**
   * What the chronicler should fix before the chapter is stored (it can be
   * stored anyway): ids linked in a scene's text but not in its \`entities\`,
   * new char:/thread: ids tagged but never introduced with a [Name](id) link,
   * and char:/thread: ids with no notebook line. `fixRequest` words them for Claude.
   */
  fixes: string[]
}

const MAX_SEGMENTS = 200
const MAX_TEXT = 60000
const MAX_ENTITIES = 60
/** The longest chapter the CHRONICLE action takes (its whole text, all scenes together). */
export const MAX_CHAPTER = 200000

const str = (x: unknown, max: number): string => (typeof x === 'string' ? x.trim().slice(0, max) : '')
const int = (x: unknown): number => {
  const n = typeof x === 'string' ? Number(x.trim().replace(/^#/, '')) : x
  return typeof n === 'number' && Number.isFinite(n) ? Math.trunc(n) : 0
}

/** Event numbers from a lenient list: numbers, "57", "#57", "6-10" (a range, at most 200 long). Anything else is dropped. */
export function eventNumbers(raw: unknown): { events: number[]; bad: unknown[] } {
  const events: number[] = []
  const bad: unknown[] = []
  for (const x of Array.isArray(raw) ? raw : raw === undefined || raw === null ? [] : [raw]) {
    const range = typeof x === 'string' ? /^\s*#?(\d+)\s*[-–]\s*#?(\d+)\s*$/.exec(x) : null
    if (range) {
      const [a, b] = [Number(range[1]), Number(range[2])]
      if (b >= a && b - a < 200) for (let n = a; n <= b; n++) events.push(n)
      else bad.push(x)
      continue
    }
    const n = int(x)
    if (n > 0) events.push(n)
    else bad.push(x)
  }
  return { events: [...new Set(events)], bad }
}

/** The annals' entries shaped and capped (what CHRONICLE_ANNALS stores, chronicleAnnals.ts): each needs its text; turn, year and events are kept when sound. */
export function sanitizeAnnalsEntries(raw: unknown): ChronicleAnnalsEntry[] {
  if (!Array.isArray(raw)) return []
  const out: ChronicleAnnalsEntry[] = []
  for (const x of raw.slice(0, 300)) {
    if (!x || typeof x !== 'object' || Array.isArray(x)) continue
    const r = x as Record<string, unknown>
    const text = str(r.text, MAX_TEXT)
    if (!text) continue
    const turn = int(r.turn)
    const year = str(r.year ?? r.date, 80)
    out.push({ turn: turn > 0 ? turn : 0, ...(year ? { year } : {}), events: eventNumbers(r.events).events.slice(0, 500), text })
  }
  return out
}

/** One segment shaped and capped; null when it has no text. `fallbackId` names it when it has no id. */
export function sanitizeSegment(raw: unknown, fallbackId: string): ChronicleSegment | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  const text = str(r.text, MAX_TEXT)
  if (!text) return null
  const anchor = (r.anchor && typeof r.anchor === 'object' ? r.anchor : {}) as Record<string, unknown>
  const events = eventNumbers(anchor.events).events.slice(0, 500)
  const entities = Array.isArray(r.entities) ? [...new Set(r.entities.filter((x): x is string => typeof x === 'string').map((x) => canonicalId(x).slice(0, 120)).filter(Boolean))].slice(0, MAX_ENTITIES) : []
  const dateline = str(r.dateline, 300)
  return { id: str(r.id, 80) || fallbackId, anchor: { turn: int(anchor.turn), age: int(anchor.age), events }, ...(dateline ? { dateline } : {}), entities, text }
}

/**
 * The optional parts of a CHRONICLE action, shaped for storing: only the
 * fields that are present and non-empty, so a chapter posted without them is
 * stored exactly as before.
 */
export function sanitizeChapterParts(chapterSeq: number, parts: { summary?: unknown; segments?: unknown; imagePrompts?: unknown }): { summary?: string; segments?: ChronicleSegment[]; imagePrompts?: string[] } {
  const out: { summary?: string; segments?: ChronicleSegment[]; imagePrompts?: string[] } = {}
  const summary = str(parts.summary, 8000)
  if (summary) out.summary = summary
  if (Array.isArray(parts.segments)) {
    const segments = parts.segments.slice(0, MAX_SEGMENTS).map((s, i) => sanitizeSegment(s, `c${chapterSeq}-s${i + 1}`)).filter((s): s is ChronicleSegment => s !== null)
    const seen = new Set<string>()
    for (const s of segments) {
      if (seen.has(s.id)) s.id = `${s.id}-${seen.size + 1}`
      seen.add(s.id)
    }
    if (segments.length) out.segments = segments
  }
  if (Array.isArray(parts.imagePrompts)) {
    const prompts = parts.imagePrompts.map(promptText).filter(Boolean).slice(0, 20)
    if (prompts.length) out.imagePrompts = prompts
  }
  return out
}

/** An image prompt: a string, or `{ segment?, prompt }` (also `text`/`description`), as "(c1-s2) the prompt". */
function promptText(p: unknown): string {
  if (typeof p === 'string') return str(p, 4000)
  if (!p || typeof p !== 'object') return ''
  const o = p as Record<string, unknown>
  const body = str(o.prompt ?? o.text ?? o.description, 4000)
  const seg = str(o.segment ?? o.segmentId, 80)
  return body ? (seg ? `(${seg}) ${body}` : body) : ''
}

/** The segments as one text: dateline in italics, scenes separated by a blank line. */
export function segmentsText(segments: ChronicleSegment[]): string {
  return segments.map((s) => (s.dateline ? `*${s.dateline}*\n\n${s.text}` : s.text)).join('\n\n')
}

/** The line that separates a free-text reply's chapter from its updated notebook. */
export const NOTEBOOK_HEADING = '## Notebook'

/**
 * Split a free-text reply into the chapter's title and text and the updated
 * notebook. Tolerates a reply without a title line or without a notebook.
 */
export function splitChronicleReply(reply: string): { title: string; text: string; notebook: string | null } {
  const lines = reply.replace(/\r\n/g, '\n').split('\n')
  const at = lines.findIndex((l) => l.trim().toLowerCase() === NOTEBOOK_HEADING.toLowerCase())
  const chapter = (at >= 0 ? lines.slice(0, at) : lines).join('\n').trim()
  const notebook = at >= 0 ? lines.slice(at + 1).join('\n').trim() || null : null
  const first = chapter.split('\n')[0] ?? ''
  const heading = /^#{1,3}\s+(.+)$/.exec(first.trim())
  return heading ? { title: heading[1].trim(), text: chapter.split('\n').slice(1).join('\n').trim(), notebook } : { title: '', text: chapter, notebook }
}

/** The JSON of a reply: its fenced blocks (```json, or ``` holding an object), else the whole reply when it is a bare object. */
export function jsonBlocks(reply: string): { body: string; start: number; end: number }[] {
  const out: { body: string; start: number; end: number }[] = []
  const re = /```([A-Za-z]*)[^\n]*\n([\s\S]*?)\n?```/g
  for (const m of reply.matchAll(re)) {
    const lang = m[1].toLowerCase()
    if (lang === 'json' || (lang === '' && m[2].trim().startsWith('{'))) out.push({ body: m[2], start: m.index ?? 0, end: (m.index ?? 0) + m[0].length })
  }
  if (out.length) return out
  const first = reply.indexOf('{')
  const last = reply.lastIndexOf('}')
  // Bare JSON: the reply is an object, perhaps with a line of chat before or after it.
  if (first >= 0 && last > first && /^\{\s*"?[A-Za-z_]/.test(reply.slice(first, first + 200)) && !reply.slice(0, first).includes('\n#') && /"?(segments|title|chapter|text|annals)"?\s*:/.test(reply)) {
    out.push({ body: reply.slice(first, last + 1), start: first, end: last + 1 })
  }
  return out
}

/** Where a JSON.parse error is, as "line L, column C", from the engine's "position N" when it gives one. */
function parseErrorWhere(body: string, error: unknown): string {
  const message = error instanceof Error ? error.message : String(error)
  const at = /position (\d+)/.exec(message)
  if (!at) return message
  const before = body.slice(0, Number(at[1]))
  const line = before.split('\n').length
  const column = Number(at[1]) - before.lastIndexOf('\n')
  const near = body.slice(Math.max(0, Number(at[1]) - 30), Number(at[1]) + 30).replace(/\s+/g, ' ')
  return `${message.replace(/\s*\(line \d+ column \d+\)/, '')} — line ${line}, column ${column}, near “${near}”`
}

const isObj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x)

/** A notebook given as `{ added, changed, ... }`: the current notebook with those lines appended under the chapter's heading. */
function notebookFromObject(o: Record<string, unknown>, current: string, chapterSeq: number): string {
  const whole = str(o.full ?? o.text ?? o.notebook, MAX_TEXT * 3)
  if (whole) return whole
  const lines: string[] = []
  const add = (label: string, x: unknown) => {
    const items = Array.isArray(x) ? x : x === undefined || x === null ? [] : [x]
    for (const it of items) {
      const line = typeof it === 'string' ? it.trim() : isObj(it) ? Object.entries(it).map(([k, v]) => `${k}: ${typeof v === 'string' ? v : JSON.stringify(v)}`).join('; ') : JSON.stringify(it)
      if (line) lines.push(`- ${label ? `${label}: ` : ''}${line}`)
    }
  }
  for (const [k, v] of Object.entries(o)) add(k === 'added' ? '' : k, v)
  return lines.length ? `${current.trim()}\n\n### Updates with chapter ${chapterSeq}\n${lines.join('\n')}`.trim() : ''
}

/**
 * Read Claude's reply: a JSON chapter (fenced or bare) in the ChronicleChapter
 * shape the export asks for, else the free-text shape. Entity ids are checked
 * against the game (`pastLeaders`, from the narrative feed, adds leaders no
 * longer on the map; any `leader:l<N>` the game could have minted is
 * accepted anyway); `char:` ids must be registered in the notebook — the
 * reply's own or the game's. Unknown ids are warnings, never errors.
 */
export function parseChronicleReply(reply: string, state: GameState, pastLeaders: PastLeaders = {}): ParsedChronicleReply {
  const text = String(reply ?? '').replace(/\r\n/g, '\n').replace(/^\uFEFF/, '')
  const problems: string[] = []
  const errors: string[] = []
  const blocks = jsonBlocks(text)
  if (blocks.length > 1) problems.push(`The reply has ${blocks.length} JSON blocks; only the first is read.`)
  if (blocks.length) {
    let data: unknown = null
    try {
      data = JSON.parse(blocks[0].body)
    } catch (error) {
      errors.push(`The JSON doesn't parse: ${parseErrorWhere(blocks[0].body, error)}. Ask Claude to send the chapter again as one valid JSON object.`)
    }
    if (isObj(data)) {
      const d: Record<string, unknown> = isObj(data.chapter) ? { ...data, ...data.chapter } : data
      if (!Array.isArray(d.segments) && Array.isArray(d.scenes)) d.segments = d.scenes
      const chapterSeq = (state.game.chronicleEntries[state.game.chronicleEntries.length - 1]?.seq ?? 0) + 1
      if (d.segments !== undefined && !Array.isArray(d.segments)) problems.push('`segments` must be a list of scenes; ignored.')
      const rawSegments = Array.isArray(d.segments) ? d.segments : []
      rawSegments.forEach((raw, i) => {
        const where = `segment ${isObj(raw) && typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim() : `#${i + 1}`}`
        if (!isObj(raw)) return problems.push(`${where}: not an object; skipped.`)
        if (typeof raw.text !== 'string' || !raw.text.trim()) problems.push(`${where}: no \`text\`; skipped.`)
        const anchor = raw.anchor
        if (anchor !== undefined && !isObj(anchor)) problems.push(`${where}: \`anchor\` must be an object { turn, age, events }.`)
        if (isObj(anchor)) {
          const bad = eventNumbers(anchor.events).bad
          if (bad.length) problems.push(`${where}: anchor.events must be event numbers; ignored ${bad.map((b) => JSON.stringify(b)).join(', ')}.`)
          if (anchor.turn !== undefined && typeof anchor.turn !== 'number' && !(typeof anchor.turn === 'string' && Number.isFinite(Number(anchor.turn)))) problems.push(`${where}: anchor.turn must be a number.`)
        }
        if (raw.entities !== undefined && !Array.isArray(raw.entities)) problems.push(`${where}: \`entities\` must be a list of ids; ignored.`)
      })
      const parts = sanitizeChapterParts(chapterSeq, d)
      if (rawSegments.length > MAX_SEGMENTS) problems.push(`Only the first ${MAX_SEGMENTS} of ${rawSegments.length} segments are kept.`)
      const outside = (text.slice(0, blocks[0].start) + text.slice(blocks[0].end)).trim()
      const loose = outside ? splitChronicleReply(outside) : null
      let notebook: string | null = null
      if (typeof d.notebook === 'string') notebook = str(d.notebook, MAX_TEXT * 3) || null
      else if (isObj(d.notebook)) {
        notebook = notebookFromObject(d.notebook, state.game.chronicleNotebook ?? '', chapterSeq) || null
        if (notebook) problems.push('The notebook came as changes, not the whole notebook: they are appended to the current one.')
      } else if (d.notebook !== undefined && d.notebook !== null) problems.push('`notebook` must be the whole notebook as one string; ignored.')
      notebook = notebook || loose?.notebook || null
      if (typeof d.notebook === 'string' && d.notebook.trim().length > MAX_TEXT * 3) problems.push(`The notebook is cut to ${MAX_TEXT * 3} characters.`)
      if (Array.isArray(d.imagePrompts) && (parts.imagePrompts?.length ?? 0) < Math.min(20, d.imagePrompts.length)) problems.push('Some image prompts are neither text nor { prompt }; skipped.')
      const segments = parts.segments ?? null
      const plain = !segments ? str(d.text, MAX_CHAPTER) : ''
      if (!segments && !plain) errors.push('The JSON chapter has no scenes: `segments` needs at least one { "text": ... }.')
      // Game ids must exist; invented ones (char:, thread:) are registered by use (chronicleRegistry.ts),
      // so a new one is fine — as long as the text introduces it and the notebook has its line (`fixes`).
      const known = new Set(listEntities(state, pastLeaders).map((e) => e.id))
      const invented = new Map(inventedEntities(notebook ?? state.game.chronicleNotebook, [...state.game.chronicleEntries, { text: segments ? '' : plain, segments: segments ?? undefined }]).map((e) => [e.id, e]))
      const unknown: string[] = []
      const fixes: string[] = []
      const nb = notebook ?? state.game.chronicleNotebook ?? ''
      const earlier = inventedEntities(state.game.chronicleNotebook, state.game.chronicleEntries).map((e) => e.id)
      const chapterLinks = new Set((segments ?? []).flatMap((s) => entityLinks(s.text).map((l) => l.id)))
      const isInvented = (id: string) => /^(char|thread|event):/.test(id)
      const noLine: string[] = []
      const unintroduced: string[] = []
      const lastEvent = state.game.chronicle[state.game.chronicle.length - 1]?.seq ?? 0
      for (const s of segments ?? []) {
        for (const id of s.entities) {
          const own = invented.get(id)
          if (own) {
            if (!own.named && !chapterLinks.has(id) && !earlier.includes(id) && !unintroduced.includes(id)) unintroduced.push(id)
          } else if (!entityExists(state, id, known, null) && !unknown.includes(id)) unknown.push(id)
        }
        const untagged = [...new Set(entityLinks(s.text).map((l) => l.id))].filter((id) => !s.entities.includes(id))
        if (untagged.length) fixes.push(`Scene ${s.id} links ${untagged.join(', ')} in its text but doesn't list ${untagged.length === 1 ? 'it' : 'them'} in its \`entities\`.`)
        for (const id of [...s.entities, ...entityLinks(s.text).map((l) => l.id)]) if (isInvented(id) && !invented.get(id)?.notebook.length && !mentionsId(nb, id) && !noLine.includes(id)) noLine.push(id)
        const bad = s.anchor.events.filter((e) => e > lastEvent)
        if (bad.length) problems.push(`segment ${s.id}: anchors on events after the last one (#${lastEvent}): ${bad.map((e) => `#${e}`).join(', ')}.`)
      }
      if (unknown.length) problems.push(`Unknown entity ids (kept, but they link nowhere): ${unknown.join(', ')}. Use the game's ids, or char:<slug> / thread:<slug> for something new.`)
      if (unintroduced.length) fixes.push(`New ${unintroduced.join(', ')} ${unintroduced.length === 1 ? 'is' : 'are'} tagged but never introduced in the text with a [Name](id) link.`)
      if (noLine.length) fixes.push(`No notebook line for ${noLine.join(', ')}: every char: and thread: id needs a line in the notebook that contains it.`)
      const body = segments ? segmentsText(segments) : plain || (loose?.text ?? '')
      if (body.length > MAX_CHAPTER) errors.push(`The chapter is ${body.length} characters; the limit is ${MAX_CHAPTER}. Ask for a shorter chapter, or split it in two.`)
      const title = str(d.title, 200) || loose?.title || ''
      if (!title) problems.push('No `title`: it will be stored as “Chapter N” unless you type one.')
      return {
        title,
        text: body,
        notebook,
        summary: parts.summary ?? null,
        segments,
        imagePrompts: parts.imagePrompts ?? null,
        structured: !!segments,
        unknownEntities: unknown,
        problems,
        errors,
        fixes,
      }
    }
    if (data !== null) errors.push(`The JSON is ${Array.isArray(data) ? 'a list' : 'not an object'}; a chapter is one object { "title", "summary", "segments", "notebook" }.`)
  }
  const split = splitChronicleReply(text)
  if (!errors.length && split.text.length > MAX_CHAPTER) errors.push(`The chapter is ${split.text.length} characters; the limit is ${MAX_CHAPTER}.`)
  return { ...split, summary: null, segments: null, imagePrompts: null, structured: false, unknownEntities: [], problems, errors, fixes: [] }
}

/**
 * A message to paste back to Claude asking it to fix the reply: the errors,
 * the fixes and the unknown ids, and the shape to send again. Empty when there
 * is nothing to fix.
 */
export function fixRequest(parsed: ParsedChronicleReply): string {
  const items = [...parsed.errors, ...parsed.fixes, ...(parsed.unknownEntities.length ? [`Unknown entity ids: ${parsed.unknownEntities.join(', ')}. Use the game's ids, or char:<slug> / thread:<slug> for something new.`] : [])]
  if (!items.length) return ''
  return [
    'The game checked your chapter before storing it and found this:',
    '',
    ...items.map((x) => `- ${x}`),
    '',
    'Please send the whole chapter again, fixed, as one JSON object in the same shape (title, summary, segments, notebook, imagePrompts), with the whole notebook. Change nothing else.',
  ].join('\n')
}
