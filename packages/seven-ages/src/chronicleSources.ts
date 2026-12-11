// Expandable annals: critique and sources (Lior, 9 Dec 2026).
//
// The annals stay fixed. What grows is what is known about them: more
// sources come to light. Lior: "The additional sources can reinforce the
// annals where they are missing information (because the game doesn't
// provide it), low believable events and low interest. The key is that the
// annals don't change - more information becomes available, sometimes by
// other sources."
//
// The pipeline (Lior's "critique and sources" notes):
//
//   engine facts -> annals (fixed) -> critique of the previous gap (lists
//   problems only) -> typed sources (checked against the annals and their
//   ledger) -> encyclopedia revision
//
// - **Per empire.** Each empire has a meta-annal (`empireAnnals`): every
//   entry about it or known to it, in date order, with the sources already
//   found for them. Expansion happens there.
// - **One turn late.** A critique of a turn as it arrives produces guesses;
//   the Kush interwar sources only worked because the ending was known. So
//   the window (`sourceWindow`) is the empire's entries of every turn before
//   the latest one the annals have written, not yet critiqued; the latest
//   turn's entries come along as what came after (known, never expanded).
// - **Sources explain, never change.** Allowed: motives, people, causes,
//   texture. Forbidden: outcomes, dates, numbers, who controls what. Each
//   source is checked (`parseSourcesReply`) before it is kept.
// - **Typed, with a voice and a confidence.** An empire's oral tradition, an
//   inscription or tally, a later historian's commentary, or a rival's
//   version (only from a people the entry was known to; sources from other
//   empires at large are a later feature), each attested / probable /
//   disputed.
// - **Repeated fixes are watched.** Each source names the bridging device it
//   used (gifts recorded as debt, captives turned guides, a lost
//   generation...); the brief lists the devices this game already used and
//   gives the empire's own identities, so fixes come from this game's
//   material.
// - **Realism is said.** The critic judges internal logic (scale, motives,
//   cause and effect) by default; real history (anachronisms) only when asked
//   (`realism: 'historical'`), since this is an alternate history.
// - **Metadata.** Every critique point and source records where in the
//   process it was made and with which features (`AnnalMeta`), so the store
//   is browsable and experiments comparable.
// - **One call or two.** Lior: experiment whether a critique call followed by
//   a writing call is needed, or one call doing both is enough. Both are
//   here: `critiqueBrief` + `sourcesBrief` (two calls), `expandBrief` (one).
//   The comparison is in __tests__/annalSourcesExperiment.test.ts and
//   ANNAL_SOURCES_EXPERIMENT.md.
//
// Pure — no React, no I/O.

import { annalsBrief, gameWords } from './chronicleAnnals.ts'
import { planOccasion } from './notePlan.ts'
import type { NarrativeFeed } from './chronicleFeed.ts'
import { identityLine, peopleIdentities, gloryCore } from './chronicleIdentities.ts'
import { annalRecord, annalRecords, keeperRecords, recordLines, recordPeople, recordsFound, recordsSection, sourceFateNote, sourceLost } from './chronicleRecords.ts'
import type { GameState } from './rules.ts'
import type { AnnalCritiquePoint, AnnalEntry, AnnalMeta, AnnalSource, AnnalSourceKind, AnnalSourceConfidence, AnnalSourceAdds, StoryItem } from './types.ts'
import { fortuneLines } from './chronicleFortunes.ts'

/** Which pipeline wrote a critique or source, and how: bumped when the guides change in a way that matters for comparing. */
export const SOURCES_GUIDE_VERSION = 'sources-1'
/** The annals guide an entry was written with, stored on its metadata: the round of packages/seven-ages/src/STORYTELLING_CHANGES.md it follows. */
export const ANNALS_GUIDE_VERSION = 'annals-round-5'

/** How a pass is run: which realism the critic judges, and which layer (1 = sources from the annals; 2+ = sources from the annals and the sources before them). */
export interface PassOptions {
  realism?: 'internal' | 'historical'
  layer?: number
  /** A player's question or instruction (Lior, 9 Dec 2026): the pass answers it over every turn before the latest, instead of a critique. */
  asked?: string
}

/** The window a pass looks at: `asked` passes (layer 0 here) every entry before the latest turn. */
const ASKED = 0

export const SOURCE_KINDS: Record<AnnalSourceKind, string> = {
  oral: 'oral tradition of the people itself (songs, genealogies, sayings, told long after)',
  inscription: 'an inscription, a clay tally, a seal or a boundary stone of the time',
  historian: 'a later historian’s commentary, weighing what others said',
  rival: 'a rival people’s version (only a people the entry was known to)',
}
export const SOURCE_CONFIDENCE: AnnalSourceConfidence[] = ['attested', 'probable', 'disputed']
export const SOURCE_ADDS: AnnalSourceAdds[] = ['motive', 'person', 'cause', 'texture']
export const CRITIQUE_KINDS = ['gap', 'missing', 'believability', 'interest'] as const

export const MAX_SOURCES_PER_PASS = 8
export const MAX_SOURCE_TEXT = 2000
export const MAX_POINTS_PER_PASS = 8

/**
 * A subject's id as the annals write it: an id with its prefix (`empire:`,
 * `char:`, `area:`, `leader:`) stays as it is; a bare one is an empire's.
 */
export function subjectRef(id: string): string {
  return /^[a-z]+:\S/.test(id) ? id : `empire:${id}`
}

function bare(empireId: string): string {
  return empireId.replace(/^empire:/, '')
}

/** The empire's name as the annals world knows it. */
export function empireName(state: GameState, empireId: string): string {
  const id = bare(empireId)
  return peopleIdentities(state).find((p) => p.empireId === id)?.name ?? state.game.empires[id]?.name ?? id
}

/** Every empire any annal entry is about or known to, in order of first appearance. */
export function annalEmpires(state: GameState): string[] {
  const out: string[] = []
  for (const a of state.game.annals ?? []) for (const id of [...a.entities, ...a.knownTo]) if (id.startsWith('empire:') && !out.includes(id)) out.push(id)
  return out
}

// ---------------------------------------------------------------------------
// Subjects (Lior, 9 Dec 2026: "I want people and locations to be first class
// citizens, like empires. The difference is their creation process. Empire
// stories are created by default. People and locations can be drilled into.
// There is one graph connecting all the entities.")
//
// A subject is anything the annals are about: an empire, a person (a `char:`
// the ledger dates as prominent, or a leader on the map) or a place (an
// `area:`, or a `char:` the ledger names as a place or a thing). Year names
// are not subjects. Every subject has the same meta-annal, window, layers
// and passes; only how a pass starts differs (empires after each round,
// people and places when someone drills into them).

/** A record (`record:`) is a people's annals, archive or songs (chronicleRecords.ts); its keeper (`keeper:`) is a person. */
export type SubjectKind = 'empire' | 'person' | 'place' | 'record'

export interface AnnalSubject {
  id: string
  kind: SubjectKind
  name: string
  /** Entries of the annals about it. */
  entries: number
  /** Its sources (its own passes, and those of others that read with its entries). */
  sources: number
}

/** The ledger's Names line for an id (`- \`char:x\` Name: what it is`), or null. */
function namesLine(state: GameState, id: string): string | null {
  const ledger = state.game.annalsLedger ?? ''
  const at = ledger.indexOf(`\`${id}\``)
  if (at < 0) return null
  const start = ledger.lastIndexOf('\n', at) + 1
  const end = ledger.indexOf('\n', at)
  return ledger.slice(start, end < 0 ? undefined : end)
}

/** What kind of subject an id is, or null when it is none (a year name, a card, a thread). */
export function subjectKind(state: GameState, id: string): SubjectKind | null {
  if (id.startsWith('empire:')) return id === 'empire:kingdom' ? null : 'empire'
  if (id.startsWith('area:')) return 'place'
  if (id.startsWith('leader:')) return 'person'
  if (id.startsWith('record:')) return 'record'
  if (id.startsWith('keeper:')) return 'person'
  if (!id.startsWith('char:')) return null
  const line = namesLine(state, id) ?? (state.game.annalSources ?? []).flatMap((s) => s.newNames ?? []).filter((x) => x.id === id).map((x) => `${x.name}: ${x.about}`)[0] ?? ''
  if (/year name/i.test(line)) return null
  const what = line.replace(/`[^`]*`/, '').split(':').slice(1).join(':')
  const opening = what.trim().split(/\s+/).slice(0, 5).join(' ')
  return /\(prominent|\b(died|killed|slain|born)\b/i.test(what) || /\b(chief|king|queen|elder|leader|captain|priest|priestess|founder|head|scribe|lord|lady|ruler|merchant|son|daughter|wife|widow|heir|general|envoy|steward|seer|smith|shepherd)\b/i.test(opening) ? 'person' : 'place'
}

/** A subject's name: an empire's people, an area's name, the ledger's name for a person or place. */
export function subjectName(state: GameState, id: string): string {
  const ref = subjectRef(id)
  if (ref.startsWith('empire:')) return empireName(state, ref)
  if (ref.startsWith('record:')) return annalRecord(state, ref)?.name ?? ref
  if (ref.startsWith('keeper:')) {
    const name = keeperRecords(state, ref)[0]?.keeperName
    if (name) return name.charAt(0).toUpperCase() + name.slice(1)
  }
  if (ref.startsWith('area:')) {
    const area = state.game.map.areas.find((a) => `area:${a.id}` === ref)
    if (area) return area.name
  }
  const line = namesLine(state, ref)
  const m = line ? /`[^`]+`\s*([^:]+):/.exec(line) : null
  if (m) return m[1].trim()
  const declared = (state.game.annalSources ?? []).flatMap((s) => s.newNames ?? []).find((x) => x.id === ref)
  return declared?.name ?? ref.replace(/^[a-z]+:/, '').replace(/-/g, ' ')
}

/** The people a subject belongs to: an empire itself; for a person or place, the empire its entries name most. */
export function subjectPeople(state: GameState, id: string): string | null {
  const ref = subjectRef(id)
  if (ref.startsWith('empire:')) return ref
  const owner = recordPeople(ref)
  if (owner) return owner
  const count = new Map<string, number>()
  for (const { entry } of subjectAnnals(state, ref)) for (const e of entry.entities) if (e.startsWith('empire:') && e !== 'empire:kingdom') count.set(e, (count.get(e) ?? 0) + 1)
  return [...count.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null
}

/**
 * Every subject of the annals: empires first (in order of first appearance),
 * then people and places, most written about first.
 */
export function annalSubjects(state: GameState): AnnalSubject[] {
  const order: string[] = []
  for (const a of state.game.annals ?? []) for (const id of [...a.entities, ...a.knownTo]) if (!order.includes(id)) order.push(id)
  for (const s of state.game.annalSources ?? []) if (!order.includes(s.subject)) order.push(s.subject)
  const out: AnnalSubject[] = []
  for (const id of order) {
    const kind = subjectKind(state, id)
    if (!kind) continue
    const entries = subjectAnnals(state, id)
    if (!entries.length) continue
    out.push({ id, kind, name: subjectName(state, id), entries: entries.filter((x) => x.about).length, sources: subjectSources(state, id).length })
  }
  for (const r of annalRecords(state)) {
    for (const [id, kind] of [[r.id, 'record'], [r.keeper, 'person']] as const) {
      if (out.some((x) => x.id === id)) continue
      const entries = subjectAnnals(state, id)
      if (entries.length) out.push({ id, kind, name: subjectName(state, id), entries: entries.filter((x) => x.about).length, sources: subjectSources(state, id).length })
    }
  }
  const rank: Record<SubjectKind, number> = { empire: 0, person: 1, place: 2, record: 3 }
  return out.sort((a, b) => rank[a.kind] - rank[b.kind] || (a.kind === 'empire' ? 0 : b.entries - a.entries || a.name.localeCompare(b.name)))
}

/**
 * The meta-annal of one subject: every entry about it (its id among the
 * entry's entities) or, for an empire, known to it, in date order (by turn,
 * then by event). `about` marks entries about the subject; the rest it only
 * knew of.
 */
export function subjectAnnals(state: GameState, id: string): { entry: AnnalEntry; about: boolean }[] {
  const ref = subjectRef(id)
  if (ref.startsWith('record:') || ref.startsWith('keeper:')) return recordAnnals(state, ref)
  return (state.game.annals ?? [])
    .filter((a) => a.entities.includes(ref) || a.knownTo.includes(ref))
    .map((entry) => ({ entry, about: entry.entities.includes(ref) }))
    .sort((x, y) => x.entry.turn - y.entry.turn || x.entry.events[0] - y.entry.events[0])
}

/**
 * The meta-annal of a record or a keeper: its people's entries. About it
 * are the entries telling what happened to it (the events of its path) and,
 * for an archive or songs, the entries its sources read with; for the
 * annals, every entry about its people (they are what it says).
 */
function recordAnnals(state: GameState, ref: string): { entry: AnnalEntry; about: boolean }[] {
  const recs = ref.startsWith('record:') ? [annalRecord(state, ref)].filter((r) => r !== null) : keeperRecords(state, ref)
  if (!recs.length) return []
  const people = recs[0].people
  const steps = new Set(recs.flatMap((r) => r.steps.filter((s) => s.kind !== 'begun').map((s) => s.seq)))
  const held = new Set((state.game.annalSources ?? []).filter((s) => recs.some((r) => r.sources.includes(s.id))).flatMap((s) => s.attachesTo))
  const whole = ref.startsWith('record:') && recs[0].kind === 'annals'
  return (state.game.annals ?? [])
    .filter((a) => a.entities.includes(people) || a.knownTo.includes(people) || a.events.some((e) => steps.has(e)))
    .map((entry) => ({ entry, about: a(entry) }))
    .sort((x, y) => x.entry.turn - y.entry.turn || x.entry.events[0] - y.entry.events[0])
  function a(entry: AnnalEntry): boolean {
    return entry.events.some((e) => steps.has(e)) || held.has(entry.id) || (whole && entry.entities.includes(people))
  }
}

/** An empire's meta-annal (`subjectAnnals` of an empire). */
export const empireAnnals = subjectAnnals

/**
 * The sources a subject's meta-annal reads, oldest first: its own passes',
 * those in its voice, and (Lior, 9 Dec 2026: "the story of a person can be
 * used to enrich the story of an empire") every other subject's source that
 * reads with one of its entries or names it. One graph: a source written in
 * a person's pass is read by the empire, the place and every other subject
 * its entries are about. Its `subject` says whose pass wrote it.
 */
export function subjectSources(state: GameState, id: string): AnnalSource[] {
  const ref = subjectRef(id)
  const entries = new Set(subjectAnnals(state, ref).filter((x) => x.about).map((x) => x.entry.id))
  return (state.game.annalSources ?? []).filter((s) => s.subject === ref || sourceVoice(s) === ref || s.entities.includes(ref) || s.attachesTo.some((x) => entries.has(x)))
}

/** An empire's sources (`subjectSources` of an empire). */
export const empireSources = subjectSources

/**
 * The people whose voice a source is, when not the empire whose annals it
 * was written for (Lior, 9 Dec 2026: new sources related to other empires
 * appear as their sources too): its `voiceOf`, or for a rival version from
 * before that field, the other empire it names. Such a source is filed in
 * both empires' annals; it belongs to the pass that wrote it (`empire`).
 */
export function sourceVoice(s: AnnalSource): string | null {
  if (s.voiceOf) return s.voiceOf
  return s.kind === 'rival' ? (s.entities.find((x) => x.startsWith('empire:') && x !== s.subject) ?? null) : null
}

/** The sources attached to one annal entry (any empire's). */
export function sourcesOf(state: GameState, annalId: string): AnnalSource[] {
  return (state.game.annalSources ?? []).filter((s) => s.attachesTo.includes(annalId))
}

/** The latest turn the annals have written. */
export function latestAnnalsTurn(state: GameState): number {
  return Math.max(0, ...(state.game.annals ?? []).map((a) => a.turn))
}

/** Through which turn an empire's meta-annal has been critiqued. */
export function sourcedThrough(state: GameState, empireId: string): number {
  return state.game.annalsSourcedThrough?.[subjectRef(empireId)] ?? 0
}

/**
 * What one expansion pass of an empire looks at, one turn late: `window` =
 * its entries of turns after the last critiqued one and before the latest
 * written turn; `after` = its entries of the latest written turn (what came
 * after: known, never expanded); `before` = its earlier, already critiqued
 * entries. `throughTurn` is where the window ends; null when nothing is due.
 */
export function sourceWindow(state: GameState, empireId: string, layer = 1): { window: AnnalEntry[]; after: AnnalEntry[]; before: AnnalEntry[]; throughTurn: number | null } {
  const all = subjectAnnals(state, empireId).map((x) => x.entry)
  const latest = latestAnnalsTurn(state)
  const done = sourcedThrough(state, empireId)
  // A player's question: every turn before the latest, whatever was reinforced; the latest turn stays the known future.
  if (layer === ASKED) {
    const window = all.filter((a) => a.turn < latest)
    return { window, after: all.filter((a) => a.turn >= latest), before: [], throughTurn: window.length ? latest - 1 : null }
  }
  // A deeper layer (Lior, 9 Dec 2026: new sources created from the sources, by the same process): the turns already reinforced, again, with their sources.
  if (layer > 1) {
    const window = all.filter((a) => a.turn <= done)
    return { window, after: all.filter((a) => a.turn > done), before: [], throughTurn: done > 0 && window.length ? done : null }
  }
  const window = all.filter((a) => a.turn > done && a.turn < latest)
  return {
    window,
    after: all.filter((a) => a.turn >= latest),
    before: all.filter((a) => a.turn <= done),
    throughTurn: window.length ? latest - 1 : null,
  }
}

/** The deepest layer of sources an empire's meta-annal has (0: none yet). */
export function sourceLayer(state: GameState, empireId: string): number {
  const ref = subjectRef(empireId)
  return Math.max(0, ...[...(state.game.annalSources ?? []), ...(state.game.annalCritiques ?? [])].filter((x) => x.subject === ref && x.meta.mode !== 'player').map((x) => x.meta.layer ?? 1))
}

/**
 * The next pass an empire's meta-annal can take: layer 1 on turns not yet
 * reinforced (one turn late), else the next layer on the turns already
 * reinforced, reading their sources; null when there is nothing to read.
 */
export function nextPass(state: GameState, empireId: string): { layer: number; throughTurn: number } | null {
  const fresh = sourceWindow(state, empireId)
  if (fresh.throughTurn !== null) return { layer: 1, throughTurn: fresh.throughTurn }
  const layer = Math.max(1, sourceLayer(state, empireId)) + 1
  const deeper = sourceWindow(state, empireId, layer)
  return deeper.throughTurn !== null && sourceLayer(state, empireId) > 0 ? { layer, throughTurn: deeper.throughTurn } : null
}

/** The empires whose meta-annal has a window due, in order of first appearance. */
export function sourcesDue(state: GameState): string[] {
  const empires = annalEmpires(state).filter((e) => sourceWindow(state, e).throughTurn !== null)
  // A record that came to light brings a pass of its own (chronicleRecords.ts).
  return [...empires, ...recordsFound(state).map((r) => r.id).filter((id) => sourceWindow(state, id).throughTurn !== null)]
}

// ---------------------------------------------------------------------------
// The brief

/** Ledger lines that bear on these entries: their calendar areas, and every line naming one of their ids or the empire. */
function ledgerFor(state: GameState, entries: AnnalEntry[], empireId: string): string[] {
  const ledger = state.game.annalsLedger ?? ''
  if (!ledger.trim()) return []
  const ids = new Set(entries.flatMap((a) => a.entities))
  const name = empireName(state, empireId)
  const places = new Set(entries.map((a) => a.place.split(',').at(-1)!.trim()).filter(Boolean))
  const out: string[] = []
  let section = ''
  for (const line of ledger.split('\n')) {
    if (line.startsWith('### ')) {
      section = line
      continue
    }
    if (!line.trim() || line.startsWith('_')) continue
    const hit = [...ids].some((id) => line.includes(`\`${id}\``) || line.includes(id)) || line.includes(name) || [...places].some((p) => p.length > 3 && line.includes(`${p}:`))
    if (!hit) continue
    if (!out.includes(section)) out.push(section)
    out.push(line)
  }
  return out
}

/** The devices this game's sources already used, so no fix repeats. */
export function devicesUsed(state: GameState): string[] {
  return [...new Set((state.game.annalSources ?? []).map((s) => s.device).filter(Boolean))]
}

function entryBlock(a: AnnalEntry, tag: string, sources: AnnalSource[], ref: string, fate: (s: AnnalSource) => string | null = () => null): string[] {
  const out = [`### \`${a.id}\` ${a.year}, ${a.place} [${tag}]`, '', a.text, '']
  if (a.followsFrom.length) out.push(`_Follows from: ${a.followsFrom.join(', ')}. Known to: ${a.knownTo.join(', ')}._`, '')
  else out.push(`_Known to: ${a.knownTo.join(', ')}._`, '')
  for (const s of sources) out.push(`> Source \`${s.id}\` (${s.kind}, ${s.confidence}; ${s.voice}${sourceVoice(s) ? `; voice of ${sourceVoice(s)}` : ''}${s.subject !== ref ? `; written for the ${s.subject} annals` : ''}${(s.meta.layer ?? 1) > 1 ? `; layer ${s.meta.layer}` : ''}${s.restsOn?.length ? `; ${s.stance ?? 'builds-on'} ${s.restsOn.join(', ')}` : ''}${fate(s) ? `; **${fate(s)}**` : ''}): ${s.text}`, '')
  return out
}

/** The material both calls share: the meta-annal with its window marked, the sources so far, the ledger lines, the peoples and the devices used. */
export function expansionContext(state: GameState, empireId: string, options: PassOptions = {}): string[] | null {
  const ref = subjectRef(empireId)
  const { window, after, before, throughTurn } = sourceWindow(state, ref, options.asked ? ASKED : options.layer)
  if (throughTurn === null) return null
  const kind = subjectKind(state, ref) ?? 'empire'
  const named = subjectName(state, ref)
  const name = kind === 'empire' ? `the ${empireName(state, ref)}` : /^(record|keeper):/.test(ref) ? named.charAt(0).toLowerCase() + named.slice(1) : named
  const srcs = subjectSources(state, ref)
  const of = (a: AnnalEntry) => srcs.filter((s) => s.attachesTo.includes(a.id))
  const out = [`# The meta-annal of ${name} (\`${ref}\`)`, '', `Every entry of the annals about ${name}${kind === 'empire' ? ' or known to them' : ''}, in date order, with the sources found so far (some written for other subjects' annals: one graph joins them). **[WINDOW]** entries are the ones this pass looks at. **[EARLIER]** entries were looked at before (their sources are shown). **[AFTER]** entries are what came next: already known, so explain the window by them, but never expand them.`, '']
  if (kind !== 'empire') out.push(DRILL_IN[kind](name, subjectPeople(state, ref)), '')
  const fate = (s: AnnalSource) => sourceFateNote(state, s)
  for (const a of before) out.push(...entryBlock(a, 'EARLIER', of(a), ref, fate))
  for (const a of window) out.push(...entryBlock(a, 'WINDOW', of(a), ref, fate))
  for (const a of after) out.push(...entryBlock(a, 'AFTER', of(a), ref, fate))
  const ledger = ledgerFor(state, [...before, ...window, ...after], ref)
  if (ledger.length) out.push('# The ledger (what the annals fixed: binding)', '', ...ledger, '')
  const involved = new Set([ref, subjectPeople(state, ref) ?? ref, ...[...window, ...after].flatMap((a) => [...a.entities, ...a.knownTo]).filter((x) => x.startsWith('empire:'))])
  const peoples = peopleIdentities(state).filter((p) => involved.has(`empire:${p.empireId}`))
  if (peoples.length) {
    out.push('# Who the peoples are', '', '_Rolled when each people entered play; they never change. The annals never use them; sources may, for motives and texture._', '')
    for (const p of peoples) {
      out.push(`## ${p.name} (\`empire:${p.empireId}\`)`)
      const core = gloryCore(p.cardId)
      if (core.length) out.push(`- What it prizes: ${core.join('; ')}`)
      for (const x of p.identities) out.push(`- ${identityLine(x)}`)
      out.push('')
    }
  }
  out.push(...tableSections(state, [...involved].filter((x) => x.startsWith('empire:')), Math.min(...window.map((a) => a.turn), throughTurn), throughTurn))
  out.push(...recordsSection(state, ref, [...involved]))
  const used = devicesUsed(state)
  out.push('# Devices this game’s sources already used', '', used.length ? used.map((d) => `- ${d}`).join('\n') : '_None yet._', '')
  out.push('# Realism', '', options.realism === 'historical' ? REALISM.historical : REALISM.internal, '')
  return out
}

const ITEM_KINDS: StoryItem['kind'][] = ['tradition', 'myth', 'grudge', 'rivalry', 'debt', 'custom']

/** A reply's story items: known kinds, a short name, a people (`empire:`; the subject's people when it names none). */
function storyItemsOf(raw: unknown, home: string): StoryItem[] {
  if (!Array.isArray(raw)) return []
  const out: StoryItem[] = []
  for (const x of raw as Record<string, unknown>[]) {
    const kind = ITEM_KINDS.find((k) => k === x?.kind)
    const name = typeof x?.name === 'string' ? x.name.trim().slice(0, 80) : ''
    const of = typeof x?.of === 'string' && x.of.startsWith('empire:') ? x.of : home.startsWith('empire:') ? home : null
    if (kind && name && of) out.push({ kind, name, of })
  }
  return out.slice(0, 2)
}

/** The story items the sources founded so far, of these peoples, each once (the first source that named it), oldest first. */
export function storyItems(state: GameState, peoples: string[] | null = null): (StoryItem & { source: string; turn: number })[] {
  const seen = new Set<string>()
  const out: (StoryItem & { source: string; turn: number })[] = []
  for (const s of state.game.annalSources ?? []) {
    for (const it of s.items ?? []) {
      const key = `${it.of}|${it.name.toLowerCase()}`
      if (seen.has(key) || (peoples && !peoples.includes(it.of))) continue
      seen.add(key)
      out.push({ ...it, source: s.id, turn: s.meta.writtenAtTurn })
    }
  }
  return out
}

/** The brief's sections from the table's side (they went to the chapters before): how the peoples fared at each harvest, the rulers' own notes, and the story items so far. */
function tableSections(state: GameState, involved: string[], fromTurn: number, toTurn: number): string[] {
  const g = state.game
  const out: string[] = []
  const nameOf = (id: string) => g.empires[id]?.name ?? g.fallen.find((e) => e.id === id)?.name ?? id
  const fared = fortuneLines(state, fromTurn, toTurn, nameOf)
  const kept = fared.filter((l, i) => (l.startsWith('  ') ? involved.some((x) => l.includes(`\`${x}\``)) : fared.slice(i + 1).findIndex((n) => !n.startsWith('  ')) !== 0))
  const lines = kept.filter((l, i) => l.startsWith('  ') || kept[i + 1]?.startsWith('  '))
  if (lines.length) out.push('# How the peoples fared', '', '_The engine’s reading of each harvest: whether each people got more of what it prizes, and who rose past whom. Sources may explain it; the annals stay as they are._', '', ...lines, '')
  const owned = (author: string) => [...Object.values(g.empires), ...g.fallen].filter((e) => e.owner === author).map((e) => `empire:${e.id}`)
  const notes = g.journal.filter((n) => n.turn >= fromTurn && n.turn <= toTurn && (n.empireId ? involved.includes(`empire:${n.empireId}`) : owned(n.author).some((x) => involved.includes(x))))
  if (notes.length) {
    out.push('# The rulers’ notes', '', '_What the rulers wrote down in those years: the first source of their motives. The players behind them are never named._', '')
    for (const n of notes) {
      const as = n.empireId ? [`empire:${n.empireId}`] : owned(n.author).filter((x) => involved.includes(x))
      out.push(`- turn ${n.turn}, the ruler of ${as.map((x) => `the ${nameOf(x.slice(7))}`).join(' and ')}${planOccasion(n)}${n.private ? ' (private)' : ''}: ${n.text}`)
    }
    out.push('')
  }
  const items = storyItems(state, involved)
  out.push('# Story items so far', '', items.length ? items.map((it) => `- ${it.kind} of the ${nameOf(it.of.slice(7))} (\`${it.of}\`): ${it.name} (from \`${it.source}\`, turn ${it.turn})`).join('\n') : '_None yet._', '')
  return out
}

/** What a drill-in pass is about, for a person, a place or a record (the pass is the same as an empire's). */
const DRILL_IN: Record<'person' | 'place' | 'record', (name: string, people: string | null) => string> = {
  record: (name, people) => `**This pass drills into a record: ${name}${people ? ` (of \`${people}\`)` : ''}.** Critique and source the entries as they bear on the record itself: who kept it and how, what it says and leaves out and why (its keeper's bias), how it was copied, carried, hidden, lost or found (its path, below, is binding), and who read it afterwards. Sources here are about the record as a thing in the world: a colophon, a copyist's note, a finder's account, a later reader's doubt. Whatever they tell is read by every subject these entries are about, so it must fit everything those annals and sources already say.`,
  person: (name, people) => `**This pass drills into a person: ${name}${people ? ` (of \`${people}\`)` : ''}.** Critique and source the entries as they bear on ${name}: who they were, what they wanted, what they did and what became of them, so far as these entries allow. Whatever the sources tell is read by every subject these entries are about: the people, the places, the empires. So a person's story explains the empire's, and must fit everything those annals and sources already say.`,
  place: (name, people) => `**This pass drills into a place: ${name}${people ? ` (mostly in the annals of \`${people}\`)` : ''}.** Critique and source the entries as they bear on ${name}: what the place was like, who lived and passed there, what it was for, what was built, kept or lost there, so far as these entries allow. Whatever the sources tell is read by every subject these entries are about: the people, the places, the empires. So a place's story explains the empire's, and must fit everything those annals and sources already say.`,
}

const REALISM = {
  internal: 'Judge **internal logic** only: scale, motives, cause and effect, time and distance, what follows from what in these annals. This is an alternate history: never flag a thing for not matching real history (an anachronism, a people in the wrong place, a craft too early).',
  historical: 'Judge **internal logic** (scale, motives, cause and effect, time and distance) **and real history**: flag what the Bronze Age world could not have had or done (an anachronistic craft, a material from the wrong continent), as a separate kind of problem.',
}

export const CRITIQUE_GUIDE = `# Your task: the critique

You are the critic of these annals. Read the **[WINDOW]** entries of this meta-annal, knowing what came **[AFTER]**, and list what a careful reader would find weak. **List problems only: never suggest a fix, a source or an explanation.**

Kinds of problem:
- **gap**: time passes, or one thing follows another, and nothing bridges them: the later entry doesn't follow from the earlier, or a long stretch is silent.
- **missing**: something a history would know and the annals don't, because the game doesn't give it: who ruled, who led, why a people moved, what became of the defeated, where the gains went.
- **believability**: something hard to believe on its own terms (see Realism): a scale, a motive, a cause too small for its effect, a distance crossed too fast.
- **interest**: an entry a reader would forget: flat, generic, nothing particular to this people and place.

Rules:
- Point at entries by id (\`at\`: one or two \`annal:\` ids; for a gap, the two it lies between; the later one may be an [AFTER] entry). At least one must be a [WINDOW] entry.
- Say what is wrong and what a reader would ask, in one or two sentences. Rank by how much it matters (severity 3 = the account doesn't hold without an answer, 1 = a nice-to-have).
- At most ${MAX_POINTS_PER_PASS} points; fewer is fine; none is fine when the window holds.
- Don't flag what earlier sources already answer.`

export const SOURCES_GUIDE = `# Your task: the sources

The annals are **fixed**: they never change. What can grow is what is known about them: more sources come to light. Write sources for this meta-annal's [WINDOW] entries that answer the critique's points.

**A source explains, never changes.**
- Allowed: motives, people (named, with their place in the story), causes, texture (customs, materials, what it looked like).
- Forbidden: changing an outcome, a date, a number, or who controls what. Never contradict an entry or the ledger. Never move the story past the [AFTER] entries. Use no numerals the annals don't already have.
- Use the [AFTER] entries: a gap is bridged so that the later entry follows from the earlier one.
- If the only answer would change the annals, leave the point unanswered.

**Each source has a type, a voice and a confidence.**
- \`kind\`: ${Object.entries(SOURCE_KINDS).map(([k, v]) => `\`${k}\` = ${v}`).join('; ')}.
- \`voice\`: who keeps it, concretely: which singers, which stone or tablet and where, which later scribe and when.
- \`confidence\`: \`attested\` (an inscription or tally that fits the annals exactly), \`probable\` (fits and is likely), \`disputed\` (a rival version, a rumour, a later guess; it may disagree with other sources, never with the annals).
- The text is in that voice: a song's line, a tally's dry list, a historian's weighing. 40 to 180 words.

**Fixes come from this game's material.** Each source names its bridging \`device\` in a few words. Never reuse a device from the list of devices this game already used, and don't reach for a stock device: build from this people's identities, its ledger names and threads, and what the [AFTER] entries show.

**Other peoples' voices.** A source may be another people's: a rival version, a foreign scribe, a neighbour's song. Give that people's \`empire:\` id as \`voiceOf\`; it must be a people the entry was known to (its "Known to"). Such a source is filed in that people's annals too, and read by their later passes.

**Story items.** When what a source tells earns a people a lasting story item (a famous victory becomes a tradition; a defeat, an insult or a lost place a grudge; a long contest a rivalry; a gift a debt; a thing learned from neighbours a borrowed custom; a tale told of its origin a myth), name it in \`items\` (kind, a short name, whose it is). Keep the story items this game already has (listed below) alive: carry them on by their names rather than minting near-copies. At most one new item per source.

**Bookkeeping.** \`attachesTo\`: the entries it reads with (one, or two for a gap; at least one [WINDOW] entry). \`addresses\`: the critique points it answers. \`adds\`: which of motive, person, cause, texture it adds. \`entities\`: ids it is about, from the meta-annal and ledger, or new \`char:<slug>\` ids you declare in \`newNames\` (name and one line). At most ${MAX_SOURCES_PER_PASS} sources.`

/** What a deeper layer adds to the critique: the sources are under review too. */
export const DEEPER_CRITIQUE = `## This is a deeper layer: the sources are read too

The [WINDOW] entries already have sources. Critique the annals **and their sources** together, as a historian weighing an archive:
- **canon**: a source that contradicts an entry or the ledger (an outcome, a date, a number, who held what, a described detail): name it first, severity 3;
- **tension**: sources that contradict each other without either being marked disputed, or a claim resting on one voice only;
- **opened**: a question a source raised and left (a person named and dropped, a cause that needs its own cause);
- **missing voice**: an entry heard only from one side, or never from an inscription, a rival, a later weighing;
- a stock device.
\`at\` may name source ids (\`source:<n>\`) as well as entries. Use the kinds above for \`kind\` as follows: canon and tension are \`believability\`, opened is \`gap\`, missing voice is \`missing\`.`

/** What a deeper layer adds to the sources call: build on, answer or dispute earlier sources. */
export const DEEPER_SOURCES = `## This is a deeper layer: sources from the sources

New sources may grow out of the earlier ones: a later historian weighing two traditions, an inscription that settles a dispute, a rival's answer to a song, the descendants of a person a source named. For each, say which earlier sources it rests on (\`restsOn\`: their ids) and how (\`stance\`): \`builds-on\` (it carries a source further), \`answers\` (it settles a question a source opened), or \`disputes\` (it contradicts a source; its confidence is then \`disputed\` unless it is an inscription that fits the annals exactly). A source never disputes the annals. A source the critique found against canon is not repaired by another source: leave it to be set aside.`

const CRITIQUE_SHAPE = `\`\`\`json
{
  "points": [
    { "id": "p1", "kind": "gap | missing | believability | interest", "at": ["annal:<id>", "annal:<id>"], "severity": 3, "problem": "<what is wrong, and what a reader would ask>" }
  ]
}
\`\`\``

const SOURCES_SHAPE = `\`\`\`json
{
  "sources": [
    {
      "kind": "oral | inscription | historian | rival",
      "voice": "<who keeps it>",
      "confidence": "attested | probable | disputed",
      "text": "<the source, in its voice>",
      "attachesTo": ["annal:<id>"],
      "addresses": ["p1"],
      "device": "<the bridging device, in a few words>",
      "adds": ["motive | person | cause | texture"],
      "entities": ["empire:<id>", "char:<slug>"],
      "newNames": [{ "id": "char:<slug>", "name": "<name>", "about": "<one line>" }],
      "restsOn": ["source:<n> (deeper layers only)"],
      "stance": "builds-on | answers | disputes (deeper layers only)",
      "voiceOf": "empire:<id> (only when it is another people's voice)",
      "items": [{ "kind": "tradition | myth | grudge | rivalry | debt | custom", "name": "<short name>", "of": "empire:<id>" }]
    }
  ]
}
\`\`\``

function pointsBlock(points: AnnalCritiquePoint[]): string[] {
  if (!points.length) return ['# The critique', '', '_The critic found nothing that needs a source._', '']
  return ['# The critique', '', ...points.map((p) => `- \`${p.id}\` (${p.kind}, severity ${p.severity}) at ${p.at.join(' to ')}: ${p.problem}`), '']
}

export interface SourcesBrief {
  prompt: string
  empire: string
  throughTurn: number
  layer: number
}

/** Call 1 of 2: the critique only. */
export function critiqueBrief(state: GameState, empireId: string, options: PassOptions = {}): SourcesBrief | null {
  const ctx = expansionContext(state, empireId, options)
  if (!ctx) return null
  const deeper = (options.layer ?? 1) > 1 ? [DEEPER_CRITIQUE, ''] : []
  const prompt = [CRITIQUE_GUIDE, '', ...deeper, ...ctx, '# Reply', '', 'Reply with one JSON object only, in this shape:', '', CRITIQUE_SHAPE].join('\n')
  return { prompt, empire: subjectRef(empireId), throughTurn: sourceWindow(state, empireId, options.layer).throughTurn!, layer: options.layer ?? 1 }
}

/** Call 2 of 2: the sources, answering a critique made separately. */
export function sourcesBrief(state: GameState, empireId: string, points: AnnalCritiquePoint[], options: PassOptions = {}): SourcesBrief | null {
  const ctx = expansionContext(state, empireId, options)
  if (!ctx) return null
  const deeper = (options.layer ?? 1) > 1 ? [DEEPER_SOURCES, ''] : []
  const prompt = [SOURCES_GUIDE, '', ...deeper, ...ctx, ...pointsBlock(points), '# Reply', '', 'Reply with one JSON object only, in this shape:', '', SOURCES_SHAPE].join('\n')
  return { prompt, empire: subjectRef(empireId), throughTurn: sourceWindow(state, empireId, options.layer).throughTurn!, layer: options.layer ?? 1 }
}

/** One call: critique first, then the sources answering it, in one reply. */
export function expandBrief(state: GameState, empireId: string, options: PassOptions = {}): SourcesBrief | null {
  const ctx = expansionContext(state, empireId, options)
  if (!ctx) return null
  const prompt = [
    '# Your task: critique, then sources',
    '',
    'Do two things in order. **First** the critique, as if you would not write anything afterwards: list what is weak, without regard to whether you can fix it. **Then** the sources that answer it.',
    '',
    CRITIQUE_GUIDE.replace('# Your task: the critique', '## Step 1: the critique'),
    '',
    SOURCES_GUIDE.replace('# Your task: the sources', '## Step 2: the sources'),
    '',
    ...ctx,
    '# Reply',
    '',
    'Reply with one JSON object only, with both `points` (step 1) and `sources` (step 2), each in the shapes below:',
    '',
    CRITIQUE_SHAPE,
    '',
    SOURCES_SHAPE,
  ].join('\n')
  return { prompt, empire: subjectRef(empireId), throughTurn: sourceWindow(state, empireId, options.layer).throughTurn!, layer: options.layer ?? 1 }
}

export const QUESTION_GUIDE = `# Your task: answer a player's question with sources

A player of this game asked a question about these annals, or gave an instruction for them (below, under "The question"). Answer it the only way the annals allow: with **sources that came to light**, written for this meta-annal's [WINDOW] entries. The question stands in for a critique: it says what a reader wants to know. Every rule for sources holds; the question can't bend them.

- If the question asks for something the annals forbid (a different outcome, a new date, a number, a change of who held what), don't write it: write what a source could honestly say instead (a rumour, a dispute, a motive), or nothing.
- If the question asks for a kind of source (a rival's version, an inscription) or a voice, give it when the rules allow.
- Each source \`addresses\` the question's id (\`q1\`).
- One to four sources is usual; fewer when the annals leave little room.`

/**
 * A player's question or instruction about a meta-annal (Lior, 9 Dec 2026:
 * "Another way I want to be able to add annals is direct
 * questions/instructions by the player (that reference a meta annal)"): one
 * call, the sources answering it, over every turn before the latest one
 * (the latest is the known future, as always). Kept beside the windows: it
 * moves none, and is tagged `mode: 'player'` with the question.
 */
export function questionBrief(state: GameState, subjectId: string, question: string): SourcesBrief | null {
  const q = question.trim().slice(0, 600)
  if (!q) return null
  const ctx = expansionContext(state, subjectId, { asked: q })
  if (!ctx) return null
  const prompt = [SOURCES_GUIDE, '', QUESTION_GUIDE, '', ...ctx, '# The question', '', `- \`q1\` (asked by a player): ${q}`, '', '# Reply', '', 'Reply with one JSON object only, in this shape:', '', SOURCES_SHAPE].join('\n')
  return { prompt, empire: subjectRef(subjectId), throughTurn: sourceWindow(state, subjectId, ASKED).throughTurn!, layer: Math.max(1, sourceLayer(state, subjectId)) }
}

/** The question as the stored point a question pass answers (kind `question`). */
export function questionPoint(state: GameState, subjectId: string, question: string, meta: AnnalMeta, at: string[]): AnnalCritiquePoint {
  return { id: `crit:${nextNumber(state.game.annalCritiques ?? [], 'crit:')}`, subject: subjectRef(subjectId), kind: 'question', at, severity: 2, problem: question.trim().slice(0, 600), meta }
}

// ---------------------------------------------------------------------------
// Reading replies, and the checks

function jsonOf(reply: string): Record<string, unknown> {
  const blocks = [...reply.matchAll(/```(?:json)?[^\n]*\n([\s\S]*?)\n?```/g)].map((m) => m[1])
  const bodies = blocks.length ? blocks : [reply.slice(reply.indexOf('{'), reply.lastIndexOf('}') + 1)]
  const out: Record<string, unknown> = {}
  for (const b of bodies) Object.assign(out, JSON.parse(b) as Record<string, unknown>)
  return out
}

const str = (x: unknown, max: number) => (typeof x === 'string' ? x.trim().slice(0, max) : '')
const strings = (x: unknown) => [...new Set((Array.isArray(x) ? x : []).filter((v): v is string => typeof v === 'string').map((v) => v.trim()).filter(Boolean))]

function nextNumber(items: { id: string }[], prefix: string): number {
  return Math.max(0, ...items.map((x) => Number(x.id.slice(prefix.length))).filter(Number.isFinite)) + 1
}

/** Read the critique part of a reply (either call shape). Point ids are renumbered `crit:<n>` for the store; `renamed` maps the reply's own ids. */
export function parseCritiqueReply(reply: string, state: GameState, empireId: string, meta: AnnalMeta): { points: AnnalCritiquePoint[]; renamed: Map<string, string>; errors: string[] } {
  let data: Record<string, unknown>
  try {
    data = jsonOf(reply)
  } catch {
    return { points: [], renamed: new Map(), errors: ['The reply is not valid JSON.'] }
  }
  const { window, after } = sourceWindow(state, empireId, meta.layer)
  const own = new Set(subjectSources(state, empireId).map((x) => x.id))
  const inWindow = new Set([...window.map((a) => a.id), ...((meta.layer ?? 1) > 1 ? own : [])])
  const known = new Set([...inWindow, ...after.map((a) => a.id)])
  const errors: string[] = []
  const renamed = new Map<string, string>()
  let n = nextNumber(state.game.annalCritiques ?? [], 'crit:')
  const points: AnnalCritiquePoint[] = []
  for (const raw of (Array.isArray(data.points) ? data.points : []).slice(0, MAX_POINTS_PER_PASS) as Record<string, unknown>[]) {
    const kind = str(raw?.kind, 20) as AnnalCritiquePoint['kind']
    const at = strings(raw?.at).filter((x) => known.has(x))
    const problem = str(raw?.problem, 600)
    const ownId = str(raw?.id, 40)
    if (!(CRITIQUE_KINDS as readonly string[]).includes(kind) || !problem || !at.some((x) => inWindow.has(x))) {
      errors.push(`Point ${ownId || '?'} needs a kind (${CRITIQUE_KINDS.join(', ')}), a problem, and at least one [WINDOW] entry.`)
      continue
    }
    const id = `crit:${n++}`
    if (ownId) renamed.set(ownId, id)
    points.push({ id, subject: subjectRef(empireId), kind, at, severity: Math.min(3, Math.max(1, Math.round(Number(raw.severity) || 1))), problem, meta })
  }
  return { points, renamed, errors }
}

export interface ParsedSources {
  sources: AnnalSource[]
  /** Sources that fail a check: not kept. */
  rejected: { text: string; errors: string[] }[]
  /** Kept, but worth a look. */
  problems: string[]
  errors: string[]
}

const YEAR = /\b(\d{3,4})\s*BC\b/g
const NUMERAL = /\b\d[\d,.]*\b/g
const CONTROL = /\b(conquer(?:ed|s)?|seiz(?:ed|es)|annex(?:ed|es)|took|taken|captur(?:ed|es)|ruled|rules|held|holds|lost|won|fell|fallen|subdued|overran)\b/i

/** The years a calendar line or entry gives (BC, so larger = earlier). */
function yearsIn(text: string): number[] {
  return [...text.matchAll(YEAR)].map((m) => Number(m[1]))
}

/**
 * Read the sources part of a reply and check each source against the annals
 * and the ledger (Lior: "check each generated source against the ledger
 * before accepting it, or the canon will drift within a few turns"). A source
 * that fails is rejected on its own; the others are kept.
 *
 * Errors (rejected): no type, voice, confidence or text; attached to no
 * [WINDOW] entry; a game word; a numeral the annals don't have; a year
 * outside the calendar the annals reached, or later than the [AFTER]
 * entries; a rival's version from a people the entry was not known to.
 * Problems (kept): a device this game already used; a sentence that sounds
 * like a change of control over a place its entries don't name; ids neither
 * known nor declared (dropped).
 */
export function parseSourcesReply(reply: string, state: GameState, empireId: string, meta: AnnalMeta, renamed: Map<string, string> = new Map()): ParsedSources {
  let data: Record<string, unknown>
  try {
    data = jsonOf(reply)
  } catch {
    return { sources: [], rejected: [], problems: [], errors: ['The reply is not valid JSON.'] }
  }
  const ref = subjectRef(empireId)
  const home = subjectPeople(state, ref) ?? ref
  const { window, after, before } = sourceWindow(state, ref, meta.mode === 'player' ? ASKED : meta.layer)
  const inWindow = new Set(window.map((a) => a.id))
  const earlier = new Map(subjectSources(state, ref).map((x) => [x.id, x]))
  const byId = new Map([...before, ...window, ...after].map((a) => [a.id, a]))
  const annalText = (state.game.annals ?? []).map((a) => `${a.year} ${a.text}`).join('\n') + '\n' + (state.game.annalsLedger ?? '')
  const knownNumerals = new Set([...annalText.matchAll(NUMERAL)].map((m) => m[0].replace(/[.,]$/, '')))
  const allYears = yearsIn(annalText)
  const earliest = Math.max(...allYears, 0)
  const lastYear = Math.min(...[...window, ...after].flatMap((a) => yearsIn(a.year)))
  const knownIds = new Set([...(state.game.annals ?? []).flatMap((a) => [...a.entities, ...a.knownTo]), ...[...(state.game.annalsLedger ?? '').matchAll(/`([a-z]+:[^`\s]+)`/g)].map((m) => m[1]), ...(state.game.annalSources ?? []).flatMap((s) => [...s.entities, ...(s.newNames ?? []).map((x) => x.id)])])
  const areaNames = state.game.map.areas.map((a) => a.name).filter((n) => n.length > 3)
  const used = new Set(devicesUsed(state).map((d) => d.toLowerCase()))
  let n = nextNumber(state.game.annalSources ?? [], 'source:')
  const sources: AnnalSource[] = []
  const rejected: ParsedSources['rejected'] = []
  const problems: string[] = []
  for (const raw of (Array.isArray(data.sources) ? data.sources : []).slice(0, MAX_SOURCES_PER_PASS) as Record<string, unknown>[]) {
    const errs: string[] = []
    const kind = str(raw?.kind, 20) as AnnalSourceKind
    const voice = str(raw?.voice, 200)
    const confidence = str(raw?.confidence, 20) as AnnalSourceConfidence
    const text = str(raw?.text, MAX_SOURCE_TEXT)
    const attachesTo = strings(raw?.attachesTo).filter((x) => byId.has(x)).slice(0, 3)
    if (!(kind in SOURCE_KINDS)) errs.push(`kind must be one of ${Object.keys(SOURCE_KINDS).join(', ')}`)
    if (!SOURCE_CONFIDENCE.includes(confidence)) errs.push(`confidence must be one of ${SOURCE_CONFIDENCE.join(', ')}`)
    if (!voice || !text) errs.push('a source needs a voice and a text')
    if (!attachesTo.some((x) => inWindow.has(x))) errs.push('it must attach to at least one [WINDOW] entry')
    const words = gameWords(text)
    if (words.length) errs.push(`it uses game words (${words.join(', ')})`)
    const textNoYears = text.replace(YEAR, '')
    const fresh = [...textNoYears.matchAll(NUMERAL)].map((m) => m[0].replace(/[.,]$/, '')).filter((x) => !knownNumerals.has(x))
    if (fresh.length) errs.push(`it gives numbers the annals don't have (${[...new Set(fresh)].join(', ')}); numbers stay the annals' own`)
    for (const y of yearsIn(text)) {
      if (y > earliest) errs.push(`${y} BC is before the annals' calendar begins`)
      else if (y < lastYear) errs.push(`${y} BC is later than the entries it may know (a source never moves past what the annals told)`)
    }
    // Another people's voice (a rival version, a foreign scribe): only a people the entries were known to; filed in their annals too.
    const knew = new Set(attachesTo.flatMap((x) => byId.get(x)!.knownTo))
    const declaredVoice = str(raw?.voiceOf, 60)
    const voiceOf = declaredVoice && declaredVoice !== ref && declaredVoice !== home ? declaredVoice : kind === 'rival' ? strings(raw?.entities).find((x) => x.startsWith('empire:') && x !== home) : undefined
    if (voiceOf && !knew.has(voiceOf)) errs.push(`another people's voice (${voiceOf}) must be a people the entry was known to`)
    else if (kind === 'rival' && !voiceOf) errs.push('a rival version comes from a people the entry was known to (give its empire: id as voiceOf)')
    if (errs.length) {
      rejected.push({ text: text.slice(0, 160), errors: errs })
      continue
    }
    const id = `source:${n++}`
    const device = str(raw.device, 120)
    if (!device) problems.push(`${id} names no device.`)
    else if (used.has(device.toLowerCase())) problems.push(`${id} reuses the device “${device}”.`)
    used.add(device.toLowerCase())
    const attachedPlaces = attachesTo.map((x) => `${byId.get(x)!.place} ${byId.get(x)!.text}`).join(' ')
    for (const sentence of text.split(/(?<=[.;!?])\s+/)) {
      if (!CONTROL.test(sentence)) continue
      const other = areaNames.filter((a) => sentence.includes(a) && !attachedPlaces.includes(a))
      if (other.length) problems.push(`${id} may change who controls ${other.join(', ')}: “${sentence.slice(0, 120)}”.`)
    }
    const newNames = (Array.isArray(raw.newNames) ? raw.newNames : []).map((x: Record<string, unknown>) => ({ id: str(x?.id, 80), name: str(x?.name, 80), about: str(x?.about, 200) })).filter((x) => /^char:\S+$/.test(x.id) && x.name)
    const declared = new Set(newNames.map((x) => x.id))
    const ents = strings(raw.entities).filter((x) => /^[a-z]+:\S+$/.test(x))
    const unknown = ents.filter((x) => !knownIds.has(x) && !declared.has(x))
    if (unknown.length) problems.push(`${id} names ids nobody declared (${unknown.join(', ')}); dropped.`)
    // The earlier sources it rests on, and how: in deeper layers, and in any pass over sources other subjects' passes found (a drill-in reads the empire's).
    const restsOn = strings(raw.restsOn).filter((x) => earlier.has(x))
    const stanceRaw = str(raw.stance, 20)
    const stance = (['builds-on', 'answers', 'disputes'] as const).find((x) => x === stanceRaw)
    if (strings(raw.restsOn).length > restsOn.length) problems.push(`${id} rests on sources this meta-annal doesn't read; those links dropped.`)
    if (stance === 'disputes' && confidence !== 'disputed' && kind !== 'inscription') problems.push(`${id} disputes an earlier source but isn't marked disputed.`)
    const adds = strings(raw.adds).filter((x): x is AnnalSourceAdds => (SOURCE_ADDS as string[]).includes(x))
    const items = storyItemsOf(raw.items, home)
    sources.push({
      id,
      subject: ref,
      kind,
      voice,
      confidence,
      text,
      attachesTo,
      addresses: strings(raw.addresses).map((x) => renamed.get(x) ?? x).filter((x) => /^crit:\d+$/.test(x)),
      device,
      adds,
      entities: ents.filter((x) => !unknown.includes(x)),
      ...(newNames.length ? { newNames } : {}),
      ...(restsOn.length ? { restsOn, stance: stance ?? 'builds-on' } : {}),
      ...(voiceOf ? { voiceOf } : {}),
      ...(items.length ? { items } : {}),
      meta,
    })
  }
  return { sources, rejected, problems, errors: [] }
}

/** The metadata of one pass, as stored on everything it made. */
export function passMeta(state: GameState, empireId: string, pass: AnnalMeta['pass'], extras: Partial<AnnalMeta> = {}): AnnalMeta {
  return {
    pass,
    ...(pass === 'annals' ? {} : { layer: 1 }),
    writtenAtTurn: state.game.turn,
    knewThroughTurn: latestAnnalsTurn(state),
    throughEvent: state.game.annalsThroughEvent ?? 0,
    guide: SOURCES_GUIDE_VERSION,
    realism: 'internal',
    ...(pass === 'annals' ? {} : { subject: subjectRef(empireId), passFrom: sourcedThrough(state, empireId) + 1 }),
    ...extras,
  }
}

/** The meta-annal as Markdown (for reading, export and the experiment's files): entries with their sources under them. */
export function empireAnnalsMarkdown(state: GameState, empireId: string, extra: AnnalSource[] = []): string {
  const ref = subjectRef(empireId)
  const all = [...subjectSources(state, ref), ...extra]
  const out = [`# ${ref.startsWith('empire:') ? `The ${empireName(state, ref)}` : subjectName(state, ref)}: annals and sources`, '']
  const recs = ref.startsWith('record:') ? annalRecords(state).filter((r) => r.id === ref) : ref.startsWith('keeper:') ? keeperRecords(state, ref) : []
  for (const r of recs) out.push(...recordLines(state, r).map((l) => l.replace(/^## /, '### ')), '')
  for (const { entry, about } of subjectAnnals(state, ref)) {
    out.push(`## ${entry.year}, ${entry.place}${about ? '' : ' (known to them)'}`, `_${entry.id}, turn ${entry.turn}_`, '', entry.text, '')
    for (const s of all.filter((x) => x.attachesTo[0] === entry.id)) {
      out.push(`> **${s.kind === 'oral' ? 'Oral tradition' : s.kind === 'inscription' ? 'Inscription' : s.kind === 'historian' ? 'Later historian' : 'Rival version'}** (${s.confidence}) — ${s.voice}${s.attachesTo.length > 1 ? `; reads with ${s.attachesTo.slice(1).join(', ')}` : ''}`, '>', ...s.text.split('\n').map((l) => `> ${l}`), `> _Device: ${s.device || 'none named'}. Adds: ${s.adds.join(', ') || '—'}.${sourceFateNote(state, s) ? ` ${sourceFateNote(state, s)!.charAt(0).toUpperCase()}${sourceFateNote(state, s)!.slice(1)}.` : ''}_`, '')
    }
  }
  return out.join('\n')
}

const KIND_LABEL: Record<AnnalSourceKind, string> = { oral: 'Oral tradition', inscription: 'Inscription', historian: 'Later historian', rival: 'Rival version' }

/** A source's label for a citation: its kind, voice and confidence. */
export function sourceCitation(s: AnnalSource): string {
  return `${KIND_LABEL[s.kind]}: ${s.voice} (${s.confidence})`
}

/**
 * Everything the annals and their sources say about one entity, for an
 * encyclopedia article (Lior, 9 Dec 2026: "Wikipedia style articles
 * generation should use all relevant sources to the article (and the result
 * should refer to them)"): the entries about it (for an empire, its whole
 * meta-annal), and every source about it or attached to one of those entries.
 * The engine's account of the game is not among them: it is how the annals
 * were made, never a source.
 */
export function annalsAbout(state: GameState, id: string): { entries: AnnalEntry[]; sources: AnnalSource[] } {
  const entries = subjectAnnals(state, id).filter((x) => x.about || id.startsWith('empire:')).map((x) => x.entry)
  const ids = new Set(entries.map((a) => a.id))
  // Only what survives (chronicleRecords.ts): a source whose record was lost is not for the wiki or podcasts.
  const sources = [...new Set([...subjectSources(state, id), ...(state.game.annalSources ?? []).filter((s) => s.attachesTo.some((x) => ids.has(x)))])].filter((s) => !sourceLost(state, s))
  return { entries, sources }
}

/** The article brief's section on the annals and sources about an entity, or nothing when there are none. */
export function annalsAboutSection(state: GameState, id: string): string[] {
  const { entries, sources } = annalsAbout(state, id)
  if (!entries.length && !sources.length) return []
  const out = [
    '## The annals and sources about it',
    '',
    '_Use all of them. The annals are the record; the sources explain it, each with its confidence: state attested and probable claims as the sources’ (“according to …”), and mark disputed ones as disputed. Cite every annal entry and every source you use in `references`, by its id (“Annals, c. 1662 BC (annal:59)”, “Oral tradition: the herders’ songs of the wells (source:3)”), and put the footnote number where you use it._',
    '',
  ]
  for (const a of entries) {
    out.push(`### \`${a.id}\` ${a.year}, ${a.place}`, a.text, '')
    for (const s of sources.filter((x) => x.attachesTo[0] === a.id)) out.push(`> \`${s.id}\` ${sourceCitation(s)}: ${s.text}`, '')
  }
  const loose = sources.filter((s) => !entries.some((a) => a.id === s.attachesTo[0]))
  for (const s of loose) out.push(`> \`${s.id}\` ${sourceCitation(s)} (on ${s.attachesTo.join(', ')}): ${s.text}`, '')
  return out
}

/**
 * The engine's account of an entry's events (Lior, 9 Dec 2026): what the
 * annals' writer was given for them, rebuilt from the game record (the brief
 * focused on those events). `record` is the record part alone; `prompt` the
 * whole brief. For reading in the explorer only: it is never a source, and
 * the critique and sources briefs never carry it.
 */
export function engineAccount(state: GameState, entry: AnnalEntry, feed?: NarrativeFeed): { record: string; prompt: string } | null {
  const brief = annalsBrief(state, { only: entry.events, feed })
  if (!brief) return null
  const at = brief.prompt.indexOf('# This stretch')
  const end = brief.prompt.indexOf('## Ids in this stretch')
  return { prompt: brief.prompt, record: at >= 0 ? brief.prompt.slice(at, end > at ? end : undefined).trim() : brief.prompt }
}

// ---------------------------------------------------------------------------
// The graph of an empire's annals and sources (Lior, 9 Dec 2026: "Is a tree
// (or a graph) of sources produceable?")

export type SourcesGraphNode =
  | { id: string; type: 'annal'; label: string; turn: number; about: boolean; window: 'earlier' | 'window' | 'after' }
  | { id: string; type: 'point'; label: string; kind: AnnalCritiquePoint['kind']; severity: number }
  | { id: string; type: 'source'; label: string; kind: AnnalSourceKind; confidence: AnnalSourceConfidence; device: string; voiceEmpire: string | null; layer: number; /** Written for another empire's annals, in this people's voice. */ shared: boolean }

export interface SourcesGraphEdge {
  from: string
  to: string
  /** follows: entry follows from an earlier one; about: a critique point on an entry; reads: a source read with an entry; answers: a source answering a point; device: two sources sharing a device. */
  type: 'follows' | 'about' | 'reads' | 'answers' | 'device' | 'rests' | 'disputes'
}

/**
 * An empire's meta-annal as a graph: its entries (in date order), the
 * critique points on them, the sources read with them, and how they connect.
 * A rival version names the empire it comes from (`voiceEmpire`), so
 * cross-empire sources show as such. Pure: the view lays it out.
 */
export function sourcesGraph(state: GameState, empireId: string): { nodes: SourcesGraphNode[]; edges: SourcesGraphEdge[] } {
  const ref = subjectRef(empireId)
  const { window, after } = sourceWindow(state, ref)
  const inWindow = new Set(window.map((a) => a.id))
  const isAfter = new Set(after.map((a) => a.id))
  const entries = subjectAnnals(state, ref)
  const ids = new Set(entries.map((x) => x.entry.id))
  const nodes: SourcesGraphNode[] = entries.map(({ entry, about }) => ({ id: entry.id, type: 'annal', label: `${entry.year.replace(/^c\.\s*/, '')} ${entry.place.split(/[,;]/)[0]}`, turn: entry.turn, about, window: inWindow.has(entry.id) ? 'window' : isAfter.has(entry.id) ? 'after' : 'earlier' }))
  const edges: SourcesGraphEdge[] = []
  for (const { entry } of entries) for (const f of entry.followsFrom) if (ids.has(f)) edges.push({ from: entry.id, to: f, type: 'follows' })
  for (const p of (state.game.annalCritiques ?? []).filter((x) => x.subject === ref)) {
    nodes.push({ id: p.id, type: 'point', label: p.problem, kind: p.kind, severity: p.severity })
    for (const a of p.at) if (ids.has(a) || a.startsWith('source:')) edges.push({ from: p.id, to: a, type: 'about' })
  }
  const points = new Set(nodes.filter((n) => n.type === 'point').map((n) => n.id))
  const sources = subjectSources(state, ref)
  for (const s of sources) {
    nodes.push({ id: s.id, type: 'source', label: s.voice, kind: s.kind, confidence: s.confidence, device: s.device, layer: s.meta.layer ?? 1, voiceEmpire: sourceVoice(s) === ref ? s.subject : sourceVoice(s), shared: s.subject !== ref })
    for (const a of s.attachesTo) if (ids.has(a)) edges.push({ from: s.id, to: a, type: 'reads' })
    for (const p of s.addresses) if (points.has(p)) edges.push({ from: s.id, to: p, type: 'answers' })
    for (const r of s.restsOn ?? []) edges.push({ from: s.id, to: r, type: s.stance === 'disputes' ? 'disputes' : 'rests' })
  }
  const byDevice = new Map<string, string[]>()
  for (const s of state.game.annalSources ?? []) if (s.device) byDevice.set(s.device.toLowerCase(), [...(byDevice.get(s.device.toLowerCase()) ?? []), s.id])
  for (const group of byDevice.values()) for (let i = 1; i < group.length; i++) if (sources.some((s) => s.id === group[0] || s.id === group[i])) edges.push({ from: group[i], to: group[0], type: 'device' })
  return { nodes, edges }
}

// ---------------------------------------------------------------------------
// The world graph (Lior, 9 Dec 2026: "There is one graph connecting all the
// entities."): every subject, joined where the annals put them in the same
// entry and where a source written for one tells of another.

export interface WorldNode extends AnnalSubject {
  /** Its own passes have reinforced it (sources written for it). */
  reinforced: boolean
}

export interface WorldEdge {
  a: string
  b: string
  /** Entries of the annals about both. */
  entries: number
  /** Sources that join them: written for one, telling of (or reading with an entry about) the other. */
  sources: number
  /** A record's ties: to its people and keeper, and the steps of its path (a place it was kept at, a people that took or found it). */
  path: number
}

export function worldGraph(state: GameState): { nodes: WorldNode[]; edges: WorldEdge[] } {
  const subjects = annalSubjects(state)
  const known = new Set(subjects.map((s) => s.id))
  const nodes: WorldNode[] = subjects.map((s) => ({ ...s, reinforced: (state.game.annalSources ?? []).some((x) => x.subject === s.id) }))
  const edges = new Map<string, WorldEdge>()
  const join = (a: string, b: string, field: 'entries' | 'sources' | 'path') => {
    if (a === b || !known.has(a) || !known.has(b)) return
    const [x, y] = a < b ? [a, b] : [b, a]
    const key = `${x} ${y}`
    const e = edges.get(key) ?? { a: x, b: y, entries: 0, sources: 0, path: 0 }
    e[field]++
    edges.set(key, e)
  }
  for (const a of state.game.annals ?? []) {
    const ids = [...new Set(a.entities)].filter((x) => known.has(x))
    for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) join(ids[i], ids[j], 'entries')
  }
  const byId = new Map((state.game.annals ?? []).map((a) => [a.id, a]))
  for (const s of state.game.annalSources ?? []) {
    const told = new Set([...s.entities, ...s.attachesTo.flatMap((x) => byId.get(x)?.entities ?? []), ...(s.voiceOf ? [s.voiceOf] : [])])
    for (const t of told) join(s.subject, t, 'sources')
  }
  // A record joins its people, its keeper, every place on its path and everyone who took or found it.
  for (const r of annalRecords(state)) {
    join(r.id, r.people, 'path')
    join(r.id, r.keeper, 'path')
    join(r.keeper, r.people, 'path')
    for (const st of r.steps) {
      join(r.id, `area:${st.at}`, 'path')
      if (st.by) join(r.id, st.by, 'path')
    }
  }
  return { nodes, edges: [...edges.values()] }
}
