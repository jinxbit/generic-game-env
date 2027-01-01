// The history of the world as moments (WorldMoment): what the History map
// mode (./WorldHistory.tsx) steps and plays through.
//
// Nothing about the past map is stored, but the game is event-sourced, so the
// platform can walk it (PlatformSlots.pastStates). `worldHistory` walks it
// once, a slice at a time so a long game doesn't freeze the page, and keeps a
// moment wherever the world changed: land or a city changed hands, an empire
// came or went, a battle was fought, a Harvest was scored. Moves that change only money, cards or
// where units stand are folded into the next moment. Moves taken back by an
// Undo never happened here.
//
// Kept between calls: a new move adds to the walk, and an Undo goes back to
// the start of the turn it falls in rather than to the beginning.
//
// The same walk keeps every empire's income and spending (./moneyLedger.ts), and
// which units each battle's two armies were made of: its chronicle event names
// them by id only, and the fallen are gone by the time it is told.
//
// No React, no I/O.

import type { GameState as PlatformState } from '@game-platform/sdk'
import type { PastStates, PastStep } from '@game-platform/sdk/ui'
import { ageOf } from '../../data/progress.ts'
import { HIDDEN_UNIT } from '../../engine/query.ts'
import type { HarvestLine } from '../../engine/harvest.ts'
import type { GameState } from '../../rules.ts'
import { ledgerAfter, type Ledger } from './moneyLedger.ts'
import { playedText } from '../../playedCard.ts'
import type { AnnalEntry, AreaId, ChronicleEvent, EmpireId, GameData, UnitId } from '../../types.ts'

/** What each empire gained (or lost) in each turn, bought glory included, by turn; only turns and empires with something. */
export type EarnedGlory = Record<number, Record<EmpireId, number>>

/** The unit types an army stood with as a battle began, by what became of them; null for one that can't be told. */
export interface Army {
  lived: (string | null)[]
  fell: (string | null)[]
}
/** Each battle's two armies, by its chronicle event's number. */
export type Armies = Record<number, { active: Army; defender: Army }>

export interface WorldMoment {
  turn: number
  /** The most advanced empire's age (1-7). */
  age: number
  /** The game then, without its logs and texts: enough to draw the map and an area's card. */
  game: GameData
  /** What happened since the moment before, in the chronicle's words. */
  events: ChronicleEvent[]
  /** Areas whose holder, city, capital or temple changed. */
  changed: AreaId[]
  battles: AreaId[]
  /** Who fought in them. */
  armies: Armies
  /** Land areas each empire holds. */
  held: Record<EmpireId, number>
  /** All the glory each empire has brought its player so far, fallen empires included (gloryAfter). */
  glory: Record<EmpireId, number>
  /** The same glory by the turn it was earned in (earnedAfter). */
  earned: EarnedGlory
  /** What every empire earned and spent by then, by turn. */
  ledger: Ledger
  /** The last chronicle event by then, to date the moment from the annals (yearsOf). */
  seq: number
}

/** Chronicle events that make a moment of their own, even with nothing changed on the map. */
const HEADLINES = new Set(['empireRises', 'empireFalls', 'empireTaken', 'battle', 'capitalFalls', 'capitalMoved', 'kingdomRises', 'holyWar', 'nuke', 'worldWarEnds', 'newAge', 'climate', 'harvest', 'gameOver'])
/** Events told at the moment they lead to, which don't make one. */
const TOLD = new Set([...HEADLINES, 'movement', 'cityFounded', 'cityGrows', 'citiesGrow', 'temple', 'templeDestroyed', 'leaderRises', 'leaderDefects', 'assassination', 'areaAbandoned', 'areaConverted', 'disorder', 'event', 'heresy'])

/** How long one slice of the walk may hold the page, in ms. */
const SLICE = 12

/** A turn's start in the walk: where an Undo within that turn picks it up again. */
interface Mark {
  done: number
  state: PlatformState
  moments: number
  pending: ChronicleEvent[]
  glory: Record<EmpireId, number>
  earned: EarnedGlory
  ledger: Ledger
  seq: number
}

const stepKey = (s: PastStep) => `${s.entry.timestamp}|${s.inEffect}`

/** `record` with every value equal to its namesake in `before` replaced by that one, so hundreds of moments share what didn't change. */
function shared<T extends object>(before: Record<string, T> | undefined, record: Record<string, T>): Record<string, T> {
  if (!before) return record
  return Object.fromEntries(Object.entries(record).map(([k, v]) => [k, before[k] && JSON.stringify(before[k]) === JSON.stringify(v) ? before[k] : v]))
}

/** The game with what the map never reads emptied. */
function slim(g: GameData, before: GameData | undefined): GameData {
  return {
    ...g,
    // Nobody acts in the past: land then goes by its holder (../landNow.ts), so its marks don't flicker with every action played back.
    step: { kind: 'gameOver' },
    areas: shared(before?.areas, g.areas),
    units: shared(before?.units, g.units),
    empires: shared(before?.empires, g.empires),
    leaders: shared(before?.leaders, g.leaders),
    chronicle: [],
    chronicleEntries: [],
    journal: [],
    chronicleNotebook: undefined,
    chronicleRetellings: undefined,
    chronicleArticles: undefined,
    chroniclePodcasts: undefined,
    chronicleStories: undefined,
    annals: undefined,
    annalsLedger: undefined,
    annalCritiques: undefined,
    annalSources: undefined,
    relations: undefined,
    stances: undefined,
  }
}

/** The areas whose holder, city, capital or temple differs. */
export function changedAreas(a: GameData, b: GameData): AreaId[] {
  return Object.keys(b.areas).filter((id) => {
    const x = a.areas[id]
    const y = b.areas[id]
    return x !== y && (x?.heldBy !== y.heldBy || x.city !== y.city || x.capitalOf !== y.capitalOf || x.temple?.religion !== y.temple?.religion)
  })
}

function heldLand(g: GameData): Record<EmpireId, number> {
  const out: Record<EmpireId, number> = {}
  for (const a of g.map.areas) {
    const h = a.kind === 'land' ? g.areas[a.id]?.heldBy : null
    if (h && h !== 'kingdom') out[h] = (out[h] ?? 0) + 1
  }
  return out
}

/**
 * Each empire's glory after `events`, on top of `soFar`: its scoring in every
 * Harvest, what it won or lost in between (immediate glory, penalties), and the
 * glory bought with its money (Lior, 24 Dec 2026: "attribute bought glory to the
 * empire that contributed the money"). A player's total never goes below 0,
 * which an empire's own sum doesn't know.
 */
function gloryAfter(soFar: Record<EmpireId, number>, events: ChronicleEvent[]): Record<EmpireId, number> {
  const gains = gloryGains(events)
  if (!gains.length) return soFar
  const out = { ...soFar }
  for (const { id, n } of gains) out[id] = (out[id] ?? 0) + n
  return out
}

/** The same, kept apart by the turn it was earned in; a Harvest counts for the turn it ends. */
function earnedAfter(soFar: EarnedGlory, events: ChronicleEvent[]): EarnedGlory {
  let out = soFar
  for (const { id, n, turn } of gloryGains(events)) if (n) out = { ...out, [turn]: { ...out[turn], [id]: (out[turn]?.[id] ?? 0) + n } }
  return out
}

/** Every gain and loss of an empire's glory in `events`. */
function gloryGains(events: ChronicleEvent[]): { id: EmpireId; n: number; turn: number }[] {
  return events.flatMap((e) => {
    if (e.kind === 'harvest') return ((e.data?.lines as HarvestLine[] | undefined) ?? []).map((l) => ({ id: l.empireId, n: l.glory, turn: e.turn }))
    if ((e.kind === 'glory' || e.kind === 'gloryBought') && e.empires?.[0] && typeof e.data?.glory === 'number') return [{ id: e.empires[0], n: e.data.glory, turn: e.turn }]
    return []
  })
}

function moment(g: GameData, before: GameData | undefined, events: ChronicleEvent[], glory: Record<EmpireId, number>, earned: EarnedGlory, ledger: Ledger, seq: number, armies: Armies = {}): WorldMoment {
  return {
    turn: g.turn,
    age: Math.max(1, ...Object.values(g.empires).map((e) => ageOf(e.level))),
    game: slim(g, before),
    events,
    changed: before ? changedAreas(before, g) : [],
    battles: [...new Set(events.filter((e) => e.kind === 'battle').flatMap((e) => e.areas ?? []))],
    armies,
    held: heldLand(g),
    glory,
    earned,
    ledger,
    seq,
  }
}

/** Whether glory is still kept secret (option 11). It is until the game is over, so the last moment tells, whichever one is shown. */
export function glorySecret(moments: WorldMoment[]): boolean {
  const { gloryBank, ended } = moments[moments.length - 1].game
  return gloryBank !== null && !ended
}

/** An event in one line; a Harvest's own text lists every empire's scoring, so only its best are named here, and none while glory is `secret`. */
export function eventLine(e: ChronicleEvent, nameOf: (id: EmpireId) => string, secret = false): string {
  if (e.kind !== 'harvest') return playedText(e)
  if (secret) return `Harvest of turn ${e.turn}.`
  const best = Object.entries(gloryAfter({}, [e])).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]).slice(0, 3)
  return `Harvest of turn ${e.turn}${best.length ? `: ${best.map(([id, n]) => `${nameOf(id)} +${n}`).join(', ')}` : ''}.`
}

/** What changed on the map between two moments, for one the chronicle has no words for (a capital chosen at set-up, land left behind). */
export function changesText(before: GameData, m: WorldMoment): string[] {
  const g = m.game
  const area = (id: AreaId) => g.map.areas.find((a) => a.id === id)?.name ?? id
  const people = (id: EmpireId | 'kingdom') => (id === 'kingdom' ? 'A neutral kingdom' : `The ${g.empires[id]?.name ?? before.empires[id]?.name ?? id}`)
  const holds = (id: EmpireId | 'kingdom') => (id === 'kingdom' ? 'holds' : 'hold')
  const taken = new Map<EmpireId | 'kingdom', string[]>()
  const left: string[] = []
  const out: string[] = []
  for (const id of m.changed) {
    const x = before.areas[id]
    const y = g.areas[id]
    if (x?.heldBy !== y.heldBy) {
      if (y.heldBy) taken.set(y.heldBy, [...(taken.get(y.heldBy) ?? []), area(id)])
      else left.push(area(id))
    }
    if (y.capitalOf && x?.capitalOf !== y.capitalOf) out.push(`${people(y.capitalOf)} have their capital in ${area(id)}.`)
    else if (y.city > (x?.city ?? 0)) out.push(`The city in ${area(id)} grows.`)
    else if (y.city < (x?.city ?? 0)) out.push(y.city ? `The city in ${area(id)} shrinks.` : `The city in ${area(id)} is gone.`)
    if (y.temple && x?.temple?.religion !== y.temple.religion) out.push(`A temple stands in ${area(id)}.`)
    else if (x?.temple && !y.temple) out.push(`The temple in ${area(id)} is gone.`)
  }
  return [...[...taken].map(([who, where]) => `${people(who)} now ${holds(who)} ${where.join(', ')}.`), ...(left.length ? [`Nobody holds ${left.join(', ')} any more.`] : []), ...out]
}

/** The armies of the battles in `events`; `typeOf` a unit of theirs, fallen or not. */
function armiesOf(events: ChronicleEvent[], typeOf: (id: UnitId) => string | undefined): Armies {
  const types = (ids: UnitId[]) => ids.map((id) => {
    const type = typeOf(id)
    return type === undefined || type === HIDDEN_UNIT ? null : type
  })
  return Object.fromEntries(events.flatMap((e) => {
    const units = e.kind === 'battle' ? (e.data?.units as Record<'active' | 'defender', { lived: UnitId[]; fell: UnitId[] }> | undefined) : undefined
    if (!units) return []
    const army = ({ lived, fell }: { lived: UnitId[]; fell: UnitId[] }) => ({ lived: types(lived), fell: types(fell) })
    return [[e.seq, { active: army(units.active), defender: army(units.defender) }]]
  }))
}

export interface WorldHistory {
  /**
   * Walks `past` (on from the last call where it can) and returns its
   * moments; the last is always the world as it is now. `progress` hears how
   * far it is, 0 to 1. Null when `cancelled` said to stop. Throws when the
   * log doesn't replay.
   */
  read: (past: PastStates, progress?: (done: number) => void, cancelled?: () => boolean) => Promise<WorldMoment[] | null>
}

export function worldHistory(): WorldHistory {
  let done: string[] = []
  let state: PlatformState | null = null
  let moments: WorldMoment[] = []
  /** Events seen since the last moment. */
  let pending: ChronicleEvent[] = []
  /** Each empire's glory so far. */
  let glory: Record<EmpireId, number> = {}
  /** The same by turn. */
  let earned: EarnedGlory = {}
  /** Each empire's income and spending so far. */
  let ledger: Ledger = {}
  /** The last chronicle event seen. */
  let seq = -1
  let marks: Mark[] = []
  /** The type of every unit in the conflict under way, from its start: those that fall in its first rounds are gone when it ends. */
  let fighting: Record<UnitId, string> = {}

  const gameOf = (s: PlatformState) => s.game as GameData

  function restart(past: PastStates) {
    done = []
    state = past.start
    glory = {}
    earned = {}
    ledger = {}
    seq = gameOf(state).chronicle.at(-1)?.seq ?? -1
    moments = [moment(gameOf(state), undefined, [], glory, earned, ledger, seq)]
    pending = []
    marks = []
  }

  /** Back to the last point the new steps still share with what was walked. */
  function rewind(past: PastStates) {
    let same = 0
    while (same < done.length && same < past.steps.length && done[same] === stepKey(past.steps[same])) same++
    if (state && same === done.length) return
    fighting = {}
    marks = marks.filter((m) => m.done <= same)
    const mark = marks.at(-1)
    if (!mark) return restart(past)
    done = done.slice(0, mark.done)
    state = mark.state
    moments = moments.slice(0, mark.moments)
    pending = [...mark.pending]
    glory = mark.glory
    earned = mark.earned
    ledger = mark.ledger
    seq = mark.seq
  }

  function take(past: PastStates, step: PastStep) {
    const before = state!
    const after = past.next(before, step)
    state = after
    done.push(stepKey(step))
    if (!step.inEffect) return
    const g = gameOf(after)
    const { units } = gameOf(before)
    const typeOf = (id: UnitId) => fighting[id] ?? units[id]?.type ?? g.units[id]?.type
    const last = moments[moments.length - 1]
    const fresh: ChronicleEvent[] = []
    for (let i = g.chronicle.length - 1; i >= 0 && g.chronicle[i].seq > seq; i--) fresh.unshift(g.chronicle[i])
    seq = fresh.at(-1)?.seq ?? seq
    glory = gloryAfter(glory, fresh)
    earned = earnedAfter(earned, fresh)
    ledger = ledgerAfter(ledger, before as GameState, g, step.entry.action.type, fresh)
    pending.push(...fresh.filter((e) => TOLD.has(e.kind)))
    if (fresh.some((e) => HEADLINES.has(e.kind)) || changedAreas(last.game, g).length) {
      moments.push(moment(g, last.game, pending, glory, earned, ledger, seq, armiesOf(fresh, typeOf)))
      pending = []
    }
    // Told of the battle that ended first: the next one may have begun in the same move.
    const start = g.step.kind === 'conflicts' ? g.step.conflict?.startUnits : undefined
    fighting = start ? Object.fromEntries([...start.active, ...start.defender].flatMap((id) => (typeOf(id) ? [[id, typeOf(id)!]] : []))) : {}
    if (g.turn !== gameOf(before).turn) marks.push({ done: done.length, state: after, moments: moments.length, pending: [...pending], glory, earned, ledger, seq })
  }

  return {
    async read(past, progress, cancelled) {
      rewind(past)
      let since = performance.now()
      while (done.length < past.steps.length) {
        take(past, past.steps[done.length])
        if (performance.now() - since < SLICE) continue
        progress?.(done.length / past.steps.length)
        await new Promise((r) => setTimeout(r))
        if (cancelled?.()) return null
        since = performance.now()
      }
      const last = moments[moments.length - 1]
      return [...moments, moment(gameOf(state!), last.game, pending, glory, earned, ledger, seq)]
    },
  }
}

/** Each moment's year as the annals date it ("c. 1240 BC"): that of the last event they tell by then, or null where they are silent. */
export function yearsOf(moments: WorldMoment[], annals: AnnalEntry[]): (string | null)[] {
  const dated = annals.flatMap((a) => (a.year ? a.events.map((seq) => ({ seq, year: a.year })) : [])).sort((a, b) => a.seq - b.seq)
  let i = 0
  let year: string | null = null
  return moments.map((m) => {
    while (i < dated.length && dated[i].seq <= m.seq) year = dated[i++].year
    return year
  })
}
