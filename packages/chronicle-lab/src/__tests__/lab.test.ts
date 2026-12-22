// The chronicle lab on the recorded Ancient Citadel game, with no model:
// replies are made from the annals that game was given (fixtures/annals-full)
// or pasted by hand, so CI keeps the runner, the run folder, resuming,
// forking and comparing working without an API key.
import { cpSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { UNIT_TYPES } from '../../../seven-ages/src/data/units.ts'
import { createApi, runView, type Job, type RunView } from '../api.ts'
import type { BriefOrigins } from '../origins.ts'
import { compareData, compareRuns, lineDiff } from '../compare.ts'
import { decodeExport, hashOf, parseSlice, prepare, replayedSeqs, sliceEvents } from '../game.ts'
import { companyLine, veteransIn } from '@game-platform/seven-ages/lab'
import { briefSections, ledgerNames, repeated6gramPct, usd } from '../metrics.ts'
import { annalsRequest, CACHE_MARK, empireActions, frameBrief, NO_HINDSIGHT, unfoldingBrief, UNFOLDING_GUIDE } from '@game-platform/seven-ages/lab'
import { pairKey } from '../items.ts'
import { apiSettingText, commandFor, parseApiSetting } from '../commands.ts'
import { createRun, rerunRun, setRunBudget, writerForRun } from '../lab.ts'
import { budgeted, newRunBudget, parseBudget, readSettings, runSpent, setDefaultBudget } from '../budget.ts'
import { checkRecipe, listRecipes, loadRecipe, type Recipe } from '../recipe.ts'
import { actionPasses, executeRun, type RunSummary, type StepRecord } from '../run.ts'
import { forkRun, newRunId, readJson, readMarks, rebuildIndex, runConfig, setMarks, writeJson, writeText, type RunConfig } from '../store.ts'
import { judgeDir, judgePlan, judgePrompts, parseJudgeReply, runJudge } from '../judge.ts'
import { passLayout } from '../layout.ts'
import { ADVICE_THINKING_FILE, keepAdvice, parseAdvice } from '../modelAdvice.ts'
import { reasoningNote, REASONING_SINCE, stepReasoning } from '../reasoning.ts'
import { contentOf, manualWriter, replayWriter, reuseWriter, stoppable, type Ask, type Writer } from '../writers.ts'

const FIX = resolve(process.cwd(), 'packages/seven-ages/src/__tests__/fixtures')
const GAME = readFileSync(`${FIX}/annals-game.json`, 'utf8')
const ANNALS = JSON.parse(readFileSync(`${FIX}/annals-full/annals.json`, 'utf8')) as { events: number[]; year: string; place: string; text: string; knownTo: string[] }[]

// The recorded annals were written against the export's event numbers; the lab replays it on today's engine, which tells more (builds and the rest).
const SEQS = replayedSeqs(readFileSync(`${FIX}/annals-game.json`, 'utf8'))
for (const a of ANNALS) a.events = a.events.map((n) => SEQS.get(n) ?? n)

/** A reply to an annals brief, made from the recorded annals (and a line for anything they lack). */
function replyTo(prompt: string, calendar = 'c. 1700 BC'): string {
  const stretch = prompt.slice(prompt.indexOf('# This stretch'))
  const events = [...stretch.matchAll(/^- #(\d+)/gm)].map((m) => Number(m[1]))
  const arcs = [...prompt.matchAll(/^- `(annal:\d+:(?:ambition|custom|result):[a-z0-9]+)`/gm)].map((m) => m[1])
  const entries: Record<string, unknown>[] = ANNALS.filter((e) => e.events.some((n) => events.includes(n))).map((e) => ({ events: e.events.filter((n) => events.includes(n)), year: e.year, place: e.place, text: e.text, entities: [], knownTo: e.knownTo, followsFrom: [] }))
  const told = new Set(entries.flatMap((e) => e.events as number[]))
  for (const n of events) if (!told.has(n)) entries.push({ events: [n], year: 'c. 1700 BC', place: 'the river', text: 'It happened there.', entities: [], knownTo: [], followsFrom: [] })
  for (const a of arcs) entries.push({ arc: a, year: 'c. 1700 BC', place: 'the city', text: 'They strove for it.', entities: [], knownTo: [], followsFrom: [] })
  return '```json\n' + JSON.stringify({ entries, ledger: { Calendar: [calendar], Names: ['`char:abrimu` Abrimu, a town on the river'] } }, null, 2) + '\n```\n'
}

const fromFixture: Writer = {
  name: 'replay',
  write: async (ask) => {
    const reply = replyTo(ask.prompt)
    return { kind: 'reply', reply, metrics: { model: ask.model, effort: ask.effort, input: 100, output: 10, cacheRead: 0, cacheWrite: 0, usd: usd(ask.model, { input: 100, output: 10, cacheRead: 0, cacheWrite: 0 }), ms: 5, firstTokenMs: 1, fixRounds: 0, estimated: false } }
  },
}

function newRun(runs: string, label: string, slices: string[]): string {
  const id = newRunId(runs, label)
  const config: RunConfig = { id, label, createdAt: new Date().toISOString(), gameFile: 'annals-game.json', gameHash: hashOf(GAME), slices, writer: { name: 'manual' }, model: 'claude-opus-5-5', commit: 'test' }
  writeJson(join(runs, id, 'run.json'), config)
  writeText(join(runs, id, '0-game', 'game.json'), GAME)
  return id
}

const quiet = () => {}

describe('chronicle lab', () => {
  it('reads slices', () => {
    expect(parseSlice('empire:e69')).toEqual({ kind: 'empire', empires: ['e69'] })
    expect(parseSlice('empire:empire:e69')).toEqual({ kind: 'empire', empires: ['e69'] })
    expect(parseSlice('empire:e7,e14,e7')).toEqual({ kind: 'empire', empires: ['e7', 'e14'] })
    expect(() => parseSlice('empire:,')).toThrow(/Unknown slice/)
    expect(parseSlice('turns:4-5')).toEqual({ kind: 'turns', from: 4, to: 5 })
    expect(parseSlice('events:75,79')).toEqual({ kind: 'events', seqs: [75, 79] })
    expect(() => parseSlice('people:x')).toThrow(/Unknown slice/)
  })

  it('a stopped run lets the step under way finish and waits before the next ask', async () => {
    let stop = false
    const asked: string[] = []
    const inner: Writer = { name: 'api', write: async (_ask, step) => (asked.push(step), (stop = true), { kind: 'reply', reply: 'ok', metrics: null as never }) }
    const writer = stoppable(inner, () => stop)
    const ask = { system: '', prompt: '', effort: 'low', maxTokens: 1, model: 'm' }
    expect((await writer.write(ask, 'a')).kind).toBe('reply')
    const next = await writer.write(ask, 'b')
    expect(next).toMatchObject({ kind: 'waiting', why: expect.stringMatching(/Stopped/) })
    expect(asked).toEqual(['a'])
    expect(writer.name).toBe('api')
  })

  it('an empire slice of several takes the events of any of them', () => {
    const state = decodeExport(GAME)
    const [a, b] = Object.keys(state.game.empires)
    const one = (id: string) => sliceEvents(state, [parseSlice(`empire:${id}`)])!
    const both = sliceEvents(state, [parseSlice(`empire:${a},${b}`)])!
    expect(one(a).length && one(b).length).toBeTruthy()
    expect(both).toEqual([...new Set([...one(a), ...one(b)])].sort((x, y) => x - y))
  })

  it('tells the engine story without unit names; the game log keeps them', { timeout: 60_000 }, () => {
    const { story, state } = prepare(GAME, [])
    const units = new RegExp(`\\b(${UNIT_TYPES.map((u) => u.name).join('|')})s?\\b`, 'i')
    const march = story.find((e) => e.seq === 76)!
    expect(march.record).toMatch(/Spears/)
    expect(march.text).toBe('The Kingdom of Kush march from Nubia into Egypt, to face the Minoans.')
    expect(story.filter((e) => units.test(e.text)).map((e) => `#${e.seq} ${e.text}`)).toEqual([])
    // The export is replayed on today's engine, which tells builds (11 Dec 2026): the fort the Minoans raised in Egypt before Kush came.
    const fort = story.find((e) => e.kind === 'built' && e.areas.includes('egypt'))!
    expect([fort.turn, fort.text, fort.record]).toEqual([3, 'The Minoans raise a fort in Egypt, spending every coin.', 'The Minoans build a fort in Egypt, spending every coin.'])
    // Unit histories: the Minoans who crossed to Egypt in period 2 and held it against Kush in period 4 are one company, a veteran of the march on Nubia.
    const nubia = story.find((e) => e.kind === 'battle' && e.areas.includes('nubia'))!
    expect(veteransIn(state, [nubia.seq - 2, nubia.seq]).map((c) => [c.id, c.members.length, companyLine(c)])).toEqual([
      ['unit:u28', 2, 'crossed by sea from Crete to Egypt (period 2, #25); fought at Egypt and lived (period 4, #77)'],
      ['unit:u114', 1, 'raised in Egypt (period 4, #58); fought at Egypt and lived (period 4, #77)'],
    ])
  })

  it('measures briefs and text', () => {
    expect(briefSections('intro\n# A\none two\n```\n# not a heading\n```\n## B\nthree').map((s) => s.title)).toEqual(['(before the first heading)', 'A', 'B'])
    expect(repeated6gramPct('a b c d e f a b c d e f')).toBeGreaterThan(0)
    expect(ledgerNames('### Names\n- `char:abrimu` Abrimu: a town\n- **Lemmo** — an elder\n### Threads\n- x: y')).toEqual(['Abrimu', 'Lemmo'])
    expect(usd('claude-opus-5-5', { input: 1_000_000, output: 100_000, cacheRead: 0, cacheWrite: 0 })).toBe(6)
    expect(lineDiff('a\nb\nc', 'a\nx\nc')).toEqual(['  a', '- b', '+ x', '  c'])
  })

  it('runs a slice, waits for a pasted reply, resumes, forks and compares', async () => {
    const runs = mkdtempSync(join(tmpdir(), 'chronicle-lab-'))
    const id = newRun(runs, 'kush late', ['empire:e69', 'turns:4-5'])

    // Manual: the first turn waits, with its brief written.
    let summary: RunSummary = await executeRun(runs, id, manualWriter(), quiet)
    expect(summary.status).toBe('waiting')
    expect(summary.steps.map((s) => s.step)).toEqual(['2-annals/turn-04'])
    const brief = readFileSync(join(runs, id, '2-annals/turn-04/2-write/brief.md'), 'utf8')
    expect(brief).toContain('This stretch: only events #76, #77')
    expect(readFileSync(join(runs, id, '1-story/events.md'), 'utf8')).toContain('● #101 **')

    // Paste the reply, resume: kept as pasted; the next turn is written by the fixture writer.
    writeFileSync(join(runs, id, '2-annals/turn-04/2-write/reply.md'), replyTo(brief))
    summary = await executeRun(runs, id, fromFixture, quiet)
    expect(summary.status).toBe('done')
    expect(summary.steps.map((s) => [s.step, s.status])).toEqual([['2-annals/turn-04', 'pasted'], ['2-annals/turn-05', 'new']])
    expect(summary.totals.errors).toBe(0)
    expect(summary.steps[1].checks!.eventsTold).toBe(summary.steps[1].checks!.eventsInStep)
    expect(readFileSync(join(runs, id, 'annals.md'), 'utf8')).toContain('### annal:101')
    expect(readFileSync(join(runs, id, 'summary.md'), 'utf8')).toContain('| 2-annals/turn-05 | new |')

    // Resuming again changes nothing: both replies are reused.
    summary = await executeRun(runs, id, manualWriter(), quiet)
    expect(summary.steps.map((s) => s.status)).toEqual(['cached', 'cached'])

    // A fork with turn 4's reply edited: turn 4 is "edited", turn 5's brief changes (the ledger), so it is written again.
    const child = forkRun(runs, id, 'kush late, other calendar')
    const file = join(runs, child, '2-annals/turn-04/2-write/reply.md')
    writeFileSync(file, readFileSync(file, 'utf8').replace('c. 1700 BC"\n', 'c. 1650 BC, the year of the low river"\n'))
    const replayed = await executeRun(runs, child, replayWriter(join(runs, id)), quiet)
    expect(replayed.steps.map((s) => s.status)).toEqual(['edited', 'new'])
    expect(readJson<RunConfig>(join(runs, child, 'run.json'))!.parent).toEqual({ id })

    const { text } = compareRuns(runs, id, child)
    expect(text).toContain('| The ledger ≠ |')
    expect(text).toContain('+ - c. 1650 BC, the year of the low river')
    expect(text).toContain('### annal:101')
    expect(rebuildIndex(runs).map((l) => [l.label, l.status, l.parent])).toEqual([['kush late', 'done', null], ['kush late, other calendar', 'done', id]])
  }, 60_000)

  it('runs with the API settings chosen for it: a fork with other settings writes those steps again', async () => {
    const runs = mkdtempSync(join(tmpdir(), 'chronicle-lab-api-'))
    const id = newRun(runs, 'kush late', ['empire:e69', 'turns:4-5'])
    const asks: Ask[] = []
    const watched: Writer = { name: 'api', write: async (ask, step) => (asks.push(ask), fromFixture.write(ask, step)) }
    expect((await executeRun(runs, id, watched, quiet)).steps.map((s) => s.status)).toEqual(['new', 'new'])
    // Left alone, a step runs as its brief says: Tell at low effort, as in the game.
    expect(asks.map((a) => [a.effort, a.maxTokens, a.settings])).toEqual([['low', 32000, undefined], ['low', 32000, undefined]])
    asks.length = 0
    const hot = forkRun(runs, id, 'kush late, high effort', { steps: { 'game/write': { effort: 'high', maxTokens: 48000 } } })
    expect(readJson<RunConfig>(join(runs, hot, 'run.json'))!.api).toEqual({ steps: { 'game/write': { effort: 'high', maxTokens: 48000 } } })
    expect((await executeRun(runs, hot, watched, quiet)).steps.map((s) => s.status)).toEqual(['new', 'new'])
    expect(asks.map((a) => [a.effort, a.maxTokens])).toEqual([['high', 48000], ['high', 48000]])
    // Its replies are then its own: kept on resuming, and not reused by a run at the game's settings.
    expect((await executeRun(runs, hot, manualWriter(), quiet)).steps.map((s) => s.status)).toEqual(['cached', 'cached'])
    expect(compareRuns(runs, id, hot).text).toMatch(/API settings \| as each brief says \| game\/write=high:48000/)
  }, 60_000)

  it('runs a step on its own model (Lior, 12 Dec 2026): only that step is written again', async () => {
    const runs = mkdtempSync(join(tmpdir(), 'chronicle-lab-model-'))
    const id = newRun(runs, 'kush late', ['empire:e69', 'turns:4-5'])
    const asks: Ask[] = []
    const watched: Writer = { name: 'api', write: async (ask, step) => (asks.push(ask), fromFixture.write(ask, step)) }
    await executeRun(runs, id, watched, quiet)
    asks.length = 0
    const [key, step] = parseApiSetting('game/write=@claude-sonnet-5-5')
    expect(apiSettingText(key, step)).toBe('game/write=@claude-sonnet-5-5')
    const cheap = forkRun(runs, id, 'kush late, sonnet', { steps: { [key]: step } })
    expect((await executeRun(runs, cheap, watched, quiet)).steps.map((s) => s.status)).toEqual(['new', 'new'])
    expect(asks.map((a) => [a.model, a.effort, a.settings])).toEqual([['claude-sonnet-5-5', 'low', 'model=claude-sonnet-5-5'], ['claude-sonnet-5-5', 'low', 'model=claude-sonnet-5-5']])
    expect(compareRuns(runs, id, cheap).text).toMatch(/game\/write=@claude-sonnet-5-5/)
  }, 60_000)

  it('reads a step setting with effort, budget and model, and prices a batch at half', () => {
    expect(parseApiSetting('frame/frame=xhigh:64000@claude-haiku-5-5')).toEqual(['frame/frame', { model: 'claude-haiku-5-5', effort: 'xhigh', maxTokens: 64000 }])
    expect(() => parseApiSetting('game/write=')).toThrow(/not an API setting/)
    const u = { input: 1_000_000, output: 100_000, cacheRead: 0, cacheWrite: 0 }
    expect(usd('claude-opus-5-5', u, true)).toBe(3)
    expect(usd('claude-sonnet-5-5', u)).toBe(3)
    // Haiku 5.5 costs five times as much for a prompt over 100K tokens.
    expect(usd('claude-haiku-5-5', { input: 50_000, output: 10_000, cacheRead: 0, cacheWrite: 0 })).toBe(0.01)
    expect(usd('claude-haiku-5-5', { input: 150_000, output: 10_000, cacheRead: 0, cacheWrite: 0 })).toBe(0.1)
  })

  it('serves the workbench page: start, paste, resume, fork with an edited brief, compare, and stays inside the run', async () => {
    const runs = mkdtempSync(join(tmpdir(), 'lab-api-'))
    const api = createApi({ runs })
    const ask = (method: string, path: string, body?: unknown) => api.route(method, new URL(path, 'http://localhost'), async () => body ?? null)
    const finished = async (job: Job) => {
      while (!job.done) await new Promise((r) => setTimeout(r, 20))
      return job
    }
    const started = (await ask('POST', '/api/runs', { file: resolve(FIX, 'annals-game.json'), label: 'kush', slices: ['empire:e69', 'turns:4-5'], writer: 'manual' })) as { config: RunConfig; job: Job }
    const id = started.config.id
    // A page opened again while the run is going finds its job, log and all; none once it is done.
    expect(((await ask('GET', `/api/jobs?run=${id}`)) as Job | null)?.id).toBe(started.job.id)
    expect((await finished(api.jobs.get(started.job.id)!)).status).toBe('waiting')
    expect(await ask('GET', `/api/jobs?run=${id}`)).toBeNull()

    const brief = ((await ask('GET', `/api/runs/${id}/file?path=2-annals/turn-04/2-write/brief.md`)) as { text: string }).text
    await ask('PUT', `/api/runs/${id}/file?path=2-annals/turn-04/2-write/reply.md`, { text: replyTo(brief) })
    await expect(ask('PUT', `/api/runs/${id}/file?path=2-annals/turn-04/2-write/brief.md`, { text: 'x' })).rejects.toThrow(/Only a step/)
    await expect(ask('GET', `/api/runs/${id}/file?path=../index.jsonl`)).rejects.toThrow(/outside the run/)

    const resumed = (await ask('POST', `/api/runs/${id}/resume`, {})) as Job
    await finished(api.jobs.get(resumed.id)!)
    const turn5 = ((await ask('GET', `/api/runs/${id}/file?path=2-annals/turn-05/2-write/brief.md`)) as { text: string }).text
    await ask('PUT', `/api/runs/${id}/file?path=2-annals/turn-05/2-write/reply.md`, { text: replyTo(turn5) })
    expect((await finished(api.jobs.get(((await ask('POST', `/api/runs/${id}/resume`, {})) as Job).id)!)).status).toBe('done')
    const view = (await ask('GET', `/api/runs/${id}`)) as RunView
    expect(view.steps.map((s) => [s.step, s.status])).toEqual([['2-annals/turn-04', 'cached'], ['2-annals/turn-05', 'pasted']])
    expect(view.steps[0].chain.map((c) => [c.folder, c.status])).toEqual([['1-brief', 'done'], ['2-write', 'cached'], ['3-keep', 'done']])
    expect(view.steps[0].chain[2].files).toContain('result.md')
    expect(view.files).toContain('annals.md')

    const origins = (await ask('GET', `/api/runs/${id}/origins?step=2-annals/turn-05`)) as BriefOrigins
    expect(origins.lines.find((l) => l.text.startsWith('- `char:abrimu`'))?.from).toEqual({ kind: 'ledger', step: '2-annals/turn-04', turn: 4 })
    expect(origins.lines.find((l) => l.text.startsWith('# This stretch'))?.from).toEqual({ kind: 'engine' })
    expect(origins.carried['2-annals/turn-04']).toBeGreaterThan(0)
    // The engine's rolled words are marked where they appear, with what they were rolled from.
    const span = origins.rolls.findIndex((r) => r.what === 'span' && r.shown)
    expect(span).toBeGreaterThanOrEqual(0)
    const marked = origins.lines.find((l) => l.rolls.some((m) => m.roll === span))!
    const m = marked.rolls.find((x) => x.roll === span)!
    expect(marked.text.slice(m.start, m.end)).toBe(origins.rolls[span].chosen)
    // A roll keeps what it was chosen from (no contest lens is rolled since 12 Dec 2026).
    expect(origins.rolls.some((r) => r.what === 'lens')).toBe(false)
    expect(origins.rolls.filter((r) => r.options.length).every((r) => r.options.some((o) => r.chosen.includes(String(o.item))))).toBe(true)

    const child = ((await ask('POST', `/api/runs/${id}/fork`, { label: 'kush, KUSH' })) as { id: string }).id
    await ask('PUT', `/api/runs/${child}/file?path=2-annals/turn-04/2-write/brief.override.md`, { text: brief.replace('Kingdom of Kush', 'Kingdom of KUSH') })
    expect((await finished(api.jobs.get(((await ask('POST', `/api/runs/${child}/resume`, { writer: 'replay', from: id })) as Job).id)!)).status).toBe('done')
    const forked = (await ask('GET', `/api/runs/${child}`)) as RunView
    // The edited brief asks the writer again; turn 5's brief comes out the same, so it is kept.
    expect(forked.steps.map((s) => s.status)).toEqual(['new', 'cached'])

    await ask('POST', `/api/runs/${child}/marks`, { starred: true, note: 'brief edited' })
    const index = (await ask('GET', '/api/runs')) as { id: string; starred?: boolean; note?: string; parent: string | null }[]
    expect(index.find((l) => l.id === child)).toMatchObject({ starred: true, note: 'brief edited', parent: id })
    // Hide moves it to the collapsed Hidden section; unhide brings it back.
    await ask('POST', `/api/runs/${child}/marks`, { hidden: true })
    expect(((await ask('GET', '/api/runs')) as { id: string; hidden?: boolean }[]).find((l) => l.id === child)?.hidden).toBe(true)
    await ask('POST', `/api/runs/${child}/marks`, { hidden: false })
    expect(((await ask('GET', '/api/runs')) as { id: string; hidden?: boolean }[]).find((l) => l.id === child)?.hidden).toBeUndefined()
    expect(readFileSync(join(runs, 'README.md'), 'utf8')).toBe(readFileSync(resolve(process.cwd(), 'packages/chronicle-lab/RUNS.md'), 'utf8'))

    const d = compareData(runs, id, child)
    const first = d.steps.find((s) => s.step === '2-annals/turn-04')!
    expect(first.briefsSame).toBe(false)
    expect(first.sections.filter((s) => s.differs).flatMap((s) => s.diff).some((l) => l.startsWith('+') && l.includes('KUSH'))).toBe(true)
    expect(d.entries.length).toBeGreaterThan(0)
    expect(first.rows[0]).toEqual({ name: 'Brief sent', a: "the engine's", b: 'edited by hand', differs: true })
    expect(first.system).toEqual({ same: true, diff: [] })
    expect(first.sections.find((x) => x.differs)?.textB).toContain('KUSH')
    expect(d.inputs.story).toEqual({ same: true, diff: [] })
    expect(d.inputs.rows.find((r) => r.name === 'Events told')).toMatchObject({ a: '#76, #77, #101, #103, #105', differs: false })
    expect(await ask('GET', `/api/compare?a=${id}&b=${child}`)).toEqual(d)
  }, 60_000)

  it('runs the game recipe: the brief is the game\'s, byte for byte', async () => {
    const runs = mkdtempSync(join(tmpdir(), 'lab-recipe-'))
    const id = newRun(runs, 'whole', [])
    const summary = await executeRun(runs, id, manualWriter(), quiet)
    expect(summary.recipe).toBe('game')
    const { state, feed } = prepare(GAME, [])
    const game = annalsRequest(state, { feed })!
    const pass = join(runs, id, '2-annals', readdirSync(join(runs, id, '2-annals'))[0])
    expect(readFileSync(join(pass, '2-write', 'brief.md'), 'utf8')).toBe(game.prompt)
    expect(readFileSync(join(pass, '2-write', 'system.md'), 'utf8')).toBe(game.system)
    expect(readFileSync(join(pass, '1-brief', 'output.md'), 'utf8')).toBe(game.prompt)
    expect(readJson<StepRecord>(join(pass, 'pass.json'))!.chain!.map((c) => [c.name, c.status])).toEqual([['brief', 'done'], ['write', 'waiting'], ['keep', 'not run']])
    expect(existsSync(join(pass, '3-keep'))).toBe(false)
    expect(readJson(join(runs, id, 'recipe.json'))).toEqual(loadRecipe(runs, 'game'))
  }, 60_000)

  it('opens and resumes a run made before recipes, its replies kept', async () => {
    const runs = mkdtempSync(join(tmpdir(), 'lab-legacy-'))
    const id = newRun(runs, 'kush', ['empire:e69', 'turns:4-5'])
    await executeRun(runs, id, fromFixture, quiet)
    // Back to the old layout: every file of a turn in its folder, step.json, no recipe.json.
    rmSync(join(runs, id, 'recipe.json'))
    for (const turn of ['turn-04', 'turn-05']) {
      const pdir = join(runs, id, '2-annals', turn)
      for (const sub of ['1-brief', '2-write', '3-keep']) for (const f of readdirSync(join(pdir, sub))) if (f !== 'step.json' && f !== 'output.md') cpSync(join(pdir, sub, f), join(pdir, f))
      const { chain: _, ...record } = readJson<StepRecord>(join(pdir, 'pass.json'))!
      writeJson(join(pdir, 'step.json'), record)
      for (const f of ['1-brief', '2-write', '3-keep', 'pass.json']) rmSync(join(pdir, f), { recursive: true })
    }
    const before = compareData(runs, id, id)
    expect(before.steps.map((s) => s.briefsSame)).toEqual([true, true])
    const resumed = await executeRun(runs, id, manualWriter(), quiet)
    expect(resumed.steps.map((s) => s.status)).toEqual(['cached', 'cached'])
    expect(readdirSync(join(runs, id, '2-annals', 'turn-04')).sort()).toEqual(['1-brief', '2-write', '3-keep', 'pass.json'])
  }, 60_000)

  it('runs a two-call recipe, reruns a run on the code as it is, and checks recipes', async () => {
    const runs = mkdtempSync(join(tmpdir(), 'lab-two-'))
    const config = createRun(runs, { file: resolve(FIX, 'annals-game.json'), slices: ['empire:e69', 'turns:4-5'], recipe: 'draft-then-revise' })
    expect(config).toMatchObject({ recipe: 'draft-then-revise', label: 'empire:e69 turns:4-5, draft-then-revise' })
    const summary = await executeRun(runs, config.id, fromFixture, quiet)
    expect(summary.status).toBe('done')
    const pass = summary.steps[0]
    expect(pass.chain!.map((c) => `${c.folder} ${c.status}`)).toEqual(['1-brief done', '2-draft new', '3-revise new', '4-keep done'])
    expect(pass.metrics!.input).toBe(200)
    const revise = readFileSync(join(runs, config.id, pass.step, '3-revise', 'brief.md'), 'utf8')
    expect(revise).toContain('# Your draft')
    expect(revise).toContain(readFileSync(join(runs, config.id, pass.step, '2-draft', 'reply.md'), 'utf8'))
    expect(readFileSync(join(runs, config.id, pass.step, '3-revise', 'system.md'), 'utf8')).toBe(readFileSync(join(runs, config.id, pass.step, '1-brief', 'system.md'), 'utf8'))

    // Rerun: same game, slices and recipe on the code as it is; a step whose prompt is unchanged gets the reply back.
    const again = rerunRun(runs, config.id)
    expect(again).toMatchObject({ recipe: 'draft-then-revise', writer: { name: 'manual', reuse: config.id }, slices: config.slices })
    const rerun = await executeRun(runs, again.id, writerForRun(runs, again), quiet)
    expect(rerun.steps.map((s) => s.chain!.map((c) => c.status).join(' '))).toEqual(['done reused reused done', 'done reused reused done'])
    expect(compareData(runs, config.id, again.id).steps.map((s) => s.briefsSame)).toEqual([true, true])
    // A changed prompt (here: turn 5's draft looks different in the old run) is written afresh: the manual writer waits there, with its cost.
    const old = join(runs, config.id, summary.steps[1].step, '2-draft', 'step.json')
    writeJson(old, { ...readJson<object>(old), inputHash: 'changed' })
    const third = rerunRun(runs, config.id)
    const stopped = await executeRun(runs, third.id, writerForRun(runs, third), quiet)
    expect(stopped.status).toBe('waiting')
    expect(stopped.steps.map((s) => s.chain!.map((c) => c.status).join(' '))).toEqual(['done reused reused done', 'done waiting not run not run'])
    expect(stopped.steps[1].why).toMatch(/about [\d,]+ tokens, about \$[\d.]+ to send/)

    // Same input, another recipe: the parent's unchanged steps are still offered for reuse, and the runs list says whose rerun it is.
    const other = rerunRun(runs, config.id, { recipe: 'reasons-then-write', label: `${config.label} → reasons-then-write` })
    expect(other).toMatchObject({ recipe: 'reasons-then-write', label: `${config.label} → reasons-then-write`, slices: config.slices, writer: { name: 'manual', reuse: config.id } })
    expect(rebuildIndex(runs).find((l) => l.id === other.id)).toMatchObject({ rerunOf: config.id })

    // Your own recipes live in <runs>/recipes and are checked before a run starts.
    writeText(join(runs, 'recipes', 'bad.json'), JSON.stringify({ description: 'x', stage: 'annals', each: 'turn', carry: [], steps: [{ name: 'brief', kind: 'code', use: 'annalBrief' }, { name: 'write', kind: 'llm', reads: ['later'] }] }))
    expect(() => createRun(runs, { file: 'sample', recipe: 'bad' })).toThrow(/no transform "annalBrief".*reads "later".*last step must keep/)
    expect(listRecipes(runs).map((r) => [r.name, r.builtIn])).toEqual([['bad', false], ['article', true], ['draft-check-revise', true], ['draft-then-revise', true], ['game', true], ['histories-scenes', true], ['histories', true], ['podcast', true], ['reasons-then-write', true], ['relations-hindsight', true], ['relations', true], ['sources-best-of-3', true], ['sources-game', true], ['sources-one-call', true], ['story-draft-then-revise', true], ['story', true], ['storylines-as-witnesses', true], ['storylines-history', true], ['storylines', true], ['translate-scope-frame-tell-known-then', true], ['translate-scope-frame-tell-unfolding', true], ['translate-scope-frame-tell', true], ['witnesses', true]])
  }, 60_000)

  it('shows the command line for what the page does', () => {
    expect(commandFor({ kind: 'run', file: 'sample', slices: ['empire:e69'], recipe: 'draft-then-revise', writer: 'manual' })).toBe('npm run lab -- run sample --slice empire:e69 --recipe draft-then-revise --writer manual')
    expect(commandFor({ kind: 'rerun', run: '2026-12-10-0915-kush' })).toBe('npm run lab -- rerun 2026-12-10-0915-kush')
    expect(commandFor({ kind: 'rerun', run: 'r', label: 'r + Write while it happens', recipe: 'translate-scope-frame-tell', relations: '', stepOptions: { 'frameBrief.noHindsight': true } })).toBe('npm run lab -- rerun r --label "r + Write while it happens" --recipe translate-scope-frame-tell --relations none --option frameBrief.noHindsight')
    expect(commandFor({ kind: 'run', file: 'C:\\dev\\my game.json', label: 'kush late' })).toBe('npm run lab -- run "C:\\dev\\my game.json" --label "kush late"')
  })

  it('replays the reply a run kept: the fixed one after a fix round', async () => {
    const runs = mkdtempSync(join(tmpdir(), 'lab-fixed-'))
    const id = newRun(runs, 'kush', ['empire:e69', 'turns:4-5'])
    await executeRun(runs, id, fromFixture, quiet)
    // As if turn 4's first reply had failed its checks and the fix round had written the kept one.
    const write = join(runs, id, '2-annals', 'turn-04', '2-write')
    cpSync(join(write, 'reply.md'), join(write, 'reply.fixed.md'))
    writeFileSync(join(write, 'reply.md'), 'not a reply')
    const replay = newRun(runs, 'kush replayed', ['empire:e69', 'turns:4-5'])
    expect((await executeRun(runs, replay, replayWriter(join(runs, id)), quiet)).status).toBe('done')
  }, 60_000)

  it('copies the reasoning of a replayed or reused reply: the fix round\'s with a fixed reply, marked with its run', async () => {
    const runs = mkdtempSync(join(tmpdir(), 'lab-reasoning-'))
    const id = newRun(runs, 'kush', ['empire:e69', 'turns:4-5'])
    await executeRun(runs, id, fromFixture, quiet)
    const turn4 = join(runs, id, '2-annals', 'turn-04', '2-write')
    const turn5 = join(runs, id, '2-annals', 'turn-05', '2-write')
    // Turn 4 went through a fix round (its kept reply and that round's reasoning); turn 5 was answered with reasoning, no fix.
    cpSync(join(turn4, 'reply.md'), join(turn4, 'reply.fixed.md'))
    writeFileSync(join(turn4, 'thinking.md'), 'first round')
    writeFileSync(join(turn4, 'thinking.fixed.md'), 'fix round')
    writeFileSync(join(turn5, 'thinking.md'), 'turn five')
    const replay = newRun(runs, 'kush replayed', ['empire:e69', 'turns:4-5'])
    expect((await executeRun(runs, replay, replayWriter(join(runs, id)), quiet)).status).toBe('done')
    const step = (run: string, turn: string) => join(runs, run, '2-annals', turn, '2-write')
    expect(readFileSync(join(step(replay, 'turn-04'), 'thinking.md'), 'utf8')).toBe('fix round')
    expect(readFileSync(join(step(replay, 'turn-05'), 'thinking.md'), 'utf8')).toBe('turn five')
    expect(readJson<{ thinkingFrom?: string }>(join(step(replay, 'turn-05'), 'step.json'))?.thinkingFrom).toBe(id)
    const view = runView(runs, replay).steps.find((s) => s.step === '2-annals/turn-05')!.chain.find((c) => c.kind === 'llm')!
    expect(view.reasoning).toEqual({ from: id })
    // Reused: the same prompt gets that run's reply back, its reasoning with it, and says where both came from.
    const reused = newRun(runs, 'kush reused', ['empire:e69', 'turns:4-5'])
    expect((await executeRun(runs, reused, reuseWriter(join(runs, id), manualWriter()), quiet)).status).toBe('done')
    const record = readJson<{ status: string; reusedFrom?: string; thinkingFrom?: string }>(join(step(reused, 'turn-04'), 'step.json'))!
    expect(record).toMatchObject({ status: 'reused', reusedFrom: id, thinkingFrom: id })
    expect(readFileSync(join(step(reused, 'turn-04'), 'thinking.md'), 'utf8')).toBe('fix round')
    // Kept on a resume: the step is cached, still from that run.
    await executeRun(runs, reused, manualWriter(), quiet)
    expect(readJson<{ thinkingFrom?: string }>(join(step(reused, 'turn-04'), 'step.json'))?.thinkingFrom).toBe(id)
  }, 60_000)

  it('an action whose events reach back into the pass before joins it, as the game does: the annals keep a stretch from where they stopped', () => {
    // 12 Dec 2026: the Elamites' event 19 came between the Mitanni's 17 and 20, and its pass failed: "The annals already reach event 20".
    const ev = (seq: number, empire: string) => ({ seq, turn: 2, kind: 'build', text: `event ${seq}`, empires: [empire], areas: [] })
    const state = { game: { chronicle: [ev(13, 'e36'), ev(14, 'e36'), ev(17, 'e14'), ev(19, 'e20'), ev(20, 'e14')] } } as unknown as Parameters<typeof actionPasses>[0]
    expect(actionPasses(state, [13, 14, 17, 19, 20])).toEqual([
      { turn: 2, actor: 'e36', only: [13, 14] },
      { turn: 2, actor: 'e14', only: [17, 19, 20] },
    ])
    // Actions that follow one another stay passes of their own.
    expect(actionPasses(state, [13, 14, 17, 19]).map((p) => p.only)).toEqual([[13, 14], [17], [19]])
  })

  it('says why a reply has no reasoning: pasted or replayed, reused, sent before the lab kept it, or Claude chose not to think', () => {
    const sdir = mkdtempSync(join(tmpdir(), 'lab-why-'))
    writeFileSync(join(sdir, 'reply.md'), 'a reply')
    const api = { model: 'claude-opus-5-5', effort: 'low', input: 10, output: 1234, cacheRead: 0, cacheWrite: 0, usd: 0.01, ms: 5, firstTokenMs: 1, fixRounds: 0, estimated: false }
    const after = new Date(REASONING_SINCE + 3_600_000).toISOString()
    expect(reasoningNote({ status: 'new', metrics: { ...api, estimated: true, usd: null }, at: after }, sdir)).toMatch(/^Written by hand \(pasted\) or replayed/)
    expect(reasoningNote({ status: 'pasted', metrics: null, at: after }, sdir)).toMatch(/^Written by hand/)
    expect(reasoningNote({ status: 'reused', reusedFrom: 'run-x', metrics: api, at: after }, sdir)).toBe('Reply reused from run run-x: its reasoning is copied when that run had one.')
    expect(reasoningNote({ status: 'reused', metrics: api, at: after }, sdir, 'run-y')).toContain('from run run-y')
    expect(reasoningNote({ status: 'new', metrics: api, at: '2026-12-10T17:08:41.683Z' }, sdir)).toMatch(/^Written before the lab kept Claude’s reasoning \(12 Dec\)/)
    // The files were written just now (after 12 Dec), so the step's own time decides.
    expect(reasoningNote({ status: 'new', metrics: api, at: after }, sdir)).toBe('Claude answered without reasoning. Thinking is adaptive: Claude decides when to think, and often doesn’t at low effort or on short briefs (this step: effort low, 1,234 output tokens). A higher effort for this step makes reasoning more likely.')
    // From the files: a note only without thinking.md or thinking.fixed.md; a fix round's alone counts.
    writeJson(join(sdir, 'step.json'), { status: 'new', metrics: api, at: after })
    expect(stepReasoning(sdir).note).toMatch(/^Claude answered without reasoning/)
    writeFileSync(join(sdir, 'thinking.fixed.md'), 'fix round')
    expect(stepReasoning(sdir)).toEqual({})
  })

  it('runs draft, checks, revise: the revise prompt carries what the checks found', async () => {
    const runs = mkdtempSync(join(tmpdir(), 'lab-check-'))
    const config = createRun(runs, { file: resolve(FIX, 'annals-game.json'), slices: ['empire:e69', 'turns:4-5'], recipe: 'draft-check-revise' })
    // A draft that leaves an event untold: the checks name it, and the revise step (the fixture writer) tells it.
    const drafting: Writer = { name: 'replay', write: async (ask, step) => (step.endsWith('2-draft') ? { ...(await fromFixture.write(ask, step)), reply: '```json\n{"entries": [], "ledger": {}}\n```\n' } as Awaited<ReturnType<Writer['write']>> : fromFixture.write(ask, step)) }
    const summary = await executeRun(runs, config.id, drafting, quiet)
    expect(summary.status).toBe('done')
    const pass = join(runs, config.id, summary.steps[0].step)
    expect(summary.steps[0].chain!.map((c) => `${c.folder} ${c.status}`)).toEqual(['1-brief done', '2-draft new', '3-check done', '4-revise new', '5-keep done'])
    const found = readFileSync(join(pass, '3-check', 'output.md'), 'utf8')
    expect(found).toMatch(/^The checks found:/)
    expect(found).toContain('#76')
    expect(readFileSync(join(pass, '4-revise', 'brief.md'), 'utf8')).toContain(found.trim())
    expect(summary.steps[0].checks!.errors).toEqual([])
  }, 60_000)

  it('runs why first: the reasons, all kept, go under their events in the annals brief', async () => {
    const runs = mkdtempSync(join(tmpdir(), 'lab-reasons-'))
    const config = createRun(runs, { file: resolve(FIX, 'annals-game.json'), slices: ['empire:e69', 'turns:4-5'], recipe: 'reasons-then-write' })
    // Every venture gets a reason for each people in it, from its heading (#76, #77) and the ids it names.
    const reasoning: Writer = {
      name: 'replay',
      write: async (ask, step) => {
        if (!step.endsWith('3-reasons')) return fromFixture.write(ask, step)
        const reasons = [...ask.prompt.matchAll(/^## .+ \(((?:#\d+(?:, )?)+)\)$/gm)].flatMap((m) => {
          const events = [...m[1].matchAll(/#(\d+)/g)].map((x) => Number(x[1]))
          return ['empire:e69', 'empire:e27'].map((people) => ({ events, people, whose: 'the king', wanted: `the river road, for ${people}`, expected: 'a quick end', from: 'contest', strength: 'strong', explains: 'the march' }))
        })
        const done = await fromFixture.write(ask, step)
        return { ...done, reply: '```json\n' + JSON.stringify({ reasons, motives: ['`annal:76` the Kingdom of Kush: the river road (strong)'] }) + '\n```\n' } as Awaited<ReturnType<Writer['write']>>
      },
    }
    const summary = await executeRun(runs, config.id, reasoning, quiet)
    expect(summary.status).toBe('done')
    const turn4 = join(runs, config.id, summary.steps[0].step)
    expect(summary.steps[0].chain!.map((c) => c.folder)).toEqual(['1-brief', '2-reasons-brief', '3-reasons', '4-with-reasons', '5-write', '6-keep'])
    const reasonsBrief = readFileSync(join(turn4, '2-reasons-brief', 'output.md'), 'utf8')
    expect(reasonsBrief).toMatch(/^# Reasons Brief \(period 4\)/)
    expect(reasonsBrief).toContain('(#76, #77)')
    const brief = readFileSync(join(turn4, '4-with-reasons', 'output.md'), 'utf8')
    expect(brief).toContain('**The reasons come first.**')
    expect(brief).not.toContain('No why beyond the record')
    expect(brief).toMatch(/- #76 [^\n]*\n  - reasons, the Kingdom of Kush: the king, the river road, for empire:e69, expecting a quick end \(strong\)/)
    expect(brief).toContain('## Motives for the ledger')
    // Period 5: the Minoans march on Kush, and the engine finds the contest of period 4 between the same peoples.
    const turn5 = readFileSync(join(runs, config.id, summary.steps[1].step, '2-reasons-brief', 'output.md'), 'utf8')
    expect(turn5).toMatch(/Earlier contests[^\n]*\n- #77, period 4, Egypt: Battle of Egypt/)
  }, 60_000)

  it('runs Translate, Scope, Frame, Tell: a pass per empire action, the frame under its events, lined up with a run by turn', async () => {
    const runs = mkdtempSync(join(tmpdir(), 'lab-frame-'))
    const config = createRun(runs, { file: resolve(FIX, 'annals-game.json'), slices: ['empire:e69', 'turns:4-5'], recipe: 'translate-scope-frame-tell' })
    // A frame for every event the brief lists (its scope headings name the peoples), with no beliefs, the peoples'
    // desires, and the intention inferred from the deed.
    const framing: Writer = {
      name: 'replay',
      write: async (ask, step) => {
        const done = await fromFixture.write(ask, step)
        if (!step.endsWith('5-frame')) return done
        const scoped = [...ask.prompt.matchAll(/^## For event #(\d+): .*$/gm)].map((m) => ({ event: Number(m[1]), peoples: [...m[0].matchAll(/`(empire:[a-z0-9]+)`/g)].map((x) => x[1]) }))
        const events = scoped.map((s) => ({ event: s.event, beliefs: {}, desires: Object.fromEntries(s.peoples.map((p) => [p, ['the river road']])), intention: { main: 'to hold the river road', secondary: [], risk: 'the homeland left bare', tension: '', link: '' } }))
        return { ...done, reply: '```json\n' + JSON.stringify({ season: 'One blow, struck north.', events }) + '\n```\n' } as Awaited<ReturnType<Writer['write']>>
      },
    }
    const summary = await executeRun(runs, config.id, framing, quiet)
    expect(summary.status).toBe('done')
    // Period 4 is Kush's action; period 5 the Minoans' march on Kush.
    expect(summary.steps.map((s) => s.step)).toEqual(['2-annals/turn-04-e69', '2-annals/turn-05-e27'])
    expect(summary.steps[0].chain!.map((c) => c.folder)).toEqual(['1-brief', '2-action', '3-scope', '4-frame-brief', '5-frame', '6-with-frame', '7-tell', '8-keep'])
    const turn5 = join(runs, config.id, summary.steps[1].step)
    expect(readFileSync(join(turn5, '3-scope', 'output.md'), 'utf8')).toMatch(/- #77 \(period 4, the same peoples and the same lands\)/)
    const told = readFileSync(join(turn5, '6-with-frame', 'output.md'), 'utf8')
    // The stakes in glory reach the frame brief; nothing is carried from the last Frame.
    expect(readFileSync(join(turn5, '4-frame-brief', 'output.md'), 'utf8')).toMatch(/- glory at the last harvest: [^\n]*\n- the seas of the wide world/)
    expect(told).toMatch(/- #101 [^\n]*\n  - intention \(the frame\): to hold the river road; risk: the homeland left bare\n  - desired by the Minoans: the river road\n  - desired by the Kingdom of Kush: the river road\n  - the season: One blow, struck north\./)
    expect(told.split(CACHE_MARK)).toHaveLength(2)
    // The cache marks become cache breakpoints, and are never sent.
    const blocks = contentOf(told)
    expect(blocks.map((b) => !!b.cache_control)).toEqual([true, false])
    expect(blocks.map((b) => b.text).join('')).toBe(told.replace(CACHE_MARK, ''))
    // A run by turn and this run line up turn by turn, for the judge and the comparison.
    const base = createRun(runs, { file: resolve(FIX, 'annals-game.json'), slices: ['empire:e69', 'turns:4-5'] })
    await executeRun(runs, base.id, fromFixture, quiet)
    expect(pairKey(['2-annals/turn-04-e69', '2-annals/turn-05-e27', '2-annals/turn-05-e14'])('2-annals/turn-04-e69')).toBe('2-annals/turn-04')
    expect(pairKey(['2-annals/turn-05-e27', '2-annals/turn-05-e14'])('2-annals/turn-05-e27')).toBe('2-annals/turn-05-e27')
    // The judge reads each run's own pass for the turn (here both told the same, from the same recorded annals).
    const judged = judgePrompts(runs, base.id, config.id, '2-annals/turn-05')
    expect(judged.x).not.toBeNull()
    expect(judged.x).toBe(judged.y)
    expect(compareData(runs, base.id, config.id).steps.map((s) => s.step)).toEqual(['2-annals/turn-04', '2-annals/turn-05'])
  }, 60_000)

  it('Frames of a period in parallel (an option): every Frame of the period is asked before its first Tell, and the annals come out the same', async () => {
    const runs = mkdtempSync(join(tmpdir(), 'lab-frames-ahead-'))
    // A frame for every event the brief lists, as above; the calls are noted as they start and end.
    const calls: string[] = []
    const framing: Writer = {
      name: 'replay',
      write: async (ask, step) => {
        calls.push(`start ${step}`)
        await new Promise((r) => setTimeout(r, 5))
        const done = await fromFixture.write(ask, step)
        calls.push(`end ${step}`)
        if (!step.endsWith('5-frame')) return done
        const scoped = [...ask.prompt.matchAll(/^## For event #(\d+): .*$/gm)].map((m) => ({ event: Number(m[1]), peoples: [...m[0].matchAll(/`(empire:[a-z0-9]+)`/g)].map((x) => x[1]) }))
        const events = scoped.map((s) => ({ event: s.event, beliefs: {}, desires: Object.fromEntries(s.peoples.map((p) => [p, ['the river road']])), intention: { main: 'to hold the river road', secondary: [], risk: 'the homeland left bare', tension: '', link: '' } }))
        return { ...done, reply: '```json\n' + JSON.stringify({ season: 'One blow, struck north.', events }) + '\n```\n' } as Awaited<ReturnType<Writer['write']>>
      },
    }
    const run = async (stepOptions?: Record<string, boolean>) => {
      const config = createRun(runs, { file: resolve(FIX, 'annals-game.json'), slices: ['turns:5-5'], recipe: 'translate-scope-frame-tell', ...(stepOptions ? { stepOptions } : {}) })
      calls.length = 0
      const summary = await executeRun(runs, config.id, framing, quiet)
      return { summary, calls: [...calls], annals: readFileSync(join(runs, config.id, 'annals.md'), 'utf8') }
    }
    const inOrder = await run()
    const ahead = await run({ 'frameBrief.periodStart': true })
    expect(inOrder.summary.status).toBe('done')
    expect(ahead.summary.status).toBe('done')
    const passes = ahead.summary.steps.map((s) => s.step)
    expect(passes.length).toBeGreaterThan(1)
    // In order: frame, tell, frame, tell. Ahead: every Frame started before the first Tell, all at once; each kept Frame is then reused in its pass.
    const firstTell = ahead.calls.findIndex((c) => c.startsWith('start') && c.endsWith('7-tell'))
    const frames = ahead.calls.filter((c) => c.startsWith('start') && c.endsWith('5-frame'))
    expect(frames).toHaveLength(passes.length)
    expect(ahead.calls.findIndex((c) => c.startsWith('end'))).toBe(passes.length)
    expect(ahead.calls.lastIndexOf(frames.at(-1)!)).toBeLessThan(firstTell)
    expect(ahead.summary.steps.map((s) => s.chain!.find((c) => c.folder === '5-frame')!.status)).toEqual(passes.map(() => 'cached'))
    expect(inOrder.calls.filter((c) => c.startsWith('start')).map((c) => c.split('/').at(-1))).toEqual(passes.flatMap(() => ['5-frame', '7-tell']))
    // The kept annals: the same, in the same order.
    expect(ahead.annals).toBe(inOrder.annals)
  }, 120_000)

  it('no hindsight as options: "You write while it happens" on the annals brief, mistaken only from what was known then in Frame, both off by default', async () => {
    const runs = mkdtempSync(join(tmpdir(), 'lab-unfolding-'))
    const briefs = async (recipe: string) => {
      const config = createRun(runs, { file: resolve(FIX, 'annals-game.json'), slices: ['empire:e69', 'turns:4-4'], recipe, writer: 'manual' })
      const summary = await executeRun(runs, config.id, manualWriter(), quiet)
      const pass = join(runs, config.id, summary.steps[0].step)
      return { brief: readFileSync(join(pass, '1-brief', 'output.md'), 'utf8'), frame: readFileSync(join(pass, '4-frame-brief', 'output.md'), 'utf8') }
    }
    const old = await briefs('translate-scope-frame-tell')
    const unfolding = await briefs('translate-scope-frame-tell-unfolding')
    // Off: the old wording.
    expect(old.brief).not.toContain(UNFOLDING_GUIDE)
    expect(old.frame).not.toContain(NO_HINDSIGHT)
    expect(old.frame).toContain('Where the record (the stakes, what followed) shows it was wrong')
    // On: the paragraph right after the task's first, and nothing else changed.
    expect(unfolding.brief).toBe(unfoldingBrief(old.brief))
    expect(unfolding.brief).toContain(`So be complete, concrete and exact.\n\n${UNFOLDING_GUIDE}\n\n`)
    expect(unfolding.brief.replace(`${UNFOLDING_GUIDE}\n\n`, '')).toBe(old.brief)
    expect(unfolding.frame).toBe(old.frame.replace('Where the record (the stakes, what followed) shows it was wrong, say how in `mistaken`; otherwise leave it empty.', NO_HINDSIGHT).replace('how the record shows it wrong, or empty', 'how what was known then shows it wrong, or empty'))
    expect(() => unfoldingBrief('no task here')).toThrow(/no annals task/)
  }, 60_000)

  it('a step option switched by the run, not the recipe: its brief changes, so the step that reads it is written again; rerun and fork lay theirs over the run\'s', async () => {
    const runs = mkdtempSync(join(tmpdir(), 'lab-step-option-'))
    try {
      const frameHash = async (id: string) => {
        const summary = await executeRun(runs, id, writerForRun(runs, runConfig(runs, id)), quiet)
        const pass = join(runs, id, summary.steps[0].step)
        return { hash: readJson<{ inputHash: string }>(join(pass, '5-frame', 'step.json'))!.inputHash, brief: readFileSync(join(pass, '4-frame-brief', 'output.md'), 'utf8'), step: readJson<{ options?: Record<string, unknown> }>(join(pass, '4-frame-brief', 'step.json'))! }
      }
      const a = createRun(runs, { file: resolve(FIX, 'annals-game.json'), slices: ['empire:e69', 'turns:4-4'], recipe: 'translate-scope-frame-tell', writer: 'manual' })
      const off = await frameHash(a.id)
      expect(off.brief).not.toContain(NO_HINDSIGHT)
      const same = rerunRun(runs, a.id)
      expect((await frameHash(same.id)).hash).toBe(off.hash)
      const b = rerunRun(runs, a.id, { stepOptions: { 'frameBrief.noHindsight': true } })
      expect(b.stepOptions).toEqual({ 'frameBrief.noHindsight': true })
      const on = await frameHash(b.id)
      expect(on.brief).toContain(NO_HINDSIGHT)
      expect(on.step.options).toEqual({ noHindsight: true })
      expect(on.hash).not.toBe(off.hash)
      // A fork keeps the run's step options and adds its own; an unknown one is refused.
      const f = forkRun(runs, b.id, 'fork', undefined, { 'frameBrief.onlyKnownThen': true })
      expect(runConfig(runs, f).stepOptions).toEqual({ 'frameBrief.noHindsight': true, 'frameBrief.onlyKnownThen': true })
      expect(() => createRun(runs, { file: 'sample', stepOptions: { 'frameBrief.nope': true } })).toThrow(/has no option "nope"/)
      expect(commandFor({ kind: 'rerun', run: a.id, stepOptions: { 'frameBrief.noHindsight': true, 'annalsBrief.unfolding': false } })).toBe(`npm run lab -- rerun ${a.id} --option frameBrief.noHindsight --option "annalsBrief.unfolding=off"`)
    } finally {
      rmSync(runs, { recursive: true, force: true })
    }
  }, 60_000)

  it('only what was known then, an option of the frame brief: off, the brief as before; on, only what came after the action is left out', () => {
    const { state, feed } = prepare(GAME, [])
    let differ = 0
    for (const turn of [...new Set(state.game.chronicle.map((e) => e.turn))]) {
      for (const action of empireActions(state.game.chronicle.filter((e) => e.turn === turn && e.text))) {
        const only = action.groups[0]?.events
        if (!only?.length) continue
        const before = frameBrief(state, { only, feed })?.prompt ?? ''
        expect(frameBrief(state, { only, feed, onlyKnownThen: false })?.prompt ?? '').toBe(before)
        const known = frameBrief(state, { only, feed, onlyKnownThen: true })?.prompt ?? ''
        if (known === before) continue
        differ++
        const kept = new Set(known.split('\n'))
        const was = new Set(before.split('\n'))
        const first = Math.min(...only)
        // Left out: how the period's harvest moved the stakes, the season's events after the told ones, other peoples' notes.
        for (const line of before.split('\n').filter((l) => !kept.has(l))) {
          const later = /^- #(\d+): /.exec(line)
          expect(/by this period's harvest/.test(line) || line.startsWith('## Also in the same season') || (later !== null && Number(later[1]) > first) || /^- (the .*'s ruler|a ruler): /.test(line), line).toBe(true)
        }
        // Nothing new but what the shorter stakes leave: a stake line without its harvest, or "- none" for notes.
        for (const line of known.split('\n').filter((l) => !was.has(l))) expect(line === '- none' || line === '' || /^- .*: /.test(line), line).toBe(true)
        expect(known).not.toMatch(/by this period's harvest/)
      }
    }
    expect(differ).toBeGreaterThan(0)
  })

  it('shows, copies and saves recipes through the page, checking them first', async () => {
    const runs = mkdtempSync(join(tmpdir(), 'lab-recipes-'))
    const api = createApi({ runs })
    const ask = (method: string, path: string, body?: unknown) => api.route(method, new URL(path, 'http://localhost'), async () => body ?? null)
    const game = (await ask('GET', '/api/recipes/game')) as { recipe: { steps: { name: string }[] }; builtIn: boolean }
    expect(game.builtIn).toBe(true)
    expect(game.recipe.steps.map((s) => s.name)).toEqual(['brief', 'write', 'keep'])
    const mine = JSON.parse(JSON.stringify(game.recipe)) as { name?: string; description: string; steps: Record<string, unknown>[] }
    delete mine.name
    mine.description = 'mine'
    mine.steps[1] = { ...mine.steps[1], effort: 'high' }
    expect(await ask('PUT', '/api/recipes/game-high', { recipe: mine })).toMatchObject({ recipe: { name: 'game-high' } })
    expect(readJson<{ steps: { effort?: string }[] }>(join(runs, 'recipes', 'game-high.json'))!.steps[1].effort).toBe('high')
    expect(((await ask('GET', '/api/recipes')) as { name: string; builtIn: boolean }[]).find((r) => r.name === 'game-high')).toMatchObject({ builtIn: false })
    await expect(ask('PUT', '/api/recipes/broken', { recipe: { ...mine, steps: mine.steps.slice(0, 2) } })).rejects.toThrow(/last step must keep/)
    expect(existsSync(join(runs, 'recipes', 'broken.json'))).toBe(false)
    await expect(ask('PUT', '/api/recipes/Bad Name', { recipe: mine })).rejects.toThrow(/lowercase/)
    expect(((await ask('GET', '/api/transforms')) as { name: string }[]).map((t) => t.name)).toEqual(['annalsBrief', 'annalsChecks', 'keepAnnals', 'keepTold', 'reasonsBrief', 'withReasons', 'action', 'scope', 'frameBrief', 'withFrame', 'relationsBrief', 'keepRelations', 'threadsBrief', 'keepThreads', 'critiqueBrief', 'sourcesBrief', 'expandBrief', 'keepSources', 'pickBest', 'storyBrief', 'podcastBrief', 'articleBrief', 'keepFormat', 'witnessPlan', 'keepWitnesses', 'storylineThread', 'storylineBrief', 'threadCulture', 'threadSetting', 'threadFrame', 'threadWitness', 'keepStoryline'])
  })

  it('asks which model fits a step: the prompt to copy, a pasted answer kept beside the step, the suggestion read from it', async () => {
    const runs = mkdtempSync(join(tmpdir(), 'lab-advice-'))
    const api = createApi({ runs })
    const ask = (method: string, path: string, body?: unknown) => api.route(method, new URL(path, 'http://localhost'), async () => body ?? null)
    const id = newRun(runs, 'kush', ['empire:e69', 'turns:4-5'])
    await executeRun(runs, id, fromFixture, quiet)
    const at = `/api/runs/${id}/model-advice?pass=2-annals/turn-04&folder=2-write`
    type View = { key: string; system: string; prompt: string; advice: string | null; setting: string | null; job: Job | null }
    const view = (await ask('GET', at)) as View
    expect(view.key).toBe('game/write')
    expect(view.advice).toBeNull()
    expect(view.job).toBeNull()
    const brief = readFileSync(join(runs, id, '2-annals/turn-04/2-write/brief.md'), 'utf8')
    const reply = readFileSync(join(runs, id, '2-annals/turn-04/2-write/reply.md'), 'utf8')
    expect(view.prompt).toContain(brief)
    expect(view.prompt).toContain(reply.trim())
    expect(view.prompt).toContain('claude-haiku-5-5')
    expect(view.system).toContain('"maxTokens"')
    // An answer from a chat, pasted: kept as model-advice.md, which never makes the step stale.
    const answer = 'Sonnet will do.\n\n```json\n{"model": "claude-sonnet-5-5", "effort": "medium", "maxTokens": 32000, "why": "A careful but bounded task."}\n```\n'
    await ask('PUT', `/api/runs/${id}/file?path=2-annals/turn-04/2-write/model-advice.md`, { text: answer })
    const kept = (await ask('GET', at)) as View
    expect(kept.advice).toBe(answer)
    expect(kept.setting).toBe('game/write=medium:32000@claude-sonnet-5-5')
    // Asked through the API: its reasoning is kept beside it and shown with it; a pasted answer drops it.
    const sdir = join(runs, id, '2-annals/turn-04/2-write')
    keepAdvice(sdir, answer, 'Weighed Sonnet against Opus.')
    expect(((await ask('GET', at)) as View & { thinking: string | null }).thinking).toBe('Weighed Sonnet against Opus.')
    await ask('PUT', `/api/runs/${id}/file?path=2-annals/turn-04/2-write/model-advice.md`, { text: answer })
    expect(existsSync(join(sdir, ADVICE_THINKING_FILE))).toBe(false)
    expect(((await ask('GET', at)) as View & { thinking: string | null }).thinking).toBeNull()
    expect(((await ask('GET', `/api/runs/${id}`)) as RunView).steps.some((s) => s.stale)).toBe(false)
    await expect(ask('GET', `/api/runs/${id}/model-advice?pass=../x&folder=`)).rejects.toThrow(/Which step/)
    expect(parseAdvice('no block')).toBeNull()
    expect(parseAdvice('```json\n{"model": "x y", "effort": "huge"}\n```')).toBeNull()
    expect(parseAdvice('```json\n{"effort": "low"}\n```\nthen\n```json\n{"effort": "high", "maxTokens": 8000.4}\n```')).toEqual({ effort: 'high', maxTokens: 8000 })
  })

  it('forks at any arrow: an edited code step output, or the run\'s own recipe, and marks what Run redoes', async () => {
    const runs = mkdtempSync(join(tmpdir(), 'lab-arrow-'))
    const api = createApi({ runs })
    const ask = (method: string, path: string, body?: unknown) => api.route(method, new URL(path, 'http://localhost'), async () => body ?? null)
    const id = newRun(runs, 'kush', ['empire:e69', 'turns:4-5'])
    await executeRun(runs, id, fromFixture, quiet)
    expect(((await ask('GET', `/api/runs/${id}`)) as RunView).steps.some((s) => s.stale)).toBe(false)

    // The engine's brief, edited as the brief step's output: handed to write in place of the engine's.
    const child = forkRun(runs, id, 'kush, edited brief')
    expect(((await ask('GET', `/api/runs/${child}`)) as RunView).steps.some((s) => s.stale)).toBe(false)
    const brief = readFileSync(join(runs, child, '2-annals/turn-04/1-brief/output.md'), 'utf8')
    await new Promise((r) => setTimeout(r, 600))
    await ask('PUT', `/api/runs/${child}/file?path=2-annals/turn-04/1-brief/output.override.md`, { text: brief.replace('Kingdom of Kush', 'Kingdom of KUSH') })
    const before = (await ask('GET', `/api/runs/${child}`)) as RunView
    expect(before.steps[0].chain.map((c) => [c.name, Boolean(c.changed), Boolean(c.stale)])).toEqual([['brief', true, true], ['write', false, true], ['keep', false, true]])
    expect(before.steps[1].stale).toBe(true)
    const resumed = await executeRun(runs, child, replayWriter(join(runs, id)), quiet)
    expect(resumed.steps[0].chain!.map((c) => c.status)).toEqual(['edited', 'new', 'done'])
    expect(readFileSync(join(runs, child, '2-annals/turn-04/2-write/brief.md'), 'utf8')).toContain('Kingdom of KUSH')
    expect(readFileSync(join(runs, child, '2-annals/turn-04/1-brief/output.md'), 'utf8')).toBe(brief)
    expect(((await ask('GET', `/api/runs/${child}`)) as RunView).steps.some((s) => s.stale)).toBe(false)

    // The run's own recipe: checked before it is saved; a saved edit makes every step stale.
    const recipe = readJson<{ steps: Record<string, unknown>[] }>(join(runs, child, 'recipe.json'))!
    await expect(ask('PUT', `/api/runs/${child}/file?path=recipe.json`, { text: JSON.stringify({ ...recipe, steps: recipe.steps.slice(0, 2) }) })).rejects.toThrow(/last step must keep/)
    await new Promise((r) => setTimeout(r, 600))
    recipe.steps[1] = { ...recipe.steps[1], effort: 'high' }
    await ask('PUT', `/api/runs/${child}/file?path=recipe.json`, { text: JSON.stringify(recipe) })
    expect(((await ask('GET', `/api/runs/${child}`)) as RunView).steps.every((s) => s.stale)).toBe(true)
    // An empty override goes back to the engine's output.
    await ask('PUT', `/api/runs/${child}/file?path=2-annals/turn-04/1-brief/output.override.md`, { text: '' })
    expect(existsSync(join(runs, child, '2-annals/turn-04/1-brief/output.override.md'))).toBe(false)
  }, 60_000)
  it('lines up two recipes step by step, and judges them blind in both orders against your marks', async () => {
    const runs = mkdtempSync(join(tmpdir(), 'lab-judge-'))
    const a = newRun(runs, 'kush', ['empire:e69', 'turns:4-5'])
    await executeRun(runs, a, fromFixture, quiet)
    // B: the draft-check-revise recipe, whose every entry opens with "Then,".
    const b = newRun(runs, 'kush, then', ['empire:e69', 'turns:4-5'])
    writeJson(join(runs, b, 'run.json'), { ...readJson<RunConfig>(join(runs, b, 'run.json'))!, recipe: 'draft-check-revise' })
    const then: Writer = {
      name: 'replay',
      write: async (ask, step) => {
        const r = await fromFixture.write(ask, step)
        return r.kind === 'reply' ? { ...r, reply: r.reply.replace(/"text": "/g, '"text": "Then, ') } : r
      },
    }
    expect((await executeRun(runs, b, then, quiet)).status).toBe('done')

    // Compare lines the steps up by name: A's three, B's five, B's own put before the step they share.
    const d = compareData(runs, a, b)
    expect(d.steps[0].chain.map((c) => [c.name, c.only ?? ''])).toEqual([['brief', ''], ['write', 'A'], ['draft', 'B'], ['check', 'B'], ['revise', 'B'], ['keep', '']])
    expect(d.steps[0].chain.find((c) => c.name === 'brief')!.output!.same).toBe(true)
    expect(d.steps[0].chain.find((c) => c.name === 'keep')!.output!.same).toBe(false)
    expect(d.steps[0].chain.find((c) => c.name === 'write')!.only).toBe('A')
    expect(d.judge).toBeNull()
    expect(d.judgePlan).toMatchObject({ turns: 2, calls: 4, todo: 4 })

    // The judge: scores A's plain entries 8s, B's "Then," entries 6s, and one point more for whichever it was shown first.
    let calls = 0
    const verdict = (prompt: string) => {
      // Turn 5's briefs differ (each run's ledger carries its own turn 4), so Y's brief sits between the accounts.
      const yBrief = prompt.indexOf('# The brief Y')
      const x = prompt.slice(prompt.indexOf('# Account X'), yBrief > 0 ? yBrief : prompt.indexOf('# Account Y'))
      const y = prompt.slice(prompt.indexOf('# Account Y'))
      const score = (t: string, first: boolean) => ({ grounded: t.includes('Then,') ? 6 : 8, register: 7, causes: 7, fresh: 7, readable: first ? 8 : 7, stockDevices: [], canonBreaches: t.includes('Then,') ? ['opens every entry the same way'] : [] })
      const X = score(x, true)
      const Y = score(y, false)
      return '```json\n' + JSON.stringify({ X, Y, prefers: X.grounded > Y.grounded ? 'X' : 'Y', margin: 'clear', why: 'One opens every entry with "Then,".' }) + '\n```'
    }
    const judgeWriter: Writer = { name: 'api', write: async (ask) => (calls++, { kind: 'reply', reply: verdict(ask.prompt), metrics: { model: ask.model, effort: ask.effort, input: 1000, output: 100, cacheRead: 0, cacheWrite: 0, usd: 0.0075, ms: 10, firstTokenMs: 1, fixRounds: 0, estimated: false } }) }

    // By hand first: each brief written, waiting for a pasted reply; it is blind (no run, recipe or label in it).
    let report = await runJudge(runs, a, b, manualWriter(), {}, quiet)
    expect(report.totals.pending).toBe(2)
    const dir = judgeDir(runs, a, b)
    const brief = readFileSync(join(dir, 'turn-04/a-first/brief.md'), 'utf8')
    expect(brief).toContain('# The brief both writers were given')
    expect(brief).not.toMatch(new RegExp(`${a}|${b}|draft-check-revise|kush, then`))
    writeFileSync(join(dir, 'turn-04/a-first/reply.md'), verdict(brief))
    writeFileSync(join(dir, 'turn-04/b-first/reply.md'), 'No JSON here.')
    report = await runJudge(runs, a, b, manualWriter(), {}, quiet)
    expect(report.turns[0].orders.map((o) => o.status)).toEqual(['judged', 'failed'])
    expect(report.turns[0].orders[1].why).toMatch(/no JSON object.*Edit .*reply\.md/)
    rmSync(join(dir, 'turn-04/b-first/reply.md'))

    // Your marks for turn 4: A 4, B 2.
    setMarks(runs, a, { turn: 4, mark: 4, note: 'plain and dry' })
    setMarks(runs, b, { turn: '04', mark: 2 })
    expect(readMarks(runs, a).turns).toEqual({ 'turn-04': { mark: 4, note: 'plain and dry' } })
    expect(() => setMarks(runs, a, { turn: 4, mark: 7 })).toThrow(/1 to 5/)

    // Through the API: only the three calls not judged yet.
    report = await runJudge(runs, a, b, judgeWriter, {}, quiet)
    expect(calls).toBe(3)
    expect(report.turns.map((t) => [t.turn, t.totalA, t.totalB, t.gap, t.winner])).toEqual([[4, 36.5, 34.5, -2, 'A'], [5, 36.5, 34.5, -2, 'A']])
    // Each account scored twice, one point apart: the band is measured at ±1.
    expect(report.noise).toEqual({ band: 1, measured: 1, samples: 4, prior: false })
    expect(report.agreement).toEqual({ turns: 1, agreed: 1 })
    expect(report.criteria.find((c) => c.key === 'grounded')).toMatchObject({ a: 8, b: 6 })
    expect(readFileSync(join(dir, 'judge.md'), 'utf8')).toContain('**A better in 2 turns, B better in 0.**')

    // Judging again sends nothing: every brief is unchanged.
    await runJudge(runs, a, b, judgeWriter, {}, quiet)
    expect(calls).toBe(3)
    expect(judgePlan(runs, a, b).todo).toBe(0)
    expect(compareRuns(runs, a, b).text).toContain('## The judge')
    expect(parseJudgeReply('{"X":{"grounded":1,"register":1,"causes":1,"fresh":1,"readable":1},"Y":{"grounded":2,"register":2,"causes":2,"fresh":2,"readable":2},"prefers":"Y"}').prefers).toBe('Y')
    expect(() => parseJudgeReply('{"X":{"grounded":11},"Y":{}}')).toThrow(/X.grounded/)
    expect(commandFor({ kind: 'judge', a, b, writer: 'api' })).toBe(`npm run lab -- judge ${a} ${b} --writer api`)

    // B's brief edited for turn 4 (one word, as on the page): the judge is sent each run's own brief, never A's for both.
    const l = passLayout(join(runs, b), '2-annals/turn-04')
    const engine = readFileSync(join(runs, b, l.brief, 'output.md'), 'utf8')
    writeFileSync(join(runs, b, l.brief, 'output.override.md'), engine + '\nEDITED: field combat\n')
    const p = judgePrompts(runs, a, b, '2-annals/turn-04')
    expect(p.briefsDiffer).toBe(true)
    const [af, bf] = p.prompts.map((x) => x.prompt)
    expect(af).toMatch(/Hold each account to its own/)
    // Both briefs come first, the same in both orders (so the second order reads them from the cache), each account naming its own.
    expect(af.split(CACHE_MARK)[0]).toBe(bf.split(CACHE_MARK)[0])
    const edited = af.indexOf('EDITED: field combat') < af.indexOf('# The brief Q') ? 'P' : 'Q'
    expect(af).toContain(`# Account Y (written from the brief ${edited})`)
    expect(bf).toContain(`# Account X (written from the brief ${edited})`)
    expect(judgePlan(runs, a, b).todo).toBe(2)
    report = await runJudge(runs, a, b, judgeWriter, {}, quiet)
    expect(calls).toBe(5)
    expect(report.turns[0].briefsDiffer).toBe(true)
  }, 60_000)
  it('runs the relations after each turn\'s annals: one entry per pair that has met, kept apart from the annals', async () => {
    const runs = mkdtempSync(join(tmpdir(), 'lab-relations-'))
    const claude: Writer = {
      name: 'replay',
      write: async (ask, step) => {
        if (step.startsWith('2-annals')) return fromFixture.write(ask, step)
        const pairs = [...ask.prompt.matchAll(/^## .+ \(`([a-z0-9]+\|[a-z0-9]+)`\)$/gm)].map((m) => m[1])
        const relations = pairs.map((pair) => ({ pair, year: 'c. 1700 BC', text: 'Envoys went between the courts with gifts, and the oath held.', facts: [`an oath between ${pair}`] }))
        return { kind: 'reply', reply: '```json\n' + JSON.stringify({ relations }) + '\n```', metrics: { model: ask.model, effort: ask.effort, input: 100, output: 10, cacheRead: 0, cacheWrite: 0, usd: 0.001, ms: 5, firstTokenMs: 1, fixRounds: 0, estimated: false } }
      },
    }
    const id = createRun(runs, { file: 'sample', slices: ['turns:1-5'], relations: 'relations' }).id
    expect(runConfig(runs, id).label).toContain('relations')
    const summary = await executeRun(runs, id, claude, quiet)
    expect(summary.status).toBe('done')
    // Period 1 has no pair yet; from period 2 the Phoenicians and Babylonians, then Kush and the Minoans, then the Oxus.
    expect(summary.relationPasses!.map((p) => [p.step, p.relations?.entries, p.relations?.phases])).toEqual([
      ['2-relations/turn-02', 1, { crisis: 1 }],
      ['2-relations/turn-03', 1, { aftermath: 1 }],
      ['2-relations/turn-04', 2, { peace: 1, crisis: 1 }],
      ['2-relations/turn-05', 3, { peace: 2, war: 1 }],
    ])
    expect(summary.totals.relations).toBe(7)
    expect(readFileSync(join(runs, id, '2-relations/turn-05/1-brief/output.md'), 'utf8')).toMatch(/- their story so far:\n  - period 4/)
    expect(readFileSync(join(runs, id, 'relations.md'), 'utf8')).toContain('## The Minoans and the Kingdom of Kush')
    expect(readFileSync(join(runs, id, 'summary.md'), 'utf8')).toContain('## Relations (recipe relations)')
    // The annals are the same as without relations: they never read them.
    const plain = createRun(runs, { file: 'sample', slices: ['turns:1-5'] }).id
    await executeRun(runs, plain, claude, quiet)
    expect(readFileSync(join(runs, plain, 'annals.md'), 'utf8')).toBe(readFileSync(join(runs, id, 'annals.md'), 'utf8'))
    // The page lists them; a relations recipe is not an annals one.
    expect(runView(runs, id).relations.map((p) => p.step)).toEqual(summary.relationPasses!.map((p) => p.step))
    expect(() => createRun(runs, { file: 'sample', recipe: 'relations' })).toThrow(/--relations/)
    expect(() => createRun(runs, { file: 'sample', relations: 'game' })).toThrow(/not a relations recipe/)
  }, 60_000)

  it('runs the relations looking back, next to the live ones: a thread only when a war breaks out or a rivalry ends, its cause in the annals', async () => {
    const runs = mkdtempSync(join(tmpdir(), 'lab-hindsight-'))
    const asked: string[] = []
    const claude: Writer = {
      name: 'replay',
      write: async (ask, step) => {
        if (step.startsWith('2-annals')) return (asked.push(ask.prompt), fromFixture.write(ask, step))
        const pairs = [...ask.prompt.matchAll(/^## .+ \(`([a-z0-9]+\|[a-z0-9]+)`\): ending in/gm)].map((m) => m[1])
        const threads = pairs.map((pair) => ({ pair, year: 'c. 1700 BC', text: 'For a generation the envoys went between the courts, and what they carried grew heavier.', facts: [] }))
        return { kind: 'reply', reply: '```json\n' + JSON.stringify({ threads }) + '\n```', metrics: { model: ask.model, effort: ask.effort, input: 100, output: 10, cacheRead: 0, cacheWrite: 0, usd: 0.001, ms: 5, firstTokenMs: 1, fixRounds: 0, estimated: false } }
      },
    }
    const id = createRun(runs, { file: 'sample', slices: ['turns:1-5'], relations: 'relations-hindsight' }).id
    const summary = await executeRun(runs, id, claude, quiet)
    expect(summary.status).toBe('done')
    // Nothing in the quiet periods: the war of period 2, the war of period 4, and at the slice's end the two rivalries still at peace.
    expect(summary.relationPasses!.map((p) => [p.step, p.relations?.phases])).toEqual([
      ['2-relations/turn-02', { 'ending in war': 1 }],
      ['2-relations/turn-04', { 'ending in war': 1 }],
      ['2-relations/turn-05', { 'ending in peace': 2 }],
    ])
    expect(readFileSync(join(runs, id, '2-relations/turn-04/1-brief/output.md'), 'utf8')).toMatch(/the beats, one per quiet period/)
    expect(readFileSync(join(runs, id, 'relations.md'), 'utf8')).toMatch(/Periods \d+ to 4, looking back from the war/)
    // The annals of a period where a war breaks out are told its cause, for one line; the others are as without relations.
    expect(asked.filter((p) => p.includes('# Why the wars of this stretch began')).length).toBe(2)
    expect(readJson<Recipe>(join(runs, id, 'recipe.relations.json'))?.mode).toBe('hindsight')
    expect(() => checkRecipe({ ...loadRecipe(runs, 'relations'), annalsCause: true })).toThrow(/annalsCause/)
  }, 60_000)

  it('runs stage 3: sources after each turn, as the game does, in two calls, one call or best of three', async () => {
    const runs = mkdtempSync(join(tmpdir(), 'lab-sources-'))
    // A stand-in Claude: annals from the fixture; a critique pointing at the first [WINDOW] entry; sources attached to it; a pick of draft 2.
    const windowId = (p: string) => /### `(annal:[^`]+)`[^\n]*\[WINDOW\]/.exec(p)?.[1] ?? 'annal:0'
    const critique = (p: string) => ({ id: 'p1', kind: 'gap', at: [windowId(p)], severity: 2, problem: 'Why did they go?' })
    const source = (p: string, voice: string) => ({ kind: 'oral', voice, confidence: 'probable', text: 'The singers say the river camps sent their sons to the gate for the sake of an old promise.', attachesTo: [windowId(p)], addresses: ['p1'], device: `an old promise kept by ${voice}`, adds: ['motive'], entities: [] })
    let calls = 0
    const claude: Writer = {
      name: 'replay',
      write: async (ask, step) => {
        calls++
        const metrics = { model: ask.model, effort: ask.effort, input: 100, output: 10, cacheRead: 0, cacheWrite: 0, usd: 0.001, ms: 5, firstTokenMs: 1, fixRounds: 0, estimated: false }
        const j = (v: unknown) => ({ kind: 'reply' as const, reply: '```json\n' + JSON.stringify(v) + '\n```', metrics })
        if (step.startsWith('2-annals')) return fromFixture.write(ask, step)
        if (step.endsWith('-pick')) return j({ best: 2, why: 'It keeps canon.' })
        if (ask.prompt.startsWith('# Your task: the critique')) return j({ points: [critique(ask.prompt)] })
        if (ask.prompt.startsWith('# Your task: critique, then sources')) return j({ points: [critique(ask.prompt)], sources: [source(ask.prompt, 'the river singers')] })
        return j({ sources: [source(ask.prompt, step.includes('draft-2') ? 'the gate singers' : 'the river singers')] })
      },
    }
    const run = async (sources: string) => {
      const id = createRun(runs, { file: 'sample', slices: ['empire:e69', 'turns:4-5'], sources }).id
      const summary = await executeRun(runs, id, claude, quiet)
      return { id, summary }
    }

    // The game's two calls: after turn 5's annals, Kush's turn 4 is due (one turn late).
    const two = await run('sources-game')
    expect(two.summary.status).toBe('done')
    expect(two.summary.sourcePasses!.map((p) => [p.step, p.chain!.map((c) => c.name).join(' '), p.sources?.sources])).toEqual([['3-sources/turn-05/empire-e69', 'critique-brief critique sources-brief write keep', 1]])
    expect(two.summary.totals.sources).toBe(1)
    expect(readFileSync(join(runs, two.id, '3-sources/turn-05/empire-e69/1-critique-brief/output.md'), 'utf8')).toMatch(/^# Your task: the critique/)
    expect(readFileSync(join(runs, two.id, 'sources.md'), 'utf8')).toContain('the river singers')
    // The annals are the same as without sources: they never read them.
    const plain = createRun(runs, { file: 'sample', slices: ['empire:e69', 'turns:4-5'] }).id
    await executeRun(runs, plain, claude, quiet)
    expect(readFileSync(join(runs, plain, 'annals.md'), 'utf8')).toBe(readFileSync(join(runs, two.id, 'annals.md'), 'utf8'))

    // One call; and best of three, which keeps the draft the pick named.
    const one = await run('sources-one-call')
    expect(one.summary.sourcePasses![0].sources).toMatchObject({ points: 1, sources: 1, unanswered: [] })
    const best = await run('sources-best-of-3')
    expect(best.summary.sourcePasses![0].chain!.map((c) => c.status)).toEqual(['done', 'new', 'done', 'new', 'new', 'new', 'new', 'done', 'done'])
    expect(readFileSync(join(runs, best.id, 'sources.md'), 'utf8')).toContain('the gate singers')

    // The page shows stage 3; resuming sends nothing.
    const view = runView(runs, two.id)
    expect(view.sources.map((p) => p.step)).toEqual(['3-sources/turn-05/empire-e69'])
    const before = calls
    await executeRun(runs, two.id, claude, quiet)
    expect(calls).toBe(before)

    // The judge reads the sources passes too, on the sources rubric (this one always prefers what it sees first: split); the annals, the same in both runs, are skipped.
    const judged: string[] = []
    const judge: Writer = {
      name: 'api',
      write: async (ask) => {
        judged.push(ask.system)
        const sc = { canon: 8, answered: 7, voices: 6, tension: 5, opens: 6, stockDevices: [], canonBreaches: [] }
        return { kind: 'reply', reply: JSON.stringify({ X: sc, Y: { ...sc, voices: 4 }, prefers: 'X', margin: 'slight', why: 'More voices.' }), metrics: { model: ask.model, effort: ask.effort, input: 10, output: 10, cacheRead: 0, cacheWrite: 0, usd: 0.001, ms: 1, firstTokenMs: 1, fixRounds: 0, estimated: false } }
      },
    }
    const report = await runJudge(runs, two.id, best.id, judge, {}, quiet)
    expect(report.turns.map((t) => [t.stage, t.pass, t.winner])).toEqual([['annals', '2-annals/turn-04', 'same'], ['annals', '2-annals/turn-05', 'same'], ['sources', '3-sources/turn-05/empire-e69', 'split']])
    expect(judged).toHaveLength(2)
    expect(judged[0]).toContain('- canon: Canon kept')
    expect(readFileSync(join(judgeDir(runs, two.id, best.id), 'sources/turn-05/empire-e69/a-first/brief.md'), 'utf8')).toMatch(/^# The meta-annal both writers wrote sources for\n\n# The meta-annal of/)
    expect(report.criteria.map((c) => c.key)).toEqual(['canon', 'answered', 'voices', 'tension', 'opens'])
    setMarks(runs, two.id, { turn: 'sources/turn-05/empire-e69', mark: 3 })
    expect(readMarks(runs, two.id).turns).toEqual({ 'sources/turn-05/empire-e69': { mark: 3 } })

    // A sources recipe can't run the annals, nor an annals transform the sources.
    expect(() => createRun(runs, { file: 'sample', recipe: 'sources-game' })).toThrow(/sources recipe/)
    expect(() => checkRecipe({ ...loadRecipe(runs, 'sources-game'), steps: [{ name: 'brief', kind: 'code', use: 'annalsBrief' }, { name: 'keep', kind: 'code', use: 'keepSources' }] })).toThrow(/annals transform/)
  }, 60_000)
  it('stops a run at its budget, before the next step, and goes on with a higher one', async () => {
    const runs = mkdtempSync(join(tmpdir(), 'lab-budget-'))
    // The lab default is copied into a new run; its own (or none) wins.
    expect(parseBudget(undefined)).toBeUndefined()
    expect(parseBudget('')).toBeUndefined()
    expect(parseBudget('none')).toBeNull()
    expect(parseBudget('OFF')).toBeNull()
    expect(parseBudget('$2.505')).toBe(2.51)
    expect(parseBudget(3)).toBe(3)
    expect(() => parseBudget('0')).toThrow(/not a budget/)
    expect(() => parseBudget('lots')).toThrow(/not a budget/)
    expect(newRunBudget(runs, undefined)).toEqual({})
    setDefaultBudget(runs, 4)
    expect(readSettings(runs)).toEqual({ budget: 4 })
    expect(newRunBudget(runs, undefined)).toEqual({ budget: 4, budgetFrom: 'default' })
    expect(newRunBudget(runs, 1.5)).toEqual({ budget: 1.5, budgetFrom: 'run' })
    expect(newRunBudget(runs, null)).toEqual({ budgetFrom: 'run' })
    const made = createRun(runs, { file: resolve(FIX, 'annals-game.json'), slices: ['empire:e69', 'turns:4-5'] })
    expect([made.budget, made.budgetFrom]).toEqual([4, 'default'])
    expect(createRun(runs, { file: resolve(FIX, 'annals-game.json'), slices: ['turns:4'], budget: null })).toMatchObject({ budgetFrom: 'run' })
    expect(createRun(runs, { file: resolve(FIX, 'annals-game.json'), slices: ['turns:4'], budget: null }).budget).toBeUndefined()
    setDefaultBudget(runs, null)
    expect(readSettings(runs)).toEqual({})
    expect(newRunBudget(runs, undefined)).toEqual({})

    // Turn 4 is written (nothing spent yet); turn 5 is not asked: the budget is reached, ntfy told once.
    const id = newRun(runs, 'kush on a budget', ['empire:e69', 'turns:4-5'])
    const told: { step: string; budget: number; spent: number }[] = []
    let asked = 0
    const counting: Writer = { name: 'replay', write: (ask, step, log, stopping) => (asked++, fromFixture.write(ask, step, log, stopping)) }
    const tight = (budget: number) => budgeted(counting, join(runs, id), budget, { run: id }, async (n) => void told.push(n))
    let summary = await executeRun(runs, id, tight(0.0001), quiet)
    expect(summary.status).toBe('waiting')
    expect(summary.steps.map((s) => s.step)).toEqual(['2-annals/turn-04', '2-annals/turn-05'])
    expect(asked).toBe(1)
    const spent = runSpent(join(runs, id))
    expect(spent).toBeGreaterThan(0.0001)
    expect(told).toEqual([{ run: id, step: expect.stringContaining('2-annals/turn-05'), budget: 0.0001, spent }])
    expect(JSON.stringify(summary)).toMatch(/Stopped: budget \$0\.00 reached, spent \$0\.00/)

    // The runs list shows what it spent, and its budget.
    setRunBudget(runs, id, 0.0001)
    expect(rebuildIndex(runs).find((l) => l.id === id)).toMatchObject({ spent, budget: 0.0001, budgetFrom: 'run' })

    // A higher budget goes on: turn 4 is kept, turn 5 written.
    expect(setRunBudget(runs, id, 1)).toMatchObject({ budget: 1, budgetFrom: 'run' })
    summary = await executeRun(runs, id, tight(1), quiet)
    expect(summary.status).toBe('done')
    expect(summary.steps.map((s) => s.status)).toEqual(['cached', 'new'])
    expect(asked).toBe(2)
    expect(runSpent(join(runs, id))).toBeGreaterThan(spent)
    // None: no budget at all, still the run's own choice.
    expect(setRunBudget(runs, id, null)).toMatchObject({ budgetFrom: 'run' })
    expect(runConfig(runs, id).budget).toBeUndefined()

    // The command lines for it.
    expect(commandFor({ kind: 'run', file: 'sample', budget: '2.5' })).toBe('npm run lab -- run sample --budget 2.5')
    expect(commandFor({ kind: 'resume', run: id, budget: null })).toBe(`npm run lab -- resume ${id} --budget none`)
  }, 60_000)
})
