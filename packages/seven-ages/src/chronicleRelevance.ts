// Which parts of the world pack (chronicleWorldPack.ts) matter so far: the
// chronicler gets only the reference relevant to the game as played, and more
// as more comes into play, instead of the whole deck and map up front.
//
// Relevant through a point of the game (`through`, a chronicle event number,
// as a chapter's `coversThroughEvent`):
//   - the chronicler's guide, always;
//   - every card the record names (played, bid, discarded, an event's card),
//     and the card of every empire it names (risen, fought, fallen);
//   - every unit type built, lost, moved, modernised, converted or in a battle;
//   - the Leader table once any leader has appeared;
//   - every artefact, religion or government gained, lost or placed;
//   - every area the record touches, plus its direct neighbours (names,
//     terrain, borders), and the regions those areas lie in;
//   - whatever the game's starting position already shows (its genesis).
//
// It is a function of the narrative feed (and the genesis), so what a past
// chapter's brief gave is recomputed, not stored: the entries relevant when
// the last chapter was posted are what Claude already has, and the next brief
// sends only the ones new since (`referenceDelta`). The order is the pack's,
// so the text is deterministic.
//
// Hands are left out: a card in someone's hand is secret until it is played.
//
// Pure, no I/O: part of the rules graph through chronicle.ts.

import { genesisOf, type FeedRecord, type NarrativeFeed } from './chronicleFeed.ts'
import { parseEntityId } from './chronicleEntities.ts'
import { worldPackIds } from './chronicleWorldPack.ts'
import type { GameState } from './rules.ts'

/** The records played up to and including the one that produced chronicle event `through` (none for 0). The complement of recordsSince. */
export function recordsThrough(feed: NarrativeFeed, through: number): FeedRecord[] {
  if (through <= 0) return []
  let cut = -1
  for (const r of feed.records) if (!r.takenBack && r.events.some((e) => e <= through)) cut = r.i
  return feed.records.filter((r) => r.i <= cut)
}

const genesisCache = new Map<string, Set<string>>()

/** What the starting position shows (cards of empires on the map, units, areas held, artefacts), cached per game. */
function genesisEntries(state: GameState): Set<string> {
  const key = `${state.gameId}|${state.rulesVersion}|${JSON.stringify(state.options)}|${state.players.map((p) => p.id).join(',')}|${JSON.stringify(state.setupRandom ?? null)}`
  const hit = genesisCache.get(key)
  if (hit) return hit
  const out = new Set<string>()
  let g0: GameState | null = null
  try {
    g0 = genesisOf(state)
  } catch {
    g0 = null
  }
  if (g0) {
    const g = g0.game
    for (const e of [...Object.values(g.empires), ...g.fallen]) {
      out.add(`card:${e.cardId}`)
      for (const a of e.cardArtefacts ?? []) out.add(`artefact:${a}`)
    }
    for (const u of Object.values(g.units)) {
      out.add(`unit:${u.type}`)
      out.add(`area:${u.area}`)
    }
    if (Object.keys(g.leaders).length) out.add('leaders')
    for (const [id, a] of Object.entries(g.areas)) {
      if (a.heldBy || a.city || a.capitalOf || a.fort || a.temple) out.add(`area:${id}`)
      for (const x of a.artefacts) out.add(`artefact:${x.id}`)
    }
  }
  if (genesisCache.size > 50) genesisCache.clear()
  genesisCache.set(key, out)
  return out
}

/** Empire id → its card, for every empire the game has had (living or fallen). */
function empireCards(state: GameState): Map<string, number> {
  const out = new Map<string, number>()
  for (const e of [...state.game.fallen, ...Object.values(state.game.empires)]) out.set(e.id, e.cardId)
  return out
}

/**
 * The pack entries relevant through chronicle event `through` (everything
 * played so far when omitted), in pack order.
 */
export function relevantEntries(state: GameState, feed: NarrativeFeed, through?: number): string[] {
  return relevantIn(state, through === undefined ? feed.records : recordsThrough(feed, through))
}

/** The pack entries relevant to `records` (and the starting position), in pack order. */
export function relevantIn(state: GameState, records: FeedRecord[]): string[] {
  const set = new Set<string>(['guide', ...genesisEntries(state)])
  const cards = empireCards(state)
  const unit = (t: string | undefined) => {
    if (t) set.add(`unit:${t}`)
  }
  for (const r of records) {
    for (const id of r.entities) {
      const p = parseEntityId(id)
      if (!p) continue
      if (p.kind === 'card' || p.kind === 'artefact' || p.kind === 'area') set.add(id)
      else if (p.kind === 'leader') set.add('leaders')
      else if (p.kind === 'empire') {
        const card = cards.get(p.local)
        if (card !== undefined) set.add(`card:${card}`)
      }
    }
    const d = r.diff
    for (const u of [...(d.built ?? []), ...(d.lost ?? []), ...(d.moved ?? []), ...(d.converted ?? [])]) unit(u.type)
    for (const m of d.modernised ?? []) {
      unit(m.from)
      unit(m.to)
    }
    if (d.leaders) set.add('leaders')
    for (const b of r.battles ?? []) for (const t of [...Object.keys(b.active.forces), ...Object.keys(b.defender.forces)]) unit(t)
  }
  // Each touched area brings its neighbours, and every area its regions.
  const map = state.game.map
  const touched = [...set].filter((id) => id.startsWith('area:')).map((id) => id.slice(5))
  const next = new Map<string, string[]>()
  for (const b of map.borders) {
    next.set(b.a, [...(next.get(b.a) ?? []), b.b])
    next.set(b.b, [...(next.get(b.b) ?? []), b.a])
  }
  for (const a of touched) for (const n of next.get(a) ?? []) set.add(`area:${n}`)
  const continent = new Map(map.regions.map((r) => [r.id, r.continent]))
  for (const a of map.areas) {
    if (!set.has(`area:${a.id}`)) continue
    for (const r of a.regions) {
      set.add(`region:${r}`)
      const c = continent.get(r)
      if (c) set.add(`region:${c}`)
    }
  }
  return worldPackIds(state).filter((id) => set.has(id))
}

export interface ReferenceDelta {
  /** Relevant now (pack order). */
  now: string[]
  /** Relevant through the last chapter: what Claude has been given already (empty before the first chapter). */
  given: string[]
  /** In `now` but not in `given`: what the next brief sends in full. */
  fresh: string[]
}

/**
 * What the next chapter brief must add to the reference Claude already has.
 * "Given" is what was relevant when the last chapter was posted: the records
 * before its CHRONICLE action (the brief it was written from was copied
 * then), or through the events it covers when that action isn't in the feed.
 */
export function referenceDelta(state: GameState, feed: NarrativeFeed): ReferenceDelta {
  const chapters = state.game.chronicleEntries
  const last = chapters[chapters.length - 1]
  const now = relevantEntries(state, feed)
  let given: string[] = []
  if (last) {
    // Chapters count from the last time the chronicle was cleared (CHRONICLE_CLEAR).
    const kept = feed.records.filter((r) => !r.takenBack)
    const cleared = kept.findLastIndex((r) => r.action.type === 'CHRONICLE_CLEAR')
    const posted = kept.slice(cleared + 1).filter((r) => r.action.type === 'CHRONICLE')[chapters.length - 1]
    given = posted ? relevantIn(state, feed.records.filter((r) => r.i < posted.i)) : relevantEntries(state, feed, last.coversThroughEvent)
  }
  const had = new Set(given)
  return { now, given, fresh: now.filter((id) => !had.has(id)) }
}
