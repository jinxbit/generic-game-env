// The witnesses recipe on the recorded Ancient Citadel game, with no model:
// a stub writer answers every call, so CI keeps the runner, the editable plan
// and what an edit re-runs working without an API key.
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { addFormats, createRun, rerunRun } from '../lab.ts'
import { loadRecipe } from '../recipe.ts'
import { executeRun } from '../run.ts'
import { planOptions, readPlan } from '../witnesses.ts'
import { manualWriter, type Writer } from '../writers.ts'

const GAME = resolve(process.cwd(), 'packages/seven-ages/src/__tests__/fixtures/annals-game.json')
const quiet = () => {}

/** Answers every call, and notes each step it was asked for. */
function stub(asked: string[]): Writer {
  return {
    name: 'replay',
    write: async (ask, step) => {
      asked.push(step)
      const reply = /1-setting/.test(step) ? 'Name: Ashur\nRole: scribe\nHome: Tabilu' : /3-names/.test(step) ? 'NAMES\nperson | Ashur-dan | a scribe\nWARNINGS\nnone' : /2-witness$/.test(step) ? `An account\n\n${'word '.repeat(260)}` : `Reply to ${step}`
      return { kind: 'reply', reply, metrics: { model: ask.model, effort: ask.effort, input: 100, output: 10, cacheRead: 0, cacheWrite: 0, usd: 0.001, ms: 5, firstTokenMs: 1, fixRounds: 0, estimated: false } }
    },
  }
}

describe('the witnesses recipe', () => {
  it('runs every period, the accounts, settings and histories each with its own model, and reuses all of it on resume', async () => {
    const runs = mkdtempSync(join(tmpdir(), 'lab-witnesses-'))
    const { id } = createRun(runs, { file: GAME, label: 'witnesses', recipe: 'witnesses', writer: 'manual' })
    const asked: string[] = []
    const models = new Map<string, string>()
    const inner = stub(asked)
    const watched: Writer = { name: 'replay', write: (ask, step, log, stop) => (models.set(step.replace(/\/(w\d+-\d+|e\d+-age-\d+|e\d+-\d+|[a-z]+-e\d+|age-\d+|end)\//, '/x/'), ask.model), inner.write(ask, step, log, stop)) }
    const summary = await executeRun(runs, id, watched, quiet)
    expect(summary.status).toBe('done')
    expect(summary.totals.accounts).toBeGreaterThan(0)
    expect(summary.totals.histories).toBeGreaterThan(0)
    const used = [...models.entries()]
    const modelOf = (re: RegExp) => [...new Set(used.filter(([s]) => re.test(s)).map(([, m]) => m))]
    expect(modelOf(/1-setting$/)).toEqual(['claude-haiku-5-5'])
    expect(modelOf(/2-witness$/)).toEqual(['claude-sonnet-5-5'])
    expect(modelOf(/2-compile$/)).toEqual(['claude-opus-5-5'])
    expect(modelOf(/3-names$/)).toEqual(['claude-haiku-5-5'])
    for (const f of ['witnesses.md', 'histories.md', 'names.md', 'summary.md']) expect(readFileSync(join(runs, id, f), 'utf8').length).toBeGreaterThan(20)
    expect(readFileSync(join(runs, id, 'names.md'), 'utf8')).toContain('Ashur-dan')
    // Resumed with nothing changed: every reply is reused, nothing is asked.
    const again = await executeRun(runs, id, manualWriter(), quiet)
    expect(again.status).toBe('done')
  }, 60000)

  it('shows each period as it comes back: witnesses.md and the summary are written before the next period starts', async () => {
    const runs = mkdtempSync(join(tmpdir(), 'lab-witnesses-'))
    const { id } = createRun(runs, { file: GAME, label: 'witnesses', recipe: 'witnesses', writer: 'manual' })
    const inner = stub([])
    let seen: { md: string; steps: { step: string; status: string }[] } | null = null
    const watched: Writer = { name: 'replay', write: (ask, step, log, stop) => {
      if (!seen && step.startsWith('2-witnesses/turn-02/')) seen = { md: readFileSync(join(runs, id, 'witnesses.md'), 'utf8'), steps: JSON.parse(readFileSync(join(runs, id, 'summary.json'), 'utf8')).steps }
      return inner.write(ask, step, log, stop)
    } }
    await executeRun(runs, id, watched, quiet)
    expect(seen).not.toBeNull()
    const s = seen as unknown as { md: string; steps: { step: string; status: string }[] }
    expect(s.md).toContain('An account')
    // Period 1 is in the summary, as a period that ran (new), not as one still waiting.
    expect(s.steps.map((x) => `${x.step} ${x.status}`)).toEqual(['2-witnesses/turn-01 new'])
  }, 60000)

  it('reruns only what reads an edited plan entry', async () => {
    const runs = mkdtempSync(join(tmpdir(), 'lab-witnesses-'))
    const { id } = createRun(runs, { file: GAME, label: 'witnesses', recipe: 'witnesses', writer: 'manual' })
    await executeRun(runs, id, stub([]), quiet)
    const dir = join(runs, id)
    // The first period with two accounts or more: edit one entry's role.
    let turn = 1
    while (readPlan(dir, turn).entries.length < 2) turn++
    const plan = readPlan(dir, turn)
    const [changed, other] = plan.entries
    changed.role = 'blind harper'
    writeFileSync(join(dir, '2-witnesses', `turn-${String(turn).padStart(2, '0')}`, 'plan.json'), JSON.stringify(plan, null, 2) + '\n')
    const asked: string[] = []
    const summary = await executeRun(runs, id, stub(asked), quiet)
    expect(summary.status).toBe('done')
    // The edited plan is kept, not overwritten by the engine's.
    expect(readPlan(dir, turn).entries[0].role).toBe('blind harper')
    expect(asked).toContain(`2-witnesses/turn-${String(turn).padStart(2, '0')}/${changed.id}/1-setting`)
    expect(asked).toContain(`2-witnesses/turn-${String(turn).padStart(2, '0')}/${changed.id}/2-witness`)
    expect(asked.some((s) => s.includes(`/${other.id}/`))).toBe(false)
    // Nothing of another period's accounts, unless it continues the edited one's series.
    const series = new Set([changed.author])
    for (const s of asked) {
      const m = /turn-(\d+)\/(w\d+-\d+)\//.exec(s)
      if (!m || Number(m[1]) === turn) continue
      const e = readPlan(dir, Number(m[1])).entries.find((x) => x.id === m[2])!
      expect(series.has(e.author), s).toBe(true)
    }
  }, 60000)

  it('takes its plan options from the recipe and the run (fewer, more, two sides)', () => {
    const runs = mkdtempSync(join(tmpdir(), 'lab-witnesses-'))
    const recipe = loadRecipe(runs, 'witnesses')
    expect(planOptions(recipe, undefined)).toEqual({ accounts: 10, twoSides: false })
    expect(planOptions(recipe, { 'witnessPlan.fewer': true })).toEqual({ accounts: 6, twoSides: false })
    expect(planOptions(recipe, { 'witnessPlan.more': true, 'witnessPlan.twoSides': true })).toEqual({ accounts: 14, twoSides: true })
  })

  it('runs alone: refuses relations, sources and formats, and a rerun as witnesses leaves them behind', () => {
    const runs = mkdtempSync(join(tmpdir(), 'lab-witnesses-'))
    expect(() => createRun(runs, { file: GAME, recipe: 'witnesses', relations: 'relations', writer: 'manual' })).toThrow(/runs on its own/)
    expect(() => createRun(runs, { file: GAME, recipe: 'witnesses', sources: 'sources-game', writer: 'manual' })).toThrow(/runs on its own/)
    expect(() => createRun(runs, { file: GAME, recipe: 'witnesses', formats: ['story'], writer: 'manual' })).toThrow(/runs on its own/)
    const w = createRun(runs, { file: GAME, recipe: 'witnesses', writer: 'manual' })
    expect(() => addFormats(runs, w.id, ['story'])).toThrow(/runs on its own/)
    const annals = createRun(runs, { file: GAME, relations: 'relations', writer: 'manual' })
    const again = rerunRun(runs, annals.id, { recipe: 'witnesses' })
    expect([again.recipe, again.relations, again.sources, again.formats]).toEqual(['witnesses', undefined, undefined, undefined])
  })
})
