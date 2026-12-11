// Stable ids for everything the chronicle can be about, so a chapter's scenes
// (ChronicleSegment.entities) can be tagged and a "follow this leader / place
// / object" view is a filter rather than an AI call.
//
//   empire:<EmpireId>     an empire, living or fallen ('empire:kingdom' for the neutral kingdoms)
//   leader:<LeaderId>     a leader on the map (its id stays valid after it dies)
//   unit:<UnitId>         a unit, or the company it was raised with (chronicleUnits.ts;
//                         its id stays valid after it falls)
//   area:<AreaId>         a map area (and the city in it)
//   artefact:<id>         an artefact, religion or government (data/artefacts.ts)
//   card:<id>             a card of the game's deck
//   player:<PlayerId>     a seat at the table
//   char:<slug>           a character, place or object Claude invents — minted
//                         on first use and registered in the notebook (the
//                         notebook text holds the id), then reused
//   thread:<slug>         a story thread or motif running across scenes (a
//                         feud, a succession; `motif:` reads as `thread:`)
//   (char: and thread: are registered by use — chronicleRegistry.ts)
//
// Pure, no I/O: part of the rules graph through chronicle.ts and rules.ts.

import { canonicalId, inventedEntities } from './chronicleRegistry.ts'
import { ARTEFACTS } from './data/artefacts.ts'
import { cardById, cardsInSets, hasCard } from './data/cards/index.ts'
import type { GameState } from './rules.ts'
import type { ChronicleEvent } from './types.ts'

export type EntityKind = 'empire' | 'leader' | 'unit' | 'area' | 'artefact' | 'card' | 'player' | 'char' | 'thread' | 'event'

export const ENTITY_KINDS: EntityKind[] = ['empire', 'leader', 'unit', 'area', 'artefact', 'card', 'player', 'char', 'thread', 'event']

export interface ChronicleEntity {
  id: string
  kind: EntityKind
  name: string
  /** Extra facts for the export ("Romans' leader", "fallen"). */
  note?: string
}

export const entityId = {
  empire: (id: string) => `empire:${id}`,
  leader: (id: string) => `leader:${id}`,
  unit: (id: string) => `unit:${id}`,
  area: (id: string) => `area:${id}`,
  artefact: (id: string) => `artefact:${id}`,
  card: (id: number | string) => `card:${id}`,
  player: (id: string) => `player:${id}`,
  char: (slug: string) => `char:${slug}`,
  thread: (slug: string) => `thread:${slug}`,
  /** A named event the chronicler registers: a battle, siege, treaty, plague (`event:battle-of-tel-ashur`). */
  event: (slug: string) => `event:${slug}`,
}

/** `kind` and local id of an entity id, or null when it isn't one. */
export function parseEntityId(id: string): { kind: EntityKind; local: string } | null {
  const m = /^([a-z]+):(.+)$/.exec(canonicalId(id))
  if (!m || !(ENTITY_KINDS as string[]).includes(m[1])) return null
  return { kind: m[1] as EntityKind, local: m[2] }
}

/** A `char:` slug: lower-case letters, digits and dashes. */
export function isCharSlug(slug: string): boolean {
  return /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)
}

/** The `char:` ids a notebook registers (any mention of `char:<slug>` in its text), in order of first mention. */
export function notebookCharIds(notebook: string | null | undefined): string[] {
  return notebookIds(notebook, 'char')
}

/** The `char:` or `thread:` ids a notebook registers (any mention in its text), in order of first mention. */
export function notebookIds(notebook: string | null | undefined, kind: 'char' | 'thread' | 'event'): string[] {
  const out: string[] = []
  for (const m of String(notebook ?? '').matchAll(new RegExp(`(?<![a-z0-9-])${kind}:([a-z0-9]+(?:-[a-z0-9]+)*)`, 'g'))) {
    const id = `${kind}:${m[1]}`
    if (!out.includes(id)) out.push(id)
  }
  return out
}

/** Leaders seen during the game that are no longer on the map (from the narrative feed), by id. */
export type PastLeaders = Record<string, { name: string; empireId: string }>

/**
 * Every entity of the game, with display names, in a fixed order (players,
 * empires, fallen empires, leaders, areas, artefacts, cards, notebook
 * characters and threads, chronicleRegistry.ts). `pastLeaders` (narrativeFeed's leaders) adds leaders that
 * have left the map since.
 */
export function listEntities(state: GameState, pastLeaders: PastLeaders = {}): ChronicleEntity[] {
  const g = state.game
  const out: ChronicleEntity[] = []
  for (const p of state.players) out.push({ id: entityId.player(p.id), kind: 'player', name: p.displayName })
  for (const e of Object.values(g.empires)) out.push({ id: entityId.empire(e.id), kind: 'empire', name: e.name, note: `card ${e.cardId}, ${nameOf(state, e.owner)}` })
  for (const e of g.fallen) out.push({ id: entityId.empire(e.id), kind: 'empire', name: e.name, note: 'fallen' })
  if (state.options.neutralKingdoms) out.push({ id: entityId.empire('kingdom'), kind: 'empire', name: 'neutral kingdoms' })
  const seenLeaders = new Set<string>()
  for (const l of Object.values(g.leaders)) {
    seenLeaders.add(l.id)
    out.push({ id: entityId.leader(l.id), kind: 'leader', name: l.name, note: empireName(state, l.empireId) })
  }
  for (const [id, l] of Object.entries(pastLeaders).sort(([a], [b]) => idOrder(a, b))) {
    if (seenLeaders.has(id)) continue
    out.push({ id: entityId.leader(id), kind: 'leader', name: l.name, note: `${empireName(state, l.empireId)}, gone` })
  }
  for (const a of g.map.areas) out.push({ id: entityId.area(a.id), kind: 'area', name: a.name })
  for (const a of ARTEFACTS) out.push({ id: entityId.artefact(a.id), kind: 'artefact', name: a.name })
  for (const id of gameCardIds(state)) out.push({ id: entityId.card(id), kind: 'card', name: cardById(id).empire.name })
  for (const k of ['char', 'thread', 'event'] as const) for (const e of inventedEntities(g.chronicleNotebook, g.chronicleEntries)) if (e.kind === k) out.push({ id: e.id, kind: e.kind, name: e.name })
  return out
}

/** The card ids of the game's deck, sorted: its card sets plus any card the game holds. */
export function gameCardIds(state: GameState): number[] {
  const ids = new Set<number>([...cardsInSets(state.options.cardSets ?? []), ...(state.game.cardIds ?? [])])
  return [...ids].filter((id) => hasCard(id)).sort((a, b) => a - b)
}

/**
 * Whether `id` names something in this game. Leaders that have left the map
 * stay valid: any `leader:l<N>` the game could have minted counts (ids come
 * from one counter, `GameData.nextId`). `char:` and `thread:` ids are valid when the
 * notebook (or `extraNotebook`, e.g. the one in the same reply) registers them.
 */
export function entityExists(state: GameState, id: string, known: Set<string>, extraNotebook?: string | null): boolean {
  if (known.has(id)) return true
  const p = parseEntityId(id)
  if (!p) return false
  if (p.kind === 'leader') {
    const m = /^l(\d+)$/.exec(p.local)
    return !!m && Number(m[1]) <= state.game.nextId
  }
  if (p.kind === 'unit') {
    const m = /^u(\d+)$/.exec(p.local)
    return !!m && Number(m[1]) <= state.game.nextId
  }
  if (p.kind === 'char' || p.kind === 'thread' || p.kind === 'event') return isCharSlug(p.local) && inventedEntities(extraNotebook, []).some((e) => e.id === id)
  return false
}

/** The entity ids a chronicle event names directly (players, empires, areas, a card, a leader by name). */
export function eventEntities(state: GameState, event: ChronicleEvent, leadersByName: Record<string, string[]> = {}): string[] {
  const out = new Set<string>()
  for (const p of event.players ?? []) out.add(entityId.player(p))
  for (const e of event.empires ?? []) out.add(entityId.empire(e))
  for (const a of event.areas ?? []) out.add(entityId.area(a))
  const data = event.data ?? {}
  if (typeof data.card === 'number') out.add(entityId.card(data.card))
  if (typeof data.artefact === 'string') out.add(entityId.artefact(data.artefact))
  if (typeof data.religion === 'string') out.add(entityId.artefact(data.religion))
  if (typeof data.leader === 'string') {
    const ids = leadersByName[data.leader] ?? Object.values(state.game.leaders).filter((l) => l.name === data.leader).map((l) => l.id)
    for (const id of ids) out.add(entityId.leader(id))
  }
  return [...out]
}

function nameOf(state: GameState, player: string): string {
  return state.players.find((p) => p.id === player)?.displayName ?? player
}

function empireName(state: GameState, id: string): string {
  return state.game.empires[id]?.name ?? state.game.fallen.find((f) => f.id === id)?.name ?? id
}

/** Orders ids like 'l7' < 'l23' (numerically), anything else as text. */
export function idOrder(a: string, b: string): number {
  const na = /^[a-z]*(\d+)$/.exec(a)
  const nb = /^[a-z]*(\d+)$/.exec(b)
  if (na && nb && a.replace(/\d+$/, '') === b.replace(/\d+$/, '')) return Number(na[1]) - Number(nb[1])
  return a < b ? -1 : a > b ? 1 : 0
}
