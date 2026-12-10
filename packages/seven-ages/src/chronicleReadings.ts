// What the engine reads into the record for the annals (Lior's "7 Ages
// annals: what to build", 8 Dec 2026). The engine gives consistency and
// randomness; the narrator gives richness. So the engine says, in qualities
// and never in the game's numbers or unit names:
//
// - the calendar: how long each turn lasted, rolled per turn from the world's
//   age (point 11), so a turn can be one season's venture or a century's era;
// - each empire's presence outside contests (point 1): reach, distance,
//   spread, commitment, share of its strength, balance of front and support,
//   impression on its neighbours, and what became of earlier footholds;
// - the lens of each contest (point 5): one per pair of empires per turn,
//   weighted by mechanics that already name it and away from kinds the
//   ledger used recently (history rhymes, point 9);
// - an origin for each empire that starts (point 4), weighted by what the
//   engine knows of its start;
// - mechanics that are already a story (point 6): betrayals in the record.
//
// Every pool of words is in data/chronicleTerms.ts. Rolls are seeded by the
// game id (and turn, pair, empire), so the same game gives the same brief,
// and games differ. Narrative only: nothing here touches the rules.
//
// Identities (point 3) stay out of the annals for now: Lior chose on
// 8 Dec 2026 to keep the identity menus with the glory categories as their
// core, read by the story pass only. PROVISIONAL: ask him again later
// whether the annals should read identities and whether lenses should be
// weighted by them.

import { noteRoll, rollKind } from './chronicleRolls.ts'
import { ageOf } from './data/progress.ts'
import { parseCounterSet, STATS, UNIT_TYPES } from './data/units.ts'
import { BETRAYAL_EVENTS, CLOSING_RECENT, CLOSINGS, LENS_RECENT, LENSES, NAME_SOUNDS, ORIGINS, PRESENCE, START_YEAR, STORY_POWERS, TURN_SPANS, UNTRACKED, VENTURES } from './data/chronicleTerms.ts'
import type { FeedRecord, TurnStart } from './chronicleFeed.ts'
import { indexMap } from './engine/map.ts'
import type { GameState } from './rules.ts'
import type { AnnalEntry, ChronicleEvent } from './types.ts'
import { WEIGHT_KINDS } from './data/chronicleTerms.ts'

/** FNV-1a: a string to 32 bits. */
export function hash(text: string): number {
  let h = 0x811c9dc5
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return h >>> 0
}

/** A number in [0, 1) from a seed text. */
function unit(seed: string): number {
  return hash(seed) / 0x100000000
}

/** Pick by weight, seeded. */
export function weightedPick<T>(items: { item: T; weight: number }[], seed: string): T | null {
  const total = items.reduce((t, x) => t + Math.max(0, x.weight), 0)
  if (total <= 0) return null
  let r = unit(seed) * total
  let pick = items[items.length - 1].item
  for (const x of items) {
    r -= Math.max(0, x.weight)
    if (r < 0) {
      pick = x.item
      break
    }
  }
  noteRoll(() => ({ what: rollKind(seed), seed, chosen: String(pick), options: items.map((x) => ({ item: String(x.item), weight: Math.round(x.weight * 100) / 100 })) }))
  return pick
}

const SHIP = new Set(UNIT_TYPES.filter((t) => t.cls === 'ship').map((t) => t.id))

// ---------------------------------------------------------------- the calendar

export interface TurnSpan {
  turn: number
  /** Astronomical years: -1799 is 1800 BC. */
  from: number
  to: number
  years: number
  age: number
}

/** A year as a chronicle writes it. */
export function yearText(y: number): string {
  return y <= 0 ? `${1 - y} BC` : `AD ${y}`
}

/** The world's age as each turn began: the highest age any empire had reached (from the feed's turn starts). */
function agesByTurn(records: FeedRecord[]): Map<number, number> {
  const out = new Map<number, number>()
  for (const r of records) {
    if (!r.start || out.has(r.turn)) continue
    out.set(r.turn, Math.max(1, ...Object.values(r.start).map((e) => ageOf(e.level))))
  }
  return out
}

/** How long each turn lasted, through `lastTurn`: one roll per turn, seeded by the game. */
export function calendar(gameId: string, records: FeedRecord[], lastTurn: number): TurnSpan[] {
  const ages = agesByTurn(records)
  const out: TurnSpan[] = []
  let year = START_YEAR
  let age = 1
  for (let t = 1; t <= lastTurn; t++) {
    age = Math.max(age, ages.get(t) ?? age)
    const span = TURN_SPANS[age] ?? TURN_SPANS[7]
    const r = span.even ? (unit(`${gameId}:span:${t}:a`) + unit(`${gameId}:span:${t}:b`)) / 2 : unit(`${gameId}:span:${t}`)
    let years = Math.round(span.min + r * (span.max - span.min))
    if (years >= 30) years = Math.round(years / 5) * 5
    noteRoll(() => ({ what: 'span', seed: `${gameId}:span:${t}`, chosen: `about ${years} year${years === 1 ? '' : 's'}`, options: [], note: `turn ${t}, age ${age}: rolled between ${span.min} and ${span.max} years${span.even ? ' (two rolls averaged: spans even out)' : ''}` }))
    out.push({ turn: t, from: year, to: year + years, years, age })
    year += years
  }
  return out
}

/** The calendar as brief lines. */
export function calendarLines(spans: TurnSpan[], fromTurn: number): string[] {
  return spans.filter((s) => s.turn >= fromTurn).map((s) => `- Turn ${s.turn}: c. ${yearText(s.from)} to c. ${yearText(s.to)}, about ${s.years} year${s.years === 1 ? '' : 's'}${s.years >= 60 ? ' (an era: generations pass)' : s.years <= 5 ? ' (a few seasons: single events)' : ''}`)
}

// ---------------------------------------------------------------- presence outside contests

/** An empire's forces' printed strength, by type, for its counter set. */
function strengthOf(state: GameState, empire: string, type: string): { front: number; support: number } {
  const set = state.game.empires[empire]?.counterSet ?? state.game.fallen.find((f) => f.id === empire)?.counterSet
  const shade = set && set !== 'kingdom' ? parseCounterSet(set).shade : 'striped'
  const st = STATS[type]?.[shade]
  return { front: st?.front ?? 0, support: st?.support ?? 0 }
}

export interface Presence {
  empire: string
  turn: number
  areas: string[]
  lines: string[]
}

/** The turn-start record of a turn (the first record of it that carries `start`). */
function startOf(records: FeedRecord[], turn: number): TurnStart | null {
  return records.find((r) => r.turn === turn && r.start)?.start ?? null
}

/**
 * Each empire's moves onto new ground in `turn`, outside contests: the areas
 * it entered, built in or took without a battle there, read as qualities.
 */
export function presenceOf(state: GameState, records: FeedRecord[], turn: number, areaName: (id: string) => string): Presence[] {
  const start = startOf(records, turn)
  if (!start) return []
  const m = indexMap(state.game.map)
  const recs = records.filter((r) => r.turn === turn && !r.takenBack)
  const contested = new Set(recs.flatMap((r) => (r.battles ?? []).map((b) => b.area)))
  const rose = new Set(recs.flatMap((r) => r.diff.empires?.rose ?? []))
  const prevRose = new Set(records.filter((r) => r.turn === turn - 1 && !r.takenBack).flatMap((r) => r.diff.empires?.rose ?? []))
  type Acc = { areas: Set<string>; front: number; support: number; n: number; ships: boolean; heldBefore: Map<string, string | null> }
  const by = new Map<string, Acc>()
  const acc = (e: string) => by.get(e) ?? (by.set(e, { areas: new Set(), front: 0, support: 0, n: 0, ships: false, heldBefore: new Map() }), by.get(e)!)
  const heldAtStart = (e: string) => new Set(start[e]?.held ?? [])
  const owner = new Map<string, string>()
  for (const [e, x] of Object.entries(start)) for (const a of x.held) owner.set(a, e)
  for (const r of recs) {
    for (const g of r.diff.moved ?? []) {
      if (contested.has(g.to) || heldAtStart(g.empire).has(g.to) || rose.has(g.empire)) continue
      const x = acc(g.empire)
      x.areas.add(g.to)
      const st = strengthOf(state, g.empire, g.type)
      x.front += st.front * g.n
      x.support += st.support * g.n
      x.n += g.n
      if (SHIP.has(g.type) || m.area.get(g.to)?.kind !== 'land') x.ships = true
      if (!x.heldBefore.has(g.to)) x.heldBefore.set(g.to, owner.get(g.to) ?? null)
    }
    for (const c of r.diff.control ?? []) {
      if (!c.to || c.to === 'kingdom' || contested.has(c.area) || heldAtStart(c.to).has(c.area) || rose.has(c.to)) continue
      const x = acc(c.to)
      x.areas.add(c.area)
      if (!x.heldBefore.has(c.area)) x.heldBefore.set(c.area, c.from)
    }
  }
  const out: Presence[] = []
  for (const [e, x] of [...by].sort(([a], [b]) => (a < b ? -1 : 1))) {
    const landAreas = [...x.areas].filter((a) => m.area.get(a)?.kind === 'land')
    const seaAreas = [...x.areas].filter((a) => m.area.get(a)?.kind !== 'land')
    if (!landAreas.length && !seaAreas.length) continue
    const own = start[e]
    const lines: string[] = []
    const held = heldAtStart(e)
    const near = landAreas.length > 0 && landAreas.every((a) => (m.neighbours.get(a) ?? []).some((n) => held.has(n)))
    const reach = x.ships ? PRESENCE.reach.sea : PRESENCE.reach.land
    lines.push(`reach: ${reach}; ${near ? PRESENCE.distance.near : x.ships ? PRESENCE.distance.sea : PRESENCE.distance.far}`)
    const spread = landAreas.length + seaAreas.length
    lines.push(spread === 1 ? PRESENCE.spread.one : spread === 2 ? PRESENCE.spread.two : PRESENCE.spread.many)
    if (x.n && own?.units) {
      const mine = (x.front + x.support) / x.n
      const all = (own.front + own.support) / own.units
      lines.push(`sent ${mine < all * 0.85 ? PRESENCE.commitment.humble : mine > all * 1.15 ? PRESENCE.commitment.best : PRESENCE.commitment.ordinary}`)
      const share = (x.front + x.support) / Math.max(1, own.front + own.support)
      const young = rose.has(e) || prevRose.has(e)
      lines.push(share >= 0.6 ? (young ? PRESENCE.share.mostYoung : PRESENCE.share.most) : share >= 0.3 ? PRESENCE.share.large : share >= 0.1 ? PRESENCE.share.part : PRESENCE.share.small)
      lines.push(x.front > x.support * 1.6 ? PRESENCE.balance.front : x.support > x.front * 1.6 ? PRESENCE.balance.support : PRESENCE.balance.whole)
      if (turn >= 3) {
        const borders = records.find((r) => r.turn === turn && r.reach)?.reach?.borders[e] ?? []
        const theirs = borders.map((b) => start[b]).filter((s) => s && s.units)
        if (theirs.length) {
          const avg = theirs.reduce((t, s) => t + (s.front + s.support) / s.units, 0) / theirs.length
          if (all > avg * 1.25) lines.push(PRESENCE.impression.ahead)
          else if (all < avg * 0.8) lines.push(PRESENCE.impression.behind)
        }
      }
    }
    const whose = landAreas.map((a) => {
      const was = x.heldBefore.get(a) ?? null
      return `${areaName(a)} (${was === null ? UNTRACKED.nobody : was === 'kingdom' ? UNTRACKED.kingdom : 'another empire’s'})`
    })
    const seas = seaAreas.map((a) => `the sea lanes of ${areaName(a)} (${(x.heldBefore.get(a) ?? null) === null ? 'worked by peoples outside any tracked state' : 'another empire’s'})`)
    // What kind of venture it was, rolled per people per turn: the qualities alone read as generic.
    const venture = weightedPick(VENTURES.map((v) => ({ item: v.id, weight: v.weight })), `${state.gameId}:venture:${turn}:${e}`)
    out.push({ empire: e, turn, areas: landAreas, lines: [`into ${[...whose, ...seas].join(', ')}`, ...(venture ? [`the kind of venture (rolled): ${venture}`] : []), ...lines] })
  }
  return out
}

/**
 * What became of earlier footholds by the end of `turn`: areas entered in
 * earlier turns (presenceOf), read from the record up to then (later turns
 * change how earlier moves read).
 */
export function footholdsBy(state: GameState, records: FeedRecord[], fromTurn: number, turn: number, areaName: (id: string) => string): string[] {
  const out: string[] = []
  const upTo = records.filter((r) => r.turn <= turn && !r.takenBack)
  for (let t = Math.max(1, fromTurn - 3); t < fromTurn; t++) {
    for (const p of presenceOf(state, records, t, areaName)) {
      for (const a of p.areas) {
        let holder: string | null = p.empire
        let built = false
        for (const r of upTo.filter((x) => x.turn > t)) {
          for (const c of r.diff.control ?? []) if (c.area === a) holder = c.to
          if ((r.diff.cities ?? []).some((c) => c.area === a && c.to > c.from) || (r.diff.forts ?? []).some((f) => f.area === a && f.now) || (r.diff.built ?? []).some((b) => b.area === a && b.empire === p.empire)) built = true
        }
        const word: keyof typeof PRESENCE.follows = holder !== p.empire ? 'faded' : built ? 'rooted' : 'outpost'
        out.push(`- \`empire:${p.empire}\` in ${areaName(a)} (entered turn ${t}): ${PRESENCE.follows[word]}`)
      }
    }
  }
  return out
}

// ---------------------------------------------------------------- lenses

/** Lenses the ledger used recently (its "Contests" lines, newest last), with the pairs they were used for. */
function recentLenses(ledger: string): { lens: string; line: string }[] {
  const section = /###\s*Contests\s*\n([\s\S]*?)(?=\n###|$)/i.exec(ledger)?.[1] ?? ''
  const lines = section.split('\n').filter((l) => /lens:/i.test(l)).slice(-LENS_RECENT.lines)
  return lines.map((line) => ({ lens: (/lens:\s*([^;|.)\n]+)/i.exec(line)?.[1] ?? '').trim().toLowerCase(), line }))
}

/** The game's own lenses, when the ledger's "Lenses" section lists three or more. */
function ledgerLenses(ledger: string): string[] {
  const section = /###\s*Lenses\s*\n([\s\S]*?)(?=\n###|$)/i.exec(ledger)?.[1] ?? ''
  const items = section.split('\n').map((l) => /^\s*-\s*([^:(_\n]+)/.exec(l)?.[1]?.trim() ?? '').filter(Boolean)
  return items.length >= 3 ? items : []
}

/**
 * The lens of each pair of empires that contested in `turn`: one per pair
 * per turn, every clash of theirs that turn being one struggle. A betrayal
 * in the record names it; otherwise a weighted roll away from recent kinds.
 */
export function lensesOf(state: GameState, records: FeedRecord[], turn: number, ledger: string): Map<string, string> {
  const out = new Map<string, string>()
  const recs = records.filter((r) => r.turn === turn && !r.takenBack)
  const pairs = new Set<string>()
  for (const r of recs) for (const b of r.battles ?? []) pairs.add(pairKey(b.active.empire, b.defender.empire))
  const betrayalAreas = new Set(state.game.chronicle.filter((e) => e.turn === turn && isBetrayal(e)).flatMap((e) => [...(e.areas ?? []), String(e.data?.target ?? '')]))
  const recent = recentLenses(ledger)
  const own = ledgerLenses(ledger)
  const pool = own.length ? own.map((id) => ({ id, weight: 1 })) : LENSES
  for (const pair of [...pairs].sort()) {
    const battles = recs.flatMap((r) => r.battles ?? []).filter((b) => pairKey(b.active.empire, b.defender.empire) === pair)
    if (battles.some((b) => betrayalAreas.has(b.area)) && pool.some((l) => l.id === 'betrayal')) {
      out.set(pair, 'betrayal')
      continue
    }
    const [a, b] = pair.split('|')
    const items = pool.map((l) => {
      const used = recent.filter((x) => x.lens === l.id.toLowerCase())
      const echo = used.some((x) => x.line.includes(a) && x.line.includes(b))
      return { item: l.id, weight: l.weight * (used.length && !echo ? LENS_RECENT.factor : 1) }
    })
    out.set(pair, weightedPick(items, `${state.gameId}:lens:${turn}:${pair}`) ?? 'war')
  }
  return out
}

export function pairKey(a: string, b: string): string {
  return a < b ? `${a}|${b}` : `${b}|${a}`
}

// ---------------------------------------------------------------- origins

/** The origin rolled for each empire that rose in `turn`, weighted by what the engine knows of its start. */
export function originsOf(state: GameState, records: FeedRecord[], turn: number): Map<string, string> {
  const out = new Map<string, string>()
  const m = indexMap(state.game.map)
  const recs = records.filter((r) => r.turn === turn && !r.takenBack)
  const start = startOf(records, turn)
  for (const r of recs) {
    for (const e of r.diff.empires?.rose ?? []) {
      const converts = (r.diff.converted ?? []).some((c) => c.to === e) || state.game.chronicle.some((x) => r.events.includes(x.seq) && x.kind === 'power' && x.data?.power === 'convertStart' && x.empires?.[0] === e)
      const gained = (r.diff.control ?? []).filter((c) => c.to === e)
      const taken = gained.some((c) => c.from && c.from !== 'kingdom')
      const areas = gained.map((c) => c.area)
      const neighbours = new Set<string>()
      for (const a of areas) for (const n of m.neighbours.get(a) ?? []) for (const [o, x] of Object.entries(start ?? {})) if (o !== e && x.held.includes(n)) neighbours.add(o)
      const coastal = areas.some((a) => m.coastal.has(a))
      const items = ORIGINS.map((o) => {
        let w = o.weight
        if (converts && o.converts) w *= o.converts
        if (taken && o.taken) w *= o.taken
        if (neighbours.size && o.neighbours) w *= o.neighbours * neighbours.size
        if (!neighbours.size && o.alone) w *= o.alone
        if (coastal && o.coastal) w *= o.coastal
        return { item: o.id, weight: w }
      })
      const pick = weightedPick(items, `${state.gameId}:origin:${e}`)
      if (pick) out.set(e, pick)
    }
  }
  return out
}

// ---------------------------------------------------------------- mechanics that are already a story

export function isBetrayal(e: ChronicleEvent): boolean {
  return (e.kind === 'event' && BETRAYAL_EVENTS.includes(String(e.data?.event ?? ''))) || (e.kind === 'power' && STORY_POWERS[String(e.data?.power ?? '')] === 'betrayal')
}

/** A tag for an event whose mechanics are already a story, or null. */
export function storyTag(e: ChronicleEvent): string | null {
  if (isBetrayal(e)) return 'a betrayal is in the record: tell the betrayal that is actually there'
  const kind = e.kind === 'power' ? STORY_POWERS[String(e.data?.power ?? '')] : undefined
  return kind ? `${kind} is in the record: tell it as it is` : null
}

/** "Held by nobody" and "a neutral kingdom" in engine text, as lands outside any tracked state. */
export function untracked(text: string): string {
  return text.replace(/\bheld by nobody\b/g, `among ${UNTRACKED.nobody}`).replace(/\ba neutral kingdom\b/g, UNTRACKED.kingdom).replace(/\bneutral kingdoms?\b/g, UNTRACKED.kingdom)
}

// ---------------------------------------------------------------- the story pass: weight and closings

/** How much an annal entry weighs, from its events: an empire ending, a new age or a capital lost is great. */
export function annalWeight(state: GameState, a: AnnalEntry): 'great' | 'notable' | 'minor' {
  const evs = state.game.chronicle.filter((e) => a.events.includes(e.seq))
  const capital = (e: ChronicleEvent) => /\bcapital\b[^.]*\b(falls|fell|lost|taken|captured|sacked|moves)\b|\b(loses|lost|takes|took) [^.]*\bcapital\b|\bno longer the capital\b/i.test(e.text)
  if (evs.some((e) => WEIGHT_KINDS.great.includes(e.kind) || capital(e))) return 'great'
  if (evs.some((e) => WEIGHT_KINDS.notable.includes(e.kind))) return 'notable'
  return 'minor'
}

/** Closings the notebook's "Closings" section recorded recently. */
function recentClosings(notebook: string): string[] {
  const section = /###\s*Closings\s*\n([\s\S]*?)(?=\n###|$)/i.exec(notebook)?.[1] ?? ''
  return section.split('\n').filter((l) => l.trim().startsWith('-')).slice(-CLOSING_RECENT.lines).map((l) => l.toLowerCase())
}

/** The closing move of each people's story in chapter `chapter`, rolled away from recent ones. */
export function closingsFor(gameId: string, chapter: number, empires: string[], notebook: string): Map<string, string> {
  const recent = recentClosings(notebook)
  const out = new Map<string, string>()
  const used: string[] = []
  for (const e of empires) {
    const items = CLOSINGS.map((c) => {
      const key = c.id.split(':')[0].toLowerCase()
      const n = recent.filter((l) => l.includes(key)).length + used.filter((u) => u === c.id).length
      return { item: c.id, weight: c.weight * (n ? CLOSING_RECENT.factor ** n : 1) }
    })
    const pick = weightedPick(items, `${gameId}:closing:${chapter}:${e}`) ?? CLOSINGS[0].id
    used.push(pick)
    out.set(e, pick)
  }
  return out
}

/**
 * The first sounds of the names minted for one people in one stretch, rolled
 * per game: without it independent runs mint the same names (round 3 of the
 * annals loop). Three distinct sounds.
 */
export function nameSounds(gameId: string, empires: string[], through: number): Map<string, string[]> {
  // One shuffle of the pool per stretch, dealt three sounds to each people in turn, so no two peoples share a sound.
  const pool = [...NAME_SOUNDS].map((x, i) => ({ x, k: unit(`${gameId}:names:${through}:${i}`) })).sort((a, b) => a.k - b.k).map((y) => y.x)
  const out = new Map<string, string[]>()
  empires.forEach((e, n) => out.set(e, [0, 1, 2].map((i) => pool[(n * 3 + i) % pool.length])))
  for (const [e, sounds] of out) noteRoll(() => ({ what: 'names', seed: `${gameId}:names:${through}:${e}`, chosen: sounds.join(', '), options: NAME_SOUNDS.map((x) => ({ item: x, weight: 1 })), note: 'one shuffle of the pool per stretch, dealt three sounds to each people in turn' }))
  return out
}
