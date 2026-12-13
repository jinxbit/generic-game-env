// The relations pass: the story between two peoples, laid over the annals
// (Lior, 12 Dec 2026). "Empires coexist in a state of competition, either in
// peace or war. The game describes armed warfare in detail, while peace-time
// manoeuvring doesn't exist." The annals tell only what the simulation shows;
// after each period's annals, this pass reads every interaction between two
// peoples so far and tells what lay between them: a rolled "means to an end"
// in peace (a treaty, a marriage, a debt, a shared shrine), the crisis that
// breaks it into the war the annals tell, the war, and its aftermath.
//
// The engine decides, the pass words:
// - **Pairs**: two peoples that have met in the record (a march on the other,
//   a battle, a trade, a betrayal), told every period from their first
//   meeting while both stand.
// - **Phase** per period, from the record: war breaks out (the crisis) the
//   first period they clash after peace; war while the clashes go on; the
//   aftermath the period after the last clash; peace otherwise.
// - **The bond**: one means to an end per pair, rolled from what the two
//   peoples prize (their cards' glory categories) and the era
//   (data/chronicleRelations.ts MEANS), kept until a war ends it; the
//   aftermath brings a new one. A fallen people keeps its prizes (`prizes`
//   reads `game.fallen` too): the lab runs from a game's end, and before
//   13 Dec 2026 every people fallen by then was told as prizing nothing,
//   its bond the default envoys and gifts.
// - **Rolls per period**: the step the bond takes in peace, the cause of the
//   crisis (a betrayal in the record forces it), the shape of the aftermath.
//
// The annals never read the relations: they stay a record of what happened.
// Entries are kept apart, in `game.relations` (the chronicle lab keeps them;
// the game does not write them yet). Two lab options, both off by default,
// tie the layers and the periods closer (13 Dec 2026, after the live-relations
// run, where the annals had a lord vow to finish the people his son was being
// betrothed into):
// - Standing bonds (`standingBonds`, frameBrief.standingBonds): the Frame of a
//   people's action gets the facts its relations fixed in earlier periods, so
//   its motives can rest on them and Tell does not contradict them. Only
//   earlier periods: the relations of a period are written after its annals.
// - Pick up the thread (relationsBrief.continuity): each entry opens from the
//   pair's last entry's key fact and says what became of it.
// A third (relationsBrief.leadUp, "Lead-up to the crisis"; Lior, 13 Dec 2026:
// "what I'm missing is a more interesting lead up to the crisis"), also off by
// default, gives each war a history before it:
// - **Pairs start earlier**: a pair is also told from the first period in
//   which both peoples stand and their lands come near (NEAR_STEPS: a land
//   area of each adjacent on the map, or the same). A people's lands are the
//   land areas the record shows it in by then: where it rose, marched, built
//   (landsBy). A pair whose first meeting is a clash has peace entries first.
// - **A ladder, not random steps**: peace climbs LADDER's rungs in order
//   (data/chronicleRelations.ts: the bond sought, sworn, bearing fruit, then
//   friction, then an incident). A period may hold a rung or step back, and
//   climbs faster under pressure: both peoples moving into the same region,
//   prizing the same glory, or one growing fast (ladderPressure). Rolls stay
//   seeded.
// - **The crisis grows from the lead-up**: its cue names the last friction or
//   incident (else the last peace before it), and the brief asks for the
//   spark to grow out of it. A crisis cause already used in the run (a kept
//   crisis entry's roll, or an earlier pair's this period) is not rolled again
//   while others remain, and eight more causes join the roll (CRISES_MORE).
// - **The aftermath knows who won** (warOutcome): the engine reads the war
//   just ended from the record (battles won, capitals taken) and names the
//   side that won and the side that lost, in the roll and in the brief. In the
//   live-relations run the writer, told only "a vow of revenge, sworn at the
//   court of the side that lost", made Babylon the loser of the war it won.
//
// Pure — no React, no I/O.

import { gameWords } from './chronicleAnnals.ts'
import { areasWords } from './chronicleArcs.ts'
import { gloryWord } from './chronicleIdentities.ts'
import { isBetrayal, pairKey, weightedPick } from './chronicleReadings.ts'
import { empireName } from './chronicleSources.ts'
import { cardById, hasCard } from './data/cards/index.ts'
import { AFTERMATHS, CRISES_ANY, CRISES_MORE, CRISIS_BETRAYAL, eraOf, ERAS, LADDER, LADDER_MOVES, MEANS, PEACE_STEPS } from './data/chronicleRelations.ts'
import type { GameState } from './rules.ts'
import type { AnnalEntry, ChronicleEvent, MapData, RelationEntry } from './types.ts'

export type RelationPhase = 'peace' | 'crisis' | 'war' | 'aftermath'

/** Kinds of event that are not a meeting of two peoples, though they name several. */
const NOT_A_MEETING = new Set(['harvest', 'setup', 'start', 'age'])

/** Kinds of event that are a clash: the record's fighting. */
const CLASHES = new Set(['battle'])

/** One pair's period, as the engine reads it. */
export interface RelationCue {
  /** `e14|e21`, ids sorted (chronicleReadings.ts pairKey). */
  pair: string
  empires: [string, string]
  turn: number
  phase: RelationPhase
  /** The bond between them (the means to an end), whose end it serves, and since when. */
  bond: { means: string; seeker: string; prize: string; since: number; era: string }
  /** The rolled step (peace), cause (crisis) or shape (aftermath); empty in war. */
  roll: string
  /** The record's events between them this period. */
  events: number[]
  /** Their first period together (with the lead-up, the first their lands came near, when earlier). */
  met: number
  /** Lead-up only: the first period their lands came near, the ladder's rung this period (peace), and the last friction or incident a crisis grows from. */
  near?: number
  rung?: string
  grows?: { turn: number; rung: string; text: string }
  /** Lead-up only, in an aftermath: who won the war that just ended, read from the record (warOutcome). */
  outcome?: WarOutcome
}

/** How a war ended between two peoples, from the record: battles won and capitals taken. A draw has no winner. */
export interface WarOutcome {
  winner: string | null
  loser: string | null
  /** The record's grounds, in words: each battle's field and each capital taken. */
  why: string
}

/** The relations engine's switches (the lab's step options). */
export interface RelationCuesOptions {
  /** The lead-up to the crisis: pairs from when their lands come near, a ladder of peace, sparks that grow from it and don't repeat. */
  leadUp?: boolean
}

export function age(state: GameState, turn: number): number {
  const harvest = state.game.chronicle.find((e) => e.turn === turn && e.kind === 'harvest') ?? [...state.game.chronicle].reverse().find((e) => e.turn <= turn && e.kind === 'harvest')
  return Number(/\(age (\d+)\)/.exec(harvest?.text ?? '')?.[1] ?? 1)
}

const meeting = (e: ChronicleEvent) => !NOT_A_MEETING.has(e.kind) && (e.empires ?? []).length >= 2

function between(state: GameState, a: string, b: string, upTo: number): ChronicleEvent[] {
  return state.game.chronicle.filter((e) => e.turn <= upTo && meeting(e) && (e.empires ?? []).includes(a) && (e.empires ?? []).includes(b))
}

/** Whether the empire stands in this period: in its harvest (the roll of every standing people), else in any event of it. */
export function stands(state: GameState, empire: string, turn: number): boolean {
  const harvest = state.game.chronicle.find((e) => e.turn === turn && e.kind === 'harvest')
  if (harvest) return (harvest.empires ?? []).includes(empire)
  return state.game.chronicle.some((e) => e.turn === turn && (e.empires ?? []).includes(empire))
}

/** Kinds of event whose areas are the first-named people's own: where it rose, marched, built. */
const PRESENCE = new Set(['empireRises', 'kingdomRises', 'movement', 'built', 'cityFounded', 'temple'])

/** How near two peoples' lands must be for the lead-up to tell them: map steps between a land area of each (0 the same area, 1 adjacent). */
export const NEAR_STEPS = 1

const adjacencies = new WeakMap<MapData, Map<string, string[]>>()
function adjacency(map: MapData): Map<string, string[]> {
  let adj = adjacencies.get(map)
  if (!adj) {
    adj = new Map()
    for (const b of map.borders) {
      adj.set(b.a, [...(adj.get(b.a) ?? []), b.b])
      adj.set(b.b, [...(adj.get(b.b) ?? []), b.a])
    }
    adjacencies.set(map, adj)
  }
  return adj
}

/** The land areas the record shows a people in by this period: where it rose, marched, built. */
export function landsBy(state: GameState, empire: string, turn: number): Set<string> {
  const land = new Set((state.game.map?.areas ?? []).filter((a) => a.kind === 'land').map((a) => a.id))
  const out = new Set<string>()
  for (const e of state.game.chronicle) if (e.turn <= turn && PRESENCE.has(e.kind) && e.empires?.[0] === empire) for (const a of e.areas ?? []) if (land.has(a)) out.add(a)
  return out
}

/** Whether two peoples' lands are within NEAR_STEPS of each other in this period. */
export function landsNear(state: GameState, a: string, b: string, turn: number): boolean {
  const mine = landsBy(state, a, turn)
  const theirs = landsBy(state, b, turn)
  if (!mine.size || !theirs.size || !state.game.map) return false
  const adj = adjacency(state.game.map)
  let front = [...mine]
  const seen = new Set(front)
  for (let d = 0; d <= NEAR_STEPS; d++) {
    if (front.some((x) => theirs.has(x))) return true
    front = front.flatMap((x) => adj.get(x) ?? []).filter((x) => !seen.has(x) && (seen.add(x), true))
  }
  return false
}

/** The peoples standing in this period: its harvest's roll, else every people in its events. */
function standing(state: GameState, turn: number): string[] {
  const harvest = state.game.chronicle.find((e) => e.turn === turn && e.kind === 'harvest')
  return [...new Set(harvest ? harvest.empires ?? [] : state.game.chronicle.filter((e) => e.turn === turn).flatMap((e) => e.empires ?? []))].sort()
}

/** The first period, by `turn`, in which both peoples stood and their lands came near; null if none. */
export function firstNear(state: GameState, a: string, b: string, turn: number): number | null {
  for (let t = 1; t <= turn; t++) if (stands(state, a, t) && stands(state, b, t) && landsNear(state, a, b, t)) return t
  return null
}

/** Every pair that has met by this period (with the lead-up, or whose lands have come near) and still has a story in it. */
export function relationPairs(state: GameState, turn: number, o: RelationCuesOptions = {}): [string, string][] {
  const out = new Map<string, [string, string]>()
  if (o.leadUp)
    for (let t = 1; t <= turn; t++) {
      const ids = standing(state, t)
      for (let i = 0; i < ids.length; i++)
        for (let j = i + 1; j < ids.length; j++) if (!out.has(pairKey(ids[i], ids[j])) && landsNear(state, ids[i], ids[j], t)) out.set(pairKey(ids[i], ids[j]), [ids[i], ids[j]])
    }
  for (const e of state.game.chronicle) {
    if (e.turn > turn || !meeting(e)) continue
    const ids = [...new Set(e.empires ?? [])]
    for (let i = 0; i < ids.length; i++)
      for (let j = i + 1; j < ids.length; j++) {
        const [a, b] = [ids[i], ids[j]].sort()
        out.set(pairKey(a, b), [a, b])
      }
  }
  return [...out.values()].filter(([a, b]) => (stands(state, a, turn) && stands(state, b, turn)) || between(state, a, b, turn).some((e) => e.turn === turn))
}

/** What each period was between them, from their first meeting (or `from`, when earlier: the lead-up's first period near) through `turn`. */
export function phases(state: GameState, a: string, b: string, turn: number, from?: number): { turn: number; phase: RelationPhase; events: number[]; betrayal: boolean }[] {
  const all = between(state, a, b, turn)
  if (!all.length && from === undefined) return []
  const met = Math.min(...all.map((e) => e.turn), from ?? Infinity)
  const clash = (t: number) => all.some((e) => e.turn === t && (CLASHES.has(e.kind) || isBetrayal(e)))
  const out: { turn: number; phase: RelationPhase; events: number[]; betrayal: boolean }[] = []
  for (let t = met; t <= turn; t++) {
    const now = clash(t)
    const before = t > met && clash(t - 1)
    const phase: RelationPhase = now ? (before ? 'war' : 'crisis') : before ? 'aftermath' : 'peace'
    out.push({ turn: t, phase, events: all.filter((e) => e.turn === t).map((e) => e.seq), betrayal: all.some((e) => e.turn === t && isBetrayal(e)) })
  }
  return out
}

/** A people's prizes, weightiest first, as glory kinds with their words filled in (region, resource). */
export function prizes(state: GameState, empire: string): { kind: string; weight: number; fill: (s: string) => string; word: string }[] {
  // A fallen people keeps what it prized: the lab runs from the end of a game, when it is in `fallen`, not `empires`.
  const e = state.game.empires[empire] ?? (state.game.fallen ?? []).find((x) => x.id === empire)
  if (!e || !hasCard(e.cardId)) return []
  return cardById(e.cardId).empire.glory.map((c) => ({
    kind: c.kind,
    weight: c.n ?? 1,
    fill: (s: string) => s.replace('{region}', c.region === 'world' ? 'the borderlands' : c.region ? c.region[0].toUpperCase() + c.region.slice(1) : 'the borderlands').replace('{resource}', c.resource ?? 'a precious good'),
    // An areas prize in plain words, "holding the lands of Asia", not the identity core's "holding asia (land)".
    word: c.kind === 'areas' ? `holding ${areasWords(c)}` : gloryWord(c),
  })).filter((p) => MEANS[p.kind]).sort((x, y) => y.weight - x.weight)
}

/** The bond of the pair's epoch that starts at `since`: one means to an end, rolled from both peoples' prizes and the era. */
function bondOf(state: GameState, a: string, b: string, since: number): RelationCue['bond'] {
  const era = eraOf(age(state, since))
  const pool = [a, b].flatMap((side) => prizes(state, side).map((p) => ({ side, p })))
  const seed = `${state.gameId}:bond:${since}:${pairKey(a, b)}`
  const pick = weightedPick(pool.map((x, i) => ({ item: i, weight: x.p.weight })), `${seed}:prize`)
  if (pick === null) return { means: 'envoys and gifts between the courts', seeker: a, prize: '', since, era: ERAS[era].name }
  const { side, p } = pool[pick]
  const options = MEANS[p.kind].means[era].map((m) => p.fill(m))
  const means = weightedPick(options.map((m) => ({ item: m, weight: 1 })), `${seed}:means`) ?? options[0]
  return { means, seeker: side, prize: p.word, since, era: ERAS[era].name }
}

/** The kind of the bond's means: what its crises are drawn from. */
function bondKind(state: GameState, bond: RelationCue['bond']): string | null {
  for (const p of prizes(state, bond.seeker)) if (MEANS[p.kind].means.some((era) => era.some((m) => p.fill(m) === bond.means))) return p.kind
  return null
}

/** Why the ladder climbs faster this period, if it does: both moving into the same region, the same prize, or one growing fast. */
export function ladderPressure(state: GameState, a: string, b: string, t: number): string | null {
  const regions = (id: string) => {
    const areas = new Set(state.game.chronicle.filter((e) => e.turn === t && PRESENCE.has(e.kind) && e.empires?.[0] === id).flatMap((e) => (e.areas ?? []).slice(e.kind === 'movement' ? 1 : 0)))
    return new Set((state.game.map?.areas ?? []).filter((x) => areas.has(x.id)).flatMap((x) => x.regions.filter((r) => !state.game.map!.regions.find((g) => g.id === r)?.isContinent)))
  }
  const theirs = regions(b)
  const both = [...regions(a)].filter((r) => theirs.has(r))
  if (both.length) return `both pushed into ${state.game.map!.regions.find((g) => g.id === both[0])?.name ?? both[0]} this period`
  // Each people's own homeland is not a prize they share.
  const prized = prizes(state, b).filter((p) => p.kind !== 'homeland').map((p) => p.word)
  const same = prizes(state, a).find((p) => p.kind !== 'homeland' && prized.includes(p.word))
  if (same) return `both prize the same: ${same.word}`
  const grown = [a, b].find((id) => landsBy(state, id, t).size - landsBy(state, id, t - 1).size >= 2)
  if (grown) return `the ${empireName(state, grown)} grew fast this period`
  return null
}

/**
 * The lead-up's ladder through the pair's periods: each peace period's rung
 * (LADDER's index), how it moved and the pressure, rolled in order. The first
 * peace of their story starts at the bond sought; a war's aftermath makes the
 * next bond, so the peace after it climbs from there.
 */
export function ladder(state: GameState, a: string, b: string, ps: { turn: number; phase: RelationPhase }[]): Map<number, { rung: number; move: string; pressure: string | null }> {
  const out = new Map<number, { rung: number; move: string; pressure: string | null }>()
  let rung = -1
  for (const p of ps) {
    if (p.phase === 'crisis' || p.phase === 'war') rung = -1
    if (p.phase === 'aftermath') rung = 0
    if (p.phase !== 'peace') continue
    if (rung < 0) {
      rung = 0
      out.set(p.turn, { rung, move: 'start', pressure: null })
      continue
    }
    const pressure = ladderPressure(state, a, b, p.turn)
    const moves = LADDER_MOVES.filter((m) => m.id === 'hold' || (rung + m.step >= 0 && rung + m.step < LADDER.length))
    const move = weightedPick(moves.map((m) => ({ item: m, weight: pressure ? m.pressed : m.weight })), `${state.gameId}:ladder:${p.turn}:${pairKey(a, b)}`) ?? LADDER_MOVES[2]
    rung = Math.max(0, Math.min(LADDER.length - 1, rung + move.step))
    out.set(p.turn, { rung, move: move.id, pressure })
  }
  return out
}

/**
 * Who won the war between `a` and `b` that ended before `turn` (the run of
 * crisis and war periods just before an aftermath), from the record: a
 * battle won counts 1 (data.winner), a capital taken 2 (capitalFalls names
 * the fallen first, the taker second). Equal scores are a draw.
 */
export function warOutcome(state: GameState, a: string, b: string, turn: number, ps: ReturnType<typeof phases>): WarOutcome {
  let from = turn
  while (ps.some((p) => p.turn === from - 1 && (p.phase === 'crisis' || p.phase === 'war'))) from--
  const score = { [a]: 0, [b]: 0 }
  const why: string[] = []
  const areaName = (id: string | undefined) => (state.game.map?.areas ?? []).find((x) => x.id === id)?.name ?? id ?? 'the field'
  for (const e of between(state, a, b, turn - 1)) {
    if (e.turn < from) continue
    const [x, y] = e.empires ?? []
    if (e.kind === 'battle') {
      const w = (e.data as { winner?: 'active' | 'defender' | null } | undefined)?.winner
      const won = w === 'active' ? x : w === 'defender' ? y : null
      if (won === a || won === b) score[won] += 1
      why.push(won ? `the ${empireName(state, won)} held the field in ${areaName(e.areas?.[0])} (period ${e.turn})` : `both armies were destroyed in ${areaName(e.areas?.[0])} (period ${e.turn})`)
    } else if (e.kind === 'capitalFalls' && (y === a || y === b) && (x === a || x === b)) {
      score[y] += 2
      why.push(`the ${empireName(state, y)} took ${areaName(e.areas?.[0])}, the capital of the ${empireName(state, x)} (period ${e.turn})`)
    }
  }
  const [winner, loser] = score[a] > score[b] ? [a, b] : score[b] > score[a] ? [b, a] : [null, null]
  return { winner, loser, why: why.join('; ') || 'the record shows no battle won and no capital taken' }
}

const LADDER_MOVE_WORDS: Record<string, string> = { hold: ' (held: the same as last period)', back: ' (a step back: the trouble eased)', leap: ' (two steps at once)' }

/** Each pair's period, as the engine reads it: phase, bond and the period's roll. */
export function relationCues(state: GameState, turn: number, o: RelationCuesOptions = {}): RelationCue[] {
  // The lead-up never uses a crisis cause twice in a run while others remain: the kept crises' and this period's earlier pairs'.
  const used = new Set(o.leadUp ? (state.game.relations ?? []).filter((r) => r.phase === 'crisis' && r.turn < turn && r.roll).map((r) => r.roll!) : [])
  return relationPairs(state, turn, o).map(([a, b]) => {
    const near = o.leadUp ? firstNear(state, a, b, turn) : null
    const ps = phases(state, a, b, turn, near ?? undefined)
    // A war's aftermath ends the old bond: the epoch that brings a new one starts there.
    const since = [...ps].reverse().find((p) => p.phase === 'aftermath' && p.turn <= turn)?.turn ?? ps[0].turn
    const bond = bondOf(state, a, b, since)
    const now = ps.at(-1)!
    const seed = `${state.gameId}:${now.phase}:${turn}:${pairKey(a, b)}`
    let roll = ''
    const lead: Partial<RelationCue> = {}
    const steps = o.leadUp ? ladder(state, a, b, ps) : null
    // Two peoples that first meet in peace begin with the bond sought; later periods roll its step (with the lead-up, its rung).
    if (now.phase === 'peace' && steps) {
      const s = steps.get(turn)!
      roll = `${LADDER[s.rung].roll}${LADDER_MOVE_WORDS[s.move] ?? ''}${s.pressure ? `; the pressure: ${s.pressure}` : ''}`
      lead.rung = LADDER[s.rung].id
    } else if (now.phase === 'peace') roll = ps[0].turn === turn ? PEACE_STEPS[0].id : (weightedPick(PEACE_STEPS.map((s) => ({ item: s.id, weight: s.weight })), seed) ?? '')
    else if (now.phase === 'aftermath') {
      roll = weightedPick(AFTERMATHS.map((s) => ({ item: s.id, weight: s.weight })), seed) ?? ''
      // With the lead-up, the engine names the side that won and the side that lost; the rolled shape follows it.
      if (o.leadUp) {
        const out = warOutcome(state, a, b, turn, ps)
        lead.outcome = out
        if (out.loser) roll = roll.replace(/the side that lost/g, `the side that lost (the ${empireName(state, out.loser)})`)
      }
    }
    else if (now.phase === 'crisis') {
      const kind = bondKind(state, bond)
      const fill = prizes(state, bond.seeker).find((p) => p.kind === kind)?.fill ?? ((s: string) => s)
      const causes = [...(kind ? MEANS[kind].crises.map(fill) : []).map((c) => ({ item: c, weight: 2 })), ...[...CRISES_ANY, ...(o.leadUp ? CRISES_MORE : [])].map((c) => ({ item: c, weight: 1 }))]
      const fresh = causes.filter((c) => !used.has(c.item))
      roll = now.betrayal ? CRISIS_BETRAYAL : (weightedPick(fresh.length ? fresh : causes, seed) ?? CRISES_ANY[0])
      if (o.leadUp) used.add(roll)
      // The last friction or incident before it, in this epoch, else the last peace: what the spark grows from.
      // A war straight after a war's aftermath grows from that aftermath's terms.
      const before = steps ? [...steps].filter(([t]) => t < turn && t >= since) : []
      const last = before.filter(([, s]) => s.rung >= 3).at(-1) ?? before.at(-1)
      const keyOf = (t: number) => {
        const entry = (state.game.relations ?? []).find((r) => r.pair === pairKey(a, b) && r.turn === t)
        return entry ? (entry.facts.at(-1) ?? entry.text.replace(/\s+/g, ' ').replace(/^(.{0,240}[.!?])\s.*$/, '$1')) : null
      }
      if (last) lead.grows = { turn: last[0], rung: LADDER[last[1].rung].id, text: last[1].rung >= 3 ? (keyOf(last[0]) ?? LADDER[last[1].rung].roll) : `${keyOf(last[0]) ?? LADDER[last[1].rung].roll} (the bond had not yet soured: tell the friction and the incident that soured it, briefly, before the spark)` }
      else if (steps && since < turn && ps.find((p) => p.turn === since)?.phase === 'aftermath') lead.grows = { turn: since, rung: 'aftermath', text: `${keyOf(since) ?? 'the terms that ended the last war'} (the peace it made did not hold: tell what broke it)` }
    }
    if (near !== null) lead.near = near
    return { pair: pairKey(a, b), empires: [a, b], turn, phase: now.phase, bond, roll, events: now.events, met: ps[0].turn, ...lead }
  })
}

const PHASE_WORDS: Record<RelationPhase, string> = {
  peace: 'peace',
  crisis: 'war breaks out (the crisis)',
  war: 'war (the fighting goes on)',
  aftermath: 'the aftermath (the period after the fighting)',
}

const PHASE_TASK: Record<RelationPhase, string> = {
  peace: 'Move the bond one step, as the roll says. Show it in what people did: envoys, a wedding, a payment, a quarrel at a feast. The two peoples are rivals even in peace: each uses the bond toward what it prizes.',
  crisis: 'Tell the explosion: how the bond broke, from the rolled cause, and how that brought the clash the annals tell. Do not retell the battle; end where the fighting begins.',
  war: 'The fighting goes on, as the annals tell it. Tell what lies behind it: what each court wants now, what the bond has become, who at court is for peace and who for war. Do not retell the battles.',
  aftermath: 'Tell what followed the fighting, from the roll and from how the war went in the annals (who prevailed decides who sets terms). It makes the next bond: say what it is.',
}

const LENGTH: Record<RelationPhase, string> = { peace: '40 to 90 words; a quiet period one sentence', crisis: '80 to 150 words', war: '50 to 110 words', aftermath: '60 to 120 words' }

export const RELATIONS_SYSTEM = `You are the chronicler of what lay between two peoples: the politics the annals leave untold. The annals are a dry record of what happened (marches, battles, harvests); they are the truth of this world. Your entries lie over them: treaties, royal marriages, debts, envoys, oaths, shrines shared, and the crises that turned them into the wars the annals tell.

- **The annals' facts are fixed.** Who fought, where, who prevailed, what changed hands: never change or contradict them. The politics, the people at court and the bond are yours, within what the engine gives.
- **The engine decides; you tell.** Each pair comes with its bond (the means to an end, rolled from what the peoples prize and the era), its phase this period, and a roll (the bond's step in peace, the cause of a crisis, the shape of an aftermath). Tell exactly those.
- **One story per pair, from period to period.** Read their story so far and continue it. Keep the names you gave (a princess, an envoy, a merchant house) and the facts you fixed; a later entry may echo an earlier one on purpose.
- **Written as history, never as a game.** No turns, levels, glory, points, cards, players or units; no numbers but years and, rarely, a sum that is the story.
- **Plain and concrete.** One short paragraph per pair, in the past tense, in the voice of the annals.`

/** The rule the continuity option adds to the relations brief's task. */
export const CONTINUITY_RULE = '**Pick up the thread.** Where a pair has a story so far, open this period from its last entry\'s key fact (given as "the thread to pick up") and say what became of it: kept, used, broken or forgotten, and by whom. A fact may only be dropped by telling how it ended.'

/**
 * The facts the relations fixed between `empire` and each people it has a
 * story with, before `turn`: per pair, its latest phase and its last few
 * facts (the latest entry's text when no fact was given), one line each.
 */
export function standingBonds(state: GameState, empire: string, turn: number, most = 3): string[] {
  const before = (state.game.relations ?? []).filter((r) => r.turn < turn && r.empires.includes(empire as never))
  const pairs = [...new Set(before.map((r) => r.pair))]
  return pairs.map((pair) => {
    const own = before.filter((r) => r.pair === pair).sort((x, y) => x.turn - y.turn)
    const last = own.at(-1)!
    const other = last.empires.find((e) => e !== empire) ?? last.empires[1]
    const facts = own.flatMap((r) => r.facts).slice(-most)
    const told = facts.length ? facts.join(' ') : last.text.replace(/\s+/g, ' ').replace(/^(.{0,240}[.!?])\s.*$/, '$1')
    return `- with the ${empireName(state, other)} (period ${last.turn}, ${PHASE_WORDS[last.phase]}): ${told}`
  })
}

/** The rule the lead-up option adds to the relations brief's task. */
export const LEADUP_RULE = '**The lead-up to the crisis.** In peace a bond climbs, period by period: sought, sworn, bearing fruit, then friction, then an incident. Tell the step the roll gives; a friction or an incident is small and concrete (name it: who, what, where), and the courts remember it. When war breaks out, the spark grows out of the lead-up given under the pair (its last friction or incident, or the last peace before it): show how that grievance became the war, and do not reach for a new cause. After a war, the engine names the side that won and the side that lost: the winner sets the terms and the loser nurses the grudge, never the other way round.'

export interface RelationsBriefOptions extends RelationCuesOptions {
  /** Each entry picks up its pair's last key fact (CONTINUITY_RULE). */
  continuity?: boolean
}

/** The relations brief for one period, or null when no pair has a story in it. */
export function relationsBrief(state: GameState, turn: number, o: RelationsBriefOptions = {}): { prompt: string; system: string; cues: RelationCue[] } | null {
  const cues = relationCues(state, turn, { leadUp: o.leadUp })
  if (!cues.length) return null
  const name = (id: string) => `the ${empireName(state, id)}`
  const annals = state.game.annals ?? []
  const year = annals.filter((x) => x.turn === turn).map((x) => x.year).find(Boolean) ?? ''
  const entryLine = (x: AnnalEntry, cut = 0) => {
    const text = x.text.replace(/\s+/g, ' ')
    return `  - \`${x.id}\` (${x.year}${x.place ? `, ${x.place}` : ''}): ${cut && text.length > cut ? `${text.slice(0, cut).replace(/\s\S*$/, '')} …` : text}`
  }
  // Who an entry is about (not who heard of it); each entry once, under the first of the pair it is about.
  const about = (x: AnnalEntry, id: string) => x.entities.includes(`empire:${id}`)
  const out = [`# Relations brief: period ${turn}${year ? ` (${year})` : ''}`, '', '## Your task', '', `For each pair of peoples below, write one entry for this period: what lay between them, laid over what the annals tell. Phase by phase:`, '']
  for (const p of ['peace', 'crisis', 'war', 'aftermath'] as RelationPhase[]) out.push(`- **${PHASE_WORDS[p]}** (${LENGTH[p]}): ${PHASE_TASK[p]}`)
  if (o.continuity) out.push('', CONTINUITY_RULE)
  if (o.leadUp) out.push('', LEADUP_RULE)
  out.push('', '## How to reply', '', 'One JSON object in a ```json block, and nothing else:', '', '```json', JSON.stringify({ relations: [{ pair: cues[0].pair, year: year || 'c. 1790 BC', text: 'the entry', facts: ['a fact this entry fixed, for later periods: a treaty, a marriage, a name, a debt, a grievance'] }] }, null, 2), '```', '', `- \`pair\`: as each heading gives it; one entry per pair, every pair.`, '- `facts`: only what this entry adds (none is fine); the facts so far are given under each pair.', '')
  const relations = state.game.relations ?? []
  for (const c of cues) {
    const [a, b] = c.empires
    out.push(`## ${name(a)[0].toUpperCase()}${name(a).slice(1)} and ${name(b)} (\`${c.pair}\`)`, '')
    const record = between(state, a, b, turn)
    const meets = record.length ? Math.min(...record.map((e) => e.turn)) : null
    for (const id of [a, b]) out.push(`- what ${name(id)} prize: ${prizes(state, id).map((p) => p.word).join('; ') || 'nothing the record shows'}`)
    out.push(`- the bond (the engine's roll${c.phase === 'aftermath' ? ': the new bond this aftermath makes' : c.bond.since === c.met ? (c.near === c.met && (meets ?? Infinity) > c.met ? ', since their lands came near' : ', since they met') : `, since the peace after the war (period ${c.bond.since})`}): ${c.bond.means}, sought by ${name(c.bond.seeker)}${c.bond.prize ? ` for ${c.bond.prize.split(':')[0]}` : ''}. The era: ${c.bond.era}.`)
    out.push(`- this period: **${PHASE_WORDS[c.phase]}**${c.roll ? `; the engine's roll: ${c.roll}` : ''}`)
    if (c.near === turn && meets !== turn) out.push('- their lands come near for the first time this period: they know each other by report, by traders and envoys')
    if (meets === turn) out.push('- they meet in the record for the first time this period')
    if (c.outcome) out.push(`- how the war ended (the engine reads it from the record; the rolled shape follows it): ${c.outcome.winner ? `won by ${name(c.outcome.winner)}; the side that lost: ${name(c.outcome.loser!)}` : 'neither side won it outright'}. The grounds: ${c.outcome.why}.`)
    if (c.grows) out.push(`- the lead-up the spark grows from (period ${c.grows.turn}, ${c.grows.rung}): ${c.grows.text}`)
    const told = annals.filter((x) => x.turn === turn && x.events.some((s) => c.events.includes(s)))
    if (told.length) out.push('- what the annals tell of them together this period:', ...told.map((x) => entryLine(x)))
    else out.push('- the annals tell nothing of them together this period')
    const shown = new Set(told)
    for (const id of [a, b]) {
      const own = annals.filter((x) => x.turn === turn && !shown.has(x) && about(x, id)).slice(0, 4)
      for (const x of own) shown.add(x)
      if (own.length) out.push(`- what the annals tell of ${name(id)} otherwise this period (the opening of each entry):`, ...own.map((x) => entryLine(x, 320)))
    }
    const before = relations.filter((r) => r.pair === c.pair && r.turn < turn)
    if (before.length) out.push('- their story so far:', ...before.map((r) => `  - period ${r.turn} (${PHASE_WORDS[r.phase]}): ${r.text.replace(/\s+/g, ' ')}`))
    const facts = before.flatMap((r) => r.facts)
    if (facts.length) out.push('- the facts fixed so far:', ...facts.map((f) => `  - ${f}`))
    const last = before.at(-1)
    if (o.continuity && last) out.push(`- the thread to pick up (period ${last.turn}): ${last.facts.at(-1) ?? last.text.replace(/\s+/g, ' ').replace(/^(.{0,240}[.!?])\s.*$/, '$1')}`)
    out.push('')
  }
  return { prompt: out.join('\n'), system: RELATIONS_SYSTEM, cues }
}

export interface ParsedRelations {
  entries: RelationEntry[]
  errors: string[]
  /** Not fatal: game words, entries past their length. */
  problems: string[]
}

const WORDS_CAP: Record<RelationPhase, number> = { peace: 135, crisis: 225, war: 165, aftermath: 180 }

/** A relations reply, checked: one entry per pair the brief gave, in the world's words. */
export function parseRelationsReply(reply: string, state: GameState, turn: number, o: RelationCuesOptions = {}): ParsedRelations {
  const cues = relationCues(state, turn, o)
  const m = /```json\s*([\s\S]*?)```/.exec(reply)
  let data: { relations?: unknown }
  try {
    data = JSON.parse((m ? m[1] : reply).trim())
  } catch {
    return { entries: [], errors: ['The reply is not one JSON object in a ```json block.'], problems: [] }
  }
  const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '')
  const errors: string[] = []
  const problems: string[] = []
  const entries: RelationEntry[] = []
  const given = Array.isArray(data.relations) ? (data.relations as Record<string, unknown>[]) : []
  for (const r of given) {
    const pair = str(r.pair)
    const c = cues.find((x) => x.pair === pair)
    if (!c) {
      errors.push(`"${pair}" is not a pair of this period (${cues.map((x) => x.pair).join(', ')}).`)
      continue
    }
    if (entries.some((e) => e.pair === pair)) {
      errors.push(`${pair}: two entries; one per pair.`)
      continue
    }
    const text = str(r.text)
    if (!text) errors.push(`${pair}: no text.`)
    const words = text.split(/\s+/).filter(Boolean).length
    if (words > WORDS_CAP[c.phase]) problems.push(`${pair}: ${words} words, long for ${PHASE_WORDS[c.phase]} (${LENGTH[c.phase]}).`)
    const game = gameWords(text)
    if (game.length) problems.push(`${pair}: game words (${game.join(', ')}).`)
    entries.push({ id: `relation:${turn}:${pair}`, turn, pair, empires: c.empires, phase: c.phase, year: str(r.year), text, facts: (Array.isArray(r.facts) ? r.facts : []).map(str).filter(Boolean), events: c.events, bond: c.bond.means, ...(c.roll ? { roll: c.roll } : {}) })
  }
  for (const c of cues) if (!entries.some((e) => e.pair === c.pair) && !errors.some((x) => x.startsWith(`${c.pair}:`))) errors.push(`${c.pair}: no entry.`)
  return { entries, errors, problems }
}

/** The fix request for a relations reply that can't be kept, or null. */
export function relationsFixRequest(parsed: ParsedRelations): string | null {
  return parsed.errors.length ? `Your reply can't be kept:\n${parsed.errors.map((e) => `- ${e}`).join('\n')}\nReply again with the whole JSON object, fixed.` : null
}

/** The state with a period's relation entries kept (replacing that period's, if any). */
export function withRelations(state: GameState, turn: number, entries: RelationEntry[]): GameState {
  const kept = (state.game.relations ?? []).filter((r) => r.turn !== turn)
  return { ...state, game: { ...state.game, relations: [...kept, ...entries].sort((x, y) => x.turn - y.turn || x.pair.localeCompare(y.pair)) } }
}

/** Every relation entry as Markdown, by pair, for reading. */
export function relationsMarkdown(state: GameState): string {
  const all = state.game.relations ?? []
  const out = ['# Relations', '']
  for (const pair of [...new Set(all.map((r) => r.pair))]) {
    const [a, b] = pair.split('|')
    out.push(`## The ${empireName(state, a)} and the ${empireName(state, b)}`, '')
    for (const r of all.filter((x) => x.pair === pair)) out.push(`**${r.covers ? `Periods ${r.covers[0] ?? r.turn} to ${r.turn}, looking back ${r.phase === 'crisis' ? 'from the war' : 'on a peace'}` : `Period ${r.turn}, ${PHASE_WORDS[r.phase]}`}${r.year ? `, ${r.year}` : ''}.** ${r.text}`, '', ...(r.facts.length ? [r.facts.map((f) => `- ${f}`).join('\n'), ''] : []))
  }
  return out.join('\n')
}
