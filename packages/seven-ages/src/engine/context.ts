// The engine's working context. Every handler gets a `Ctx` holding a deep
// copy of the game slice (`g`) that it may mutate freely, the framework's
// Random, the options and the seating. `applyAction` (rules.ts) makes the
// copy once per action, so nothing a handler does can reach the previous
// state (GAME_IMPLEMENTATION_LEARNINGS §4, "shallow copies mutate history").

import type { Random } from '@game-platform/sdk'
import { UNIT_TYPES } from '../data/units.ts'
import type { AreaId, ChronicleEvent, Empire, EmpireId, GameData, GameOptions, GloryCategory, PlayerId, Unit } from '../types.ts'

/**
 * A refusal by the rules: only ever read for its message. The planner and the
 * computer player run into thousands of them, and noting where each was thrown
 * took V8 longer than finding out that the move isn't allowed, so it doesn't.
 */
export class RuleError extends Error {
  constructor(message: string) {
    const v8 = Error as unknown as { stackTraceLimit?: number }
    const { stackTraceLimit } = v8
    v8.stackTraceLimit = 0
    super(message)
    v8.stackTraceLimit = stackTraceLimit
  }
}

export function fail(message: string): never {
  throw new RuleError(message)
}

export interface Ctx {
  g: GameData
  rng: Random
  opts: GameOptions
  /** Seating of players still in the game, in seat (clockwise) order. */
  seats: PlayerId[]
  names: Record<PlayerId, string>
  /** The game hides stacks from other players (hidden information): public text (the chronicle) names no unit it couldn't see (the chronicle wording below). */
  hidden?: boolean
  /**
   * The units by area, in the game's order, so asking who stands where needs no
   * pass over every unit. Only on a context nothing is changed through: the
   * planner's, which tries thousands of moves on one position
   * (view/movePlanner.ts). A handler's context never has it.
   */
  unitsByArea?: ReadonlyMap<AreaId, readonly Unit[]>
  /** What has been worked out on such a context already, to be asked again: the areas of each empire (engine/query.ts), the counters left and the empires whose builds it may copy (there too), the contests of a Harvest and what temples come to (engine/harvest.ts). Good only as long as `unitsByArea` is there. */
  known?: Known
}

interface Known {
  areas: Map<EmpireId, readonly AreaId[]>
  pools: Map<string, number>
  models: Map<EmpireId, Empire[]>
  contests: Map<string, Map<EmpireId, number>>
  /** The units of each empire, in the game's order, and the units they were sorted from. */
  units: { of: GameData['units'] | null; by: Map<EmpireId | 'kingdom', readonly Unit[]> }
  /** The glory categories of each empire, and the game they were read from (engine/harvest.ts). */
  categories: Map<Empire, { g: Pick<GameData, 'empires' | 'areas' | 'leaders' | 'units' | 'turn'>; cats: readonly GloryCategory[] }>
  /** Where the artefact markers on the map lie, by artefact, and the areas they were found in. */
  markers: { of: GameData['areas'] | null; by: Map<string, { area: AreaId; empireId: EmpireId | 'kingdom' | null | undefined }[]> }
  /** What each area pays an empire, by its city and temple, and what it was worked out from (engine/production.ts `areaIncome`). */
  incomes: Map<Empire, { areas: GameData['areas']; leaders: GameData['leaders']; level: number; artefacts: string[]; by: Map<AreaId, number[]> }>
}

/** The position with its units sorted by area, for a reader that asks about many areas and changes nothing while it does. */
export function sorted(ctx: Ctx): Ctx {
  if (ctx.unitsByArea) return ctx
  const unitsByArea = new Map<AreaId, Unit[]>()
  const { units } = ctx.g
  for (const id in units) {
    const u = units[id]
    const here = unitsByArea.get(u.area)
    if (here) here.push(u)
    else unitsByArea.set(u.area, [u])
  }
  return { ...ctx, unitsByArea, known: nothingKnown() }
}
export const nothingKnown = (): Known => ({ areas: new Map(), pools: new Map(), models: new Map(), contests: new Map(), units: { of: null, by: new Map() }, categories: new Map(), incomes: new Map(), markers: { of: null, by: new Map() } })

/**
 * A deep copy, exactly as a JSON round trip would make it (keys in the same
 * order, `undefined` object keys dropped, `undefined` array items and
 * non-finite numbers turned into null) — but many times faster, which
 * matters: every action copies the game once (cloneGame) and every
 * hidden-information view copies it again per viewer (redact), so on a long
 * game with its chronicle this copy was most of an undo's replay and of a
 * move's server time. The state is plain JSON data, so nothing else (Dates,
 * Maps, prototypes, toJSON) needs handling.
 */
export function clone<T>(value: T): T {
  return copyJson(value) as T
}

function copyJson(value: unknown): unknown {
  if (value === null || typeof value !== 'object') return typeof value === 'number' && !Number.isFinite(value) ? null : value
  if (Array.isArray(value)) {
    const out = new Array(value.length)
    for (let i = 0; i < value.length; i++) {
      const item = value[i]
      out[i] = item === undefined || typeof item === 'function' ? null : copyJson(item)
    }
    return out
  }
  const record = value as Record<string, unknown>
  const keys = Object.keys(record)
  // Objects come out in the shape the engine's code is tuned to (V8): a big
  // record (areas by id) as a dictionary, the quickest to look keys up in (a
  // copy of it made any other way made the engine's area lookups several
  // times slower), anything smaller (units, empires by id) as one fast
  // object, which every Object.values scan is quicker over.
  if (keys.length >= DICTIONARY_KEYS) return fill(emptyDictionary(), record, keys)
  // The shape in one go, then the values that need copying themselves.
  const out = { ...record }
  for (const key of keys) {
    const item = record[key]
    if (item === undefined || typeof item === 'function') return fill({}, record, keys)
    if (typeof item === 'object' ? item !== null : typeof item === 'number') out[key] = copyJson(item)
  }
  return out
}

function fill(out: Record<string, unknown>, record: Record<string, unknown>, keys: string[]): Record<string, unknown> {
  for (const key of keys) {
    const item = record[key]
    if (item !== undefined && typeof item !== 'function') out[key] = copyJson(item)
  }
  return out
}

/** An empty object V8 keeps as a dictionary: deleting a key other than the last one added turns it into one, and it stays one. */
function emptyDictionary(): Record<string, unknown> {
  const out: Record<string, unknown> = { a: 0, b: 0 }
  delete out.a
  delete out.b
  return out
}

/** From this many keys on, a copy is a dictionary. */
const DICTIONARY_KEYS = 128

/**
 * A copy of the game to mutate — except its map, which is shared. The map
 * never changes during a game (indexMap, engine/map.ts, already caches its
 * index by the map's identity on that assumption), and it is most of the
 * state: cloning it on every action made replay slow on the CE map, and gave
 * every action a fresh map to index again. Keys keep their order.
 *
 * The chronicle's logs (APPEND_ONLY) are copied as new arrays holding the
 * same entries: they only ever grow, are filtered or are replaced, and no
 * entry is changed once written (appendOnly.test.ts freezes them to hold
 * that), so a copy of the array is all a handler's push needs. They are the
 * part of the game that grows all game long — the events, and with Claude's
 * annals, sources, chapters, stories and podcasts often more than the rest of
 * the game together — and deep-copying them on every action was most of an
 * undo's replay and of a move's server time.
 */
export function cloneGame(game: GameData): GameData {
  const out = { ...game } as unknown as Record<string, unknown>
  for (const k in out) {
    const value = out[k]
    if (value === undefined) return withoutGaps(game)
    if (value === null || (typeof value !== 'object' && typeof value !== 'number') || k === 'map') continue
    out[k] = LOGS.has(k) && Array.isArray(value) ? value.slice() : k === 'areas' ? cloneAreas(value as GameData['areas']) : copyJson(value)
  }
  return out as unknown as GameData
}

/** The same for a game with keys set to undefined, which a copy leaves out. */
function withoutGaps(game: GameData): GameData {
  return cloneGame(Object.fromEntries(Object.entries(game).filter(([, v]) => v !== undefined)) as unknown as GameData)
}

/**
 * The areas are most of a copy on a world map (341 of them), and their states
 * all have the same few keys: copied by name they take a third of the time
 * `copyJson` needs. None of the keys is optional, so none is ever undefined. A
 * dictionary like any big record (see there).
 */
function cloneAreas(areas: GameData['areas']): GameData['areas'] {
  const ids = Object.keys(areas)
  const out = (ids.length >= DICTIONARY_KEYS ? emptyDictionary() : {}) as GameData['areas']
  for (const id of ids) {
    const st = areas[id]
    const copy = { ...st }
    copy.artefacts = st.artefacts.length ? clone(st.artefacts) : []
    if (st.temple) copy.temple = { ...st.temple }
    out[id] = copy
  }
  return out
}

/** The areas with a new state for each, its temple and artefacts still shared: for a position only tried (ai/goals/prize.ts). A dictionary, copied and read about four times as fast as one from `Object.fromEntries` (29 Dec 2026). With `of` only that empire's may be changed. */
export function areasToTry(areas: GameData['areas'], of?: EmpireId): GameData['areas'] {
  const ids = Object.keys(areas)
  const out = (ids.length >= DICTIONARY_KEYS ? emptyDictionary() : {}) as GameData['areas']
  for (const id of ids) out[id] = of === undefined || areas[id].heldBy === of ? { ...areas[id] } : areas[id]
  return out
}

/** The game's append-only logs, which cloneGame copies shallowly: see there. */
export const APPEND_ONLY = ['chronicle', 'chronicleEntries', 'chronicleRetellings', 'chronicleArticles', 'chroniclePodcasts', 'chronicleStories', 'annals', 'annalCritiques', 'annalSources', 'relations'] as const satisfies readonly (keyof GameData)[]
const LOGS: ReadonlySet<string> = new Set(APPEND_ONLY)

export function newId(ctx: Ctx, prefix: string): string {
  ctx.g.nextId += 1
  return `${prefix}${ctx.g.nextId}`
}

/** Players in turn order starting with the First player (02.002). */
export function playerOrder(ctx: Ctx, from: PlayerId = ctx.g.firstPlayer): PlayerId[] {
  const i = Math.max(0, ctx.seats.indexOf(from))
  return [...ctx.seats.slice(i), ...ctx.seats.slice(0, i)]
}

/** The next player clockwise after `player` (to their left). */
export function nextPlayer(ctx: Ctx, player: PlayerId): PlayerId {
  const i = ctx.seats.indexOf(player)
  return ctx.seats[(i + 1) % ctx.seats.length]
}

/** Halve with the rules' rounding: to nearest, .5 up (04.008). */
export function halve(n: number, times = 1): number {
  let v = n
  for (let i = 0; i < times; i++) v /= 2
  return Math.floor(v + 0.5)
}

/** One line for this action's narration, and (optionally) a chronicle event. */
export function say(ctx: Ctx, text: string): void {
  ctx.g.lastEvents.push(text)
}

/**
 * What an event card brought about after it was played (the picks of an
 * Uprising, the trade a Crack Trader doubled): added to its record, so the
 * Events panel tells the outcome too. The record is the last play this turn
 * that said something starting with `opening`: Infiltration plays another
 * card's event, so the card's number wouldn't find it.
 */
export function laterDid(ctx: Ctx, opening: string | string[], lines: string[]): void {
  const openings = [opening].flat()
  const rec = ctx.g.playedEvents?.findLast((r) => r.turn === ctx.g.turn && !r.waiting && !r.cancelled && r.did?.some((x) => openings.some((o) => x.startsWith(o))))
  if (rec && lines.length) rec.did = [...rec.did!, ...lines]
}

export function chronicle(ctx: Ctx, event: Omit<ChronicleEvent, 'seq' | 'turn' | 'when'> & { when?: string }): void {
  const g = ctx.g
  const seq = (g.chronicle[g.chronicle.length - 1]?.seq ?? 0) + 1
  g.chronicle.push({ seq, turn: g.turn, ...event, when: event.when ?? whenOf(ctx) })
  g.lastEvents.push(event.text)
}

/**
 * A power, special, artefact or leader ability put to use: always a chronicle
 * event (kind 'power', `data.power` naming it), so the chronicle tells what
 * was done and by what right — never only a line in the log. Its text is
 * public: secret parts (the cards an Oracle sees) stay out of it.
 */
export function power(ctx: Ctx, id: string, event: Omit<ChronicleEvent, 'seq' | 'turn' | 'when' | 'kind'>): void {
  chronicle(ctx, { kind: 'power', ...event, data: { power: id, ...event.data } })
}

export function whenOf(ctx: Ctx): string {
  const step = ctx.g.step
  if ('action' in step && typeof step.action === 'string') return step.action
  switch (step.kind) {
    case 'subdeck':
    case 'redemption':
    case 'bid':
    case 'colour':
    case 'enhancedDiscard':
      return 'setup'
    case 'startEmpire':
    case 'setup':
      return 'start'
    case 'maintain':
    case 'build':
      return 'production'
    case 'tradePartner':
    case 'trade':
      return 'trade'
    case 'move':
    case 'conflicts':
      return 'manoeuvre'
    case 'destiny':
    case 'destinyDiscard':
      return 'destiny'
    case 'civilise':
      return 'civilise'
    case 'buyGlory':
    case 'hocking':
      return 'harvest'
    default:
      return step.kind
  }
}

export function playerName(ctx: Ctx, id: PlayerId): string {
  return ctx.names[id] ?? id
}

// ---------------------------------------------------------------- chronicle wording
//
// Shared wording for chronicle events that tell of units: who lost what,
// where and why. Every engine outcome that removes units or changes an area
// goes through here (or through `chronicle` directly) so it reaches the
// chronicle — the only record the chronicler reads — and not only a line in
// the log (`say`).
//
// Hidden information: with it on, another player sees only the top counter
// of a stack and nothing aboard a ship (rules.ts `redact`), but the
// chronicle is public. So unit types are named only when the game has no
// hidden information, or when the caller says the units were in plain view
// (a conflict being fought shows both armies); otherwise the text gives
// counts ("3 units").

const NAME: Record<string, string> = Object.fromEntries(UNIT_TYPES.map((t) => [t.id, t.name]))
const SAME_PLURAL = new Set(['Artillery', 'Horse artillery', 'Motorised infantry', 'Star Wars', 'Lt. horse'])

function plural(name: string): string {
  if (SAME_PLURAL.has(name)) return name
  if (name === 'Ship-of-the-line') return 'Ships-of-the-line'
  return `${name}s`
}

/** "a unit" / "3 units" — a count with its noun. */
export function count(n: number, noun: string): string {
  return n === 1 ? `a ${noun}` : `${n} ${noun}s`
}

/** "and"-joined list: "A", "A and B", "A, B and C". */
export function list(parts: string[]): string {
  if (parts.length <= 1) return parts[0] ?? ''
  return `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`
}

/** Whether unit types may be named in public text (see the header). */
export function typesPublic(ctx: Ctx, inPlainView = false): boolean {
  return inPlainView || !ctx.hidden
}

/** Units by type ("2 Spears and a Galley"), or only their count when their types are secret ("3 units"). */
export function unitWords(ctx: Ctx, types: string[], inPlainView = false): string {
  if (!types.length) return 'no units'
  if (!typesPublic(ctx, inPlainView)) return count(types.length, 'unit')
  const byType = new Map<string, number>()
  for (const t of types) byType.set(t, (byType.get(t) ?? 0) + 1)
  return list([...byType].map(([t, n]) => {
    const name = NAME[t] ?? t
    return n === 1 ? `${/^[AEIOU]/.test(name) ? 'an' : 'a'} ${name}` : `${n} ${plural(name)}`
  }))
}

export function areaName(ctx: Ctx, id: AreaId): string {
  return ctx.g.map.areas.find((a) => a.id === id)?.name ?? id
}

/** Whose units: "the Persians" or "a neutral kingdom". */
export function whose(ctx: Ctx, empireId: EmpireId | 'kingdom'): string {
  if (empireId === 'kingdom') return 'a neutral kingdom'
  const e = ctx.g.empires[empireId] ?? ctx.g.fallen.find((x) => x.id === empireId)
  return `the ${e?.name ?? empireId}`
}

function capital(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1)
}

/**
 * Units removed from the map outside a battle (lost at sea, disbanded,
 * policed, destroyed…): one chronicle event naming who, what, where and why.
 */
export function unitsLost(ctx: Ctx, args: { empireId: EmpireId | 'kingdom'; area: AreaId | AreaId[]; types: string[]; why: string; kind?: string; inPlainView?: boolean; verb?: string }): void {
  if (!args.types.length) return
  const areas = Array.isArray(args.area) ? args.area : [args.area]
  const e = args.empireId === 'kingdom' ? null : (ctx.g.empires[args.empireId] ?? null)
  chronicle(ctx, {
    kind: args.kind ?? 'unitsLost',
    text: `${capital(whose(ctx, args.empireId))} ${args.verb ?? 'lose'} ${unitWords(ctx, args.types, args.inPlainView)} in ${list(areas.map((a) => areaName(ctx, a)))}: ${args.why}.`,
    players: e ? [e.owner] : undefined,
    empires: e ? [e.id] : undefined,
    areas,
    data: { units: args.types.length, why: args.why, ...(typesPublic(ctx, args.inPlainView) ? { types: args.types } : {}) },
  })
}
