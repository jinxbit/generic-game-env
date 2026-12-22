// The storylines recipes on the recorded Ancient Citadel game, with no model:
// a stub writer answers every call, so CI keeps the runner, the editable
// threads, what an edit re-runs and the judge's view working without an API key.
import { mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { gzipSync } from 'node:zlib'
import { describe, expect, it } from 'vitest'
import { narrativeFeed, type CastStoryline } from '@game-platform/seven-ages/lab'
import { saveFile } from '../api.ts'
import { decodeExport, prepare, recalledFeed } from '../game.ts'
import { judgePrompts, runJudge, STORYLINES_CRITERIA } from '../judge.ts'
import { addFormats, createRun, rerunRun } from '../lab.ts'
import { loadRecipe } from '../recipe.ts'
import { executeRun } from '../run.ts'
import { manualWriter, type Writer } from '../writers.ts'

const GAME = resolve(process.cwd(), 'packages/seven-ages/src/__tests__/fixtures/annals-game.json')
const quiet = () => {}
const newRuns = () => mkdtempSync(join(tmpdir(), 'lab-storylines-'))

function stub(asked: string[], text = 'word'): Writer {
  return {
    name: 'replay',
    write: async (ask, step) => {
      asked.push(`${step} ${ask.model}`)
      return { kind: 'reply', reply: `A title\n\n${`${text} `.repeat(340)}`, metrics: { model: ask.model, effort: ask.effort, input: 100, output: 10, cacheRead: 0, cacheWrite: 0, usd: 0.001, ms: 5, firstTokenMs: 1, fixRounds: 0, estimated: false } }
    },
  }
}

const threads = (runs: string, id: string) => JSON.parse(readFileSync(join(runs, id, 'threads.json'), 'utf8')) as CastStoryline[]
const folders = (runs: string, id: string) => readdirSync(join(runs, id, '4-formats', 'storyline')).sort()

describe('the storylines recipes', () => {
  it("reads the log as played of an export whose chronicle holds events today's rules no longer tell", () => {
    const text = readFileSync(GAME, 'utf8')
    const { state } = prepare(text, [])
    const old = decodeExport(text)
    old.game.chronicle.push({ ...old.game.chronicle.at(-1)!, seq: 99999, text: 'An event of the old rules' })
    const stale = JSON.stringify({ ...JSON.parse(text), gameStateZipped: gzipSync(JSON.stringify(old)).toString('base64') })
    expect(narrativeFeed(old).problem).toMatch(/replayed game ends/)
    expect(recalledFeed(stale, state)?.records.length).toBeGreaterThan(100)
  }, 60000)

  it('tells every picked thread once, and reuses all of it on resume', async () => {
    const runs = newRuns()
    const { id } = createRun(runs, { file: GAME, recipe: 'storylines', writer: 'manual' })
    const asked: string[] = []
    const s = await executeRun(runs, id, stub(asked), quiet)
    const cast = threads(runs, id)
    expect(cast.length).toBeGreaterThan(0)
    expect(s.status).toBe('done')
    expect(s.formatPasses).toHaveLength(cast.length)
    expect(s.totals.formats).toBe(cast.length)
    expect(asked).toHaveLength(cast.length)
    expect(asked.every((a) => /\/3-tell claude-sonnet-5-5$/.test(a))).toBe(true)
    const brief = readFileSync(join(runs, id, '4-formats/storyline', folders(runs, id)[0], '3-tell/brief.md'), 'utf8')
    for (const h of ['## Its events, in order', '## Where it turns', '## The teller', '## What passes through']) expect(brief).toContain(h)
    expect(readFileSync(join(runs, id, 'storylines.md'), 'utf8')).toContain('## A title')
    expect((await executeRun(runs, id, manualWriter(), quiet)).status).toBe('done')
  }, 60000)

  it('writes again only the story whose thread was edited, and refuses a broken edit', async () => {
    const runs = newRuns()
    const { id } = createRun(runs, { file: GAME, recipe: 'storylines', writer: 'manual' })
    await executeRun(runs, id, stub([]), quiet)
    const cast = threads(runs, id)
    saveFile(runs, id, 'threads.json', JSON.stringify([{ ...cast[0], stake: 'their house is built on a lie' }, ...cast.slice(1)]))
    const asked: string[] = []
    await executeRun(runs, id, stub(asked), quiet)
    expect(asked).toHaveLength(1)
    writeFileSync(join(runs, id, 'threads.json'), JSON.stringify([{ ...cast[0], hinge: 99999 }]))
    await expect(executeRun(runs, id, stub([]), quiet)).rejects.toThrow(/hinge is one of its beats/)
  }, 60000)

  it('tells the same threads as the witnesses would, and the judge holds both to the same history', async () => {
    const runs = newRuns()
    const a = createRun(runs, { file: GAME, recipe: 'storylines-as-witnesses', writer: 'manual' }).id
    const b = createRun(runs, { file: GAME, recipe: 'storylines', writer: 'manual' }).id
    const asked: string[] = []
    expect((await executeRun(runs, a, stub(asked, 'witness'), quiet)).status).toBe('done')
    await executeRun(runs, b, stub([], 'thread'), quiet)
    expect(folders(runs, a)).toEqual(folders(runs, b))
    expect([...new Set(asked.map((x) => x.replace(/^.*\/\d-/, '')))].filter((x) => !x.startsWith('frame')).sort()).toEqual(['culture claude-haiku-5-5', 'setting claude-haiku-5-5', 'witness claude-sonnet-5-5'])
    const pass = `4-formats/storyline/${folders(runs, a)[0]}`
    const p = judgePrompts(runs, a, b, pass)
    expect(p.briefsDiffer).toBe(false)
    expect(p.prompts[0].prompt).toContain('## Its events, in order')
    // Nothing that tells the judge which recipe wrote which, or what the cast asked for.
    expect(p.prompts[0].prompt).not.toMatch(/## The teller|## Who you are|A title/)
    const scores = (n: number) => Object.fromEntries(STORYLINES_CRITERIA.map((c) => [c.key, n]))
    const judge: Writer = { name: 'replay', write: async (ask) => {
      const bIsX = ask.prompt.indexOf('thread thread') < ask.prompt.indexOf('witness witness')
      return { kind: 'reply', reply: JSON.stringify({ X: scores(bIsX ? 9 : 4), Y: scores(bIsX ? 4 : 9), prefers: bIsX ? 'X' : 'Y', margin: 'clear', why: 'told better' }), metrics: { model: ask.model, effort: 'medium', input: 1, output: 1, cacheRead: 0, cacheWrite: 0, usd: 0, ms: 1, firstTokenMs: 1, fixRounds: 0, estimated: false } }
    } }
    const report = await runJudge(runs, a, b, judge, {}, quiet)
    expect(report.totals.b).toBe(folders(runs, a).length)
    expect(report.turns[0].totalB).toBe(45)
    expect(report.criteria.map((c) => c.stage)).toEqual(Array(5).fill('storylines'))
  }, 60000)

  it('runs alone, tells only the first threads when asked to, and none with 0', async () => {
    const runs = newRuns()
    expect(() => createRun(runs, { file: GAME, recipe: 'storylines', formats: ['story'], writer: 'manual' })).toThrow(/runs on its own/)
    const { id } = createRun(runs, { file: GAME, recipe: 'storylines', writer: 'manual', steps: 0 })
    const asked: string[] = []
    const s = await executeRun(runs, id, stub(asked), quiet)
    expect([s.status, asked.length]).toEqual(['done', 0])
    expect(threads(runs, id).length).toBeGreaterThan(0)
    expect(() => addFormats(runs, id, ['story'])).toThrow(/runs on its own/)
    expect(rerunRun(runs, id, {}).recipe).toBe('storylines')
    expect(loadRecipe(runs, 'storylines').each).toBe('thread')
  }, 60000)
})
