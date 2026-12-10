// Who writes a stage's reply. One interface (a brief in, a reply and its
// cost out), so a later backend service can add its own writer without
// touching the stages:
// - `api`: Claude through the API, called the way the game's chronicle-ai
//   Edge Function calls it (supabase/functions/_shared/claude.ts: streamed,
//   adaptive thinking, the stage's effort, server-side refusal fallback, the
//   brief cached for a fix round), so what the lab measures is what the game
//   pays. Needs ANTHROPIC_API_KEY.
// - `manual`: writes the brief and waits. Paste the reply into the step's
//   reply.md (from Claude Code or a claude.ai chat) and resume the run.
// - `replay`: reuses the reply the same step got in an earlier run, so a
//   change to a parser or a check is re-tested at no cost.
import type Anthropic from '@anthropic-ai/sdk'
import { existsSync, readFileSync } from 'node:fs'
import { estimateTokens, usd, type CallMetrics, type Usage } from './metrics.ts'

export type WriterName = 'api' | 'manual' | 'replay'

export interface Ask {
  system: string
  prompt: string
  effort: string
  maxTokens: number
  model: string
}

export type Answer = { kind: 'reply'; reply: string; metrics: CallMetrics; fix?: (message: string) => Promise<{ reply: string; metrics: CallMetrics }> } | { kind: 'waiting'; why: string }

export interface Writer {
  name: WriterName
  /** `step` names the step (its folder under the run), for replay. */
  write(ask: Ask, step: string): Promise<Answer>
}

function pasted(ask: Ask, reply: string): CallMetrics {
  return { model: ask.model, effort: ask.effort, input: estimateTokens(ask.system + ask.prompt), output: estimateTokens(reply), cacheRead: 0, cacheWrite: 0, usd: null, ms: null, firstTokenMs: null, fixRounds: 0, estimated: true }
}

export function manualWriter(): Writer {
  return { name: 'manual', write: async () => ({ kind: 'waiting', why: 'Paste the reply into reply.md, then resume the run.' }) }
}

/** Replays the replies of the run at `from` (its folder), step by step. */
export function replayWriter(from: string): Writer {
  return {
    name: 'replay',
    write: async (ask, step) => {
      const file = `${from}/${step}/reply.md`
      if (!existsSync(file)) return { kind: 'waiting', why: `The run being replayed has no reply for ${step}. Paste one into reply.md, then resume.` }
      return { kind: 'reply', reply: readFileSync(file, 'utf8'), metrics: pasted(ask, readFileSync(file, 'utf8')) }
    },
  }
}

export function apiWriter(apiKey: string | undefined = process.env.ANTHROPIC_API_KEY): Writer {
  if (!apiKey) throw new Error('The api writer needs ANTHROPIC_API_KEY (in .env.local at the repo root, or the environment).')
  // Loaded on first use, so manual and replay runs work without the SDK
  // installed, and a missing install says what to do.
  let loaded: Promise<Anthropic> | null = null
  const sdk = () =>
    (loaded ??= import('@anthropic-ai/sdk').then(
      (m) => new m.default({ apiKey }),
      () => {
        throw new Error('The api writer needs the Anthropic SDK: run `npm install` at the repo root, then try again.')
      },
    ))
  async function call(ask: Ask, messages: Anthropic.Beta.BetaMessageParam[]): Promise<{ reply: string; usage: Usage; ms: number; firstTokenMs: number | null }> {
    const client = await sdk()
    const started = Date.now()
    let first: number | null = null
    const stream = client.beta.messages.stream({
      model: ask.model,
      max_tokens: ask.maxTokens,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      thinking: { type: 'adaptive' },
      output_config: { effort: ask.effort as 'low' | 'medium' | 'high' },
      cache_control: { type: 'ephemeral' },
      system: ask.system,
      messages,
    })
    stream.on('text', () => {
      if (first === null) first = Date.now() - started
    })
    const message = await stream.finalMessage()
    if (message.stop_reason === 'refusal') throw new Error('Claude declined to answer.')
    if (message.stop_reason === 'max_tokens') throw new Error('The answer ran past the token limit.')
    messages.push({ role: 'assistant', content: message.content })
    const reply = message.content.flatMap((b) => (b.type === 'text' ? [b.text] : [])).join('')
    const u = message.usage
    return { reply, usage: { input: u.input_tokens, output: u.output_tokens, cacheRead: u.cache_read_input_tokens ?? 0, cacheWrite: u.cache_creation_input_tokens ?? 0 }, ms: Date.now() - started, firstTokenMs: first }
  }
  const metricsOf = (ask: Ask, r: { usage: Usage; ms: number; firstTokenMs: number | null }, fixRounds: number): CallMetrics => ({ model: ask.model, effort: ask.effort, ...r.usage, usd: usd(ask.model, r.usage), ms: r.ms, firstTokenMs: r.firstTokenMs, fixRounds, estimated: false })
  return {
    name: 'api',
    write: async (ask) => {
      const messages: Anthropic.Beta.BetaMessageParam[] = [{ role: 'user', content: ask.prompt }]
      const first = await call(ask, messages)
      return {
        kind: 'reply',
        reply: first.reply,
        metrics: metricsOf(ask, first, 0),
        fix: async (message) => {
          messages.push({ role: 'user', content: message })
          const again = await call(ask, messages)
          return { reply: again.reply, metrics: metricsOf(ask, again, 1) }
        },
      }
    },
  }
}

/** Adds a fix round's cost to the first call's. */
export function addMetrics(a: CallMetrics, b: CallMetrics): CallMetrics {
  const sum = (x: number | null, y: number | null) => (x === null || y === null ? null : Math.round((x + y) * 10000) / 10000)
  return { ...a, input: a.input + b.input, output: a.output + b.output, cacheRead: a.cacheRead + b.cacheRead, cacheWrite: a.cacheWrite + b.cacheWrite, usd: sum(a.usd, b.usd), ms: sum(a.ms, b.ms), fixRounds: a.fixRounds + b.fixRounds }
}
