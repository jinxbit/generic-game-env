// One empire's history as figures and lines, for the Empire history panel
// (./EmpireHistory.tsx): its battles, trades and glory from the chronicle,
// which every game keeps whole, and its land, cities, units and level at the
// end of each turn from the moments of the past (./worldHistory.ts), which the
// game doesn't keep.
//
// Following an empire through the past (Lior, 28 Dec 2026: "follow the history
// of a specific empire"), or several together, goes by its stops: the moments with
// something of its own in them (`stopsOf`).
//
// Everything is counted by the chronicle's numbers (`data`), never by reading
// its texts.
//
// No React, no I/O.

import type { HarvestLine } from '../../engine/harvest.ts'
import { playedText } from '../../playedCard.ts'
import type { AreaId, ChronicleEvent, Empire, EmpireId, GameData } from '../../types.ts'
import { changesText, type WorldMoment } from './worldHistory.ts'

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

/**
 * The empire's glory for each turn it stood in (Lior, 26 Dec 2026), from
 * `rose` to the turn it fell, or while it stands to the last Harvest: the turn
 * under way has yet to pay, so neither it nor what it brought so far counts.
 * Null before its first full turn.
 */
export function averageGlory(chronicle: ChronicleEvent[], id: EmpireId, rose: number, fell: number | null): number | null {
  const last = fell ?? chronicle.findLast((e) => e.kind === 'harvest')?.turn ?? 0
  if (last < rose) return null
  const total = gloryOf(chronicle, id).filter((r) => r.turn <= last).reduce((n, r) => n + r.parts.reduce((m, p) => m + p.n, 0), 0)
  return total / (last - rose + 1)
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

/** What one moment of the past held for one empire. */
interface StopPart {
  id: EmpireId
  /** What the chronicle tells of it there, oldest first. */
  events: ChronicleEvent[]
  /** Its areas that changed there: taken, lost, a city, a capital. */
  changed: AreaId[]
}

/** A moment of the past with something of a followed empire's in it. */
export interface Stop {
  /** The moment's place among them all. */
  at: number
  turn: number
  /** The followed empires it concerns. */
  parts: StopPart[]
  /** Every area of theirs that changed or that their events name. */
  areas: AreaId[]
}

/**
 * The moments that concern the empires, oldest first: where the overview tells
 * something of one, or its land, cities or capital changed. What makes no
 * moment of its own (a trade, a leader) is told at the next one.
 */
export function stopsOf(moments: WorldMoment[], chronicle: ChronicleEvent[], ids: EmpireId[], secret: boolean): Stop[] {
  const own = ids.map((id) => ({ id, events: eventsOf(chronicle, id, 'all', secret), next: 0 }))
  const stops: Stop[] = []
  moments.forEach((m, at) => {
    const before = moments[at - 1]?.game
    const parts = own.flatMap((x): StopPart[] => {
      const from = x.next
      while (x.next < x.events.length && x.events[x.next].seq <= m.seq) x.next++
      const events = x.events.slice(from, x.next)
      const changed = m.changed.filter((a) => [before?.areas[a], m.game.areas[a]].some((y) => y?.heldBy === x.id || y?.capitalOf === x.id))
      return events.length || changed.length ? [{ id: x.id, events, changed }] : []
    })
    if (!parts.length) return
    // A Harvest closes its own turn, though the next may have begun in the same move.
    const turn = parts.find((p) => p.events.length)?.events[0].turn ?? m.turn
    stops.push({ at, turn, parts, areas: [...new Set(parts.flatMap((p) => [...p.changed, ...p.events.flatMap((e) => e.areas ?? [])]))] })
  })
  return stops
}

/** One thing told, and the empires it is told of; `e` is missing where only the map changed. */
export interface Line {
  ids: EmpireId[]
  text: string
  e?: ChronicleEvent
}

/** The empires' events in the order they happened. One told in the same words of several (a battle between them) is told once; one each has its own words for (a trade, a Harvest) once for each. */
export function linesOf(own: { id: EmpireId; events: ChronicleEvent[] }[], name: (id: EmpireId) => string, short: boolean): Line[] {
  const lines = new Map<string, Line & { e: ChronicleEvent }>()
  for (const { id, events } of own) {
    for (const e of events) {
      const text = told(e, id, name, short)
      const line = lines.get(`${e.seq}|${text}`)
      if (line) line.ids.push(id)
      else lines.set(`${e.seq}|${text}`, { ids: [id], text, e })
    }
  }
  return [...lines.values()].sort((a, b) => a.e.seq - b.e.seq)
}

/** A stop in words: its events in the empires' own terms, then the changes on the map they don't name. */
export function stopText(moments: WorldMoment[], stop: Stop, name: (id: EmpireId) => string): Line[] {
  const m = moments[stop.at]
  const before = moments[stop.at - 1]?.game
  const named = new Set(stop.parts.flatMap((p) => p.events.flatMap((e) => e.areas ?? [])))
  const lines = linesOf(stop.parts, name, true)
  for (const p of stop.parts) {
    const changed = p.changed.filter((a) => !named.has(a))
    if (!before || !changed.length) continue
    for (const text of changesText(before, { ...m, changed })) {
      // Land that passed from one followed empire to another is told once.
      const line = lines.find((x) => !x.e && x.text === text)
      if (line) line.ids.push(p.id)
      else lines.push({ ids: [p.id], text })
    }
  }
  return lines
}

export const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0')
export const count = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`

/** One event, in the empire's own terms where the chronicle's text is about everyone or in prose. */
export function told(e: ChronicleEvent, id: EmpireId, name: (id: EmpireId) => string, short: boolean): string {
  if (e.kind === 'harvest') {
    const n = gloryOf([e], id).flatMap((r) => r.parts).reduce((sum, p) => sum + p.n, 0)
    return n ? `Harvest: ${signed(n)} glory.` : 'Harvest: no glory.'
  }
  if (e.kind === 'income' && typeof e.data?.total === 'number') return `Production: an income of $${e.data.total}.`
  // Its full text lists every card put up: the Trades topic has it.
  if (e.kind === 'trade' && short) {
    const [r] = tradesOf([e], id)
    if (r) return `Trade with ${r.other === 'deck' ? 'distant lands' : name(r.other)}: ${r.outcome === 'won' ? 'gained the most' : r.outcome === 'lost' ? 'the other side gained more' : 'even'}${r.levels ? `, ${count(r.levels, 'level')}` : ''}.`
  }
  return playedText(e)
}
