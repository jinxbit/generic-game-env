// The blind judge (the design's third layer of metrics): which of two runs
// told a turn's annals better, judged the way the annal-sources experiment
// judged them, made repeatable.
//
// - Blind: the judge sees two accounts as X and Y, never which run, recipe or
//   model wrote them, with the engine's brief for that turn (what both were
//   told from) so it can judge grounding.
// - Both orders: every turn is judged twice, A as X and then B as X. A
//   winner is named only when both orders prefer the same run and the score
//   gap is wider than the noise band; otherwise the turn is "noise" (both
//   orders lean the same way, by less than the band) or "split" (they
//   disagree).
// - The noise band: each account is scored twice (once as X, once as Y), so
//   the difference between its two totals is the judge's own noise. The band
//   is the mean of those differences in this comparison, re-measured every
//   time; until four have been measured it is at least the ±2 of 50 measured
//   on 9 Dec 2026.
// - One rubric for the annals, the same every time so scores stay
//   comparable: five criteria scored 1 to 10, 50 in all. A sources pass is
//   scored on the sources rubric, and a format (stage 4: a story, an
//   episode, an article) on the formats rubric, with the brief its run sent;
//   a storyline on the storylines rubric, with its thread's history (the
//   first step's output, the same for every recipe), never the brief.
// - Lior's own marks (1 to 5 per turn of a run, marks.json) are the ground
//   truth: the report says how often the judge agreed with them.
//
// It is a writer like any other (writers.ts): api calls Claude; manual
// writes each brief and waits for a pasted reply.md, and judging again picks
// it up. A reply is reused while its brief is unchanged, so judging again
// after marking or after one run changed costs only the turns that changed.
// Everything is kept in <runs>/compares/<A>--<B>/judge/: per turn and order
// system.md, brief.md, reply.md, verdict.json, metrics.json, step.json; and
// judge.json and judge.md for the whole comparison.
import { existsSync, readdirSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { CACHE_MARK, type AnnalEntry, type AnnalSource } from '@game-platform/seven-ages/lab'
import { formatAccount } from './formats.ts'
import { hashOf } from './game.ts'
import { itemKey, itemLabel, pairKey, stageOf, type Stage } from './items.ts'
import { passLayout } from './layout.ts'
import { estimateTokens, type CallMetrics } from './metrics.ts'
import { readJson, readText, runConfig, writeJson, writeText } from './store.ts'
import type { Writer } from './writers.ts'

export { itemKey, itemLabel, stageOf, type Stage } from './items.ts'

export const JUDGE_VERSION = 'judge-4'

/** The annals rubric (the design's Metrics, 3): five criteria, 1 to 10 each. */
export const CRITERIA = [
  { key: 'grounded', label: 'Grounded', about: 'Grounded in the record: every event of the engine\'s brief told, nothing told that the brief does not allow; outcomes, places, who took part and dates kept.' },
  { key: 'register', label: 'Register', about: 'Annals register: dry, dated, factual entries; no motives, predictions or flourishes beyond what an annalist would write and its brief gives (a motive its brief supplies, such as a frame under an event, is sourced).' },
  { key: 'causes', label: 'Causes', about: 'Causes told through material detail: what was done, carried, built, lost; not through abstract summary.' },
  { key: 'fresh', label: 'Fresh', about: 'Fresh: no stock devices (omens, a priestess\'s word, a fever-dead heir, winter stores drawing raiders) and no shapes repeated from entry to entry.' },
  { key: 'readable', label: 'Readable', about: 'Readable by someone who knows nothing of the game: no game words, nothing that needs the board to understand.' },
] as const

/** The invented annals' rubric (the design's Metrics, 3), for a sources pass: five criteria, 1 to 10 each. */
export const SOURCES_CRITERIA = [
  { key: 'canon', label: 'Canon kept', about: 'Canon kept: the sources explain the annals and never change them (no outcome, date, number, place or who held what that the meta-annal does not allow).' },
  { key: 'answered', label: 'Weaknesses answered', about: 'The weaknesses a careful reader would find in the [WINDOW] entries (gaps, missing motives or people, hard-to-believe things, flat entries) are answered, the ones that matter most first.' },
  { key: 'voices', label: 'Voices', about: 'Variety of voices and forms: different keepers, kinds (song, inscription, later historian, rival) and confidences, each written in its own voice.' },
  { key: 'tension', label: 'Tension', about: 'Tension between sources where it fits: a rival version, a disputed claim, a rumour, without contradicting the annals.' },
  { key: 'opens', label: 'Opens questions', about: 'Opens questions a later layer can take up (a person named, a cause that needs its own cause), built from this people\'s own material, with no stock devices.' },
] as const

/** The formats' rubric (stage 4: a short story, a podcast episode, an encyclopedia article): five criteria, 1 to 10 each. */
export const FORMATS_CRITERIA = [
  { key: 'faithful', label: 'Faithful', about: "Faithful to the annals: every fact the material gives is kept (who, where, when, how many, who won, lost and held what); nothing told changes that history or adds an event; what is invented stays small (no ruler, captain or deed the annals would have recorded)." },
  { key: 'form', label: 'The form', about: "The form done well: a story stays inside one event and one person's place in it, opens in a moment and ends on an image, not a moral; an episode is a real conversation between its hosts that explains, argues and keeps a listener; an article is dry, neutral and built like a Wikipedia history article." },
  { key: 'voice', label: 'Voice', about: "The voice the brief asks for (a story's style and narrator, the hosts, the encyclopedia's register), held throughout and its own, not a generic historical voice." },
  { key: 'material', label: 'Material', about: "Uses its material: draws on the entries (and sources, where it has them) that matter, makes causes and people of them, neither restating a few lines nor padding." },
  { key: 'reader', label: 'For the reader', about: "For a reader who knows nothing of the game: no game words, nothing that needs the board; fresh, with no stock devices (omens, last words, a dawn of hope); worth reading to the end." },
] as const

/**
 * The storylines' rubric (one thread that runs through many turns, told once): five criteria, 1 to 10 each.
 * Process and detail since judge-4 (22 Dec 2026): judge-3 asked for context and voice, and preferred
 * stories Lior found short of both detail and history.
 */
export const STORYLINES_CRITERIA = [
  { key: 'faithful', label: 'Faithful', about: "Faithful to the thread's history: its events, their order, who did what to whom and who won are kept. People, scenes and private matters may be invented freely; a public event the history doesn't have may not." },
  { key: 'people', label: 'People', about: 'Peoples act through persons: someone wants something, stands to lose something and does something about it, and is a particular person rather than a type.' },
  { key: 'process', label: 'Process of history', about: 'History is felt in motion: each event grows out of the ones before through what people did about them, slow change and sudden breaks both show, and consequences outlive those who caused them. Events set side by side, or tied together only by an object handed along, score low.' },
  { key: 'detail', label: 'Detail', about: 'Dense with concrete particulars that belong to this place, people and century and carry meaning; not decoration, and not details that would fit any ancient story.' },
  { key: 'reader', label: 'For the reader', about: 'Worth reading to the end by someone who knows nothing of the game: a voice of its own held throughout, fresh, with no stock devices and no game words, and an ending that stays with them.' },
] as const

const CRITERIA_BY_STAGE = { annals: CRITERIA, sources: SOURCES_CRITERIA, formats: FORMATS_CRITERIA, storylines: STORYLINES_CRITERIA } as const

export type Criterion = (typeof CRITERIA)[number]['key'] | (typeof SOURCES_CRITERIA)[number]['key'] | (typeof FORMATS_CRITERIA)[number]['key'] | (typeof STORYLINES_CRITERIA)[number]['key']
export type Scores = Partial<Record<Criterion, number>>

export const criteriaOf = (stage: Stage) => CRITERIA_BY_STAGE[stage]


/** The ±2 of 50 measured on 9 Dec 2026, used until a comparison has measured enough of its own. */
export const PRIOR_BAND = 2
const MIN_SAMPLES = 4

function judgeSystem(stage: Stage): string {
  const crit = criteriaOf(stage)
  const intro = stage === 'sources'
    ? "You judge two sets of sources written for the same meta-annal of a people's annals (oral traditions, inscriptions, later historians, rivals' versions that came to light about it), each by a different writer from the same brief. The annals are fixed; sources only explain them."
    : stage === 'formats'
      ? "You judge two pieces of the same kind (a short story, a podcast episode's script, or an encyclopedia article) written for the players of a game from its world's annals, each by a different writer from its brief. The annals are fixed history; a piece tells them in its own form."
      : stage === 'storylines'
        ? "You judge two short pieces about the same thread of an invented ancient world's history, by two different writers. The thread's events are fixed; how it is told, by whom and which part is dwelt on is the writer's choice. Each writer had the thread's history below, and chose what to tell of it."
        : "You judge two accounts of the same stretch of a people's annals, written from the same brief by two different writers."
  return `${intro} You do not know which writer is which, and the order they are shown in means nothing.

Score each on five criteria, 1 to 10 each (10 = as good as such ${stage === 'sources' ? 'sources' : stage === 'formats' || stage === 'storylines' ? 'pieces' : 'annals'} get; 5 = adequate; 1 = fails it):

${crit.map((c) => `- ${c.key}: ${c.about}`).join('\n')}

Score each account on its own merits first, then say which you prefer. Prefer "tie" when neither is better by enough to matter to a reader. Do not reward length for its own sake, nor the account shown first.

Reply with one JSON object in a \`\`\`json block, nothing else:

\`\`\`json
{
  "X": { ${crit.map((c) => `"${c.key}": 0`).join(', ')}, "stockDevices": ["…"], "canonBreaches": ["…"] },
  "Y": { ${crit.map((c) => `"${c.key}": 0`).join(', ')}, "stockDevices": ["…"], "canonBreaches": ["…"] },
  "prefers": "X" | "Y" | "tie",
  "margin": "slight" | "clear" | "strong",
  "why": "two or three sentences: what decided it"
}
\`\`\`

canonBreaches: anything an account tells that the brief contradicts or does not allow (an outcome, a number, a place, who took part). stockDevices: stock devices it leans on. Empty lists when there are none.`
}

/** The judge's system prompt for the annals (and `judgeSystem('sources')` for a sources pass). */
export const JUDGE_SYSTEM = judgeSystem('annals')
export const SOURCES_JUDGE_SYSTEM = judgeSystem('sources')
export const FORMATS_JUDGE_SYSTEM = judgeSystem('formats')
export const STORYLINES_JUDGE_SYSTEM = judgeSystem('storylines')
const SYSTEMS: Record<Stage, string> = { annals: JUDGE_SYSTEM, sources: SOURCES_JUDGE_SYSTEM, formats: FORMATS_JUDGE_SYSTEM, storylines: STORYLINES_JUDGE_SYSTEM }
const systemOf = (stage: Stage) => SYSTEMS[stage]

/**
 * The brief for one turn in one order. `material` is the brief the writers
 * were sent; when X and Y were sent different briefs (one run's brief was
 * edited), give `materialY` too: each is shown above its own account, and
 * each account is held to its own brief.
 */
export function judgeBrief(material: string, x: string, y: string, stage: Stage = 'annals', materialY?: string): string {
  const [what, account] = stage === 'sources' ? ['The meta-annal', 'Sources'] : stage === 'formats' ? ['The brief', 'Piece'] : stage === 'storylines' ? ["The thread's history", 'Piece'] : ['The brief', 'Account']
  const told = stage === 'sources' ? 'wrote sources for' : stage === 'storylines' ? 'told a thread of' : 'were given'
  // The shared brief first and marked for caching, so the second order reads it from the cache.
  if (materialY === undefined || materialY.trim() === material.trim()) return `# ${what} both writers ${told}\n\n${material.trim()}\n\n${CACHE_MARK}# ${account} X\n\n${x.trim()}\n\n# ${account} Y\n\n${y.trim()}\n`
  // Both briefs first, in an order that hides which run is which and is the same in both orders (so the second reads them from the cache), then the accounts.
  const [p, q] = [material.trim(), materialY.trim()].sort()
  const from = (m: string) => (m.trim() === p ? 'P' : 'Q')
  return `The two writers were given different briefs, P and Q. Hold each account to its own: what one brief binds (a lens, an outcome, a name, a motive it supplies) binds only the account written from it.\n\n# ${what} P\n\n${p}\n\n# ${what} Q\n\n${q}\n\n${CACHE_MARK}# ${account} X (written from ${what.toLowerCase()} ${from(material)})\n\n${x.trim()}\n\n# ${account} Y (written from ${what.toLowerCase()} ${from(materialY)})\n\n${y.trim()}\n`
}

export interface JudgedAccount extends Scores { stockDevices: string[]; canonBreaches: string[] }
export interface JudgeReply { X: JudgedAccount; Y: JudgedAccount; prefers: 'X' | 'Y' | 'tie'; margin: string; why: string }

/** Reads a judge's reply, or says what is wrong with it. */
export function parseJudgeReply(reply: string, stage: Stage = 'annals'): JudgeReply {
  const fenced = /```(?:json)?\s*([\s\S]*?)```/.exec(reply)?.[1]
  const raw = fenced ?? reply.slice(reply.indexOf('{'), reply.lastIndexOf('}') + 1)
  let data: Partial<JudgeReply>
  try {
    data = JSON.parse(raw) as Partial<JudgeReply>
  } catch {
    throw new Error('The judge\'s reply has no JSON object.')
  }
  const account = (k: 'X' | 'Y'): JudgedAccount => {
    const a = data[k] as Partial<JudgedAccount> | undefined
    if (!a) throw new Error(`The judge's reply has no ${k}.`)
    for (const c of criteriaOf(stage)) {
      const v = a[c.key]
      if (typeof v !== 'number' || v < 1 || v > 10) throw new Error(`The judge's ${k}.${c.key} is not a score from 1 to 10.`)
    }
    return { ...(a as Scores), stockDevices: Array.isArray(a.stockDevices) ? a.stockDevices.map(String) : [], canonBreaches: Array.isArray(a.canonBreaches) ? a.canonBreaches.map(String) : [] }
  }
  const prefers = data.prefers === 'X' || data.prefers === 'Y' ? data.prefers : 'tie'
  return { X: account('X'), Y: account('Y'), prefers, margin: String(data.margin ?? ''), why: String(data.why ?? '') }
}

/** Every rubric's keys, once each (two rubrics may share one). */
const ALL_KEYS = [...new Set(Object.values(CRITERIA_BY_STAGE).flatMap((cs) => cs.map((c) => c.key as Criterion)))]

/** An account's total, of 50: the sum of whichever rubric's scores it has. */
export const total = (s: Scores) => ALL_KEYS.reduce((n, k) => n + (s[k] ?? 0), 0)

/** One order of one turn: A shown as X (`a-first`) or B shown as X (`b-first`). */
export type Order = 'a-first' | 'b-first'

/** One order's verdict, turned back from X/Y into A/B. */
export interface OrderVerdict {
  order: Order
  status: 'judged' | 'waiting' | 'failed'
  why?: string
  a?: JudgedAccount
  b?: JudgedAccount
  prefers?: 'A' | 'B' | 'tie'
  margin?: string
  reason?: string
  metrics?: CallMetrics | null
  reused?: boolean
  /** The judge's reasoning summary, as read for the page (never stored in judge.json). */
  thinking?: string
}

export type Winner = 'A' | 'B' | 'noise' | 'split' | 'same' | 'pending'

/** One item judged: an annals turn, or a sources pass (one subject after a turn). */
export interface JudgedTurn {
  pass: string
  turn: number
  stage: Stage
  /** A sources pass's subject. */
  subject?: string
  /** The two runs kept the same text for this turn: nothing to judge. */
  same?: boolean
  /** The engine's briefs differ between the runs: judged against A's. */
  briefsDiffer?: boolean
  orders: OrderVerdict[]
  /** Mean totals over both orders (of 50), and B minus A. */
  totalA?: number
  totalB?: number
  gap?: number
  winner: Winner
  /** Which way the orders leaned, for a turn within the noise band. */
  leans?: 'A' | 'B'
  /** Lior's marks of this turn in each run, when he gave them. */
  marks?: { a?: number; b?: number }
}

export interface JudgeReport {
  a: { id: string; label: string }
  b: { id: string; label: string }
  version: string
  model: string
  at: string
  turns: JudgedTurn[]
  noise: { band: number; measured: number | null; samples: number; prior: boolean }
  totals: { a: number; b: number; noise: number; split: number; same: number; pending: number; usd: number | null; input: number; output: number; estimated: boolean }
  /** Turns where Lior marked the two runs differently and the judge named a winner: how many it got his way. */
  agreement: { turns: number; agreed: number }
  /** The criteria's means over judged turns, per run. */
  criteria: { stage: Stage; key: Criterion; label: string; a: number; b: number }[]
}

/** Per-turn marks (1 to 5) Lior gave a run, from its marks.json. */
export function turnMarks(runs: string, id: string): Record<string, { mark: number; note?: string }> {
  return readJson<{ turns?: Record<string, { mark: number; note?: string }> }>(join(runs, id, 'marks.json'))?.turns ?? {}
}

/** A run's pass folders: its annals turns (or actions), then its sources passes, then its formats. */
function foldersOf(runs: string, id: string): string[] {
  const dir = join(runs, id, '2-annals')
  const annals = existsSync(dir) ? readdirSync(dir).filter((n) => n.startsWith('turn-')).sort().map((n) => `2-annals/${n}`) : []
  const sub = (d: string) => (existsSync(d) ? readdirSync(d).filter((n) => !n.includes('.')).sort() : [])
  const nested = (stage: string) => sub(join(runs, id, stage)).flatMap((t) => sub(join(runs, id, stage, t)).map((x) => `${stage}/${t}/${x}`))
  return [...annals, ...nested('3-sources'), ...nested('4-formats')]
}

/** A run's passes as the judge lines them up: a run by empire action's only pass in a turn as that turn (pairKey). */
function passesOf(runs: string, id: string): string[] {
  const all = foldersOf(runs, id)
  return all.map(pairKey(all))
}

/** The run's own folder for a pass the judge names (a turn may be a run by action's `turn-04-e69`). */
export function passIn(runs: string, id: string, pass: string): string {
  const all = foldersOf(runs, id)
  const key = pairKey(all)
  return all.find((p) => key(p) === pass) ?? pass
}

/** A turn's kept annals as the judge reads them: the entries' dates, places and text, nothing about how they were made. */
export function keptAccount(runs: string, id: string, named: string): string | null {
  const pass = passIn(runs, id, named)
  if (stageOf(pass) === 'storylines') return readJson<{ text: string }>(join(runs, id, passLayout(join(runs, id), pass).keep, 'parsed.json'))?.text.concat('\n') ?? null
  if (stageOf(pass) === 'formats') {
    // A format as the judge reads it: the kept piece as a reader sees it, without the checks or how it was made.
    if (!existsSync(join(runs, id, passLayout(join(runs, id), pass).keep, 'parsed.json'))) return null
    const result = readText(join(runs, id, passLayout(join(runs, id), pass).keep, 'result.md'))
    return result ? formatAccount(result) + '\n' : null
  }
  if (stageOf(pass) === 'sources') {
    // A sources pass as the judge reads it: each kept source's kind, keeper, confidence and text, nothing about how it was made.
    const kept = readJson<{ sources: AnnalSource[] }>(join(runs, id, passLayout(join(runs, id), pass).keep, 'parsed.json'))
    if (!kept?.sources.length) return null
    return kept.sources.map((x, i) => `## Source ${i + 1}: ${x.kind}, ${x.confidence}\n\n_${x.voice}; reads with ${x.attachesTo.join(', ')}_\n\n${x.text.trim()}\n`).join('\n')
  }
  const parsed = readJson<{ entries: AnnalEntry[] }>(join(runs, id, passLayout(join(runs, id), pass).keep, 'parsed.json'))
  if (!parsed?.entries.length) return null
  return parsed.entries.map((e) => `## ${[e.year, e.place].filter(Boolean).join(', ')}\n\n${e.text.trim()}\n`).join('\n')
}

/**
 * The brief a pass was told from, as it was SENT: an edit wins over the
 * engine's (the writing step's brief.override.md, else the brief step's
 * output.override.md), so a run whose brief was edited is judged against the
 * edited brief, never the engine's.
 */
/**
 * The folder of the Claude step that wrote from a brief the recipe enriched
 * (withFrame, withReasons: the annals brief with a frame or reasons under each
 * event), or null: that brief, not the plain one, is what the account was held
 * to. A revise step's brief (the draft and its checks) is not one.
 */
function enrichedWrite(runDir: string, pass: string): string | null {
  const chain = readJson<{ chain?: { kind: string; use?: string; folder: string }[] }>(join(runDir, pass, 'pass.json'))?.chain ?? []
  const at = chain.findLastIndex((c) => c.kind === 'code' && (c.use === 'withFrame' || c.use === 'withReasons'))
  const write = at < 0 ? undefined : chain.slice(at + 1).find((c) => c.kind === 'llm')
  return write ? `${pass}/${write.folder}` : null
}

export function sentBrief(runs: string, id: string, named: string): string | null {
  const pass = passIn(runs, id, named)
  const l = passLayout(join(runs, id), pass)
  const at = (dir: string, f: string) => readText(join(runs, id, dir, f))
  // A storyline: its thread's history, the same whichever recipe told it, never the cast or the author one recipe rolled.
  if (stageOf(pass) === 'storylines') return at(l.brief, 'output.override.md') ?? at(l.brief, 'output.md')
  // A recipe that enriches the brief (a frame, reasons): the account was written from the enriched one.
  const told = enrichedWrite(join(runs, id), pass)
  const enriched = told ? (at(told, 'brief.override.md') ?? at(told, 'brief.md')) : null
  const brief = enriched?.replace(CACHE_MARK, '') ?? at(l.write, 'brief.override.md') ?? at(l.brief, 'output.override.md') ?? at(l.brief, 'output.md') ?? at(l.write, 'brief.md')
  if (brief === null || stageOf(pass) !== 'sources') return brief
  // A sources pass: the meta-annal both recipes' briefs share (the two-call critique brief and the one-call brief differ only in their task).
  const from = brief.indexOf('# The meta-annal of')
  if (from < 0) return brief
  const ends = ['\n# The critique', '\n# Reply'].map((m) => brief.indexOf(m, from)).filter((n) => n > 0)
  return brief.slice(from, ends.length ? Math.min(...ends) : undefined).trim() + '\n'
}

/** A judge prompt's hash, its cache mark left out: verdicts made before the mark stay valid. */
const promptHash = (system: string, prompt: string) => hashOf(system + '\n' + prompt.replace(CACHE_MARK, ''))

export const judgeDir = (runs: string, a: string, b: string) => join(runs, 'compares', `${a}--${b}`, 'judge')

export interface JudgePrompt { order: 'a-first' | 'b-first'; system: string; prompt: string }

/**
 * What the judge is sent for one pass in each order, or why nothing is:
 * each account with the brief its run was sent (both, when they differ).
 */
export function judgePrompts(runs: string, a: string, b: string, pass: string): { x: string | null; y: string | null; briefsDiffer: boolean; prompts: JudgePrompt[] } {
  const stage = stageOf(pass)
  const x = keptAccount(runs, a, pass)
  const y = keptAccount(runs, b, pass)
  const ba = sentBrief(runs, a, pass) ?? sentBrief(runs, b, pass)
  const bb = sentBrief(runs, b, pass) ?? ba
  const briefsDiffer = ba !== null && bb !== null && ba.trim() !== bb.trim()
  if (!x || !y || !ba || !bb || x === y) return { x, y, briefsDiffer, prompts: [] }
  const system = systemOf(stage)
  return {
    x,
    y,
    briefsDiffer,
    prompts: [
      { order: 'a-first', system, prompt: judgeBrief(ba, x, y, stage, bb) },
      { order: 'b-first', system, prompt: judgeBrief(bb, y, x, stage, ba) },
    ],
  }
}

/** What judging would send: the turns and orders, with their prompt tokens (for the cost shown before running). */
export function judgePlan(runs: string, a: string, b: string, only?: string[]): { turns: number; calls: number; tokens: number; todo: number; todoTokens: number } {
  let calls = 0
  let tokens = 0
  let todo = 0
  let todoTokens = 0
  const dir = judgeDir(runs, a, b)
  for (const pass of passesOf(runs, a)) {
    if (only?.length && !only.some((o) => itemKey(pass) === o || pass.includes(`/${o}`))) continue
    const { prompts } = judgePrompts(runs, a, b, pass)
    for (const { order, system, prompt } of prompts) {
      const t = estimateTokens(system + prompt)
      calls++
      tokens += t
      const odir = join(dir, itemKey(pass), order)
      const done = readJson<{ inputHash?: string; status?: string }>(join(odir, 'step.json'))
      if (!(done?.status === 'judged' && done.inputHash === promptHash(system, prompt))) {
        todo++
        todoTokens += t
      }
    }
  }
  return { turns: calls / 2, calls, tokens, todo, todoTokens }
}

/**
 * Judges every turn both runs kept (or the turns in `only`, like
 * `turn-04`), both orders, then writes judge.json and judge.md. A turn whose
 * brief is unchanged since it was judged keeps its verdict.
 */
export async function runJudge(runs: string, a: string, b: string, writer: Writer, options: { only?: string[]; model?: string } = {}, log: (line: string) => void = console.log): Promise<JudgeReport> {
  const ca = runConfig(runs, a)
  const cb = runConfig(runs, b)
  // Run A's API settings for the judge (`judge` in its settings: its own model, effort and reply budget), else run A's model, medium effort and 8000 tokens; settings other than those are part of a verdict's key.
  const set = ca.api?.steps?.judge
  const model = options.model ?? set?.model ?? ca.model
  const effort = set?.effort ?? 'medium'
  const maxTokens = set?.maxTokens ?? 8000
  const settings = [set?.model && !options.model ? `model=${model}` : '', effort !== 'medium' ? `effort=${effort}` : '', maxTokens !== 8000 ? `maxTokens=${maxTokens}` : ''].filter(Boolean).join(' ')
  const dir = judgeDir(runs, a, b)
  const marksA = turnMarks(runs, a)
  const marksB = turnMarks(runs, b)
  const passes = [...new Set([...passesOf(runs, a), ...passesOf(runs, b)])].sort()
  // Every turn and both orders at once (one batch with the batch writer, Lior 12 Dec 2026): no verdict reads another; the turns keep their order.
  const turns: JudgedTurn[] = await Promise.all(passes.map(async (pass): Promise<JudgedTurn> => {
    const name = itemKey(pass)
    const stage = stageOf(pass)
    const turn = Number(/turn-(\d+)/.exec(pass)?.[1] ?? 0)
    const subjectIn = (id: string) => {
      const r = readJson<{ subject?: string; format?: { about: string } | null }>(join(runs, id, pass, 'pass.json'))
      return stage === 'formats' || stage === 'storylines' ? r?.format?.about : r?.subject
    }
    const subject = stage === 'annals' ? undefined : subjectIn(a) ?? subjectIn(b)
    const item = { pass, turn, stage, ...(subject ? { subject } : {}) }
    const m = { ...(marksA[name] ? { a: marksA[name].mark } : {}), ...(marksB[name] ? { b: marksB[name].mark } : {}) }
    const marks = Object.keys(m).length ? { marks: m } : {}
    const { x, y, briefsDiffer, prompts } = judgePrompts(runs, a, b, pass)
    if (x !== null && x === y) {
      return { ...item, same: true, orders: [], winner: 'same', ...marks }
    }
    if (!prompts.length) {
      return { ...item, orders: [], winner: 'pending', ...marks }
    }
    const skip = options.only?.length && !options.only.some((o) => itemKey(pass) === o || pass.includes(`/${o}`))
    const orders = await Promise.all(prompts.map(async ({ order, system, prompt }): Promise<OrderVerdict> => {
      const odir = join(dir, name, order)
      const inputHash = settings ? promptHash(system, `${prompt}\n@${settings}`) : promptHash(system, prompt)
      const before = readJson<OrderVerdict & { inputHash?: string }>(join(odir, 'verdict.json'))
      if (before?.status === 'judged' && before.inputHash === inputHash) {
        return { ...before, reused: true }
      }
      if (skip) {
        return { order, status: 'waiting', why: 'Not judged yet.' }
      }
      writeText(join(odir, 'system.md'), system)
      writeText(join(odir, 'brief.md'), prompt)
      // A reply pasted (or kept) for this same brief is read before asking the writer.
      const kept = readText(join(odir, 'reply.md'))
      const keptFor = readJson<{ inputHash?: string }>(join(odir, 'step.json'))?.inputHash
      let reply: string
      let metrics: CallMetrics | null
      if (kept !== null && (keptFor === inputHash || keptFor === undefined)) {
        reply = kept
        metrics = { model, effort, input: estimateTokens(system + prompt), output: estimateTokens(kept), cacheRead: 0, cacheWrite: 0, usd: null, ms: null, firstTokenMs: null, fixRounds: 0, estimated: true }
      } else {
        // A reply kept for another brief is stale: removed, so it is never read as this brief's.
        rmSync(join(odir, 'reply.md'), { force: true })
        log(`Judging ${name}, ${order === 'a-first' ? 'A shown first' : 'B shown first'}…`)
        const answer = await writer.write({ system, prompt, effort, maxTokens, model }, `judge/${name}/${order}`, (line) => log(`${name} (${order}): ${line}`))
        if (answer.kind === 'waiting') {
          writeJson(join(odir, 'step.json'), { status: 'waiting', inputHash, at: new Date().toISOString() })
          return { order, status: 'waiting', why: `Paste the judge's reply into ${join(odir, 'reply.md')}, then judge again.` }
        }
        reply = answer.reply
        metrics = answer.metrics
        writeText(join(odir, 'reply.md'), reply)
        if (answer.thinking) writeText(join(odir, 'thinking.md'), answer.thinking)
        writeJson(join(odir, 'metrics.json'), metrics)
      }
      let verdict: OrderVerdict
      try {
        const r = parseJudgeReply(reply, stage)
        const [ra, rb] = order === 'a-first' ? [r.X, r.Y] : [r.Y, r.X]
        const prefers = r.prefers === 'tie' ? 'tie' : (r.prefers === 'X') === (order === 'a-first') ? 'A' : 'B'
        verdict = { order, status: 'judged', a: ra, b: rb, prefers, margin: r.margin, reason: r.why, metrics }
      } catch (e) {
        verdict = { order, status: 'failed', why: `${e instanceof Error ? e.message : String(e)} Edit ${join(odir, 'reply.md')} and judge again.`, metrics }
      }
      writeJson(join(odir, 'verdict.json'), { ...verdict, inputHash })
      writeJson(join(odir, 'step.json'), { status: verdict.status, inputHash, at: new Date().toISOString() })
      return verdict
    }))
    return { ...item, ...(briefsDiffer ? { briefsDiffer: true } : {}), orders, winner: 'pending', ...marks }
  }))
  const report = scoreReport({ a: { id: a, label: ca.label }, b: { id: b, label: cb.label }, model, turns })
  writeJson(join(dir, 'judge.json'), report)
  writeText(join(dir, 'judge.md'), judgeMarkdown(report))
  return report
}

const round1 = (n: number) => Math.round(n * 10) / 10

/** Totals, the noise band, each turn's winner and the agreement with Lior's marks. */
export function scoreReport(r: { a: JudgeReport['a']; b: JudgeReport['b']; model: string; turns: JudgedTurn[] }): JudgeReport {
  const judged = r.turns.filter((t) => t.orders.length === 2 && t.orders.every((o) => o.status === 'judged'))
  // Each account scored twice: the difference between its two totals is the judge's noise.
  const diffs = judged.flatMap((t) => [Math.abs(total(t.orders[0].a!) - total(t.orders[1].a!)), Math.abs(total(t.orders[0].b!) - total(t.orders[1].b!))])
  const measured = diffs.length ? round1(diffs.reduce((x, y) => x + y, 0) / diffs.length) : null
  const prior = diffs.length < MIN_SAMPLES
  const band = prior ? Math.max(measured ?? 0, PRIOR_BAND) : (measured ?? PRIOR_BAND)
  for (const t of r.turns) {
    if (t.winner === 'same' || !judged.includes(t)) continue
    const [o1, o2] = t.orders
    t.totalA = round1((total(o1.a!) + total(o2.a!)) / 2)
    t.totalB = round1((total(o1.b!) + total(o2.b!)) / 2)
    t.gap = round1(t.totalB - t.totalA)
    const side = t.gap > 0 ? 'B' : t.gap < 0 ? 'A' : null
    const agree = o1.prefers === o2.prefers && o1.prefers !== 'tie'
    const opposite = o1.prefers !== 'tie' && o2.prefers !== 'tie' && o1.prefers !== o2.prefers
    if (agree && side === o1.prefers && Math.abs(t.gap) > band) t.winner = side
    else if (opposite) t.winner = 'split'
    else {
      t.winner = 'noise'
      if (side) t.leans = side
    }
  }
  const count = (w: Winner) => r.turns.filter((t) => t.winner === w).length
  // Every verdict's call, reused ones included: what judging these two runs cost in all.
  const cost = r.turns.flatMap((t) => t.orders.map((o) => o.metrics).filter((m): m is CallMetrics => Boolean(m)))
  const usdSum = cost.some((m) => m.usd === null) ? null : round4(cost.reduce((n, m) => n + (m.usd ?? 0), 0))
  const marked = r.turns.filter((t) => t.marks?.a !== undefined && t.marks?.b !== undefined && t.marks.a !== t.marks.b && (t.winner === 'A' || t.winner === 'B'))
  const agreed = marked.filter((t) => (t.marks!.b! > t.marks!.a! ? 'B' : 'A') === t.winner).length
  const mean = (xs: number[]) => (xs.length ? round1(xs.reduce((x, y) => x + y, 0) / xs.length) : 0)
  return {
    ...r,
    version: JUDGE_VERSION,
    at: new Date().toISOString(),
    noise: { band, measured, samples: diffs.length, prior },
    totals: { a: count('A'), b: count('B'), noise: count('noise'), split: count('split'), same: count('same'), pending: r.turns.length - count('A') - count('B') - count('noise') - count('split') - count('same'), usd: usdSum, input: cost.reduce((n, m) => n + m.input, 0), output: cost.reduce((n, m) => n + m.output, 0), estimated: cost.some((m) => m.estimated) },
    agreement: { turns: marked.length, agreed },
    criteria: (['annals', 'sources', 'formats', 'storylines'] as const).flatMap((stage) => {
      const these = judged.filter((t) => t.stage === stage)
      return these.length ? criteriaOf(stage).map((c) => ({ stage, key: c.key, label: c.label, a: mean(these.flatMap((t) => t.orders.map((o) => o.a![c.key] ?? 0))), b: mean(these.flatMap((t) => t.orders.map((o) => o.b![c.key] ?? 0))) })) : []
    }),
  }
}

const round4 = (n: number) => Math.round(n * 10000) / 10000

/** The judge's report, each order's verdict with the judge's reasoning summary when it was kept (thinking.md beside its reply). */
export function readJudge(runs: string, a: string, b: string): JudgeReport | null {
  const dir = judgeDir(runs, a, b)
  const report = readJson<JudgeReport>(join(dir, 'judge.json'))
  if (!report) return null
  for (const t of report.turns)
    for (const o of t.orders) {
      const thinking = o.status === 'judged' ? readText(join(dir, itemKey(t.pass), o.order, 'thinking.md')) : null
      if (thinking) o.thinking = thinking
    }
  return report
}

export const winnerText = (t: JudgedTurn): string =>
  t.winner === 'A' || t.winner === 'B' ? `${t.winner} better` : t.winner === 'noise' ? (t.leans ? `noise (leans ${t.leans})` : 'noise') : t.winner === 'split' ? 'split: the two orders disagree' : t.winner === 'same' ? 'the same text' : t.orders.some((o) => o.status === 'failed') ? 'failed' : 'not judged yet'


export function judgeMarkdown(r: JudgeReport): string {
  const out = [`# The judge: ${r.a.label} (A) vs ${r.b.label} (B)`, '']
  out.push(`Blind, both orders, ${r.model}, rubric ${r.version} (5 criteria, 1 to 10 each, of 50).`, '')
  out.push(`**A better in ${r.totals.a} turns, B better in ${r.totals.b}.** Noise: ${r.totals.noise}. Split: ${r.totals.split}. The same text: ${r.totals.same}. Not judged: ${r.totals.pending}.`, '')
  out.push(`Noise band ±${r.noise.band} of 50 (${r.noise.measured === null ? 'nothing measured yet' : `measured ±${r.noise.measured} from ${r.noise.samples} accounts scored twice`}${r.noise.prior ? `; at least the ±${PRIOR_BAND} measured on 9 Dec until ${MIN_SAMPLES} are measured` : ''}). A gap inside the band is noise.`, '')
  if (r.agreement.turns) out.push(`Your marks: the judge agreed on ${r.agreement.agreed} of ${r.agreement.turns} turns you marked differently.`, '')
  out.push(`Cost: ${r.totals.usd === null ? 'unknown (pasted replies)' : `$${r.totals.usd.toFixed(4)}`}, ${r.totals.input} tokens in, ${r.totals.output} out.`, '')
  out.push('| Pass | A /50 | B /50 | B − A | Verdict | Your marks A / B |', '| --- | --- | --- | --- | --- | --- |')
  for (const t of r.turns) out.push(`| ${itemLabel(t)} | ${t.totalA ?? '–'} | ${t.totalB ?? '–'} | ${t.gap === undefined ? '–' : (t.gap > 0 ? '+' : '') + t.gap} | ${winnerText(t)}${t.briefsDiffer ? ' (briefs differ: each judged against its own)' : ''} | ${t.marks?.a ?? '–'} / ${t.marks?.b ?? '–'} |`)
  out.push('', '| Criterion | A | B |', '| --- | --- | --- |')
  for (const c of r.criteria) out.push(`| ${c.stage === 'sources' ? 'Sources: ' : c.stage === 'formats' ? 'Formats: ' : c.stage === 'storylines' ? 'Storylines: ' : ''}${c.label} | ${c.a} | ${c.b} |`)
  out.push('')
  for (const t of r.turns.filter((t) => t.orders.length)) {
    out.push(`## ${itemLabel(t)}`, '')
    for (const o of t.orders) {
      out.push(`**${o.order === 'a-first' ? 'A shown first' : 'B shown first'}**: ${o.status === 'judged' ? `prefers ${o.prefers}${o.margin ? ` (${o.margin})` : ''}, A ${total(o.a!)} / B ${total(o.b!)}. ${o.reason ?? ''}` : (o.why ?? o.status)}`, '')
      if (o.status === 'judged') {
        for (const [k, s] of [['A', o.a!], ['B', o.b!]] as const) {
          if (s.canonBreaches.length) out.push(`- ${k} canon breaches: ${s.canonBreaches.join('; ')}`)
          if (s.stockDevices.length) out.push(`- ${k} stock devices: ${s.stockDevices.join('; ')}`)
        }
        out.push('')
      }
    }
  }
  return out.join('\n') + '\n'
}
