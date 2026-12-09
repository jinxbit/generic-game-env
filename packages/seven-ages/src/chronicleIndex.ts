// Indexes over the chronicle's tagged scenes (ChronicleEntry.segments), for
// the "follow this person / place / thing" views: which scenes an entity
// appears in, which scenes tell an event, and an entity's timeline — its
// scenes and the events nobody has narrated yet, in game order. All of it is
// a filter over stored data: no AI call.
//
// Game order is the anchor's turn, then the first event it narrates (a scene
// with no events sorts after that turn's events), then chapter and position.
// Datelines never sort anything.
//
// Pure, no I/O.

import { eventEntities, listEntities, type ChronicleEntity } from './chronicleEntities.ts'
import { canonicalId, entityLinks, inventedEntities, mentionsId } from './chronicleRegistry.ts'
import type { NarrativeFeed } from './chronicleFeed.ts'
import { annalSubjects } from './chronicleSources.ts'
import type { GameState } from './rules.ts'
import type { ChronicleEntry, ChronicleEvent, ChronicleSegment } from './types.ts'

export interface SegmentRef {
  /** ChronicleEntry.seq of the chapter it is in. */
  chapter: number
  /** Its position in the chapter. */
  index: number
  segment: ChronicleSegment
}

export type TimelineItem = ({ kind: 'segment' } & SegmentRef) | { kind: 'event'; event: ChronicleEvent }

function firstEvent(s: ChronicleSegment): number {
  return s.anchor.events.length ? Math.min(...s.anchor.events) : Number.POSITIVE_INFINITY
}

function compareRefs(a: SegmentRef, b: SegmentRef): number {
  return a.segment.anchor.turn - b.segment.anchor.turn || firstEvent(a.segment) - firstEvent(b.segment) || a.chapter - b.chapter || a.index - b.index
}

/** Every scene of every chapter, in game order. */
export function allSegments(entries: ChronicleEntry[]): SegmentRef[] {
  const out: SegmentRef[] = []
  for (const c of entries) (c.segments ?? []).forEach((segment, index) => out.push({ chapter: c.seq, index, segment }))
  return out.sort(compareRefs)
}

/** The ids a scene is about: its tags, and the ids its text links as `[Name](id)` (canonical, once each). */
export function sceneEntities(segment: ChronicleSegment): string[] {
  const out = [...segment.entities.map(canonicalId)]
  for (const l of entityLinks(segment.text)) if (!out.includes(l.id)) out.push(l.id)
  return [...new Set(out)]
}

/** Scenes by entity id (tagged or linked in the text), each list in game order. */
export function segmentsByEntity(entries: ChronicleEntry[]): Map<string, SegmentRef[]> {
  const out = new Map<string, SegmentRef[]>()
  for (const ref of allSegments(entries)) {
    for (const id of sceneEntities(ref.segment)) {
      const list = out.get(id) ?? []
      list.push(ref)
      out.set(id, list)
    }
  }
  return out
}

/** Scenes by the chronicle event (ChronicleEvent.seq) they narrate, each list in game order. */
export function segmentsByEvent(entries: ChronicleEntry[]): Map<number, SegmentRef[]> {
  const out = new Map<number, SegmentRef[]>()
  for (const ref of allSegments(entries)) {
    for (const e of ref.segment.anchor.events) {
      const list = out.get(e) ?? []
      list.push(ref)
      out.set(e, list)
    }
  }
  return out
}

/**
 * The chronicle events an entity is part of: those naming it directly
 * (eventEntities), plus — with a narrative feed — the events of every feed
 * record that touches it (a leader's battles, an area's sieges).
 */
export function eventsOfEntity(state: GameState, id: string, feed?: NarrativeFeed): ChronicleEvent[] {
  const leadersByName: Record<string, string[]> = {}
  for (const [lid, l] of Object.entries(feed?.leaders ?? {})) (leadersByName[l.name] ??= []).push(lid)
  for (const l of Object.values(state.game.leaders)) if (!(leadersByName[l.name] ?? []).includes(l.id)) (leadersByName[l.name] ??= []).push(l.id)
  const seqs = new Set<number>()
  for (const r of feed?.records ?? []) if (!r.takenBack && r.entities.includes(id)) for (const e of r.events) seqs.add(e)
  return state.game.chronicle.filter((e) => seqs.has(e.seq) || eventEntities(state, e, leadersByName).includes(id))
}

/**
 * An entity's timeline: its scenes, and between them (greyed in a view) the
 * events about it that no scene narrates yet, in game order.
 */
export function entityTimeline(state: GameState, id: string, feed?: NarrativeFeed): TimelineItem[] {
  const entries = state.game.chronicleEntries
  const scenes = segmentsByEntity(entries).get(id) ?? []
  const narrated = new Set<number>()
  for (const ref of allSegments(entries)) for (const e of ref.segment.anchor.events) narrated.add(e)
  const events = eventsOfEntity(state, id, feed).filter((e) => !narrated.has(e.seq))
  const items: TimelineItem[] = [...scenes.map((ref): TimelineItem => ({ kind: 'segment', ...ref })), ...events.map((event): TimelineItem => ({ kind: 'event', event }))]
  const key = (it: TimelineItem): [number, number, number, number] =>
    it.kind === 'event' ? [it.event.turn, it.event.seq, 0, 0] : [it.segment.anchor.turn, firstEvent(it.segment), it.chapter, it.index + 1]
  return items.sort((a, b) => {
    const x = key(a)
    const y = key(b)
    return x[0] - y[0] || x[1] - y[1] || x[2] - y[2] || x[3] - y[3]
  })
}

/** Every entity the chronicle can name, by id: the game's (living and past leaders with a feed) and the chronicler's own. */
export function entityDirectory(state: GameState, feed?: NarrativeFeed): Map<string, ChronicleEntity> {
  return new Map(listEntities(state, feed?.leaders ?? {}).map((e) => [e.id, e]))
}

/** The entities most often in the same scenes as `id`, with how many scenes they share, most first (ties by id). */
export function appearsWith(entries: ChronicleEntry[], id: string, limit = 8): { id: string; scenes: number }[] {
  const counts = new Map<string, number>()
  for (const ref of segmentsByEntity(entries).get(id) ?? []) for (const other of sceneEntities(ref.segment)) if (other !== id) counts.set(other, (counts.get(other) ?? 0) + 1)
  return [...counts.entries()]
    .map(([other, scenes]) => ({ id: other, scenes }))
    .sort((a, b) => b.scenes - a.scenes || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
    .slice(0, limit)
}

/** The other names `id` goes by: the distinct texts of its `[Name](id)` links in the chapters and the notebook, in order of first use. */
export function entityAliases(entries: ChronicleEntry[], notebook: string | null | undefined, id: string, name: string): string[] {
  const out: string[] = []
  const texts = [...entries.flatMap((c) => (c.segments?.length ? c.segments.map((s) => s.text) : [c.text])), String(notebook ?? '')]
  for (const t of texts) for (const l of entityLinks(t)) if (l.id === id && l.name !== name && !out.includes(l.name)) out.push(l.name)
  return out
}

/** What the notebook says about `id` (invented ids: their registry entry; others: the lines mentioning the id). */
export function notebookLines(state: GameState, id: string): string[] {
  const g = state.game
  const own = inventedEntities(g.chronicleNotebook, g.chronicleEntries).find((e) => e.id === id)
  if (own) return own.notebook
  return String(g.chronicleNotebook ?? '').split('\n').filter((l) => mentionsId(l, id)).map((l) => l.trim())
}

export type IndexGroup = 'people' | 'empires' | 'places' | 'items' | 'events' | 'threads' | 'players'

/** How the index groups the kinds of entity. Invented characters, places and objects go with the people. */
export function indexGroup(id: string): IndexGroup {
  const kind = id.slice(0, id.indexOf(':'))
  return kind === 'leader' || kind === 'char' || kind === 'keeper' ? 'people' : kind === 'record' ? 'items' : kind === 'empire' ? 'empires' : kind === 'area' ? 'places' : kind === 'artefact' || kind === 'card' ? 'items' : kind === 'thread' ? 'threads' : kind === 'event' ? 'events' : 'players'
}

export interface IndexEntry {
  id: string
  name: string
  scenes: number
}

/**
 * The entities the chronicle is about, by index group, most told of first
 * (then by name): the index view. Every subject of the annals (Lior, 9 Dec
 * 2026: "why are chapters needed for the wiki?"), counted by its entries,
 * and every entity of the chapters' scenes, counted by its scenes.
 */
export function indexEntries(state: GameState, feed?: NarrativeFeed): Record<IndexGroup, IndexEntry[]> {
  const names = entityDirectory(state, feed)
  const out: Record<IndexGroup, IndexEntry[]> = { people: [], empires: [], places: [], items: [], events: [], threads: [], players: [] }
  const scenes = segmentsByEntity(state.game.chronicleEntries)
  const subjects = annalSubjects(state)
  for (const s of subjects) out[indexGroup(s.id)].push({ id: s.id, name: names.get(s.id)?.name ?? s.name, scenes: s.entries + (scenes.get(s.id)?.length ?? 0) })
  for (const [id, refs] of scenes) if (!subjects.some((s) => s.id === id)) out[indexGroup(id)].push({ id, name: names.get(id)?.name ?? id, scenes: refs.length })
  for (const list of Object.values(out)) list.sort((a, b) => b.scenes - a.scenes || a.name.localeCompare(b.name))
  return out
}
