// Stage 4, the formats: what players read, made from the annals the run
// wrote (Lior, 11 Dec 2026: "the last part of the lab: to be able to
// generate player consumables. It should not require reinforced annals.").
//
// The formats are the game's own: a short story of one event told by
// someone who was there, in a rolled author's style (chronicleStories.ts); a
// podcast episode on a subject (chroniclePodcast.ts); an encyclopedia
// article on a subject (chronicleAI.ts articleRequest). Chapters are not
// one: the game dropped them on 9 Dec 2026 (the annals and their sources are
// the chronicle).
//
// They read the annals only, and the sources when the run has stage 3: the
// briefs take whatever sources survive in the state, so a run without
// sources makes every format from its base annals alone.
//
// Each format is a recipe (`"stage": "formats"`, `"each"` its kind), run
// once per format the run asks for, after the annals (and sources) are all
// kept, in `4-formats/<kind>/<what>/`: a brief transform builds the game's
// own request (storyBrief, podcastBrief, articleBrief), an llm step writes,
// and keepFormat checks the reply with the game's own checks and keeps it
// through the game's own move (CHRONICLE_STORY, CHRONICLE_PODCAST,
// CHRONICLE_ARTICLE). Formats never feed each other or the annals: each is
// made from the state the annals and sources left.
//
// What a format is about is given (`--format podcast="the fall of Kush"`)
// or picked by the engine (`pickAbout`): the slice's empire, else the
// empire with the most entries; for a story, the entry about it with the
// most behind and around it (sources, entries it follows from and that
// follow from it, people and places).
import { applyAction } from '@game-platform/sdk'
import { annalSubjects, articleAction, articleMarkdown, articleRequest, gameWords, narratorLabel, podcastAction, podcastPick, podcastRequest, podcastText, shortStoryRequest, storyAction, storyEvents, storyPick, storyRoll, storyText, styleById, subjectName, type AIRequest, type AnnalEntry, type ChronicleArticle, type GameAction, type GameState, type StorySetup } from '@game-platform/seven-ages/lab'
import type { PassContext, Transform, TransformResult } from './transforms.ts'

export const FORMAT_KINDS = ['story', 'podcast', 'article'] as const
export type FormatKind = (typeof FORMAT_KINDS)[number]

/** One format a run asks for: the recipe, and what it is about (picked by the engine when left out). */
export interface FormatAsk {
  recipe: string
  about?: string
}

/** What a format pass knows beyond the pass: its kind, what it is about (as given), and what the engine took it to mean. */
export interface FormatContext {
  kind: FormatKind
  recipe: string
  about?: string
}

/** The checks of a kept format: what it was made from, how long it is, and what the game's checks found. */
export interface FormatChecks {
  /** A format's kind, or `storyline` (storylines.ts). */
  kind: FormatKind | 'storyline'
  /** What it is about, as the brief took it (`annal:75`, `empire:e69`, the podcast's request). */
  about: string
  title: string
  words: number
  /** Annal entries and sources in the material it was given. */
  material: { entries: number; sources: number }
  /** Of the material, how many it says it drew on. */
  references: number
  /** A story's liberties (what it says it invented); a podcast's lines. */
  liberties?: number
  lines?: number
  gameWords: string[]
  problems: string[]
  errors: string[]
}

/** `--format story`, `--format podcast=the fall of Kush`. */
export function parseFormat(text: string): FormatAsk {
  const at = text.indexOf('=')
  const recipe = (at < 0 ? text : text.slice(0, at)).trim()
  const about = at < 0 ? '' : text.slice(at + 1).trim()
  if (!/^[a-z][a-z0-9-]*$/.test(recipe)) throw new Error(`"${text}" is not a format: give a formats recipe (story, podcast, article), optionally with =<what it is about>.`)
  return { recipe, ...(about ? { about } : {}) }
}

export const formatText = (f: FormatAsk) => (f.about ? `${f.recipe}=${f.about}` : f.recipe)

/** A format's folder name under its kind: what it is about, or `picked` when the engine picks. */
export const aboutSlug = (about?: string) => (about ? about.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50) || 'about' : 'picked')

/** A format pass's folder: `4-formats/story/picked`, `4-formats/podcast/the-fall-of-kush`. */
export const formatPass = (kind: FormatKind, about?: string) => `4-formats/${kind}/${aboutSlug(about)}`

const json = (v: unknown) => JSON.stringify(v, null, 2) + '\n'
const words = (text: string) => text.split(/\s+/).filter(Boolean).length

function formatOf(ctx: PassContext): FormatContext {
  if (!ctx.format) throw new Error('A formats transform runs in a formats pass (stage 4), not an annals or sources pass.')
  return ctx.format
}

/** The empires the annals are about, most entries first (an entry that names an empire counts twice one that only reached it). */
function empiresByEntries(state: GameState): { id: string; entries: number }[] {
  const count = new Map<string, number>()
  for (const a of state.game.annals ?? []) {
    for (const e of new Set([...a.entities, ...a.knownTo])) if (e.startsWith('empire:')) count.set(e, (count.get(e) ?? 0) + (a.entities.includes(e) ? 2 : 1))
  }
  return [...count.entries()].map(([id, entries]) => ({ id, entries })).sort((a, b) => b.entries - a.entries || a.id.localeCompare(b.id))
}

/** The empire a format is about when none is given: the slice's (`empire:e69`), else the one with the most entries. */
export function defaultEmpire(state: GameState, sliceEmpires: string[]): string | null {
  const ranked = empiresByEntries(state)
  return sliceEmpires.find((e) => ranked.some((r) => r.id === e)) ?? ranked[0]?.id ?? null
}

/**
 * The entry a story is told of when none is given: of the entries about the
 * empire, the one with the most behind and around it (its sources, the
 * entries it follows from and that follow from it, and who and what it
 * names); the latest of equals. Arc entries (ambitions, customs) tell no
 * event, so they are left out.
 */
export function defaultStoryEntry(state: GameState, empire: string | null): AnnalEntry | null {
  const annals = (state.game.annals ?? []).filter((a) => a.events.length && !a.id.startsWith('arc:'))
  const about = empire ? annals.filter((a) => a.entities.includes(empire) || a.knownTo.includes(empire)) : annals
  const sources = state.game.annalSources ?? []
  const score = (a: AnnalEntry) => sources.filter((s) => s.attachesTo[0] === a.id).length * 3 + a.followsFrom.length * 2 + annals.filter((x) => x.followsFrom.includes(a.id)).length * 2 + a.entities.length + a.events.length
  return [...(about.length ? about : annals)].sort((a, b) => score(b) - score(a) || b.turn - a.turn || b.events[0] - a.events[0])[0] ?? null
}

/** What a format is about, as its brief takes it: given (an entry, a subject or words), else picked. */
export function pickAbout(state: GameState, kind: FormatKind, about: string | undefined, sliceEmpires: string[]): { about: string; how: string } | { error: string } {
  const empire = defaultEmpire(state, sliceEmpires)
  if (kind === 'story') {
    if (about) {
      const found = storyEvents(state, about)[0]?.entry
      return found ? { about: found.id, how: found.id === about.trim() ? 'given' : `the entry that best fits "${about}"` } : { error: `No entry of the annals fits "${about}".` }
    }
    const entry = defaultStoryEntry(state, empire)
    return entry ? { about: entry.id, how: `picked: of the entries about ${empire ? subjectName(state, empire) : 'anyone'}, the one with the most sources, links, people and events` } : { error: 'The run has no annals to tell a story from.' }
  }
  if (kind === 'article') {
    if (about) {
      const id = about.trim()
      if (annalSubjects(state).some((x) => x.id === id)) return { about: id, how: 'given' }
      const named = annalSubjects(state).find((x) => x.name.toLowerCase() === id.toLowerCase())
      return named ? { about: named.id, how: `the subject named "${about}"` } : { error: `No subject of the annals is "${about}" (give an id like empire:e69, or a name).` }
    }
    return empire ? { about: empire, how: 'picked: the slice\'s empire, else the one with the most entries' } : { error: 'The run has no annals to write an article from.' }
  }
  if (about) return { about, how: 'given' }
  return empire ? { about: subjectName(state, empire), how: `picked: the slice's empire, else the one with the most entries (${empire})` } : { error: 'The run has no annals to make an episode from.' }
}

const failed = (why: string): TransformResult => ({ output: { text: '' }, files: {}, failed: why })

/** The material a brief was made from, as a list: what was picked and what the budget left out. */
function materialMarkdown(title: string, items: { id: string; type: string; why: string; tokens: number; label: string; picked: boolean }[], budget: number): string {
  const used = items.filter((i) => i.picked)
  const out = [`# ${title}`, '', `${used.filter((i) => i.type === 'entry').length} entries and ${used.filter((i) => i.type === 'source').length} sources picked, about ${used.reduce((t, i) => t + i.tokens, 0).toLocaleString('en')} tokens of a ${budget.toLocaleString('en')} budget.`, '', '| Picked | Id | Kind | Why | Tokens | What |', '| --- | --- | --- | --- | --- | --- |']
  for (const i of items) out.push(`| ${i.picked ? '✓' : ''} | ${i.id} | ${i.type} | ${i.why} | ${i.tokens} | ${i.label.replace(/\|/g, '/')} |`)
  return out.join('\n') + '\n'
}

function briefResult(req: AIRequest, files: Record<string, string>, data: Record<string, unknown>): TransformResult {
  return {
    output: { text: req.prompt, system: req.system, data: { effort: req.effort ?? 'medium', maxTokens: req.maxTokens ?? 16000, ...data } },
    files: { 'output.md': req.prompt, 'system.md': req.system, ...files },
    request: req,
  }
}

const storyBriefT: Transform = {
  name: 'storyBrief',
  stage: 'formats',
  description: "The game's short-story brief (chronicleStories.ts): the entry, its style and narrator rolled as the game's first roll (options: roll, style), and the material the game picks within its budget (the entry and its sources, what led to it, what came after when the style looks back). Sources only when the run has them.",
  run: (ctx, _inputs, options): TransformResult => {
    const f = formatOf(ctx)
    const about = pickAbout(ctx.state, 'story', f.about, ctx.sliceEmpires ?? [])
    if ('error' in about) return failed(about.error)
    const roll = typeof options.roll === 'number' ? options.roll : 0
    const rolled = storyRoll(ctx.state, about.about, roll)
    const style = typeof options.style === 'string' && styleById(options.style) ? styleById(options.style)! : rolled.style
    const pick = storyPick(ctx.state, about.about, { style: style.id, ...(typeof options.budget === 'number' ? { budget: options.budget } : {}) })
    if (!pick) return failed(`No entry ${about.about} in the annals.`)
    const setup: StorySetup = { event: about.about, style: style.id, narrator: rolled.narrator, ...(roll ? { roll } : {}), items: pick.items.filter((i) => i.picked).map((i) => i.id) }
    const req = shortStoryRequest(ctx.state, setup)
    if (!req) return failed('The game made no story brief.')
    const setupText = [`# The story's setup`, '', `- **Event:** ${about.about}, ${pick.entry.year}, ${pick.entry.place} (${about.how})`, `- **Style:** in the manner of ${style.after}: ${style.label}${style.id === rolled.style.id ? ` (rolled, roll ${roll})` : ' (chosen by the recipe)'}`, `- **Narrator:** ${narratorLabel(ctx.state, rolled.narrator)} (rolled, roll ${roll})`, ''].join('\n')
    return briefResult(req, { 'setup.md': setupText, 'setup.json': json({ ...setup, how: about.how }), 'material.md': materialMarkdown(`The material for ${about.about}`, pick.items, pick.budget) }, { about: about.about })
  },
}

const podcastBriefT: Transform = {
  name: 'podcastBrief',
  stage: 'formats',
  description: "The game's podcast brief (chroniclePodcast.ts): the subjects the request names, their meta-annals and one step out, cut to the game's budget (option: budget), with the sources the run has.",
  run: (ctx, _inputs, options): TransformResult => {
    const f = formatOf(ctx)
    const about = pickAbout(ctx.state, 'podcast', f.about, ctx.sliceEmpires ?? [])
    if ('error' in about) return failed(about.error)
    const pick = podcastPick(ctx.state, about.about, typeof options.budget === 'number' ? { budget: options.budget } : {})
    const items = pick.items.filter((i) => i.picked).map((i) => i.id)
    if (!pick.subjects.length) return failed(`The request "${about.about}" names no subject of the annals (an empire, person or place).`)
    const req = podcastRequest(ctx.state, about.about, items)
    if (!req) return failed(`Nothing in the annals for "${about.about}".`)
    const head = `Request: "${about.about}" (${about.how}). Subjects: ${pick.subjects.map((x) => `${x.name} (${x.id})`).join(', ')}${pick.turns ? `; turns ${pick.turns[0]} to ${pick.turns[1]}` : ''}.\n\n`
    return briefResult(req, { 'material.md': head + materialMarkdown(`The material for "${about.about}"`, pick.items, pick.budget) }, { about: about.about })
  },
}

const articleBriefT: Transform = {
  name: 'articleBrief',
  stage: 'formats',
  description: "The game's encyclopedia article brief (chronicleAI.ts articleRequest): the subject's annals and their surviving sources (when the run has them), its notebook lines and its people's identities, in the register of a Wikipedia history article.",
  run: (ctx): TransformResult => {
    const f = formatOf(ctx)
    const about = pickAbout(ctx.state, 'article', f.about, ctx.sliceEmpires ?? [])
    if ('error' in about) return failed(about.error)
    const req = articleRequest(ctx.state, about.about, { feed: ctx.feed })
    return briefResult(req, { 'material.md': `# The article's subject\n\n${subjectName(ctx.state, about.about)} (\`${about.about}\`), ${about.how}.\n` }, { about: about.about })
  },
}

type Built = { ok: true; action: GameAction; problems: string[] } | { ok: false; error: string }

/** A reply as the game's move for the format, with the game's checks. */
function buildFormat(ctx: PassContext, reply: string): Built {
  const f = formatOf(ctx)
  const c = (ctx.request?.context ?? {}) as Record<string, unknown>
  if (f.kind === 'story') {
    if (typeof c.event !== 'string') return { ok: false, error: 'The story brief is missing (run its brief step first).' }
    return storyAction(reply, ctx.state, c as unknown as StorySetup, ctx.playerId)
  }
  if (f.kind === 'podcast') {
    if (typeof c.request !== 'string' || !Array.isArray(c.items)) return { ok: false, error: 'The podcast brief is missing (run its brief step first).' }
    return podcastAction(reply, c.request, c.items as string[], ctx.playerId)
  }
  const about = typeof c.entityId === 'string' ? c.entityId : undefined
  if (!about) return { ok: false, error: 'The article brief is missing (run its brief step first).' }
  const built = articleAction(reply, about, ctx.playerId)
  if (!built.ok) return built
  const a = built.action as Extract<GameAction, { type: 'CHRONICLE_ARTICLE' }>
  const text = [a.lead, ...a.sections.map((s) => s.text)].join('\n')
  const known = new Set(annalSubjects(ctx.state).map((x) => x.id))
  const links = [...text.matchAll(/\]\(([a-z]+:[^)\s]+)\)/g)].map((m) => m[1]).filter((id) => !known.has(id))
  return { ok: true, action: built.action, problems: [...new Set(links)].map((id) => `It links ${id}, which is no subject of the annals.`) }
}

const fixText = (error: string) => `Your reply can't be stored: ${error}\n\nSend it again, whole, as one valid JSON object in the shape the brief asks for, with nothing before or after it.`

/** A kept format as the reader sees it (result.md), and the words it has. */
function readable(state: GameState, action: GameAction): { text: string; title: string; body: string } {
  if (action.type === 'CHRONICLE_STORY') {
    const style = styleById(action.style)
    const head = storyText(action)
    const extra = [`_Event: ${action.event}; narrator: ${narratorLabel(state, action.narrator)}${style ? `; style: ${style.after}` : ''}_`, '', '## Liberties', '', ...(action.liberties.length ? action.liberties.map((l) => `- ${l}`) : ['_None listed._']), '', '## References', '', ...(action.references.length ? action.references.map((r) => `- ${r}`) : ['_None listed._'])]
    return { text: [head, '', ...extra].join('\n') + '\n', title: action.title, body: action.text }
  }
  if (action.type === 'CHRONICLE_PODCAST') {
    const body = action.lines.map((l) => l.text).join('\n')
    return { text: `${podcastText(action)}\n\n## References\n\n${action.references.map((r) => `- ${r}`).join('\n') || '_None listed._'}\n`, title: action.title, body }
  }
  if (action.type === 'CHRONICLE_ARTICLE') {
    const article = { ...action, chapters: 0 } as unknown as ChronicleArticle
    return { text: articleMarkdown(article) + '\n', title: action.title, body: [action.lead, ...action.sections.map((s) => s.text)].join('\n') }
  }
  return { text: '', title: '', body: '' }
}

function formatResultMarkdown(ctx: PassContext, checks: FormatChecks, text: string): string {
  const out = [`<!-- ${ctx.pass}: ${checks.kind} about ${checks.about}; ${checks.words} words; material: ${checks.material.entries} entries, ${checks.material.sources} sources; ${checks.references} referenced -->`, '']
  for (const e of checks.errors) out.push(`- **Error:** ${e}`)
  for (const p of checks.problems) out.push(`- Problem: ${p}`)
  if (checks.gameWords.length) out.push(`- Game words: ${checks.gameWords.join(', ')}`)
  if (checks.errors.length || checks.problems.length || checks.gameWords.length) out.push('')
  return out.join('\n') + text
}

const keepFormat: Transform = {
  name: 'keepFormat',
  stage: 'formats',
  description: "Reads the reply it is given as the format (story, episode or article), checks it with the game's own checks (no game words, no numbers or years the annals don't have, nobody from outside the material, references only to the material) and keeps it through the game's own move.",
  keeps: true,
  check: (ctx, reply) => {
    const built = buildFormat(ctx, reply)
    return built.ok ? null : fixText(built.error)
  },
  run: (ctx, inputs): TransformResult => {
    const f = formatOf(ctx)
    const reply = inputs.at(-1)?.text ?? ''
    const c = (ctx.request?.context ?? {}) as { items?: string[]; event?: string; request?: string; entityId?: string }
    const items = c.items ?? []
    const about = c.event ?? c.request ?? c.entityId ?? ''
    const material = { entries: items.filter((i) => i.startsWith('annal:')).length, sources: items.filter((i) => i.startsWith('source:')).length }
    if (f.kind === 'article') {
      const ids = new Set([...(ctx.request?.prompt ?? '').matchAll(/`(annal:\d+|source:[^`]+)`/g)].map((m) => m[1]))
      material.entries = [...ids].filter((i) => i.startsWith('annal:')).length
      material.sources = [...ids].filter((i) => i.startsWith('source:')).length
    }
    const built = buildFormat(ctx, reply)
    const base: FormatChecks = { kind: f.kind, about, title: '', words: 0, material, references: 0, gameWords: [], problems: [], errors: [] }
    if (!built.ok) {
      const checks = { ...base, errors: [built.error] }
      const result = formatResultMarkdown(ctx, checks, '')
      return { output: { text: result }, files: { 'checks.json': json(checks), 'result.md': result }, failed: built.error, formatChecks: checks }
    }
    const applied = applyAction(ctx.state, built.action)
    if (!applied.ok) return { output: { text: '' }, files: {}, failed: `The game refused the ${f.kind}: ${applied.error}` }
    const r = readable(ctx.state, built.action)
    const a = built.action as { references?: string[]; liberties?: string[]; lines?: unknown[] }
    const checks: FormatChecks = {
      ...base,
      title: r.title,
      words: words(r.body),
      references: a.references?.length ?? 0,
      ...(a.liberties ? { liberties: a.liberties.length } : {}),
      ...(a.lines ? { lines: a.lines.length } : {}),
      gameWords: gameWords(r.body),
      problems: built.problems,
    }
    const result = formatResultMarkdown(ctx, checks, r.text)
    return { output: { text: r.text, data: { title: r.title, words: checks.words } }, files: { 'parsed.json': json(built.action), 'checks.json': json(checks), 'result.md': result }, formatChecks: checks, state: applied.state as GameState }
  },
}

export const FORMAT_TRANSFORMS: Record<string, Transform> = { storyBrief: storyBriefT, podcastBrief: podcastBriefT, articleBrief: articleBriefT, keepFormat }

/** A kept format as the judge reads it: the text, without the checks' header or how it was made. */
export function formatAccount(result: string): string {
  return result.replace(/^<!--[\s\S]*?-->\n\n(?:- [^\n]*\n)*\n?/, '').trim()
}

/** The run's formats, each kept one's text, as one file (formats.md). */
export function formatsMarkdownAll(texts: { pass: string; recipe: string; text: string | null; why?: string }[]): string {
  const out = ['# Formats', '']
  if (!texts.length) out.push('_None asked for._')
  for (const t of texts) out.push(`---`, '', `_${t.pass} · recipe ${t.recipe}_`, '', t.text ? formatAccount(t.text) : `_Not kept: ${t.why ?? 'not written yet'}._`, '')
  return out.join('\n') + '\n'
}
