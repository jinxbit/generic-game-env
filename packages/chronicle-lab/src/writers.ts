// Who writes a stage's reply. One interface (a brief in, a reply and its
// cost out), so a later backend service can add its own writer without
// touching the stages:
// - `api`: Claude through the API, called the way the game's chronicle-ai
//   Edge Function calls it (supabase/functions/_shared/claude.ts: streamed,
//   adaptive thinking, the stage's effort, server-side refusal fallback, the
//   brief cached for a fix round), so what the lab measures is what the game
//   pays. Needs ANTHROPIC_API_KEY. A prompt can mark where its fixed parts
//   end (CACHE_MARK, up to two): the writer sends each part as its own
//   block, the system prompt and every part before a mark marked for
//   caching, so later calls that share them read them from the cache (the
//   frame and tell briefs, and the judge's two orders, do).
//   `contentOf` says what is sent.
// - `manual`: writes the brief and waits. Paste the reply into the step's
//   reply.md (from Claude Code or a claude.ai chat) and resume the run.
// - `replay`: reuses the reply the same step kept in an earlier run (its
//   fixed reply when it had a fix round), so a change to a parser or a
//   check is re-tested at no cost.
// Any of them can be wrapped by `reuseWriter`: a step whose prompt is the
// same as in an earlier run gets that run's reply back; the first step whose
// prompt changed, and every later one that changed too, goes to the wrapped
// writer (a rerun on new code: Lior, 10 Dec 2026, "when creating a different
// log, the rest of the results should be different").
import type Anthropic from '@anthropic-ai/sdk'
import { CACHE_MARK } from '@game-platform/seven-ages/lab'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { basename, dirname, join } from 'node:path'
import { hashOf } from './game.ts'
import { estimateTokens, usd, type CallMetrics, type Usage } from './metrics.ts'

export type WriterName = 'api' | 'manual' | 'replay'

export interface Ask {
  system: string
  prompt: string
  effort: string
  maxTokens: number
  model: string
  /** The run's own API settings where they differ from the step's (run.ts): part of what makes a reply this step's. */
  settings?: string
}

/** What a reply answers: the prompt, and the run's own API settings when it has any (so a run made before them hashes as it did). */
export const askHash = (ask: Pick<Ask, 'system' | 'prompt' | 'settings'>) => hashOf(ask.system + '\n' + ask.prompt + (ask.settings ? `\n@${ask.settings}` : ''))

export type Answer = { kind: 'reply'; reply: string; metrics: CallMetrics; fix?: (message: string) => Promise<{ reply: string; metrics: CallMetrics }>; reusedFrom?: string } | { kind: 'waiting'; why: string }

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

/**
 * Where the run at `from` keeps the reply for `step` (`2-annals/turn-04/2-write`):
 * the same folder, else the step of the same name in that pass (the recipes
 * differ in their other steps), else, for the game recipe's `write`, the
 * pass folder itself (a run made before recipes).
 */
export function replyFile(from: string, step: string): string | null {
  const pass = dirname(step)
  const name = basename(step).replace(/^\d+-/, '')
  const candidates = [join(from, step, 'reply.md')]
  if (existsSync(join(from, pass))) for (const d of readdirSync(join(from, pass)).sort()) if (d.replace(/^\d+-/, '') === name) candidates.push(join(from, pass, d, 'reply.md'))
  if (name === 'write') candidates.push(join(from, pass, 'reply.md'))
  return candidates.find((f) => existsSync(f)) ?? null
}

/**
 * Reuses the reply of the run at `from` (its folder) for a step whose prompt
 * hashes the same as that run's (its step.json `inputHash`, or `briefHash`
 * in a run made before recipes); asks `then` otherwise. The reply reused is
 * the one that run kept (its fixed reply when it had one).
 */
export function reuseWriter(from: string, then: Writer): Writer {
  return {
    name: then.name,
    write: async (ask, step) => {
      const file = replyFile(from, step)
      if (file) {
        const dir = dirname(file)
        const record = JSON.parse(existsSync(join(dir, 'step.json')) ? readFileSync(join(dir, 'step.json'), 'utf8') : '{}') as { inputHash?: string; briefHash?: string }
        const hash = record.inputHash ?? record.briefHash
        if (hash && hash === askHash(ask)) {
          const reply = readFileSync(existsSync(join(dir, 'reply.fixed.md')) ? join(dir, 'reply.fixed.md') : file, 'utf8')
          return { kind: 'reply', reply, metrics: pasted(ask, reply), reusedFrom: basename(from) }
        }
      }
      return then.write(ask, step)
    },
  }
}

/** Replays the replies of the run at `from` (its folder), step by step. */
export function replayWriter(from: string): Writer {
  return {
    name: 'replay',
    write: async (ask, step) => {
      const file = replyFile(from, step)
      if (!file) return { kind: 'waiting', why: `The run being replayed has no reply for ${step}. Paste one into reply.md, then resume.` }
      // The reply that run kept: the fixed one when its first reply needed a fix round.
      const fixed = join(dirname(file), 'reply.fixed.md')
      const reply = readFileSync(existsSync(fixed) ? fixed : file, 'utf8')
      return { kind: 'reply', reply, metrics: pasted(ask, reply) }
    },
  }
}

/**
 * A prompt as the api writer sends it: split at its cache marks (removed),
 * every part before a mark ending in a cache breakpoint. Two marks count
 * (the system prompt's breakpoint and the request's automatic one take the
 * other two of the four allowed); later ones are only removed.
 */
export function contentOf(prompt: string): Anthropic.Beta.BetaTextBlockParam[] {
  const parts = prompt.split(CACHE_MARK)
  const head = parts.slice(0, 3)
  const tail = parts.slice(3).join('')
  return [...head.slice(0, -1).map((text) => ({ type: 'text' as const, text, cache_control: { type: 'ephemeral' as const } })), { type: 'text' as const, text: head.at(-1)! + tail }].filter((b) => b.text.length)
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
      // The system prompt is the first layer: always the same for a step, so marked too.
      system: ask.system ? [{ type: 'text', text: ask.system, cache_control: { type: 'ephemeral' } }] : undefined,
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
      const messages: Anthropic.Beta.BetaMessageParam[] = [{ role: 'user', content: contentOf(ask.prompt) }]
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
