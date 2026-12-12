// Why a reply has no reasoning summary (Lior, 12 Dec 2026: "I don't see that
// all llm steps have a reasoning file").
//
// Claude's reasoning summary is kept beside a reply as thinking.md (and
// thinking.fixed.md for a fix round), for reading only: no later step reads
// it. Many replies have none, each for its own reason, and the step page
// says which one from the step's own files instead of a generic line:
// - written by hand (pasted) or replayed: never sent to Claude through the
//   API (its metrics are estimated, or there are none);
// - reused from another run: its reasoning is copied when that run had one;
// - sent before the lab kept the reasoning (12 Dec 2026, 09:38 CET);
// - Claude answered without thinking: thinking is adaptive, so Claude
//   decides when to think, and often doesn't at a low effort or on a short
//   brief.
import { existsSync, statSync } from 'node:fs'
import { join } from 'node:path'
import type { CallMetrics } from './metrics.ts'
import { readJson } from './store.ts'

/** When the lab began keeping Claude's reasoning (the api and batch writers ask for summarized thinking since). */
export const REASONING_SINCE = Date.parse('2026-12-12T08:38:00Z')

/**
 * What the page says about an llm step's reasoning: `from`, the run its
 * reasoning was copied from (a reused or replayed reply); `note`, why it has
 * none (only when it has neither thinking.md nor thinking.fixed.md).
 */
export interface StepReasoning {
  from?: string
  note?: string
}

/** What step.json says that matters here (run.ts's LlmRecord). */
interface Record {
  status?: string
  metrics?: CallMetrics | null
  at?: string
  reusedFrom?: string
  thinkingFrom?: string
}

/**
 * The reasoning line for the llm step kept in `sdir`; `reuse` is the run the
 * run's writer reuses replies from (run.json's writer.reuse), for a step
 * reused before step.json named it.
 */
export function stepReasoning(sdir: string, reuse?: string): StepReasoning {
  const record = readJson<Record>(join(sdir, 'step.json')) ?? readJson<Record>(join(sdir, 'pass.json')) ?? {}
  const from = record.thinkingFrom ? { from: record.thinkingFrom } : {}
  if (existsSync(join(sdir, 'thinking.md')) || existsSync(join(sdir, 'thinking.fixed.md'))) return from
  if (!existsSync(join(sdir, 'reply.md'))) return {}
  return { note: reasoningNote(record, sdir, reuse) }
}

/** Why the step kept in `sdir` (its step.json `record`) has no reasoning summary. */
export function reasoningNote(record: Record, sdir: string, reuse?: string): string {
  if (record.status === 'reused') return `Reply reused from run ${record.reusedFrom ?? reuse ?? 'another run'}: its reasoning is copied when that run had one.`
  const metrics = record.metrics ?? readJson<CallMetrics>(join(sdir, 'metrics.json'))
  if (!metrics || metrics.estimated || record.status === 'pasted') return 'Written by hand (pasted) or replayed from another run: never sent to Claude through the API, so there is no reasoning.'
  // When the reply was written: the earliest of step.json's time (rewritten each time a run keeps the step) and the reply's file.
  const times = [Date.parse(record.at ?? ''), ...['reply.md', 'metrics.json'].map((f) => (existsSync(join(sdir, f)) ? statSync(join(sdir, f)).mtimeMs : NaN))].filter(Number.isFinite)
  if (times.length && Math.min(...times) < REASONING_SINCE) return 'Written before the lab kept Claude’s reasoning (12 Dec). Rerun the step to get it.'
  return `Claude answered without reasoning. Thinking is adaptive: Claude decides when to think, and often doesn’t at low effort or on short briefs (this step: effort ${metrics.effort}, ${metrics.output.toLocaleString('en')} output tokens). A higher effort for this step makes reasoning more likely.`
}
