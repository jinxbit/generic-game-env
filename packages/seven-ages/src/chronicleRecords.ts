// Records and their keepers (Lior, 9 Dec 2026: "Make the annals themselves a
// first class citizen. This adds a meta level to the game. They can be tied
// to a location. Moved. Be lost. Be found again." ... "Rules don't change."
// ... "And annals can also be told or written by a person.").
//
// A record is a thing in the world that holds what is known: a people's
// annals, its archive (the inscriptions, tallies and seals of its sources,
// and the versions it kept of its rivals' deeds) and its songs (its oral
// traditions). Every record has a keeper, a person subject: the court
// scribes of a people that writes, the singers of one that does not. The
// keeper biases what the record says and shares its fate.
//
// Story only. Nothing here touches the rules, and nothing is stored: a
// record's path is derived from the board, deterministically, every time.
//
// - **Where it starts.** At the people's capital (or where it rose, for a
//   people without one), from the moment it rose.
// - **What moves it.** Its place falls in battle (the holder defends and does
//   not hold the field): the record is carried off to the taker's capital,
//   destroyed (burned tablets, killed singers), or hidden by its keeper; the
//   harder the place fell, the likelier the loss. Its people leaves the
//   place it is kept at: carried away by its keeper, or buried. Its holder
//   passes from history: the archive is buried, the songs die out.
// - **The annals always survive** (a copy survives the burning; they outlive
//   their people in strangers' hands). Only archives and songs are lost.
// - **Found again.** A lost record can come to light when a people later
//   comes to its place: founds a city there (digging foundations), rises
//   there, marches or fights there. Songs are re-learned only by a people
//   that rises or settles where they were sung. The chance grows with the
//   time since the loss.
// - **What it means for the sources.** A source kept in a record that was
//   lost after its time is known only as what was once told of it: never
//   attested, and the wiki and podcasts don't see it. A source from a record
//   that was found again "came to light" there, and says so. Historians'
//   commentaries belong to no record (they are later).
// - **Only what the annals know.** Fates are read from the chronicle up to
//   the last event the annals have told, so a record never knows the future.
// - **Switchable.** The table can switch records off (CHRONICLE_SETTINGS
//   records, `annalRecordsOff`) to compare: then there are none, and every
//   source counts as kept.
// - **Seeded.** Every roll is a hash of the game, the record and the event:
//   the same game always gives the same paths.
//
// Pure — no React, no I/O.

import { hash } from './chronicleReadings.ts'
import { annalEmpires, empireName, sourceVoice, subjectPeople, subjectRef } from './chronicleSources.ts'
import type { GameState } from './rules.ts'
import type { AnnalEntry, AnnalSource, ChronicleEvent } from './types.ts'

export type RecordKind = 'annals' | 'archive' | 'songs'

export type RecordStepKind =
  | 'begun' // kept at its people's seat
  | 'carried' // carried off by takers, or away by its keeper
  | 'copied' // the annals' original was destroyed; a copy survives
  | 'hidden' // its keeper hid it where it was; it survives
  | 'destroyed' // burned, broken, or its singers killed
  | 'buried' // left in the ground of an abandoned or fallen place
  | 'outlived' // the annals outlived their people
  | 'died-out' // the songs' line ended with its people
  | 'found' // came to light again
  | 'relearned' // songs learned again by newcomers

export interface RecordStep {
  kind: RecordStepKind
  /** The chronicle event it follows from (ChronicleEvent.seq). */
  seq: number
  turn: number
  /** In-world date, from the annals entry telling that event (or the nearest earlier one). */
  year: string
  /** Where the record is after this step (area id). */
  at: string
  /** Who holds it after this step (`empire:` id), or null when no one does. */
  holder: string | null
  /** Who did it (the takers, the finders), when someone did. */
  by: string | null
  /** What happened, in-world. */
  text: string
  /** What became of its keeper. */
  keeper: string
}

export interface AnnalRecord {
  /** `record:<kind>:<empire>` (`record:archive:e14`). */
  id: string
  kind: RecordKind
  /** Whose record it is (`empire:` id). */
  people: string
  name: string
  /** Its keeper, a person subject (`keeper:<empire>`, or `keeper:<empire>-singers` for a writing people's songs). */
  keeper: string
  keeperName: string
  /** Written (scribes) or told (singers). */
  written: boolean
  /** Where it is now (area id), who holds it, and whether it is lost. */
  at: string
  holder: string | null
  lost: boolean
  steps: RecordStep[]
  /** The sources kept in it (`source:` ids). */
  sources: string[]
}

/** What a source's record means for it. */
export interface SourceFate {
  record: AnnalRecord
  /** kept: its record held; lost: lost after its time, never found; found: lost, then came to light. */
  status: 'kept' | 'lost' | 'found'
  /** The step that lost it, and the one that brought it back. */
  lostAt?: RecordStep
  foundAt?: RecordStep
}

const LOSS: RecordStepKind[] = ['destroyed', 'buried', 'died-out']
const BACK: RecordStepKind[] = ['found', 'relearned']

/** A number in [0, 1) from a seed text. */
const roll = (seed: string) => hash(seed) / 0x100000000

const bare = (id: string) => id.replace(/^empire:/, '')

/** The people a record or keeper id belongs to (`record:archive:e14`, `keeper:e14-singers` -> `empire:e14`), or null. */
export function recordPeople(id: string): string | null {
  const m = /^record:[a-z]+:(.+)$/.exec(id) ?? /^keeper:([^-]+)(-singers)?$/.exec(id)
  return m ? `empire:${m[1]}` : null
}

function areaName(state: GameState, area: string): string {
  return state.game.map.areas.find((a) => a.id === area)?.name ?? area
}

function empireOf(state: GameState, id: string) {
  const b = bare(id)
  return state.game.empires[b] ?? state.game.fallen.find((e) => e.id === b) ?? null
}

/** Where a people keeps its records: its capital, else where it rose, else its homeland. */
function seatOf(state: GameState, people: string, rise: ChronicleEvent | undefined): string | null {
  const e = empireOf(state, people)
  return e?.capital ?? rise?.areas?.[0] ?? e?.homeland ?? null
}

/**
 * Whether a people writes: one with a capital (or, fallen, a homeland) keeps
 * written annals by scribes; one without (herders, hunters, wanderers) keeps
 * them in song.
 */
function writes(state: GameState, people: string): boolean {
  const b = bare(people)
  if (state.game.empires[b]) return state.game.empires[b].capital !== null
  return (state.game.fallen.find((e) => e.id === b)?.homeland ?? null) !== null
}

/** The year the annals give an event: the entry telling it, or the latest entry before it. */
function yearOf(annals: AnnalEntry[], e: ChronicleEvent): string {
  const told = annals.find((a) => a.events.includes(e.seq))
  if (told) return told.year
  const before = annals.filter((a) => a.events[0] <= e.seq).sort((a, b) => b.events[0] - a.events[0])[0]
  return before?.year ?? annals[0]?.year ?? ''
}

/** Which people's record a source belongs to, and which kind, or null (a historian's commentary, or no people). */
function sourceHome(s: AnnalSource, peopleOf: (subject: string) => string | null): { people: string; kind: RecordKind } | null {
  if (s.kind === 'historian') return null
  const people = s.kind === 'rival' ? sourceVoice(s) : (s.voiceOf ?? (s.subject.startsWith('empire:') ? s.subject : peopleOf(s.subject)))
  if (!people || people === 'empire:kingdom') return null
  return { people, kind: s.kind === 'oral' ? 'songs' : 'archive' }
}

const KIND_NAME: Record<RecordKind, (people: string, written: boolean) => string> = {
  annals: (p, w) => (w ? `The annals of the ${p}` : `The remembered annals of the ${p}`),
  archive: (p) => `The archive of the ${p}`,
  songs: (p) => `The songs of the ${p}`,
}

const cache = new WeakMap<object, AnnalRecord[]>()

/** Every record of the game, with its path (worked out once per game data). */
export function annalRecords(state: GameState): AnnalRecord[] {
  if (state.game.annalRecordsOff) return []
  const hit = cache.get(state.game)
  if (hit) return hit
  const annals = state.game.annals ?? []
  const through = state.game.annalsThroughEvent ?? 0
  const events = state.game.chronicle.filter((e) => e.seq <= through)
  const sources = state.game.annalSources ?? []
  const homes = new Map<string, string[]>()
  for (const s of sources) {
    const home = sourceHome(s, (x) => subjectPeople(state, x))
    if (!home) continue
    const id = `record:${home.kind}:${bare(home.people)}`
    homes.set(id, [...(homes.get(id) ?? []), s.id])
  }
  const out: AnnalRecord[] = []
  for (const people of annalEmpires(state)) {
    if (people === 'empire:kingdom') continue
    const b = bare(people)
    const rise = events.find((e) => e.kind === 'empireRises' && e.empires?.[0] === b)
    const seat = seatOf(state, people, rise)
    if (!seat) continue
    const written = writes(state, people)
    const name = empireName(state, people)
    for (const kind of ['annals', 'archive', 'songs'] as RecordKind[]) {
      const id = `record:${kind}:${b}`
      const kept = homes.get(id) ?? []
      if (kind !== 'annals' && !kept.length) continue
      const singers = kind === 'songs' || !written
      const keeper = singers && written ? `keeper:${b}-singers` : `keeper:${b}`
      const keeperName = singers ? `the singers of the ${name}` : `the scribes of the ${name}`
      const rec: AnnalRecord = { id, kind, people, name: KIND_NAME[kind](name, written), keeper, keeperName, written: kind !== 'songs' && written, at: seat, holder: people, lost: false, steps: [], sources: kept }
      const start = rise?.seq ?? 0
      rec.steps.push({ kind: 'begun', seq: start, turn: rise?.turn ?? 1, year: rise ? yearOf(annals, rise) : (annals[0]?.year ?? ''), at: seat, holder: people, by: null, text: `kept at ${areaName(state, seat)}`, keeper: singers ? `the singers of the ${name} begin to sing it` : `the scribes of the ${name} keep it` })
      for (const e of events) if (e.seq > start) walk(state, rec, e, annals)
      out.push(rec)
    }
  }
  cache.set(state.game, out)
  return out
}

/** One event's effect on a record (mutates it). */
function walk(state: GameState, rec: AnnalRecord, e: ChronicleEvent, annals: AnnalEntry[]): void {
  const seed = (salt = '') => roll(`${state.gameId}|${rec.id}|${e.seq}${salt}`)
  const step = (kind: RecordStepKind, text: string, keeper: string, change: Partial<Pick<AnnalRecord, 'at' | 'holder'>> = {}, by: string | null = null) => {
    if ('at' in change) rec.at = change.at!
    if ('holder' in change) rec.holder = change.holder!
    if (LOSS.includes(kind)) rec.lost = true
    if (BACK.includes(kind)) rec.lost = false
    rec.steps.push({ kind, seq: e.seq, turn: e.turn, year: yearOf(annals, e), at: rec.at, holder: rec.holder, by, text, keeper })
  }
  const here = areaName(state, rec.at)
  const songs = rec.kind === 'songs' || (rec.kind === 'annals' && !rec.written)
  const sinceLoss = () => e.turn - (rec.steps.filter((s) => LOSS.includes(s.kind)).at(-1)?.turn ?? e.turn)
  if (rec.lost) {
    // Found again by whoever comes to its place.
    const comer = e.empires?.[0]
    if (!comer || !(e.areas ?? []).includes(rec.at)) return
    const came = e.kind === 'cityFounded' ? 0.5 : e.kind === 'empireRises' ? 0.4 : songs ? 0 : e.kind === 'movement' ? ((e.data?.moves as { to: string }[] | undefined)?.some((m) => m.to === rec.at) ? 0.15 : 0) : e.kind === 'battle' ? 0.1 : 0
    if (!came || seed('find') >= came + 0.05 * sinceLoss()) return
    const finder = `empire:${comer}`
    const who = empireName(state, finder)
    if (songs) step('relearned', `the ${who} who settled at ${here} learned the old songs again, in pieces`, `new singers among the ${who} take them up`, { holder: finder }, finder)
    else step('found', e.kind === 'cityFounded' ? `came to light at ${here} when the ${who} dug the foundations of their city` : `came to light at ${here}, found by the ${who}`, `the scribes of the ${who} read it`, { holder: finder }, finder)
    return
  }
  const holder = rec.holder ? bare(rec.holder) : null
  if (e.kind === 'battle' && holder && e.areas?.[0] === rec.at && e.empires?.[1] === holder && e.data?.winner !== 'defender') {
    const losses = (e.data?.losses ?? {}) as { active?: number; defender?: number }
    const margin = (losses.defender ?? 0) - (losses.active ?? 0)
    const hard = Math.max(0, Math.min(1, (margin + 2) / 6))
    const taker = e.data?.winner === 'active' && e.empires?.[0] ? `empire:${e.empires[0]}` : null
    const pCarry = taker ? 0.45 - 0.15 * hard : 0
    const pLose = 0.2 + 0.35 * hard
    const r = seed()
    if (taker && r < pCarry) {
      const to = seatOf(state, taker, undefined) ?? rec.at
      const who = empireName(state, taker)
      step('carried', `carried off from ${here} by the ${who}${to !== rec.at ? ` to ${areaName(state, to)}` : ''}`, songs ? `the singers were led away and now sing for the ${who}` : `the scribes were taken with it and now copy it for the ${who}`, { at: to, holder: taker }, taker)
    } else if (r < pCarry + pLose) {
      if (rec.kind === 'annals') step('copied', `the ${songs ? 'eldest singers fell' : 'tablets were broken'} when ${here} fell; ${songs ? 'the young remembered enough' : 'a copy survived'}`, songs ? 'the eldest singers were killed' : 'the scribe who kept it was killed', {}, taker)
      else step('destroyed', songs ? `its singers were killed when ${here} fell` : `burned when ${here} fell`, songs ? 'the line of singers was broken' : 'its keeper died with it', {}, taker)
    } else {
      step('hidden', `hidden at ${here} when the place fell`, `its keeper hid it and fled`, {}, taker)
    }
    return
  }
  // Already hidden by its keeper when the place fell this turn: leaving it changes nothing.
  const last = rec.steps.at(-1)!
  if (e.kind === 'areaAbandoned' && holder && e.areas?.[0] === rec.at && !(last.kind === 'hidden' && last.turn === e.turn)) {
    const seat = state.game.empires[holder]?.capital ?? null
    const away = seat && seat !== rec.at ? seat : null
    if (rec.kind === 'annals') step(away ? 'carried' : 'hidden', away ? `carried away from ${here} to ${areaName(state, away)} by its keeper` : `left at ${here} when its people went`, away ? 'its keeper carried it away' : 'its keeper stayed with it', away ? { at: away } : {})
    else if (away && seed() < 0.5) step('carried', `carried away from ${here} to ${areaName(state, away)} by its keeper`, 'its keeper carried it away', { at: away })
    else step(songs ? 'died-out' : 'buried', songs ? `no one was left at ${here} to sing them` : `left in the ground of ${here}`, songs ? 'its singers scattered' : 'its keeper left it behind', {})
    return
  }
  if (e.kind === 'empireFalls' && holder && (e.empires ?? []).includes(holder)) {
    if (rec.kind === 'annals') step('outlived', `outlived its keepers at ${here}`, songs ? 'the last singers taught it to strangers' : 'the last scribes left it to strangers', { holder: null })
    else if (songs) step('died-out', `died out with the ${empireName(state, `empire:${holder}`)}`, 'the line of singers ended', { holder: null })
    else step('buried', `buried in the ground of ${here} when the ${empireName(state, `empire:${holder}`)} passed`, 'its keeper died with it', { holder: null })
  }
}

/** A record by id. */
export function annalRecord(state: GameState, id: string): AnnalRecord | null {
  return annalRecords(state).find((r) => r.id === id) ?? null
}

/** The records a keeper keeps. */
export function keeperRecords(state: GameState, keeper: string): AnnalRecord[] {
  return annalRecords(state).filter((r) => r.keeper === keeper)
}

/**
 * What its record means for a source: lost if its record was lost after the
 * source's time (its first entry's turn) and not found again; found if found
 * again after that; kept otherwise. Null for a source in no record.
 */
export function sourceFate(state: GameState, s: AnnalSource): SourceFate | null {
  const record = annalRecords(state).find((r) => r.sources.includes(s.id))
  if (!record) return null
  const turns = (state.game.annals ?? []).filter((a) => s.attachesTo.includes(a.id)).map((a) => a.turn)
  const from = turns.length ? Math.min(...turns) : 0
  const lostAt = record.steps.find((x) => LOSS.includes(x.kind) && x.turn >= from)
  if (!lostAt) return { record, status: 'kept' }
  const foundAt = record.steps.find((x) => BACK.includes(x.kind) && x.seq > lostAt.seq)
  return foundAt ? { record, status: 'found', lostAt, foundAt } : { record, status: 'lost', lostAt }
}

/** Whether a source is lost (known only as once told; the wiki and podcasts don't see it). */
export function sourceLost(state: GameState, s: AnnalSource): boolean {
  return sourceFate(state, s)?.status === 'lost'
}

/** A short note for a source's fate, or null when its record simply kept it. */
export function sourceFateNote(state: GameState, s: AnnalSource): string | null {
  const f = sourceFate(state, s)
  if (!f || f.status === 'kept') return null
  const name = f.record.name.charAt(0).toLowerCase() + f.record.name.slice(1)
  if (f.status === 'lost') return `lost with ${name} (${f.lostAt!.text}, ${f.lostAt!.year}); known only as once told, never attested`
  return `${f.foundAt!.kind === 'relearned' ? 'learned again' : 'came to light'} with ${name} (${f.foundAt!.text}, ${f.foundAt!.year})`
}

/** How a record's keeper colours it now (for briefs). */
export function keeperBias(rec: AnnalRecord, state: GameState): string {
  const people = empireName(state, rec.people)
  const holder = rec.holder && rec.holder !== rec.people ? empireName(state, rec.holder) : null
  const songs = rec.kind === 'songs' || !rec.written
  const base = rec.kind === 'archive' && songs
    ? `marks, tallies and boundary stones that the singers of the ${people} explain: what they say is what the singers say they say`
    : songs
    ? `sung for the households of the ${people}: kin, feats and old wrongs are remembered; dates and numbers are loose, and the singers' own forebears stand tall`
    : `written for the court of the ${people}: the ruler's deeds stand large; defeats are small, or someone else's fault`
  if (rec.lost) return `${base}. Lost now: what it held is known only from what was once told of it.`
  if (holder) return `${base}. Since then in the hands of the ${holder}, ${songs ? 'sung' : 'copied'} for new masters: what shames them is softened, and the ${people} look smaller than they were.`
  if (!rec.holder) return `${base}. Its people gone, strangers keep it now and read it as a foreign people's boasts.`
  return `${base}.`
}

/** One record as markdown lines: what it is, its keeper's bias, its path. */
export function recordLines(state: GameState, rec: AnnalRecord): string[] {
  const out = [`## ${rec.name} (\`${rec.id}\`)`, `- Kept by ${rec.keeperName} (\`${rec.keeper}\`): ${keeperBias(rec, state)}`]
  if (rec.kind !== 'annals') out.push(`- Holds: ${rec.sources.length ? rec.sources.join(', ') : 'nothing yet'}`)
  out.push(`- Now: ${rec.lost ? `lost, last known at ${areaName(state, rec.at)}` : `at ${areaName(state, rec.at)}${rec.holder ? `, held by the ${empireName(state, rec.holder)}` : ', held by no one'}`}`)
  for (const s of rec.steps) out.push(`  - ${s.year}: ${s.text}; ${s.keeper}.`)
  return out
}

export const RECORDS_GUIDE = `# The records and their keepers

The annals and sources are kept in records that are things in this world: a people's annals, its archive (tablets, tallies, seals, the versions it kept of others' deeds) and its songs. Each has a keeper, who colours it, and a path: where it was kept, carried, hidden, lost or found. The paths are binding, like the annals.

- **Keepers bias their records.** A new source in a record's keeping speaks with its keeper's bias, and that bias changes when the record changes hands.
- **Lost is lost.** A source marked *lost* is known only as what was once told of it ("it was said that the tablets told…"). Never quote it as attested, and never make a new source of the time that only the lost record could hold.
- **Found records came to light.** When you lean on a source marked *came to light*, say where and by whom it was found: finding is part of its story, and finders read with their own eyes.
- **A people's own sources live in its records.** An inscription or a rival's version goes into the people's archive; an oral tradition into its songs. A people that lost its archive begins another; what it wrote after the loss is kept.`

/**
 * The records section of a brief: the subject's own people's records, and
 * those of the other peoples involved that went somewhere (more than being
 * kept where they were begun), with their paths. A record's own pass sees it
 * first.
 */
export function recordsSection(state: GameState, subject: string, peoples: string[]): string[] {
  const own = recordPeople(subject) ?? subject
  const want = new Set(peoples.map(subjectRef))
  const recs = annalRecords(state)
    .filter((r) => r.id === subject || r.keeper === subject || r.people === own || ((want.has(r.people) || (r.holder !== null && want.has(r.holder))) && r.steps.length > 1))
    .sort((a, b) => Number(b.id === subject) - Number(a.id === subject))
  if (!recs.length) return []
  return [RECORDS_GUIDE, '', ...recs.flatMap((r) => [...recordLines(state, r), '']), '']
}

/** Records found again since their own meta-annal was last reinforced: a find brings a pass. */
export function recordsFound(state: GameState): AnnalRecord[] {
  const sources = state.game.annalSources ?? []
  return annalRecords(state).filter((r) => {
    const back = r.steps.filter((s) => BACK.includes(s.kind)).at(-1)
    if (!back || r.lost) return false
    const passed = sources.filter((s) => s.subject === r.id).map((s) => s.meta.knewThroughTurn)
    return !passed.length || Math.max(...passed) < back.turn
  })
}
