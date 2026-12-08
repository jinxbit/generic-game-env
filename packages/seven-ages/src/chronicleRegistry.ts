// The chronicler's own entities — `char:<slug>` (a character, place or
// object it invented) and `thread:<slug>` (a story thread or motif running
// across scenes; `motif:<slug>` is read as `thread:<slug>`) — registered by
// use, not declared: an id is known once it is
//   - tagged on a stored chapter's scene (ChronicleSegment.entities),
//   - linked in a chapter's or the notebook's text as `[Name](char:slug)`, or
//   - written anywhere in the notebook.
// It is derived from the stored chapters and the notebook every time (no
// stored registry), so chapters stored before a rule here changed become
// linkable too.
//
// Its name is the first link text found (chapters in order, then the
// notebook), else the notebook line that mentions it, else a notebook heading
// or bullet whose name slugifies to its slug (a "World-wide threads" bullet
// "**The Three Dawns** — ..." names `char:the-three-dawns`), else the slug
// title-cased. Its notebook entry is the lines that mention it, or that
// heading's section / that bullet.
//
// Pure, no I/O: part of the rules graph through chronicleEntities.ts.

import type { ChronicleSegment } from './types.ts'

export type InventedKind = 'char' | 'thread' | 'event'

export interface InventedEntity {
  id: string
  kind: InventedKind
  name: string
  /** Named somewhere (a link's text or the notebook), not only made readable from the slug. */
  named: boolean
  /** What the notebook says about it (may be empty). */
  notebook: string[]
}

/** The canonical form of an entity id: trimmed, `motif:` read as `thread:`. */
export function canonicalId(id: string): string {
  const t = String(id).trim()
  return t.startsWith('motif:') ? `thread:${t.slice(6)}` : t
}

const SLUG = '[a-z0-9]+(?:-[a-z0-9]+)*'
const LINK = /\[([^\]\n]{1,160})\]\(\s*([a-z]+:[^)\s]+)\s*\)/g

/** The `[Name](kind:id)` links in a text, in order, ids canonical. */
export function entityLinks(text: string | null | undefined): { name: string; id: string; start: number; end: number }[] {
  const out: { name: string; id: string; start: number; end: number }[] = []
  for (const m of String(text ?? '').matchAll(LINK)) out.push({ name: m[1].trim(), id: canonicalId(m[2]), start: m.index ?? 0, end: (m.index ?? 0) + m[0].length })
  return out
}

/** Lower case, accents and Markdown gone, anything else a dash: "The Peoples *Not* Called" → "the-peoples-not-called". */
export function slugify(text: string): string {
  return text
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[*_`]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

const titleCase = (slug: string) => slug.split('-').map((w, i) => (i > 0 && ['of', 'the', 'and', 'a', 'in'].includes(w) ? w : w.charAt(0).toUpperCase() + w.slice(1))).join(' ')

/** Whether `text` mentions `id` as a whole id (not inside a longer slug). */
export function mentionsId(text: string, id: string): boolean {
  const part = /[a-z0-9-]/
  for (let at = text.indexOf(id); at >= 0; at = text.indexOf(id, at + 1)) {
    if (!part.test(text[at - 1] ?? '') && !part.test(text[at + id.length] ?? '')) return true
  }
  return false
}

interface NamedLine {
  slug: string
  name: string
  lines: string[]
}

/** The notebook's headings (with their sections) and bullets' names, slugified. */
function namedLines(notebook: string): NamedLine[] {
  const lines = notebook.split('\n')
  const out: NamedLine[] = []
  lines.forEach((line, i) => {
    const h = /^(#{1,6})\s+(.+?)\s*$/.exec(line)
    if (h) {
      const level = h[1].length
      const section = [line.trim()]
      for (let j = i + 1; j < lines.length && section.length < 16; j++) {
        const next = /^(#{1,6})\s/.exec(lines[j])
        if (next && next[1].length <= level) break
        if (lines[j].trim()) section.push(lines[j].trim())
      }
      const name = h[2].replace(/[*_`]/g, '').replace(/\s*\([^)]*\)\s*$/, '').trim()
      out.push({ slug: slugify(name), name, lines: section })
      return
    }
    const b = /^\s*(?:[-*]|\d+\.)\s+(?:\*\*([^*]+)\*\*|_([^_]+)_|([^—–:(.]+?)(?=\s*(?:[—–:(.]|\s-\s|$)))/.exec(line)
    const name = (b?.[1] ?? b?.[2] ?? b?.[3] ?? '').trim()
    if (name && name.length <= 80) out.push({ slug: slugify(name), name, lines: [line.trim()] })
  })
  return out
}

const sameSlug = (a: string, b: string) => a === b || a === `the-${b}` || b === `the-${a}`

/**
 * Every invented entity of the chronicle, in order of first appearance (the
 * notebook, then the chapters in order), with its name and notebook entry.
 */
export function inventedEntities(notebook: string | null | undefined, chapters: { text: string; segments?: ChronicleSegment[] }[]): InventedEntity[] {
  const nb = String(notebook ?? '')
  const ids: string[] = []
  const add = (raw: string) => {
    const id = canonicalId(raw)
    if (new RegExp(`^(char|thread|event):${SLUG}$`).test(id) && !ids.includes(id)) ids.push(id)
  }
  for (const m of nb.matchAll(new RegExp(`(?<![a-z0-9-])(?:char|thread|event|motif):${SLUG}`, 'g'))) add(m[0])
  const linkName = new Map<string, string>()
  const links = (text: string) => {
    for (const l of entityLinks(text)) {
      add(l.id)
      if (!linkName.has(l.id)) linkName.set(l.id, l.name)
    }
  }
  for (const c of chapters) {
    if (c.segments?.length) {
      for (const s of c.segments) {
        for (const e of s.entities) add(e)
        links(s.text)
      }
    } else links(c.text)
  }
  links(nb)
  const named = nb ? namedLines(nb) : []
  return ids.map((id) => {
    const kind = id.slice(0, id.indexOf(':')) as InventedKind
    const slug = id.slice(kind.length + 1)
    const mentioning = nb.split('\n').filter((l) => mentionsId(l, id) || mentionsId(l, `motif:${slug}`)).map((l) => l.trim())
    const match = named.find((n) => sameSlug(n.slug, slug))
    const fromLine = mentioning.length ? nameFromLine(mentioning[0], id) : null
    const name = linkName.get(id) ?? fromLine ?? match?.name ?? null
    return { id, kind, name: name ?? titleCase(slug), named: !!name || mentioning.length > 0, notebook: mentioning.length ? mentioning : (match?.lines ?? []) }
  })
}

/** A name from a notebook line mentioning `id`: its link text, bold text, or what comes before the id. */
function nameFromLine(line: string, id: string): string | null {
  const link = entityLinks(line).find((l) => l.id === id)
  if (link) return link.name
  const bold = /\*\*([^*]+)\*\*/.exec(line)
  if (bold) return bold[1].trim()
  let at = line.indexOf(id.slice(id.indexOf(':')))
  while (at > 0 && /[a-z]/.test(line[at - 1])) at--
  const before = line
    .slice(0, Math.max(0, at))
    .replace(/^[-*#\d.\s]+/, '')
    .replace(/[\s([`—:,-]+$/, '')
    .trim()
  if (before && before.length <= 80) return before
  // "- motif:salt-roads, the salt roads": what follows the id, up to the first full stop.
  const after = line
    .slice(Math.max(0, at) + id.length + (line.startsWith('motif:', at) ? -1 : 0))
    .replace(/^[\s)\]`,:—–-]+/, '')
    .split(/[.;]/)[0]
    .trim()
  return after && after.length <= 60 ? after.charAt(0).toUpperCase() + after.slice(1) : null
}
