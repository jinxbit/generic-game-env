// Claude and the chronicle, through the platform's `chronicle-ai` Edge
// Function and the deployment's API key (GameDefinition.chronicleAI). Lior,
// 8 Dec 2026: a chapter after every full round, a "Clear all", questions to
// the chronicler, "Tell it as one story" written by Claude, and a wiki whose
// articles Claude writes as they are browsed.
//
// Two halves, both pure:
// - the requests (`chapterRequest`, `askRequest`, `retellRequest`,
//   `articleRequest`), built in the browser from the state and narrative feed
//   the view already holds — building them on the server would mean
//   replaying the whole game there, far past an Edge Function's CPU limit;
// - `chronicleAI` (in the rules entry, run by the server): when a chapter is
//   due, what a redacted viewer's prompt lacks (other players' private notes),
//   and how each reply is kept — a CHRONICLE, CHRONICLE_RETELLING or
//   CHRONICLE_ARTICLE action, or nothing for an answer that is only shown;
//   and the annals (`annalsRequest`, chronicleAnnals.ts), the first of the
//   chronicle's two passes, kept by CHRONICLE_ANNALS.
//
// Never part of the rules: nothing here changes what a move does.

import type { ChronicleAI, ChronicleAIEffort, ChronicleTool, ChronicleToolResult } from '@game-platform/sdk'
import { chronicleExport, storyExport, type ChatLine } from './chronicle.ts'
import { planOccasion } from './notePlan.ts'
import type { NarrativeFeed } from './chronicleFeed.ts'
import { annalsAction, annalsBrief, annalsFixRequest, annalsLedger, annalsThrough, arcsAction, arcsBackfillBrief, storyAnnals } from './chronicleAnnals.ts'
import { toldFixRequest, toldProblems } from './chronicleFrame.ts'
import { grudgeProblems, grudgesFed } from './chronicleGrudges.ts'
import { CHRONICLE_GUIDE } from './chronicleGuide.ts'
import { podcastAction, podcastBrief, podcastPick, podcastText } from './chroniclePodcast.ts'
import { narratorLabel, STORY_STYLES, STORY_VANTAGES, storyAction, storyBrief, storyEvents, storyPeople, storyPick, storyRoll, storyText, styleById, type StorySetup } from './chronicleStories.ts'
import { annalSubjects, annalsAbout, annalsAboutSection, critiqueBrief, empireAnnalsMarkdown, parseCritiqueReply, parseSourcesReply, nextPass, passMeta, questionBrief, questionPoint, sourceLayer, sourcesBrief, sourcesGraph, subjectKind, subjectName, subjectRef, worldGraph, type ParsedSources } from './chronicleSources.ts'
import { annalRecords, recordLines, RECORDS_GUIDE } from './chronicleRecords.ts'
import { identityLine, peopleIdentities } from './chronicleIdentities.ts'
import { allSegments, appearsWith, entityDirectory, eventsOfEntity, notebookLines, segmentsByEntity } from './chronicleIndex.ts'
import { parseChronicleReply } from './chronicleReply.ts'
import { packEntryOf, parseRetellingReply, retellingBrief, retellingStatus } from './chronicleRetelling.ts'
import { worldPackEntries } from './chronicleWorldPack.ts'
import type { GameState } from './rules.ts'
import type { AnnalCritiquePoint, ChronicleArticle, GameAction } from './types.ts'

/** One request to Claude, as PlatformSlots.askClaude takes it. */
export interface AIRequest {
  kind: 'chapter' | 'ask' | 'retell' | 'article' | 'annals' | 'frame' | 'arcs' | 'critique' | 'sources' | 'question' | 'podcast' | 'shortStory'
  system: string
  prompt: string
  context?: unknown
  effort?: ChronicleAIEffort
  maxTokens?: number
  /** The model (chronicleClaude.ts: the table's settings for this kind); left out, the deployment's. */
  model?: string
  background?: boolean
  /** Through the Message Batches API (chronicleClaude.ts). */
  batch?: boolean
}

/**
 * The one switch for narrative Claude writes without a click (Lior, 11 Dec
 * 2026: "For now, remove automations of narrative generation"). Off, no view
 * asks Claude for anything on its own: no annals when a round ends, no
 * chained backlog after annals arrive, no empire sources after annals or
 * sources arrive (autoChapter.ts), no wiki article for an entry just opened
 * (WikiWindow.tsx). Every button still asks (write the next round, write all
 * missing annals, reinforce, rewrite, ask, podcast, story), every Copy prompt
 * still copies, and the connector is untouched. Flip to true to bring the
 * automatic chronicle back; the room option `autoChronicle` and the table's
 * "Reinforce empires' annals" setting then decide again.
 */
export const AUTOMATIC_NARRATIVE = false

/** Does the room's own option ask for the automatic chronicle? Rooms from before the option read as on. */
export function autoChronicleOption(state: GameState): boolean {
  return state.options.autoChronicle !== false
}

/** Is the automatic chronicle on in this game: the switch above, then the room's option. */
export function autoChronicleOn(state: GameState): boolean {
  return AUTOMATIC_NARRATIVE && autoChronicleOption(state)
}

/**
 * Are empires' annals reinforced with sources after each round (Lior, 9 Dec
 * 2026: "Empire stories are created by default. People and locations can be
 * drilled into.")? On with the automatic chronicle, unless the table switched
 * it off (CHRONICLE_SETTINGS autoSources).
 */
export function autoSourcesOn(state: GameState): boolean {
  return autoChronicleOn(state) && !state.game.annalSourcesAutoOff
}

/** Did a full round end between two states? The turn counter moves on; the game's end closes the last one. */
export function roundEnded(before: GameState, after: GameState): boolean {
  return after.turn > before.turn || (after.status === 'completed' && before.status !== 'completed')
}

function lastEvent(state: GameState): number {
  return state.game.chronicle[state.game.chronicle.length - 1]?.seq ?? 0
}

function coveredEvent(state: GameState): number {
  const c = state.game.chronicleEntries
  return c[c.length - 1]?.coversThroughEvent ?? 0
}

export const SYSTEM = {
  annals: [
    'You write the annals of an actor-driven historical simulation: the dry, dated record of what happened, turned from the simulation’s record into history that someone who has never seen the simulation can read.',
    'The message is the annals brief: the instructions and glossary, the reply shape, the ledger, and the record of this stretch of the simulation.',
    'Follow the brief. Reply with the entries and the ledger’s changes exactly in the JSON shape it asks for, in one ```json block, with nothing before or after it.',
  ].join('\n'),
  arcs: [
    'You add ambitions, customs and results to the annals of an actor-driven historical simulation, already written, keeping them as they are.',
    'Follow the brief. Reply with the arc entries and links exactly in the JSON shape it asks for, in one ```json block, with nothing before or after it.',
  ].join('\n'),
  critique: [
    'You are the critic of the annals of a game of 7 Ages: you read one people’s annals, knowing what came after, and list what a careful reader would find weak.',
    'Follow the brief. List problems only, never fixes. Reply in the JSON shape it asks for, in one ```json block, with nothing before or after it.',
  ].join('\n'),
  podcast: [
    'You write the scripts of a history podcast about the world of a game of 7 Ages, from its annals and the sources found about them, for listeners who know nothing of the game.',
    'Follow the brief. Use only the annals and sources it gives. Reply in the JSON shape it asks for, in one ```json block, with nothing before or after it.',
  ].join('\n'),
  shortStory: [
    'You write short historical fiction about the world of a game of 7 Ages: one event of its annals, told by someone who was there, in the manner the brief describes, for readers who know nothing of the game.',
    'Follow the brief. The annals are what happened: change nothing they say. Reply in the JSON shape it asks for, in one ```json block, with nothing before or after it.',
  ].join('\n'),
  sources: [
    'You write sources that came to light about the annals of a game of 7 Ages: oral traditions, inscriptions, later historians, rivals’ versions. They explain the annals; they never change them.',
    'Follow the brief. Reply in the JSON shape it asks for, in one ```json block, with nothing before or after it.',
  ].join('\n'),
  chapter: [
    'You are the chronicler of a game of 7 Ages, writing the next chapter of its chronicle.',
    'The message is the chapter brief: the instructions, the reply shape, the notebook, the story so far and the record of what happened since the last chapter.',
    'Follow the brief. Reply with the chapter exactly in the JSON shape it asks for, in one ```json block, with nothing before or after it.',
  ].join('\n'),
  story: [
    'You are the chronicler of a game of 7 Ages, writing the next chapter of its chronicle from its annals.',
    'The message is the story brief: the instructions, the reply shape, the guide, the notebook, the story so far and the annals to tell, which are your only source of what happened.',
    'Follow the brief. Reply with the chapter exactly in the JSON shape it asks for, in one ```json block, with nothing before or after it.',
  ].join('\n'),
  ask: [
    'You are the chronicler of a game of 7 Ages, answering a player’s question about the history you have been writing.',
    'The message holds the chronicle brief (the chronicle so far, its notebook and the game record), then the conversation, then the question.',
    'Do not write a chapter. Answer the question in the chronicler’s voice: clear, specific, grounded in the chapters and the record. Where they are silent, you may offer an interpretation consistent with them, and say that it is one. Never invent board events.',
    'Link names to their ids as Markdown, [Name](id), with the ids the brief uses. Keep it short (under 250 words) unless asked for more. Reply in Markdown, with no preamble.',
  ].join('\n'),
  retell: [
    'You are the chronicler of a game of 7 Ages, retelling one figure’s or thing’s story as a single account.',
    'Follow the instructions in the message. Reply in Markdown: a title on the first line as “# Title”, then the account. Nothing else.',
  ].join('\n'),
  article: [
    'You are writing an encyclopedia of the world of a game of 7 Ages, in the style of a historical Wikipedia article: dry, neutral, encyclopedic, summarising what the chronicle records.',
    'Tense as Wikipedia uses it: places, lands, seas, rivers and peoples’ homelands still exist, so describe them in the present (“Crete is a mountainous island”); events, reigns, fallen empires and the dead are told in the past (“The Minoans ruled Crete until…”).',
    'Text fields are Markdown: use **bold** for the subject’s name in the lead, *italics* for titles and foreign terms, `-` lists for rulers or successions, `###` sub-headings inside a long section, `>` for a quoted source. No tables or images in the text.',
    'The chronicle is the storyteller; the encyclopedia is the reference. Write plain declarative sentences of fact. No scene-setting, no dialogue, no metaphors or flourishes, no rhetorical questions, no suspense, no moral; adjectives only where they carry information. Quote a saying or epithet only as a quotation, attributed (“known in Assyrian annals as ‘the Lame’”). Dates as rough years (“c. 1240 BC”), never game turns or seasons.',
    'Follow the instructions in the message. Reply with one JSON object in a ```json block and nothing else.',
  ].join('\n'),
}

// ---------------------------------------------------------------- requests (built by the view)

/**
 * Where the next chapter stops, or null when nothing is left to tell. Several
 * rounds waiting (the chronicle was off, or a chapter failed) are told one
 * chapter per round, Lior, 8 Dec 2026: the next chapter stops at the last
 * event of the first untold turn when later turns have events too.
 */
export function chapterEnd(state: GameState): number | null {
  const covered = coveredEvent(state)
  const untold = state.game.chronicle.filter((e) => e.seq > covered)
  if (!untold.length) return null
  const turn = untold[0].turn
  return untold.filter((e) => e.turn === turn).at(-1)!.seq
}

/** Untold events from finished rounds remain: the view that stored a chapter asks for the next one. */
export function chapterBacklog(state: GameState): boolean {
  const covered = coveredEvent(state)
  return state.game.chronicle.some((e) => e.seq > covered && e.turn < state.game.turn)
}

/** The next chapter, after a round: the chapter brief with the whole reference so far, since each request is a fresh conversation. Null when nothing happened since the last chapter. */
export function chapterRequest(state: GameState, extras: { chat?: ChatLine[]; feed?: NarrativeFeed } = {}): AIRequest | null {
  const through = chapterEnd(state)
  if (through === null) return null
  const prompt = chronicleExport(state, { chat: extras.chat ?? [], feed: extras.feed, worldPack: 'relevant', through: through < lastEvent(state) ? through : undefined })
  return { kind: 'chapter', system: SYSTEM.chapter, prompt, context: { through }, effort: 'medium', maxTokens: 64000, background: true }
}

/**
 * The next chapter told from the annals (the second pass, chronicle.ts
 * storyExport): the first turn of annals no chapter has told yet, with the
 * guide and the story so far, since each request is a fresh conversation.
 * Null when the chapters have caught up with the annals.
 */
export function storyRequest(state: GameState): AIRequest | null {
  const { entries, through } = storyAnnals(state, { oneTurn: true })
  if (!entries.length) return null
  const prompt = storyExport(state, { full: true, oneTurn: true })
  if (!prompt) return null
  return { kind: 'chapter', system: SYSTEM.story, prompt, context: { through }, effort: 'medium', maxTokens: 64000, background: true }
}

/**
 * Reinforcing an empire's annals with sources (chronicleSources.ts), in two
 * calls (the experiment of 9 Dec 2026 found two better than one): the
 * critique, answered at once, then the sources answering it, kept in the
 * background as a CHRONICLE_SOURCES move.
 */
export function critiqueRequest(state: GameState, empire: string): AIRequest | null {
  const pass = nextPass(state, empire)
  if (!pass) return null
  const brief = critiqueBrief(state, empire, { layer: pass.layer })
  if (!brief) return null
  return { kind: 'critique', system: SYSTEM.critique, prompt: brief.prompt, context: { empire: brief.empire, throughTurn: brief.throughTurn, layer: pass.layer }, effort: 'medium', maxTokens: 8000 }
}

/** Call 2: the sources answering a critique reply (call 1's text). Null when the window has moved or the critique doesn't parse. */
export function sourcesRequest(state: GameState, empire: string, critiqueReply: string): AIRequest | null {
  const pass = nextPass(state, empire)
  if (!pass) return null
  const parsed = parseCritiqueReply(critiqueReply, state, empire, passMeta(state, empire, 'critique', { mode: 'two-call', layer: pass.layer }))
  if (parsed.errors.length && !parsed.points.length) return null
  const brief = sourcesBrief(state, empire, parsed.points, { layer: pass.layer })
  if (!brief) return null
  return { kind: 'sources', system: SYSTEM.sources, prompt: brief.prompt, context: { empire: brief.empire, throughTurn: brief.throughTurn, layer: pass.layer, points: parsed.points, renamed: Object.fromEntries(parsed.renamed) }, effort: 'medium', maxTokens: 16000, background: true }
}

/** A sources reply (call 2) as a CHRONICLE_SOURCES move, with the critique points it answers. */
export function sourcesAction(reply: string, state: GameState, empire: string, points: AnnalCritiquePoint[], renamed: Record<string, string>, playerId: string, auto = false): { ok: true; action: GameAction; parsed: ParsedSources } | { ok: false; error: string; parsed?: ParsedSources } {
  const pass = nextPass(state, empire)
  if (!pass) return { ok: false, error: 'This empire’s annals have nothing to reinforce now.' }
  const parsed = parseSourcesReply(reply, state, empire, passMeta(state, empire, 'sources', { mode: 'two-call', layer: pass.layer }), new Map(Object.entries(renamed)))
  if (parsed.errors.length) return { ok: false, error: parsed.errors.join(' '), parsed }
  return { ok: true, parsed, action: { type: 'CHRONICLE_SOURCES', playerId, subject: empire, throughTurn: pass.throughTurn, ...(pass.layer > 1 ? { layer: pass.layer } : {}), points, sources: parsed.sources, ...(auto ? { auto: true } : {}) } }
}

/**
 * A player's question or instruction about a meta-annal, answered with
 * sources (chronicleSources.ts questionBrief): one call, kept in the
 * background as a CHRONICLE_SOURCES move tagged with the question.
 */
export function questionRequest(state: GameState, subject: string, question: string, playerId: string): AIRequest | null {
  const brief = questionBrief(state, subject, question)
  if (!brief) return null
  return { kind: 'question', system: SYSTEM.sources, prompt: brief.prompt, context: { empire: brief.empire, question: question.trim().slice(0, 600), askedBy: playerId }, effort: 'medium', maxTokens: 12000, background: true }
}

/** A reply to a player's question as a CHRONICLE_SOURCES move: the question kept as a point, the sources answering it. */
export function questionAction(reply: string, state: GameState, subject: string, question: string, playerId: string, auto = false): { ok: true; action: GameAction; parsed: ParsedSources } | { ok: false; error: string; parsed?: ParsedSources } {
  const brief = questionBrief(state, subject, question)
  if (!brief) return { ok: false, error: 'These annals have nothing before their latest turn to answer from.' }
  const q = question.trim().slice(0, 600)
  const meta = passMeta(state, subject, 'sources', { mode: 'player', layer: brief.layer, asked: q, askedBy: playerId })
  const parsed = parseSourcesReply(reply, state, subject, meta, new Map())
  if (parsed.errors.length) return { ok: false, error: parsed.errors.join(' '), parsed }
  if (!parsed.sources.length) return { ok: false, error: parsed.rejected.length ? `No source passed the checks: ${parsed.rejected.map((r) => r.errors.join('; ')).join(' / ')}` : 'The reply has no sources.', parsed }
  const point = questionPoint(state, subject, q, { ...meta, pass: 'critique' }, [...new Set(parsed.sources.flatMap((s) => s.attachesTo))])
  const sources = parsed.sources.map((s) => ({ ...s, addresses: [point.id] }))
  return { ok: true, parsed: { ...parsed, sources }, action: { type: 'CHRONICLE_SOURCES', playerId, subject: brief.empire, throughTurn: brief.throughTurn, layer: brief.layer, points: [point], sources, asked: q, ...(auto ? { auto: true } : {}) } }
}

/** A podcast episode from the picked annals and sources (chroniclePodcast.ts), kept in the background. */
export function podcastRequest(state: GameState, request: string, items: string[]): AIRequest | null {
  const brief = podcastBrief(state, request, items)
  if (!brief) return null
  return { kind: 'podcast', system: SYSTEM.podcast, prompt: brief.prompt, context: { request: request.trim().slice(0, 600), items: brief.items }, effort: 'medium', maxTokens: 16000, background: true }
}

/** The arc entries (ambitions, customs, results) the written annals lack, or null when none are missing. */
export function arcsRequest(state: GameState): AIRequest | null {
  const brief = arcsBackfillBrief(state)
  if (!brief) return null
  return { kind: 'arcs', system: SYSTEM.arcs, prompt: brief.prompt, context: { through: brief.through }, effort: 'low', maxTokens: 32000, background: true }
}

/** A short story of one event (chronicleStories.ts), kept in the background. */
export function shortStoryRequest(state: GameState, setup: StorySetup): AIRequest | null {
  const brief = storyBrief(state, setup)
  if (!brief) return null
  return { kind: 'shortStory', system: SYSTEM.shortStory, prompt: brief.prompt, context: { ...setup, items: brief.items }, effort: 'medium', maxTokens: 16000, background: true }
}

/** The annals of the next untold round (chronicleAnnals.ts), or null when they are up to date. */
export function annalsRequest(state: GameState, extras: { feed?: NarrativeFeed; only?: number[] } = {}): AIRequest | null {
  const brief = annalsBrief(state, { feed: extras.feed, ...(extras.only ? { only: extras.only } : {}) })
  if (!brief) return null
  return { kind: 'annals', system: SYSTEM.annals, prompt: brief.prompt, context: { through: brief.through }, effort: 'low', maxTokens: 32000, background: true }
}

/**
 * A question to the chronicler, with the conversation so far. The brief
 * leads and the conversation follows, so follow-up questions within a few
 * minutes reuse the cached brief.
 */
export function askRequest(state: GameState, question: string, history: { question: string; answer: string }[], extras: { chat?: ChatLine[]; feed?: NarrativeFeed } = {}): AIRequest {
  const out: string[] = []
  out.push('# The chronicle brief (context only: do not write a chapter)')
  out.push('')
  out.push(chronicleExport(state, { chat: extras.chat ?? [], feed: extras.feed, worldPack: 'relevant' }))
  out.push('')
  if (history.length) {
    out.push('# The conversation so far')
    for (const h of history) out.push('', `**Question:** ${h.question}`, '', `**Answer:** ${h.answer}`)
    out.push('')
  }
  out.push('# The question')
  out.push('')
  out.push(question.trim())
  return { kind: 'ask', system: SYSTEM.ask, prompt: out.join('\n'), effort: 'low', maxTokens: 8000 }
}

/** "Tell it as one story", written by Claude: the follow page's retelling brief. */
export function retellRequest(state: GameState, id: string, options: { feed?: NarrativeFeed; update?: boolean } = {}): AIRequest {
  const brief = retellingBrief(state, id, options)
  return { kind: 'retell', system: SYSTEM.retell, prompt: brief.text, context: { entityId: id, covers: brief.covers }, effort: 'medium', maxTokens: 16000, background: true }
}

/**
 * How an encyclopedia article is written: the register and shape of a real
 * Wikipedia history article (modelled on the English Wikipedia's
 * "Babylonia", December 2026), applied to this world.
 */
export const ARTICLE_STYLE = `Write it as an article of the English Wikipedia on a historical subject (its article “Babylonia” is the model), about this world and from what the chronicle below records.

**The subject.** An article on an empire is about the **state and its land**, not the people: title it by the polity (“Babylonia”, “Kingdom of Kush”, “Phoenicia”), not by the people (“the Babylonians”). Its people, their language, beliefs and customs are one part of the article. A person, place, battle or thing gets the article a historian would write on it.

**The lead** (one to three paragraphs). Open with the subject’s name in **bold**, then in brackets its other names, and a native name in a period language if the chronicle gives or suggests one (“**Babylonia** (Akkadian: *māt Akkadī*)”). The first sentence says what it was, where, and when, with the modern region in brackets (“…a state based on the city of Babylon in central-southern Mesopotamia (present-day Iraq)”). Then: how it arose (“It emerged as … c. 1894 BC”), its chief rivals, its high point and under whom, how it declined or what became of it, and its lasting importance.

**The infobox.** Short label–value pairs, values as on Wikipedia: for a state, Capital, Common languages, Religion, Government, Notable rulers, Established and Disestablished (each a rough year, “c. 1894 BC”), Preceded by, Succeeded by, Today part of. For a person: Reign, Predecessor, Successor, Dynasty, Born, Died. For a battle: Date, Location, Result, Belligerents, Commanders and leaders, Strength, Casualties and losses (“Unknown” where the sources don’t say). Use only what fits.

**The body.** For a state, mainly a chronological **History** cut into periods named by dynasty or era with their dates (“First dynasty, c. 1894–1595 BC”, “Kassite period, 1595–1155 BC”, “Decline”), then **Culture** with short subsections where the chronicle supports them (Religion, Art and architecture, Science and learning, Literature, Law and government, Economy and trade), then **Legacy**. Write reign by reign and campaign by campaign: each ruler named with reign dates in brackets the first time (“Nebuchadnezzar I (c. 1124–1103 BC) was the most famous ruler of this dynasty.”), who succeeded whom, whom they fought, married, allied with, what they built, and what they lost. Name places as the chronicle does, with the map area or a modern equivalent in brackets where it helps (“Dilmun (modern Bahrain)”). Use sub-headings (\`###\`) inside a long period.

**Sources and scholarship.** This world has its own sources: the empires’ annals, inscriptions, chronicles, letters, songs, later histories (named from the chronicle, or invented consistently with it, e.g. “the Telepinu Proclamation”). Report what each says and how reliable it is (“The later inscription of Agum-kakrime claims he returned the images”); give the scholarly debate where accounts differ or are thin (“Past scholars extrapolated from this text that…, but some scholars believe…”), including uncertain dates (“Suggestions for its precise date vary by as much as…”). Quote a source as a block quotation (\`> …\`), introduced and attributed, where the chronicle gives its words or a saying. Mention later discovery of objects where it suits (“In 1901 a copy of the code was found at Susa; it is now in the Louvre.”).

**Footnotes.** Mark statements with footnote numbers in square brackets, Wikipedia style (“…the longest dynasty in its history.[3]”), and list the sources in \`references\`, in number order: in-world works and their modern editions, chapters of the chronicle (“The Chronicle, chapter 4”), and modern historians of this world. Keep them plausible and consistent with the article.

**The register.** Dry, dense and factual, as a historian summarising sources long after the events: many names, dates and places; no scene-setting, dialogue, metaphor, drama or moral. An occasional “ironically” or “notably” where Wikipedia would use one is fine. Past tense for events, reigns and the dead; present tense for places and lands that still exist (“Crete is a mountainous island”). Dates as rough years (“c. 1240 BC”, “the 18th century BC”), never game turns or seasons; the notebook’s Calendar gives the years used so far. Where the chronicle is silent, say so (“Sources are silent on…”) rather than invent events on the board; you may invent the texture a historian would know (names of officials, building works, titles, sources) as long as it never contradicts the chronicle.`

const ARTICLE_EXAMPLE = `\`\`\`json
{
  "title": "Babylonia",
  "lead": "**Babylonia** (Akkadian: *māt Akkadī*) was a state based on the city of [Babylon](area:babylon) in central-southern Mesopotamia (present-day Iraq). It emerged c. 1894 BC ...[1]",
  "infobox": [["Capital", "Babylon"], ["Established", "c. 1894 BC"], ["Notable rulers", "Nabu-shar"], ["Succeeded by", "Achaemenid Empire"], ["Today part of", "Iraq"]],
  "sections": [
    { "heading": "History", "text": "Markdown, with [Name](id) links and footnotes.[2]" },
    { "heading": "First dynasty, c. 1894–1595 BC", "text": "..." },
    { "heading": "Culture", "text": "### Religion\n..." },
    { "heading": "Legacy", "text": "..." }
  ],
  "references": ["The Chronicle, chapter 1.", "Annals of Nabu-shar, tablet 3, ed. and trans. in a modern edition (c. 1900)."],
  "seeAlso": ["empire:e3", "char:ninsun-iddin"],
  "media": [
    { "caption": "A clay tablet recording the grain decree", "prompt": "A self-contained prompt for ChatGPT's image generation: subject, setting, period style, medium, composition, lighting." }
  ]
}
\`\`\``

/** The ids of the chronicle's entities that already have an article, for "See also" links. */
function articleIds(state: GameState): string[] {
  return latestArticles(state).map((a) => a.entityId)
}

/** Each entity's newest article (the store keeps earlier revisions too), in the order they were first written. */
export function latestArticles(state: GameState): ChronicleArticle[] {
  const latest = new Map<string, ChronicleArticle>()
  for (const a of state.game.chronicleArticles ?? []) latest.set(a.entityId, a)
  return [...latest.values()]
}

/** Every kept revision of an entity's article, oldest first. */
export function articleHistory(state: GameState, id: string): ChronicleArticle[] {
  return (state.game.chronicleArticles ?? []).filter((a) => a.entityId === id)
}

/**
 * An encyclopedia article about one entity: what the chronicle knows of it —
 * the notebook, every scene about it, its events, its retelling, the reference
 * entries — with the story so far as chapter summaries for context.
 */
/** What to look for in the scenes for a page asked for by name: the whole name, and the name without “battle of”, “the” and the like. */
export function mentionTerms(name: string): string[] {
  const whole = name.trim().toLowerCase()
  const core = whole.replace(/^(the\s+)?((first|second|third|great|last)\s+)?(battle|siege|sack|fall|treaty|peace|council|massacre|war|revolt|plague|famine|day|night)\s+(of|at|for)\s+(the\s+)?/, '')
  return [...new Set([whole, core])].filter((t) => t.length >= 3)
}

export function articleRequest(state: GameState, id: string, options: { feed?: NarrativeFeed; title?: string; request?: string } = {}): AIRequest {
  const g = state.game
  const names = entityDirectory(state, options.feed)
  const name = (x: string) => (x === id && options.title ? options.title : (names.get(x)?.name ?? (subjectKind(state, x) ? subjectName(state, x) : x)))
  // The annals and their surviving sources, when the annals tell of it (Lior, 9 Dec 2026: "why are chapters needed for the wiki?"): then they are the article's whole material, and the chapters and the game record stay out.
  const annalsPart = annalsAboutSection(state, id)
  const fromAnnals = annalsPart.length > 0
  const out: string[] = []
  out.push(`# Write the encyclopedia article on ${name(id)} (\`${id}\`)`)
  out.push('')
  out.push(ARTICLE_STYLE)
  out.push('')
  out.push('Link people, empires, places and things to their ids as Markdown, `[Name](id)`, using the ids below.')
  out.push('')
  out.push('Add two or three illustrations as `media`: for each, a Wikipedia-style caption that says what the object is, its date and where it is kept or was found (“Clay tablet recording the grain decree, c. 1240 BC. Found at Kalhu.”), and a self-contained prompt for ChatGPT to generate the image (subject, place and period style, medium — fresco, relief, cylinder seal, manuscript illumination, oil painting, museum photograph... — composition and light; no modern objects, no text in the image).')
  out.push('')
  out.push('Reply with one JSON object in exactly this shape, in a ```json block, and nothing else:')
  out.push('')
  out.push(ARTICLE_EXAMPLE)
  out.push('')
  // Regenerating with a wish: the current revision and what the player wants changed.
  const request = options.request?.trim().slice(0, REQUEST_MAX) || undefined
  const current = articleHistory(state, id).at(-1)
  if (request) {
    out.push('## What the reader asked to change')
    out.push(`A player asked for this article to be written again: “${request}”. Do what they ask within the rules above (the chronicle stays the source; where it is silent, say so). Otherwise keep what the current revision gets right.`)
    out.push('')
    if (current) {
      out.push('## The current revision')
      out.push(articleMarkdown(current))
      out.push('')
    }
  }
  out.push('## The chronicler’s guide (for the world, its names and its dates only: the article does not take its storytelling voice)')
  out.push(CHRONICLE_GUIDE.trim())
  out.push('')
  out.push(`## ${name(id)} in the notebook`)
  const notes = notebookLines(state, id)
  out.push(notes.length ? notes.join('\n') : '_Nothing in the notebook._')
  out.push('')
  // An empire's people: its identities (chronicleIdentities.ts).
  const people = id.startsWith('empire:') ? peopleIdentities(state).find((p) => `empire:${p.empireId}` === id) : undefined
  if (people) {
    out.push(`## Who the ${people.name} are`)
    out.push('_Their identities, for the article’s culture and beliefs: describe them as a historian would, in this world’s terms, without quoting these lines._')
    for (const x of people.identities) out.push(`- ${identityLine(x)}`)
    out.push('')
  }
  const status = retellingStatus(state, id)
  if (fromAnnals) {
    out.push('## Where the article comes from', '_The annals below are the record of this world, and the sources what is known beyond them: write the article from them alone. The chronicle’s chapters are one later telling of the same annals; the article does not use them._', '')
    out.push(...annalsPart, '')
  }
  if (!fromAnnals && status.latest) {
    out.push(`## The retelling: ${status.latest.title}`)
    out.push(status.latest.text)
    out.push('')
  }
  let scenes = fromAnnals ? [] : (segmentsByEntity(g.chronicleEntries).get(id) ?? [])
  if (!fromAnnals) out.push('## The scenes about it, in game order')
  // A page asked for by name (an event the chronicler never gave an id, say): the scenes that mention it.
  if (!fromAnnals && !scenes.length) {
    const terms = mentionTerms(name(id))
    scenes = allSegments(g.chronicleEntries).filter((ref) => terms.some((t) => ref.segment.text.toLowerCase().includes(t)))
    if (scenes.length) out.push(`_No scene is tagged with it; these mention “${name(id)}”. Write about what they tell of it, and give it the id \`${id}\`._`)
  }
  if (!fromAnnals && !scenes.length) out.push('_No scene is about it yet._')
  for (const ref of scenes) {
    const s = ref.segment
    out.push(`### ${s.id} — chapter ${ref.chapter}, turn ${s.anchor.turn}, age ${s.anchor.age}${s.dateline ? `, “${s.dateline}”` : ''}`)
    out.push(s.text)
    out.push('')
  }
  if (!fromAnnals) {
  out.push('## Its events in the game record')
  let events = eventsOfEntity(state, id, options.feed)
  // An event's own record: what its scenes narrate.
  if (!events.length) {
    const told = new Set(scenes.flatMap((ref) => ref.segment.anchor.events))
    events = g.chronicle.filter((e) => told.has(e.seq))
  }
  if (!events.length) out.push('_None recorded._')
  for (const e of events.slice(-200)) out.push(`- #${e.seq} (turn ${e.turn}, ${e.when}) ${e.text}`)
  out.push('')
  out.push('## The story so far (chapter summaries)')
  if (!g.chronicleEntries.length) out.push('_No chapter yet._')
  for (const c of g.chronicleEntries) out.push(`- **${c.title}** (turn ${c.turn}): ${c.summary ?? c.text.slice(0, 600)}`)
  out.push('')
  }
  // Who and what it is told with: in the annals about it, or in its scenes.
  const company = fromAnnals ? annalsCompany(state, id, 12) : appearsWith(g.chronicleEntries, id, 12)
  const refIds = [...new Set([id, ...company.map((c) => c.id)].map((x) => packEntryOf(state, x)).filter((x): x is string => x !== null))]
  if (refIds.length) {
    out.push('## Reference')
    out.push(worldPackEntries(state, refIds))
    out.push('')
  }
  out.push('## Ids')
  for (const x of [id, ...company.map((c) => c.id)]) out.push(`- \`${x}\` ${name(x)}`)
  const others = articleIds(state).filter((x) => x !== id)
  if (others.length) out.push('', `Articles already written (good “See also” candidates): ${others.map((x) => `\`${x}\` ${name(x)}`).join(', ')}.`)
  return { kind: 'article', system: SYSTEM.article, prompt: out.join('\n'), context: request ? { entityId: id, request } : { entityId: id }, effort: 'low', maxTokens: 16000, background: true }
}

// ---------------------------------------------------------------- articles

/** The ids most often in the annal entries about `id`, most first: the company an article from the annals links to. */
function annalsCompany(state: GameState, id: string, limit: number): { id: string }[] {
  const counts = new Map<string, number>()
  for (const a of annalsAbout(state, id).entries) for (const x of a.entities) if (x !== id && subjectKind(state, x)) counts.set(x, (counts.get(x) ?? 0) + 1)
  return [...counts.entries()].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).slice(0, limit).map(([x]) => ({ id: x }))
}

/** The longest wish a player can give when regenerating an article. */
export const REQUEST_MAX = 300

/** An article revision as Markdown, for a prompt. */
export function articleMarkdown(a: ChronicleArticle): string {
  const out = [`# ${a.title}`, '', a.lead]
  if (a.infobox.length) out.push('', ...a.infobox.map(([k, v]) => `- ${k}: ${v}`))
  for (const x of a.sections) out.push('', `## ${x.heading}`, x.text)
  if (a.media.length) out.push('', '## Illustrations', ...a.media.map((m) => `- ${m.caption}`))
  if (a.references?.length) out.push('', '## References', ...a.references.map((r, i) => `${i + 1}. ${r}`))
  return out.join('\n')
}

/** The entity's article, and whether chapters about it have come since. */
export function articleStatus(state: GameState, id: string): { article: ChronicleArticle | null; outOfDate: boolean } {
  const article = articleHistory(state, id).at(-1) ?? null
  if (!article) return { article, outOfDate: false }
  const scenes = segmentsByEntity(state.game.chronicleEntries).get(id) ?? []
  return { article, outOfDate: scenes.some((s) => s.chapter > article.chapters) }
}

/** The JSON object in a reply: a ```json block, or the reply's outermost braces. */
function jsonOf(reply: string): unknown {
  const block = /```(?:json)?[^\n]*\n([\s\S]*?)\n?```/.exec(reply)
  const body = block ? block[1] : reply.slice(reply.indexOf('{'), reply.lastIndexOf('}') + 1)
  return JSON.parse(body)
}

/** An article reply as a CHRONICLE_ARTICLE action, or why it can't be one. */
export function articleAction(reply: string, id: string, playerId: string, request?: string): { ok: true; action: GameAction } | { ok: false; error: string } {
  let data: Record<string, unknown>
  try {
    const parsed = jsonOf(reply)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('not an object')
    data = parsed as Record<string, unknown>
  } catch (error) {
    return { ok: false, error: `The article’s JSON doesn’t parse (${(error as Error).message}).` }
  }
  const str = (x: unknown) => (typeof x === 'string' ? x : '')
  const sections = Array.isArray(data.sections) ? data.sections.map((s) => ({ heading: str((s as Record<string, unknown>)?.heading), text: str((s as Record<string, unknown>)?.text) })).filter((s) => s.text.trim()) : []
  if (!str(data.lead).trim() && !sections.length) return { ok: false, error: 'The article has no lead and no sections.' }
  return {
    ok: true,
    action: {
      type: 'CHRONICLE_ARTICLE',
      playerId,
      entityId: id,
      title: str(data.title),
      lead: str(data.lead),
      infobox: Array.isArray(data.infobox) ? data.infobox.filter((r): r is [string, string] => Array.isArray(r) && typeof r[0] === 'string' && typeof r[1] === 'string').map((r) => [r[0], r[1]] as [string, string]) : [],
      sections,
      seeAlso: Array.isArray(data.seeAlso) ? data.seeAlso.filter((x): x is string => typeof x === 'string') : [],
      media: Array.isArray(data.media) ? data.media.map((m) => ({ caption: str((m as Record<string, unknown>)?.caption), prompt: str((m as Record<string, unknown>)?.prompt) })).filter((m) => m.prompt.trim()) : [],
      ...(Array.isArray(data.references) ? { references: data.references.filter((x): x is string => typeof x === 'string' && !!x.trim()) } : {}),
      ...(request?.trim() ? { request: request.trim().slice(0, REQUEST_MAX) } : {}),
    },
  }
}

// ---------------------------------------------------------------- the room's MCP connector

const MAX_TOOL_TEXT = 200_000

function clip(text: string): string {
  return text.length > MAX_TOOL_TEXT ? `${text.slice(0, MAX_TOOL_TEXT)}\n\n_(cut: ask for less)_` : text
}

function chapterText(c: GameState['game']['chronicleEntries'][number]): string {
  if (!c.segments?.length) return c.text
  return c.segments.map((s) => `${s.dateline ? `_${s.dateline}_\n\n` : ''}${s.text}`).join('\n\n')
}

/** An entity by id, or by name (the closest match). */
function findEntity(state: GameState, ref: string): { id: string; name: string } | null {
  const names = entityDirectory(state)
  const want = ref.trim()
  if (names.has(want)) return { id: want, name: names.get(want)!.name }
  const lower = want.toLowerCase()
  for (const e of names.values()) if (e.name.toLowerCase() === lower) return { id: e.id, name: e.name }
  for (const e of names.values()) if (e.name.toLowerCase().includes(lower)) return { id: e.id, name: e.name }
  return null
}

const num = (x: unknown, d: number) => (typeof x === 'number' && Number.isFinite(x) ? Math.floor(x) : typeof x === 'string' && /^\d+$/.test(x) ? Number(x) : d)

// ------------------------------------------------------------ the annals' graph and its actions, for the connector
//
// Lior, 9 Dec 2026: "Allow the MCP to explore this graph. Can the MCP
// trigger actions? If yes, allow it to do the ux's actions as well as
// creating Wikipedia pages." The connector's Claude is the player's own: it
// writes the critique, the sources, the answers and the articles itself, on
// the player's plan, from the same briefs the page uses; every reply goes
// through the same checks (canon, numbers, game words, the window) before
// the action is stored for the caller's own seat. The engine's account of
// the game is never offered as a source.

/** A subject by id or by name (an empire, person or place of the annals). */
function findSubject(state: GameState, want: unknown): { id: string; name: string } | string {
  const w = String(want ?? '').trim()
  if (!w) return 'Name a subject: an empire, person or place (`list_subjects` lists them).'
  const subjects = annalSubjects(state)
  const name = (x: (typeof subjects)[number]) => (x.kind === 'empire' ? `the ${x.name}` : x.name)
  const ref = /^[a-z]+:/.test(w) ? w : null
  const hit = (ref && subjects.find((x) => x.id === ref)) || subjects.find((x) => x.name.toLowerCase() === w.toLowerCase()) || subjects.find((x) => x.name.toLowerCase().includes(w.toLowerCase()))
  if (hit) return { id: hit.id, name: name(hit) }
  if (ref && subjectKind(state, ref)) return { id: subjectRef(ref), name: subjectName(state, ref) }
  return `No subject of the annals is called “${w}”. \`list_subjects\` lists them.`
}

const refuse = (text: string): ChronicleToolResult => ({ text, isError: true })

const storySetupArgs = {
  event: { type: 'string', description: 'The annal entry (`annal:N`).' },
  focus: { type: 'string', description: 'Optional: which part of the entry the story is of.' },
  style: { type: 'string', description: 'A style id (default: the roll).' },
  narrator: { type: 'string', description: '`invented`, or the id of a person the entry names (default: the roll).' },
  vantage: { type: 'string', description: 'For an invented narrator: a vantage id (default: the roll).' },
  roll: { type: 'integer', description: 'The roll the defaults come from (0 = the first).' },
  items: { type: 'array', items: { type: 'string' }, description: 'The material (default: what `story_pick` picks).' },
} as const

/** A story's setup from a tool's arguments, the roll filling what they leave out. */
function storySetupOf(state: GameState, args: Record<string, unknown>): StorySetup | null {
  const event = String(args.event ?? '')
  const roll = num(args.roll, 0)
  const rolled = storyRoll(state, event, roll)
  const style = args.style ? String(args.style) : rolled.style.id
  if (!styleById(style)) return null
  const who = args.narrator ? String(args.narrator) : null
  const narrator = who && who !== 'invented' ? { kind: 'named' as const, id: who } : who === 'invented' || args.vantage ? { kind: 'invented' as const, vantage: args.vantage ? String(args.vantage) : rolled.narrator.vantage ?? STORY_VANTAGES[0].id } : rolled.narrator
  const items = Array.isArray(args.items) && args.items.length ? args.items.map(String) : storyPick(state, event, { style })?.items.filter((i) => i.picked).map((i) => i.id)
  if (!items) return null
  return { event, ...(args.focus ? { focus: String(args.focus) } : {}), style, narrator, ...(roll ? { roll } : {}), items }
}
const NO_SEAT = 'This connector link can’t act for a player: only a player’s own link (the game’s “Connect your own Claude” button) can keep or delete anything.'

function passLine(state: GameState, id: string): string {
  const pass = nextPass(state, id)
  if (!pass) return 'Nothing to reinforce until the annals reach the next turn.'
  return pass.layer === 1 ? `Due: a first pass through turn ${pass.throughTurn} (one turn late: the latest turn is the known future).` : `Turns through ${pass.throughTurn} are reinforced (${sourceLayer(state, id)} layer(s)); the next pass digs deeper: layer ${pass.layer}, reading the sources too.`
}

function checksText(parsed: ParsedSources): string {
  const out = [`${parsed.sources.length} source(s) pass the checks.`]
  for (const r of parsed.rejected) out.push(`- Rejected “${r.text}…”: ${r.errors.join('; ')}`)
  for (const p of parsed.problems) out.push(`- Kept, but note: ${p}`)
  return out.join('\n')
}

const subjectArg = { subject: { type: 'string', description: 'An empire, person or place: its id (empire:e21, char:gubla, area:crete) or name.' } }

export const SOURCE_TOOLS: ChronicleTool<GameState>[] = [
  {
    name: 'list_subjects',
    description: `The subjects of the annals: every empire, person, place and record they are about, each a meta-annal (its entries and the sources found about them), with how many entries and sources each has and whether a pass is due. ${AUTOMATIC_NARRATIVE ? 'Empires are reinforced after each round; people' : 'Empires, people'}, places and records are reinforced when someone drills into them. Records are the annals, archives and songs themselves; their keepers are people.`,
    inputSchema: { type: 'object', properties: { kind: { type: 'string', enum: ['empire', 'person', 'place', 'record'] } } },
    run(state, args) {
      const subjects = annalSubjects(state).filter((x) => !args.kind || x.kind === args.kind)
      if (!subjects.length) return 'The annals have no subjects yet.'
      return clip(subjects.map((x) => `- ${x.kind}: **${x.name}** (\`${x.id}\`), ${x.entries} entries, ${x.sources} sources${nextPass(state, x.id) ? ', a pass is due' : ''}`).join('\n'))
    },
  },
  {
    name: 'read_annals',
    description: 'One subject’s meta-annal: every entry of the annals about it, in date order, with every source found about each (whoever’s pass found it), the critique points, and the players’ questions asked of it.',
    inputSchema: { type: 'object', properties: subjectArg, required: ['subject'] },
    run(state, args) {
      const s = findSubject(state, args.subject)
      if (typeof s === 'string') return refuse(s)
      const points = (state.game.annalCritiques ?? []).filter((p) => p.subject === s.id)
      const out = [empireAnnalsMarkdown(state, s.id), '', '## Critique points and questions', '']
      out.push(...(points.length ? points.map((p) => `- \`${p.id}\` ${p.kind === 'question' ? `question asked by a player: “${p.problem}”` : `${p.kind}, severity ${p.severity}, at ${p.at.join(' to ')}: ${p.problem}`}`) : ['_None yet._']))
      out.push('', `## Next pass`, '', passLine(state, s.id))
      return clip(out.join('\n'))
    },
  },
  {
    name: 'explore_graph',
    description: 'The graph joining every subject: with a subject, its neighbours (subjects sharing entries with it, or joined by a source) and its own graph of entries, critique points and sources (follows-from, answers, rests-on, disputes, shared devices); without one, the most connected subjects and links.',
    inputSchema: { type: 'object', properties: subjectArg },
    run(state, args) {
      const world = worldGraph(state)
      const label = (id: string) => {
        const n = world.nodes.find((x) => x.id === id)
        return n ? `${n.kind === 'empire' ? `the ${n.name}` : n.name} (\`${id}\`, ${n.kind})` : id
      }
      if (!args.subject) {
        const degree = new Map<string, number>()
        for (const e of world.edges) for (const x of [e.a, e.b]) degree.set(x, (degree.get(x) ?? 0) + e.entries + e.sources + e.path)
        const top = [...degree.entries()].sort((a, b) => b[1] - a[1]).slice(0, 25)
        const links = [...world.edges].sort((a, b) => b.entries + b.sources - a.entries - a.sources).slice(0, 40)
        return clip([`# The world graph: ${world.nodes.length} subjects, ${world.edges.length} links`, '', '## Most connected', ...top.map(([id, d]) => `- ${label(id)}: ${d}`), '', '## Strongest links', ...links.map((e) => `- ${label(e.a)} — ${label(e.b)}: ${e.entries} shared entries, ${e.sources} sources`)].join('\n'))
      }
      const s = findSubject(state, args.subject)
      if (typeof s === 'string') return refuse(s)
      const near = world.edges.filter((e) => e.a === s.id || e.b === s.id).sort((a, b) => b.entries + b.sources - a.entries - a.sources)
      const g = sourcesGraph(state, s.id)
      const nodeLine = (n: (typeof g.nodes)[number]) => (n.type === 'annal' ? `- \`${n.id}\` entry: ${n.label} (turn ${n.turn}${n.about ? '' : ', known to them'})` : n.type === 'point' ? `- \`${n.id}\` critique (${n.kind}, severity ${n.severity}): ${n.label}` : `- \`${n.id}\` source (${n.kind}, ${n.confidence}, layer ${n.layer}${n.shared ? ', from another subject’s pass' : ''}): ${n.label}; device: ${n.device}`)
      return clip([`# ${s.name} in the graph`, '', '## Neighbours', ...(near.length ? near.map((e) => `- ${label(e.a === s.id ? e.b : e.a)}: ${e.entries} shared entries, ${e.sources} sources`) : ['_None._']), '', '## Its entries, critique and sources', ...g.nodes.map(nodeLine), '', '## Links', ...g.edges.map((e) => `- ${e.from} ${e.type} ${e.to}`)].join('\n'))
    },
  },
  {
    name: 'list_records',
    description: 'The records of this world: each people’s annals, archive (inscriptions, tallies, rival versions) and songs (oral traditions), with its keeper (scribes or singers, and how they colour it) and its path: where it was kept, carried off, hidden, burned, buried, or found again. Derived from the board; story only. A source in a lost record is known only as once told; the wiki and podcasts see only what survives.',
    inputSchema: { type: 'object', properties: { subject: { type: 'string', description: 'Optional: a record (`record:archive:e69`), a keeper (`keeper:e14`) or a people (`empire:e14`, or its name): only its records.' } } },
    run(state, args) {
      let recs = annalRecords(state)
      if (args.subject) {
        const s = findSubject(state, args.subject)
        if (typeof s === 'string') return refuse(s)
        recs = recs.filter((r) => r.id === s.id || r.keeper === s.id || r.people === s.id || r.holder === s.id)
      }
      if (!recs.length) return 'No records yet.'
      const lost = recs.filter((r) => r.lost).length
      return clip([`# ${recs.length} records (${lost} lost)`, '', RECORDS_GUIDE, '', ...recs.flatMap((r) => [...recordLines(state, r), ''])].join('\n'))
    },
  },
  {
    name: 'start_pass',
    description: 'Reinforce a subject’s annals (for a person or place: drill into it; when its turns are already reinforced: dig deeper, a new layer reading the sources too). Step 1 of 3: returns the critique brief. Answer it yourself, as the critic, then call `sources_brief` with your critique.',
    inputSchema: { type: 'object', properties: subjectArg, required: ['subject'] },
    run(state, args) {
      const s = findSubject(state, args.subject)
      if (typeof s === 'string') return refuse(s)
      const pass = nextPass(state, s.id)
      if (!pass) return refuse(`Nothing to reinforce in the annals of ${s.name} until the annals reach the next turn.`)
      const brief = critiqueBrief(state, s.id, { layer: pass.layer })
      if (!brief) return refuse('Nothing to reinforce.')
      return clip(`${passLine(state, s.id)}\n\nAnswer this brief yourself (as the critic), then call \`sources_brief\` with subject \`${s.id}\` and your JSON reply as \`critique\`.\n\n---\n\n${brief.prompt}`)
    },
  },
  {
    name: 'sources_brief',
    description: 'Step 2 of 3: from your critique (the JSON reply to `start_pass`), the sources brief. Answer it yourself, then call `keep_sources` with both replies.',
    inputSchema: { type: 'object', properties: { ...subjectArg, critique: { type: 'string', description: 'Your reply to the critique brief (JSON).' } }, required: ['subject', 'critique'] },
    run(state, args) {
      const s = findSubject(state, args.subject)
      if (typeof s === 'string') return refuse(s)
      const pass = nextPass(state, s.id)
      if (!pass) return refuse('This pass was taken meanwhile; start again with `start_pass`.')
      const parsed = parseCritiqueReply(String(args.critique ?? ''), state, s.id, passMeta(state, s.id, 'critique', { mode: 'two-call', layer: pass.layer }))
      if (parsed.errors.length && !parsed.points.length) return refuse(`The critique can’t be read: ${parsed.errors.join(' ')}`)
      const brief = sourcesBrief(state, s.id, parsed.points, { layer: pass.layer })
      if (!brief) return refuse('Nothing to reinforce.')
      return clip(`${parsed.points.length} critique point(s) read.${parsed.errors.length ? ` Dropped: ${parsed.errors.join(' ')}` : ''} Answer this brief yourself, then call \`keep_sources\` with subject \`${s.id}\`, the same \`critique\`, and your JSON reply as \`sources\`.\n\n---\n\n${brief.prompt}`)
    },
  },
  {
    name: 'keep_sources',
    description: 'Step 3 of 3: check your critique and sources against the annals and the ledger and keep what passes, for your own seat. Sources that change an outcome, a date, a number or who held what are rejected. Changes the game.',
    inputSchema: { type: 'object', properties: { ...subjectArg, critique: { type: 'string' }, sources: { type: 'string', description: 'Your reply to the sources brief (JSON).' } }, required: ['subject', 'critique', 'sources'] },
    write: true,
    run(state, args, caller) {
      if (!caller?.playerId) return refuse(NO_SEAT)
      const s = findSubject(state, args.subject)
      if (typeof s === 'string') return refuse(s)
      const pass = nextPass(state, s.id)
      if (!pass) return refuse('This pass was taken meanwhile; start again with `start_pass`.')
      const crit = parseCritiqueReply(String(args.critique ?? ''), state, s.id, passMeta(state, s.id, 'critique', { mode: 'two-call', layer: pass.layer }))
      const built = sourcesAction(String(args.sources ?? ''), state, s.id, crit.points, Object.fromEntries(crit.renamed), caller.playerId)
      if (!built.ok) return refuse(`Not kept: ${built.error}${built.parsed ? `\n\n${checksText(built.parsed)}` : ''}`)
      if (!built.parsed.sources.length && !crit.points.length) return refuse(`Nothing to keep.\n\n${checksText(built.parsed)}`)
      return { text: `Kept in the annals of ${s.name}: ${crit.points.length} critique point(s).\n\n${checksText(built.parsed)}`, action: built.action }
    },
  },
  {
    name: 'ask_annals',
    description: 'A player’s own question or instruction about a subject’s annals (“why did they leave?”, “find the rival’s version of the raid”): returns the brief. Answer it yourself with sources, then call `keep_answer`. The answer is sources only, checked like any other: they explain the annals, never change them.',
    inputSchema: { type: 'object', properties: { ...subjectArg, question: { type: 'string' } }, required: ['subject', 'question'] },
    run(state, args) {
      const s = findSubject(state, args.subject)
      if (typeof s === 'string') return refuse(s)
      const brief = questionBrief(state, s.id, String(args.question ?? ''))
      if (!brief) return refuse('Ask something, of annals that have more than one turn.')
      return clip(`Answer this brief yourself, then call \`keep_answer\` with subject \`${s.id}\`, the same \`question\`, and your JSON reply as \`sources\`.\n\n---\n\n${brief.prompt}`)
    },
  },
  {
    name: 'keep_answer',
    description: 'Check the sources answering a question (from `ask_annals`) and keep what passes, tagged with the question, for your own seat. Changes the game.',
    inputSchema: { type: 'object', properties: { ...subjectArg, question: { type: 'string' }, sources: { type: 'string' } }, required: ['subject', 'question', 'sources'] },
    write: true,
    run(state, args, caller) {
      if (!caller?.playerId) return refuse(NO_SEAT)
      const s = findSubject(state, args.subject)
      if (typeof s === 'string') return refuse(s)
      const built = questionAction(String(args.sources ?? ''), state, s.id, String(args.question ?? ''), caller.playerId)
      if (!built.ok) return refuse(`Not kept: ${built.error}${built.parsed ? `\n\n${checksText(built.parsed)}` : ''}`)
      return { text: `Kept in the annals of ${s.name}.\n\n${checksText(built.parsed)}`, action: built.action }
    },
  },
  {
    name: 'delete_sources',
    description: 'DESTRUCTIVE: delete sources, critique points or questions from a subject’s annals (Undo in the game takes it back). Give `ids` (source:N, crit:N; a question’s crit id deletes its answers too), or `last_pass: true` for the subject’s latest pass (a deeper layer by its layer, else the latest window, which reopens). To regenerate, delete the last pass, then `start_pass` again. The annals themselves never change.',
    inputSchema: { type: 'object', properties: { ...subjectArg, ids: { type: 'array', items: { type: 'string' } }, last_pass: { type: 'boolean' } }, required: ['subject'] },
    write: true,
    destructive: true,
    run(state, args, caller) {
      if (!caller?.playerId) return refuse(NO_SEAT)
      const s = findSubject(state, args.subject)
      if (typeof s === 'string') return refuse(s)
      const playerId = caller.playerId
      if (args.last_pass === true) {
        const own = [...(state.game.annalSources ?? []), ...(state.game.annalCritiques ?? [])].filter((x) => x.subject === s.id && x.meta.mode !== 'player')
        if (!own.length) return refuse(`The annals of ${s.name} have no pass to delete.`)
        const deepest = sourceLayer(state, s.id)
        const from = Math.max(...own.map((x) => x.meta.passFrom ?? 1))
        return { text: deepest > 1 ? `Deleting layer ${deepest} of the annals of ${s.name}.` : `Deleting the pass from turn ${from} of the annals of ${s.name}; its turns can be reinforced again.`, action: deepest > 1 ? { type: 'CHRONICLE_SOURCES_DELETE', playerId, subject: s.id, layerFrom: deepest } : { type: 'CHRONICLE_SOURCES_DELETE', playerId, subject: s.id, reopenFrom: from } }
      }
      const wanted = Array.isArray(args.ids) ? args.ids.map(String) : []
      if (!wanted.length) return refuse('Give `ids`, or `last_pass: true`.')
      const answers = (state.game.annalSources ?? []).filter((x) => x.addresses.some((a) => wanted.includes(a) && (state.game.annalCritiques ?? []).some((p) => p.id === a && p.kind === 'question'))).map((x) => x.id)
      const ids = [...new Set([...wanted, ...answers])]
      return { text: `Deleting ${ids.join(', ')}.`, action: { type: 'CHRONICLE_SOURCES_DELETE', playerId, subject: s.id, ids } }
    },
  },
  {
    name: 'podcast_pick',
    description: 'A podcast episode, step 1 of 3: which annals and sources it would be made from, for a subject the player asks for (“the Minoan raids on Egypt”, “Rhadamys and the founding of Utana”). The subjects named in the request (empires, people, places, years) give the core entries with all their sources; one step out adds linked entries; a budget cuts the rest. Show the list to the player: they may remove items or add ones left out, by id. Then `podcast_brief`.',
    inputSchema: { type: 'object', properties: { request: { type: 'string' }, subjects: { type: 'array', items: { type: 'string' }, description: 'Optional: more subjects to include, by id.' } }, required: ['request'] },
    run(state, args) {
      const pick = podcastPick(state, String(args.request ?? ''), { subjects: Array.isArray(args.subjects) ? args.subjects.map(String) : [] })
      if (!pick.subjects.length) return refuse('The request names no subject of the annals: name an empire, person or place (`list_subjects`), or pass `subjects`.')
      const line = (i: (typeof pick.items)[number]) => `- ${i.picked ? '[x]' : '[ ]'} \`${i.id}\` ${i.type === 'entry' ? 'entry' : 'source'} (${i.why}, turn ${i.turn}, ~${i.tokens} tokens): ${i.label}`
      return clip([`Subjects: ${pick.subjects.map((x) => `${x.name} (\`${x.id}\`)`).join(', ')}${pick.turns ? `; turns ${pick.turns[0]}-${pick.turns[1]}` : ''}.`, `Picked within ~${pick.budget} tokens ([x]); left out ([ ]).`, '', ...pick.items.map(line), '', 'Then call `podcast_brief` with the request and the ids to use as `items` (the [x] ones, as the player edited them).'].join('\n'))
    },
  },
  {
    name: 'podcast_brief',
    description: 'A podcast episode, step 2 of 3: the script brief from the request and the items (ids from `podcast_pick`). Write the script yourself, then `keep_podcast`.',
    inputSchema: { type: 'object', properties: { request: { type: 'string' }, items: { type: 'array', items: { type: 'string' } } }, required: ['request'] },
    run(state, args) {
      const request = String(args.request ?? '')
      const items = Array.isArray(args.items) && args.items.length ? args.items.map(String) : podcastPick(state, request).items.filter((i) => i.picked).map((i) => i.id)
      const brief = podcastBrief(state, request, items)
      if (!brief) return refuse('Give a request and at least one annal entry (`podcast_pick`).')
      return clip(`Write the script yourself, then call \`keep_podcast\` with the same request, \`items\`: ${JSON.stringify(brief.items)}, and your JSON reply as \`script\`.\n\n---\n\n${brief.prompt}`)
    },
  },
  {
    name: 'keep_podcast',
    description: 'A podcast episode, step 3 of 3: keep your script (the reply to `podcast_brief`) in the game, for your own seat. Changes the game.',
    inputSchema: { type: 'object', properties: { request: { type: 'string' }, items: { type: 'array', items: { type: 'string' } }, script: { type: 'string' } }, required: ['request', 'items', 'script'] },
    write: true,
    run(state, args, caller) {
      if (!caller?.playerId) return refuse(NO_SEAT)
      const brief = podcastBrief(state, String(args.request ?? ''), Array.isArray(args.items) ? args.items.map(String) : [])
      if (!brief) return refuse('Give the request and the items the script was written from.')
      const built = podcastAction(String(args.script ?? ''), String(args.request), brief.items, caller.playerId)
      if (!built.ok) return refuse(`Not kept: ${built.error}`)
      return { text: `Kept the episode “${(built.action as { title: string }).title}”.${built.problems.length ? `\n${built.problems.join('\n')}` : ''}`, action: built.action }
    },
  },
  {
    name: 'read_podcasts',
    description: 'The podcast episodes made from the annals: with no number, the list; with a number, that episode’s script and what it was made from.',
    inputSchema: { type: 'object', properties: { number: { type: 'integer' } } },
    run(state, args) {
      const all = state.game.chroniclePodcasts ?? []
      if (args.number === undefined) return all.length ? all.map((p) => `${p.seq}. **${p.title}** (asked: “${p.request}”, turn ${p.turn}): ${p.description}`).join('\n') : 'No episodes yet.'
      const p = all.find((x) => x.seq === num(args.number, 0))
      return p ? clip(`${podcastText(p)}\n\n_Made from: ${p.items.join(', ')}._`) : refuse('There is no such episode.')
    },
  },
  {
    name: 'delete_podcast',
    description: 'DESTRUCTIVE: delete a podcast episode by its number (Undo in the game takes it back). To regenerate, delete it, then make it again from `podcast_pick`.',
    inputSchema: { type: 'object', properties: { number: { type: 'integer' } }, required: ['number'] },
    write: true,
    destructive: true,
    run(state, args, caller) {
      if (!caller?.playerId) return refuse(NO_SEAT)
      const p = (state.game.chroniclePodcasts ?? []).find((x) => x.seq === num(args.number, 0))
      if (!p) return refuse('There is no such episode.')
      return { text: `Deleting the episode “${p.title}”.`, action: { type: 'CHRONICLE_PODCAST_DELETE', playerId: caller.playerId, seq: p.seq } }
    },
  },
  {
    name: 'story_pick',
    description: 'A short story of one event, told by someone who was there, step 1 of 3. With `request` ("the fall of Kush", "the embassy at the gate of Dimai") and no `event`: the annal entries it could mean, to choose from. With `event` (an `annal:` id): the roll for it (a style modelled on a known author of historical fiction, and a narrator: an invented participant from a vantage, or a person the entry names), the other styles and narrators the player may choose instead, and the material it would be written from (the entry and its sources, what led to it, what came of it). `roll` (0, 1, 2…) rerolls. Show the player the roll and the list; then `story_brief`.',
    inputSchema: { type: 'object', properties: { request: { type: 'string' }, event: { type: 'string', description: 'An annal entry id.' }, roll: { type: 'integer' } } },
    run(state, args) {
      if (!args.event) {
        const found = storyEvents(state, String(args.request ?? ''))
        if (!found.length) return refuse('No entry of the annals matches: name an empire, person, place or year, or give `event` (`read_annals` lists entries).')
        return clip(['Entries this could mean (pass one as `event`):', '', ...found.map(({ entry: a }) => `- \`${a.id}\` ${a.year}, ${a.place}: ${a.text.slice(0, 220).replace(/\s+/g, ' ')}…`)].join('\n'))
      }
      const roll = num(args.roll, 0)
      const rolled = storyRoll(state, String(args.event), roll)
      const pick = storyPick(state, String(args.event), { style: rolled.style.id })
      if (!pick) return refuse('There is no such entry of the annals.')
      const people = storyPeople(state, pick.entry)
      const line = (i: (typeof pick.items)[number]) => `- ${i.picked ? '[x]' : '[ ]'} \`${i.id}\` ${i.type} (${i.why}, turn ${i.turn}, ~${i.tokens} tokens): ${i.label}`
      return clip([
        `# A story of \`${pick.entry.id}\`: ${pick.entry.year}, ${pick.entry.place}`,
        '',
        `Roll ${roll}: in the manner of **${rolled.style.after}** (\`${rolled.style.id}\`, ${rolled.style.label}); narrator: ${narratorLabel(state, rolled.narrator)} (${rolled.narrator.kind === 'named' ? `\`${rolled.narrator.id}\`` : `vantage \`${rolled.narrator.vantage}\``}).`,
        '',
        `Other styles: ${STORY_STYLES.map((x) => `\`${x.id}\` (${x.after})`).join(', ')}.`,
        `Invented narrators (vantage): ${STORY_VANTAGES.map((v) => `\`${v.id}\` (${v.label})`).join(', ')}.`,
        `People of the entry who could tell it: ${people.map((x) => `${x.name} (\`${x.id}\`)`).join(', ') || 'none'}.`,
        '',
        `Material, picked within ~${pick.budget} tokens ([x]); left out ([ ]):`,
        ...pick.items.map(line),
        '',
        'Then call `story_brief` with `event`, `style`, `narrator` (`invented` with `vantage`, or a person id), the `items` and, optionally, `focus` (which part of the entry) and `roll`.',
      ].join('\n'))
    },
  },
  {
    name: 'story_brief',
    description: 'A short story, step 2 of 3: the brief from the event, style, narrator and items (from `story_pick`). Write the story yourself, then `keep_story` with the same arguments.',
    inputSchema: { type: 'object', properties: storySetupArgs, required: ['event'] },
    run(state, args) {
      const setup = storySetupOf(state, args)
      const brief = setup && storyBrief(state, setup)
      if (!setup || !brief) return refuse('Give an annal entry as `event` (`story_pick`), and a style id if you name one.')
      return clip(`Write the story yourself, then call \`keep_story\` with ${JSON.stringify({ event: setup.event, focus: setup.focus, style: setup.style, narrator: setup.narrator.kind === 'named' ? setup.narrator.id : 'invented', vantage: setup.narrator.vantage, roll: setup.roll, items: brief.items })} and your JSON reply as \`story\`.\n\n---\n\n${brief.prompt}`)
    },
  },
  {
    name: 'keep_story',
    description: 'A short story, step 3 of 3: keep your story (the reply to `story_brief`) in the game, for your own seat, after the same checks as sources (no game words, no numbers or years the annals don\'t have). Changes the game.',
    inputSchema: { type: 'object', properties: { ...storySetupArgs, story: { type: 'string' } }, required: ['event', 'story'] },
    write: true,
    run(state, args, caller) {
      if (!caller?.playerId) return refuse(NO_SEAT)
      const setup = storySetupOf(state, args)
      if (!setup) return refuse('Give the event and the style the story was written from.')
      const built = storyAction(String(args.story ?? ''), state, setup, caller.playerId)
      if (!built.ok) return refuse(`Not kept: ${built.error}`)
      return { text: `Kept the story “${(built.action as { title: string }).title}”.${built.problems.length ? `\n${built.problems.join('\n')}` : ''}`, action: built.action }
    },
  },
  {
    name: 'read_stories',
    description: 'The short stories told of single events: with no number, the list; with a number, that story, its narrator and style, what it invented, and what it was made from.',
    inputSchema: { type: 'object', properties: { number: { type: 'integer' } } },
    run(state, args) {
      const all = state.game.chronicleStories ?? []
      if (args.number === undefined) return all.length ? all.map((x) => `${x.seq}. **${x.title}** (of \`${x.event}\`; ${narratorLabel(state, x.narrator)}; in the manner of ${styleById(x.style)?.after ?? x.style})`).join('\n') : 'No stories yet.'
      const x = all.find((y) => y.seq === num(args.number, 0))
      return x ? clip(`${storyText(x)}\n\n_Liberties: ${x.liberties.join('; ') || 'none listed'}. Made from: ${x.items.join(', ')}._`) : refuse('There is no such story.')
    },
  },
  {
    name: 'delete_story',
    description: 'DESTRUCTIVE: delete a short story by its number (Undo in the game takes it back). To regenerate, delete it, then make it again from `story_pick`.',
    inputSchema: { type: 'object', properties: { number: { type: 'integer' } }, required: ['number'] },
    write: true,
    destructive: true,
    run(state, args, caller) {
      if (!caller?.playerId) return refuse(NO_SEAT)
      const x = (state.game.chronicleStories ?? []).find((y) => y.seq === num(args.number, 0))
      if (!x) return refuse('There is no such story.')
      return { text: `Deleting the story “${x.title}”.`, action: { type: 'CHRONICLE_STORY_DELETE', playerId: caller.playerId, seq: x.seq } }
    },
  },
  {
    name: 'article_brief',
    description: 'Write an encyclopedia (wiki) article on any entity (empire, person, place, thing, thread), from the chapters, the annals and all their sources: returns the brief. Answer it yourself, then call `keep_article` with your reply.',
    inputSchema: { type: 'object', properties: { entity: { type: 'string' }, request: { type: 'string', description: 'Optional: what the article should focus on.' } }, required: ['entity'] },
    run(state, args) {
      const found = findEntity(state, String(args.entity ?? ''))
      if (!found) return refuse(`Nothing in this game is called “${String(args.entity ?? '')}”.`)
      const req = articleRequest(state, found.id, { ...(typeof args.request === 'string' && args.request.trim() ? { request: args.request } : {}) })
      return clip(`Answer this brief yourself, then call \`keep_article\` with entity \`${found.id}\` and your JSON reply as \`article\`.\n\n---\n\n${req.prompt}`)
    },
  },
  {
    name: 'keep_article',
    description: 'Keep an encyclopedia article (your reply to `article_brief`) in the game’s wiki, for your own seat. Changes the game.',
    inputSchema: { type: 'object', properties: { entity: { type: 'string' }, article: { type: 'string' }, request: { type: 'string' } }, required: ['entity', 'article'] },
    write: true,
    run(state, args, caller) {
      if (!caller?.playerId) return refuse(NO_SEAT)
      const found = findEntity(state, String(args.entity ?? ''))
      if (!found) return refuse(`Nothing in this game is called “${String(args.entity ?? '')}”.`)
      const built = articleAction(String(args.article ?? ''), found.id, caller.playerId, typeof args.request === 'string' ? args.request : undefined)
      if (!built.ok) return refuse(`Not kept: ${built.error}`)
      return { text: `Kept the article “${(built.action as { title: string }).title}”.`, action: built.action }
    },
  },
]

/**
 * Read-only tools over the stored chronicle, for a player's own Claude
 * through the room's connector (supabase/functions/chronicle-mcp). Lior,
 * 8 Dec 2026: "connect to a specific room, and ask questions about the
 * narrative". Every note goes in, private ones marked, like the brief.
 */
export const CHRONICLE_TOOLS: ChronicleTool<GameState>[] = [
  {
    name: 'overview',
    description: 'Start here: the game (turn, players and their empires), how far the annals and their sources go, and the encyclopedia articles written so far.',
    inputSchema: { type: 'object', properties: {} },
    run(state) {
      const g = state.game
      const out = [`# 7 Ages: the chronicle so far`, '', `Turn ${g.turn}, ${state.status === 'completed' ? 'game over' : 'in play'}.`, '', '## Players and their empires']
      for (const p of state.players) {
        const empires = Object.values(g.empires).filter((e) => e.owner === p.id)
        out.push(`- ${p.displayName}: ${empires.length ? empires.map((e) => `${e.name} (\`empire:${e.id}\`)`).join(', ') : 'no empire in play'}`)
      }
      if (g.fallen.length) out.push('', `Fallen empires: ${g.fallen.map((f) => f.name).join(', ')}.`)
      out.push('', '## The annals', (g.annals?.length ?? 0) ? `${g.annals!.length} entries, through turn ${g.annals!.at(-1)!.turn}; ${(g.annalSources ?? []).length} sources found about them. Read them with \`list_subjects\`, \`read_annals\` and \`explore_graph\`.` : '_Not written yet._')
      if (g.chronicleEntries.length) {
        out.push('', '## Chapters (written before the chronicle moved to the annals)')
        for (const c of g.chronicleEntries) out.push(`${c.seq}. **${c.title}** (turn ${c.turn}): ${c.summary ?? `${c.text.slice(0, 300)}…`}`)
      }
      const articles = latestArticles(state)
      out.push('', '## Encyclopedia articles')
      out.push(articles.length ? articles.map((a) => `${a.title} (\`${a.entityId}\`)`).join(', ') : '_None yet._')
      return out.join('\n')
    },
  },
  {
    name: 'read_chapter',
    description: 'Older games only: one chapter of the chronicle, whole, by its number (1 is the first). The chronicle is now the annals and their sources; chapters are no longer written.',
    inputSchema: { type: 'object', properties: { number: { type: 'integer', minimum: 1 } }, required: ['number'] },
    run(state, args) {
      const n = num(args.number, 0)
      const c = state.game.chronicleEntries.find((x) => x.seq === n) ?? state.game.chronicleEntries[n - 1]
      return c ? `# ${c.title}\n\n_Turn ${c.turn}_\n\n${clip(chapterText(c))}` : `There is no chapter ${n}; there are ${state.game.chronicleEntries.length}.`
    },
  },
  {
    name: 'read_notebook',
    description: 'The chronicle’s notebook: its cast of characters, places, objects, nicknames, groups and running threads, with their ids.',
    inputSchema: { type: 'object', properties: {} },
    run(state) {
      return clip(state.game.chronicleNotebook ?? '_The notebook is empty._')
    },
  },
  {
    name: 'about',
    description: 'Everything the chronicle holds on one person, empire, place, thing or thread, by id (empire:e3, leader:l7, area:rome, char:…, thread:…) or by name: its encyclopedia article and retelling if any, its notebook lines, and every scene about it.',
    inputSchema: { type: 'object', properties: { entity: { type: 'string' } }, required: ['entity'] },
    run(state, args) {
      const found = findEntity(state, String(args.entity ?? ''))
      if (!found) return `Nothing in this game is called “${String(args.entity ?? '')}”. The overview and the notebook list the names and ids.`
      const out = [`# ${found.name} (\`${found.id}\`)`]
      const article = articleHistory(state, found.id).at(-1)
      if (article) {
        out.push('', `## Encyclopedia: ${article.title}`, '', article.lead)
        for (const [k, v] of article.infobox) out.push(`- ${k}: ${v}`)
        for (const sec of article.sections) out.push('', `### ${sec.heading}`, sec.text)
      }
      const retelling = retellingStatus(state, found.id).latest
      if (retelling) out.push('', `## Retelling: ${retelling.title}`, '', retelling.text)
      const people = found.id.startsWith('empire:') ? peopleIdentities(state).find((p) => `empire:${p.empireId}` === found.id) : undefined
      if (people) out.push('', '## Who they are', ...people.identities.map((x) => `- ${identityLine(x)}`))
      const notes = notebookLines(state, found.id)
      if (notes.length) out.push('', '## In the notebook', ...notes)
      const scenes = segmentsByEntity(state.game.chronicleEntries).get(found.id) ?? []
      out.push('', `## Scenes (${scenes.length})`)
      for (const ref of scenes) out.push('', `### Chapter ${ref.chapter}, turn ${ref.segment.anchor.turn}${ref.segment.dateline ? `, ${ref.segment.dateline}` : ''}`, ref.segment.text)
      return clip(out.join('\n'))
    },
  },
  {
    name: 'search',
    description: 'Find a word or name across the chapters, the notebook, the encyclopedia and the game record. Returns where it appears, with a little context.',
    inputSchema: { type: 'object', properties: { query: { type: 'string' } }, required: ['query'] },
    run(state, args) {
      const q = String(args.query ?? '').trim().toLowerCase()
      if (!q) return 'Search for something.'
      const hits: string[] = []
      const around = (text: string) => {
        const i = text.toLowerCase().indexOf(q)
        return i < 0 ? null : `…${text.slice(Math.max(0, i - 120), i + q.length + 120).replace(/\s+/g, ' ')}…`
      }
      for (const c of state.game.chronicleEntries) {
        for (const seg of c.segments ?? [{ id: `c${c.seq}`, text: c.text }]) {
          const h = around(seg.text)
          if (h) hits.push(`- Chapter ${c.seq} “${c.title}” (${seg.id}): ${h}`)
        }
      }
      for (const a of latestArticles(state)) {
        const h = around([a.lead, ...a.sections.map((x) => x.text)].join('\n'))
        if (h) hits.push(`- Encyclopedia “${a.title}” (\`${a.entityId}\`): ${h}`)
      }
      for (const line of String(state.game.chronicleNotebook ?? '').split('\n')) if (line.toLowerCase().includes(q)) hits.push(`- Notebook: ${line.trim()}`)
      for (const e of state.game.chronicle) if (e.text.toLowerCase().includes(q)) hits.push(`- Record #${e.seq} (turn ${e.turn}): ${e.text}`)
      return hits.length ? clip(`${hits.length} place(s):\n${hits.slice(0, 80).join('\n')}`) : `“${String(args.query)}” isn’t in the chronicle.`
    },
  },
  {
    name: 'read_record',
    description: 'The game record: what happened on the board, event by event, for a range of turns (the facts the chronicle is written from).',
    inputSchema: { type: 'object', properties: { from_turn: { type: 'integer' }, to_turn: { type: 'integer' } } },
    run(state, args) {
      const from = num(args.from_turn, 0)
      const to = num(args.to_turn, state.game.turn)
      const events = state.game.chronicle.filter((e) => e.turn >= from && e.turn <= to)
      return events.length ? clip(events.map((e) => `- #${e.seq} turn ${e.turn} (${e.when}): ${e.text}`).join('\n')) : 'No events in those turns.'
    },
  },
  {
    name: 'read_notes',
    description: 'The players’ notes: their rulers’ thoughts and deliberations, public and private (marked), by turn.',
    inputSchema: { type: 'object', properties: {} },
    run(state) {
      const name = (p: string) => state.players.find((x) => x.id === p)?.displayName ?? p
      const notes = state.game.journal
      return notes.length ? clip(notes.map((n) => `- Turn ${n.turn}, ${name(n.author)}${n.empireId ? ` (as the ${state.game.empires[n.empireId]?.name ?? 'an empire'}${planOccasion(n)})` : ''}${n.private ? ' [private]' : ''}: ${n.text}`).join('\n')) : 'No notes yet.'
    },
  },
  ...SOURCE_TOOLS,
]

const CONNECTOR_INSTRUCTIONS = [
  'This connects you to one room of 7 Ages, a board game of empires rising and falling over seven ages, and to its chronicle: dated annals of everything that happened, the sources found about them (songs, inscriptions, rival versions, later historians), an encyclopedia, podcast episodes and short stories.',
  'Use it to answer the player’s questions about the story. Start with `overview`; read the annals by subject (`list_subjects`, `read_annals`); use `about` for a person, empire, place or thread, `read_chapter` for a chapter of an older game, `search` to find where something is mentioned, `read_record` for what happened on the board and `read_notes` for the rulers’ own thoughts.',
  'The annals and the record are the truth of this world: quote and build on them, keep their names and voices, and say when the chronicle is silent rather than invent events.',
  'The annals are a graph: every empire, person, place and record is a subject with its own meta-annal (its entries and the sources found about them). `list_subjects`, `read_annals` and `explore_graph` read it; `list_records` shows the records themselves (each people’s annals, archive and songs, their keepers, and where they were carried, lost or found: a lost record’s sources are known only as once told). You can also add to it, for the player: reinforce a subject (`start_pass`, then `sources_brief`, then `keep_sources`: you write the critique and the sources yourself from the briefs), answer the player’s own question with sources (`ask_annals`, then `keep_answer`), delete (`delete_sources`, destructive: ask the player first) write encyclopedia articles (`article_brief`, then `keep_article`), make podcast episodes (`podcast_pick`: show the player the list to edit, then `podcast_brief`, then `keep_podcast`; `read_podcasts`, `delete_podcast`), and write short stories of single events told by someone who was there, each in a rolled style modelled on a known author of historical fiction (`story_pick`: show the player the roll and the list, then `story_brief`, then `keep_story`; `read_stories`, `delete_story`). Everything kept is checked against the annals first: sources explain, never change, what happened. Only tools that keep or delete change the game, and only on the player’s own link.',
].join('\n')

// ---------------------------------------------------------------- the server's half

function fixOf(why: string, shape: string): string {
  return `Your reply can't be stored: ${why}\n\nSend it again, whole, ${shape}, with nothing before or after it.`
}

export const chronicleAI: ChronicleAI<GameState> = {
  tools: CHRONICLE_TOOLS,
  connectorInstructions: CONNECTOR_INSTRUCTIONS,

  // Due when a full round ends, while the automatic chronicle is on.
  chapterDue(before, after) {
    return autoChronicleOn(after) && roundEnded(before, after)
  },

  // Other players' private notes: a redacted view drops them, and the chronicle is written from everyone's (Lior, 7 Dec 2026).
  hiddenContext(state, viewer) {
    const hidden = state.game.journal.filter((n) => n.private && n.author !== viewer)
    if (!hidden.length) return ''
    const name = (p: string) => state.players.find((x) => x.id === p)?.displayName ?? p
    const lines = hidden.map((n) => `- ${name(n.author)}${n.empireId ? ` (as the ${state.game.empires[n.empireId]?.name ?? 'an empire'}${planOccasion(n)})` : ''} [private], turn ${n.turn}: ${n.text}`)
    return ['## The other rulers’ private notes', '', 'Written privately by the other players (the brief above could not show them). Use them like the other notes: as the inner life of their rulers.', '', ...lines].join('\n')
  },

  keep(kind, reply, state, context, playerId, fixed) {
    const ctx = (context ?? {}) as { through?: number; entityId?: string; covers?: string[]; request?: unknown }
    if (kind === 'ask') return { ok: true, action: null, text: reply.trim() }
    if (kind === 'chapter') {
      const through = ctx.through
      if (typeof through !== 'number') return { ok: false, error: 'The brief’s context is missing.' }
      if (coveredEvent(state) >= through) return { ok: false, error: `A chapter through event ${coveredEvent(state)} is already in the game.` }
      if (through > lastEvent(state)) return { ok: false, error: 'The game record is shorter than the brief (a move was taken back).' }
      const parsed = parseChronicleReply(reply, state)
      if (parsed.errors.length || !parsed.text.trim()) {
        const why = parsed.errors.length ? parsed.errors.join(' ') : 'The reply has no chapter.'
        return { ok: false, error: why, fix: fixOf(why, 'as one valid JSON object in the shape the brief asks for') }
      }
      const action: GameAction = {
        type: 'CHRONICLE',
        playerId,
        title: parsed.title,
        text: parsed.segments ? '' : parsed.text,
        coversThroughEvent: through,
        ...(parsed.notebook ? { notebook: parsed.notebook } : {}),
        ...(parsed.summary ? { summary: parsed.summary } : {}),
        ...(parsed.segments ? { segments: parsed.segments } : {}),
        ...(parsed.imagePrompts ? { imagePrompts: parsed.imagePrompts } : {}),
        auto: true,
      }
      return { ok: true, action, text: parsed.title }
    }
    // A Frame (chronicleFrame.ts, the framed period): only shown; the view checks it (it holds the feed the check needs) and builds the telling from it.
    if (kind === 'frame') return { ok: true, action: null, text: reply.trim() }
    if (kind === 'annals') {
      const through = ctx.through
      const c = ctx as { only?: unknown; told?: unknown }
      const only = Array.isArray(c.only) && c.only.every((x) => typeof x === 'number') ? (c.only as number[]) : undefined
      if (typeof through !== 'number') return { ok: false, error: 'The brief’s context is missing.' }
      if (annalsThrough(state) >= through) return { ok: false, error: `The annals already reach event ${annalsThrough(state)}.` }
      if (through > lastEvent(state)) return { ok: false, error: 'The game record is shorter than the brief (a move was taken back).' }
      const built = annalsAction(reply, state, through, playerId, undefined, true, only)
      if (!built.ok) return { ok: false, error: built.error, fix: annalsFixRequest(built.parsed) }
      // A framed telling (one empire action): its own checks, as the lab's keepTold; asked once, then kept as it is.
      if (c.told === true && only && !fixed) {
        const problems = [...toldProblems(built.parsed.entries, built.parsed.ledger ?? annalsLedger(state)), ...grudgeProblems(state, grudgesFed(state, undefined, only), built.parsed.ledger)]
        const fix = toldFixRequest(problems)
        if (fix) return { ok: false, error: problems.join(' '), fix }
      }
      return { ok: true, action: built.action, text: `${built.parsed.entries.length} annal entries` }
    }
    if (kind === 'arcs') {
      const built = arcsAction(reply, state, playerId, true)
      if (!built.ok) return { ok: false, error: built.error, fix: fixOf(built.error, 'as one JSON object in the shape the brief asks for') }
      return { ok: true, action: built.action, text: `${built.parsed.entries.length} arc entries` }
    }
    if (kind === 'critique') {
      const c = ctx as { empire?: string }
      if (typeof c.empire !== 'string') return { ok: false, error: 'The critique’s context is missing.' }
      const parsed = parseCritiqueReply(reply, state, c.empire, passMeta(state, c.empire, 'critique', { mode: 'two-call', layer: nextPass(state, c.empire)?.layer ?? 1 }))
      if (!parsed.points.length && parsed.errors.length) return { ok: false, error: parsed.errors.join(' '), fix: fixOf(parsed.errors.join(' '), 'as one valid JSON object in the shape the brief asks for') }
      return { ok: true, action: null, text: reply.trim() }
    }
    if (kind === 'sources') {
      const c = ctx as { empire?: string; throughTurn?: number; layer?: number; points?: AnnalCritiquePoint[]; renamed?: Record<string, string> }
      if (typeof c.empire !== 'string' || typeof c.throughTurn !== 'number') return { ok: false, error: 'The sources’ context is missing.' }
      const pass = nextPass(state, c.empire)
      if (!pass || pass.throughTurn !== c.throughTurn || pass.layer !== (c.layer ?? 1)) return { ok: false, error: 'This empire’s annals were reinforced meanwhile.' }
      const built = sourcesAction(reply, state, c.empire, Array.isArray(c.points) ? c.points : [], c.renamed ?? {}, playerId, true)
      if (!built.ok) return { ok: false, error: built.error, fix: fixOf(built.error, 'as one valid JSON object in the shape the brief asks for') }
      return { ok: true, action: built.action, text: `${built.parsed.sources.length} sources` }
    }
    if (kind === 'question') {
      const c = ctx as { empire?: string; question?: string; askedBy?: string }
      if (typeof c.empire !== 'string' || typeof c.question !== 'string') return { ok: false, error: 'The question’s context is missing.' }
      const built = questionAction(reply, state, c.empire, c.question, c.askedBy ?? playerId, true)
      if (!built.ok) return { ok: false, error: built.error, fix: fixOf(built.error, 'as one valid JSON object in the shape the brief asks for') }
      return { ok: true, action: built.action, text: `${built.parsed.sources.length} sources` }
    }
    if (kind === 'podcast') {
      const c = ctx as { request?: string; items?: string[] }
      if (typeof c.request !== 'string' || !Array.isArray(c.items)) return { ok: false, error: 'The episode’s context is missing.' }
      const built = podcastAction(reply, c.request, c.items, playerId)
      if (!built.ok) return { ok: false, error: built.error, fix: fixOf(built.error, 'as one valid JSON object in the shape the brief asks for') }
      return { ok: true, action: built.action, text: (built.action as { title: string }).title }
    }
    if (kind === 'shortStory') {
      const c = ctx as Partial<StorySetup>
      if (typeof c.event !== 'string' || typeof c.style !== 'string' || !c.narrator || !Array.isArray(c.items)) return { ok: false, error: 'The story’s context is missing.' }
      const built = storyAction(reply, state, c as StorySetup, playerId)
      if (!built.ok) return { ok: false, error: built.error, fix: fixOf(built.error, 'as one valid JSON object in the shape the brief asks for') }
      return { ok: true, action: built.action, text: (built.action as { title: string }).title }
    }
    if (kind === 'retell') {
      if (typeof ctx.entityId !== 'string') return { ok: false, error: 'The retelling’s context is missing.' }
      const parsed = parseRetellingReply(reply)
      if (!parsed.text.trim()) return { ok: false, error: 'The retelling is empty.', fix: fixOf('it is empty', 'as Markdown: “# Title”, then the account') }
      const action: GameAction = { type: 'CHRONICLE_RETELLING', playerId, entityId: ctx.entityId, coversSegments: Array.isArray(ctx.covers) ? ctx.covers.filter((x): x is string => typeof x === 'string') : [], title: parsed.title, text: parsed.text }
      return { ok: true, action, text: parsed.title }
    }
    if (kind === 'article') {
      if (typeof ctx.entityId !== 'string') return { ok: false, error: 'The article’s context is missing.' }
      const built = articleAction(reply, ctx.entityId, playerId, typeof ctx.request === 'string' ? ctx.request : undefined)
      if (!built.ok) return { ok: false, error: built.error, fix: fixOf(built.error, 'as one valid JSON object in the shape asked for') }
      return { ok: true, action: built.action, text: (built.action as { title: string }).title }
    }
    return { ok: false, error: `Unknown request: ${kind}.` }
  },
}
