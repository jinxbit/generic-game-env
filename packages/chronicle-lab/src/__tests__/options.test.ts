// The options a run is made of, its input, and the runs index that carries both.
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { differences, inputText, optionDefs, optionVector, runInput, type OptionSource } from '../options.ts'
import { rebuildIndex, writeJson, writeText, type RunConfig } from '../store.ts'

const defs = optionDefs({ model: 'claude-opus-5-5', guide: 'annals-round-5' })
const base: OptionSource = { gameFile: '/x/fixtures/annals-game.json', gameHash: 'abc123', slices: ['turns:3-5', 'empire:e69'], model: 'claude-opus-5-5' }

describe('options', () => {
  it('a run with nothing chosen has every baseline and no differences', () => {
    const v = optionVector(base, { guide: 'annals-round-5', edits: [] })
    expect(v).toEqual({ recipe: 'game', guide: 'annals-round-5', relations: 'off', sources: 'off', formats: 'none', model: 'claude-opus-5-5', edits: 'none' })
    expect(differences(v, defs)).toEqual({})
  })

  it('only what a run changed is a difference, per-step settings included', () => {
    const c: OptionSource = { ...base, recipe: 'translate-scope-frame-tell', relations: 'relations-hindsight', formats: [{ recipe: 'story', about: 'annal:75' }], api: { steps: { 'translate-scope-frame-tell/frame': { effort: 'high', model: 'claude-sonnet-5-5' } } } }
    const v = optionVector(c, { guide: null, edits: ['annals/turn-04/write'] })
    expect(differences(v, defs)).toEqual({
      recipe: 'translate-scope-frame-tell',
      guide: '?',
      relations: 'relations-hindsight',
      formats: 'story=annal:75',
      edits: 'annals/turn-04/write',
      'step:translate-scope-frame-tell/frame': 'high@sonnet-5-5',
    })
  })

  it('runs on the same game and events share an input, whatever order the slices came in', () => {
    const a = runInput(base)
    const b = runInput({ ...base, slices: ['empire:e69', 'turns:3-5'] })
    expect(a.key).toBe(b.key)
    expect(a.game).toBe('Ancient Citadel (sample)')
    expect(runInput({ ...base, maxSteps: 2 }).key).not.toBe(a.key)
    expect(inputText(runInput({ ...base, slices: [], maxSteps: 2 }))).toBe('whole game · first 2 turns')
  })

  it('the runs index carries each run’s input, options and hand edits', () => {
    const runs = mkdtempSync(join(tmpdir(), 'lab-options-'))
    try {
      const config: RunConfig = { id: 'r1', label: 'one', createdAt: '2026-12-12T12:00:00Z', gameFile: 'C:\\dev\\games\\kush.json', gameHash: 'h1', slices: [], writer: { name: 'manual' }, model: 'claude-opus-5-5', relations: 'relations', commit: 'abc' }
      writeJson(join(runs, 'r1', 'run.json'), config)
      writeText(join(runs, 'r1', '2-annals', 'turn-04', '2-write', 'brief.override.md'), 'edited')
      writeJson(join(runs, 'r1', 'marks.json'), { turns: { 'turn-04': { mark: 4 }, 'turn-05': { mark: 5 } } })
      const [line] = rebuildIndex(runs)
      expect(line.input.game).toBe('kush')
      expect(line.options.relations).toBe('relations')
      expect(line.options.edits).toBe('2-annals/turn-04/2-write')
      expect(line.meanMark).toBe(4.5)
    } finally {
      rmSync(runs, { recursive: true, force: true })
    }
  })
})
