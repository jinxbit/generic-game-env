// One empire's history as figures and lines, for the Empire history panel
// (./EmpireHistory.tsx): its battles, trades and glory from the chronicle,
// which every game keeps whole, and its land, cities, units and level at the
// end of each turn from the moments of the past (./worldHistory.ts), which the
// game doesn't keep.
//
// Everything is counted by the chronicle's numbers (`data`), never by reading
// its texts.
//
// No React, no I/O.

import type { HarvestLine } from '../../engine/harvest.ts'
import type { AreaId, ChronicleEvent, Empire, EmpireId, GameData } from '../../types.ts'
import { gloryAfter, type WorldMoment } from './worldHistory.ts'

/** The panel's views; all but the overview have graphs. */
export type HistoryTopic = 'all' | 'glory' | 'money' | 'realm' | 'battles' | 'trades'
export type Outcome = 'won' | 'even' | 'lost'

/** The other side of a battle or trade: an empire, a neutral kingdom, or the deck ("distant lands"). */
export type Other = EmpireId | 'kingdom' | 'deck'

export interface BattleRow {
  seq: number
  turn: number
  area: AreaId | null
  other: Other
  attacked: boolean
  outcome: Outcome
  /** Units lost, and units the other side lost. */
  lost: number
  destroyed: number
}

export interface TradeRow {
  seq: number
  turn: number
  other: Other
  outcome: Outcome
  /** Levels gained. */
  levels: number
}

/** A turn's glory: each gain and loss with its reason. */
export interface GloryRow {
  turn: number
  parts: { why: string; n: number }[]
}

/** The empire as a turn left it. */
export interface RealmRow {
  turn: number
  land: number
  cities: number
  units: number
  level: number
}

/** Every empire that ever stood, the living first, each group in the order they rose. */
export function everyEmpire(g: GameData): { empire: Empire; fallen: boolean }[] {
  const byRise = (a: Empire, b: Empire) => a.startedTurn - b.startedTurn
  return [...Object.values(g.empires).sort(byRise).map((empire) => ({ empire, fallen: false })), ...[...g.fallen].sort(byRise).map((empire) => ({ empire, fallen: true }))]
}

export function battlesOf(chronicle: ChronicleEvent[], id: EmpireId): BattleRow[] {
  return chronicle.flatMap((e): BattleRow[] => {
    if (e.kind !== 'battle' || !e.empires?.includes(id)) return []
    const d = e.data as { losses?: { active: number; defender: number }; winner?: 'active' | 'defender' | null } | undefined
    // `empires` names the attacker first and leaves a kingdom out; a kingdom only ever defends.
    const attacked = e.empires[0] === id
    const [me, them] = attacked ? (['active', 'defender'] as const) : (['defender', 'active'] as const)
    return [{ seq: e.seq, turn: e.turn, area: e.areas?.[0] ?? null, other: e.empires.find((x) => x !== id) ?? 'kingdom', attacked, outcome: d?.winner === me ? 'won' : d?.winner === them ? 'lost' : 'even', lost: d?.losses?.[me] ?? 0, destroyed: d?.losses?.[them] ?? 0 }]
  })
}

export function tradesOf(chronicle: ChronicleEvent[], id: EmpireId): TradeRow[] {
  return chronicle.flatMap((e): TradeRow[] => {
    if (e.kind !== 'trade' || !e.empires?.includes(id)) return []
    const d = e.data as { winner?: EmpireId | 'deck' | null; advanced?: Record<string, number> } | undefined
    return [{ seq: e.seq, turn: e.turn, other: e.empires.find((x) => x !== id) ?? 'deck', outcome: d?.winner === id ? 'won' : d?.winner ? 'lost' : 'even', levels: d?.advanced?.[id] ?? 0 }]
  })
}

export function gloryOf(chronicle: ChronicleEvent[], id: EmpireId): GloryRow[] {
  const turns = new Map<number, GloryRow>()
  const add = (turn: number, why: string, n: number) => {
    if (!n) return
    const row = turns.get(turn) ?? { turn, parts: [] }
    row.parts.push({ why, n })
    turns.set(turn, row)
  }
  for (const e of chronicle) {
    if (e.kind === 'harvest') for (const l of (e.data?.lines as HarvestLine[] | undefined) ?? []) if (l.empireId === id) add(e.turn, words(l.what), l.glory)
    if (e.empires?.[0] !== id || typeof e.data?.glory !== 'number') continue
    if (e.kind === 'glory') add(e.turn, String(e.data.why ?? 'glory').replace(/^immediate glory: /, ''), e.data.glory)
    if (e.kind === 'gloryBought') add(e.turn, 'bought', e.data.glory)
  }
  return [...turns.values()]
}

/** An empire's place by glory among the empires on the map. */
export interface GloryPlace {
  glory: number
  /** 1 = most; equal glory shares the place. */
  rank: number
  of: number
}

const placesOf = new WeakMap<ChronicleEvent[], { empires: GameData['empires']; places: Map<EmpireId, GloryPlace> | null }>()

/**
 * Where each empire on the map stands by all the glory it has earned so far —
 * counted as the History glory graph does (gloryAfter: Harvests, immediate
 * glory and penalties, glory bought with its money) — for its card in the
 * Empires dock (Lior, 25 Dec 2026). Null while glory is secret (option 11) and
 * before anyone has earned any. Kept per chronicle: it reads all of it.
 */
export function gloryPlaces(g: GameData): Map<EmpireId, GloryPlace> | null {
  if (g.gloryBank !== null && !g.ended) return null
  const known = placesOf.get(g.chronicle)
  if (known?.empires === g.empires) return known.places
  const total = gloryAfter({}, g.chronicle)
  const ids = Object.keys(g.empires)
  const glory = (id: EmpireId) => total[id] ?? 0
  const places = ids.some((id) => glory(id) !== 0)
    ? new Map(ids.map((id) => [id, { glory: glory(id), rank: 1 + ids.filter((x) => glory(x) > glory(id)).length, of: ids.length }]))
    : null
  placesOf.set(g.chronicle, { empires: g.empires, places })
  return places
}

/** A Harvest category as words: 'landUnits' is "land units". */
const words = (what: string) => what.replace(/([a-z])([A-Z])/g, (_, a: string, b: string) => `${a} ${b.toLowerCase()}`)

/** The empire at the end of each turn it stood in; the turn under way as it is so far. */
export function realmOf(moments: WorldMoment[], id: EmpireId): RealmRow[] {
  const rows = new Map<number, RealmRow>()
  for (const m of moments) {
    const e = m.game.empires[id]
    if (!e) continue
    // A Harvest closes its own turn, though the next may have begun in the same move.
    const turn = m.events.findLast((x) => x.kind === 'harvest')?.turn ?? m.turn
    rows.set(turn, {
      turn,
      land: m.held[id] ?? 0,
      cities: Object.values(m.game.areas).filter((a) => a.heldBy === id && a.city > 0).length,
      units: Object.values(m.game.units).filter((u) => u.empireId === id).length,
      level: e.level,
    })
  }
  return [...rows.values()]
}

/** Which topic's list tells a kind of event, beside the overview. */
const TOPIC: Record<string, HistoryTopic> = {
  battle: 'battles', retreat: 'battles', capitalFalls: 'battles', eliteLost: 'battles', holyWar: 'battles', assassination: 'battles',
  trade: 'trades',
  harvest: 'glory', glory: 'glory', gloryBought: 'glory',
  income: 'money', tithe: 'money', eventMoney: 'money',
  movement: 'realm', built: 'realm', unitsRaised: 'realm', unitsLost: 'realm', rearmed: 'realm', cityFounded: 'realm', cityGrows: 'realm', citiesGrow: 'realm', areaAbandoned: 'realm', areaConverted: 'realm', capitalMoved: 'realm', homeland: 'realm', kingdomRises: 'realm', nearEnough: 'realm', disorder: 'realm', disorderRemoved: 'realm', orderRestored: 'realm', tribute: 'realm', tributeEnds: 'realm', newAge: 'realm', pastHistory: 'realm',
}
/** Told every turn or two: left to their own topic, so the overview keeps to what stood out. */
const ROUTINE = new Set(['movement', 'built', 'income', 'rearmed'])
/** Steps on the way to something that is told itself. */
const SKIPPED = new Set(['action', 'tradeTerms', 'leaderDeclined'])

/**
 * What the chronicle tells of the empire on a topic, oldest first: the events
 * that name it, and the event cards played on it. Another empire's march that
 * only met it is left out. `secret`: glory is secret (option 11), so its
 * gains stay untold.
 */
export function eventsOf(chronicle: ChronicleEvent[], id: EmpireId, topic: HistoryTopic, secret: boolean): ChronicleEvent[] {
  return chronicle.filter((e) => {
    if (SKIPPED.has(e.kind)) return false
    if (!e.empires?.includes(id) && e.data?.target !== id) return false
    if (e.kind === 'movement' && e.empires?.[0] !== id) return false
    if (secret && TOPIC[e.kind] === 'glory') return false
    return topic === 'all' ? !ROUTINE.has(e.kind) : TOPIC[e.kind] === topic
  })
}
