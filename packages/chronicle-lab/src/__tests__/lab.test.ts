// The chronicle lab on the recorded Ancient Citadel game, with no model:
// replies are made from the annals that game was given (fixtures/annals-full)
// or pasted by hand, so CI keeps the runner, the run folder, resuming,
// forking and comparing working without an API key.
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { UNIT_TYPES } from '../../../seven-ages/src/data/units.ts'
import { createApi, type Job, type RunView } from '../api.ts'
import type { BriefOrigins } from '../origins.ts'
import { compareData, compareRuns, lineDiff } from '../compare.ts'
import { hashOf, parseSlice, prepare } from '../game.ts'
import { briefSections, ledgerNames, repeated6gramPct, usd } from '../metrics.ts'
import { executeRun, lensMismatches, type RunSummary } from '../run.ts'
import { forkRun, newRunId, readJson, rebuildIndex, writeJson, writeText, type RunConfig } from '../store.ts'
import { manualWriter, replayWriter, type Writer } from '../writers.ts'

const FIX = resolve(process.cwd(), 'packages/seven-ages/src/__tests__/fixtures')
const GAME = readFileSync(`${FIX}/annals-game.json`, 'utf8')
const ANNALS = JSON.parse(readFileSync(`${FIX}/annals-full/annals.json`, 'utf8')) as { events: number[]; year: string; place: string; text: string; knownTo: string[] }[]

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
    expect(parseSlice('empire:e69')).toEqual({ kind: 'empire', empire: 'e69' })
    expect(parseSlice('empire:empire:e69')).toEqual({ kind: 'empire', empire: 'e69' })
    expect(parseSlice('turns:4-5')).toEqual({ kind: 'turns', from: 4, to: 5 })
    expect(parseSlice('events:75,79')).toEqual({ kind: 'events', seqs: [75, 79] })
    expect(() => parseSlice('people:x')).toThrow(/Unknown slice/)
  })

  it('tells the engine story without unit names; the game log keeps them', () => {
    const { story } = prepare(GAME, [])
    const units = new RegExp(`\\b(${UNIT_TYPES.map((u) => u.name).join('|')})s?\\b`, 'i')
    const march = story.find((e) => e.seq === 59)!
    expect(march.record).toMatch(/Spears/)
    expect(march.text).toBe('The Kingdom of Kush march from Nubia into Egypt, to face the Minoans.')
    expect(story.filter((e) => units.test(e.text)).map((e) => `#${e.seq} ${e.text}`)).toEqual([])
  })

  it('flags a ledger contest lens that is not the engine\'s', () => {
    const prompt = '  - Contest at Egypt (fertile) (event #60), lens: war\n'
    const entries = [{ id: 'annal:59', events: [59, 60] }]
    const ledger = (line: string) => `### Contests\n_One line per contest._\n${line}\n\n### Threads\n`
    expect(lensMismatches(prompt, entries, ledger(''), ledger('- `annal:59` c. 1660 BC, Kush and Minoans, lens: battle; shape: a fight'))).toEqual(['annal:59: the ledger says lens "battle", the engine\'s sheet gave "war"'])
    expect(lensMismatches(prompt, entries, ledger(''), ledger('- `annal:59` c. 1660 BC, Kush and Minoans, lens: war; shape: a fight'))).toEqual([])
    expect(lensMismatches('(event #60), lens: trade or debt\n', entries, ledger(''), ledger('- `annal:59` x, lens: debt; shape: y'))).toEqual([])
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
    const brief = readFileSync(join(runs, id, '2-annals/turn-04/brief.md'), 'utf8')
    expect(brief).toContain('This stretch: only events #59, #60')
    expect(readFileSync(join(runs, id, '1-story/events.md'), 'utf8')).toContain('● #75 **')

    // Paste the reply, resume: kept as pasted; the next turn is written by the fixture writer.
    writeFileSync(join(runs, id, '2-annals/turn-04/reply.md'), replyTo(brief))
    summary = await executeRun(runs, id, fromFixture, quiet)
    expect(summary.status).toBe('done')
    expect(summary.steps.map((s) => [s.step, s.status])).toEqual([['2-annals/turn-04', 'pasted'], ['2-annals/turn-05', 'new']])
    expect(summary.totals.errors).toBe(0)
    expect(summary.steps[1].checks!.eventsTold).toBe(summary.steps[1].checks!.eventsInStep)
    expect(readFileSync(join(runs, id, 'annals.md'), 'utf8')).toContain('### annal:75')
    expect(readFileSync(join(runs, id, 'summary.md'), 'utf8')).toContain('| 2-annals/turn-05 | new |')

    // Resuming again changes nothing: both replies are reused.
    summary = await executeRun(runs, id, manualWriter(), quiet)
    expect(summary.steps.map((s) => s.status)).toEqual(['cached', 'cached'])

    // A fork with turn 4's reply edited: turn 4 is "edited", turn 5's brief changes (the ledger), so it is written again.
    const child = forkRun(runs, id, 'kush late, other calendar')
    const file = join(runs, child, '2-annals/turn-04/reply.md')
    writeFileSync(file, readFileSync(file, 'utf8').replace('c. 1700 BC"\n', 'c. 1650 BC, the year of the low river"\n'))
    const replayed = await executeRun(runs, child, replayWriter(join(runs, id)), quiet)
    expect(replayed.steps.map((s) => s.status)).toEqual(['edited', 'new'])
    expect(readJson<RunConfig>(join(runs, child, 'run.json'))!.parent).toEqual({ id })

    const { text } = compareRuns(runs, id, child)
    expect(text).toContain('| The ledger ≠ |')
    expect(text).toContain('+ - c. 1650 BC, the year of the low river')
    expect(text).toContain('### annal:75')
    expect(rebuildIndex(runs).map((l) => [l.label, l.status, l.parent])).toEqual([['kush late', 'done', null], ['kush late, other calendar', 'done', id]])
  }, 60_000)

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
    expect((await finished(api.jobs.get(started.job.id)!)).status).toBe('waiting')

    const brief = ((await ask('GET', `/api/runs/${id}/file?path=2-annals/turn-04/brief.md`)) as { text: string }).text
    await ask('PUT', `/api/runs/${id}/file?path=2-annals/turn-04/reply.md`, { text: replyTo(brief) })
    await expect(ask('PUT', `/api/runs/${id}/file?path=2-annals/turn-04/brief.md`, { text: 'x' })).rejects.toThrow(/Only a step/)
    await expect(ask('GET', `/api/runs/${id}/file?path=../index.jsonl`)).rejects.toThrow(/outside the run/)

    const resumed = (await ask('POST', `/api/runs/${id}/resume`, {})) as Job
    await finished(api.jobs.get(resumed.id)!)
    const turn5 = ((await ask('GET', `/api/runs/${id}/file?path=2-annals/turn-05/brief.md`)) as { text: string }).text
    await ask('PUT', `/api/runs/${id}/file?path=2-annals/turn-05/reply.md`, { text: replyTo(turn5) })
    expect((await finished(api.jobs.get(((await ask('POST', `/api/runs/${id}/resume`, {})) as Job).id)!)).status).toBe('done')
    const view = (await ask('GET', `/api/runs/${id}`)) as RunView
    expect(view.steps.map((s) => [s.step, s.status])).toEqual([['2-annals/turn-04', 'cached'], ['2-annals/turn-05', 'pasted']])
    expect(view.steps[0].files).toContain('result.md')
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
    const lens = origins.rolls.find((r) => r.what === 'lens' && r.shown)!
    expect(lens.options.map((o) => o.item)).toContain('war')
    expect(lens.options.map((o) => o.item)).toContain(lens.chosen)

    const child = ((await ask('POST', `/api/runs/${id}/fork`, { label: 'kush, KUSH' })) as { id: string }).id
    await ask('PUT', `/api/runs/${child}/file?path=2-annals/turn-04/brief.override.md`, { text: brief.replace('Kingdom of Kush', 'Kingdom of KUSH') })
    expect((await finished(api.jobs.get(((await ask('POST', `/api/runs/${child}/resume`, { writer: 'replay', from: id })) as Job).id)!)).status).toBe('done')
    const forked = (await ask('GET', `/api/runs/${child}`)) as RunView
    // The edited brief asks the writer again; turn 5's brief comes out the same, so it is kept.
    expect(forked.steps.map((s) => s.status)).toEqual(['new', 'cached'])

    await ask('POST', `/api/runs/${child}/marks`, { starred: true, note: 'brief edited' })
    const index = (await ask('GET', '/api/runs')) as { id: string; starred?: boolean; note?: string; parent: string | null }[]
    expect(index.find((l) => l.id === child)).toMatchObject({ starred: true, note: 'brief edited', parent: id })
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
    expect(d.inputs.rows.find((r) => r.name === 'Events told')).toMatchObject({ a: '#59, #60, #75, #77, #79', differs: false })
    expect(await ask('GET', `/api/compare?a=${id}&b=${child}`)).toEqual(d)
  }, 60_000)
})
