// What the command line and the workbench page share: starting a run and
// choosing its writer.
import { existsSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { model, REPO_ROOT } from './env.ts'
import { hashOf, parseSlice } from './game.ts'
import { commit, findRun, newRunId, writeJson, writeText, type RunConfig } from './store.ts'
import { apiWriter, manualWriter, replayWriter, type Writer, type WriterName } from './writers.ts'

/** The recorded Ancient Citadel game (5 turns, 40 told events): `sample` in place of an export path. */
export const SAMPLE_GAME = resolve(REPO_ROOT, 'packages/seven-ages/src/__tests__/fixtures/annals-game.json')

export function exportPath(file: string): string {
  return file === 'sample' ? SAMPLE_GAME : resolve(file)
}

export interface NewRun {
  /** A game export file, or `sample`. */
  file: string
  label?: string
  slices?: string[]
  writer?: WriterName
  /** For the replay writer: the run whose replies are reused. */
  from?: string
  /** Stop after this many annals turns (0 = the engine story only). */
  steps?: number
}

/** Creates a run folder (run.json and a copy of the export); running it is executeRun's job. */
export function createRun(runs: string, r: NewRun): RunConfig {
  const file = exportPath(r.file)
  if (!existsSync(file)) throw new Error(`No game export at ${file}. Use the JSON file from "Copy game export", or "sample".`)
  const text = readFileSync(file, 'utf8')
  const slices = (r.slices ?? []).map((s) => s.trim()).filter(Boolean)
  slices.forEach(parseSlice)
  const label = r.label?.trim() || (slices.length ? slices.join(' ') : 'whole game')
  const id = newRunId(runs, label)
  const writer = r.writer ?? 'manual'
  const config: RunConfig = { id, label, createdAt: new Date().toISOString(), gameFile: file, gameHash: hashOf(text), slices, writer: { name: writer, ...(r.from ? { from: findRun(runs, r.from) } : {}) }, model: model(), ...(r.steps !== undefined && Number.isFinite(r.steps) ? { maxSteps: r.steps } : {}), commit: commit() }
  writeJson(join(runs, id, 'run.json'), config)
  writeText(join(runs, id, '0-game', 'game.json'), text)
  return config
}

export function writerFor(name: WriterName, from: string | undefined, runs: string): Writer {
  if (name === 'api') return apiWriter()
  if (name === 'replay') {
    if (!from) throw new Error('The replay writer needs a run to replay (--from <run>).')
    return replayWriter(join(runs, findRun(runs, from)))
  }
  return manualWriter()
}
