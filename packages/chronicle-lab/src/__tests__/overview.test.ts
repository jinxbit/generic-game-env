// The Options page's overview on a small fake runs folder: only comparisons
// that isolate an option count in its judge record, your decisions are kept,
// and "Suggested next" follows its rules (a) to (d).
import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { ANNALS_GUIDE_VERSION } from '@game-platform/seven-ages/lab'
import { decide, diffKeys, optionsOverview, readDecisions, type Overview } from '../overview.ts'
import { writeJson, type RunConfig } from '../store.ts'

let runs = ''

function run(id: string, more: Partial<RunConfig> = {}, slices: string[] = []) {
  writeJson(join(runs, id, 'run.json'), { id, label: id, createdAt: '2026-12-12T12:00:00Z', gameFile: '/x/annals-game.json', gameHash: 'h1', slices, writer: { name: 'manual' }, model: 'claude-opus-5-5', commit: 'abc', ...more } satisfies RunConfig)
  writeJson(join(runs, id, 'summary.json'), { status: 'done', guide: ANNALS_GUIDE_VERSION, totals: { steps: 2, entries: 4, usd: 0.1, seconds: 10, errors: 0, problems: 0, gameWords: 100 } })
}

function judged(a: string, b: string, totals: { a: number; b: number; noise: number }, agreement = { turns: 0, agreed: 0 }) {
  writeJson(join(runs, 'compares', `${a}--${b}`, 'judge', 'judge.json'), { a: { id: a, label: a }, b: { id: b, label: b }, totals: { ...totals, split: 0, same: 0, pending: 0 }, agreement })
}

const FRAME = 'translate-scope-frame-tell'
let o: Overview
const value = (key: string, v: string) => o.options.find((x) => x.key === key)!.values.find((x) => x.value === v)!

describe('the Options page', () => {
  beforeAll(() => {
    runs = mkdtempSync(join(tmpdir(), 'lab-overview-'))
    run('d1')
    run('f1', { recipe: FRAME })
    run('m1', { recipe: FRAME, relations: 'relations', model: 'claude-sonnet-5-5', api: { model: 'claude-sonnet-5-5' } })
    run('n1', { recipe: FRAME, stepOptions: { 'frameBrief.noHindsight': true } })
    run('c1', { recipe: 'draft-check-revise' })
    run('d2', {}, ['empire:e1'])
    judged('d1', 'f1', { a: 1, b: 2, noise: 1 })
    judged('d1', 'm1', { a: 0, b: 3, noise: 0 })
    judged('f1', 'n1', { a: 0, b: 0, noise: 3 }, { turns: 2, agreed: 1 })
    o = optionsOverview(runs)
  })
  afterAll(() => rmSync(runs, { recursive: true, force: true }))

  it('"Try this on": each input names its baseline run, and a switch the baseline recipe lacks names a recipe that has it', () => {
    expect(Object.fromEntries(o.inputs.map((i) => [i.label.split(' · ')[1], i.baseline && [i.baseline.id, i.baseline.off]]))).toEqual({ 'whole game': ['d1', 0], 'empire:e1': ['d2', 0] })
    expect(o.inputs[0].baseline!.transforms).not.toContain('frameBrief')
    const card = (key: string) => o.options.find((x) => x.key === key)!
    expect(card('recipe').tryable).toBe(true)
    expect(card('opt:frameBrief.noHindsight')).toMatchObject({ tryable: true, tryRecipe: FRAME })
    expect(card('formats').tryable).toBe(false)
  })

  it('a switch a run lacks is off: a game run and a Frame run with it off differ only in their recipe', () => {
    expect(diffKeys({ recipe: 'game' }, { recipe: FRAME, 'opt:frameBrief.noHindsight': 'off' })).toEqual(['recipe'])
  })

  it('counts only comparisons that isolate the option; a mixed one says so', () => {
    // d1 vs f1 differ only in the recipe: f1 won 2–1 with 1 in the noise band. d1 vs m1 also changed the relations and the model: not counted.
    expect(value('recipe', FRAME).record).toMatchObject({ won: 2, lost: 1, noise: 1, reports: 1 })
    expect(value('recipe', 'game').record).toMatchObject({ won: 1, lost: 2, reports: 1 })
    expect(value('relations', 'relations').record).toBeUndefined()
    expect(value('relations', 'relations').judgedOnlyMixed).toBe(true)
    expect(value('opt:frameBrief.noHindsight', 'on').record).toMatchObject({ won: 0, lost: 0, noise: 3 })
    // Every annals recipe is listed, run or not.
    expect(value('recipe', 'reasons-then-write')).toMatchObject({ runs: 0 })
    expect(value('recipe', FRAME)).toMatchObject({ runs: 3, inputs: 1 })
    // Coverage: inputs with the most runs first; relations=relations was only run with another change.
    expect(o.inputs.map((i) => i.runs)).toEqual([5, 1])
    const cells = (option: string, v: string) => o.coverage.find((r) => r.option === option && r.value === v)!.cells.map((c) => c.state)
    expect(cells('recipe', FRAME)).toEqual(['won', 'not run'])
    expect(cells('relations', 'relations')).toEqual(['mixed', 'not run'])
    expect(cells('recipe', 'draft-check-revise')).toEqual(['run', 'not run'])
    expect(cells('opt:frameBrief.onlyKnownThen', 'on')).toEqual(['not run', 'not run'])
  })

  it('suggests the cheapest next steps, by rule', () => {
    const by = (rule: string) => o.suggestions.filter((s) => s.rule === rule)
    // (a) c1 is one option from d1 and was never judged against it.
    expect(by('a')).toEqual([expect.objectContaining({ text: expect.stringContaining('Judge c1 vs defaults'), action: { kind: 'compare', a: 'd1', b: 'c1' } })])
    // (b) d1 vs m1 changed the recipe, the relations and the model; the recipe is isolated by f1, the other two are not.
    expect(by('b').map((s) => s.action)).toEqual([expect.objectContaining({ prefill: expect.objectContaining({ file: 'sample', slices: [], model: 'claude-sonnet-5-5' }) }), expect.objectContaining({ prefill: expect.objectContaining({ relations: 'relations' }) })])
    expect(by('b')[1].text).toBe('Split: run Relations relations alone on Ancient Citadel (sample) · whole game')
    // (c) noHindsight=on was judged only within the noise band: the other input, with the Frame recipe it needs.
    expect(by('c')[0].action).toMatchObject({ kind: 'new', prefill: { slices: ['empire:e1'], recipe: FRAME, stepOptions: { 'frameBrief.noHindsight': true } } })
    // (d) a declared switch never run comes before the recipes never run.
    expect(by('d').slice(0, 2).map((s) => s.text)).toEqual(['Try “Write while it happens” on Ancient Citadel (sample) · whole game', 'Try “Only what was known then” on Ancient Citadel (sample) · whole game'])
    expect(by('d')[1].action).toMatchObject({ prefill: { recipe: FRAME, stepOptions: { 'frameBrief.onlyKnownThen': true } } })
    expect(o.suggestions.length).toBeLessThanOrEqual(8)
    expect(o.suggestions.map((s) => s.rule).join('')).toMatch(/^a*b*c*d*e*$/)
  })

  it('keeps your call on a value, shows it, and refuses a bad one', () => {
    decide(runs, 'opt:frameBrief.noHindsight=on', 'adopted', 'reads truer')
    expect(readDecisions(runs)['opt:frameBrief.noHindsight=on']).toMatchObject({ decision: 'adopted', note: 'reads truer' })
    expect(value('opt:frameBrief.noHindsight', 'on').decision).toBeUndefined()
    expect(optionsOverview(runs).options.find((x) => x.key === 'opt:frameBrief.noHindsight')!.values.find((v) => v.value === 'on')!.decision).toMatchObject({ decision: 'adopted' })
    expect(() => decide(runs, 'nope=on', 'adopted')).toThrow(/No option "nope"/)
    expect(() => decide(runs, 'recipe', 'adopted')).toThrow(/<option>=<value>/)
    expect(() => decide(runs, 'recipe=game', 'maybe' as 'adopted')).toThrow(/adopted, rejected or clear/)
    // The command line does the same.
    const cli = (...args: string[]) => execFileSync(process.execPath, ['--experimental-strip-types', '--no-warnings=ExperimentalWarning', resolve(process.cwd(), 'packages/chronicle-lab/src/cli.ts'), ...args], { env: { ...process.env, CHRONICLE_RUNS_DIR: runs }, encoding: 'utf8' })
    expect(cli('decide', 'recipe=draft-check-revise', 'rejected', '--note', 'too slow')).toContain('rejected')
    expect(readDecisions(runs)['recipe=draft-check-revise']).toMatchObject({ decision: 'rejected', note: 'too slow' })
    cli('decide', 'opt:frameBrief.noHindsight=on', 'clear')
    expect(readDecisions(runs)['opt:frameBrief.noHindsight=on']).toBeUndefined()
  }, 30_000)
})
