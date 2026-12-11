// Stage 4 of the chronicle lab, the formats players read (a short story, a
// podcast episode, an encyclopedia article), on the recorded Ancient Citadel
// game with no model: the annals come from the annals that game was given
// (fixtures/annals-full), and a stand-in writes each format.
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { runView } from '../api.ts'
import { commandFor } from '../commands.ts'
import { compareData } from '../compare.ts'
import { parseFormat } from '../formats.ts'
import { addFormats, createRun, writerForRun } from '../lab.ts'
import { judgePrompts, runJudge } from '../judge.ts'
import { checkRecipe, listRecipes, loadRecipe } from '../recipe.ts'
import { replayedSeqs } from '../game.ts'
import { executeRun } from '../run.ts'
import { runConfig } from '../store.ts'
import type { Writer } from '../writers.ts'

const FIX = resolve(process.cwd(), 'packages/seven-ages/src/__tests__/fixtures')
const ANNALS = JSON.parse(readFileSync(`${FIX}/annals-full/annals.json`, 'utf8')) as { events: number[]; year: string; place: string; text: string; knownTo: string[] }[]

// The recorded annals were written against the export's event numbers; the lab replays it on today's engine, which tells more (builds and the rest).
const SEQS = replayedSeqs(readFileSync(`${FIX}/annals-game.json`, 'utf8'))
for (const a of ANNALS) a.events = a.events.map((n) => SEQS.get(n) ?? n)

/** A reply to an annals brief, made from the recorded annals (and a line for anything they lack). */
function annalsReply(prompt: string): string {
  const stretch = prompt.slice(prompt.indexOf('# This stretch'))
  const events = [...stretch.matchAll(/^- #(\d+)/gm)].map((m) => Number(m[1]))
  const arcs = [...prompt.matchAll(/^- `(annal:\d+:(?:ambition|custom|result):[a-z0-9]+)`/gm)].map((m) => m[1])
  const entries: Record<string, unknown>[] = ANNALS.filter((e) => e.events.some((n) => events.includes(n))).map((e) => ({ events: e.events.filter((n) => events.includes(n)), year: e.year, place: e.place, text: e.text, entities: e.knownTo, knownTo: e.knownTo, followsFrom: [] }))
  const told = new Set(entries.flatMap((e) => e.events as number[]))
  for (const n of events) if (!told.has(n)) entries.push({ events: [n], year: 'c. 1700 BC', place: 'the river', text: 'It happened there.', entities: [], knownTo: [], followsFrom: [] })
  for (const a of arcs) entries.push({ arc: a, year: 'c. 1700 BC', place: 'the city', text: 'They strove for it.', entities: [], knownTo: [], followsFrom: [] })
  return '```json\n' + JSON.stringify({ entries, ledger: { Calendar: ['c. 1700 BC'] } }, null, 2) + '\n```\n'
}

const PROSE = 'The reeds bent under the wind off the water, and the boy who carried the water skins kept his eyes on the bank, where the men of the other side waited without a sound. Nobody spoke of what would come. They only drank, and watched, and the light went out of the sky slowly, as if it did not want to see.'

/** A stand-in Claude: the annals from the fixture, and a well-formed story, episode or article that cites the first entry it was given. */
function standIn(calls: string[], bad = false): Writer {
  return {
    name: 'replay',
    write: async (ask, step) => {
      calls.push(step)
      const metrics = { model: ask.model, effort: ask.effort, input: 1000, output: 200, cacheRead: 0, cacheWrite: 0, usd: 0.008, ms: 5, firstTokenMs: 1, fixRounds: 0, estimated: false }
      const j = (v: unknown) => ({ kind: 'reply' as const, reply: '```json\n' + JSON.stringify(v, null, 2) + '\n```', metrics, fix: async () => ({ reply: '```json\n' + JSON.stringify(v) + '\n```', metrics }) })
      const first = /`(annal:\d+)`/.exec(ask.prompt)?.[1] ?? 'annal:0'
      if (step.startsWith('2-annals')) return { kind: 'reply', reply: annalsReply(ask.prompt), metrics }
      if (ask.prompt.startsWith('# Your task: a short story')) return j({ title: ask.prompt.includes('# Now revise it') ? 'The Water Carrier, Again' : 'The Water Carrier', narrator: { name: null, who: 'a boy who carried water for the camp' }, text: bad ? 'Too short.' : `${PROSE}\n\n${PROSE}`, liberties: ['the boy'], references: [first, 'annal:99999'] })
      if (ask.prompt.startsWith('# Your task: a podcast episode')) return j({ title: 'The River Wars', description: 'Two hosts on the river peoples.', lines: [{ speaker: 'Host A', text: 'Today, the river.' }, { speaker: 'Host B', text: 'And who held it.' }], references: [first] })
      return j({ title: 'Kingdom of Kush', lead: 'The Kingdom of Kush was a state on the river south of Egypt.', infobox: [['Capital', 'unknown']], sections: [{ heading: 'History', text: 'It fought the Minoans in Egypt.[1]' }], seeAlso: [], media: [], references: ['The Annals'] })
    },
  }
}

const quiet = () => {}

describe('chronicle lab: stage 4, the formats', () => {
  it('reads --format and checks the formats a run asks for', () => {
    const runs = mkdtempSync(join(tmpdir(), 'lab-formats-'))
    expect(parseFormat('story')).toEqual({ recipe: 'story' })
    expect(parseFormat('podcast=the fall of Kush')).toEqual({ recipe: 'podcast', about: 'the fall of Kush' })
    expect(() => parseFormat('Story Time')).toThrow(/not a format/)
    expect(listRecipes(runs).filter((r) => r.stage === 'formats').map((r) => r.name).sort()).toEqual(['article', 'podcast', 'story', 'story-draft-then-revise'])
    expect(() => createRun(runs, { file: 'sample', formats: ['game'] })).toThrow(/annals recipe, not a format/)
    expect(() => createRun(runs, { file: 'sample', recipe: 'story' })).toThrow(/formats recipe: give it as a format/)
    expect(() => createRun(runs, { file: 'sample', formats: ['story', 'story-draft-then-revise'] })).toThrow(/same kind of format about the same thing/)
    expect(() => checkRecipe({ ...loadRecipe(runs, 'story'), steps: [{ name: 'brief', kind: 'code', use: 'storyBrief' }, { name: 'keep', kind: 'code', use: 'keepAnnals' }] })).toThrow(/annals transform/)
    expect(() => checkRecipe({ ...loadRecipe(runs, 'story'), each: 'turn' })).toThrow(/formats passes are by/)
    expect(commandFor({ kind: 'run', file: 'sample', formats: ['story', 'podcast=the fall of Kush'] })).toBe('npm run lab -- run sample --format story --format "podcast=the fall of Kush"')
  })

  it('makes a story, an episode and an article from the base annals alone, then judges and compares them', async () => {
    const runs = mkdtempSync(join(tmpdir(), 'lab-formats-'))
    const calls: string[] = []
    const id = createRun(runs, { file: 'sample', slices: ['empire:e69', 'turns:4-5'], formats: ['story', 'podcast', 'article'] }).id
    const summary = await executeRun(runs, id, standIn(calls), quiet)
    expect(summary.status).toBe('done')
    // No stage 3: no sources anywhere, and every format made from entries only.
    expect(summary.sourcePasses).toBeUndefined()
    expect(summary.formatPasses!.map((p) => [p.step, p.recipe, p.status, p.chain!.map((c) => c.name).join(' ')])).toEqual([
      ['4-formats/story/picked', 'story', 'new', 'brief write keep'],
      ['4-formats/podcast/picked', 'podcast', 'new', 'brief write keep'],
      ['4-formats/article/picked', 'article', 'new', 'brief write keep'],
    ])
    for (const p of summary.formatPasses!) {
      expect(p.format!.errors).toEqual([])
      expect(p.format!.material.entries).toBeGreaterThan(0)
      expect(p.format!.material.sources).toBe(0)
    }
    const [story, podcast, article] = summary.formatPasses!.map((p) => p.format!)
    // The engine picked: the slice's empire (Kush), and for the story an entry about it.
    expect(article.about).toBe('empire:e69')
    expect(podcast.about).toBe('Kingdom of Kush')
    expect(story.about).toMatch(/^annal:\d+$/)
    expect(story.problems).toEqual(['annal:99999 was not in the material; dropped.'])
    expect(story.references).toBe(1)
    expect(summary.totals.formats).toBe(3)
    const dir = join(runs, id, '4-formats/story/picked')
    expect(readFileSync(join(dir, '1-brief/setup.md'), 'utf8')).toMatch(/In the manner of|in the manner of/)
    expect(readFileSync(join(dir, '1-brief/material.md'), 'utf8')).toContain(story.about)
    expect(readFileSync(join(dir, '3-keep/result.md'), 'utf8')).toContain('# The Water Carrier')
    expect(readFileSync(join(runs, id, 'formats.md'), 'utf8')).toContain('Kingdom of Kush was a state')
    expect(readFileSync(join(runs, id, 'summary.md'), 'utf8')).toContain('## Formats (stage 4)')

    // The page shows stage 4; resuming sends nothing.
    expect(runView(runs, id).formats.map((p) => p.step)).toEqual(['4-formats/story/picked', '4-formats/podcast/picked', '4-formats/article/picked'])
    const before = calls.length
    await executeRun(runs, id, standIn(calls), quiet)
    expect(calls.length).toBe(before)

    // A format added to a finished run: its annals stay cached (no annals call), the new format runs.
    addFormats(runs, id, ['podcast=Minoans'])
    await executeRun(runs, id, standIn(calls), quiet)
    expect(calls.slice(before)).toEqual(['4-formats/podcast/minoans/2-write'])

    // A second run whose story fails the game's checks: it is fixed in the same conversation (the stand-in's fix sends the same short text, so it fails).
    const other = createRun(runs, { file: 'sample', slices: ['empire:e69', 'turns:4-5'], formats: ['story'] }).id
    const failed = await executeRun(runs, other, standIn([], true), quiet)
    expect(failed.status).toBe('failed')
    expect(failed.formatPasses![0].format!.errors).toEqual(['The story is missing or too short.'])

    // A good one in its place, and the judge on the formats rubric, the annals (the same text) skipped.
    const good = createRun(runs, { file: 'sample', slices: ['empire:e69', 'turns:4-5'], formats: ['story-draft-then-revise'] }).id
    await executeRun(runs, good, standIn([]), quiet)
    const { prompts } = judgePrompts(runs, id, good, '4-formats/story/picked')
    expect(prompts[0].system).toContain('- faithful: Faithful to the annals')
    expect(prompts[0].prompt).toContain('# Piece X')
    expect(prompts[0].prompt).not.toContain('<!-- 4-formats')
    const judge: Writer = {
      name: 'api',
      write: async (ask) => {
        const sc = { faithful: 8, form: 7, voice: 6, material: 5, reader: 7, stockDevices: [], canonBreaches: [] }
        return { kind: 'reply', reply: JSON.stringify({ X: sc, Y: sc, prefers: 'tie', margin: 'slight', why: 'The same.' }), metrics: { model: ask.model, effort: ask.effort, input: 10, output: 10, cacheRead: 0, cacheWrite: 0, usd: 0.001, ms: 1, firstTokenMs: 1, fixRounds: 0, estimated: false } }
      },
    }
    const report = await runJudge(runs, id, good, judge, {}, quiet)
    expect(report.turns.filter((t) => t.stage === 'formats' && t.orders.length).map((t) => [t.pass, t.subject, t.orders.length])).toEqual([['4-formats/story/picked', story.about, 2]])
    expect(report.criteria.filter((x) => x.stage === 'formats').map((x) => x.key)).toEqual(['faithful', 'form', 'voice', 'material', 'reader'])
    // Compare lines the story up across the two recipes, and shows both texts.
    const c = compareData(runs, id, good)
    const row = c.steps.find((s) => s.step === '4-formats/story/picked')!
    expect(row.rows.find((r) => r.name === 'Recipe')).toMatchObject({ a: 'story', b: 'story-draft-then-revise' })
    expect(c.formats.find((f) => f.step === '4-formats/story/picked')!.a).toContain('The Water Carrier')
  }, 60_000)

  it('replays the annals, waits for a pasted format reply, then keeps it', async () => {
    const runs = mkdtempSync(join(tmpdir(), 'lab-formats-'))
    const done = createRun(runs, { file: 'sample', slices: ['empire:e69', 'turns:4-5'] }).id
    await executeRun(runs, done, standIn([]), quiet)
    // The annals come back from the run above (replay); the article, which that run never wrote, waits for a pasted reply, as with the manual writer.
    const id = createRun(runs, { file: 'sample', slices: ['empire:e69', 'turns:4-5'], writer: 'replay', from: done, formats: ['article=Kingdom of Kush'] }).id
    const config = runConfig(runs, id)
    let summary = await executeRun(runs, id, writerForRun(runs, config), quiet)
    expect(summary.status).toBe('waiting')
    const write = join(runs, id, '4-formats/article/kingdom-of-kush/2-write')
    expect(readFileSync(join(write, 'brief.md'), 'utf8')).toMatch(/^# Write the encyclopedia article on Kingdom of Kush \(`empire:e69`\)/)
    writeFileSync(join(write, 'reply.md'), '```json\n{"title": "Kingdom of Kush", "lead": "A state on the river.", "sections": [{"heading": "History", "text": "It is linked to [Nowhere](empire:zz)."}]}\n```')
    summary = await executeRun(runs, id, writerForRun(runs, config), quiet)
    expect(summary.status).toBe('done')
    expect(summary.formatPasses![0].status).toBe('pasted')
    expect(summary.formatPasses![0].format!.problems).toEqual(['It links empire:zz, which is no subject of the annals.'])
  }, 60_000)
})
