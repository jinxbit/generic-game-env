// The annals: the first of the chronicle's two passes (Lior, 8 Dec 2026).
//
// The game record is a game log; the annals are that log with the game taken
// out. One small request after each round turns the round's record into plain
// dated entries, dry and factual, that someone who has never seen the game
// can read as history: counters become numbers of men, a battle card becomes
// a circumstance the engine picks (chronicleBattleSheet.ts), a round becomes
// a bout of fighting of the annals' chosen length, area disorder becomes a revolt or plundered villages,
// card names become what fits the people and the place. Nothing in them
// explains why (that is the historian's pass, which reads the annals with the
// empires' identities and the players' notes); a player's own note may state
// an intention, with its source.
//
// Each entry tells one or more chronicle events, has an id (`annal:<seq of
// its first event>`), a year and a place, the ids it is about (game ids and
// names the annals minted), the empires that would know of it ("known to")
// and the earlier entries it follows from. What the annals fix once (the
// calendar, each empire's scale, every name, what each card became) goes in
// their ledger, which every later pass reads, so the facts never drift.
//
// The brief (`annalsBrief`) carries the instructions and glossary, the ledger,
// the last turn's entries, and the round's record (headline events, battles
// round by round, the full record, notes and moves taken back, reach); no
// identities and no chapters. The reply (`parseAnnalsReply`) is JSON, checked
// before it is stored: every event that needs telling is told, no game words,
// valid ids. The CHRONICLE_ANNALS action keeps it (rules.ts).
//
// Pure — no React, no I/O; part of the rules graph through chronicleAI.ts.

import { listEntities, entityExists } from './chronicleEntities.ts'
import { feedNames, narrativeFeed, recordsForViewer, recordsSince, renderFeedJsonl, type FeedRecord, type NarrativeFeed } from './chronicleFeed.ts'
import { renderBattleSheet } from './chronicleBattleSheet.ts'
import { RECORD_TO_ANNALS } from './chronicleGuide.ts'
import { relevantEntries } from './chronicleRelevance.ts'
import { FEED_GUIDE, worldPackEntries } from './chronicleWorldPack.ts'
import type { GameState } from './rules.ts'
import type { AnnalEntry, ChronicleEvent, GameAction } from './types.ts'

/** Chronicle events that need no entry of their own: the table's own business, and the harvest's scoring. */
export const UNTOLD_KINDS = new Set(['firstPlayer', 'colour', 'turn', 'action', 'harvest', 'markers', 'destiny', 'destinyDiscard', 'draft', 'bid', 'flip', 'cadenceChoice', 'subdeck', 'enhancedDiscard'])

/** At most this many entries per stored pass, and this long each. */
export const MAX_ANNAL_ENTRIES = 400
export const MAX_ANNAL_TEXT = 4000
export const MAX_LEDGER = 60000

export const ANNALS_LEDGER_TEMPLATE = `### Calendar
_The rough year of each turn (turn 3: c. 1780 BC), always moving forward._

### Scale
_For each people, once it first fights: how large its hosts are (an island raiding state: a few hundred men in a few dozen ships; a river empire: tens of thousands), so later battles stay consistent._

### Names
_Every place, site, person, group and thing the annals named, with its id and where it is: \`char:tell-hadid\` Tell Hadid, a ford on the upper river (Assyria). Named battles and events as \`event:<slug>\`._

### Translations
_What each card, artefact, leader kind and empire's arrival became in the world (the Great Pyramid among the Babylonians: the great ziggurat of Babylon)._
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

export const ANNALS_GUIDE = `## Your task

You write the **annals** of this world: the dry, dated record of what happened, turned from the game's record into history. Another writer, later, reads only your annals to tell the history with its causes and its people; what you leave out is lost to them, and what you invent binds them. So be complete, concrete and exact.

${RECORD_TO_ANNALS}

## The register

- **A chronicler's list.** Who, where, when, how many, what happened, what followed. Past tense, plain sentences, one entry per happening. No speeches, no scenes, no praise or blame, no metaphors.
- **No why.** Don't explain motives or causes beyond what the record shows (a march led to a battle; a battle left the province in revolt). Leave the why to the historian. The one exception: a ruler's own note (the brief's "Rulers' notes") may give an intention or a reason; state it as theirs, with its source ("by the king's own account, he meant to found a city there").
- **Concrete where the record is exact.** In a battle: how many men each side brought and lost (in proportion, judged from the people), how the fighting went, who held the field. Elsewhere: what was done, by whom, where. Never vaguer than the record.
- **Name what has no name.** Give every battle a name (from its site), every site, town and commander a name that fits the people and the place, and register each in the ledger with its id. Reuse names from the ledger; never rename.
- **Players are never named, and the game's words never appear** (see the list above). Rulers and commanders are named people: the game's leaders by their names, others by a name you give them in the ledger.
- **Translate cards and artefacts.** A card's or artefact's name stays in the game; the annals say what it became among that people in that place (an artefact "Great Pyramid" among the Babylonians becomes a great temple-tower of Babylon). Register each translation in the ledger.
- **Dates as rough years** ("c. 1790 BC"), from the ledger's calendar; give each new turn its year there. Never turns or seasons.

## The glossary

**Numbers only where size is the story.** Give numbers of men, ships or horses only in a battle (what each side brought, committed and lost), a fight against revolt or disorder, or a stark contrast (a small band against a great host). Everywhere else (a people rising, a city founded, a stronghold built, a garrison moved, forces raised) give **no numbers**: say what kind of force it was and what it did (ships and crews, a garrison, a host of foot and archers, chariots), or use words that keep the proportions ("the largest army the island had seen", "a small garrison", "most of their strength"). Not "they raised about 4,000 spearmen and 2,000 archers", but "they manned ships and walled a harbour at Alasiya, and the walls and the crews took all they had".

**Size from the people and the place, not from a table.** When a battle needs numbers, judge what is plausible for that people, its age and its land: an island raiding state fields hundreds of men in a few dozen ships; a river empire can field tens of thousands; horse peoples count riders, sea peoples ships. Within a battle the board's proportions hold (twice the forces is about twice the men, and losses follow the record); only the absolute size is yours to judge. A stronger or darker counter is better armed or trained, not more numerous. Record each people's size in the ledger's Scale the first time it fights, and keep to it.

**No identical round figures.** Give the numbers a chronicle would give ("some 600 men", "forty ships", "near nine thousand"), never the same round figure for every force of a people or every people of an age. Repeated round thousands are the game showing through.

**A battle** is told from its sheet under "Battles, as the annals tell them", never from the game record's numbers. Say who came against whom, with what kind of forces and in what proportion, who led them, how the fighting went (the sheet's bouts: a first clash, a renewed assault, a last stand), what each side threw in and what it held back, the circumstances the sheet names, who prevailed and how narrowly, what decided it, what each side lost, who held the field, and what came of it.
- **A bout is not a day.** Judge how long the fighting took from the place and the forces: an afternoon's clash, days of fighting, a siege of weeks, a season's campaign. Never "each day" by default.
- **Circumstances are given, not invented.** Where the sheet names one (fever in the camp, a river in flood, fog hiding a flanking column), it is what happened, outside the commander's control: tell it once, fitted to the people, the place and the season, and keep it in every later telling. Where the sheet names none, say nothing about fortune: never "luck", "fortune favoured", or "neither side had any notable luck".
- **What a side threw in is its commander's decision,** taken knowing the circumstances: state it ("the Kushites threw in their whole army").
- **Losses are never none.** The sheet's words are the minimum: a side with "light losses" still buried its dead. Give numbers of the dead only in proportion to the forces you gave.

**Bonuses** are the ground and the works: the defender's terrain (hills, marsh, forest, desert), a fort (walls, a stronghold), a city (its walls and people), a river (crossing under the enemy's arrows), an invasion (landing from the sea), being an age ahead (better weapons and organisation), elites (a veteran guard). An army that has committed everything and begins again (conflict disorder) is spent and regrouping.

**Area disorder** is a province out of anyone's hand. After fighting: villages plundered, fields burned, officials fled. Otherwise as its cause says (revolt, religion, an event). If a ruler's note names it (a revolution, a famine), that is what it was. While it lasts the province pays no tribute, sends no men and can't be built up; say so the first time. When order is restored, say how and at what cost (forces lost doing it are men killed putting it down).

**Everything else:** a people that rises was already there and now organises into a state (where and how many under arms); one that falls collapses; a leader who rises is a named person who comes to prominence (name them; their kind says what they are: a general, a builder, a scholar and traveller, a priest); a city founded or grown is a town founded or a city enlarged (name it); a new age is new learning and techniques; trade is merchants and goods; a power or special is what that people did. Tell what the record shows; texture that fits it is allowed, contradicting it never.

## Known to, and follows from

- **knownTo:** the empires that took part, plus the empires that could reach them as the turn began (the brief's "Reach"). Others would not know of it.
- **followsFrom:** the earlier entries (\`annal:\` ids, earlier or in this reply) the record shows it follows from: a battle from the march into the area, a revolt from the battle, order restored from the revolt, a city from the conquest of its land. Only what the record shows (the same area, the same empires, a direct consequence); never a guessed motive.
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
      "followsFrom": ["annal:19"]
    }
  ],
  "ledger": "The whole updated ledger (Markdown), not only the changes."
}
\`\`\``

/** The ids an entry may use, for the brief. */
function idsInPlay(state: GameState, feed: NarrativeFeed): string[] {
  return listEntities(state, feed.leaders)
    .filter((x) => x.kind === 'empire' || x.kind === 'leader')
    .map((e) => `- \`${e.id}\` ${e.name}${e.note ? ` (${e.note})` : ''}`)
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
    if (lines.length) out.push(`- Turn ${r.turn}:`, ...lines)
  }
  return out
}

export interface AnnalsBriefExtras {
  feed?: NarrativeFeed
  /** Stop at this event (annalsEnd); the next untold turn by default. */
  through?: number
}

/**
 * The annals brief for the next untold stretch (one round), or null when the
 * annals are up to date. Deterministic: the same state gives the same text.
 */
export function annalsBrief(state: GameState, extras: AnnalsBriefExtras = {}): { prompt: string; through: number } | null {
  const through = extras.through ?? annalsEnd(state)
  if (through === null || through <= annalsThrough(state)) return null
  const g = state.game
  const feed = extras.feed ?? narrativeFeed(state)
  const { tell, context } = eventsToTell(state, through)
  const endTurn = g.chronicle.find((e) => e.seq === through)?.turn ?? g.turn
  const startTurn = tell[0]?.turn ?? context[0]?.turn ?? endTurn
  const records = feed.problem && !feed.records.length ? [] : recordsForViewer(recordsSince(feed, annalsThrough(state)), null, true).filter((r) => r.turn <= endTurn)
  const names = feedNames(state, feed)
  const empireName = (id: string) => g.empires[id]?.name ?? g.fallen.find((e) => e.id === id)?.name ?? feed.empireNames[id] ?? id
  const out: string[] = []
  out.push(`# 7 Ages — annals brief (turn ${startTurn === endTurn ? endTurn : `${startTurn} to ${endTurn}`})`)
  out.push('')
  out.push(ANNALS_GUIDE.trimEnd())
  out.push('')
  out.push('## How to reply')
  out.push('')
  out.push('Reply with one JSON object in exactly this shape, in a ```json block, and nothing else:')
  out.push('')
  out.push(REPLY_SHAPE)
  out.push('')
  out.push(`- Every event under "Events to tell" (#N) is in the \`events\` of exactly one entry. Closely linked events may share an entry (a march and the battle it led to; a battle and the revolt after it); an entry's id will be \`annal:\` and its first event's number. Events under "Context only" need no entry. What the record shows without an event of its own (forces raised, marches, losses, money) goes into the entry it belongs with: a people's rise with the army it raised, a battle with the march that led to it.`)
  out.push('- `entities`: the game ids it is about (`empire:`, `leader:`, `area:`) and the names you minted (`char:<slug>` for a person, place, group or thing; `event:<slug>` for a named battle or event), each minted id registered in the ledger with its name and where it is. `knownTo`: `empire:` ids. `followsFrom`: `annal:` ids.')
  out.push('- `ledger`: the **whole** ledger, updated (it replaces the old one): the year of each new turn, any new scale, every new name and translation.')
  out.push('- The game checks the reply before keeping it (every event told, no game words, known ids) and asks once for a fix.')
  out.push('')
  out.push(FEED_GUIDE.trimEnd())
  out.push('')
  out.push('# Reference')
  out.push('')
  out.push('_The cards, areas, units and artefacts this stretch touches. Card and artefact names are the game’s: translate them._')
  out.push('')
  out.push(worldPackEntries(state, relevantEntries(state, feed, through).filter((id) => id !== 'guide')))
  out.push('')
  out.push('# The annals so far')
  out.push('')
  out.push('## The ledger')
  out.push(annalsLedger(state).trimEnd())
  out.push('')
  const annals = g.annals ?? []
  const lastTurn = annals.at(-1)?.turn
  const recent = annals.filter((a) => a.turn === lastTurn)
  if (!annals.length) out.push('_No annals yet: these are the first._')
  else {
    out.push(`## The last turn’s entries (${recent.length} of ${annals.length} so far)`)
    for (const a of recent) out.push(`- \`${a.id}\` ${a.year}, ${a.place}: ${a.text}`)
  }
  out.push('')
  out.push(`# This stretch: events after #${annalsThrough(state)} through #${through}`)
  out.push('')
  if (startTurn !== endTurn) {
    out.push(`_Every unwritten turn at once, turns ${startTurn} to ${endTurn}: tell them in order, each turn in its own year (add each to the ledger’s calendar), and every event below in exactly one entry._`)
    out.push('')
  }
  out.push('## Events to tell')
  if (!tell.length) out.push('_None: only context below. Reply with an empty `entries` list and the ledger (with this turn’s year)._')
  for (const e of tell) out.push(`- #${e.seq} (turn ${e.turn}, ${e.when}, ${e.kind}) ${e.kind === 'battle' ? e.text.replace(/\s*\(losses \d+ and \d+\)/, ' (see its sheet below)') : e.text}`)
  out.push('')
  if (context.length) {
    out.push('## Context only (no entry needed)')
    for (const e of context) out.push(`- #${e.seq} (turn ${e.turn}) ${e.text}`)
    out.push('')
  }
  const battles = records.filter((r) => !r.takenBack).flatMap((r) => r.battles ?? [])
  if (battles.length) {
    out.push('## Battles, as the annals tell them')
    out.push('_Each battle as the engine gives it to the annals: forces in proportion, the bouts, what each side threw in, the circumstances outside the commanders’ control (only where there were any), the result and the losses. Tell battles from these, never from numbers in the record below._')
    for (const b of battles) out.push(...renderBattleSheet(b, names, state.gameId))
    out.push('')
  }
  const reach = reachLines(records, empireName)
  if (reach.length) {
    out.push('## Reach (for knownTo)')
    out.push(...reach)
    out.push('')
  }
  const notes = g.journal.filter((n) => n.turn >= startTurn && n.turn <= endTurn)
  if (notes.length) {
    out.push('## Rulers’ notes (sources for stated intentions)')
    const who = (p: string) => state.players.find((x) => x.id === p)?.displayName ?? p
    for (const n of notes) out.push(`- ${n.empireId ? `the ${empireName(n.empireId)}’s ruler` : `the ruler of ${who(n.author)}’s peoples`}${n.private ? ' [private]' : ''}, turn ${n.turn}: ${n.text}`)
    out.push('')
  }
  out.push('## The full record of this stretch')
  if (feed.problem) out.push(`_The record is incomplete here: ${feed.problem}_`)
  if (records.length) {
    out.push('```jsonl')
    // Battles go in as sheets above: the record's own battle detail (cards, strengths, counters lost) stays out of the annals.
    out.push(renderFeedJsonl(records.map(({ battles: _b, ...r }) => (void _b, r))))
    out.push('```')
  }
  out.push('')
  out.push('## Ids in play')
  out.push(...idsInPlay(state, feed))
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
export function annalsMarkdown(entries: AnnalEntry[]): string {
  const out: string[] = []
  let year = ''
  for (const a of entries) {
    if (a.year !== year) {
      year = a.year
      out.push('', `### ${year || `Turn ${a.turn}`}`)
    }
    const links = [a.knownTo.length ? `known to ${a.knownTo.join(', ')}` : '', a.followsFrom.length ? `follows from ${a.followsFrom.join(', ')}` : ''].filter(Boolean).join('; ')
    out.push(`- \`${a.id}\` (events ${a.events.map((e) => `#${e}`).join(', ')}) **${a.place}.** ${a.text}${links ? ` _(${links})_` : ''}`)
  }
  return out.join('\n').trim()
}

/** What the story brief asks for (pass 2), before the chapter's reply shape. */
export function storyInstructions(through: number): string[] {
  return [
    'You are the chronicler of this world. **This is the second of two passes: the story.** The annals below (“The annals to tell”), written in the first pass, are your **only source** of what happened. Tell them as the next chapter of the chronicle, as the guide asks: the page from history, the political layer, a story for every empire, the people who decided. Don’t add events, change outcomes, places, names or numbers, or contradict the annals and their ledger; invent only what the annals leave open: the why (from the peoples’ identities and the rulers’ own notes below), the people, their words and doubts, the texture of places. There is no game record in this pass, and the chapter must never read as a game.',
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

/**
 * Read an annals reply for the stretch through `through`: its entries (each
 * with its id from its first event) and ledger, and what's wrong with it.
 * Errors block storing (a fix is asked for); a game word is an error too,
 * because the annals must read as history (Lior, 8 Dec 2026).
 */
export function parseAnnalsReply(reply: string, state: GameState, through: number, feed?: NarrativeFeed): ParsedAnnals {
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
  const ledger = str(data.ledger, MAX_LEDGER) || null
  if (!ledger) errors.push('The reply has no `ledger`.')
  const { tell, context } = eventsToTell(state, through)
  const inStretch = new Map([...tell, ...context].map((e) => [e.seq, e]))
  const turnOf = (seq: number) => inStretch.get(seq)?.turn ?? state.game.turn
  const known = new Set(listEntities(state, (feed ?? { leaders: {} }).leaders as never).map((e) => e.id))
  const earlier = new Set((state.game.annals ?? []).map((a) => a.id))
  const raw = Array.isArray(data.entries) ? data.entries.slice(0, MAX_ANNAL_ENTRIES) : null
  if (!raw) errors.push('The reply has no `entries` list.')
  const entries: AnnalEntry[] = []
  const told = new Map<number, string>()
  for (const [i, r] of (raw ?? []).entries()) {
    const o = (r ?? {}) as Record<string, unknown>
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
    if (words.length) errors.push(`${label} (${id}) reads as a game: ${words.join(', ')}. Say it as history.`)
    const entities = ids(o.entities)
    const unknown = entities.filter((x) => !entityExists(state, x, known, ledger))
    if (unknown.length) errors.push(`${label} (${id}) uses ids that are neither in play nor in the ledger: ${unknown.join(', ')}.`)
    const knownTo = ids(o.knownTo).filter((x) => x.startsWith('empire:'))
    const followsFrom = ids(o.followsFrom).filter((x) => x.startsWith('annal:'))
    entries.push({ id, turn: turnOf(events[0]), events, year: str(o.year, 60), place: str(o.place, 300), text, entities, knownTo, followsFrom })
  }
  const ours = new Set(entries.map((e) => e.id))
  for (const e of entries) {
    const bad = e.followsFrom.filter((f) => !earlier.has(f) && !ours.has(f))
    if (bad.length) problems.push(`${e.id} follows from entries that don’t exist (${bad.join(', ')}); those links were dropped.`)
    e.followsFrom = e.followsFrom.filter((f) => earlier.has(f) || ours.has(f))
    if (!e.year) problems.push(`${e.id} has no year.`)
  }
  const missing = tell.filter((e) => !told.has(e.seq))
  if (missing.length) errors.push(`These events are told in no entry: ${missing.map((e) => `#${e.seq}`).join(', ')}.`)
  problems.push(...numberProblems(entries, state))
  if (ledger && gameWords(ledger).some((w) => w !== 'card')) problems.push('The ledger uses game words (fine for its Translations, but keep the rest as history).')
  return { entries: entries.sort((a, b) => a.events[0] - b.events[0]), ledger, errors, problems }
}

/** An annals reply as a CHRONICLE_ANNALS action, or why it can't be one. */
export function annalsAction(reply: string, state: GameState, through: number, playerId: string, feed?: NarrativeFeed, auto = false): { ok: true; action: GameAction; parsed: ParsedAnnals } | { ok: false; error: string; parsed: ParsedAnnals } {
  const parsed = parseAnnalsReply(reply, state, through, feed)
  if (parsed.errors.length) return { ok: false, error: parsed.errors.join(' '), parsed }
  return { ok: true, parsed, action: { type: 'CHRONICLE_ANNALS', playerId, entries: parsed.entries, coversThroughEvent: through, ...(parsed.ledger ? { ledger: parsed.ledger } : {}), ...(auto ? { auto: true } : {}) } }
}

/** A message asking Claude to fix its annals reply. */
export function annalsFixRequest(parsed: ParsedAnnals): string {
  if (!parsed.errors.length) return ''
  return ['Your annals can’t be kept yet:', ...parsed.errors.map((e) => `- ${e}`), '', 'Send the whole reply again, fixed, as one JSON object in the same shape, with nothing before or after it.'].join('\n')
}
