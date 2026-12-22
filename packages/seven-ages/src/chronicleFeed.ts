// The narrative feed: a full, structured record of a game for the chronicle,
// derived by replay — one record per logged action, taken-back ones included.
//
// The engine's own chronicle events (GameData.chronicle) are the headlines:
// empires rising and falling, battles, leaders, ages, one line per chosen
// action. Everything in between (which units were built where, every move,
// the money, glory and levels before and after, the cards played) is not
// stored anywhere, but the game is event-sourced, so it can be rebuilt for
// any game, old ones included: rebuild genesis from the state itself, replay
// `actionHistory` entry by entry with the random numbers recorded on each
// (the same walk resolveHistory does, so undone entries are replayed from
// the position they were played at), and diff a small snapshot of the state
// before and after each one. Nothing new is stored and no rule changes.
//
// Each record carries: the actor, the action as submitted (narrative actions
// shortened — the chapter text is not repeated), the engine's narration of it
// (`GameData.lastEvents`), the chronicle events it produced, a typed diff,
// battles in detail (forces, card values, totals, modifiers, losses, the
// leaders present, the result), the entity ids it touches
// (chronicleEntities.ts), and `takenBack` when an undo took it back. The first
// record of each turn also carries who could reach whom as the turn began
// (`reach`: Range and shared borders), for the brief's "Turn by turn"
// (chronicleTurns.ts); it stays out of the JSON lines.
//
// Two renderers: compact JSON lines (for Claude) and readable Markdown (for
// players). Both are deterministic: same state, same text.
//
// A private note's text is never in a record's `action`: it is kept apart
// (`privateText`, never rendered), and `recordsForViewer` puts it back only
// for its author, or for everyone once the game is over. `feedBuilder` keeps
// a feed and replays only what was added since, for a view's repeated copies.
//
// Replay needs the state's full log and `setupRandom`: a redacted viewer's
// state (hidden information) can't be replayed, and the feed then reports a
// `problem` and stops (AI narrative is off for hidden-information games).
// Pure — no React, no I/O; the SDK's registry must hold the game (it does
// wherever rules run).

import { applyLoggedAction, createNewGame, resolveHistory, stepsOf, type LoggedAction } from '@game-platform/sdk'
import { entityId, type PastLeaders } from './chronicleEntities.ts'
import { ageOf } from './data/progress.ts'
import { parseCounterSet, STATS, UNIT_TYPES } from './data/units.ts'
import { cardById, cardsInSets, hasCard } from './data/cards/index.ts'
import { areasOf as empireAreas, inRangeOfEmpire, ix, statsOf } from './engine/query.ts'
import { contextFor, type GameState } from './rules.ts'
import type { ConflictRound, GameAction, GameData } from './types.ts'

// ---------------------------------------------------------------- types

export interface UnitGroup {
  empire: string
  type: string
  area: string
  n: number
}

export interface MoveGroup {
  empire: string
  type: string
  from: string
  to: string
  n: number
}

export interface LeaderRef {
  id: string
  name: string
  empire: string
  area: string
}

export type Change<T> = [before: T, after: T]

export interface FeedDiff {
  built?: UnitGroup[]
  lost?: UnitGroup[]
  moved?: MoveGroup[]
  /** Units that changed type in place (modernised, upgraded). */
  modernised?: { empire: string; from: string; to: string; area: string; n: number }[]
  /** Units that changed owner (converted at an empire's start, a new dynasty...). */
  converted?: { from: string; to: string; type: string; area: string; n: number }[]
  money?: Record<string, Change<number>>
  glory?: Record<string, Change<number>>
  levels?: Record<string, Change<number>>
  elites?: Record<string, Change<number>>
  /** Cards in each player's hand (counts only). */
  hands?: Record<string, Change<number>>
  control?: { area: string; from: string | null; to: string | null }[]
  cities?: { area: string; from: number; to: number }[]
  capitals?: { empire: string; from: string | null; to: string | null }[]
  forts?: { area: string; now: boolean }[]
  /** Area disorder (unrest in a map area; not a battle's conflict disorder): fallen into it (`now`, with the engine's reason) or calmed. */
  areaDisorder?: { area: string; now: boolean; why?: string }[]
  temples?: { area: string; from: string | null; to: string | null }[]
  /** Artefacts, religions and governments on empire cards. */
  artefacts?: { empire: string; gained: string[]; lost: string[] }[]
  /** Artefact markers placed in (or gone from) map areas. */
  mapArtefacts?: { area: string; gained: string[]; lost: string[] }[]
  leaders?: { rose?: LeaderRef[]; lost?: LeaderRef[]; moved?: (LeaderRef & { from: string })[] }
  empires?: { rose?: string[]; fell?: string[] }
}

export interface BattleSide {
  empire: string
  /** Units in the area when the battle began, by type. */
  forces: Record<string, number>
  /**
   * The same army unit by unit, with its counter set and its front/support
   * strength as printed (before this battle's modifiers), strongest first:
   * what the army was made of, not only how many.
   */
  army?: { type: string; set: string; front: number; support: number }[]
  leaders: string[]
  /** The leaders present, named, with their kinds (a tactician can lead the charge). */
  leaderDetail?: { id: string; name: string; types: string[] }[]
  lost: number
}

export interface BattleRound {
  round: number
  active: BattleRoundSide
  defender: BattleRoundSide
  loser: ConflictRound['loser']
  /** How far apart the totals were (0 = a tie: both lose, unless led by a tactician). */
  margin: number
  /**
   * What decided the round: each named part of the winner's total without
   * which the round would have been tied or lost — `cards` (both cards taken
   * away), `terrain`, `fort`, `city`, `river or crossing`, `invasion`, `age`,
   * `elites`, `conflict disorder`. Empty when the armies alone decided it.
   */
  decidedBy?: string[]
}

export interface BattleRoundSide {
  card: number
  total: number
  units: string[]
  tactician: boolean
  /** Share of the game's deck (in %) with a lower value than this side's card: how lucky the pick was. */
  cardBetterThan?: number
  /** The committed units as they fought this round: front line, then support, with the value each counted for. */
  line?: { type: string; role: 'front' | 'support'; value: number }[]
  /** The units' part of the total (rounded). */
  unitTotal?: number
  /** Modifiers in this side's total. The engine's "opponent’s conflict disorder" is relabelled with whose markers they are. */
  modifiers?: [string, number][]
  /** The engine's notes on rules that changed the count without a bonus (a front halved against horsemen, a city ignored by siege engines). */
  notes?: string[]
  /** Its units in the area held back this round. */
  reserve?: string[]
  /** Its units that fought in earlier rounds and are set aside until everything has fought (06.042). */
  earlier?: string[]
  /** Units it lost this round (every committed unit of a round's loser). */
  lost?: string[]
  /** Its tactician led this round's charge and fell with it. */
  tacticianFell?: true
  /**
   * Conflict disorder markers the OTHER side carries this round (06.044: a
   * side that committed every unit in earlier rounds takes one and starts
   * over); this side's bonus for them is in `modifiers`. Not area disorder.
   */
  opponentConflictDisorder?: { empire: string; bonus: number }
}

export interface BattleContext {
  /** Areas the attacker's units moved in from this turn (most first), and how they came. */
  approach?: { from: string[]; bySea?: true; acrossRiver?: true }
  /** Who held the area before the battle ('kingdom' for a neutral kingdom, null for nobody). */
  heldBy: string | null
  /** The empire whose capital, or homeland, the area was. */
  capitalOf?: string
  homelandOf?: string
  /** Units in the area against all the empire's units on the map, per side ([here, total]). */
  share: { active: [number, number]; defender: [number, number] }
  /** Earlier battles (event numbers) between the same two empires, and in this area. */
  betweenThem: number[]
  here: number[]
  /**
   * What the same action changed for this area and these two empires: the
   * area changing hands, falling into disorder, the empires' levels and
   * glory, an empire falling. (Shared by the battles of one action.)
   */
  ledTo?: { control?: [string | null, string | null]; disorder?: string; levels?: Record<string, Change<number>>; glory?: Record<string, Change<number>>; fell?: string[] }
}

export interface BattleRecord {
  /** The chronicle event (kind 'battle') that recorded it. */
  event: number
  area: string
  terrain: string | null
  city: number
  fort: boolean
  active: BattleSide
  defender: BattleSide
  rounds: BattleRound[]
  /** 'active', 'defender', or null when both sides were destroyed. */
  winner: 'active' | 'defender' | null
  /** The card values in this game's deck, for reading a pick (low, middling, high). */
  deck?: { min: number; median: number; max: number }
  /**
   * The setting, for reading what the forces stood for and what led to the
   * fight: where the attackers came from (and whether by sea or across a
   * river), who held the area and whether it was someone's capital or
   * homeland, how much of each empire's army was here, and the history
   * between the two (earlier battles between them, earlier battles here).
   */
  context?: BattleContext
  /** What came of it, from the same action's chronicle events in this area (retreats, pursuit, an elite marker lost, a capital falling, a leader lost, disorder). */
  aftermath?: { event: number; kind: string; text: string }[]
  text: string
}

export interface FeedRecord {
  /** Index into `actionHistory`. */
  i: number
  turn: number
  phase: string | null
  /** The player who submitted it. */
  actor: string
  /** The action as submitted (narrative actions shortened). */
  action: Record<string, unknown>
  /** The engine's narration of it. */
  narration: string[]
  /** Chronicle events (ChronicleEvent.seq) it produced. */
  events: number[]
  diff: FeedDiff
  battles?: BattleRecord[]
  /** Undone, and not redone: a move made and then taken back. */
  takenBack?: true
  /** Entity ids it touches (chronicleEntities.ts), sorted. */
  entities: string[]
  /** When it was submitted (LoggedAction.timestamp) — for interleaving chat; not in the JSON lines. */
  at: string
  /** A private note's text, kept out of `action`: only recordsForViewer puts it back, for its author or once the game is over. Never rendered. */
  privateText?: string
  /** On the first record of a turn: who could reach whom as the turn began (chronicleTurns.ts). Not in the JSON lines. */
  reach?: Reach
  /** On the first record of a turn: each empire's strength and lands as the turn began (chronicleReadings.ts reads presence from it). Not in the JSON lines. */
  start?: TurnStart
}

/** Per empire as a turn began: the printed front and support of all its units, how many, the areas it held, and its level. */
export type TurnStart = Record<string, { front: number; support: number; units: number; held: string[]; level: number }>

/** Each empire's strength and lands in `state` (the first record of a turn keeps it). */
export function turnStartOf(state: GameState): TurnStart {
  const g = state.game
  const out: TurnStart = {}
  for (const e of Object.values(g.empires)) out[e.id] = { front: 0, support: 0, units: 0, held: [], level: e.level }
  for (const u of Object.values(g.units)) {
    const x = out[u.empireId]
    if (!x) continue
    const shade = u.set === 'kingdom' ? 'striped' : parseCounterSet(u.set).shade
    const st = STATS[u.type]?.[shade]
    x.front += st?.front ?? 0
    x.support += st?.support ?? 0
    x.units += 1
  }
  for (const [id, a] of Object.entries(g.areas)) if (a.heldBy && out[a.heldBy]) out[a.heldBy].held.push(id)
  for (const x of Object.values(out)) x.held.sort(cmp)
  return out
}

/** Per empire: the empires in its Range (05.002), and those whose areas border its own. Sorted ids. */
export interface Reach {
  inRange: Record<string, string[]>
  borders: Record<string, string[]>
}

export interface NarrativeFeed {
  records: FeedRecord[]
  /** Every leader seen during the game (living or not), for entity listings. */
  leaders: PastLeaders
  /** Names of every empire seen during the game (fallen and taken-back ones too). */
  empireNames: Record<string, string>
  /** Why the feed stops early (a log that can't be replayed here), or null. */
  problem: string | null
}

// ---------------------------------------------------------------- snapshots

interface Snap {
  units: Record<string, { area: string; empire: string; type: string }>
  empires: Record<string, { name: string; level: number; money: number; capital: string | null; elites: number; cardArtefacts: string[] }>
  glory: Record<string, number>
  hands: Record<string, number>
  areas: Record<string, { heldBy: string | null; city: number; fort: boolean; disordered: boolean; temple: string | null; artefacts: string[] }>
  leaders: Record<string, LeaderRef>
  lastEvent: number
}

function snap(g: GameData): Snap {
  const units: Snap['units'] = {}
  for (const u of Object.values(g.units)) units[u.id] = { area: u.area, empire: u.empireId, type: u.type }
  const empires: Snap['empires'] = {}
  for (const e of Object.values(g.empires)) empires[e.id] = { name: e.name, level: e.level, money: e.money, capital: e.capital, elites: e.elites, cardArtefacts: [...e.cardArtefacts] }
  const glory: Snap['glory'] = {}
  const hands: Snap['hands'] = {}
  for (const [id, p] of Object.entries(g.players)) {
    glory[id] = p.glory
    hands[id] = p.hand.length
  }
  const areas: Snap['areas'] = {}
  for (const [id, a] of Object.entries(g.areas)) {
    areas[id] = { heldBy: a.heldBy, city: a.city, fort: a.fort, disordered: a.disordered, temple: a.temple ? `${a.temple.religion}:${a.temple.empireId}` : null, artefacts: a.artefacts.map((x) => x.id) }
  }
  const leaders: Snap['leaders'] = {}
  for (const l of Object.values(g.leaders)) leaders[l.id] = { id: l.id, name: l.name, empire: l.empireId, area: l.area }
  return { units, empires, glory, hands, areas, leaders, lastEvent: g.chronicle[g.chronicle.length - 1]?.seq ?? 0 }
}

const cmp = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0)

function group<T>(items: T[], key: (t: T) => string, make: (t: T, n: number) => T & { n: number }): (T & { n: number })[] {
  const counts = new Map<string, { item: T; n: number }>()
  for (const it of items) {
    const k = key(it)
    const c = counts.get(k)
    if (c) c.n += 1
    else counts.set(k, { item: it, n: 1 })
  }
  return [...counts.keys()].sort(cmp).map((k) => make(counts.get(k)!.item, counts.get(k)!.n))
}

function changes(before: Record<string, number>, after: Record<string, number>): Record<string, Change<number>> | undefined {
  const out: Record<string, Change<number>> = {}
  for (const k of [...new Set([...Object.keys(before), ...Object.keys(after)])].sort(cmp)) {
    if (before[k] !== after[k] && before[k] !== undefined && after[k] !== undefined) out[k] = [before[k], after[k]]
  }
  return Object.keys(out).length ? out : undefined
}

function pick<T>(rec: Record<string, T>, f: (t: T) => number): Record<string, number> {
  return Object.fromEntries(Object.entries(rec).map(([k, v]) => [k, f(v)]))
}

function diffSnaps(b: Snap, a: Snap): FeedDiff {
  const d: FeedDiff = {}
  const built: Omit<UnitGroup, 'n'>[] = []
  const lost: Omit<UnitGroup, 'n'>[] = []
  const moved: Omit<MoveGroup, 'n'>[] = []
  const modernised: { empire: string; from: string; to: string; area: string }[] = []
  const converted: { from: string; to: string; type: string; area: string }[] = []
  for (const id of Object.keys(a.units)) {
    const now = a.units[id]
    const was = b.units[id]
    if (!was) {
      built.push({ empire: now.empire, type: now.type, area: now.area })
      continue
    }
    if (was.empire !== now.empire) converted.push({ from: was.empire, to: now.empire, type: now.type, area: now.area })
    else if (was.type !== now.type) modernised.push({ empire: now.empire, from: was.type, to: now.type, area: now.area })
    if (was.area !== now.area) moved.push({ empire: now.empire, type: now.type, from: was.area, to: now.area })
  }
  for (const id of Object.keys(b.units)) if (!a.units[id]) lost.push({ ...b.units[id] })
  const unitKey = (u: Omit<UnitGroup, 'n'>) => `${u.empire}|${u.area}|${u.type}`
  if (built.length) d.built = group(built, unitKey, (u, n) => ({ ...u, n }))
  if (lost.length) d.lost = group(lost, unitKey, (u, n) => ({ ...u, n }))
  if (moved.length) d.moved = group(moved, (m) => `${m.empire}|${m.from}|${m.to}|${m.type}`, (m, n) => ({ ...m, n }))
  if (modernised.length) d.modernised = group(modernised, (m) => `${m.empire}|${m.area}|${m.from}|${m.to}`, (m, n) => ({ ...m, n }))
  if (converted.length) d.converted = group(converted, (m) => `${m.from}|${m.to}|${m.area}|${m.type}`, (m, n) => ({ ...m, n }))

  const money = changes(pick(b.empires, (e) => e.money), pick(a.empires, (e) => e.money))
  if (money) d.money = money
  const glory = changes(b.glory, a.glory)
  if (glory) d.glory = glory
  const levels = changes(pick(b.empires, (e) => e.level), pick(a.empires, (e) => e.level))
  if (levels) d.levels = levels
  const elites = changes(pick(b.empires, (e) => e.elites), pick(a.empires, (e) => e.elites))
  if (elites) d.elites = elites
  const hands = changes(b.hands, a.hands)
  if (hands) d.hands = hands

  const areaIds = Object.keys(a.areas).sort(cmp)
  const control: NonNullable<FeedDiff['control']> = []
  const cities: NonNullable<FeedDiff['cities']> = []
  const forts: NonNullable<FeedDiff['forts']> = []
  const disorder: NonNullable<FeedDiff['areaDisorder']> = []
  const temples: NonNullable<FeedDiff['temples']> = []
  const mapArtefacts: NonNullable<FeedDiff['mapArtefacts']> = []
  for (const id of areaIds) {
    const x = b.areas[id]
    const y = a.areas[id]
    if (!x) continue
    if (x.heldBy !== y.heldBy) control.push({ area: id, from: x.heldBy, to: y.heldBy })
    if (x.city !== y.city) cities.push({ area: id, from: x.city, to: y.city })
    if (x.fort !== y.fort) forts.push({ area: id, now: y.fort })
    if (x.disordered !== y.disordered) disorder.push({ area: id, now: y.disordered })
    if (x.temple !== y.temple) temples.push({ area: id, from: x.temple, to: y.temple })
    const gained = minus(y.artefacts, x.artefacts)
    const gone = minus(x.artefacts, y.artefacts)
    if (gained.length || gone.length) mapArtefacts.push({ area: id, gained, lost: gone })
  }
  if (control.length) d.control = control
  if (cities.length) d.cities = cities
  if (forts.length) d.forts = forts
  if (disorder.length) d.areaDisorder = disorder
  if (temples.length) d.temples = temples
  if (mapArtefacts.length) d.mapArtefacts = mapArtefacts

  const capitals: NonNullable<FeedDiff['capitals']> = []
  const artefacts: NonNullable<FeedDiff['artefacts']> = []
  for (const id of Object.keys(a.empires).sort(cmp)) {
    const x = b.empires[id]
    const y = a.empires[id]
    if (!x) continue
    if (x.capital !== y.capital) capitals.push({ empire: id, from: x.capital, to: y.capital })
    const gained = minus(y.cardArtefacts, x.cardArtefacts)
    const gone = minus(x.cardArtefacts, y.cardArtefacts)
    if (gained.length || gone.length) artefacts.push({ empire: id, gained, lost: gone })
  }
  if (capitals.length) d.capitals = capitals
  if (artefacts.length) d.artefacts = artefacts

  const rose = Object.keys(a.empires).filter((id) => !b.empires[id]).sort(cmp)
  const fell = Object.keys(b.empires).filter((id) => !a.empires[id]).sort(cmp)
  if (rose.length || fell.length) d.empires = { ...(rose.length ? { rose } : {}), ...(fell.length ? { fell } : {}) }

  const lr = Object.keys(a.leaders).filter((id) => !b.leaders[id]).sort(cmp).map((id) => a.leaders[id])
  const ll = Object.keys(b.leaders).filter((id) => !a.leaders[id]).sort(cmp).map((id) => b.leaders[id])
  const lm = Object.keys(a.leaders).filter((id) => b.leaders[id] && b.leaders[id].area !== a.leaders[id].area).sort(cmp).map((id) => ({ ...a.leaders[id], from: b.leaders[id].area }))
  if (lr.length || ll.length || lm.length) d.leaders = { ...(lr.length ? { rose: lr } : {}), ...(ll.length ? { lost: ll } : {}), ...(lm.length ? { moved: lm } : {}) }
  return d
}

function minus(xs: string[], ys: string[]): string[] {
  const left = [...ys]
  const out: string[] = []
  for (const x of xs) {
    const i = left.indexOf(x)
    if (i >= 0) left.splice(i, 1)
    else out.push(x)
  }
  return out
}

// ---------------------------------------------------------------- actions, battles, entities

const SHORTEN: Record<string, (a: Record<string, unknown>) => Record<string, unknown>> = {
  CHRONICLE: (a) => ({ type: a.type, playerId: a.playerId, title: a.title, coversThroughEvent: a.coversThroughEvent, ...(a.notebook !== undefined ? { notebook: 'updated' } : {}), ...(Array.isArray(a.segments) ? { segments: a.segments.length } : {}) }),
  NOTEBOOK: (a) => ({ type: a.type, playerId: a.playerId, length: String(a.text ?? '').length }),
  CHRONICLE_IMAGE: (a) => ({ type: a.type, playerId: a.playerId, entityId: a.entityId, media: a.media }),
  CHRONICLE_RETELLING: (a) => ({ type: a.type, playerId: a.playerId, entityId: a.entityId, title: a.title }),
  CHRONICLE_ARTICLE: (a) => ({ type: a.type, playerId: a.playerId, entityId: a.entityId, title: a.title }),
  CHRONICLE_ANNALS: (a) => ({ type: a.type, playerId: a.playerId, coversThroughEvent: a.coversThroughEvent, entries: Array.isArray(a.entries) ? a.entries.length : 0 }),
  CHRONICLE_ARCS: (a) => ({ type: a.type, playerId: a.playerId, entries: Array.isArray(a.entries) ? a.entries.length : 0 }),
}

/** The action for the feed: narrative ones shortened, a private note without its text, private stances without what they set (kept apart as `privateText`, see recordsForViewer). */
function actionForFeed(action: GameAction): Record<string, unknown> {
  const a = action as unknown as Record<string, unknown>
  if (a.type === 'NOTE' && a.private) return { type: 'NOTE', playerId: a.playerId, private: true, ...(a.empireId ? { empireId: a.empireId } : {}), ...(a.plan ? { plan: a.plan } : {}) }
  // Private stances (stances.ts) go nowhere in the feed: Frame reads them from the state.
  if (a.type === 'STANCE' && a.private) return { type: 'STANCE', playerId: a.playerId, private: true }
  return SHORTEN[String(a.type)]?.(a) ?? a
}

/** Card ids an action names (cardId anywhere in it, a sub-deck pick, discards). */
function cardsOf(action: unknown): number[] {
  const out: number[] = []
  const walk = (x: unknown, key: string | null) => {
    if (typeof x === 'number' && (key === 'cardId' || key === 'middle' || key === 'discard')) out.push(x)
    else if (Array.isArray(x)) for (const v of x) walk(v, key)
    else if (x && typeof x === 'object') for (const [k, v] of Object.entries(x)) walk(v, k)
  }
  walk(action, null)
  return out
}

function areasOf(action: unknown): string[] {
  const out: string[] = []
  const walk = (x: unknown, key: string | null) => {
    if (typeof x === 'string' && (key === 'area' || key === 'path' || key === 'areas' || key === 'homeland' || key === 'secondArea')) out.push(x)
    else if (Array.isArray(x)) for (const v of x) walk(v, key)
    else if (x && typeof x === 'object') for (const [k, v] of Object.entries(x)) walk(v, k)
  }
  walk(action, null)
  return out
}

function battlesOf(before: GameState, after: GameState, events: number[]): BattleRecord[] {
  const g = after.game
  const out: BattleRecord[] = []
  const step = before.game.step
  const conflict = step.kind === 'conflicts' ? step.conflict : null
  let deck: DeckValues | null = null
  for (const seq of events) {
    const ev = g.chronicle.find((e) => e.seq === seq)
    if (!ev || ev.kind !== 'battle') continue
    deck ??= deckValues(after)
    const area = ev.areas?.[0] ?? conflict?.area ?? ''
    const data = (ev.data ?? {}) as { rounds?: ConflictRound[]; losses?: { active: number; defender: number }; winner?: 'active' | 'defender' | null }
    const activeId = conflict && conflict.area === area ? conflict.active.empireId : (ev.empires?.[0] ?? 'kingdom')
    const defenderId = conflict && conflict.area === area ? conflict.defender.empireId : (ev.empires?.[1] ?? 'kingdom')
    const side = (empire: string, lost: number, first?: ConflictRound['active']['detail']): BattleSide => {
      const forces: Record<string, number> = {}
      let army: NonNullable<BattleSide['army']>
      // The forces at the start of the battle: round 1's committed units plus its reserve. The state before this
      // action may already be after earlier rounds' losses (a battle can span several actions).
      if (first?.reserve) {
        army = [...first.units.map((u) => ({ type: u.type, set: u.set ?? '', front: u.front ?? 0, support: u.support ?? 0 })), ...first.reserve.map((u) => ({ type: u.type, set: u.set, front: u.front, support: u.support }))]
      } else {
        army = Object.values(before.game.units)
          .filter((u) => u.area === area && u.empireId === empire)
          .map((u) => ({ type: u.type, set: u.set, front: statsOf(u).front, support: statsOf(u).support }))
      }
      army.sort((x, y) => y.front + y.support - (x.front + x.support) || cmp(x.type, y.type) || cmp(x.set, y.set))
      for (const u of army) forces[u.type] = (forces[u.type] ?? 0) + 1
      const present = Object.values(before.game.leaders).filter((l) => l.area === area && l.empireId === empire).sort((x, y) => cmp(x.id, y.id))
      return {
        empire,
        forces: Object.fromEntries(Object.entries(forces).sort(([x], [y]) => cmp(x, y))),
        ...(army.length ? { army } : {}),
        leaders: present.map((l) => l.id),
        ...(present.length ? { leaderDetail: present.map((l) => ({ id: l.id, name: l.name, types: [...l.types] })) } : {}),
        lost,
      }
    }
    const mapArea = g.map.areas.find((x) => x.id === area)
    const st = before.game.areas[area]
    const aftermath = g.chronicle
      .filter((e) => events.includes(e.seq) && e.seq !== seq && e.kind !== 'battle' && e.kind !== 'action' && (e.areas ?? []).includes(area))
      .map((e) => ({ event: e.seq, kind: e.kind, text: e.text }))
    out.push({
      event: seq,
      area,
      terrain: mapArea?.terrain ?? null,
      city: st?.city ?? 0,
      fort: st?.fort ?? false,
      active: side(activeId, data.losses?.active ?? 0, data.rounds?.[0]?.active.detail),
      defender: side(defenderId, data.losses?.defender ?? 0, data.rounds?.[0]?.defender.detail),
      rounds: (data.rounds ?? []).map((r) => {
        const loses = (which: 'active' | 'defender') => r.loser === which || (r.loser === 'both' && !r[which].tactician)
        const decidedBy = deciders(r)
        return {
          round: r.round,
          active: roundSide(r.active, defenderId, deck!, loses('active')),
          defender: roundSide(r.defender, activeId, deck!, loses('defender')),
          loser: r.loser,
          margin: Math.abs(r.active.total - r.defender.total),
          ...(decidedBy.length ? { decidedBy } : {}),
        }
      }),
      winner: data.winner ?? null,
      deck: { min: deck.min, median: deck.median, max: deck.max },
      ...(aftermath.length ? { aftermath } : {}),
      text: ev.text,
    })
  }
  return out
}

interface DeckValues {
  sorted: number[]
  min: number
  median: number
  max: number
}

/** The card values of this game's deck (its card sets plus any cards it added), sorted. */
function deckValues(state: GameState): DeckValues {
  const ids = new Set<number>([...cardsInSets(state.options.cardSets ?? []), ...(state.game.cardIds ?? [])])
  const sorted = [...ids].filter(hasCard).map((id) => cardById(id).value).sort((x, y) => x - y)
  if (!sorted.length) return { sorted, min: 0, median: 0, max: 0 }
  return { sorted, min: sorted[0], median: sorted[Math.floor(sorted.length / 2)], max: sorted[sorted.length - 1] }
}

/** Share of the deck (in %) with a value below `value`. */
function betterThan(deck: DeckValues, value: number): number {
  if (!deck.sorted.length) return 0
  return Math.round((100 * deck.sorted.filter((v) => v < value).length) / deck.sorted.length)
}

/** A battle's setting (BattleContext), from the state before it and the records so far. */
function battleContext(b: BattleRecord, before: GameState, records: FeedRecord[], turn: number, diff: FeedDiff): BattleContext {
  const g = before.game
  const step = g.step
  const conflict = step.kind === 'conflicts' && step.conflict?.area === b.area ? step.conflict : null
  const from = new Map<string, number>()
  for (const r of [...records.filter((x) => x.turn === turn && !x.takenBack), { diff } as FeedRecord]) {
    for (const m of r.diff.moved ?? []) if (m.to === b.area && m.empire === b.active.empire && m.from !== b.area) from.set(m.from, (from.get(m.from) ?? 0) + m.n)
  }
  const mem = g.moveMemory
  const bySea = !!mem?.invaded.includes(b.area)
  const acrossRiver = !!mem?.crossed.includes(b.area)
  const approach = from.size || bySea || acrossRiver ? { from: [...from].sort((x, y) => y[1] - x[1] || cmp(x[0], y[0])).map(([a]) => a), ...(bySea ? { bySea: true as const } : {}), ...(acrossRiver ? { acrossRiver: true as const } : {}) } : undefined
  // The army as the battle began (a battle can span several actions, so the state before this one may be after
  // earlier rounds' losses), against everything else the empire has on the map.
  const count = (side: BattleSide): [number, number] => {
    const here = side.army?.length ?? Object.values(side.forces).reduce((x, y) => x + y, 0)
    // Neutral kingdoms are not one army: count only the units here.
    if (side.empire === 'kingdom') return [here, here]
    return [here, here + Object.values(g.units).filter((u) => u.empireId === side.empire && u.area !== b.area).length]
  }
  const capitalOf = Object.values(g.empires).find((e) => e.capital === b.area)?.id
  const homelandOf = Object.values(g.empires).find((e) => e.homeland === b.area)?.id
  const earlier = records.filter((r) => !r.takenBack).flatMap((r) => r.battles ?? [])
  const pair = new Set([b.active.empire, b.defender.empire])
  return {
    ...(approach ? { approach } : {}),
    heldBy: conflict ? conflict.controllerBefore : (g.areas[b.area]?.heldBy ?? null),
    ...(capitalOf ? { capitalOf } : {}),
    ...(homelandOf ? { homelandOf } : {}),
    share: { active: count(b.active), defender: count(b.defender) },
    betweenThem: earlier.filter((x) => pair.has(x.active.empire) && pair.has(x.defender.empire) && x.active.empire !== x.defender.empire).map((x) => x.event),
    here: earlier.filter((x) => x.area === b.area).map((x) => x.event),
    ...ledTo(b, diff),
  }
}

function ledTo(b: BattleRecord, diff: FeedDiff): Pick<BattleContext, 'ledTo'> {
  const them = [b.active.empire, b.defender.empire]
  const pick = (r?: Record<string, Change<number>>) => {
    const out = Object.fromEntries(Object.entries(r ?? {}).filter(([e]) => them.includes(e)))
    return Object.keys(out).length ? out : undefined
  }
  const control = diff.control?.find((c) => c.area === b.area)
  const disorder = diff.areaDisorder?.find((d) => d.area === b.area && d.now)
  const levels = pick(diff.levels)
  const glory = pick(diff.glory)
  const fell = (diff.empires?.fell ?? []).filter((e) => them.includes(e))
  const out = {
    ...(control ? { control: [control.from, control.to] as [string | null, string | null] } : {}),
    ...(disorder ? { disorder: disorder.why ?? 'unrest' } : {}),
    ...(levels ? { levels } : {}),
    ...(glory ? { glory } : {}),
    ...(fell.length ? { fell } : {}),
  }
  return Object.keys(out).length ? { ledTo: out } : {}
}

/** Modifier groups for `decidedBy`: which part of a total a modifier label belongs to. */
function modifierGroup(label: string): string | null {
  if (label.startsWith('terrain')) return 'terrain'
  if (label === 'fort') return 'fort'
  if (label === 'city') return 'city'
  if (label === 'river or crossing') return 'river or crossing'
  if (label === 'invasion') return 'invasion'
  if (/ages? ahead$/.test(label)) return 'age'
  if (label === 'elite markers') return 'elites'
  if (label === OPPONENT_CONFLICT_DISORDER) return 'conflict disorder'
  return null
}

/**
 * The parts of the winner's total without which a round would have been tied
 * or lost: both cards (luck), or one of the winner's modifier groups. A tie
 * has no winner and so nothing decided it.
 */
function deciders(r: ConflictRound): string[] {
  if (r.loser !== 'active' && r.loser !== 'defender') return []
  const win = r.loser === 'active' ? r.defender : r.active
  const lose = r.loser === 'active' ? r.active : r.defender
  const out: string[] = []
  if (win.total - win.card <= lose.total - lose.card) out.push('cards')
  const groups = new Map<string, number>()
  for (const m of win.detail?.modifiers ?? []) {
    const k = modifierGroup(m.label)
    if (k && m.value) groups.set(k, (groups.get(k) ?? 0) + m.value)
  }
  for (const [k, v] of groups) if (win.total - v <= lose.total) out.push(k)
  return out
}

/** The engine's label for the bonus a side gets for its opponent's conflict disorder markers (engine/conflict.ts). */
const OPPONENT_CONFLICT_DISORDER = 'opponent’s conflict disorder'

/**
 * One side of a round. `opponent` is the other side's empire: the engine
 * labels the conflict-disorder bonus only "opponent’s", which a reader (and
 * Claude) easily pins on the wrong side or confuses with area disorder, so
 * the record names whose markers they are.
 */
function roundSide(s: ConflictRound['active'], opponent: string, deck: DeckValues, lost: boolean): BattleRoundSide {
  let disorder: BattleRoundSide['opponentConflictDisorder']
  const d = s.detail
  const mods = d?.modifiers
    .filter((m) => m.value !== 0)
    .map((m): [string, number] => {
      if (m.label !== OPPONENT_CONFLICT_DISORDER) return [m.label, m.value]
      disorder = { empire: opponent, bonus: m.value }
      return [`conflict disorder markers on ${opponent} (06.044)`, m.value]
    })
  // A modifier of 0 is the engine's note of a rule that changed the count (a front halved, a city ignored by siege engines).
  const notes = d?.modifiers.filter((m) => m.value === 0).map((m) => m.label) ?? []
  const card = d?.cardValue ?? s.card
  const units = d ? d.units.map((u) => u.type) : s.units
  return {
    card,
    ...(deck.sorted.length ? { cardBetterThan: betterThan(deck, card) } : {}),
    total: s.total,
    units,
    tactician: s.tactician,
    ...(d ? { line: d.units.map((u) => ({ type: u.type, role: u.role, value: u.value })), unitTotal: d.unitTotal } : {}),
    ...(mods?.length ? { modifiers: mods } : {}),
    ...(notes.length ? { notes } : {}),
    ...(d?.reserve?.length ? { reserve: d.reserve.map((u) => u.type) } : {}),
    ...(d?.earlier?.length ? { earlier: d.earlier.map((u) => u.type) } : {}),
    ...(lost && units.length ? { lost: units } : {}),
    ...(lost && s.tactician ? { tacticianFell: true as const } : {}),
    ...(disorder ? { opponentConflictDisorder: disorder } : {}),
  }
}

function entitiesOf(actor: string, action: GameAction, d: FeedDiff, battles: BattleRecord[], after: GameState, events: number[]): string[] {
  const ids = new Set<string>([entityId.player(actor)])
  const emp = (e: string | null | undefined) => {
    if (e) ids.add(entityId.empire(e))
  }
  const area = (a: string | null | undefined) => {
    if (a) ids.add(entityId.area(a))
  }
  const a = action as unknown as Record<string, unknown>
  if (typeof a.empireId === 'string') emp(a.empireId)
  if (typeof a.partner === 'string' && a.partner !== 'deck') emp(a.partner)
  if (typeof a.fromEmpireId === 'string') emp(a.fromEmpireId)
  if (typeof a.secondEmpireId === 'string') emp(a.secondEmpireId)
  for (const c of cardsOf(action)) ids.add(entityId.card(c))
  for (const x of areasOf(action)) area(x)
  for (const l of [...((a.leaderIds as string[] | undefined) ?? []), ...(typeof a.leaderId === 'string' ? [a.leaderId] : [])]) ids.add(entityId.leader(l))
  if (typeof a.artefact === 'string') ids.add(entityId.artefact(a.artefact))
  for (const u of [...(d.built ?? []), ...(d.lost ?? [])]) {
    emp(u.empire)
    area(u.area)
  }
  for (const m of d.moved ?? []) {
    emp(m.empire)
    area(m.from)
    area(m.to)
  }
  for (const m of d.modernised ?? []) emp(m.empire)
  for (const m of d.converted ?? []) {
    emp(m.from)
    emp(m.to)
    area(m.area)
  }
  for (const k of [...Object.keys(d.money ?? {}), ...Object.keys(d.levels ?? {}), ...Object.keys(d.elites ?? {})]) emp(k)
  for (const k of Object.keys(d.glory ?? {})) ids.add(entityId.player(k))
  for (const c of d.control ?? []) {
    area(c.area)
    emp(c.from)
    emp(c.to)
  }
  for (const c of [...(d.cities ?? []), ...(d.forts ?? []), ...(d.areaDisorder ?? []), ...(d.temples ?? [])]) area(c.area)
  for (const c of d.capitals ?? []) {
    emp(c.empire)
    area(c.from)
    area(c.to)
  }
  for (const x of d.artefacts ?? []) {
    emp(x.empire)
    for (const id of [...x.gained, ...x.lost]) ids.add(entityId.artefact(id))
  }
  for (const x of d.mapArtefacts ?? []) {
    area(x.area)
    for (const id of [...x.gained, ...x.lost]) ids.add(entityId.artefact(id))
  }
  for (const l of [...(d.leaders?.rose ?? []), ...(d.leaders?.lost ?? []), ...(d.leaders?.moved ?? [])]) {
    ids.add(entityId.leader(l.id))
    emp(l.empire)
  }
  for (const e of [...(d.empires?.rose ?? []), ...(d.empires?.fell ?? [])]) emp(e)
  for (const b of battles) {
    area(b.area)
    emp(b.active.empire)
    emp(b.defender.empire)
    for (const l of [...b.active.leaders, ...b.defender.leaders]) ids.add(entityId.leader(l))
  }
  for (const seq of events) {
    const ev = after.game.chronicle.find((e) => e.seq === seq)
    for (const p of ev?.players ?? []) ids.add(entityId.player(p))
    for (const e of ev?.empires ?? []) emp(e)
    for (const x of ev?.areas ?? []) area(x)
    if (typeof ev?.data?.card === 'number') ids.add(entityId.card(ev.data.card))
  }
  return [...ids].sort(cmp)
}

/** Who can reach whom in `state` (Range, 05.002) and whose lands border whose. Never throws: an engine error gives no reach. */
export function reachOf(state: GameState): Reach {
  const inRange: Record<string, string[]> = {}
  const borders: Record<string, string[]> = {}
  try {
    const ctx = contextFor(state, null)
    const empires = Object.values(ctx.g.empires).sort((a, b) => cmp(a.id, b.id))
    const owner = new Map<string, string>()
    for (const [id, a] of Object.entries(ctx.g.areas)) if (a.heldBy && a.heldBy !== 'kingdom') owner.set(id, a.heldBy)
    const m = ix(ctx)
    for (const e of empires) {
      const r = empires.filter((o) => o.id !== e.id && inRangeOfEmpire(ctx, e, o.id)).map((o) => o.id)
      if (r.length) inRange[e.id] = r
      const b = new Set<string>()
      for (const a of empireAreas(ctx, e.id)) for (const n of m.neighbours.get(a) ?? []) {
        const o = owner.get(n)
        if (o && o !== e.id) b.add(o)
      }
      if (b.size) borders[e.id] = [...b].sort(cmp)
    }
  } catch {
    return { inRange: {}, borders: {} }
  }
  return { inRange, borders }
}

// ---------------------------------------------------------------- replay

/** The game's genesis, rebuilt from the state itself (the same inputs buildGenesisState takes from the room's row). */
export function genesisOf(state: GameState): GameState {
  return createNewGame({
    gameId: state.gameId,
    gameType: state.gameType,
    rulesVersion: state.rulesVersion,
    playMode: state.playMode,
    players: state.players.map((p) => ({ id: p.id, authUserId: p.authUserId, displayName: p.displayName, color: p.color })),
    hiddenInformationEnabled: state.hiddenInformationEnabled,
    options: state.options,
    lockRevealedInformationEnabled: state.lockRevealedInformationEnabled,
    setupRandom: state.setupRandom ?? [],
    assets: state.assets,
  }) as GameState
}

const WINDOW = 16
const CHECKPOINT = 64

/** A fingerprint of one log entry, to tell whether a later log still extends the one a builder walked. */
function entryKey(entry: LoggedAction): string {
  return `${entry.timestamp}|${entry.turn}|${JSON.stringify(entry.action)}`
}

export interface FeedOptions {
  genesis?: GameState
  /** Go on past a move today's rules refuse when an undo took it back anyway (a rule has changed since): the lab reads orders taken back this way. Off, the feed stops there. */
  skipUndone?: boolean
}

/**
 * Builds a game's narrative feed and keeps it, so the next call only replays
 * the log entries added since: a view holds one per game (Copy then costs
 * one replay of the new entries, not the whole game). An undo needs no
 * special case — the walk below is resolveHistory's, so an UNDO_ACTION just
 * moves the pointer back, and the state at that position is rebuilt from the
 * nearest kept one. Only a log that no longer extends the one walked (another
 * game, a rewritten history) starts again from genesis.
 */
export interface FeedBuilder {
  /** The feed of `state`, replaying only what was added since the last call when the log extends it. */
  advance(state: GameState): NarrativeFeed
}

export function feedBuilder(options: FeedOptions = {}): FeedBuilder {
  let walk: ReturnType<typeof startWalk> | null = null
  return {
    advance(state: GameState): NarrativeFeed {
      const history = state.actionHistory
      if (!walk || walk.gameId !== state.gameId || walk.done > history.length || (walk.done > 0 && walk.lastKey !== entryKey(history[walk.done - 1]))) {
        walk = startWalk(state, options)
      }
      return walk.extend(state)
    },
  }
}

function startWalk(state: GameState, { genesis: given, skipUndone }: FeedOptions) {
  const records: FeedRecord[] = []
  const leaders: PastLeaders = {}
  const empireNames: Record<string, string> = {}
  const remember = (g: GameData) => {
    for (const l of Object.values(g.leaders)) if (!leaders[l.id]) leaders[l.id] = { name: l.name, empireId: l.empireId }
    for (const e of [...Object.values(g.empires), ...g.fallen]) if (!empireNames[e.id]) empireNames[e.id] = e.name
  }
  let problem: string | null = null
  let genesis: GameState | null = null
  try {
    genesis = given ?? genesisOf(state)
  } catch (error) {
    problem = `The game's start can't be rebuilt here: ${error instanceof Error ? error.message : String(error)}`
  }
  if (genesis) remember(genesis.game)

  // The positions resolveHistory walks: `substantive` gameplay entries, `pointer` of them in effect.
  const substantive: LoggedAction[] = []
  let pointer = 0
  type At = { state: GameState; snap: Snap }
  const cache = new Map<number, At>(genesis ? [[0, { state: genesis, snap: snap(genesis.game) }]] : [])
  /** Undone moves today's rules refuse (skipUndone): they change nothing and get no record. */
  const skipped = new Set<LoggedAction>()
  const apply = (s: GameState, entry: LoggedAction): GameState => {
    if (skipped.has(entry)) return s
    const r = applyLoggedAction(s, entry)
    if (!r.ok) throw new Error(r.error)
    return r.state as GameState
  }
  const at = (pos: number): At => {
    const hit = cache.get(pos)
    if (hit) return hit
    let k = pos
    while (!cache.has(k)) k -= 1
    let cur = cache.get(k)!
    for (let i = k; i < pos; i++) {
      const s = apply(cur.state, substantive[i])
      cur = { state: s, snap: snap(s.game) }
      cache.set(i + 1, cur)
    }
    return cur
  }
  const evict = () => {
    for (const k of [...cache.keys()]) if (k > pointer || (k < pointer - WINDOW && k % CHECKPOINT !== 0)) cache.delete(k)
  }
  const self = {
    gameId: state.gameId,
    /** How many log entries have been walked. */
    done: 0,
    lastKey: '',
    extend(now: GameState): NarrativeFeed {
      const history = now.actionHistory
      const kept = skipUndone ? new Set(resolveHistory(history).effective) : null
      for (let i = self.done; i < history.length && !problem; i++) {
        const entry = history[i]
        self.done = i + 1
        self.lastKey = entryKey(entry)
        const type = entry.action.type
        if (type === 'UNDO_ACTION') {
          pointer = Math.max(0, pointer - stepsOf(entry))
          continue
        }
        if (type === 'REDO_ACTION') {
          pointer = Math.min(substantive.length, pointer + stepsOf(entry))
          continue
        }
        if (type === 'SET_ADMIN_MODE') continue
        let before: At
        let after: At
        try {
          before = at(pointer)
          const s = apply(before.state, entry)
          after = { state: s, snap: snap(s.game) }
        } catch (error) {
          if (kept && !kept.has(entry)) {
            // Taken back anyway: the walk goes on as if it had changed nothing, its place in the undo order kept.
            skipped.add(entry)
            substantive.length = pointer
            substantive.push(entry)
            pointer += 1
            for (const k of [...cache.keys()]) if (k >= pointer) cache.delete(k)
            continue
          }
          problem = `Replay stopped at log entry ${i} (${type}): ${error instanceof Error ? error.message : String(error)}`
          break
        }
        substantive.length = pointer
        substantive.push(entry)
        pointer += 1
        for (const k of [...cache.keys()]) if (k >= pointer) cache.delete(k)
        cache.set(pointer, after)
        evict()
        remember(after.state.game)

        const action = entry.action as GameAction
        const events = after.state.game.chronicle.filter((e) => e.seq > before.snap.lastEvent).map((e) => e.seq)
        const diff = diffSnaps(before.snap, after.snap)
        for (const x of diff.areaDisorder ?? []) {
          const why = x.now ? after.state.game.chronicle.find((e) => events.includes(e.seq) && e.kind === 'disorder' && e.areas?.[0] === x.area)?.data?.why : undefined
          if (typeof why === 'string' && why) x.why = why
        }
        const prevTurn = records[records.length - 1]?.turn
        const reach = prevTurn !== entry.turn ? reachOf(before.state) : null
        const start = prevTurn !== entry.turn ? turnStartOf(before.state) : null
        const battles = battlesOf(before.state, after.state, events)
        for (const b of battles) b.context = battleContext(b, before.state, records, entry.turn, diff)
        const actor = String((action as { playerId?: string }).playerId ?? '')
        const privateText = action.type === 'NOTE' && action.private ? action.text : undefined
        records.push({
          i,
          turn: entry.turn,
          phase: before.state.phase,
          actor,
          action: actionForFeed(action),
          narration: [...after.state.game.lastEvents],
          events,
          diff,
          ...(battles.length ? { battles } : {}),
          entities: entitiesOf(actor, action, diff, battles, after.state, events),
          at: entry.timestamp,
          ...(privateText !== undefined ? { privateText } : {}),
          ...(reach ? { reach } : {}),
          ...(start ? { start } : {}),
        })
      }
      // Which records an undo has taken back can change with every new entry: flag them afresh.
      const effective = new Set(resolveHistory(history).effective)
      const out = records.map((r) => {
        const { takenBack: _t, ...rest } = r
        void _t
        return effective.has(history[r.i]) ? rest : { ...rest, takenBack: true as const }
      })
      if (problem) return { records: out, leaders: { ...leaders }, empireNames: { ...empireNames }, problem }
      const last = cache.get(pointer)
      const lastEvent = now.game.chronicle[now.game.chronicle.length - 1]?.seq ?? 0
      if (last && last.snap.lastEvent !== lastEvent) {
        // A game recorded before the engine told more (builds and the rest, 11 Dec 2026): today's replay has events its own chronicle
        // lacks. Its events are told in its own numbering: each replayed event that the game has is renumbered to it, the rest left out.
        const seqs = alignChronicle(last.state.game.chronicle, now.game.chronicle)
        if (seqs) return { records: out.map((r) => renumberRecord(r, seqs)), leaders: { ...leaders }, empireNames: { ...empireNames }, problem: null }
      }
      const mismatch = last && last.snap.lastEvent !== lastEvent ? `The replayed game ends at chronicle event ${last.snap.lastEvent}, the game itself at ${lastEvent}.` : null
      return { records: out, leaders: { ...leaders }, empireNames: { ...empireNames }, problem: mismatch }
    },
  }
  return self
}

/**
 * The narrative feed of a game: one record per logged action (undo, redo and
 * admin-mode entries aside), in log order, taken-back ones flagged. `genesis`
 * defaults to the one rebuilt from the state (genesisOf). For repeated calls
 * on a growing game, keep a `feedBuilder` instead.
 */
/**
 * Replayed seq -> the game's own seq, when the game's chronicle is the replay's
 * with some events left out (an event matches by kind, turn and text, the
 * replay's text perhaps longer); null when it is not.
 */
function alignChronicle(replayed: GameData['chronicle'], own: GameData['chronicle']): Map<number, number> | null {
  const seqs = new Map<number, number>()
  const used = new Set<number>()
  const same = (a: string[] | undefined, b: string[] | undefined) => (a ?? []).join() === (b ?? []).join()
  for (const e of own) {
    // The same text (the replay's perhaps longer), else the same kind of event for the same peoples and lands in the same turn: the engine may since tell it in other words or another order (a battle before the disorder it left).
    const r = replayed.find((x) => !used.has(x.seq) && x.kind === e.kind && x.turn === e.turn && x.text.startsWith(e.text)) ?? replayed.find((x) => !used.has(x.seq) && x.kind === e.kind && x.turn === e.turn && same(x.empires, e.empires) && same(x.areas, e.areas))
    if (!r) return null
    used.add(r.seq)
    seqs.set(r.seq, e.seq)
  }
  return seqs
}

function renumberRecord<R extends FeedRecord>(r: R, seqs: Map<number, number>): R {
  const events = r.events.flatMap((s) => (seqs.has(s) ? [seqs.get(s)!] : []))
  const battles = r.battles?.flatMap((b) => (seqs.has(b.event) ? [{ ...b, event: seqs.get(b.event)!, ...(b.aftermath ? { aftermath: b.aftermath.flatMap((a) => (seqs.has(a.event) ? [{ ...a, event: seqs.get(a.event)! }] : [])) } : {}) }] : []))
  return { ...r, events, ...(battles ? { battles } : {}) }
}

export function narrativeFeed(state: GameState, options: FeedOptions = {}): NarrativeFeed {
  return feedBuilder(options).advance(state)
}

/**
 * The records as `viewer` may read them: a private note's text only for its
 * author, or for everyone once the game is over (`gameOver`); otherwise the
 * record says only that a private note was written. `privateText` never
 * leaves this function.
 */
export function recordsForViewer(records: FeedRecord[], viewer: string | null, gameOver: boolean): FeedRecord[] {
  return records.map((r) => {
    if (r.privateText === undefined) return r
    const { privateText, ...rest } = r
    return gameOver || (viewer !== null && r.actor === viewer) ? { ...rest, action: { ...rest.action, text: privateText } } : rest
  })
}

/**
 * The records after those a chapter covering events up to `through` already
 * told: everything after the last effective record that produced an event at
 * or before `through` (all records when `through` is 0).
 */
export function recordsSince(feed: NarrativeFeed, through: number): FeedRecord[] {
  if (through <= 0) return feed.records
  let cut = -1
  for (const r of feed.records) if (!r.takenBack && r.events.some((e) => e <= through)) cut = r.i
  return feed.records.filter((r) => r.i > cut)
}

// ---------------------------------------------------------------- renderers

/** One compact JSON object per line (no timestamps): the form Claude reads. */
export function renderFeedJsonl(records: FeedRecord[]): string {
  return records
    .map((r) => {
      const { at: _at, privateText: _p, reach: _r, start: _s, ...rest } = r
      void _at
      void _p
      void _r
      void _s
      return JSON.stringify(rest)
    })
    .join('\n')
}

export interface FeedNames {
  player: (id: string) => string
  empire: (id: string) => string
  area: (id: string) => string
  unit: (type: string) => string
}

/** Display names for a feed's ids, from the state and the feed itself. */
const UNIT_NAME = new Map(UNIT_TYPES.map((u) => [u.id, u.name]))

export function feedNames(state: GameState, feed: NarrativeFeed, unitName: (type: string) => string = (t) => UNIT_NAME.get(t) ?? t): FeedNames {
  const areas = new Map(state.game.map.areas.map((a) => [a.id, a.name]))
  return {
    player: (id) => state.players.find((p) => p.id === id)?.displayName ?? id,
    empire: (id) => (id === 'kingdom' ? 'a neutral kingdom' : (feed.empireNames[id] ?? state.game.empires[id]?.name ?? id)),
    area: (id) => areas.get(id) ?? id,
    unit: unitName,
  }
}

function units(n: number, type: string, names: FeedNames): string {
  return `${n} ${names.unit(type)}`
}

/** One record as Markdown lines. */
export function renderRecordMarkdown(r: FeedRecord, names: FeedNames): string[] {
  const out: string[] = []
  const type = String(r.action.type ?? '')
  out.push(`- **#${r.i}** turn ${r.turn}${r.phase ? ` (${r.phase})` : ''} · ${names.player(r.actor)} · ${type.toLowerCase().replace(/_/g, ' ')}${r.takenBack ? ' · _taken back_' : ''}${r.events.length ? ` · events ${r.events.map((e) => `#${e}`).join(', ')}` : ''}`)
  for (const n of r.narration) out.push(`  - ${n}`)
  const d = r.diff
  const line = (label: string, parts: string[]) => {
    if (parts.length) out.push(`  - ${label}: ${parts.join('; ')}`)
  }
  line('Built', (d.built ?? []).map((u) => `${units(u.n, u.type, names)} (${names.empire(u.empire)}) in ${names.area(u.area)}`))
  line('Moved', (d.moved ?? []).map((m) => `${units(m.n, m.type, names)} (${names.empire(m.empire)}) ${names.area(m.from)} → ${names.area(m.to)}`))
  line('Lost', (d.lost ?? []).map((u) => `${units(u.n, u.type, names)} (${names.empire(u.empire)}) in ${names.area(u.area)}`))
  line('Modernised', (d.modernised ?? []).map((m) => `${m.n} ${names.unit(m.from)} → ${names.unit(m.to)} (${names.empire(m.empire)}) in ${names.area(m.area)}`))
  line('Changed sides', (d.converted ?? []).map((m) => `${units(m.n, m.type, names)} in ${names.area(m.area)}: ${names.empire(m.from)} → ${names.empire(m.to)}`))
  line('Control', (d.control ?? []).map((c) => `${names.area(c.area)}: ${c.from ? names.empire(c.from) : 'nobody'} → ${c.to ? names.empire(c.to) : 'nobody'}`))
  line('Cities', (d.cities ?? []).map((c) => `${names.area(c.area)} ${c.from} → ${c.to}`))
  line('Capitals', (d.capitals ?? []).map((c) => `${names.empire(c.empire)}: ${c.from ? names.area(c.from) : 'none'} → ${c.to ? names.area(c.to) : 'none'}`))
  line('Forts', (d.forts ?? []).map((c) => `${names.area(c.area)} ${c.now ? 'built' : 'gone'}`))
  line('Area disorder (unrest in an area on the map, not conflict disorder)', (d.areaDisorder ?? []).map((c) => `${names.area(c.area)} ${c.now ? `disordered${c.why ? ` (${c.why})` : ''}` : 'calmed'}`))
  line('Temples', (d.temples ?? []).map((c) => `${names.area(c.area)}: ${c.from ?? 'none'} → ${c.to ?? 'none'}`))
  line('Artefacts', [
    ...(d.artefacts ?? []).map((x) => `${names.empire(x.empire)}${x.gained.length ? ` +${x.gained.join(', +')}` : ''}${x.lost.length ? ` −${x.lost.join(', −')}` : ''}`),
    ...(d.mapArtefacts ?? []).map((x) => `${names.area(x.area)}${x.gained.length ? ` +${x.gained.join(', +')}` : ''}${x.lost.length ? ` −${x.lost.join(', −')}` : ''}`),
  ])
  line('Money', Object.entries(d.money ?? {}).map(([k, [a, b]]) => `${names.empire(k)} ${a} → ${b}`))
  line('Levels', Object.entries(d.levels ?? {}).map(([k, [a, b]]) => `${names.empire(k)} ${a} → ${b}${ageOf(a) !== ageOf(b) ? ` (age ${ageOf(a)} → ${ageOf(b)})` : ''}`))
  line('Glory', Object.entries(d.glory ?? {}).map(([k, [a, b]]) => `${names.player(k)} ${a} → ${b}`))
  line('Elites', Object.entries(d.elites ?? {}).map(([k, [a, b]]) => `${names.empire(k)} ${a} → ${b}`))
  line('Leaders', [
    ...(d.leaders?.rose ?? []).map((l) => `${l.name} [${l.id}] rises (${names.empire(l.empire)}, ${names.area(l.area)})`),
    ...(d.leaders?.moved ?? []).map((l) => `${l.name} [${l.id}] ${names.area(l.from)} → ${names.area(l.area)}`),
    ...(d.leaders?.lost ?? []).map((l) => `${l.name} [${l.id}] is gone`),
  ])
  line('Empires', [...(d.empires?.rose ?? []).map((e) => `${names.empire(e)} rise`), ...(d.empires?.fell ?? []).map((e) => `${names.empire(e)} fall`)])
  for (const b of r.battles ?? []) out.push(...renderBattle(b, names).map((l) => `  ${l}`))
  return out
}

/**
 * A pick, in words. The lowest value in the deck (0) is an exceptionally bad
 * result and the highest (7) an exceptionally good one; between them, by the
 * share of the deck below it.
 */
function pickWord(card: number, betterThan: number, deck?: BattleRecord['deck']): string {
  if (deck && deck.max > deck.min && card <= deck.min) return 'exceptionally bad'
  if (deck && deck.max > deck.min && card >= deck.max) return 'exceptionally good'
  return betterThan < 25 ? 'a poor pick' : betterThan < 75 ? 'a middling pick' : 'a strong pick'
}

/** How much of an empire's army a battle drew, in words. */
function shareWord(f: number): string {
  return f >= 0.75 ? 'nearly all their strength' : f >= 0.4 ? 'a large part of their army' : f >= 0.15 ? 'a detachment' : 'a small part of their forces'
}

/** A round's margin, in words. */
export function marginWord(margin: number): string {
  return margin === 0 ? 'a tie' : margin <= 2 ? 'close' : margin <= 6 ? 'clear' : 'decisive'
}

/**
 * One battle as Markdown list lines (no indent): the place, the two armies
 * unit by unit with their leaders, each round (cards and how lucky they were,
 * front line and support with what each counted for, every bonus, who was
 * held back, the margin and what decided it, what was lost), the result and
 * what came of it. The chapter brief's "Battles, round by round" and the
 * players' Markdown record both use it.
 */
export function renderBattle(b: BattleRecord, names: FeedNames): string[] {
  const out: string[] = []
  const attacker = names.empire(b.active.empire)
  const defender = names.empire(b.defender.empire)
  const shade = (set: string) => (set === 'kingdom' ? 'kingdom' : (set.split('-').pop() ?? set))
  const army = (s: BattleSide) => {
    if (s.army?.length) {
      const groups = new Map<string, number>()
      for (const u of s.army) {
        const k = `${names.unit(u.type)} (${shade(u.set)}, ${u.front}/${u.support})`
        groups.set(k, (groups.get(k) ?? 0) + 1)
      }
      return [...groups].map(([k, n]) => `${n} ${k}`).join(', ')
    }
    return Object.entries(s.forces).map(([t, n]) => units(n, t, names)).join(', ') || 'no units'
  }
  const leaders = (s: BattleSide) =>
    s.leaderDetail?.length ? `; leaders ${s.leaderDetail.map((l) => `${l.name} [${l.id}]${l.types.length ? ` (${l.types.join(', ')})` : ''}`).join(', ')}` : s.leaders.length ? `; leaders ${s.leaders.join(', ')}` : ''
  const where = [b.terrain, b.city ? `city ${b.city}` : '', b.fort ? 'fort' : ''].filter(Boolean).join(', ')
  out.push(`- Battle in ${names.area(b.area)}${where ? ` (${where})` : ''} (event #${b.event})`)
  out.push(`  - ${attacker} (attacker): ${army(b.active)}${leaders(b.active)}`)
  out.push(`  - ${defender} (defender): ${army(b.defender)}${leaders(b.defender)}`)
  const cx = b.context
  if (cx) {
    const held = cx.heldBy === null ? 'held by nobody' : cx.heldBy === 'kingdom' ? 'held by a neutral kingdom' : `held by the ${names.empire(cx.heldBy)}`
    const seat =
      cx.capitalOf && cx.capitalOf === cx.homelandOf
        ? `the ${names.empire(cx.capitalOf)}' capital and homeland`
        : [cx.capitalOf ? `the ${names.empire(cx.capitalOf)}' capital` : '', cx.homelandOf ? `the ${names.empire(cx.homelandOf)}' homeland` : ''].filter(Boolean).join(' and ')
    const came = cx.approach
      ? `; the ${attacker} came ${[cx.approach.from.length ? `from ${cx.approach.from.map((a) => names.area(a)).join(', ')}` : '', cx.approach.bySea ? 'by sea' : '', cx.approach.acrossRiver ? 'across a river' : ''].filter(Boolean).join(', ')}`
      : ''
    out.push(`  - Where: ${names.area(b.area)}, ${held}${seat ? `, ${seat}` : ''}${came}`)
    const share = (who: string, [here, all]: [number, number]) => `the ${who} ${here} of ${all} units${all ? ` (${here === all ? 'everything they had' : shareWord(here / all)})` : ''}`
    out.push(`  - Scale: ${b.active.army?.length ?? 0} against ${b.defender.army?.length ?? 0}; ${share(attacker, cx.share.active)}, ${share(defender, cx.share.defender)}`)
    // Printed strength (front + support of every counter): for sizing armies in proportion, not just counting counters.
    const strength = (sd: BattleSide) => (sd.army ?? []).reduce((t, u) => t + u.front + u.support, 0)
    if (b.active.army?.length && b.defender.army?.length) {
      const [x, y] = [strength(b.active), strength(b.defender)]
      out.push(`  - Strength: ${x} against ${y} (front + support of every counter; ${x === y ? 'evenly matched' : `${x > y ? attacker : defender} ${(Math.max(x, y) / Math.max(1, Math.min(x, y))).toFixed(1).replace(/\.0$/, '')} times as strong`}); losses ${b.active.lost} of ${b.active.army.length} and ${b.defender.lost} of ${b.defender.army.length} counters`)
    }
    const past = [cx.betweenThem.length ? `${cx.betweenThem.length} earlier battle(s) between them (${cx.betweenThem.map((e) => `#${e}`).join(', ')})` : `their first battle against each other`, cx.here.length ? `${cx.here.length} earlier battle(s) here (${cx.here.map((e) => `#${e}`).join(', ')})` : 'the first battle here'].join('; ')
    out.push(`  - Before it: ${past}`)
  }
  if (b.deck) out.push(`  - Card values in this deck run ${b.deck.min}–${b.deck.max}, median ${b.deck.median} (${b.deck.min} is exceptionally bad, ${b.deck.max} exceptionally good; each side sees its card before committing units; in the chapter a card is an event in the world, never a number); front/support strengths as printed for the counter`)
  const label = (l: string, s: BattleRoundSide) => (s.opponentConflictDisorder && l.startsWith('conflict disorder markers on ') ? `bonus for the ${names.empire(s.opponentConflictDisorder.empire)}' conflict disorder` : l)
  const side = (who: string, s: BattleRoundSide) => {
    const card = `card ${s.card}${s.cardBetterThan !== undefined ? ` (${pickWord(s.card, s.cardBetterThan, b.deck)}: above ${s.cardBetterThan}% of the deck)` : ''}`
    // The side saw its card before committing (06.033-06.034): how much it threw in is its answer to the card.
    const could = s.units.length + (s.reserve?.length ?? 0)
    const committed = s.line && could ? `committed ${s.units.length} of ${could} knowing its card; ` : ''
    const fought = s.line?.length
      ? (['front', 'support'] as const)
          .map((role) => {
            const us = s.line!.filter((u) => u.role === role)
            return us.length ? `${role} ${us.map((u) => `${names.unit(u.type)} ${u.value}`).join(' + ')}` : ''
          })
          .filter(Boolean)
          .join(', ') + ` = units ${s.unitTotal}`
      : s.units.map((u) => names.unit(u)).join('+') || 'nothing'
    const mods = s.modifiers?.length ? `, ${s.modifiers.map(([l, v]) => `${label(l, s)} ${v > 0 ? '+' : ''}${v}`).join(', ')}` : ''
    const notes = s.notes?.length ? ` (${s.notes.join('; ')})` : ''
    const held = [s.reserve?.length ? `held back ${s.reserve.map((u) => names.unit(u)).join(', ')}` : '', s.earlier?.length ? `already fought and set aside ${s.earlier.map((u) => names.unit(u)).join(', ')}` : ''].filter(Boolean).join('; ')
    return `${who}: ${card}; ${committed}${fought}${s.tactician ? ', led by a tactician' : ''}${mods}${notes} = ${s.total}${held ? ` [${held}]` : ''}`
  }
  let had = { active: false, defender: false }
  for (const rd of b.rounds) {
    // 06.044: a side that has committed every unit takes a conflict disorder marker before the next round; say so where it first counts.
    const now = { active: !!rd.defender.opponentConflictDisorder, defender: !!rd.active.opponentConflictDisorder }
    if (now.active && !had.active) out.push(`  - Before round ${rd.round}: the ${attacker} (attacker) had committed every unit, take a conflict disorder marker and start over; the ${defender} gain a bonus for it`)
    if (now.defender && !had.defender) out.push(`  - Before round ${rd.round}: the ${defender} (defender) had committed every unit, take a conflict disorder marker and start over; the ${attacker} gain a bonus for it`)
    had = now
    out.push(`  - Round ${rd.round}:`)
    out.push(`    - ${side(`${attacker} (attacker)`, rd.active)}`)
    out.push(`    - ${side(`${defender} (defender)`, rd.defender)}`)
    const result =
      rd.loser === 'none' ? 'nobody loses' : rd.loser === 'both' ? 'a tie' : `the ${rd.loser === 'active' ? attacker : defender} lose, by ${rd.margin} (${marginWord(rd.margin)})`
    // decidedBy: each part of the winner's total it could not have done without.
    const decided = rd.decidedBy?.length ? `; it turned on ${rd.decidedBy.map((x) => (x === 'cards' ? 'the cards' : `the winner's ${x}`)).join(' and on ')}` : rd.loser === 'active' || rd.loser === 'defender' ? '; the armies alone decided it' : ''
    const lost = [rd.active, rd.defender]
      .map((s, i) => (s.lost?.length ? `the ${i === 0 ? attacker : defender} lose ${s.lost.map((u) => names.unit(u)).join(', ')}${s.tacticianFell ? ' and the tactician who led them' : ''}` : ''))
      .filter(Boolean)
      .join('; ')
    out.push(`    - Result: ${result}${decided}${lost ? `. ${lost[0].toUpperCase()}${lost.slice(1)}` : ''}`)
  }
  out.push(`  - Losses ${b.active.lost} (${attacker}) and ${b.defender.lost} (${defender}); ${b.winner === null ? 'both armies destroyed' : `the ${names.empire(b.winner === 'active' ? b.active.empire : b.defender.empire)} hold the field`}`)
  for (const a of b.aftermath ?? []) out.push(`  - Then (#${a.event}): ${a.text}`)
  const led = b.context?.ledTo
  if (led) {
    const who = (x: string | null) => (x === null ? 'nobody' : x === 'kingdom' ? 'a neutral kingdom' : `the ${names.empire(x)}`)
    const parts = [
      led.control ? `${names.area(b.area)} passed from ${who(led.control[0])} to ${who(led.control[1])}` : '',
      led.disorder ? `${names.area(b.area)} fell into disorder (${led.disorder})` : '',
      ...Object.entries(led.levels ?? {}).map(([e, [x, y]]) => `the ${names.empire(e)} went from level ${x} to ${y}`),
      ...Object.entries(led.glory ?? {}).map(([e, [x, y]]) => `the ${names.empire(e)}' glory went from ${x} to ${y}`),
      ...(led.fell ?? []).map((e) => `the ${names.empire(e)} fell`),
    ].filter(Boolean)
    if (parts.length) out.push(`  - It led to: ${parts.join('; ')}`)
  }
  return out
}

/**
 * The continuation of earlier battles: for each battle told in an earlier
 * chapter (records before `since`), what has happened since to its place and
 * the people in it — the area changing hands, falling into disorder or
 * calming, its city growing or burning, a fort raised or razed, another battle
 * there, a leader who fought there gone, one of the two empires falling. Most
 * recent battles first, at most `limit`; battles with nothing new are left
 * out. Lines for the chapter brief's "Earlier battles, continued".
 */
export function renderBattleSequels(records: FeedRecord[], since: FeedRecord[], names: FeedNames, limit = 12): string[] {
  const sinceSet = new Set(since.map((r) => r.i))
  const later = since.filter((r) => !r.takenBack)
  const earlier = records.filter((r) => !r.takenBack && !sinceSet.has(r.i)).flatMap((r) => (r.battles ?? []).map((b) => ({ b, turn: r.turn })))
  const who = (x: string | null) => (x === null ? 'nobody' : x === 'kingdom' ? 'a neutral kingdom' : `the ${names.empire(x)}`)
  const out: string[] = []
  for (const { b, turn } of [...earlier].reverse()) {
    if (out.length >= limit) break
    const leaders = new Set([...b.active.leaders, ...b.defender.leaders])
    const them = [b.active.empire, b.defender.empire]
    const what: string[] = []
    for (const r of later) {
      const d = r.diff
      const at = `turn ${r.turn}`
      for (const c of d.control ?? []) if (c.area === b.area) what.push(`${at}: passed from ${who(c.from)} to ${who(c.to)}`)
      for (const x of d.areaDisorder ?? []) if (x.area === b.area) what.push(`${at}: ${x.now ? `fell into disorder${x.why ? ` (${x.why})` : ''}` : 'calmed'}`)
      for (const c of d.cities ?? []) if (c.area === b.area) what.push(`${at}: its city ${c.from === 0 ? `founded (${c.to})` : c.to === 0 ? 'destroyed' : c.to > c.from ? `grew (${c.from} → ${c.to})` : `shrank (${c.from} → ${c.to})`}`)
      for (const f of d.forts ?? []) if (f.area === b.area) what.push(`${at}: a fort ${f.now ? 'raised' : 'razed'}`)
      for (const x of r.battles ?? []) if (x.area === b.area) what.push(`${at}: another battle here (#${x.event}), ${x.winner === null ? 'both armies destroyed' : `the ${names.empire(x.winner === 'active' ? x.active.empire : x.defender.empire)} held the field`}`)
      for (const l of d.leaders?.lost ?? []) if (leaders.has(l.id)) what.push(`${at}: ${l.name} [${l.id}], who was at the battle, is gone`)
      for (const e of d.empires?.fell ?? []) if (them.includes(e)) what.push(`${at}: the ${names.empire(e)} fell`)
    }
    if (!what.length) continue
    const result = b.winner === null ? 'both armies destroyed' : `the ${names.empire(b.winner === 'active' ? b.active.empire : b.defender.empire)} held the field`
    out.push(`- Battle in ${names.area(b.area)} (#${b.event}, turn ${turn}: the ${names.empire(b.active.empire)} against ${who(b.defender.empire)}, ${result}). Since: ${what.join('; ')}`)
  }
  return out
}

/** The readable Markdown form of a feed: a section per turn, chat lines interleaved by time when given. */
export function renderFeedMarkdown(records: FeedRecord[], names: FeedNames, chat: { author: string; text: string; at: string }[] = []): string {
  const out: string[] = []
  let turn = -1
  let c = 0
  const sortedChat = [...chat].sort((a, b) => cmp(a.at, b.at))
  for (const r of records) {
    while (c < sortedChat.length && sortedChat[c].at <= r.at) {
      out.push(`- 💬 ${sortedChat[c].author}: ${sortedChat[c].text}`)
      c += 1
    }
    if (r.turn !== turn) {
      turn = r.turn
      out.push('', `### Turn ${turn}`, '')
    }
    out.push(...renderRecordMarkdown(r, names))
  }
  for (; c < sortedChat.length; c++) out.push(`- 💬 ${sortedChat[c].author}: ${sortedChat[c].text}`)
  return out.join('\n').trim()
}
