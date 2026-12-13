// Every batch the lab sends, in one log (Lior, 12 Dec 2026: "a consolidated
// batch logs section, in which I can see all queued executions, if a result
// came in, and how much time it took"), and a notice on ntfy when a batch's
// result comes in ("notify me for batch results arriving on ntfy; it doesn't
// need to be configurable for now").
//
// The log is `<runs>/.batches/log.jsonl`, beside the notes the batch writer
// keeps for the batches it waits on: one line per event (sent, ended,
// dropped), never rewritten. The page folds it into one row per batch, each
// linked to where its answer landed (Lior, 12 Dec 2026: "in the batches
// screen, can you link back to the batch result?"): the run step, the step's
// model advice, or the judge's verdict; or, while there is nothing to open,
// why not.
import { appendFileSync, existsSync, mkdirSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

/**
 * The ntfy topic the lab posts to. Made up and not configurable for now
 * (Lior, 12 Dec 2026); anyone who knows it can read it, so the notices say
 * only what ran and how it went. Subscribe to it in the ntfy app.
 */
export const NTFY_TOPIC = 'seven-ages-lab-q7m3x9'
/** Where a notice's click leads: the lab on nic. */
export const LAB_URL = 'http://192.168.20.50:5190'

export interface BatchEvent {
  at: string
  /** The batch's id (msgbatch_…). */
  id: string
  /** The request's custom_id in its batch (a batch can hold the requests of several steps asked at once); none: a one-request batch, its request `ask`. */
  custom?: string
  /** How many requests went out in its batch, when more than one. */
  together?: number
  /** sent; resumed: waited on again (a resumed run); ended: its result came in; dropped: answered directly instead. */
  event: 'sent' | 'resumed' | 'ended' | 'dropped'
  /** The run it was sent for, when it was one (the judge's A run for the judge). */
  run?: string
  /** What it was sent for: the run's label, `judge <a> vs <b>`, `<run> · model advice`. */
  label?: string
  /** The step: its folder under the run. */
  step?: string
  model?: string
  effort?: string
  /** How it ended: succeeded, errored, canceled, expired. */
  result?: string
  error?: string
  usd?: number | null
  input?: number
  output?: number
  /** From sent to its result, in ms. */
  ms?: number
}

/** One request sent through the Batches API: a batch, or one request of a batch that held several (`custom`, `together`). */
export interface BatchRow {
  id: string
  custom?: string
  together?: number
  run?: string
  label?: string
  step?: string
  model?: string
  effort?: string
  sentAt: string | null
  /** waiting: sent, no result yet and still noted; succeeded, errored, canceled, expired: its result; dropped: answered directly instead; unknown: no result logged and no longer waited on. */
  status: string
  endedAt?: string
  ms?: number
  usd?: number | null
  input?: number
  output?: number
  error?: string
  /** How many times a resume waited on it again. */
  resumed?: number
}

export const logFile = (dir: string) => join(dir, 'log.jsonl')

export function logBatch(dir: string, event: Omit<BatchEvent, 'at'>): void {
  try {
    mkdirSync(dir, { recursive: true })
    appendFileSync(logFile(dir), JSON.stringify({ at: new Date().toISOString(), ...event }) + '\n')
  } catch {
    // The log is for reading: a batch never fails over it.
  }
}

/** The requests noted as waited on (`<hash>.json`), by batch id and custom id: those sent before the log was kept show up too. */
function pendingIds(dir: string): Map<string, { id: string; customId?: string; model?: string; submittedAt?: string }> {
  const out = new Map<string, { id: string; customId?: string; model?: string; submittedAt?: string }>()
  if (!existsSync(dir)) return out
  for (const f of readdirSync(dir)) {
    if (!f.endsWith('.json')) continue
    try {
      const p = JSON.parse(readFileSync(join(dir, f), 'utf8')) as { id?: string; customId?: string; model?: string; submittedAt?: string }
      if (p.id) out.set(rowKey(p.id, p.customId), { id: p.id, customId: p.customId, model: p.model, submittedAt: p.submittedAt })
    } catch {
      // not a note
    }
  }
  return out
}

const rowKey = (id: string, custom?: string) => `${id}#${custom ?? ''}`

/** One row per request sent (a batch of one, or each request of a batch of several), newest first. */
export function batchList(dir: string): BatchRow[] {
  const rows = new Map<string, BatchRow>()
  const text = existsSync(logFile(dir)) ? readFileSync(logFile(dir), 'utf8') : ''
  for (const line of text.split('\n')) {
    if (!line.trim()) continue
    let e: BatchEvent
    try {
      e = JSON.parse(line) as BatchEvent
    } catch {
      continue
    }
    const key = rowKey(e.id, e.custom)
    const row = rows.get(key) ?? { id: e.id, ...(e.custom ? { custom: e.custom } : {}), sentAt: null, status: 'unknown' }
    for (const k of ['run', 'label', 'step', 'model', 'effort'] as const) if (e[k] && !row[k]) row[k] = e[k]
    if (e.together) row.together = e.together
    if (e.event === 'resumed') row.resumed = (row.resumed ?? 0) + 1
    if (e.event === 'sent') row.sentAt = e.at
    if (e.event === 'ended') Object.assign(row, { status: e.result ?? 'ended', endedAt: e.at, ...(e.ms != null ? { ms: e.ms } : {}), ...(e.usd !== undefined ? { usd: e.usd } : {}), ...(e.input != null ? { input: e.input, output: e.output } : {}), ...(e.error ? { error: e.error } : {}) })
    if (e.event === 'dropped' && !row.endedAt) Object.assign(row, { status: 'dropped', endedAt: e.at, ms: row.sentAt ? Date.parse(e.at) - Date.parse(row.sentAt) : undefined })
    rows.set(key, row)
  }
  const pending = pendingIds(dir)
  for (const [key, p] of pending) {
    const row = rows.get(key) ?? { id: p.id, ...(p.customId ? { custom: p.customId } : {}), model: p.model, sentAt: p.submittedAt ?? null, status: 'unknown' }
    if (!row.endedAt) row.status = 'waiting'
    rows.set(key, row)
  }
  return [...rows.values()].sort((a, b) => (b.sentAt ?? '').localeCompare(a.sentAt ?? ''))
}

const minutes = (ms: number) => (ms < 60_000 ? `${Math.round(ms / 1000)} s` : `${Math.round(ms / 6000) / 10} min`)

/**
 * A notice on ntfy that a batch's result came in: fire and forget, a short
 * timeout, never in tests (VITEST), and never failing or holding up the run.
 */
export function notifyBatch(e: Omit<BatchEvent, 'at' | 'event'>, send: typeof fetch = fetch): Promise<void> {
  if (process.env.VITEST && send === fetch) return Promise.resolve()
  const ok = e.result === 'succeeded'
  const title = `${ok ? 'Batch done' : `Batch ${e.result ?? 'ended'}`}: ${e.label ?? e.run ?? e.id}`
  const body = [e.step, e.model, e.ms != null ? minutes(e.ms) : null, e.usd != null ? `$${e.usd.toFixed(4)}` : null].filter(Boolean).join(' · ') + (e.error ? `\n${e.error}` : '')
  // Published as JSON: a header (Title) carries no Unicode, and the run's labels may.
  return send('https://ntfy.sh/', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ topic: NTFY_TOPIC, title, message: body, tags: [ok ? 'white_check_mark' : 'warning'], click: e.run ? `${LAB_URL}/#/run/${encodeURIComponent(e.run)}` : `${LAB_URL}/#/batches` }),
    signal: AbortSignal.timeout(5_000),
  }).then(
    () => {},
    () => {},
  )
}

/** A notice on ntfy that a run stopped on its budget (budget.ts): fire and forget, as notifyBatch. */
export function notifyBudget(e: { run?: string; label?: string; step: string; budget: number; spent: number }, send: typeof fetch = fetch): Promise<void> {
  if (process.env.VITEST && send === fetch) return Promise.resolve()
  return send('https://ntfy.sh/', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ topic: NTFY_TOPIC, title: `Budget reached: ${e.label ?? e.run ?? 'a run'}`, message: `Stopped before ${e.step}: spent $${e.spent.toFixed(2)} of $${e.budget.toFixed(2)}. Resume with a higher budget to go on.`, tags: ['money_with_wings'], click: e.run ? `${LAB_URL}/#/run/${encodeURIComponent(e.run)}` : LAB_URL }),
    signal: AbortSignal.timeout(5_000),
  }).then(
    () => {},
    () => {},
  )
}

/**
 * Where a batch's answer landed, as a page link (`#/run/<run>/<pass>/<step>`,
 * with `/advice` for model advice; `#/compare/<a>/<b>` for the judge), or why
 * there is none yet: still waiting, ended without a reply, answered directly
 * instead, or in but not kept until its run is resumed. `runs` is the runs
 * folder, to see whether the answer was kept.
 */
export function batchLink(row: BatchRow, runs: string): { href?: string; why?: string } {
  if (row.status === 'waiting') return { why: 'no result yet' }
  if (row.status === 'dropped') return { why: 'dropped: answered directly instead' }
  if (row.status !== 'succeeded') return { why: row.status === 'unknown' ? 'no result logged' : `${row.status}: no reply to keep` }
  if (!row.run || !row.step) return { why: 'sent before the log named its step' }
  const enc = (path: string) => path.split('/').map(encodeURIComponent).join('/')
  // The judge: `judge <a> vs <b>`, its step `judge/<turn>/<order>`.
  const judge = /^judge (\S+) vs (\S+)$/.exec(row.label ?? '')
  if (judge && row.step.startsWith('judge/')) {
    const verdict = join(runs, 'compares', `${judge[1]}--${judge[2]}`, row.step, 'verdict.json')
    return existsSync(verdict) ? { href: `#/compare/${enc(judge[1])}/${enc(judge[2])}` } : { why: 'result in: kept when the judge runs again' }
  }
  if (row.label?.endsWith('· model advice')) return existsSync(join(runs, row.run, row.step, 'model-advice.md')) ? { href: `#/run/${enc(row.run)}/${enc(row.step)}/advice` } : { why: 'result in, but no advice kept' }
  return existsSync(join(runs, row.run, row.step, 'reply.md')) ? { href: `#/run/${enc(row.run)}/${enc(row.step)}` } : { why: 'result in: kept when its run is resumed' }
}
