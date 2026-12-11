// The annals brief's record, one happening at a time (Lior, 8 Dec 2026: an
// action split across an event list, cue sections and a raw JSON record makes
// an LLM's work much less effective than having everything about it in one
// place). So the brief tells the stretch turn by turn, each turn headed by its
// years, and under each happening, in play order:
//
// - its event line(s), the ones the reply must tell (#N);
// - what the record changed, in words (data/chronicleTerms.ts DETAILS): forces
//   raised, moved or lost and where, control, towns and cities, a capital,
//   strongholds, unrest, temples, learning, the treasury; never counts,
//   prices or unit names;
// - its contest sheet (chronicleBattleSheet.ts), with the pair's lens;
// - the origin of a people that rose in it;
// - the forces abroad it was part of (chronicleReadings.ts presenceOf),
//   under that people's last happening of the turn;
//
// and at the end of each turn, what became of earlier footholds, who could
// reach whom, and the rulers' notes. The raw JSON record is not in the annals
// brief: the engine has already read it.
//
// A happening is a record that tells an event, with the same player's
// following records that tell none (the builds and moves of one action).
// Pure, deterministic, narrative only.

import { renderBattleSheet } from './chronicleBattleSheet.ts'
import type { FeedDiff, FeedNames, FeedRecord } from './chronicleFeed.ts'
import type { AnnalEntry } from './types.ts'
import { annalWeight, calendar, footholdsBy, lensesOf, originsOf, pairKey, presenceOf, storyTag, untracked, yearText } from './chronicleReadings.ts'
import { DETAILS, UNTRACKED } from './data/chronicleTerms.ts'
import { UNIT_TYPES } from './data/units.ts'
import type { GameState } from './rules.ts'
import type { ChronicleEvent } from './types.ts'

const SHIP = new Set(UNIT_TYPES.filter((t) => t.cls === 'ship').map((t) => t.id))

interface Happening {
  events: ChronicleEvent[]
  records: FeedRecord[]
}

/** Who held an area before, in words. */
function whose(from: string | null, empire: (id: string) => string): string {
  return from === null ? UNTRACKED.nobody : from === 'kingdom' ? UNTRACKED.kingdom : `the ${empire(from)}`
}

/** What a happening's records changed, in words: one line each. */
export function detailLines(records: FeedRecord[], names: FeedNames, artefact: (id: string) => string = (x) => x, contestAreas: Set<string> = new Set()): string[] {
  const out: string[] = []
  const e = (id: string) => `the ${names.empire(id)}`
  const a = (id: string) => names.area(id)
  const join = (xs: string[]) => [...new Set(xs)].join(', ')
  const d: Required<Pick<FeedDiff, 'built' | 'lost' | 'moved' | 'modernised' | 'converted' | 'control' | 'cities' | 'capitals' | 'forts' | 'areaDisorder' | 'temples' | 'artefacts'>> & { money: Record<string, [number, number]>; levels: Record<string, [number, number]>; elites: Record<string, [number, number]> } = {
    built: [], lost: [], moved: [], modernised: [], converted: [], control: [], cities: [], capitals: [], forts: [], areaDisorder: [], temples: [], artefacts: [], money: {}, levels: {}, elites: {},
  }
  for (const r of records) {
    const x = r.diff
    for (const k of ['built', 'lost', 'moved', 'modernised', 'converted', 'control', 'cities', 'capitals', 'forts', 'areaDisorder', 'temples', 'artefacts'] as const) (d[k] as unknown[]).push(...((x[k] as unknown[] | undefined) ?? []))
    for (const k of ['money', 'levels', 'elites'] as const) {
      for (const [id, ch] of Object.entries(x[k] ?? {})) {
        const [from, to] = ch as unknown as [number, number]
        d[k][id] = d[k][id] ? [d[k][id][0], to] : [from, to]
      }
    }
  }
  // Losses in a contest's area are the contest sheet's to tell.
  const battleAreas = new Set([...contestAreas, ...records.flatMap((r) => (r.battles ?? []).map((b) => b.area))])
  const byEmpire = <T extends { empire: string }>(xs: T[]) => [...new Set(xs.map((x) => x.empire))].map((id) => [id, xs.filter((x) => x.empire === id)] as const)
  for (const [id, xs] of byEmpire(d.built)) {
    const ships = xs.filter((x) => SHIP.has(x.type)).map((x) => a(x.area))
    const land = xs.filter((x) => !SHIP.has(x.type)).map((x) => a(x.area))
    if (land.length) out.push(`${e(id)} ${DETAILS.raised} ${join(land)}`)
    if (ships.length) out.push(`${e(id)} ${DETAILS.manned} ${join(ships)}`)
  }
  for (const [id, xs] of byEmpire(d.moved)) {
    const routes = [...new Set(xs.map((x) => `from ${a(x.from)} to ${a(x.to)}${SHIP.has(x.type) ? ` ${DETAILS.bySea}` : ''}`))]
    out.push(`${e(id)} ${DETAILS.moved} ${routes.join('; ')}`)
  }
  for (const [id, xs] of byEmpire(d.lost.filter((x) => !battleAreas.has(x.area)))) out.push(`${e(id)} ${DETAILS.lost} ${join(xs.map((x) => a(x.area)))}`)
  for (const [id, xs] of byEmpire(d.modernised)) out.push(`${e(id)} ${DETAILS.modernised} ${join(xs.map((x) => a(x.area)))}`)
  for (const c of d.converted) out.push(`${e(c.to)}: ${DETAILS.converted} ${a(c.area)}, from ${whose(c.from, names.empire)}`)
  for (const c of d.control) {
    if (c.to && c.to !== 'kingdom') out.push(`${e(c.to)} ${DETAILS.tookControl} ${a(c.area)} (from ${whose(c.from, names.empire)})`)
    else if (c.from && c.from !== 'kingdom') out.push(`${e(c.from)} ${DETAILS.lostControl} ${a(c.area)}${c.to === 'kingdom' ? ` (to ${UNTRACKED.kingdom})` : ''}`)
  }
  for (const c of d.cities) out.push(`${c.from === 0 && c.to > 0 ? DETAILS.town : c.to > c.from ? DETAILS.grew : DETAILS.shrank} ${a(c.area)}`)
  for (const c of d.capitals) if (c.to) out.push(`${e(c.empire)} ${DETAILS.capital} ${a(c.to)}`)
  for (const f of d.forts) out.push(`${f.now ? DETAILS.fortRaised : DETAILS.fortLost} ${a(f.area)}`)
  for (const x of d.areaDisorder) out.push(x.now ? `${a(x.area)} ${DETAILS.disorder}${x.why ? ` (${x.why})` : ''}` : `${DETAILS.calmed} ${a(x.area)}`)
  for (const t of d.temples) out.push(`${t.to ? DETAILS.temple : DETAILS.templeLost} ${a(t.area)}${t.to || t.from ? ` (${t.to ?? t.from})` : ''}`)
  for (const x of d.artefacts) {
    if (x.gained.length) out.push(`${e(x.empire)} ${DETAILS.gained}: ${x.gained.map(artefact).join(', ')}`)
    if (x.lost.length) out.push(`${e(x.empire)} ${DETAILS.gone}: ${x.lost.map(artefact).join(', ')}`)
  }
  const levelled = Object.entries(d.levels).filter(([, [from, to]]) => to !== from)
  if (levelled.length === 1) for (const [id, [from, to]] of levelled) out.push(`${e(id)} ${to < from ? DETAILS.advanced.back : to - from === 1 ? DETAILS.advanced.one : DETAILS.advanced.many}`)
  for (const [id, [from, to]] of Object.entries(d.elites)) if (to !== from) out.push(`${e(id)} ${to > from ? DETAILS.elites.gained : DETAILS.elites.lost}`)
  for (const [id, [from, to]] of Object.entries(d.money)) {
    if (to === from) continue
    const t = DETAILS.treasury
    const word = to > from ? (from > 0 && to >= from * 2 ? t.filled : t.grew) : (from - to) / Math.max(1, from) >= 0.8 ? t.all : (from - to) / Math.max(1, from) >= 0.4 ? t.much : t.little
    out.push(`${e(id)}: ${word}`)
  }
  return out.map((l) => untracked(l))
}

const UNIT_WORDS = new RegExp(`\\s*\\((?:[^()]*\\b(?:${UNIT_TYPES.map((u) => u.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})s?\\b[^()]*)\\)`, 'gi')

/** An event line with the most obvious game words taken out: players' names, ages, unit counts (the reply's checks catch the rest). */
export function eventText(ev: ChronicleEvent, state: GameState): string {
  // Builds and rearming name unit types in the record; the story says only where forces were raised or rearmed.
  if (ev.kind === 'built' || ev.kind === 'rearmed') return forcesText(ev, state)
  let t = ev.kind === 'battle' ? ev.text.replace(/\s*\(losses \d+ and \d+\)/, '') : ev.text
  for (const p of state.players) {
    if (!p.displayName) continue
    const n = p.displayName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    t = t.replace(new RegExp(`^${n} raises the `), 'The ').replace(new RegExp(` of ${n}\\b`, 'g'), '').replace(new RegExp(`\\b${n}[’']s `, 'g'), '').replace(new RegExp(`\\b${n}\\b`, 'g'), 'a ruler')
  }
  if (ev.kind === 'empireFalls') t = t.replace(/\s*\([^()]*\)\.$/, '.')
  // Rule references ("(06.031)") and a unit lost to a rule ("losing an Archer to the policing") are game words.
  t = t.replace(/\s*\(\d{2}\.\d{3}\)/g, '').replace(/, losing an? [A-Z][\w-]* to [^.,]*/, ', at some cost')
  // A sea crossing names its cargo and ships outside brackets ("ship a Spear from Crete to Egypt, carried by a Galley"): only the crossing stays.
  t = t.replace(/\bship (?:.+?) from (.+?) to (.+?), carried by [^,.;()]+(?: \(staying aboard at sea\))?/g, 'send forces by sea from $1 to $2')
  t = t.replace(/, in age \d+\./, '.').replace(/^The (.+?) in (.+)\.$/, ev.kind === 'empireRises' ? 'The $1 rise in $2.' : '$&')
  return untracked(t.replace(UNIT_WORDS, ''))
}

function forcesText(ev: ChronicleEvent, state: GameState): string {
  const people = ev.text.match(/^The (.+?) (?:build|modernise|reform) /)?.[1] ?? 'a people'
  const place = (a: string) => state.game.map.areas.find((x) => x.id === a)?.name ?? a
  const list = (xs: string[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`)
  if (ev.kind === 'rearmed') return `The ${people} rearm their soldiers${ev.areas?.length ? ` in ${list(ev.areas.map(place))}` : ''}.`
  const d = (ev.data ?? {}) as { units?: { area: string }[]; forts?: string[]; elite?: boolean; left?: number; came?: number }
  const parts: string[] = []
  if (d.forts?.length) parts.push(`raise ${d.forts.length === 1 ? 'a fort' : 'forts'} in ${list(d.forts.map(place))}`)
  const where = [...new Set((d.units ?? []).map((u) => u.area))]
  if (where.length) parts.push(`raise soldiers in ${list(where.map(place))}`)
  if (d.elite) parts.push('train an elite')
  // What the building left in the treasury, against the season's income (absent in games before it was recorded).
  const kept = d.left === undefined ? '' : d.left <= 0 ? ', spending every coin' : d.came !== undefined && d.left >= d.came ? ', keeping more than a season\'s income back' : ', keeping a little back'
  return `The ${people} ${list(parts) || 'build'}${kept}.`
}

/** Records into happenings, in play order. */
function happeningsOf(records: FeedRecord[], tell: Map<number, ChronicleEvent>): Happening[] {
  const out: Happening[] = []
  let cur: (Happening & { actor: string }) | null = null
  for (const r of records) {
    const events = r.events.map((s) => tell.get(s)).filter((x): x is ChronicleEvent => !!x)
    if (events.length) {
      cur = { events, records: [r], actor: r.actor }
      out.push(cur)
    } else if (cur && cur.actor === r.actor) cur.records.push(r)
    else if (Object.keys(r.diff).some((k) => !['hands', 'glory'].includes(k))) {
      cur = { events: [], records: [r], actor: r.actor }
      out.push(cur)
    }
  }
  return out
}

function empiresIn(h: Happening): Set<string> {
  const s = new Set<string>()
  for (const r of h.records) for (const m of r.diff.moved ?? []) s.add(m.empire)
  for (const r of h.records) for (const c of r.diff.control ?? []) if (c.to) s.add(c.to)
  return s
}

export interface HappeningsInput {
  state: GameState
  /** Every record of the game, for readings that look back (calendar, footholds). */
  allRecords: FeedRecord[]
  /** The stretch's records (not taken back). */
  records: FeedRecord[]
  tell: ChronicleEvent[]
  names: FeedNames
  empireName: (id: string) => string
  artefact?: (id: string) => string
  ledger: string
  startTurn: number
  endTurn: number
  reach: (turn: number) => string[]
  notes: (turn: number) => string[]
  /** A focused brief: only happenings that carry an event to tell, and no turn-wide lines. */
  focus?: boolean
}

/** The stretch as the annals brief tells it: turn by turn, happening by happening. */
export function happeningsSection(x: HappeningsInput): string[] {
  const { state, allRecords, names } = x
  const out: string[] = []
  const tellBy = new Map(x.tell.map((e) => [e.seq, e]))
  const spans = new Map(calendar(state.gameId, allRecords, x.endTurn).map((s) => [s.turn, s]))
  const placed = new Set<number>()
  for (let turn = x.startTurn; turn <= x.endTurn; turn++) {
    if (x.focus && !x.tell.some((e) => e.turn === turn)) continue
    const span = spans.get(turn)
    out.push(`## Period ${turn}${span ? `: c. ${yearText(span.from)} to c. ${yearText(span.to)}, about ${span.years} year${span.years === 1 ? '' : 's'}` : ''}`)
    const recs = x.records.filter((r) => r.turn === turn && !r.takenBack)
    const happenings = happeningsOf(recs, tellBy)
    const origins = originsOf(state, allRecords, turn)
    const lenses = lensesOf(state, allRecords, turn, x.ledger)
    const presence = presenceOf(state, allRecords, turn, names.area)
    const lastWith = new Map<string, Happening>()
    for (const h of happenings) for (const id of empiresIn(h)) if (presence.some((p) => p.empire === id)) lastWith.set(id, h)
    const turnBattleAreas = new Set(recs.flatMap((r) => (r.battles ?? []).map((b) => b.area)))
    for (const h of happenings) {
      let details = detailLines(h.records, names, x.artefact, turnBattleAreas)
      if (x.focus && h.events.length) {
        // One player may move several empires in one action: a focused brief keeps only the told empires' lines.
        const told = [...new Set(h.events.flatMap((ev) => ev.empires ?? []))].map((id) => `the ${x.empireName(id)} `)
        if (told.length) details = details.filter((l) => !l.startsWith('the ') || told.some((t) => l.startsWith(t)))
      }
      const battles = h.records.flatMap((r) => r.battles ?? [])
      if (!h.events.length && (x.focus || (!details.length && !battles.length))) continue
      if (h.events.length) {
        for (const ev of h.events) {
          placed.add(ev.seq)
          const tag = storyTag(ev)
          out.push(`- #${ev.seq} ${eventText(ev, state)}${tag ? ` [${tag}]` : ''} [weight: ${annalWeight(state, { events: [ev.seq] } as AnnalEntry)}]`)
          // A contest's sheet sits right under its own event.
          for (const b of battles.filter((bb) => bb.event === ev.seq)) for (const l of renderBattleSheet(b, names, lenses.get(pairKey(b.active.empire, b.defender.empire)) ?? 'war', false, state.gameId)) out.push(`  ${l}`)
        }
      } else out.push('- Also, with no event of its own:')
      for (const b of battles.filter((bb) => !h.events.some((ev) => ev.seq === bb.event))) for (const l of renderBattleSheet(b, names, lenses.get(pairKey(b.active.empire, b.defender.empire)) ?? 'war', false, state.gameId)) out.push(`  ${l}`)
      for (const l of details) out.push(`  - ${l}`)
      for (const r of h.records) for (const e of r.diff.empires?.rose ?? []) if (origins.has(e)) out.push(`  - how the ${x.empireName(e)} came about (the engine’s roll; tell it or choose another, then keep it): ${origins.get(e)}`)
      for (const [id, last] of lastWith) {
        if (last !== h) continue
        for (const p of presence.filter((q) => q.empire === id)) out.push(`  - the ${x.empireName(id)} abroad this period, as the engine reads it: ${p.lines.map(untracked).join('; ')}`)
      }
    }
    const unplaced = x.tell.filter((e) => e.turn === turn && !placed.has(e.seq))
    for (const ev of unplaced) {
      placed.add(ev.seq)
      out.push(`- #${ev.seq} ${eventText(ev, state)}`)
    }
    const learned = recs.flatMap((r) => {
      const changed = Object.entries(r.diff.levels ?? {}).filter(([, [from, to]]) => to > from).map(([id]) => id)
      return changed.length > 1 ? changed : []
    })
    if (learned.length && !x.focus) out.push(`- As the period ended, learning and institutions advanced among: ${[...new Set(learned)].map((id) => `the ${x.empireName(id)}`).join(', ')}`)
    const footholds = turn === x.endTurn && !x.focus ? footholdsBy(state, allRecords, x.startTurn, turn, names.area) : []
    if (footholds.length) out.push('- What became of earlier footholds:', ...footholds.map((l) => `  ${l}`))
    const reach = x.reach(turn)
    if (reach.length) out.push('- Who could reach whom as the period began (for knownTo):', ...reach)
    const notes = x.notes(turn)
    if (notes.length) out.push('- Rulers’ notes this period (sources for stated intentions):', ...notes)
    out.push('')
  }
  const left = x.tell.filter((e) => !placed.has(e.seq))
  if (left.length) {
    out.push('## Also to tell')
    for (const ev of left) out.push(`- #${ev.seq} (period ${ev.turn}) ${eventText(ev, state)}`)
    out.push('')
  }
  return out
}
