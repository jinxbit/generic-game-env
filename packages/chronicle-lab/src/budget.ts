// A run's budget: the most a run may spend on Claude (Lior, 13 Dec 2026: "a
// maximum cost per run ... configured globally and overridden per run";
// "global is just the default per run").
//
// - The lab's default budget lives in <runs>/settings.json (`lab -- budget`,
//   the Settings line on the runs page). It is copied into each new run's
//   run.json when the run is made, so it is never a total shared by runs; a
//   run can set its own (--budget <usd>) or none (--budget none).
// - Before each new ask, the run's writer adds up what the run has spent (the
//   usd of its llm steps' metrics, replies reused from another run aside). At
//   or past the budget it asks nothing more: the step waits with "Stopped:
//   budget reached", and an ntfy notice says so. A step already asked, its
//   fix round, or a batch already sent finishes and may go over. Several asks
//   made at once (a batch, Frames of a period in parallel) are checked
//   together, before any of them is sent: one step, for the budget.
// - Resuming with a higher budget (--budget, or the run's page) goes on.

import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { notifyBudget } from './batchLog.ts'
import type { Writer } from './writers.ts'

export const SETTINGS_FILE = 'settings.json'

// Its own JSON reading, so store.ts (the runs list) can use this module.
function readJson<T>(file: string): T | null {
  try {
    return JSON.parse(readFileSync(file, 'utf8')) as T
  } catch {
    return null
  }
}

/** The lab's own settings, kept with its runs. */
export interface LabSettings {
  /** The budget each new run gets, in USD; none when left out. */
  budget?: number
}

export function readSettings(runs: string): LabSettings {
  return readJson<LabSettings>(join(runs, SETTINGS_FILE)) ?? {}
}

/** Sets (or, with null, clears) the default budget of new runs. */
export function setDefaultBudget(runs: string, budget: number | null): LabSettings {
  const { budget: _old, ...rest } = readSettings(runs)
  const next: LabSettings = { ...rest, ...(budget !== null ? { budget } : {}) }
  mkdirSync(runs, { recursive: true })
  writeFileSync(join(runs, SETTINGS_FILE), JSON.stringify(next, null, 2) + '\n')
  return next
}

/**
 * A budget as given on the command line or a page: a sum in USD ("5", "$2.50"),
 * or none ("none", "off", "0" is a budget of nothing, so it is refused);
 * undefined when not given.
 */
export function parseBudget(text: string | number | null | undefined): number | null | undefined {
  if (text === undefined) return undefined
  if (text === null) return null
  const t = String(text).trim().toLowerCase()
  if (t === '') return undefined
  if (t === 'none' || t === 'off') return null
  const n = Number(t.replace(/^\$/, ''))
  if (!Number.isFinite(n) || n <= 0) throw new Error(`"${text}" is not a budget: give a sum in dollars, such as 5 or 2.50, or none.`)
  return Math.round(n * 100) / 100
}

/** What a run's config says of its budget: the sum, and whether it is the lab's default or the run's own choice (`none` chosen = own, no sum). */
export interface RunBudget {
  budget?: number
  budgetFrom?: 'default' | 'run'
}

/** The budget a new run gets: its own when asked (a sum, or null for none), else the lab's default. */
export function newRunBudget(runs: string, asked: number | null | undefined): RunBudget {
  if (asked !== undefined) return { ...(asked !== null ? { budget: asked } : {}), budgetFrom: 'run' }
  const d = readSettings(runs).budget
  return d !== undefined ? { budget: d, budgetFrom: 'default' } : {}
}

/** What a run has spent on Claude: every llm step's metrics, replies reused from another run (free here) aside. */
export function runSpent(dir: string): number {
  let usd = 0
  const walk = (d: string, depth: number) => {
    if (depth > 5 || !existsSync(d)) return
    for (const e of readdirSync(d, { withFileTypes: true })) {
      if (e.isDirectory()) walk(join(d, e.name), depth + 1)
      else if (e.name === 'step.json') {
        const s = readJson<{ kind?: string; reusedFrom?: string; metrics?: { usd?: number | null } | null }>(join(d, e.name))
        if (s?.kind === 'llm' && !s.reusedFrom) usd += s.metrics?.usd ?? 0
      }
    }
  }
  for (const e of existsSync(dir) ? readdirSync(dir, { withFileTypes: true }) : []) if (e.isDirectory() && /^[234]-/.test(e.name)) walk(join(dir, e.name), 1)
  return Math.round(usd * 10000) / 10000
}

export const money = (n: number): string => `$${n.toFixed(2)}`

/** The why of a step the budget stopped. */
export const budgetStop = (budget: number, spent: number): string => `Stopped: budget ${money(budget)} reached, spent ${money(spent)}. Resume with a higher budget (--budget, or on the run's page) to go on.`

/**
 * `writer`, asking nothing more once the run in `dir` has spent `budget`:
 * the step waits instead (as a stopped one does), and ntfy is told once.
 */
export function budgeted(writer: Writer, dir: string, budget: number, about: { run?: string; label?: string } = {}, notify: typeof notifyBudget = notifyBudget): Writer {
  let told = false
  return {
    name: writer.name,
    write: (ask, step, log, stopping) => {
      const spent = runSpent(dir)
      if (spent < budget) return writer.write(ask, step, log, stopping)
      if (!told) {
        told = true
        void notify({ ...about, step, budget, spent })
      }
      return Promise.resolve({ kind: 'waiting', why: budgetStop(budget, spent) })
    },
  }
}
