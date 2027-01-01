// The game's log as a log of the game (./GameLog.tsx draws it): one entry per
// empire's action, with only what came of it, under its turn (Lior, 26 Dec
// 2026: "Why is the log not really a log of the game?"). The platform's own
// log has a line per move sent — passes, marker placements, moves taken back
// — because undo and history review need every one; this is made from it:
//
//   - the moves still in effect (an Undo leaves no trace here), in order;
//   - the entry each belongs to: a flipped marker (or a Forum's +1 go) opens
//     one, as rules.ts's describeAction marks it (StepData.act), and every
//     move until the next belongs to it, other players' cards and answers too;
//   - what happened, from the chronicle events each move added (StepData.ev).
//
// Free progress and the Harvest come with whichever move ended the turn; they
// are told in an entry of their own, the turn's last.
//
// Entries keep the raw log positions they cover, so one can be undone from or
// looked back at. A game without StepData (a hidden-information one begun
// before it) falls back to the platform's lines.
//
// No React, no I/O.

import { resolveHistory, type GameEvent, type GameState as PlatformState } from '@game-platform/sdk'
import type { HarvestLine } from '../../engine/harvest.ts'
import { UNIT_TYPE } from '../../engine/query.ts'
import { ACTION_LABEL } from '../../engine/turn.ts'
import type { StepData } from '../../rules.ts'
import type { ActionKind, AreaId, ChronicleEvent, ConflictRound, Empire, EmpireId, GameAction, GameData, PlayerId } from '../../types.ts'

/** One thing done within a beat, with a number of its own in "What happened" (Lior, 27 Dec 2026: "each sub step has its own number"): a march to one place, what was built in one area, a battle, a trade. */
export interface LogBit {
  text: string
  /** Where its number goes on the map: where a march ends, not where it began. None for a trade or an income, which have no one place. */
  areas: AreaId[]
  battle: boolean
}

/**
 * A stretch of an entry with one thing to see on the map: an action that
 * marches and then fights is a beat for the marches and one for each battle
 * (./Recap.tsx steps through them).
 */
export interface LogBeat {
  /** The raw log entries it covers. */
  from: number
  to: number
  parts: string[]
  /** The same as `parts`, taken apart: never empty when the beat tells anything. */
  bits: LogBit[]
  details: string[]
  areas: AreaId[]
  /** Where it was fought. */
  battles: AreaId[]
  /** The battles themselves: each one's chronicle event and the empires that fought it. */
  fights: { seq: number; empires: EmpireId[] }[]
  /** Who played an event card in it. */
  cardsBy: PlayerId[]
  /** Every empire something happened to. */
  empires: EmpireId[]
  /** Whose choice of actions it is, in an entry of kind 'choose': one beat for each player, with the log position of their markers. */
  choice?: { player: PlayerId; at: number }
}

export interface LogEntry {
  turn: number
  /** 'setup': before turn 1. 'choose': the actions being chosen. 'end': free progress and the Harvest. */
  kind: 'setup' | 'choose' | 'action' | 'end'
  /** The raw log entries it covers: its first and its last. */
  from: number
  to: number
  player: PlayerId | null
  empireId: EmpireId | null
  action: ActionKind | null
  /** What came of it, each a few words with no full stop. The empire's own start with a verb. */
  parts: string[]
  /** Glory won or lost by the way, by empire (or by player, for glory no empire won). */
  glory: { empireId: EmpireId | null; player: PlayerId | null; n: number }[]
  /** Harvest glory by player, the most first; null while glory is secret or when none was scored. */
  harvest: { player: PlayerId; n: number }[] | null
  /** The whole story, a sentence each. */
  details: string[]
  areas: AreaId[]
  /** The same in the steps it happened in; at least one. */
  beats: LogBeat[]
}

/** Moves that are no part of the game: writing the chronicle, notes, stances, and what to be asked about. */
const ASIDE = /^(CHRONICLE|NOTEBOOK$|NOTE$|STANCE$|ASK_REACTION$|SET_ADMIN_MODE$)/
/** Told by the entry's own heading, or steps on the way to something told itself. */
const SILENT = new Set(['action', 'turn', 'tradeTerms', 'leaderDeclined', 'glory'])
/** Always part of the turn's end. */
const AT_END = new Set(['harvest', 'gloryBought', 'turn'])
/** Moves whose outcome only the platform's line tells, no chronicle event. */
const TOLD_BY_LINE = new Set(['DESTINY', 'DESTINY_DISCARD', 'CHANGE_RULES', 'CONCEDE'])
const FREE = /\((free|cadenced) progress\)|No free progress/

const num = (x: unknown): number => (typeof x === 'number' ? x : 0)
const count = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`
export const signed = (n: number) => (n < 0 ? `−${-n}` : `+${n}`)
const list = (xs: string[]) => (xs.length < 2 ? (xs[0] ?? '') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`)

/** A sentence about `name` in the words that follow the name: "The Minoans found a city in Crete." is "found a city in Crete". Null when it isn't about them. */
function without(text: string, name: string): string | null {
  const said = text.replace(/^(The )+/, '')
  const bare = name.replace(/^The /, '')
  return said.startsWith(`${bare} `) ? said.slice(bare.length + 1).replace(/\.$/, '') : null
}

/** An empire's name in a sentence: some already bring their article (The Shogunate). */
const the = (name: string) => `the ${name.replace(/^The /, '')}`

interface Names {
  unit: (type: string) => string
  empire: (id: EmpireId) => string
  area: (id: AreaId) => string
  player: (id: PlayerId) => string
}

/** A battle from one side: who it was against, where, how it went and by how much. */
function battlePart(e: ChronicleEvent, own: EmpireId | null, n: Names): string {
  const d = e.data as { rounds?: ConflictRound[]; losses?: { active: number; defender: number }; winner?: 'active' | 'defender' | null; sides?: { active: string; defender: string } }
  const side = (x: 'active' | 'defender') => (/^(the )?kingdom$/i.test(d.sides?.[x] ?? '') ? 'a neutral kingdom' : the(d.sides?.[x] ?? '?'))
  const attacks = own === null || e.empires?.[0] === own || !e.empires?.includes(own)
  const [me, them] = attacks ? (['active', 'defender'] as const) : (['defender', 'active'] as const)
  const outcome = d.winner === me ? 'beat' : d.winner === them ? 'lose to' : 'fight to the last with'
  const last = d.rounds?.at(-1)
  const rounds = d.rounds?.length ?? 0
  const lost = d.losses?.[me] ?? 0
  const killed = d.losses?.[them] ?? 0
  const score = last ? `, ${last[me].total} to ${last[them].total}${rounds > 1 ? ` in round ${rounds}` : ''}` : ''
  const mine = own !== null && e.empires?.includes(own) ? '' : `${side(me).replace(/^./, (c) => c.toUpperCase())} `
  return `${mine}${outcome} ${side(them)} in ${n.area(e.areas![0])}${score} (${lost || killed ? `lost ${lost}, killed ${killed}` : 'no losses'})`
}

function battleDetails(e: ChronicleEvent, n: Names): string[] {
  const d = e.data as { rounds?: ConflictRound[]; sides?: { active: string; defender: string }; after?: string[] }
  const side = (r: ConflictRound, x: 'active' | 'defender') => `${d.sides?.[x] ?? x} ${r[x].total} (${r[x].units.length ? tally(r[x].units, n) : 'no units'}, card ${r[x].card}${r[x].tactician ? ', led by a tactician' : ''})`
  return [e.text, ...(d.rounds ?? []).map((r) => `Round ${r.round}: ${side(r, 'active')} against ${side(r, 'defender')}.`), ...(d.after ?? [])]
}

/** "2 spears, 1 archer", of unit types. */
function tally(types: string[], n: Names): string {
  const by = new Map<string, number>()
  for (const x of types) by.set(x, (by.get(x) ?? 0) + 1)
  return [...by].map(([x, k]) => count(k, n.unit(x).toLowerCase())).join(', ')
}

function tradePart(e: ChronicleEvent, own: EmpireId | null, n: Names): string {
  const d = e.data as { values?: Record<string, number>; winner?: EmpireId | 'deck' | null; advanced?: Record<string, number> }
  const me = own && e.empires?.includes(own) ? own : e.empires![0]
  const other = e.empires!.find((x) => x !== me) ?? 'deck'
  const how = d.winner === me ? 'win' : d.winner ? 'lose' : 'tie'
  const up = (id: string) => num(d.advanced?.[id])
  const partner = other === 'deck' ? 'distant lands' : the(n.empire(other))
  return [
    `trade with ${partner} and ${how} ${num(d.values?.[me])} to ${num(d.values?.[other])}`,
    ...(up(me) ? [`advance ${count(up(me), 'level')}`] : []),
    ...(other !== 'deck' && up(other) ? [`${the(n.empire(other))} advance ${count(up(other), 'level')}`] : []),
  ].join(', ')
}

/** One chronicle event as a part of an entry of `own`'s; null when it needs no telling there. */
function partOf(e: ChronicleEvent, own: EmpireId | null, n: Names): string | null {
  if (SILENT.has(e.kind)) return null
  const name = own ? n.empire(own) : null
  const about = (text: string) => (name ? without(text, name) : null) ?? text.replace(/\.$/, '')
  switch (e.kind) {
    case 'battle':
      return battlePart(e, own, n)
    case 'trade':
      return tradePart(e, own, n)
    case 'income':
      return typeof e.data?.total === 'number' ? `earn $${e.data.total}` : about(e.text)
    case 'built':
      // Its text ends in how much was kept back; the sum says it better.
      return `${about(e.text).replace(/, (spending every coin|keeping .*)$/, '')}${typeof e.data?.left === 'number' ? ` ($${e.data.left} left)` : ''}`
    case 'empireRises': {
      const where = / in (.*)\.$/.exec(e.text)?.[1]
      return where ? `rise in ${where}` : about(e.text)
    }
    case 'empireFalls':
      return about(e.text).replace(/^of .*? (?=pass from history)/, '')
    case 'artefact': {
      const what = /^(.*?) (?:arises among|befalls) the /.exec(e.text)?.[1]
      return own && e.empires?.[0] === own && what ? `${/ befalls /.test(e.text) ? 'suffer' : 'gain'} ${what}${e.areas?.[0] ? ` in ${n.area(e.areas[0])}` : ''}` : about(e.text)
    }
    default:
      // "A Builder rises among the Sumerians in Egypt" needs no Sumerians in an entry of theirs.
      return name ? about(e.text).replace(` among ${the(name)}`, '').replace(` of ${the(name)}`, '') : about(e.text)
  }
}

type MoveData = { from: AreaId; to: AreaId; by: string; units: number; carried: number; types?: string[]; cargo?: string[] }

/** The marches of a movement event, one for each place reached and way of getting there (engine/manoeuvre.ts chronicleMoves tells them all in one sentence). */
function marchBits(e: ChronicleEvent, whole: string, n: Names): LogBit[] {
  const groups = new Map<string, MoveData[]>()
  for (const m of (e.data?.moves as MoveData[] | undefined) ?? []) {
    const k = `${m.to}|${m.carried ? 'ship' : m.by}`
    groups.set(k, [...(groups.get(k) ?? []), m])
  }
  if (groups.size < 2) return [{ text: whole, areas: groups.size ? [[...groups.values()][0][0].to] : (e.areas ?? []), battle: false }]
  const bits = [...groups.values()].map((ms): LogBit => {
    const { to, by } = ms[0]
    const carried = ms[0].carried > 0
    const of = (types: (string[] | undefined)[], many: number) => (types.every(Boolean) ? tally(types.flat() as string[], n) : count(many, 'unit'))
    const what = of(ms.map((m) => (carried ? m.cargo : m.types)), ms.reduce((sum, m) => sum + (carried ? m.carried : m.units), 0))
    const from = `from ${list([...new Set(ms.map((m) => n.area(m.from)))])}`
    const text = carried
      ? `ship ${what} ${from} to ${n.area(to)}`
      : by === 'land' ? `march ${from} into ${n.area(to)} (${what})` : by === 'sea' ? `sail ${from} to ${n.area(to)} (${what})` : by === 'air' ? `fly ${from} to ${n.area(to)} (${what})` : `send Star Wars ${from} to ${n.area(to)}`
    return { text, areas: [to], battle: false }
  })
  // "Arabia is entered empty, and its city is reduced." follows the marches.
  const reduced = /\. (.* entered empty, .*)$/.exec(whole)?.[1]
  if (reduced) bits.push({ text: reduced, areas: (e.areas ?? []).filter((a) => reduced.split(' entered empty')[0].includes(n.area(a))), battle: false })
  return bits
}

const NTH = ['', '', 'a second', 'a third', 'a fourth', 'a fifth']

/**
 * A card event as it is told when its player already played one of that name in
 * the same entry (`counts`): "Computer played a second Chaos on Armenia." In the
 * same words as the first it would be left out as a repeat (`once`, `merged`),
 * and what it did would seem to come from the first one, though that was
 * cancelled (Lior, 1 Jan 2027: "Why did the chaos affect me if I canceled it?").
 */
function nthPlay(e: ChronicleEvent, counts: Map<string, number>): ChronicleEvent {
  const name = e.data?.event
  if (e.kind !== 'event' || typeof e.data?.cardId !== 'number' || typeof name !== 'string') return e
  const key = `${e.players?.[0]}|${name}`
  const nth = (counts.get(key) ?? 0) + 1
  counts.set(key, nth)
  return nth < 2 ? e : { ...e, text: e.text.replace(` played ${name}`, () => ` played ${NTH[nth] ?? 'one more'} ${name}`) }
}

/** What a Production raised, area by area (engine/production.ts chronicleBuilt). */
function builtBits(e: ChronicleEvent, whole: string, n: Names): LogBit[] {
  const d = (e.data ?? {}) as { units?: { type: string; area: AreaId; count: number }[]; forts?: AreaId[]; elite?: unknown; left?: number }
  const units = d.units ?? []
  const forts = d.forts ?? []
  const at = [...new Set([...forts, ...units.map((u) => u.area)])]
  const bits = at.map((a): LogBit => ({ text: `build ${list([...(forts.includes(a) ? ['a fort'] : []), ...units.filter((u) => u.area === a).map((u) => count(u.count, n.unit(u.type).toLowerCase()))])} in ${n.area(a)}`, areas: [a], battle: false }))
  if (d.elite) bits.push({ text: 'build an elite marker', areas: [], battle: false })
  if (bits.length < 2) return [{ text: whole, areas: at, battle: false }]
  if (typeof d.left === 'number') bits[bits.length - 1].text += ` ($${d.left} left)`
  return bits
}

/** An event's part taken apart; `whole` is all of it as `partOf` tells it. */
function bitsOf(e: ChronicleEvent, whole: string, n: Names): LogBit[] {
  if (e.kind === 'movement') return marchBits(e, whole, n)
  if (e.kind === 'built') return builtBits(e, whole, n)
  // An income comes from every land held: numbering them all would say nothing.
  return [{ text: whole, areas: e.kind === 'income' ? [] : (e.areas ?? []), battle: e.kind === 'battle' }]
}

/** A player's choice of actions in a sentence. Until the turn is over the markers lie face-down (`open` false), and it names none. */
function choiceOf(a: Extract<GameAction, { type: 'PLACE_MARKERS' }>, player: PlayerId, open: boolean, n: Names): string {
  const who = n.player(player)
  if (!open) return `${who} chooses actions, face-down until they are used.`
  const each = a.placements.map(({ empireId, face, plan }) => {
    const what = face === 'wild' ? (plan ? `${ACTION_LABEL[plan]} (with the Wild marker)` : 'the Wild marker') : ACTION_LABEL[face]
    return empireId ? `${what} for ${the(n.empire(empireId))}` : what
  })
  return `${who} chooses ${each.length ? list(each) : 'no actions'}.`
}

function harvestOf(g: GameData, e: ChronicleEvent): { player: PlayerId; n: number }[] {
  const by = new Map<PlayerId, number>()
  for (const l of (e.data?.lines as HarvestLine[] | undefined) ?? []) {
    const owner = (g.empires[l.empireId] ?? g.fallen.find((x) => x.id === l.empireId))?.owner
    if (owner) by.set(owner, (by.get(owner) ?? 0) + l.glory)
  }
  return [...by].map(([player, n]) => ({ player, n })).sort((a, b) => b.n - a.n)
}

/** The log, oldest first. `state` is the one `events` lead to (PlatformSlots.logEvents). */
export function gameLog(events: GameEvent[], state: PlatformState): LogEntry[] {
  const g = state.game as GameData
  const history = state.actionHistory
  const empires = new Map<EmpireId, Empire>([...g.fallen, ...Object.values(g.empires)].map((e) => [e.id, e]))
  const areas = new Map(g.map.areas.map((a) => [a.id, a.name]))
  const n: Names = { unit: (type) => UNIT_TYPE[type]?.name ?? type, empire: (id) => empires.get(id)?.name ?? 'empire', area: (id) => areas.get(id) ?? id, player: (id) => g.players[id] ? (state.players.find((p) => p.id === id)?.displayName ?? 'Someone') : 'Someone' }
  const secret = g.gloryBank !== null && !g.ended
  const bySeq = new Map(g.chronicle.map((e) => [e.seq, e]))
  const lines = new Map<number, GameEvent[]>()
  for (const e of events) lines.set(e.entryIndex, [...(lines.get(e.entryIndex) ?? []), e])
  const inEffect = new Set(resolveHistory(history).effective)

  const out: LogEntry[] = []
  let cur: LogEntry | null = null
  /** The entry whose next news is a beat of its own: a battle has begun, or is over. */
  let split: LogEntry | null = null
  let now = 0
  const newBeat = (from: number): LogBeat => ({ from, to: from, parts: [], bits: [], details: [], areas: [], battles: [], fights: [], cardsBy: [], empires: [] })
  /** The beat of an entry that news of the move being read belongs to. */
  const beatOf = (e: LogEntry): LogBeat => {
    const last = e.beats[e.beats.length - 1]
    if (split !== e || last.from === now) return last
    split = null
    if (!last.parts.length && !last.details.length) return last
    e.beats.push(newBeat(now))
    return e.beats[e.beats.length - 1]
  }
  const open = (kind: LogEntry['kind'], turn: number, index: number, act?: StepData['act']) => {
    cur = { turn, kind, from: index, to: index, player: act?.player ?? null, empireId: act?.empireId ?? null, action: act?.action ?? null, parts: [], glory: [], harvest: null, details: [], areas: [], beats: [newBeat(index)] }
    out.push(cur)
    return cur
  }
  const played = new Map<LogEntry, Map<string, number>>()
  const tell = (entry: LogEntry, told: ChronicleEvent) => {
    const e = nthPlay(told, played.get(entry) ?? played.set(entry, new Map()).get(entry)!)
    if (e.kind === 'empireRises' && !entry.empireId) entry.empireId = e.empires?.[0] ?? null
    // Neither is news by itself: they must not open a beat.
    if (e.kind === 'action' || e.kind === 'turn') return void entry.beats[entry.beats.length - 1].areas.push(...(e.areas ?? []))
    const to = beatOf(entry)
    to.areas.push(...(e.areas ?? []))
    to.empires.push(...(e.empires ?? []))
    if (e.kind === 'battle') {
      to.battles.push(...(e.areas ?? []))
      to.fights.push({ seq: e.seq, empires: e.empires ?? [] })
    }
    if (e.kind === 'event' && typeof e.data?.cardId === 'number') to.cardsBy.push(...(e.players ?? []))
    if (e.kind === 'glory' || e.kind === 'gloryBought') {
      if (secret) return
      const empireId = e.empires?.[0] ?? null
      const player = empireId ? null : (e.players?.[0] ?? null)
      const same = entry.glory.find((x) => x.empireId === empireId && x.player === player)
      if (same) same.n += num(e.data?.glory)
      else entry.glory.push({ empireId, player, n: num(e.data?.glory) })
      to.details.push(e.text)
      return
    }
    if (e.kind === 'harvest') {
      if (secret) return void to.details.push(`Harvest of turn ${e.turn}.`)
      entry.harvest = harvestOf(g, e)
      // "Harvest of turn 5 (age 1): Minoans 4 (…), Bantu 3 (…)." is an empire a line.
      const [head, ...rest] = e.text.replace(/\.$/, '').split(': ')
      to.details.push(`${head}:`, ...rest.join(': ').split(/(?<=\)| 0), /))
      return
    }
    to.details.push(...(e.kind === 'battle' ? battleDetails(e, n) : [e.text]))
    const part = partOf(e, entry.empireId, n)?.replace(/ \(\d\d\.\d{3}\)/, '')
    // The trade itself before what its levels brought, which the engine tells first.
    if (part && e.kind === 'trade') {
      to.parts.unshift(part)
      to.bits.unshift(...bitsOf(e, part, n))
    } else if (part) {
      to.parts.push(part)
      to.bits.push(...bitsOf(e, part, n))
    }
  }

  /** Something only the platform's line tells: it has no place on the map. */
  const add = (to: LogBeat, text: string) => {
    to.parts.push(text)
    to.bits.push({ text, areas: [], battle: false })
  }

  const battleIn = ([first, last]: [number, number]) => {
    for (let seq = first; seq <= last; seq++) if (bySeq.get(seq)?.kind === 'battle') return true
    return false
  }

  history.forEach((logged, index) => {
    const type = logged.action.type as string
    now = index
    if (!inEffect.has(logged) || ASIDE.test(type)) return
    const said = lines.get(index) ?? []
    const data = said.flatMap((l) => (l.data ? [l.data as StepData] : []))
    const act = data.find((d) => d.act)?.act
    const message = said.map((l) => l.message).join(' ')
    if (act) open('action', logged.turn, index, act)
    else if (!cur || cur.turn !== logged.turn) open(logged.turn < 1 ? 'setup' : 'choose', logged.turn, index)
    const here = cur!
    here.to = index
    if (type === 'PLACE_MARKERS' && here.kind === 'choose' && logged.action.playerId) {
      split = here
      const mine = beatOf(here)
      mine.choice = { player: logged.action.playerId, at: index }
      // Details only: the Log tab's line for the choosing stays short.
      mine.details.push(choiceOf(logged.action as unknown as Extract<GameAction, { type: 'PLACE_MARKERS' }>, mine.choice.player, Boolean(g.ended) || g.turn > logged.turn, n))
      split = here
    }
    const upkeep = /pay (\d+) to maintain/.exec(message)?.[1]
    // From here on the line tells of the turn's end (free progress), whatever move brought it on.
    const free = message.search(FREE)
    let end: LogEntry | null = here.kind === 'end' ? here : null
    const ending = () => (end ??= open('end', here.turn, index))
    if (free >= 0) {
      const up = message.match(/\((?:free|cadenced) progress\)/g)?.length ?? 0
      add(beatOf(ending()), up ? `Free progress for ${count(up, 'empire')}` : 'No free progress')
    }
    for (const d of data) for (let seq = d.ev?.[0] ?? 1; seq <= (d.ev?.[1] ?? 0); seq++) {
      const e = bySeq.get(seq)
      if (!e || e.kind === 'turn') continue
      tell(AT_END.has(e.kind) || (free >= 0 && message.indexOf(e.text) > free) ? ending() : here, e)
      if (e.kind === 'income' && upkeep) add(beatOf(here), `pay $${upkeep} upkeep`)
    }
    if (TOLD_BY_LINE.has(type) || (type !== 'PLACE_MARKERS' && !data.length && said.length && !lineSaysNothing(message, type))) {
      // The first sentence is the move's own; a turn's end may follow it.
      const text = message.replaceAll('{player}', n.player(said[0].playerId ?? '')).replace(/(\.) .*$/, '$1')
      beatOf(here).details.push(text)
      if (TOLD_BY_LINE.has(type)) add(beatOf(here), without(text, n.player(here.player ?? '')) ?? text.replace(/\.$/, ''))
    }
    if (/(^| )Conflict in /.test(message) || data.some((d) => d.ev && battleIn(d.ev))) split = here
  })
  for (const e of out) {
    e.parts = merged(e.beats.flatMap((b) => b.parts), e.kind)
    e.details = e.beats.flatMap((b) => b.details)
    e.areas = [...new Set(e.beats.flatMap((b) => b.areas))]
    e.beats.forEach((b, i) => {
      // Up to the move before the next one's: a move with nothing to tell belongs to what came before it.
      b.to = i + 1 < e.beats.length ? e.beats[i + 1].from - 1 : e.to
      b.parts = merged(b.parts, e.kind)
      b.bits = e.kind === 'end' ? b.parts.map((text) => b.bits.find((x) => x.text === text) ?? { text, areas: [], battle: false }) : once(b.bits)
      if (!b.bits.length && b.details.length) b.bits = [{ text: b.details[0].replace(/\.$/, ''), areas: b.areas, battle: false }]
      for (const k of ['areas', 'battles', 'empires'] as const) b[k] = [...new Set(b[k])]
    })
  }
  return out
}

/** "Bob: pass window." is all the platform can say of a move the game has no words for. */
function lineSaysNothing(message: string, type: string): boolean {
  return message.endsWith(`: ${type.toLowerCase().replace(/_/g, ' ')}.`)
}

/** Parts of one kind told together: every artefact gained in one, and at the turn's end every empire that enters an age. */
function merged(parts: string[], kind: LogEntry['kind']): string[] {
  const out: string[] = []
  const gather = (pattern: RegExp, join: (found: RegExpExecArray[]) => string) => {
    const found = parts.map((p) => pattern.exec(p)).filter((m) => m !== null)
    if (found.length < 2) return
    const at = parts.indexOf(found[0][0])
    parts = parts.filter((p) => !pattern.test(p))
    parts.splice(at, 0, join(found))
  }
  gather(/^gain (.*)$/, (m) => `gain ${list(m.map((x) => x[1]))}`)
  gather(/^found a city in (.*)$/, (m) => `found cities in ${list(m.map((x) => x[1]))}`)
  if (kind === 'end') {
    const ages = [...new Set(parts.flatMap((p) => / enter age (\d)$/.exec(p)?.[1] ?? []))]
    for (const age of ages) gather(new RegExp(`^(.*) enter age ${age}$`), (m) => `${list(m.map((x) => x[1]))} enter age ${age}`)
  }
  for (const p of parts) if (!out.includes(p)) out.push(p)
  return out
}

/** Bits that say the same, once, on all their areas. */
function once(bits: LogBit[]): LogBit[] {
  const out = new Map<string, LogBit>()
  for (const b of bits) {
    const same = out.get(b.text)
    out.set(b.text, same ? { ...same, areas: [...new Set([...same.areas, ...b.areas])] } : b)
  }
  return [...out.values()]
}

/** A part as the start of a sentence. */
export const capital = (part: string) => part.charAt(0).toUpperCase() + part.slice(1)

let lastRead: { events: GameEvent[]; state: PlatformState; log: LogEntry[] } | null = null
/** `gameLog`, made once for the Log tab and "What happened", which both show it. */
export function gameLogOnce(events: GameEvent[], state: PlatformState): LogEntry[] {
  if (lastRead?.events !== events || lastRead.state !== state) lastRead = { events, state, log: gameLog(events, state) }
  return lastRead.log
}

/** An entry's parts as one line of text. */
export function summary(entry: Pick<LogEntry, 'parts'>): string {
  const text = entry.parts.map((p, i) => (i === 0 ? capital(p) : p.replace(/^An? /, (x) => x.toLowerCase()))).join('; ')
  return text ? `${text}.` : ''
}
