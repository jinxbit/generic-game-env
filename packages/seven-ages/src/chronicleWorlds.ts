// The separate histories of one game, and where they join (Lior, 22 Dec 2026:
// "I don't really remember what happened in the beginning of the game, and
// definitely can't tell how the empires interacted and shaped each other. I
// would be very interested to hear about the thread of history"; "Maybe it's
// several stories, because, at least in the beginning, not all empires
// interact, even by a chain reaction").
//
// A world is a group of peoples that affected each other, directly or through
// others. The engine finds them from public events alone: every time one
// people touched another by war or by taking a land from its hands
// (`linksOf`), the two belong to one world from then on. Read forwards, small worlds grow by taking in one more people at a
// time, and now and then two that each had a history of their own meet: there
// both histories end and a shared one begins (`worldsOf`). So a game is a few
// histories that run side by side and join, each told by itself.
//
// Lighter ties are told and join no worlds: a faith taken up from afar, a land
// settled long after its last people left it, a trade. Letting them join made
// one world of 27 peoples from the 13th period of a long game on; without
// them the same game reads as seven histories, with the faiths as threads
// between them (`crossings`). A people with only such ties is told in the
// world whose land it came into, else in the one its faith came from.
//
// Each world is told like a storyline (the lab's `histories` recipe), but its
// telling is a history a player can follow: which people, where, when, what
// they did to each other and what came of it.
//
// Public events only: no beliefs, no orders taken back, no notes, no hands.
// Pure: no I/O, no AI.

import { lossWord, renderBattleSheet } from './chronicleBattleSheet.ts'
import { feedNames, type BattleRecord, type NarrativeFeed, type TurnStart } from './chronicleFeed.ts'
import { identityLine, rolledIdentities } from './chronicleIdentities.ts'
import { nameOf, plainEvent } from './chronicleProcess.ts'
import { weightedPick, yearText, type TurnSpan } from './chronicleReadings.ts'
import { age } from './chronicleRelations.ts'
import type { Storyline } from './chronicleStorylines.ts'
import { rulerOf } from './chronicleWitnesses.ts'
import { castStoryline, type CastStoryline, type Scene } from './chronicleTellings.ts'
import { ARTEFACT_BY_ID } from './data/artefacts.ts'
import { eraOf, ERAS } from './data/chronicleRelations.ts'
import { SCENE_HOURS, SCENE_THINGS, SCENE_WANTS, SCENE_WORKS, type SceneWork } from './data/chronicleScenes.ts'
import { OUTSIDE_DOMAINS, OUTSIDE_FORMS } from './data/chronicleTerms.ts'
import type { GameState } from './rules.ts'
import type { AreaId, EmpireId } from './types.ts'

/** `heir`: it came into a land another had left. */
export type LinkKind = 'war' | 'land' | 'heir' | 'faith' | 'trade'

/** The ties that make two peoples' histories one. */
const BINDS: LinkKind[] = ['war', 'land']

/** One people touching another. */
export interface WorldLink {
  seq: number
  turn: number
  kind: LinkKind
  /** Who acted, or came after. */
  from: EmpireId
  /** Who was acted on, or came before. */
  to: EmpireId
  /** `the Lydians took Cappadocia, which the Hittites had held` */
  what: string
}

export interface World {
  /** `story:world:<n>`, in the order the worlds began. */
  id: string
  /** The peoples whose history it is, in the order they entered it. */
  empires: EmpireId[]
  links: WorldLink[]
  /** The worlds that met to make it, or none. */
  of: string[]
  /** The link that joined them, or null. */
  joinedBy: WorldLink | null
  /** The world it went on into, or null: it runs to the end. */
  into: string | null
  from: number
  to: number
}

const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
const list = (xs: string[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs.at(-1)}`)
const the = (state: GameState, id: string) => `the ${nameOf(state, id)}`
const areaName = (state: GameState, id: AreaId) => state.game.map.areas.find((a) => a.id === id)?.name ?? id
const isPeople = (id: string | null | undefined): id is EmpireId => !!id && id !== 'kingdom'

/** Every time one people touched another, in order. */
export function linksOf(state: GameState, feed: NarrativeFeed): WorldLink[] {
  const out: WorldLink[] = []
  const n = (id: string) => the(state, id)
  const add = (l: WorldLink) => {
    if (l.from !== l.to && !out.some((x) => x.kind === l.kind && x.turn === l.turn && x.from === l.from && x.to === l.to && x.what === l.what)) out.push(l)
  }
  for (const e of state.game.chronicle) {
    const [a, b] = e.empires ?? []
    const base = { seq: e.seq, turn: e.turn }
    if ((e.kind === 'battle' || e.kind === 'capitalFalls') && isPeople(a) && isPeople(b)) {
      // A fallen capital names the loser first.
      const [from, to] = e.kind === 'capitalFalls' ? [b, a] : [a, b]
      add({ ...base, kind: 'war', from, to, what: e.kind === 'capitalFalls' ? `${n(b)} took ${areaName(state, e.areas?.[0] ?? '')}, the capital of ${n(a)}` : plainEvent(e, state).replace(/\.$/, '').replace(/^The /, 'the ') })
    } else if (e.kind === 'trade' && isPeople(a) && isPeople(b)) add({ ...base, kind: 'trade', from: a, to: b, what: `${n(a)} traded with ${n(b)}` })
  }
  // A land that came to one people after another held it, at once or after lying open: who came after whom.
  const lastHolder = new Map<AreaId, EmpireId>()
  for (const r of feed.records) {
    if (r.takenBack) continue
    for (const c of r.diff.control ?? []) {
      const before = isPeople(c.from) ? c.from : lastHolder.get(c.area)
      const land = state.game.map.areas.find((x) => x.id === c.area)?.kind === 'land'
      if (land && isPeople(c.to) && before && before !== c.to && nameOf(state, before) !== nameOf(state, c.to))
        add({ seq: r.events.at(-1) ?? state.game.chronicle.findLast((e) => e.turn <= r.turn)?.seq ?? 0, turn: r.turn, kind: isPeople(c.from) ? 'land' : 'heir', from: c.to, to: before, what: isPeople(c.from) ? `${areaName(state, c.area)} passed from ${n(before)} to ${n(c.to)}` : `${n(c.to)} came into ${areaName(state, c.area)}, where ${n(before)} had been` })
      if (isPeople(c.from)) lastHolder.set(c.area, c.from)
      if (isPeople(c.to)) lastHolder.set(c.area, c.to)
    }
  }
  // A faith taken up came from those who had it.
  const faith = new Map<string, EmpireId[]>()
  for (const e of state.game.chronicle) {
    const id = e.empires?.[0]
    const artefact = (e.data as { artefact?: string } | undefined)?.artefact
    if (!isPeople(id) || (e.kind !== 'artefact' && e.kind !== 'adopt') || !artefact || !ARTEFACT_BY_ID[artefact]?.religion) continue
    const had = faith.get(artefact) ?? []
    if (had.length && !had.includes(id)) add({ seq: e.seq, turn: e.turn, kind: 'faith', from: id, to: had[0], what: `${n(id)} took up ${ARTEFACT_BY_ID[artefact].name}, born among ${n(had[0])}` })
    faith.set(artefact, [...had, id])
  }
  return out.sort((a, b) => a.seq - b.seq)
}

/** Links a world needs before meeting another ends its own history: below it, it simply joins the larger. */
const OWN_HISTORY = 2

/** The worlds of a game: which peoples affected each other, even through others, and where two such groups met. */
export function worldsOf(state: GameState, feed: NarrativeFeed): World[] {
  const worlds: World[] = []
  const at = new Map<EmpireId, World>()
  const begin = (l: WorldLink, empires: EmpireId[], of: World[]): World => {
    const w: World = { id: `story:world:${worlds.length + 1}`, empires, links: [], of: of.map((x) => x.id), joinedBy: of.length ? l : null, into: null, from: l.turn, to: l.turn }
    worlds.push(w)
    for (const x of of) x.into = w.id
    for (const e of empires) at.set(e, w)
    return w
  }
  for (const l of linksOf(state, feed)) {
    const [a, b] = [at.get(l.from), at.get(l.to)]
    let w: World | undefined
    if (!BINDS.includes(l.kind)) continue
    if (a && b && a !== b) {
      const [big, small] = a.links.length >= b.links.length ? [a, b] : [b, a]
      const own = (x: World) => new Set(x.links.map((y) => y.turn)).size + (x.of.length ? OWN_HISTORY : 0) >= OWN_HISTORY
      if (own(small)) w = begin(l, [...new Set([...a.empires, ...b.empires])], [a, b])
      else {
        // Too short a history to stand alone: it is the larger one's.
        big.links = [...big.links, ...small.links].sort((x, y) => x.seq - y.seq)
        big.empires.push(...small.empires.filter((x) => !big.empires.includes(x)))
        big.from = Math.min(big.from, small.from)
        for (const e of small.empires) at.set(e, big)
        worlds.splice(worlds.indexOf(small), 1)
        w = big
      }
    } else w = a ?? b ?? begin(l, [], [])
    for (const e of [l.to, l.from]) {
      if (!w.empires.includes(e)) w.empires.push(e)
      at.set(e, w)
    }
    w.links.push(l)
    w.to = l.turn
  }
  // Peoples with lighter ties only: told where their land was, else where their faith came from.
  const links = linksOf(state, feed)
  for (const kind of ['heir', 'faith'] as const) {
    for (const l of links) {
      if (l.kind !== kind || at.has(l.from)) continue
      const w = at.get(l.to)
      if (!w) continue
      w.empires.push(l.from)
      at.set(l.from, w)
    }
  }
  // Then the lighter ties within one world are its own; `crossings` gives those between two.
  for (const l of links) {
    if (BINDS.includes(l.kind)) continue
    const w = worlds.find((x) => !(x.into && l.turn >= x.to) && x.empires.includes(l.from) && x.empires.includes(l.to))
    if (w) w.links.push(l)
  }
  for (const w of worlds) {
    w.links.sort((x, y) => x.seq - y.seq)
    w.to = Math.max(w.to, ...w.links.map((l) => l.turn))
  }
  return worlds
}

/** The lighter ties between two histories: a faith from another's people, a land another's people had left, a trade. */
export function crossings(state: GameState, feed: NarrativeFeed, worlds: World[]): WorldLink[] {
  return linksOf(state, feed).filter((l) => !BINDS.includes(l.kind) && !worlds.some((w) => w.links.includes(l) || w.links.some((x) => x.seq === l.seq && x.what === l.what)))
}

/** The peoples no history holds: they never fought another or took its land. */
export function alone(state: GameState, worlds: World[]): EmpireId[] {
  const all = [...new Set(state.game.chronicle.filter((e) => e.kind === 'empireRises').flatMap((e) => e.empires?.[0] ?? []))]
  return all.filter((id) => nameOf(state, id) !== id && !worlds.some((w) => w.empires.includes(id)))
}

/** Words for a history, by how much happened in it. */
const wordsFor = (w: World) => Math.max(600, Math.min(2200, 400 + 100 * new Set(w.links.filter((l) => l.kind !== 'trade').map((l) => l.turn)).size))

/** Words of a history for each moment it stops at. */
const WORDS_PER_SCENE = 350

/**
 * The moments a history turns on, and who is there. An event weighs by what
 * came of it: a capital or a people lost, others drawn in within a few
 * periods, a faith that others took up. One per period, spread over peoples
 * and years. People, wants, things and hours are rolled (seeded), the least
 * used first, so none comes twice in a game while others are left, and never
 * twice in one moment; `used` counts what earlier histories took.
 */
export function scenesOf(state: GameState, feed: NarrativeFeed, w: World, words: number, used: Map<string, number> = new Map()): Scene[] {
  const all = linksOf(state, feed)
  const fallsBy = (id: EmpireId, turn: number) => state.game.chronicle.some((e) => e.kind === 'empireFalls' && e.empires?.[0] === id && e.turn >= turn && e.turn <= turn + 1)
  const found: { seq: number; turn: number; kind: 'war' | 'faith'; peoples: EmpireId[]; worth: number; followers?: number }[] = []
  for (const l of w.links) {
    if (l.kind !== 'war' || found.some((f) => f.turn === l.turn && f.peoples.includes(l.from) && f.peoples.includes(l.to) && f.seq > l.seq)) continue
    const capitalFell = state.game.chronicle.some((e) => e.seq === l.seq && e.kind === 'capitalFalls')
    const drawnIn = new Set(w.links.filter((x) => x.kind !== 'trade' && x.turn > l.turn && x.turn <= l.turn + 3 && [x.from, x.to].some((y) => y === l.from || y === l.to)).flatMap((x) => [x.from, x.to]).filter((y) => y !== l.from && y !== l.to))
    found.push({ seq: l.seq, turn: l.turn, kind: 'war', peoples: [l.from, l.to], worth: 2 + (capitalFell ? 2 : 0) + (fallsBy(l.from, l.turn) || fallsBy(l.to, l.turn) ? 2 : 0) + Math.min(3, drawnIn.size) })
  }
  for (const e of state.game.chronicle) {
    const id = e.empires?.[0]
    const artefact = (e.data as { artefact?: string } | undefined)?.artefact
    if (e.kind !== 'artefact' || !id || !w.empires.includes(id) || e.turn < w.from || !artefact || !ARTEFACT_BY_ID[artefact]?.religion) continue
    const followers = all.filter((l) => l.kind === 'faith' && l.to === id && l.seq > e.seq && l.what.includes(ARTEFACT_BY_ID[artefact].name)).map((l) => l.from)
    // Those in this history through the faith alone would be strangers in it without the moment it began.
    const through = followers.filter((x) => w.empires.includes(x) && !w.links.some((l) => BINDS.includes(l.kind) && (l.from === x || l.to === x)))
    if (followers.length) found.push({ seq: e.seq, turn: e.turn, kind: 'faith', peoples: [id], worth: 3 + Math.min(4, followers.length) + through.length, followers: followers.length })
  }
  // A faith that others took up outlasts the wars around it: the one most followed always gets its moment.
  const faith = found.filter((f) => (f.followers ?? 0) >= 2).sort((a, b) => b.followers! - a.followers!)[0]
  const picked: typeof found = faith ? [faith] : []
  const count = Math.max(2, Math.min(5, Math.round(words / WORDS_PER_SCENE)))
  while (picked.length < count) {
    const left = found.filter((f) => !picked.some((p) => p.turn === f.turn))
    if (!left.length) break
    const worth = (f: (typeof found)[number]) => f.worth - picked.filter((p) => Math.abs(p.turn - f.turn) <= 1).length * 2 - picked.filter((p) => p.peoples.some((x) => f.peoples.includes(x))).length - (f.kind === 'faith' && picked.some((p) => p.kind === 'faith') ? 2 : 0)
    picked.push(left.reduce((a, b) => (worth(b) > worth(a) ? b : a)))
  }
  const roll = (items: string[], salt: string): string => {
    const least = Math.min(...items.map((x) => used.get(x) ?? 0))
    const one = weightedPick(items.filter((x) => (used.get(x) ?? 0) === least).map((item) => ({ item, weight: 1 })), `${state.gameId}:scene:${salt}`) ?? items[0]
    used.set(one, (used.get(one) ?? 0) + 1)
    return one
  }
  return picked.sort((a, b) => a.seq - b.seq).map((f) => {
    const sides = f.peoples.length > 1 ? f.peoples : [f.peoples[0], f.peoples[0]]
    const e = state.game.chronicle.find((x) => x.seq === f.seq)!
    const water = state.game.map.areas.find((a) => a.id === e.areas?.[0])?.kind !== 'land'
    // The one who came first, then the one who was there.
    const works: SceneWork[] = f.kind === 'faith' ? ['faith', 'faith'] : e.kind === 'capitalFalls' ? ['army', 'town'] : water ? ['sea', 'sea'] : ['field', 'field']
    return { seq: f.seq, who: sides.map((people, k) => ({ people, work: roll(SCENE_WORKS[works[k]], `${f.seq}:work:${k}`), wants: roll(SCENE_WANTS, `${f.seq}:wants:${k}`) })), thing: roll(SCENE_THINGS, `${f.seq}:thing`), hour: roll(SCENE_HOURS, `${f.seq}:hour`) }
  })
}

/** The worlds as threads a storylines run can tell, in the order they began; with `scenes`, each with the moments it stops at. */
export function worldThreads(state: GameState, feed: NarrativeFeed, scenes = false): CastStoryline[] {
  const used = new Map<string, number>()
  return worldsOf(state, feed).map((w) => {
    const real = w.links.filter((l) => l.kind !== 'trade')
    const s: Storyline = {
      id: w.id, kind: 'world', empires: w.empires, areas: [],
      gist: `${w.of.length ? 'The histories that met' : 'The history'} of ${list(w.empires.map((e) => the(state, e)))}`,
      beats: [...new Map(real.map((l) => [l.seq, { seq: l.seq, turn: l.turn, what: l.what }])).values()], knownAt: real.at(-1)!.seq, score: w.links.length,
    }
    const at = scenes ? scenesOf(state, feed, w, wordsFor(w), used) : null
    // A moment gone into needs room the chain of events would otherwise lose.
    const told = at ? { words: wordsFor(w) + 150 * at.length, scenes: at } : { words: wordsFor(w) }
    // Public events only, so nobody's secret; the rolled cast is unused.
    return { ...castStoryline(state, s), unknown: null, almost: [], secretTo: [], ...told }
  })
}

/** What says nothing of how one people changed another: left out where the notes are bare. */
const ROUTINE = ['newAge', 'temple', 'cityGrows']
const HEAVY: Record<string, number> = { empireRises: 9, empireFalls: 9, capitalFalls: 9, kingdomRises: 8, unitsDisbanded: 8, battle: 7, disorder: 7, power: 6, artefact: 6, adopt: 6, lostAtSea: 5, leaderRises: 5, leaderLost: 5, eventMoney: 4, newAge: 4, cityFounded: 3, trade: 2, temple: 2, cityGrows: 2 }
/** Happenings given for one period of a history. */
const PER_TURN = 7

/** A contest as bare notes: whole sentences came back word for word in every history ("settled in a single clash"). */
function battleNotes(b: BattleRecord, name: (id: string) => string): string {
  const share = ([here, all]: [number, number]) => (!all ? '' : here >= all ? 'all its strength' : here / all >= 0.75 ? 'nearly all' : here / all >= 0.4 ? 'much of it' : here / all >= 0.15 ? 'a detachment' : 'very few')
  const [a, d] = [name(b.active.empire), name(b.defender.empire)]
  const cx = b.context
  const forces = cx ? [share(cx.share.active) && `${a} ${share(cx.share.active)}`, share(cx.share.defender) && `${d} ${share(cx.share.defender)}`].filter(Boolean).join(', ') : ''
  const course = b.rounds.map((r) => (r.loser === 'active' ? `${a} back` : r.loser === 'defender' ? `${d} back` : r.loser === 'both' ? 'both broken' : 'even')).join(' > ')
  const margin = b.rounds.at(-1)?.margin ?? 0
  const loss = (k: 'active' | 'defender') => lossWord(b[k], b.winner === k).split(/[:,]/)[0]
  return [forces && `forces: ${forces}`, course && `course: ${course}`, `margin: ${margin === 0 ? 'none' : margin <= 2 ? 'narrow' : margin <= 6 ? 'clear' : 'rout'}`, `losses: ${a} ${loss('active')}, ${d} ${loss('defender')}`].filter(Boolean).join(' | ')
}

/** A world's record: each period's happenings among its peoples in order, how they touched each other, and what each held. */
export function worldRecord(state: GameState, s: CastStoryline, spans: TurnSpan[], feed: NarrativeFeed): string {
  const worlds = worldsOf(state, feed)
  const w = worlds.find((x) => x.id === s.id)
  if (!w) throw new Error(`No history "${s.id}" in this game: was threads.json edited?`)
  const starts = new Map<number, TurnStart>()
  for (const r of feed.records) if (r.start && !starts.has(r.turn)) starts.set(r.turn, r.start)
  const battles = new Map(feed.records.filter((r) => !r.takenBack).flatMap((r) => (r.battles ?? []).map((b) => [b.event, b] as const)))
  const year = (turn: number) => { const x = spans.find((y) => y.turn === turn); return x ? yearText(Math.round((x.from + x.to) / 2 / 10) * 10) : `period ${turn}` }
  const land = (id: string) => state.game.map.areas.find((a) => a.id === id)?.kind === 'land'
  const lands = (id: EmpireId, turn: number) => (starts.get(turn)?.[id]?.held ?? []).filter(land).map((a) => areaName(state, a))
  const names = { ...feedNames(state, feed), empire: (id: string) => (id === 'kingdom' ? 'local rulers' : nameOf(state, id)) }
  const rose = (id: EmpireId) => state.game.chronicle.find((e) => e.kind === 'empireRises' && e.empires?.[0] === id)
  const fell = (id: EmpireId) => state.game.chronicle.find((e) => e.kind === 'empireFalls' && e.empires?.[0] === id)
  const starting = w.of.length ? w.from : Math.min(w.from, ...w.empires.map((e) => rose(e)?.turn ?? w.from))
  // It ends where the next begins, or with the record.
  const end = w.into ? worlds.find((x) => x.id === w.into)!.from : Math.max(w.to, ...state.game.chronicle.map((e) => e.turn))
  const joinAt = w.joinedBy?.seq ?? -1
  const stop = w.into ? worlds.find((x) => x.id === w.into)!.joinedBy!.seq : Infinity

  const out = ['## The history', '', `${s.gist}, from about ${year(starting)} to about ${year(end)}.`, '']
  if (w.joinedBy) {
    out.push(`It begins where ${w.of.length} separate histories met: ${w.joinedBy.what}, about ${year(w.joinedBy.turn)}. Until then:`, '')
    for (const id of w.of) {
      const x = worlds.find((y) => y.id === id)!
      out.push(`- ${capital(list(x.empires.map((e) => the(state, e))))} had shaped one another since about ${year(x.from)}.`)
    }
    out.push('')
  }
  out.push('## Its peoples', '')
  for (const id of w.empires) {
    const [r, f] = [rose(id), fell(id)]
    const card = state.game.empires[id] ?? state.game.fallen.find((e) => e.id === id)
    const own = card ? rolledIdentities(state.gameId, card.cardId, card.id)[0] : undefined
    out.push(`- **${capital(the(state, id))}:** ${r ? `came to power in ${list((r.areas ?? []).map((a) => areaName(state, a)))} about ${year(r.turn)}` : 'an old people'}${f && f.turn <= end ? `, gone about ${year(f.turn)}` : ''}.${own ? ` Known for this (character, not events): ${identityLine(own)}` : ''}`)
  }
  out.push('', '## What happened, in order', '')
  const linkAt = new Map<number, WorldLink[]>()
  for (const l of w.links) linkAt.set(l.seq, [...(linkAt.get(l.seq) ?? []), l])
  for (let turn = starting; turn <= end; turn++) {
    // What an event is to this history: one of its peoples acting or acted on, once both ends of it are here.
    const events = state.game.chronicle.filter((e) => e.turn === turn && e.seq >= joinAt && e.seq < stop && HEAVY[e.kind] && !(s.scenes && (ROUTINE.includes(e.kind) || ((e.data as { named?: boolean } | undefined)?.named === false && /^leader/.test(e.kind)))) && (e.empires ?? []).slice(0, 2).some((x) => w.empires.includes(x)))
    const shown = events
      .filter((e) => !(e.kind === 'battle' && events.some((x) => x.kind === 'capitalFalls' && x.areas?.[0] === e.areas?.[0])))
      .sort((a, b) => HEAVY[b.kind] + (linkAt.has(b.seq) ? 5 : 0) - HEAVY[a.kind] - (linkAt.has(a.seq) ? 5 : 0) || a.seq - b.seq)
      .slice(0, PER_TURN)
      .sort((a, b) => a.seq - b.seq)
    // The log can give the disorder a battle left before the battle itself: the cause goes first.
    for (const fall of shown.filter((e) => e.kind === 'capitalFalls' || e.kind === 'battle')) {
      const k = shown.findIndex((e) => e.kind === 'disorder' && e.seq < fall.seq && e.areas?.[0] === fall.areas?.[0] && /the battle of|the fighting/.test(e.text))
      if (k >= 0) shown.splice(shown.indexOf(fall), 0, ...shown.splice(k, 1))
    }
    const passed = w.links.filter((l) => l.turn === turn && ['land', 'heir', 'faith'].includes(l.kind))
    if (!shown.length && !passed.length) continue
    out.push(`### About ${year(turn)}`, '')
    const lines = new Set<string>()
    for (const e of shown) {
      if (!passed.some((l) => l.seq === e.seq && l.kind === 'faith')) lines.add(`- ${plainEvent(e, state)}`)
      const b = battles.get(e.seq) ?? (e.kind === 'capitalFalls' ? [...battles.values()].find((x) => x.area === e.areas?.[0] && state.game.chronicle.find((y) => y.seq === x.event)?.turn === turn) : undefined)
      if (b && s.scenes) lines.add(`  - ${battleNotes(b, names.empire)}`)
      else if (b) {
        const sheet = renderBattleSheet(b, names, false, state.gameId)
        for (const l of sheet.filter((x) => /What was at stake|How it went|What decided it|Losses/.test(x))) lines.add(`  ${l.trim().replace(/ How long it took is yours to judge from the place and the forces\./, '')}`)
      }
    }
    for (const l of passed) lines.add(`- ${capital(l.what)}.`)
    out.push(...lines, '')
  }
  if (s.scenes?.length) out.push(...sceneLines(state, s.scenes, year, battles, lands))
  const ties = crossings(state, feed, worlds).filter((l) => l.turn >= starting && l.turn <= end && l.kind !== 'trade' && [l.from, l.to].some((x) => w.empires.includes(x)))
  if (ties.length) out.push('## What passed between this history and the others', '', ...ties.map((l) => `- About ${year(l.turn)}: ${l.what}.`), '')
  out.push('## What each held as the years went by', '')
  const turns = [...new Set(w.links.map((l) => l.turn).concat(starting, end))].sort((a, b) => a - b)
  for (const id of w.empires) {
    const points: string[] = []
    let last = ''
    for (const t of turns) {
      const now = lands(id, t).join(', ')
      if (now && now !== last) points.push(`${now} (${year(t)})`)
      last = now
    }
    if (points.length) out.push(`- ${capital(the(state, id))}: ${points.join('; ')}.`)
  }
  // Which faith each kept, since the record of events says nothing of a people that began with one, or has none.
  const faiths = w.empires.map((id) => {
    const held = (state.game.empires[id] ?? state.game.fallen.find((e) => e.id === id))?.cardArtefacts ?? []
    return { id, own: held.flatMap((a) => (ARTEFACT_BY_ID[a]?.religion ? [ARTEFACT_BY_ID[a].name] : [])) }
  })
  out.push('', '## Their faiths at the end', '', ...faiths.filter((f) => f.own.length).map((f) => `- ${capital(the(state, f.id))}: ${list(f.own)}.`))
  const none = faiths.filter((f) => !f.own.length)
  if (none.length) out.push(`- No faith is recorded for ${list(none.map((f) => the(state, f.id)))}.`)
  const eras = [...new Set([starting, end].map((t) => ERAS[eraOf(age(state, t))].name))]
  out.push('', `The world went ${eras.length > 1 ? `from ${eras[0]} to ${eras[1]}` : `on in ${eras[0]}`}.`, '')
  if (w.into) {
    const next = worlds.find((x) => x.id === w.into)!
    const others = next.empires.filter((e) => !w.empires.includes(e) && worlds.some((x) => x.id !== next.id && next.of.includes(x.id) && x.empires.includes(e)))
    out.push('## Where it ends', '', `It ends as it meets another history, that of ${list(others.map((e) => the(state, e)))}: ${next.joinedBy!.what}.`, '')
  }
  return out.join('\n')
}

/** Periods back that still bear on why an act came when it did. */
const BEHIND = 2

/**
 * What stood behind a turning point: what each people had lately gained, lost
 * or fought out with others, whether they had lately risen and in whose land,
 * how much of their strength was elsewhere, how the two had met before, and who led them and outlived the day. Facts of the record only;
 * without them the writer gave no reason, or buried a king too early.
 */
export function behindLines(state: GameState, s: Scene, year: (turn: number) => string, b: BattleRecord | undefined, held: (id: EmpireId, turn: number) => string[]): string[] {
  const chronicle = state.game.chronicle
  const e = chronicle.find((x) => x.seq === s.seq)!
  const out: string[] = []
  const peoples = [...new Set(s.who.map((w) => w.people))]
  const before = chronicle.filter((x) => x.seq < e.seq)
  for (const [k, id] of peoples.entries()) {
    const recent = before.filter((x) => x.turn >= e.turn - BEHIND)
    const fought = (x: (typeof before)[number]) => x.kind === 'battle' && (x.empires ?? []).slice(0, 2).includes(id) && !(peoples.length > 1 && peoples.every((p) => (x.empires ?? []).slice(0, 2).includes(p)))
    // Their fights with each other are told below, and the disorder a battle leaves can be logged before it.
    const wars = recent.filter(fought).slice(-2)
    const own = recent.filter((x) => x.empires?.[0] === id && ['eventMoney', 'unitsDisbanded', 'disorder', 'lostAtSea', 'capitalFalls'].includes(x.kind) && !(x.kind === 'disorder' && x.turn === e.turn && x.areas?.[0] === e.areas?.[0])).slice(-3)
    const rise = recent.find((x) => x.kind === 'empireRises' && x.empires?.[0] === id)
    const home = rise && state.game.map.areas.find((x) => x.id === rise.areas?.[0])?.name
    // Whose land it was says more than that they rose.
    const from = home ? peoples.find((p) => p !== id && held(p, rise.turn).includes(home)) : undefined
    const risen = rise && home ? `they had risen in ${home} about ${year(rise.turn)}${from ? `, a land ${the(state, from)} had held` : ''}` : ''
    const lands = held(id, e.turn)
    const share = b?.context?.share[b.active.empire === id ? 'active' : 'defender']
    // A people with nothing so near behind it is given the last that bore on it, however long before.
    const older = wars.length || own.length || risen ? [] : before.filter((x) => fought(x) || (x.empires?.[0] === id && ['capitalFalls', 'disorder', 'unitsDisbanded', 'empireRises', 'cityFounded', 'cityGrows'].includes(x.kind))).slice(-2)
    const lately = [...older, ...wars, ...own].sort((x, y) => x.seq - y.seq)
    // Where the rest of an army was: only when most of it was not here.
    const away = k > 0 && share && share[1] > 0 && share[0] / share[1] < 0.4 && lands.length > 1 ? `most of their strength stood in their other lands: ${list(lands.filter((a) => a !== state.game.map.areas.find((x) => x.id === e.areas?.[0])?.name))}` : ''
    const said = [...(risen ? [risen] : []), ...new Set(lately.map((x) => `${plainEvent(x, state).replace(/\.$/, '')} (about ${year(x.turn)})`)), ...(away ? [away] : [])]
    if (said.length) out.push(`   - Behind it, for ${the(state, id)}: ${said.join('; ')}.`)
  }
  const met = peoples.length < 2 ? undefined : before.filter((x) => x.kind === 'battle' && x.turn < e.turn && peoples.every((p) => (x.empires ?? []).slice(0, 2).includes(p))).at(-1)
  if (met) out.push(`   - They had last fought about ${year(met.turn)}: ${plainEvent(met, state).replace(/^The /, 'the ')}`)
  const then = { ...state, game: { ...state.game, chronicle: before } }
  for (const id of peoples) {
    const leader = rulerOf(then, id, e.turn)
    if (!leader) continue
    const lost = chronicle.find((x) => x.seq > e.seq && x.kind === 'leaderLost' && x.empires?.[0] === id && (x.data as { leader?: string } | undefined)?.leader === leader)
    out.push(`   - ${leader} ruled ${the(state, id)} that day${lost && lost.turn - e.turn <= 1 ? ', lived through it, and was gone soon after' : ', and lived through it'}.`)
  }
  return out
}

/** The moments to stop at, as the brief gives them: the event, the place, what tipped it, who is there. */
function sceneLines(state: GameState, scenes: Scene[], year: (turn: number) => string, battles: Map<number, BattleRecord>, held: (id: EmpireId, turn: number) => string[]): string[] {
  const out = ['## Where to stop and look', '']
  for (const [k, s] of scenes.entries()) {
    const e = state.game.chronicle.find((x) => x.seq === s.seq)!
    const area = state.game.map.areas.find((a) => a.id === e.areas?.[0])
    const b = battles.get(e.seq) ?? [...battles.values()].find((x) => x.area === e.areas?.[0] && state.game.chronicle.find((y) => y.seq === x.event)?.turn === e.turn)
    out.push(`${k + 1}. **${capital(plainEvent(e, state).replace(/\.$/, ''))}**, about ${year(e.turn)}.`)
    if (area?.kind === 'land') out.push(`   - The place: ${[`${area.terrain ?? 'open'} land`, ...(area.resources ?? []).filter((r) => r !== 'oil')].join(', ')}.`)
    out.push(...behindLines(state, s, year, b, held))
    if (b) {
      // What tipped it, rolled: "outside the commanders' control" came back as those words.
      const domain = weightedPick(OUTSIDE_DOMAINS.map((d) => ({ item: d.id, weight: d.weight })), `${state.gameId}:scene:${s.seq}:domain`)
      const form = weightedPick(OUTSIDE_FORMS.map((f) => ({ item: f.id, weight: f.weight })), `${state.gameId}:scene:${s.seq}:form`)
      out.push(`   - What tipped it: ${form}; it concerned ${domain}.`)
    }
    out.push(...s.who.map((w) => `   - There: ${w.work}, ${e.kind === 'artefact' ? 'of' : 'on the side of'} ${the(state, w.people)}, who wants ${w.wants}.`), `   - Between them: ${s.thing}.`, `   - The hour: ${s.hour}.`)
  }
  return [...out, '']
}

export const WORLD_SYSTEM = `You write the history of a group of peoples in an invented ancient world, for a reader who lived with these peoples a long time, has forgotten how it began, and wants to understand how they shaped one another. The brief gives the record: who the peoples were, what happened in order, what each held. That is the public history, and it is fixed.

Find the thread first: the few chains in which one people's act changed what another could do next, and that answer changed a third. Tell the history along those chains. What stands outside them gets a sentence, or silence.

Say plainly, each time, who did it, to whom, where and about when, so that the reader always knows where they are. Say why, as far as the record allows: what they lacked, what stood open, what the last blow had left them. Where the reason is your own reading, tell it as a historian's judgement.

History moves in persons and in things. At the turning points stop and look closely: give the people there names, work, a choice that cost something, and the particulars of the place. Between them let the decades run, and show what changed so slowly that nobody saw it.

Follow what outlives its makers: a land and those who came after in it, a faith among people its founders never met, a grudge, a border.

Write as a historian with a voice, a warm and exact one. End on how things now stood, and what of the beginning was still in them.

Begin with a short title on its own line, then the history, in a few parts with short headings (### ), and nothing after it.`

/** With scenes: the notes are shorthand, and the close looks are given. */
export const WORLD_SCENES_SYSTEM = `You write the history of a group of peoples in an invented ancient world, for a reader who lived with these peoples a long time, has forgotten how it began, and wants to understand how they shaped one another. The brief gives notes on the record: who the peoples were, what happened in order, what each held. That is the public history, and it is fixed. The notes are shorthand; the sentences are all yours, and each battle, rise and fall gets words that would fit no other.

Find the thread first: the few chains in which one people's act changed what another could do next, and that answer changed a third. Tell the history along those chains. What stands outside them gets a sentence, or silence.

Say plainly, each time, who did it, to whom, where and about when, so that the reader always knows where they are. Before each great act, let the reader see why it came then: what that people needed or feared, what stood open, what the last blow had left them, and what they chose it over. The notes under each moment give what stood behind it; the rest is yours to reason out, and a careful reader should be able to follow the step from each act to the next.

The brief names the moments to stop at and who was there. Go into each as into a room, for about a quarter of an hour of that day. Give the people names. Tell them as simply as you tell the kings: they were there, they did this, they said that. Let each act on what they want, and let the thing between them change hands or meaning. What happens in that room is the great event as it reached those few people, and it leaves a trace that the history picks up again later.

Between these moments let the decades run, and show what changed so slowly that nobody saw it.

Follow what outlives its makers: a land and those who came after in it, a faith among people its founders never met, a grudge, a border.

Write as a historian with a voice, a warm and exact one, whose judgement shows in what is chosen and set side by side. End on one thing from the beginning that was still there.

Begin with a short title on its own line, then the history, in a few parts with short headings (### ), and nothing after it.`

export function worldBrief(s: CastStoryline, record: string): { prompt: string; system: string } {
  return { prompt: [record.trimEnd(), '', '## Length', '', `About ${s.words} words.`, ''].join('\n'), system: s.scenes ? WORLD_SCENES_SYSTEM : WORLD_SYSTEM }
}

/** How the histories run and join, to read (threads.md). */
export function worldsMarkdown(state: GameState, feed: NarrativeFeed): string {
  const worlds = worldsOf(state, feed)
  const out = ['# The histories of this game, and where they join', '']
  for (const [k, w] of worlds.entries()) {
    out.push(`## ${k + 1}. ${capital(list(w.empires.map((e) => the(state, e))))}`, '', `Turns ${w.from} to ${w.to}.${w.of.length ? ` Joined from ${w.of.map((x) => worlds.findIndex((y) => y.id === x) + 1).join(' and ')} (turn ${w.joinedBy!.turn}: ${w.joinedBy!.what}).` : ''}${w.into ? ` Goes on in ${worlds.findIndex((y) => y.id === w.into) + 1}.` : ''}`, '', ...w.links.map((l) => `- turn ${l.turn}, #${l.seq}, ${l.kind}: ${l.what}`), '')
  }
  const ties = crossings(state, feed, worlds)
  if (ties.length) out.push('## Between the histories', '', ...ties.map((l) => `- turn ${l.turn}, #${l.seq}, ${l.kind}: ${l.what}`), '')
  const rest = alone(state, worlds)
  const tied = rest.filter((e) => ties.some((l) => l.from === e || l.to === e))
  const never = rest.filter((e) => !tied.includes(e))
  if (tied.length) out.push(`In no history, with lighter ties only: ${list(tied.map((e) => the(state, e)))}.`, '')
  if (never.length) out.push(`Never touched another people: ${list(never.map((e) => the(state, e)))}.`, '')
  return out.join('\n')
}

