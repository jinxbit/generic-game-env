// The storylines run (a recipe of stage "storylines"): one story per thread
// that runs through many turns, in place of the annals (Lior, 22 Dec 2026:
// "Build it on nic, off by default"). The engine side, and why, is
// packages/seven-ages/src/chronicleTellings.ts.
//
// After Translate (stage 1), with no AI, the engine finds the game's threads
// (chronicleStorylines.ts), picks the best (six, or the recipe's `count`)
// and casts each: threads.json at the top of the run, threads.md to read.
// threads.json is yours to edit: the run keeps an edited one (it differs from
// threads.engine.json, what the engine made last), and only the stories whose
// threads you changed are written again.
//
// Then one pass per thread (storylinesRun.ts runs them), all at once, in 4-formats/storyline/<thread>/,
// with the recipe's steps like any other pass: so its steps are edited,
// marked, compared and judged as the formats are. Two recipes tell the same
// threads: `storylines` (one call: the thread and its cast) and
// `storylines-as-witnesses` (the turn of the same thread told as the
// witnesses recipe tells an event today), to set one against the other.
//
// Threads built from orders taken back or from a ruler's beliefs are private
// to that ruler's player until the game ends (CastStoryline.secretTo). The
// lab reads finished or your own exports, so it only marks them.
import { accountChecks, cultureBrief, frameBrief, FRAME_SYSTEM, gameWords, historyBrief, nameSheet, parseFrameReply, readStorylineReply, settingBrief, storylineBrief, storylineHistory, storylineRecord, witnessBrief, worldAge, worldBrief, worldRecord, yearText, type CastStoryline, type TurnSpan, type WitnessEntry } from '@game-platform/seven-ages/lab'
import type { FormatChecks } from './formats.ts'
import type { Output, PassContext, Transform, TransformResult } from './transforms.ts'

/** What a storyline pass knows beyond the pass: the cast thread, and the years. */
export interface StorylineContext {
  cast: CastStoryline
  spans: TurnSpan[]
  /** The engine's words for each told event (Translate). */
  told: Map<number, string>
  /** The account the witnesses would give of the thread's turn (`storylines-as-witnesses`). */
  entry: WitnessEntry | null
}

export const json = (v: unknown) => JSON.stringify(v, null, 2) + '\n'
const failed = (why: string): TransformResult => ({ output: { text: '' }, files: {}, failed: why })
const brief = (b: { prompt: string; system: string }, data: Record<string, unknown> = {}): TransformResult => ({ output: { text: b.prompt, system: b.system, data }, files: { 'output.md': b.prompt, 'system.md': b.system } })

function storyOf(ctx: PassContext): StorylineContext {
  if (!ctx.storyline) throw new Error('A storylines transform runs in a storylines pass.')
  return ctx.storyline
}

/** The period's years, as the witnesses' briefs give them. */
const yearsOf = (spans: TurnSpan[]) => (turn: number) => {
  const s = spans.find((x) => x.turn === turn)
  return s ? `c. ${yearText(s.from)} to c. ${yearText(s.to)}` : ''
}

const thread: Transform = {
  name: 'storylineThread',
  stage: 'storylines',
  description: "One thread's record (engine, no AI; chronicleTellings.ts storylineRecord): its events in order with their years and rulers, what else came about at its turn, and the orders that were taken back. The same for every recipe, so the judge holds every telling to it. Recipe option count: how many threads the run tells (6).",
  options: [{ name: 'recalled', label: 'Orders taken back', question: 'A thread also tells what almost happened: the marches and plans a ruler gave and then took back.' }, { name: 'history', label: 'History in motion', question: 'Give the thread step by step: what had been building before each event, the event in detail, and what it set going; then tell it as history (hands, an inquiry or a house through the generations), about 1,000 words.' }, { name: 'worlds', label: 'Whole histories', question: 'Tell the game\'s histories in place of single threads: one for each group of peoples that affected each other, even through others, each ending where it meets another.' }, { name: 'scenes', label: 'Turning points up close', question: 'With whole histories: the engine picks the moments each turns on and gives the writer two people there, what they want, a thing between them and the hour; the rest of the record comes as bare notes, so its sentences are not repeated.' }],
  run: (ctx) => {
    const { cast, spans } = storyOf(ctx)
    const text = cast.kind === 'world' ? worldRecord(ctx.state, cast, spans, ctx.feed) : cast.history ? storylineHistory(ctx.state, cast, spans, ctx.feed) : storylineRecord(ctx.state, cast, spans)
    return { output: { text }, files: { 'output.md': text, 'thread.json': json(cast) } }
  },
}

const tellingBrief: Transform = {
  name: 'storylineBrief',
  stage: 'storylines',
  description: "The brief for a thread's story: the record it is given, then the cast the engine rolled (where it turns, the teller and what they stand to lose, what the reader knows and they do not, the listener, the thing that passes through the events, the form and length). A thread cast as history (storylineThread.history) gets its own brief: the steps, the peoples, the slow change and the shape (chronicleProcess.ts).",
  run: (ctx, inputs) => {
    const { cast } = storyOf(ctx)
    if (cast.kind === 'world') return brief(worldBrief(cast, inputs[0]?.text ?? ''))
    return brief((cast.history ? historyBrief : storylineBrief)(ctx.state, cast, inputs[0]?.text ?? ''))
  },
}

const entryOf = (ctx: PassContext) => storyOf(ctx).entry
const NO_ENTRY = 'No event of this thread is one the witnesses give an account of.'

const witnessCulture: Transform = {
  name: 'threadCulture',
  stage: 'storylines',
  description: "The witnesses' culture brief for the people of the account the witnesses plan would give of the thread's turn.",
  run: (ctx) => {
    const e = entryOf(ctx)
    return e ? brief(cultureBrief(ctx.state, e.people, worldAge(ctx.state, e.turn))) : failed(NO_ENTRY)
  },
}

const witnessSetting: Transform = {
  name: 'threadSetting',
  stage: 'storylines',
  description: "The witnesses' setting brief for that account's author. Reads the culture sheet.",
  run: (ctx, [culture]) => {
    const e = entryOf(ctx)
    const { spans, told } = storyOf(ctx)
    return e ? brief(settingBrief(ctx.state, e, { culture: culture?.text ?? '', years: yearsOf(spans)(e.turn), told })) : failed(NO_ENTRY)
  },
}

const frameOptions = (ctx: PassContext) => ({ only: ctx.only ?? [], feed: ctx.feed, noHindsight: true })

const witnessFrame: Transform = {
  name: 'threadFrame',
  stage: 'storylines',
  description: "The annals' Frame of the account's action, when that account would get one (a ruler, or someone near the decision); else the frame call is skipped.",
  run: (ctx) => {
    const e = entryOf(ctx)
    if (!e) return failed(NO_ENTRY)
    const b = e.frame !== 'none' && ctx.only?.length ? frameBrief(ctx.state, frameOptions(ctx)) : null
    if (b) return brief({ prompt: b.prompt, system: FRAME_SYSTEM })
    const text = 'This account gets no reasons: its author was not near the decision.\n'
    return { output: { text, data: { skip: true } }, files: { 'output.md': text } }
  },
}

const witnessTelling: Transform = {
  name: 'threadWitness',
  stage: 'storylines',
  description: "The witnesses' own brief for the account. Reads the culture sheet, the setting and the frame.",
  run: (ctx, [culture, setting, frame]) => {
    const e = entryOf(ctx)
    if (!e) return failed(NO_ENTRY)
    const { spans, told } = storyOf(ctx)
    const years = yearsOf(spans)
    const parsed = frame?.text ? parseFrameReply(frame.text, ctx.state, frameOptions(ctx)) : null
    return brief(witnessBrief(ctx.state, e, { setting: setting?.text ?? '', culture: culture?.text ?? '', names: nameSheet(ctx.state, e.turn, years), years: years(e.turn), told, frame: parsed && !parsed.errors.length ? parsed : null }))
  },
}

const keep: Transform = {
  name: 'keepStoryline',
  stage: 'storylines',
  description: 'Keeps a story: a title line, then the piece; notes game words and a length far from the one asked. Nothing is stored in the game.',
  keeps: true,
  check: (ctx, reply) => {
    const { errors } = readStorylineReply(reply, storyOf(ctx).cast.words)
    return errors.length ? `Your reply can't be kept: ${errors.join(' ')} Send the whole piece again in that shape.` : null
  },
  run: (ctx, inputs: Output[]): TransformResult => {
    const { cast, entry } = storyOf(ctx)
    const r = readStorylineReply(inputs.at(-1)?.text ?? '', cast.words)
    // The witnesses' own checks for their accounts' length and form; ours for a telling.
    const problems = entry ? accountChecks(inputs.at(-1)?.text ?? '', gameWords).problems : r.problems
    const checks: FormatChecks = { kind: 'storyline', about: cast.gist, title: r.title, words: r.words, material: { entries: cast.beats.length, sources: 0 }, references: 0, gameWords: r.gameWords, problems, errors: r.errors }
    const notes = [...r.errors.map((e) => `- **Error:** ${e}`), ...problems.map((p) => `- Problem: ${p}`), ...(r.gameWords.length ? [`- Game words: ${r.gameWords.join(', ')}`] : [])]
    const result = [`<!-- ${ctx.pass}: ${cast.gist}; ${r.words} words -->`, '', ...(notes.length ? [...notes, ''] : []), `# ${r.title}`, '', r.text, ''].join('\n')
    return { output: { text: result }, files: { 'parsed.json': json({ title: r.title, text: r.text }), 'checks.json': json(checks), 'result.md': result }, ...(r.errors.length ? { failed: r.errors.join(' ') } : {}), formatChecks: checks }
  },
}

export const STORYLINE_TRANSFORMS: Record<string, Transform> = Object.fromEntries([thread, tellingBrief, witnessCulture, witnessSetting, witnessFrame, witnessTelling, keep].map((t) => [t.name, t]))
