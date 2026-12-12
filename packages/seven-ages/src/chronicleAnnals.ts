// The annals: the first of the chronicle's two passes (Lior, 8 Dec 2026).
//
// The engine takes the game out; the annals interpret what it gives. Lior's
// insight (8 Dec 2026, evening): the engine hides game terminology better
// than a narrator, so the engine (chronicleReadings.ts, chronicleBattleSheet.ts,
// every word from data/chronicleTerms.ts) turns the record into cues, some
// from the players' actions (where forces went, what they risked, contests,
// notes), some rolled at random (the calendar, origins,
// what lay outside anyone's control), and the annals pass interprets the
// cues into LOCAL stories that make sense: dated entries, dry, one per
// happening, readable by someone who has never seen the game. The historian
// (the story pass) is the broader view over those local stories.
//
// The brief speaks of no game (Lior, 10 Dec 2026): to its writer this is an
// actor-driven historical simulation. Actors steer the peoples, a turn is a
// period, a card a circumstance, the harvest a reckoning, and the record is
// the simulation's. The brief says what to do rather than what to avoid
// ("every word is the world's", not a list of banned words); the checker
// still hunts the simulation's raw labels (`gameWords`) and names a leaked
// one only in its fix request. The record-to-annals section is its own here:
// the chapter guide keeps RECORD_TO_ANNALS (chronicleGuide.ts) until its turn.
//
// Each entry tells one or more chronicle events, has an id (`annal:<seq of
// its first event>`), a year and a place, the ids it is about (game ids and
// names the annals minted), the empires that would know of it ("known to")
// and the earlier entries it follows from. What the annals fix once (the
// calendar's years, every name, what each card became, origins, each
// contest's shape, threads, soft links) goes in their ledger, which
// every later pass reads, so the facts never drift and contests don't repeat.
//
// The brief (`annalsBrief`) carries the instructions, the ledger, the last
// turn's entries, the engine's cues (calendar, origins, forces abroad as
// qualities, footholds, contest sheets, betrayal tags),
// rulers' notes and reach, all grouped turn by turn and happening by
// happening (chronicleHappenings.ts), with no raw JSON record, and the arc
// entries the engine asks for (chronicleArcs.ts: each people's ambition and
// customs when it rises, a result per people at each harvest; deeds name the
// ambition they served). No chapters. The reply (`parseAnnalsReply`) is JSON, checked before it
// is stored: every event that needs telling is told, no game words, valid
// ids. The CHRONICLE_ANNALS action keeps it (rules.ts).
//
// Pure — no React, no I/O; part of the rules graph through chronicleAI.ts.

import { listEntities, entityExists } from './chronicleEntities.ts'
import { planOccasion } from './notePlan.ts'
import { feedNames, narrativeFeed, recordsForViewer, recordsSince, type FeedRecord, type NarrativeFeed } from './chronicleFeed.ts'
import { happeningsSection } from './chronicleHappenings.ts'
import { ambitionsByPeople, arcCues, ARCS_GUIDE } from './chronicleArcs.ts'
import { nameSounds } from './chronicleReadings.ts'
import { worldPackEntries } from './chronicleWorldPack.ts'
import { WEIGHTS } from './data/chronicleTerms.ts'
import type { GameState } from './rules.ts'
import type { AnnalEntry, ChronicleEvent, GameAction } from './types.ts'

/** Chronicle events that need no entry of their own: the table's own business, and the harvest's scoring. */
export const UNTOLD_KINDS = new Set(['firstPlayer', 'colour', 'turn', 'action', 'harvest', 'markers', 'destiny', 'destinyDiscard', 'draft', 'bid', 'flip', 'cadenceChoice', 'subdeck', 'enhancedDiscard'])

/** At most this many entries per stored pass, and this long each. */
export const MAX_ANNAL_ENTRIES = 400
export const MAX_ANNAL_TEXT = 4000
export const MAX_LEDGER = 200000

export const ANNALS_LEDGER_TEMPLATE = `### Calendar
_The engine's calendar (each period's heading in the brief): each period's years as given. Copy them here as each period is told._

### Names
_Every place, site, person, group and thing the annals named, with its id and where it is (\`char:<slug>\` name, what and where). Named happenings as \`event:<slug>\`. People with the year they came to prominence._

### Translations
_What each circumstance, artefact, kind of leader and people's arrival became in the world, among that people in that place._

### Origins
_How each people came about (the engine's roll, or the one you chose instead), once told: binding._

### Contests
_One line per contest: \`annal:<id>\` year, the two peoples; shape: <how it went>; why: <what the record or a note gives>; outside their control: <what it was, if anything>. Never reused, except as a deliberate echo (say so)._

### Threads
_What carries on: wounds (a grievance, a loss, a debt), places that matter, people still alive with the year they came to prominence; when someone would be too old, an heir takes over, named here._

### Links
_Soft links you made between neighbours (a kinship, a trade, a marriage, a feud): binding once written._
`

/** Where the annals stand: the last event they told. */
export function annalsThrough(state: GameState): number {
  return state.game.annalsThroughEvent ?? 0
}

/** The annals' ledger, or its template. */
export function annalsLedger(state: GameState): string {
  return state.game.annalsLedger ?? ANNALS_LEDGER_TEMPLATE
}

/**
 * Where the next annals pass stops, or null when nothing is left to tell:
 * the last event of the first untold turn with something to tell, so a
 * backlog is told one round at a time (like chapters, chronicleAI.ts
 * chapterEnd); the context-only events before it (the set-up, a turn
 * beginning) go along as context. A turn still in play is told up to now.
 */
export function annalsEnd(state: GameState): number | null {
  const covered = annalsThrough(state)
  const untold = state.game.chronicle.filter((e) => e.seq > covered)
  const first = untold.find((e) => !UNTOLD_KINDS.has(e.kind))
  if (!first) return null
  return untold.filter((e) => e.turn === first.turn).at(-1)!.seq
}

/**
 * Where annals of every unwritten turn would stop, or null when nothing is
 * left to tell: the last event of the record, so one brief tells the whole
 * backlog at once (Lior, 8 Dec 2026: "copying the prompt to create the full
 * annals, for unwritten turns"). The same as `annalsEnd` when one turn is left.
 */
export function annalsEndAll(state: GameState): number | null {
  if (annalsEnd(state) === null) return null
  return state.game.chronicle.at(-1)!.seq
}

/** How many turns with something to tell the annals haven't written yet. */
export function unwrittenTurns(state: GameState): number {
  const covered = annalsThrough(state)
  return new Set(state.game.chronicle.filter((e) => e.seq > covered && !UNTOLD_KINDS.has(e.kind)).map((e) => e.turn)).size
}

/**
 * Where a pasted annals reply stops: the end of the turn of the latest event
 * it tells, so a reply to the brief for every unwritten turn (or for a few)
 * is read against its own stretch; the next round (`annalsEnd`) when it names
 * nothing later. Null when the annals are up to date.
 */
export function annalsReplyThrough(state: GameState, reply: string): number | null {
  const next = annalsEnd(state)
  const all = annalsEndAll(state)
  if (next === null || all === null) return null
  const told = [...reply.matchAll(/"events"\s*:\s*\[([^\]]*)\]/g)].flatMap((m) => m[1].split(',').map((x) => Number(x.replace(/["#\s]/g, ''))))
  const latest = Math.max(0, ...told.filter((n) => Number.isInteger(n) && n <= all))
  if (latest <= next) return next
  const lastToTell = state.game.chronicle.filter((e) => !UNTOLD_KINDS.has(e.kind)).at(-1)!.seq
  if (latest >= lastToTell) return all
  const turn = state.game.chronicle.find((e) => e.seq === latest)?.turn
  return state.game.chronicle.filter((e) => e.turn === turn && e.seq <= all).at(-1)?.seq ?? next
}

/** Events to tell from finished rounds remain. */
export function annalsBacklog(state: GameState): boolean {
  const covered = annalsThrough(state)
  return state.game.chronicle.some((e) => e.seq > covered && e.turn < state.game.turn && !UNTOLD_KINDS.has(e.kind))
}

/** The events a pass through `through` must tell (each in exactly one entry), and those it only gets as context. */
export function eventsToTell(state: GameState, through: number): { tell: ChronicleEvent[]; context: ChronicleEvent[] } {
  const from = annalsThrough(state)
  const all = state.game.chronicle.filter((e) => e.seq > from && e.seq <= through)
  return { tell: all.filter((e) => !UNTOLD_KINDS.has(e.kind)), context: all.filter((e) => UNTOLD_KINDS.has(e.kind)) }
}

/**
 * "You write while it happens" (Lior, 12 Dec 2026: the teller should know it
 * writes about events still in progress, so its knowledge may be
 * incomplete). An option, off by default so the game's brief stays as it is:
 * the lab's annalsBrief step turns it on (`options.unfolding`), to be tried
 * against the old wording before it is the game's.
 */
export const UNFOLDING_GUIDE = `**You write while it happens.** These annals are kept as the periods pass, by chroniclers living through them: what is under way has no known outcome yet. Write what could be known then and no more. A war that has begun is not yet won or lost, a people that withdrew may come back, a peace may not hold. Give no verdict that needs hindsight ("the beginning of the end", "it would prove fatal", "for the last time"), and foretell nothing. Where the record leaves a matter open (what a people meant by a deed, what became of a force out of sight, who stood behind it), leave it open, or give it as what was said or believed at the time, and say whose belief it was: knowledge then was partial and sometimes wrong. Complete and exact still holds for what happened; only its meaning and its ending wait.`

const UNFOLDING_AFTER = 'So be complete, concrete and exact.\n'

/** An annals brief with UNFOLDING_GUIDE as the second paragraph of its task. */
export function unfoldingBrief(prompt: string): string {
  const at = prompt.indexOf(UNFOLDING_AFTER)
  if (at < 0) throw new Error('This brief has no annals task to add "You write while it happens" to.')
  const end = at + UNFOLDING_AFTER.length
  return `${prompt.slice(0, end)}\n${UNFOLDING_GUIDE}\n${prompt.slice(end)}`
}

export const ANNALS_GUIDE = `## Your task

You write the **annals** of this world: the dry, dated record of what happened, turned from the record of an actor-driven historical simulation into history. Actors steer the peoples; the simulation follows what they did and what befell them. Another writer, later, reads only your annals to tell the history with its causes and its people; what you leave out is lost to them, and what you invent binds them. So be complete, concrete and exact.

**The engine has already read the simulation for you.** It hands you cues, not the simulation's log: some come from what the actors did (where forces went, how much they risked, who met whom, what they wrote in their notes), some are rolled at random (the calendar's spans, the kind of each contest, origins, what lay outside anyone's control). Your work is to **interpret the cues together into a local story that makes sense**: what happened there, among those peoples, in those years, such that every cue fits. The engine gives consistency and randomness; you give richness. Variety comes from the cues and from this world's own past: history rhymes, but it does not repeat itself.

## From the simulation record to the annals

This is the heart of the work. The brief is an account of a historical simulation; the chronicle is annals. The narrator puts a historical fact in the place of every working of the simulation, keeping the record's proportions, causes and outcomes exactly. The test: **the annals can be read by someone who has no knowledge of how the simulation works**, and make full sense as history. Every entry reads as history, whole without the simulation's workings:
- **A force is told by its qualities.** The engine reads them for you: how far they reach (by sea or overland), how advanced they are, what share of the people's strength went, the balance of front and support, spread or focus, distance from home, and what became of them. A force is whatever fits that reading, that people, that age and the kind of happening: a war band, settlers, traders, priests, an embassy, ships for carrying. Numbers only where size is the story.
- **A contest is an armed clash, as the record shows it:** the side that presses and the side that holds or sustains it. Why the two peoples came to blows is not yours to invent: tell what the record gives (a betrayal, a note, a grudge in the scope), and leave the rest unsaid.
- **Circumstances are what lay outside the commander's control.** Where the engine says something went for or against a side, decide what it was, fitted to the people, the place and the time: a fresh circumstance each time, or a deliberate echo of one the ledger holds. Where the engine names nothing, the outcome rests on the forces and the ground alone.
- **Bouts** last whatever length fits; **committing forces** is a commander's decision; **a spent side** is one rallying for another effort.
- **The ground and the works** are what the engine names as qualities.
- **Unrest** is whatever a province out of anyone's hand was there and then.
- **Lands no tracked people holds** are lands outside any tracked state, full of peoples, cities and kingdoms the simulation doesn't follow.
- **A people's focus** is what it concentrated on in a period (building, moving, learning, settling); **its standing** is its institutions, technology and learning; **renown** is the weight history gives an event; **wealth** is treasuries, tribute and debt; **the number of its leaders** is the depth of a ruling class.
- **Every word is the world's.** The simulation's labels (counters, kinds of force, cards, rounds, modifiers, levels, glory points, the names of a focus such as Manoeuvre or Civilise, rule numbers, actors, periods) become the world's own things, as above. Where the record is exact, the annals are concrete; where it is silent, the annals add texture that fits it.
- **Each world finds its own words** from its own past. This brief gives kinds of things rather than examples, so that nothing in it becomes a pattern.

## The register

- **A chronicler's record, in the manner of the great annalists.** Who, where, when, what happened, what followed. Past tense, plain sentences, one entry per happening. No speeches, no scenes, no metaphors.
- **Each year has a name from the world.** Open an entry with the year as its own people would have called it: by a ruler's year, an office-holder, an omen, a flood, a founding. Keep the BC date in \`year\`, and register each year name in the ledger's Calendar.
- **Weight sets length.** Each event line carries the engine's weight: great gets real room and is told slowly; notable a full paragraph; minor a sentence, or folded into another entry.
- **The details that make the cause work.** Give the material fact a cause runs on (what was stored where, what the ground or the season was, what a thing cost), so the reader sees why it went as it did without being told.
- **Rumour is a fact of its own.** Where the record leaves a cause or a blame open, tell what was said and by whom, and leave it unsettled ("a story spread", "it was never settled whether"). A rumour never contradicts the record.
- **The annalist may judge, once and briefly.** At most one short, barbed sentence per great entry, never explained, never praise: what sensible people thought, or what the event showed of its time.
- **The last line opens what follows.** End an entry on the fact that the next entry, or the next period, turns on.
- **No why beyond the record.** Don't explain motives, except as rumour (above). The exceptions: a ruler's own note (the rulers' notes at the end of each period) may give an intention, stated as theirs with its source; and a soft link (below), once written.
- **Name what has no name.** Give every contest a name (from its site), every site, town and commander a name that fits the people and the place, and register each in the ledger with its id. Reuse names from the ledger; never rename. A new name begins with one of the sounds the engine rolled for its people (Ids in this stretch), so that no two worlds share their names; the first name that comes to mind is the one every chronicler would pick.
- **Actors speak through the peoples' rulers.** Rulers and commanders are named people: the leaders the simulation follows by their names, others by a name you give them in the ledger.
- **Translate circumstances and artefacts.** Their names in the brief are the simulation's labels; the annals say what each became among that people in that place. Register each translation in the ledger.
- **Dates from the engine's calendar.** Each period's heading in the brief gives its years; they are binding. Place each entry within its period's span, in rough years. A long span is an era: generations pass, rulers die and heirs take over, and what happened is told as what came about over those years. A short span is a few seasons of single events. Every date is a year or a span of years.

## Forces and presence

**A force is told by what it was.** The brief reads every force for you as qualities: how far it reaches and by what way, how advanced it is (against its own people's other forces, and from the third period against its neighbours), what share of its people's strength went, the balance of front and support, one venture or many directions at once, how far from home, and what became of earlier footholds. Tell what those qualities add up to for that people in that age: who went, why it reads as it does, what it meant. Read the qualities together; none of them alone decides it. The kind of venture is rolled and binding: tell that venture, with a named leader, a named harbour or road, and whom they found there.

**Numbers only where size is the story:** in a contest, in a fight against revolt, or in a stark contrast. Elsewhere say what kind of force it was and what it did, in words that keep the proportions. When numbers are needed, judge them from the people, its age and its land, keep the engine's proportions, and never give the same round figure twice.

## Contests

A contest is two peoples meeting in arms: the simulation's record of a clash, and the annals tell it as one. Each one comes as a sheet under its event; every clash of the same two peoples in one period is one struggle. The result (who prevailed, how narrowly, what each lost, what changed hands) is the record's. The annals tell what happened, not the politics behind it: treaties, marriages, successions and betrayals between peoples are told elsewhere, over many periods, so never invent a cause the record does not give.
- **The shape is yours, from the sheet and this world's past.** Check the ledger's Contests: never give a contest the shape, the turning point or the outside circumstance of an earlier one, unless you echo it on purpose and say so in the ledger.
- **What lay outside their control.** Where the sheet says something went for or against a side, decide what it was, fitted to the people, the place and the span of years; where it says nothing, say nothing of fortune. Never luck.
- **A bout is no fixed time.** Judge it from the place, the forces and the calendar.
- **Every quality on the sheet shows.** The numbers, an edge in arms and what it lay in, the spearhead and what stood behind it, what was at stake: each appears in the entry as something concrete a reader can see.
- **Losses are never none.** The sheet's words are the minimum.
- **Happenings that are already a story** (a betrayal in the record) are tagged in the events: tell what is actually there.
- Record each contest in the ledger's Contests: its shape, why (only what the record gives), and what lay outside their control.

## Peoples, origins and links

- **Origins.** When a people first appears, the brief gives the origin the engine rolled for it from what the engine knows of its start. Tell it, or choose another that fits the place and the neighbours better; either way record it in the ledger's Origins, and it is binding.
- **Lands outside any tracked state** are full of peoples, cities and kingdoms the simulation doesn't follow: who a people met there is yours to tell, consistently.
- **Soft links between neighbours.** Peoples within reach of each other may be linked though the record shows no event between them: a kinship, a trade, a marriage, a feud, a shared fear. Make such a link where it explains what the record shows; once written in the ledger's Links it is binding, and later entries must account for it.
- **Threads.** Keep the ledger's Threads: wounds (a grievance, a loss, a debt), places that matter, people who are still alive with the year they came to prominence. Look there before writing: a new entry may reopen an old wound or return to a place. When a person would be too old for the calendar's years, an heir or successor takes over; name them.

## Known to, and follows from

- **knownTo:** the peoples that took part, plus the peoples that could reach them as the period began ("Who could reach whom" at the end of each period). Others would not know of it.
- **followsFrom:** the earlier entries (\`annal:\` ids, earlier or in this reply) it follows from: what the record shows (the same area, the same peoples, a direct consequence), plus soft links and threads the ledger already holds. Never a guessed motive.
`

const REPLY_SHAPE = `\`\`\`json
{
  "entries": [
    {
      "events": [21, 22, 23],
      "year": "c. 1790 BC",
      "place": "the ford of Tell Hadid, Assyria",
      "text": "A Phoenician army of about 4,000 men came down from Syria to the ford of Tell Hadid, held by about 2,000 Babylonian archers and spearmen. ...",
      "entities": ["empire:e21", "empire:e14", "area:assyria", "char:tell-hadid", "event:the-ford-of-tell-hadid"],
      "knownTo": ["empire:e21", "empire:e14"],
      "followsFrom": ["annal:19"],
      "serves": ["annal:9:ambition:e14 (only when the deed served a people's ambition)"]
    },
    {
      "arc": "annal:13:result:e14",
      "year": "c. 1790 BC",
      "place": "Babil",
      "text": "...",
      "entities": ["empire:e14"],
      "knownTo": ["empire:e14"],
      "followsFrom": ["annal:9:ambition:e14"]
    }
  ],
  "ledger": {
    "Calendar": ["Period 6: c. 1700 to 1680 BC, the years of ..."],
    "Names": ["\`char:tell-hadid\` Tell Hadid, the ford town on the Tigris, Assyria"],
    "Contests": ["\`annal:21\` c. 1790 BC, Phoenicians and Babylonians; shape: ...; why: ...; outside their control: ..."]
  }
}
\`\`\``

/**
 * The arc entries due in a stretch, and the standing ambitions (for `serves`).
 * A people in the stretch that rose earlier gets its ambition spelled out, the
 * engine's words under its id (Lior, 10 Dec 2026: "I don't see Kush's
 * ambitions in the brief": an id alone gave no way to tell which deeds served
 * it). An ambition not in the annals (a brief cut from a later turn, as the
 * lab's slices are) is shown as context only; `serves` may name only written ones.
 */
function arcsSection(state: GameState, events: ChronicleEvent[]): string[] {
  const cues = arcCues(state, events)
  const ambitions = ambitionsByPeople(state.game.annals ?? [])
  const first = Math.min(...events.map((e) => e.seq))
  const inStretch = new Set(events.flatMap((e) => e.empires ?? []))
  const risen = state.game.chronicle.filter((e) => e.kind === 'empireRises' && e.seq < first && (e.empires ?? []).some((id) => inStretch.has(id)))
  const standing = arcCues(state, risen).filter((c) => c.kind === 'ambition')
  if (!cues.length && !ambitions.size && !standing.length) return []
  const name = (ref: string) => state.game.empires[ref.slice(7)]?.name ?? state.game.fallen.find((e) => `empire:${e.id}` === ref)?.name ?? ref
  const out = ['# Ambitions, customs and results', '', '_The engine’s reading: write one entry for each arc id below (with `arc`, no `events`), every clause from its cue. Entries whose deeds served an ambition name it in `serves`._', '']
  for (const c of cues) out.push(`- \`${c.id}\` (${c.kind}, the ${c.name}, period ${c.turn}): ${c.lines.join('; ') || 'nothing reached or lost'}`)
  if (cues.length) out.push('')
  if (standing.length) {
    out.push('What the peoples of this stretch strove for since their rise (told then: context for `serves`, not entries to write):')
    for (const c of standing) out.push(`- the ${c.name}, since period ${c.turn}, ${ambitions.get(c.people) === c.id ? `ambition \`${c.id}\`` : 'an ambition not in these annals (not for `serves`)'}: ${c.lines.join('; ')}`)
    out.push('')
  }
  const others = [...ambitions].filter(([p]) => !standing.some((c) => c.people === p))
  if (others.length) out.push((standing.length ? 'Other ambitions already in the annals: ' : 'Ambitions already in the annals: ') + others.map(([p, id]) => `the ${name(p)} \`${id}\``).join('; ') + '.', '')
  return out
}

/** The ids an entry may use, for the brief. */
function idsInPlay(state: GameState, feed: NarrativeFeed, touched?: Set<string>, through = 0): string[] {
  const ids = listEntities(state, feed.leaders).filter((x) => (x.kind === 'empire' || x.kind === 'leader') && x.id !== 'empire:kingdom' && (!touched || touched.has(x.id)))
  const sounds = nameSounds(state.gameId, ids.filter((e) => e.kind === 'empire').map((e) => e.id), through)
  return ids.map((e) => `- \`${e.id}\` ${e.name}${sounds.has(e.id) ? `; new names for their people begin with: ${sounds.get(e.id)!.join(', ')}` : ''}`)
}

/** Who could reach whom as each turn of `records` began, by empire name. */
function reachLines(records: FeedRecord[], names: (id: string) => string): string[] {
  const out: string[] = []
  for (const r of records) {
    if (!r.reach) continue
    const lines: string[] = []
    for (const [e, others] of Object.entries(r.reach.inRange)) {
      const near = [...new Set([...others, ...(r.reach.borders[e] ?? [])])]
      if (near.length) lines.push(`  - the ${names(e)} (\`empire:${e}\`) could reach: ${near.map((o) => `the ${names(o)} (\`empire:${o}\`)`).join(', ')}`)
    }
    if (lines.length) out.push(`- Period ${r.turn}:`, ...lines)
  }
  return out
}

/** The places, cards and artefacts the told events' happenings touch, compactly. */
function annalsReference(state: GameState, records: FeedRecord[], tell: ChronicleEvent[]): string[] {
  const told = new Set(tell.map((e) => e.seq))
  const recs = records.filter((r) => r.events.some((e) => told.has(e)))
  const areas = new Set<string>()
  for (const e of tell) for (const a of e.areas ?? []) areas.add(a)
  for (const r of recs) for (const id of r.entities) if (id.startsWith('area:')) areas.add(id.slice(5))
  const m = state.game.map
  const regions = new Map(m.regions.map((x) => [x.id, x.name]))
  const out: string[] = []
  for (const a of m.areas.filter((x) => areas.has(x.id))) {
    const bits = [a.kind === 'land' ? a.terrain : a.kind, a.regions.map((r) => regions.get(r) ?? r).join(', '), a.resources?.length ? `known for ${a.resources.join(', ')}` : ''].filter(Boolean)
    out.push(`- \`area:${a.id}\` ${a.name}: ${bits.join('; ')}`)
  }
  const things = new Set<string>()
  for (const e of tell) if (e.kind === 'event' && e.data?.cardId) things.add(`card:${e.data.cardId}`)
  for (const r of recs) for (const id of r.entities) if (id.startsWith('artefact:')) things.add(id)
  if (things.size) out.push('', worldPackEntries(state, things))
  return out
}

export interface AnnalsBriefExtras {
  feed?: NarrativeFeed
  /** Stop at this event (annalsEnd); the next untold turn by default. */
  through?: number
  /**
   * Only these events (a test brief, or a slice of the chronicle lab,
   * packages/chronicle-lab): the brief tells just the happenings that carry
   * them, wherever the annals stand, with the arc entries they call for.
   * Events the annals never tell (a turn beginning, the harvest) are dropped.
   * Pass the same events to `parseAnnalsReply`/`annalsAction` to check the
   * reply against them alone.
   */
  only?: number[]
}

/**
 * The annals brief for the next untold stretch (one round), or null when the
 * annals are up to date. Deterministic: the same state gives the same text.
 */
export function annalsBrief(state: GameState, extras: AnnalsBriefExtras = {}): { prompt: string; through: number } | null {
  const only = extras.only ? new Set(extras.only) : null
  const through = only ? Math.max(0, ...extras.only!) : extras.through ?? annalsEnd(state)
  if (through === null || (!only && through <= annalsThrough(state))) return null
  const g = state.game
  const feed = extras.feed ?? narrativeFeed(state)
  const { tell, context } = only ? { tell: g.chronicle.filter((e) => only.has(e.seq) && !UNTOLD_KINDS.has(e.kind)), context: [] as ChronicleEvent[] } : eventsToTell(state, through)
  if (only && !tell.length) return null
  const endTurn = g.chronicle.find((e) => e.seq === through)?.turn ?? g.turn
  const startTurn = tell[0]?.turn ?? context[0]?.turn ?? endTurn
  const records = feed.problem && !feed.records.length ? [] : recordsForViewer(only ? feed.records : recordsSince(feed, annalsThrough(state)), null, true).filter((r) => r.turn <= endTurn && (!only || r.turn >= startTurn))
  const names = feedNames(state, feed)
  const ledger = annalsLedger(state)
  const empireName = (id: string) => g.empires[id]?.name ?? g.fallen.find((e) => e.id === id)?.name ?? feed.empireNames[id] ?? id
  const out: string[] = []
  out.push(`# Historical Simulation Brief (period ${startTurn === endTurn ? endTurn : `${startTurn} to ${endTurn}`})`)
  out.push('')
  out.push(ANNALS_GUIDE.trimEnd())
  out.push('')
  out.push(ARCS_GUIDE)
  out.push('')
  out.push('## How to reply')
  out.push('')
  out.push('Reply with one JSON object in exactly this shape, in a ```json block, and nothing else:')
  out.push('')
  out.push(REPLY_SHAPE)
  out.push('')
  out.push(`- Every event to tell (each #N line below) is in the \`events\` of exactly one entry. Closely linked events may share an entry (a march and the battle it led to; a battle and the revolt after it); an entry's id will be \`annal:\` and its first event's number. What the record shows without an event of its own (forces raised, marches, losses, money) goes into the entry it belongs with: a people's rise with the army it raised, a battle with the march that led to it.`)
  out.push('- The housekeeping of power (`built`: forts, soldiers, an elite; `rearmed`, `tithe`, `orderRestored`, `capitalMoved`, `gloryBought`, `glory`, `tradeTerms`, `redeemed`) is one dry line each, in the entry of its own season or with the action it served; it earns more only where it bears on what came of it (a fort an army held behind, soldiers that fought), and then is told where it bears, linked back (`followsFrom`). A leader passed over (`leaderDeclined`) is not housekeeping: someone who might have led and did not is a story to tell.')
  out.push('- Veterans (a `unit:` id in the scope, with its history) are the same soldiers as before: where they matter, tell them as such (the men who held the fort, back again), give the company a name that fits its people and register it in the ledger’s Names under its `unit:` id, and reuse that name while it lives. A company that falls is told falling.')
  out.push('- Income (`income`) is what a people lives on: tell where its wealth came from (its cities, its rich lands) and what changed, a city that grew or one that no longer pays, and let it explain what the people could raise and dare; never the sum.')
  out.push('- `entities`: the simulation’s ids it is about (`empire:`, `leader:`, `unit:`, `area:`) and the names you minted (`char:<slug>` for a person, place, group or thing; `event:<slug>` for a named battle or event), each minted id registered in the ledger with its name and where it is. `knownTo`: `empire:` ids. `followsFrom`: `annal:` ids.')
  out.push('- `ledger`: **only what this reply adds or changes**, by section (Calendar, Names, Translations, Origins, Contests, Threads, Links, or a section of the ledger’s own), each a list of lines: the calendar’s new periods, every new name and translation, origins told, each contest (shape, why), threads and links. A line that starts with an id already in that section (`char:…`, `annal:…`) replaces that line; every other line is added. Never repeat the lines that stay as they are.')
  out.push('- The engine checks the reply before keeping it (every event told, every word the world’s, known ids) and asks once for a fix.')
  out.push('')
  // Only what the told happenings touch (Lior, 9 Dec 2026: tokens and arrangement): the places, with their ground, and the cards and artefacts to translate; no empire cards, map borders or unit tables.
  const ref = annalsReference(state, records, tell)
  if (ref.length) {
    out.push('# Places and things in this stretch')
    out.push('')
    out.push('_Circumstance and artefact names are the simulation’s labels: translate them._')
    out.push('')
    out.push(...ref)
    out.push('')
  }
  out.push('# The annals so far')
  out.push('')
  out.push('## The ledger')
  out.push(ledger.trimEnd())
  out.push('')
  const annals = g.annals ?? []
  const lastTurn = annals.at(-1)?.turn
  const recent = annals.filter((a) => a.turn === lastTurn)
  if (!annals.length) out.push('_No annals yet: these are the first._')
  else {
    out.push(`## The last period’s entries (${recent.length} of ${annals.length} so far)`)
    for (const a of recent) out.push(`- \`${a.id}\` ${a.year}, ${a.place}: ${a.text}`)
  }
  out.push('')
  // The record, turn by turn and happening by happening, with the engine's cues beside what they belong to (chronicleHappenings.ts).
  const allRecords = feed.problem && !feed.records.length ? [] : recordsForViewer(feed.records, null, true)
  out.push(only ? `# This stretch: only events ${tell.map((e) => `#${e.seq}`).join(', ')}` : `# This stretch: events after #${annalsThrough(state)} through #${through}`)
  out.push('')
  out.push('_Period by period, each headed by its years (binding: copy them into the ledger’s Calendar), and under each happening in the order it happened everything the engine read from it: what it changed, its contest sheet, the origin of a people that rose, the forces it sent abroad. Every #N line is an event to tell. The simulation’s own record has already been read for you: tell from this._')
  if (feed.problem) out.push(`_The record is incomplete here: ${feed.problem}_`)
  if (startTurn !== endTurn) out.push(`_Every unwritten period at once, periods ${startTurn} to ${endTurn}: tell them in order, and every event in exactly one entry._`)
  if (!tell.length) out.push('_No events to tell: reply with an empty `entries` list and the ledger’s new Calendar lines (this period’s years)._')
  out.push('')
  // The empires and leaders the told happenings touch: the only ones the ids list and the reach lines need.
  const toldSeqs = new Set(tell.map((e) => e.seq))
  const touched = new Set<string>([...tell.flatMap((e) => (e.empires ?? []).map((x) => `empire:${x}`)), ...records.filter((r) => r.events.some((e) => toldSeqs.has(e))).flatMap((r) => r.entities)])
  out.push(...happeningsSection({
    state, allRecords, records: records.filter((r) => !r.takenBack), tell, names, empireName, ledger, startTurn, endTurn, focus: !!only,
    reach: (turn) => reachLines(records.filter((r) => r.turn === turn), empireName).slice(1).filter((l) => [...touched].some((id) => id.startsWith('empire:') && l.includes(`(\`${id}\`) could reach`))),
    notes: (turn) => g.journal.filter((n) => n.turn === turn).map((n) => `  - ${n.empireId ? `the ${empireName(n.empireId)}’s ruler${planOccasion(n)}` : 'a ruler'}${n.private ? ' [private]' : ''}: ${n.text}`),
  }))
  out.push(...arcsSection(state, [...tell, ...context]))
  out.push('## Ids in this stretch')
  out.push(...idsInPlay(state, feed, touched, through))
  return { prompt: out.join('\n'), through }
}

// ---------------------------------------------------------------- the story (pass 2)

/** The last event the chapters have told. */
function chaptersThrough(state: GameState): number {
  return state.game.chronicleEntries.at(-1)?.coversThroughEvent ?? 0
}

/**
 * The annal entries waiting for their story: those after the last chapter,
 * through where the annals stand. The story brief (chronicle.ts storyExport)
 * tells them; the chapter it gives covers events through `through`. Empty
 * when the chapters have caught up with the annals.
 */
export function storyAnnals(state: GameState, options: { oneTurn?: boolean } = {}): { entries: AnnalEntry[]; through: number } {
  const from = chaptersThrough(state)
  const through = annalsThrough(state)
  if (through <= from) return { entries: [], through }
  const entries = (state.game.annals ?? []).filter((a) => a.events[0] > from && a.events[0] <= through)
  // `oneTurn` (the automatic chapter): the first untold turn only, one chapter per round, stopping at that turn's last event the annals told.
  if (!options.oneTurn || !entries.length || entries.every((a) => a.turn === entries[0].turn)) return { entries, through }
  const first = entries.filter((a) => a.turn === entries[0].turn)
  const last = state.game.chronicle.filter((e) => e.turn === entries[0].turn && e.seq <= through).at(-1)?.seq ?? Math.max(...first.flatMap((a) => a.events))
  return { entries: first, through: last }
}

/** The annal entries a chapter was told from: those within its events. */
export function chapterAnnals(state: GameState, chapterSeq: number): AnnalEntry[] {
  const chapters = state.game.chronicleEntries
  const i = chapters.findIndex((c) => c.seq === chapterSeq)
  if (i < 0) return []
  const from = chapters[i - 1]?.coversThroughEvent ?? 0
  const to = chapters[i].coversThroughEvent
  return (state.game.annals ?? []).filter((a) => a.events[0] > from && a.events[0] <= to)
}

/** Annal entries as Markdown, by year: what the story brief carries. */
export function annalsMarkdown(entries: AnnalEntry[], weight?: (a: AnnalEntry) => string): string {
  const out: string[] = []
  let year = ''
  for (const a of entries) {
    if (a.year !== year) {
      year = a.year
      out.push('', `### ${year || `Turn ${a.turn}`}`)
    }
    const links = [a.knownTo.length ? `known to ${a.knownTo.join(', ')}` : '', a.followsFrom.length ? `follows from ${a.followsFrom.join(', ')}` : ''].filter(Boolean).join('; ')
    out.push(`- \`${a.id}\` (events ${a.events.map((e) => `#${e}`).join(', ')})${weight ? ` [weight: ${weight(a)}]` : ''} **${a.place}.** ${a.text}${links ? ` _(${links})_` : ''}`)
  }
  return out.join('\n').trim()
}

/** What the story brief asks for (pass 2), before the chapter's reply shape. */
export function storyInstructions(through: number): string[] {
  return [
    'You are the chronicler of this world. **This is the second of two passes: the story.** The annals below (“The annals to tell”), written in the first pass, are your **only source** of what happened. Tell them as the next chapter of the chronicle, as the guide asks: the page from history, the political layer, a story for every empire, the people who decided. Don’t add events, change outcomes, places, names or numbers, or contradict the annals and their ledger; invent only what the annals leave open: the why (from the peoples’ identities and the rulers’ own notes below), the people, their words and doubts, the texture of places. There is no game record in this pass, and the chapter must never read as a game.',
    '',
    'The annals are **local stories**: each one already makes sense of what happened in one place among the peoples there. Your telling is **the broader view over them**: what the local stories add up to across the world and across the years, the processes and connections no single entry shows, and the people who decided. Link entries by their `followsFrom`, the ledger’s Threads and Links, and what each people knew (`knownTo`).',
    '',
    `**Weight sets length.** Each annal entry carries the engine’s weight: ${Object.values(WEIGHTS).join('; ')}. The fall of a kingdom, a new age or a capital lost gets real room, told slowly; small happenings shrink to a sentence. Never rush a great entry to make room for minor ones.`,
    '',
    '**How each story ends is rolled.** “How each story ends” below gives the closing move the engine rolled for each people’s story in this chapter; follow it, and record each one in the notebook’s “Closings” section (add the section if it is missing) as `- chapter N, <people>: <closing>`, so later chapters vary. “None” means no closing line at all.',
    '',
    `Anchor each scene to the events of the annals it tells (#N, as the annals give them). The chapter covers the same events as the annals: up to #${through}.`,
  ]
}

// ---------------------------------------------------------------- the reply

/** Event kinds where numbers of men belong (a battle, a fight against disorder). */
const SIZED_KINDS = new Set(['battle', 'conflicts', 'disorder', 'disorderRemoved'])
/** A count of men, ships or horses: "4,000 spearmen", "about 600 men", "forty ships". */
const COUNT = /\b(\d{1,3}(?:,\d{3})+|\d{2,6}|(?:a |one |two |three |four |five |six |seven |eight |nine |ten |twenty |forty |fifty |a hundred |hundreds of |thousands of )?(?:hundred|thousand))\s+(?:men|soldiers|warriors|spearmen|swordsmen|archers|bowmen|riders|horsemen|horses|cavalry|chariots|ships|galleys|sailors|foot|infantry)\b/gi

/**
 * Numbers where size isn't the story (Lior, 8 Dec 2026): counts of men in an
 * entry that tells no battle or disorder, and the same round figure (a
 * multiple of 500) told in three or more places. Problems, not errors: the
 * reply can still be stored.
 */
function numberProblems(entries: AnnalEntry[], state: GameState): string[] {
  const kinds = new Map(state.game.chronicle.map((e) => [e.seq, e.kind]))
  const out: string[] = []
  const round = new Map<number, number>()
  for (const a of entries) {
    const counts = [...a.text.matchAll(COUNT)].map((m) => m[0])
    if (counts.length && !a.events.some((e) => SIZED_KINDS.has(kinds.get(e) ?? ''))) out.push(`${a.id} gives numbers outside a battle (${counts.join('; ')}). Say what the force was and did instead.`)
    for (const m of a.text.matchAll(/\b\d{1,3}(?:,\d{3})+\b/g)) {
      const n = Number(m[0].replace(/,/g, ''))
      if (n >= 1000 && n % 500 === 0) round.set(n, (round.get(n) ?? 0) + 1)
    }
  }
  for (const a of entries) if (/\b(luck|lucky|unlucky|fortune)\b/i.test(a.text)) out.push(`${a.id} speaks of luck or fortune. Name the circumstance the battle sheet gives, or say nothing about it.`)
  const repeated = [...round].filter(([, c]) => c >= 3).map(([n]) => n.toLocaleString('en'))
  if (repeated.length) out.push(`The same round figures repeat (${repeated.join(', ')}). Give each force the number a chronicle would, judged from the people and the place.`)
  return out
}

/** Words that give the game away, outside link targets. Matched case-insensitively unless noted. */
const GAME_WORDS: [RegExp, string][] = [
  [/\bcounters?\b/i, 'counter'],
  [/\bcards?\b/i, 'card'],
  [/\bdrew an? \d\b/i, 'drew a number'],
  [/\bglory points?\b/i, 'glory points'],
  [/\b(progress )?level \d+\b/i, 'level'],
  [/\bage \d\b/i, 'age N'],
  [/\b(first|second|third|fourth|fifth) round\b|\bround \d\b/i, 'round'],
  [/\bturn \d+\b/i, 'turn N'],
  [/\bconflict disorder\b/i, 'conflict disorder'],
  [/\barea disorder\b/i, 'area disorder'],
  [/\bmodifiers?\b/i, 'modifier'],
  [/\bunits?\b/i, 'unit'],
  [/\bplayers?\b/i, 'player'],
  [/\b(Manoeuvre|Civilise|Destiny|Wild card|Start empire)\b/, 'an action name'],
  [/\b\d\d\.\d{3}\b/, 'a rule number'],
]

/** The game words in `text` (link targets aside). */
export function gameWords(text: string): string[] {
  const plain = text.replace(/\]\([a-z]+:[^)\s]*\)/g, ']')
  return GAME_WORDS.filter(([re]) => re.test(plain)).map(([, w]) => w)
}

export interface ParsedAnnals {
  entries: AnnalEntry[]
  ledger: string | null
  /** Can't be stored. */
  errors: string[]
  /** Stored anyway, but worth a fix. */
  problems: string[]
}

function jsonOf(reply: string): unknown {
  const block = /```(?:json)?[^\n]*\n([\s\S]*?)\n?```/.exec(reply)
  const body = block ? block[1] : reply.slice(reply.indexOf('{'), reply.lastIndexOf('}') + 1)
  return JSON.parse(body)
}

const str = (x: unknown, max: number) => (typeof x === 'string' ? x.trim().slice(0, max) : '')
const ids = (x: unknown) => [...new Set((Array.isArray(x) ? x : []).filter((v): v is string => typeof v === 'string').map((v) => v.trim()).filter((v) => /^[a-z]+:\S+$/.test(v)))]

/** A ledger line's key: its first `id` (a name, a contest), else the line itself. */
function ledgerKey(line: string): string {
  const id = /^-?\s*`([a-z]+:[^`\s]+)`/.exec(line.trim())
  return id ? id[1] : line.trim().replace(/^-\s*/, '')
}

/**
 * The ledger with a reply's changes: under each section's `### ` heading, a
 * line whose leading id is already there replaces it, any other new line is
 * added at the section's end, and an unknown section is added at the end.
 * Annal replies send only their changes, because rewriting the whole ledger
 * every round made a long game's replies too slow to finish.
 */
export function mergeLedger(ledger: string, changes: Record<string, unknown>): string {
  const lines = ledger.trimEnd().split('\n')
  for (const [section, raw] of Object.entries(changes)) {
    const add = (Array.isArray(raw) ? raw : typeof raw === 'string' ? raw.split('\n') : []).filter((x): x is string => typeof x === 'string' && x.trim() !== '').map((x) => (x.trim().startsWith('- ') ? x.trim() : `- ${x.trim()}`))
    if (!add.length) continue
    const name = section.replace(/^#+\s*/, '').trim().toLowerCase()
    let start = lines.findIndex((l) => /^#{2,3}\s/.test(l) && l.replace(/^#+\s*/, '').trim().toLowerCase() === name)
    if (start < 0) {
      lines.push('', `### ${section.replace(/^#+\s*/, '').trim()}`)
      start = lines.length - 1
    }
    let end = lines.findIndex((l, i) => i > start && /^#{2,3}\s/.test(l))
    if (end < 0) end = lines.length
    for (const line of add) {
      const key = ledgerKey(line)
      const at = lines.findIndex((l, i) => i > start && i < end && l.trim().startsWith('-') && ledgerKey(l) === key)
      if (at >= 0) lines[at] = line
      else {
        let last = end
        while (last - 1 > start && lines[last - 1].trim() === '') last--
        lines.splice(last, 0, line)
        end++
      }
    }
  }
  return lines.join('\n') + '\n'
}

/**
 * Read an annals reply for the stretch through `through`: its entries (each
 * with its id from its first event) and ledger, and what's wrong with it.
 * Errors block storing (a fix is asked for); a game word is an error too,
 * because the annals must read as history (Lior, 8 Dec 2026).
 */
export function parseAnnalsReply(reply: string, state: GameState, through: number, feed?: NarrativeFeed, only?: number[]): ParsedAnnals {
  let data: Record<string, unknown>
  try {
    const parsed = jsonOf(reply)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('not an object')
    data = parsed as Record<string, unknown>
  } catch (error) {
    return { entries: [], ledger: null, errors: [`The reply’s JSON doesn’t parse (${(error as Error).message}).`], problems: [] }
  }
  const errors: string[] = []
  const problems: string[] = []
  // The ledger comes as its changes by section (merged here, so the action still carries the whole ledger), or whole (older briefs and pastes).
  const ledger = (data.ledger && typeof data.ledger === 'object' && !Array.isArray(data.ledger) ? mergeLedger(annalsLedger(state), data.ledger as Record<string, unknown>) : str(data.ledger, MAX_LEDGER)).slice(0, MAX_LEDGER) || null
  if (!ledger) errors.push('The reply has no `ledger`.')
  // A brief for chosen events only (annalsBrief's `only`, the chronicle lab's slices) is checked against those events alone.
  const { tell, context } = only ? { tell: state.game.chronicle.filter((e) => only.includes(e.seq) && !UNTOLD_KINDS.has(e.kind)), context: [] as ChronicleEvent[] } : eventsToTell(state, through)
  const inStretch = new Map([...tell, ...context].map((e) => [e.seq, e]))
  const turnOf = (seq: number) => inStretch.get(seq)?.turn ?? state.game.turn
  const known = new Set(listEntities(state, (feed ?? { leaders: {} }).leaders as never).map((e) => e.id))
  const earlier = new Set((state.game.annals ?? []).map((a) => a.id))
  const raw = Array.isArray(data.entries) ? data.entries.slice(0, MAX_ANNAL_ENTRIES) : null
  if (!raw) errors.push('The reply has no `entries` list.')
  const entries: AnnalEntry[] = []
  const told = new Map<number, string>()
  const cues = arcCues(state, [...tell, ...context])
  const cueById = new Map(cues.map((c) => [c.id, c]))
  const arcsDone = new Set<string>()
  for (const [i, r] of (raw ?? []).entries()) {
    const o = (r ?? {}) as Record<string, unknown>
    // An arc entry (ambition, custom, result: chronicleArcs.ts): anchored to its event, telling none.
    if (typeof o.arc === 'string') {
      const cue = cueById.get(o.arc)
      const text = str(o.text, MAX_ANNAL_TEXT)
      if (!cue) {
        problems.push(`Entry ${i + 1} names an arc the engine didn't ask for (${o.arc}); dropped.`)
        continue
      }
      if (arcsDone.has(cue.id)) {
        errors.push(`${cue.id} is written twice.`)
        continue
      }
      arcsDone.add(cue.id)
      if (!text) errors.push(`${cue.id} has no text.`)
      const words = gameWords([text, str(o.place, 300)].join('\n'))
      if (words.length) errors.push(`${cue.id} uses the simulation’s labels: ${words.join(', ')}. Say it in the world’s words.`)
      const entities = [...new Set([cue.people, ...ids(o.entities)])]
      const unknown = entities.filter((x) => !entityExists(state, x, known, ledger))
      if (unknown.length) errors.push(`${cue.id} uses ids that are neither in play nor in the ledger: ${unknown.join(', ')}.`)
      entries.push({ id: cue.id, turn: cue.turn, events: [cue.event], year: str(o.year, 60), place: str(o.place, 300), text, entities, knownTo: [...new Set([cue.people, ...ids(o.knownTo).filter((x) => x.startsWith('empire:'))])], followsFrom: ids(o.followsFrom).filter((x) => x.startsWith('annal:')) })
      continue
    }
    const events = [...new Set((Array.isArray(o.events) ? o.events : []).map((x) => (typeof x === 'string' && /^#?\d+$/.test(x) ? Number(x.replace('#', '')) : x)).filter((x): x is number => typeof x === 'number' && Number.isInteger(x)))].sort((a, b) => a - b)
    const text = str(o.text, MAX_ANNAL_TEXT)
    const label = `Entry ${i + 1}`
    if (!events.length) {
      errors.push(`${label} names no events.`)
      continue
    }
    if (!text) errors.push(`${label} has no text.`)
    const outside = events.filter((e) => !inStretch.has(e))
    if (outside.length) errors.push(`${label} tells events outside this stretch: ${outside.map((e) => `#${e}`).join(', ')}.`)
    for (const e of events) {
      if (told.has(e)) errors.push(`Event #${e} is in two entries (${told.get(e)} and annal:${events[0]}).`)
      else told.set(e, `annal:${events[0]}`)
    }
    const id = `annal:${events[0]}`
    if (earlier.has(id)) errors.push(`${label} (${id}) is already in the annals.`)
    const words = gameWords([text, str(o.place, 300), str(o.year, 60)].join('\n'))
    if (words.length) errors.push(`${label} (${id}) uses the simulation’s labels: ${words.join(', ')}. Say it in the world’s words.`)
    const entities = ids(o.entities)
    const unknown = entities.filter((x) => !entityExists(state, x, known, ledger))
    if (unknown.length) errors.push(`${label} (${id}) uses ids that are neither in play nor in the ledger: ${unknown.join(', ')}.`)
    const knownTo = ids(o.knownTo).filter((x) => x.startsWith('empire:'))
    const followsFrom = ids(o.followsFrom).filter((x) => x.startsWith('annal:'))
    const serves = ids(o.serves).filter((x) => /^annal:\d+:ambition:/.test(x))
    entries.push({ id, turn: turnOf(events[0]), events, year: str(o.year, 60), place: str(o.place, 300), text, entities, knownTo, followsFrom, ...(serves.length ? { serves } : {}) })
  }
  const missingArcs = cues.filter((c) => !arcsDone.has(c.id))
  if (missingArcs.length) errors.push(`These arc entries are missing: ${missingArcs.map((c) => c.id).join(', ')}.`)
  const ours = new Set(entries.map((e) => e.id))
  for (const e of entries) {
    const bad = e.followsFrom.filter((f) => !earlier.has(f) && !ours.has(f))
    if (bad.length) problems.push(`${e.id} follows from entries that don’t exist (${bad.join(', ')}); those links were dropped.`)
    e.followsFrom = e.followsFrom.filter((f) => earlier.has(f) || ours.has(f))
    if (e.serves) {
      const lost = e.serves.filter((f) => !earlier.has(f) && !ours.has(f))
      if (lost.length) problems.push(`${e.id} serves ambitions that aren't in the annals (${lost.join(', ')}); dropped.`)
      e.serves = e.serves.filter((f) => earlier.has(f) || ours.has(f))
      if (!e.serves.length) delete e.serves
    }
    if (!e.year) problems.push(`${e.id} has no year.`)
  }
  const missing = tell.filter((e) => !told.has(e.seq))
  if (missing.length) errors.push(`These events are told in no entry: ${missing.map((e) => `#${e.seq}`).join(', ')}.`)
  problems.push(...numberProblems(entries, state))
  if (ledger && gameWords(ledger).some((w) => w !== 'card')) problems.push('The ledger uses the simulation’s labels (fine for its Translations, but keep the rest in the world’s words).')
  return { entries: entries.sort((a, b) => a.events[0] - b.events[0] || Number(a.id.includes(':', 7)) - Number(b.id.includes(':', 7))), ledger, errors, problems }
}

/** An annals reply as a CHRONICLE_ANNALS action, or why it can't be one. */
export function annalsAction(reply: string, state: GameState, through: number, playerId: string, feed?: NarrativeFeed, auto = false, only?: number[]): { ok: true; action: GameAction; parsed: ParsedAnnals } | { ok: false; error: string; parsed: ParsedAnnals } {
  const parsed = parseAnnalsReply(reply, state, through, feed, only)
  if (parsed.errors.length) return { ok: false, error: parsed.errors.join(' '), parsed }
  return { ok: true, parsed, action: { type: 'CHRONICLE_ANNALS', playerId, entries: parsed.entries, coversThroughEvent: through, ...(parsed.ledger ? { ledger: parsed.ledger } : {}), ...(auto ? { auto: true } : {}) } }
}

/** A message asking Claude to fix its annals reply. */
export function annalsFixRequest(parsed: ParsedAnnals): string {
  if (!parsed.errors.length) return ''
  return ['Your annals can’t be kept yet:', ...parsed.errors.map((e) => `- ${e}`), '', 'Send the whole reply again, fixed, as one JSON object in the same shape, with nothing before or after it.'].join('\n')
}

// ---------------------------------------------------------------- backfill: arc entries for turns already written

/**
 * The arc entries (chronicleArcs.ts) the written annals lack: a game whose
 * annals were written before ambitions, customs and results were asked for
 * (Lior, 9 Dec 2026: "do the annals need to be regenerated?"). They are added
 * beside the annals, which stay as they are; the reply may also tie written
 * deeds to the ambitions they served.
 */
export function missingArcs(state: GameState) {
  const written = annalsThrough(state)
  const have = new Set((state.game.annals ?? []).map((a) => a.id))
  return arcCues(state, state.game.chronicle.filter((e) => e.seq <= written)).filter((c) => !have.has(c.id))
}

const ARCS_BACKFILL_SHAPE = `\`\`\`json
{
  "entries": [
    { "arc": "annal:9:ambition:e14", "year": "c. 1790 BC", "place": "Babil", "text": "...", "entities": ["empire:e14", "char:<a person the annals name>"], "knownTo": ["empire:e14"], "followsFrom": ["annal:9"] }
  ],
  "serves": [{ "entry": "annal:19", "ambition": "annal:9:ambition:e14" }]
}
\`\`\``

/** The brief for the missing arc entries: the guide, the ledger, the annals written so far, and the cues. Null when none are missing. */
export function arcsBackfillBrief(state: GameState): { prompt: string; through: number } | null {
  const cues = missingArcs(state)
  if (!cues.length) return null
  const g = state.game
  const out = ['# 7 Ages — ambitions, customs and results for the annals already written', '']
  out.push('The annals below are written and fixed: don’t change them. Write only the arc entries listed at the end, each from its cue, fitted to the annals (their years, places, rulers and names from the ledger), and tie written entries whose deeds plainly served an ambition to it in `serves`.', '')
  out.push(ARCS_GUIDE, '')
  out.push('## How to reply', '', 'One JSON object in exactly this shape, in a ```json block, and nothing else:', '', ARCS_BACKFILL_SHAPE, '')
  out.push('# The ledger', '', annalsLedger(state).trimEnd(), '')
  out.push('# The annals so far', '')
  for (const a of g.annals ?? []) out.push(`- \`${a.id}\` ${a.year}, ${a.place}: ${a.text}`)
  out.push('')
  const ambitions = ambitionsByPeople(g.annals ?? [])
  const name = (ref: string) => g.empires[ref.slice(7)]?.name ?? g.fallen.find((e) => `empire:${e.id}` === ref)?.name ?? ref
  out.push('# Ambitions, customs and results to write', '')
  if (ambitions.size) out.push('Ambitions already in the annals: ' + [...ambitions].map(([p, id]) => `the ${name(p)} \`${id}\``).join('; ') + '.', '')
  for (const c of cues) out.push(`- \`${c.id}\` (${c.kind}, the ${c.name}, period ${c.turn}): ${c.lines.join('; ') || 'nothing reached or lost'}`)
  return { prompt: out.join('\n'), through: annalsThrough(state) }
}

export interface ParsedArcs {
  entries: AnnalEntry[]
  serves: { entry: string; ambition: string }[]
  errors: string[]
  problems: string[]
}

/** A backfill reply, checked: every missing arc written once, no game words, known ids; serves only between existing entries and ambitions. */
export function parseArcsReply(reply: string, state: GameState): ParsedArcs {
  let data: Record<string, unknown>
  try {
    const parsed = jsonOf(reply)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('not an object')
    data = parsed as Record<string, unknown>
  } catch (error) {
    return { entries: [], serves: [], errors: [`The reply’s JSON doesn’t parse (${(error as Error).message}).`], problems: [] }
  }
  const errors: string[] = []
  const problems: string[] = []
  const cues = new Map(missingArcs(state).map((c) => [c.id, c]))
  const ledger = annalsLedger(state)
  const known = new Set(listEntities(state).map((e) => e.id))
  const have = new Set((state.game.annals ?? []).map((a) => a.id))
  const entries: AnnalEntry[] = []
  for (const r of Array.isArray(data.entries) ? data.entries.slice(0, MAX_ANNAL_ENTRIES) : []) {
    const o = (r ?? {}) as Record<string, unknown>
    const cue = typeof o.arc === 'string' ? cues.get(o.arc) : undefined
    if (!cue) {
      problems.push(`An entry names an arc that isn't missing (${String(o.arc)}); dropped.`)
      continue
    }
    if (entries.some((e) => e.id === cue.id)) {
      errors.push(`${cue.id} is written twice.`)
      continue
    }
    const text = str(o.text, MAX_ANNAL_TEXT)
    if (!text) errors.push(`${cue.id} has no text.`)
    const words = gameWords([text, str(o.place, 300)].join('\n'))
    if (words.length) errors.push(`${cue.id} uses the simulation’s labels: ${words.join(', ')}. Say it in the world’s words.`)
    const entities = [...new Set([cue.people, ...ids(o.entities)])]
    const unknown = entities.filter((x) => !entityExists(state, x, known, ledger))
    if (unknown.length) errors.push(`${cue.id} uses ids that are neither in play nor in the ledger: ${unknown.join(', ')}.`)
    const followsFrom = ids(o.followsFrom).filter((x) => have.has(x) || cues.has(x))
    entries.push({ id: cue.id, turn: cue.turn, events: [cue.event], year: str(o.year, 60), place: str(o.place, 300), text, entities, knownTo: [...new Set([cue.people, ...ids(o.knownTo).filter((x) => x.startsWith('empire:'))])], followsFrom })
  }
  const missing = [...cues.keys()].filter((id) => !entries.some((e) => e.id === id))
  if (missing.length) errors.push(`These arc entries are missing: ${missing.join(', ')}.`)
  const ambitions = new Set([...[...have].filter((x) => /^annal:\d+:ambition:/.test(x)), ...entries.filter((e) => e.id.includes(':ambition:')).map((e) => e.id)])
  const serves: { entry: string; ambition: string }[] = []
  for (const s of Array.isArray(data.serves) ? data.serves.slice(0, 400) : []) {
    const o = (s ?? {}) as Record<string, unknown>
    const entry = str(o.entry, 120)
    const ambition = str(o.ambition, 120)
    if (have.has(entry) && !/:(ambition|custom|result):/.test(entry) && ambitions.has(ambition)) serves.push({ entry, ambition })
    else problems.push(`A serves link (${entry} → ${ambition}) isn't between a written deed and an ambition; dropped.`)
  }
  return { entries, serves, errors, problems }
}

/** A backfill reply as a CHRONICLE_ARCS action, or why it can't be one. */
export function arcsAction(reply: string, state: GameState, playerId: string, auto = false): { ok: true; action: GameAction; parsed: ParsedArcs } | { ok: false; error: string; parsed: ParsedArcs } {
  const parsed = parseArcsReply(reply, state)
  if (parsed.errors.length) return { ok: false, error: parsed.errors.join(' '), parsed }
  return { ok: true, parsed, action: { type: 'CHRONICLE_ARCS', playerId, entries: parsed.entries, serves: parsed.serves, ...(auto ? { auto: true } : {}) } }
}
