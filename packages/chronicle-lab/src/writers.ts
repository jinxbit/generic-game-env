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
// - `batch`: the same request through the Message Batches API (Lior, 12 Dec
//   2026), at half the price; most batches end within minutes, all within
//   24 hours. The writer submits a one-request batch, notes its id in the
//   runs folder's `.batches/` (keyed by the request), and polls until it
//   ends; a run stopped while it waits finds the same batch again when it is
//   resumed, and never pays twice. A fix round goes as a batch too.
// - `manual`: writes the brief and waits. Paste the reply into the step's
//   reply.md (from Claude Code or a claude.ai chat) and resume the run.
// - `replay`: reuses the reply the same step kept in an earlier run (its
//   fixed reply when it had a fix round), so a change to a parser or a
//   check is re-tested at no cost.
// A reused or replayed reply brings its reasoning summary along (the fixed
// round's with a fixed reply), when the run it comes from kept one.
// Any of them can be wrapped by `reuseWriter`: a step whose prompt is the
// same as in an earlier run gets that run's reply back; the first step whose
// prompt changed, and every later one that changed too, goes to the wrapped
// writer (a rerun on new code: Lior, 10 Dec 2026, "when creating a different
// log, the rest of the results should be different").
import type Anthropic from '@anthropic-ai/sdk'
import { CACHE_MARK } from '@game-platform/seven-ages/lab'
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { basename, dirname, join } from 'node:path'
import { batchList, logBatch, notifyBatch } from './batchLog.ts'
import { hashOf } from './game.ts'
import { estimateTokens, usd, type CallMetrics, type Usage } from './metrics.ts'

export type WriterName = 'api' | 'manual' | 'replay' | 'batch'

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

/**
 * `thinking`: the summary of Claude's thinking for this reply, kept for
 * debugging only (thinking.md; e.g. to spot hindsight in Frame). It is never
 * fed into a later step (Lior, 11 Dec 2026): it is written about the task,
 * not in-world, and its format can change; a later step that needs the
 * reasoning gets an explicit output field instead. `thinkingFrom`: the run
 * a reused or replayed reply's `thinking` was copied from.
 */
export type Answer = { kind: 'reply'; reply: string; metrics: CallMetrics; thinking?: string; thinkingFrom?: string; fix?: (message: string) => Promise<{ reply: string; metrics: CallMetrics; thinking?: string }>; reusedFrom?: string } | { kind: 'waiting'; why: string }

export interface Writer {
  name: WriterName
  /**
   * `step` names the step (its folder under the run), for replay; `log` gets
   * what the writer has to say while it works (a batch waiting); `stopping`
   * says the run was asked to stop, which a batch being waited on heeds.
   */
  write(ask: Ask, step: string, log?: (line: string) => void, stopping?: () => boolean): Promise<Answer>
}

function pasted(ask: Ask, reply: string): CallMetrics {
  return { model: ask.model, effort: ask.effort, input: estimateTokens(ask.system + ask.prompt), output: estimateTokens(reply), cacheRead: 0, cacheWrite: 0, usd: null, ms: null, firstTokenMs: null, fixRounds: 0, estimated: true }
}

/**
 * Stops a run before its next ask once `stopping()` says so (Lior, 12 Dec
 * 2026: a Stop that lets the step under way finish): the step waits, as with
 * the manual writer, and resuming goes on from it.
 */
export function stoppable(writer: Writer, stopping: () => boolean): Writer {
  return { name: writer.name, write: (ask, step, log) => (stopping() ? Promise.resolve({ kind: 'waiting', why: 'Stopped from the page before this step. Resume to go on.' }) : writer.write(ask, step, log, stopping)) }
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
 * The reply a step of another run kept, from its reply.md at `file`: the
 * fixed one when its first reply needed a fix round, with the reasoning
 * summary of the same round when that run kept one.
 */
export function keptReply(file: string): { reply: string; thinking?: string } {
  const dir = dirname(file)
  const fixed = existsSync(join(dir, 'reply.fixed.md'))
  const reply = readFileSync(fixed ? join(dir, 'reply.fixed.md') : file, 'utf8')
  const thinking = join(dir, fixed ? 'thinking.fixed.md' : 'thinking.md')
  return { reply, ...(existsSync(thinking) ? { thinking: readFileSync(thinking, 'utf8') } : {}) }
}

/**
 * Reuses the reply of the run at `from` (its folder) for a step whose prompt
 * hashes the same as that run's (its step.json `inputHash`, or `briefHash`
 * in a run made before recipes); asks `then` otherwise. The reply reused is
 * the one that run kept (its fixed reply when it had one), with its reasoning.
 */
export function reuseWriter(from: string, then: Writer): Writer {
  return {
    name: then.name,
    write: async (ask, step, log, stopping) => {
      const file = replyFile(from, step)
      if (file) {
        const dir = dirname(file)
        const record = JSON.parse(existsSync(join(dir, 'step.json')) ? readFileSync(join(dir, 'step.json'), 'utf8') : '{}') as { inputHash?: string; briefHash?: string }
        const hash = record.inputHash ?? record.briefHash
        if (hash && hash === askHash(ask)) {
          const { reply, thinking } = keptReply(file)
          return { kind: 'reply', reply, metrics: pasted(ask, reply), reusedFrom: basename(from), ...(thinking ? { thinking, thinkingFrom: basename(from) } : {}) }
        }
      }
      return then.write(ask, step, log, stopping)
    },
  }
}

/** Replays the replies of the run at `from` (its folder), step by step, with their reasoning. */
export function replayWriter(from: string): Writer {
  return {
    name: 'replay',
    write: async (ask, step) => {
      const file = replyFile(from, step)
      if (!file) return { kind: 'waiting', why: `The run being replayed has no reply for ${step}. Paste one into reply.md, then resume.` }
      // The reply that run kept: the fixed one when its first reply needed a fix round.
      const { reply, thinking } = keptReply(file)
      return { kind: 'reply', reply, metrics: pasted(ask, reply), ...(thinking ? { thinking, thinkingFrom: basename(from) } : {}) }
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

/** Models that take the server-side refusal fallback (`fallbacks: 'default'`); others are asked without it. */
export const takesFallback = (model: string) => /^claude-(opus-5|sonnet-5-5|fable-5|mythos-5)/.test(model)

/** The request for an ask, as both the api and the batch writer send it: adaptive thinking, the step's effort, the brief cached. */
export function requestOf(ask: Ask, messages: Anthropic.Beta.BetaMessageParam[]) {
  return {
    model: ask.model,
    max_tokens: ask.maxTokens,
    // Summarized, so the lab can keep what Claude thought (thinking.md); billed the same as omitted.
    thinking: { type: 'adaptive' as const, display: 'summarized' as const },
    output_config: { effort: ask.effort as 'low' | 'medium' | 'high' | 'xhigh' | 'max' },
    cache_control: { type: 'ephemeral' as const },
    // The system prompt is the first layer: always the same for a step, so marked too.
    system: ask.system ? [{ type: 'text' as const, text: ask.system, cache_control: { type: 'ephemeral' as const } }] : undefined,
    messages,
  }
}

/** Loads the SDK on first use, so manual and replay runs work without it installed, and a missing install says what to do. */
function sdkLoader(apiKey: string | undefined, writer: string): () => Promise<Anthropic> {
  if (!apiKey) throw new Error(`The ${writer} writer needs ANTHROPIC_API_KEY (in .env.local at the repo root, or the environment).`)
  let loaded: Promise<Anthropic> | null = null
  return () =>
    (loaded ??= import('@anthropic-ai/sdk').then(
      (m) => new m.default({ apiKey }),
      () => {
        throw new Error(`The ${writer} writer needs the Anthropic SDK: run \`npm install\` at the repo root, then try again.`)
      },
    ))
}

type Call = { reply: string; thinking: string; usage: Usage; ms: number; firstTokenMs: number | null }
type Caller = (ask: Ask, messages: Anthropic.Beta.BetaMessageParam[], log: (line: string) => void, stopping: () => boolean, step: string) => Promise<Call>

/** A batch left waiting because the run was stopped: the step waits, and a resume picks the batch up again (batch) or asks now and drops it (api). */
class StoppedWaiting extends Error {}

/** A writer from one way of calling Claude: the first reply, and a fix round in the same conversation. */
function claudeWriter(name: 'api' | 'batch', call: Caller): Writer {
  const metricsOf = (ask: Ask, r: Call, fixRounds: number): CallMetrics => ({ model: ask.model, effort: ask.effort, ...r.usage, usd: usd(ask.model, r.usage, name === 'batch'), ms: r.ms, firstTokenMs: r.firstTokenMs, fixRounds, estimated: false, ...(name === 'batch' ? { batch: true } : {}) })
  return {
    name,
    write: async (ask, step, log = () => {}, stopping = () => false) => {
      const messages: Anthropic.Beta.BetaMessageParam[] = [{ role: 'user', content: contentOf(ask.prompt) }]
      let first: Call
      try {
        first = await call(ask, messages, log, stopping, step)
      } catch (e) {
        if (e instanceof StoppedWaiting) return { kind: 'waiting', why: e.message }
        throw e
      }
      return {
        kind: 'reply',
        reply: first.reply,
        metrics: metricsOf(ask, first, 0),
        ...(first.thinking ? { thinking: first.thinking } : {}),
        fix: async (message) => {
          // The fix round replays this step's own conversation, thinking blocks included, as the API asks; nothing of it reaches another step.
          messages.push({ role: 'user', content: message })
          const again = await call(ask, messages, log, () => false, `${step} (fix round)`)
          return { reply: again.reply, metrics: metricsOf(ask, again, 1), ...(again.thinking ? { thinking: again.thinking } : {}) }
        },
      }
    },
  }
}

/** The reply's text and thinking summary, after checking it wasn't refused or cut off; Claude's turn is added to `messages` for a fix round. */
function replyOf(message: { stop_reason: string | null; content: Anthropic.Beta.BetaContentBlock[] | Anthropic.ContentBlock[] }, messages: Anthropic.Beta.BetaMessageParam[]): { reply: string; thinking: string } {
  if (message.stop_reason === 'refusal') throw new Error('Claude declined to answer.')
  if (message.stop_reason === 'max_tokens') throw new Error('The answer ran past the token limit.')
  messages.push({ role: 'assistant', content: message.content as Anthropic.Beta.BetaContentBlock[] })
  const blocks = message.content as { type: string; text?: string; thinking?: string }[]
  return { reply: blocks.flatMap((b) => (b.type === 'text' ? [b.text ?? ''] : [])).join(''), thinking: blocks.flatMap((b) => (b.type === 'thinking' && b.thinking ? [b.thinking] : [])).join('\n\n') }
}

const usageOf = (u: Anthropic.Usage | Anthropic.Beta.BetaUsage): Usage => ({ input: u.input_tokens, output: u.output_tokens, cacheRead: u.cache_read_input_tokens ?? 0, cacheWrite: u.cache_creation_input_tokens ?? 0 })

/** Where the batch writer notes the batch it waits on for a request: `.batches/<request hash>.json`. */
const pendingFile = (dir: string, params: unknown) => join(dir, `${hashOf(JSON.stringify(params))}.json`)

/**
 * The api writer. `batches`: the batch writer's folder; a request answered
 * here that a batch was still sent for (a run stopped while waiting on its
 * batch, resumed with the api writer: Lior, 12 Dec 2026) drops that batch:
 * its note is removed, so no later resume picks it up, and it is cancelled —
 * unless a batch writer in this lab is polling it right now (`waitedOn`).
 */
/**
 * Notes (pendingFile paths) a batch writer in this process is polling right
 * now. A direct answer to an identical request (a fork or rerun of a run
 * that is still waiting) must not drop or cancel a batch that job waits on.
 */
const waitedOn = new Set<string>()

export function apiWriter(apiKey: string | undefined = process.env.ANTHROPIC_API_KEY, options: { batches?: string; concurrency?: number } = {}): Writer {
  const sdk = sdkLoader(apiKey, 'api')
  // Steps a run asks at once (parallel.ts) go out at most this many at a time.
  const slot = limiter(options.concurrency ?? API_CONCURRENCY)
  return claudeWriter('api', (ask, messages, log, _stopping, step) => slot(async () => {
    const pending = options.batches ? pendingFile(options.batches, requestOf(ask, messages)) : null
    const client = await sdk()
    const started = Date.now()
    let first: number | null = null
    const stream = client.beta.messages.stream({
      ...requestOf(ask, messages),
      ...(takesFallback(ask.model) ? { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' as const } : {}),
    })
    stream.on('text', () => {
      if (first === null) first = Date.now() - started
    })
    const message = await stream.finalMessage()
    const answer = { ...replyOf(message, messages), usage: usageOf(message.usage), ms: Date.now() - started, firstTokenMs: first }
    if (pending && waitedOn.has(pending)) {
      log('Answered directly; the batch sent for this request stays, since another job is still waiting on it.')
    } else if (pending && existsSync(pending)) {
      const { id, customId } = JSON.parse(readFileSync(pending, 'utf8')) as PendingBatch
      rmSync(pending, { force: true })
      logBatch(options.batches!, { id, ...(customId ? { custom: customId } : {}), event: 'dropped', step })
      log(`Answered directly: batch ${id}, sent for this step before, is dropped.`)
      // A batch that other steps still wait on stays: only this request's answer is dropped.
      if (!batchList(options.batches!).some((r) => r.id === id && r.status === 'waiting')) await client.messages.batches.cancel(id).catch(() => {})
    }
    return answer
  }))
}

/** How many direct API calls a run makes at once, at most. */
export const API_CONCURRENCY = 4

/** Runs at most `n` of the functions given to it at once, the others in the order they came. */
export function limiter(n: number): <T>(f: () => Promise<T>) => Promise<T> {
  let running = 0
  const waiting: (() => void)[] = []
  return async (f) => {
    if (running >= n) await new Promise<void>((r) => waiting.push(r))
    running++
    try {
      return await f()
    } finally {
      running--
      waiting.shift()?.()
    }
  }
}

/** A batch the writer is waiting on, as noted in `.batches/<request hash>.json`; `customId`: the request's in it (none: a one-request batch sent before batches held several, its request `ask`). */
interface PendingBatch { id: string; model: string; submittedAt: string; customId?: string }

/**
 * The batch writer. Requests asked at the same moment (the steps a run asks
 * at once: parallel.ts) go out together as one batch, each its own request
 * (`custom_id`: the request's hash), gathered for `gatherMs`; a request
 * alone goes as a batch of one. No fallback, which batches don't take. Each
 * waits, polling its batch every `pollMs` (a batch polled once for all its
 * requests), and takes its own result. `dir` notes each request's batch
 * while it is waited on, so a resumed run picks its batch up again instead
 * of sending the request twice.
 *
 * `run` and `label`: what the batches are sent for, for the batch log and
 * the ntfy notices (batchLog.ts); `notify`: how a notice is sent (tests).
 */
export function batchWriter(dir: string, options: { apiKey?: string; pollMs?: number; gatherMs?: number; run?: string; label?: string; notify?: typeof notifyBatch } = {}): Writer {
  const about = { ...(options.run ? { run: options.run } : {}), ...(options.label ? { label: options.label } : {}) }
  const notify = options.notify ?? notifyBatch
  const sdk = sdkLoader(options.apiKey ?? process.env.ANTHROPIC_API_KEY, 'batch')
  const pollMs = options.pollMs ?? Number(process.env.CHRONICLE_BATCH_POLL_MS || 30_000)
  const gatherMs = options.gatherMs ?? 300
  // The requests gathered for the next batch, by custom id (the same request asked twice is sent once).
  type Queued = { params: Anthropic.Messages.MessageCreateParamsNonStreaming; ask: Ask; step: string; file: string; sent: Promise<PendingBatch>; resolve: (p: PendingBatch) => void; reject: (e: unknown) => void }
  let queue = new Map<string, Queued>()
  let timer: ReturnType<typeof setTimeout> | null = null
  const flush = async () => {
    const q = [...queue.entries()]
    queue = new Map()
    timer = null
    try {
      const client = await sdk()
      const batch = await client.messages.batches.create({ requests: q.map(([custom_id, r]) => ({ custom_id, params: r.params })) })
      const submittedAt = new Date().toISOString()
      mkdirSync(dir, { recursive: true })
      for (const [customId, r] of q) {
        const pending: PendingBatch = { id: batch.id, model: r.ask.model, submittedAt, customId }
        writeFileSync(r.file, JSON.stringify(pending, null, 2) + '\n')
        logBatch(dir, { id: batch.id, custom: customId, event: 'sent', ...about, step: r.step, model: r.ask.model, effort: r.ask.effort, ...(q.length > 1 ? { together: q.length } : {}) })
        r.resolve(pending)
      }
    } catch (e) {
      for (const [, r] of q) r.reject(e)
    }
  }
  const send = (params: Queued['params'], ask: Ask, step: string, file: string): Promise<PendingBatch> => {
    const customId = hashOf(JSON.stringify(params))
    const queued = queue.get(customId)
    if (queued) return queued.sent
    let resolve!: Queued['resolve']
    let reject!: Queued['reject']
    const sent = new Promise<PendingBatch>((res, rej) => ((resolve = res), (reject = rej)))
    queue.set(customId, { params, ask, step, file, sent, resolve, reject })
    timer ??= setTimeout(() => void flush(), gatherMs)
    return sent
  }
  // One poll answers every request of a batch polled at the same moment; its results are read once.
  const polling = new Map<string, Promise<string>>()
  const statusOf = (client: Anthropic, id: string) => {
    let p = polling.get(id)
    if (!p) {
      p = client.messages.batches.retrieve(id).then((b) => b.processing_status as string)
      polling.set(id, p)
      void p.finally(() => setTimeout(() => polling.get(id) === p && polling.delete(id), Math.min(pollMs, 1000) / 2)).catch(() => {})
    }
    return p
  }
  const results = new Map<string, Promise<Map<string, Anthropic.Messages.MessageBatchResult>>>()
  const resultsOf = (client: Anthropic, id: string) => {
    let p = results.get(id)
    if (!p) {
      p = (async () => {
        const out = new Map<string, Anthropic.Messages.MessageBatchResult>()
        for await (const r of await client.messages.batches.results(id)) out.set(r.custom_id, r.result)
        return out
      })()
      results.set(id, p)
    }
    return p
  }
  return claudeWriter('batch', async (ask, messages, log, stopping, step) => {
    const client = await sdk()
    const started = Date.now()
    const params = requestOf(ask, messages) as unknown as Anthropic.Messages.MessageCreateParamsNonStreaming
    const file = pendingFile(dir, params)
    let pending = existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as PendingBatch) : null
    if (pending) {
      log(`Batch ${pending.id} (sent ${pending.submittedAt}) is this request: waiting for it again.`)
      logBatch(dir, { id: pending.id, ...(pending.customId ? { custom: pending.customId } : {}), event: 'resumed', ...about, step, model: ask.model, effort: ask.effort })
    } else {
      pending = await send(params, ask, step, file)
      const together = batchList(dir).filter((r) => r.id === pending!.id).length
      log(`Sent as batch ${pending.id}${together > 1 ? ` with ${together - 1} other step${together > 2 ? 's' : ''} asked at the same time` : ''}; checking every ${Math.round(pollMs / 1000)} s (most end within minutes, all within 24 hours).`)
    }
    const custom = pending.customId ?? 'ask'
    waitedOn.add(file)
    try {
      for (let polls = 1; ; polls++) {
        const status = await statusOf(client, pending.id)
        if (status === 'ended') break
        if (polls % 10 === 0) log(`Batch ${pending.id} still ${status} after ${Math.round((Date.now() - Date.parse(pending.submittedAt)) / 60_000)} min.`)
        // Stopped while waiting: the batch stays noted; resuming as batch waits for it again, resuming as api asks now and drops it.
        for (let waited = 0; waited < pollMs; waited += 1000) {
          if (stopping()) throw new StoppedWaiting(`Stopped while batch ${pending.id} was still ${status}. Resume as batch to wait for it again, or as api to ask now (the batch is then dropped).`)
          await new Promise((r) => setTimeout(r, Math.min(1000, pollMs - waited)))
        }
      }
    } finally {
      waitedOn.delete(file)
    }
    const result = (await resultsOf(client, pending.id)).get(custom) ?? null
    rmSync(file, { force: true })
    const waitedMs = Date.now() - Math.min(started, Date.parse(pending.submittedAt))
    const used = result?.type === 'succeeded' ? usageOf(result.message.usage) : null
    const ended = { id: pending.id, ...(pending.customId ? { custom: pending.customId } : {}), ...about, step, model: ask.model, effort: ask.effort, result: result?.type ?? 'missing', ms: waitedMs, ...(used ? { usd: usd(ask.model, used, true), input: used.input + used.cacheRead + used.cacheWrite, output: used.output } : {}), ...(result?.type === 'errored' ? { error: result.error.error.message } : {}) }
    // A result already seen by "Check now" was notified then.
    const seen = Boolean(batchList(dir).find((r) => r.id === pending.id && (r.custom ?? 'ask') === custom)?.endedAt)
    logBatch(dir, { event: 'ended', ...ended })
    if (!seen) void notify(ended)
    if (!result) throw new Error(`Batch ${pending.id} ended with no result for this step.`)
    if (result.type === 'errored') throw new Error(`Batch ${pending.id}: ${result.error.error.message}`)
    if (result.type !== 'succeeded') throw new Error(`Batch ${pending.id} was ${result.type}; resume the run to send it again.`)
    return { ...replyOf(result.message, messages), usage: usageOf(result.message.usage), ms: Date.now() - Math.min(started, Date.parse(pending.submittedAt)), firstTokenMs: null }
  })
}

/** Adds a fix round's cost to the first call's. */
export function addMetrics(a: CallMetrics, b: CallMetrics): CallMetrics {
  const sum = (x: number | null, y: number | null) => (x === null || y === null ? null : Math.round((x + y) * 10000) / 10000)
  return { ...a, input: a.input + b.input, output: a.output + b.output, cacheRead: a.cacheRead + b.cacheRead, cacheWrite: a.cacheWrite + b.cacheWrite, usd: sum(a.usd, b.usd), ms: sum(a.ms, b.ms), fixRounds: a.fixRounds + b.fixRounds, ...(a.batch || b.batch ? { batch: true } : {}) }
}

/**
 * "Check now" on the Batches screen: the batches noted as waited on that no
 * run is polling (stopped, or the lab restarted) are asked for their status;
 * one that has ended gets its end in the log (and a notice), but its note
 * stays and its reply is not kept: a resume of its run picks the reply up.
 * A batch the API can't answer about (gone after its retention, another
 * key's) is counted in `failed` and skipped, so it can't stop the others
 * from being checked on every later press.
 */
export async function checkBatches(dir: string, apiKey: string | undefined = process.env.ANTHROPIC_API_KEY, notify: typeof notifyBatch = notifyBatch): Promise<{ checked: number; ended: number; failed?: { id: string; error: string }[] }> {
  const waiting = batchList(dir).filter((r) => r.status === 'waiting')
  if (!waiting.length) return { checked: 0, ended: 0 }
  const client = await sdkLoader(apiKey, 'batch')()
  let ended = 0
  // A batch of several requests is asked about once; each request's result is its own row.
  const batches = new Map<string, Promise<Map<string, Anthropic.Messages.MessageBatchResult> | null>>()
  const failed: { id: string; error: string }[] = []
  const resultsOf = (id: string) => {
    let p = batches.get(id)
    if (!p) {
      p = (async () => {
        const batch = await client.messages.batches.retrieve(id)
        if (batch.processing_status !== 'ended') return null
        const out = new Map<string, Anthropic.Messages.MessageBatchResult>()
        for await (const r of await client.messages.batches.results(id)) out.set(r.custom_id, r.result)
        out.set('@ended', { type: 'expired', ended_at: batch.ended_at } as unknown as Anthropic.Messages.MessageBatchResult)
        return out
      })().catch((e: unknown) => {
        failed.push({ id, error: e instanceof Error ? e.message : String(e) })
        return null
      })
      batches.set(id, p)
    }
    return p
  }
  for (const row of waiting) {
    const all = await resultsOf(row.id)
    if (!all) continue
    const batch = { ended_at: (all.get('@ended') as unknown as { ended_at?: string }).ended_at }
    const result = all.get(row.custom ?? 'ask') ?? null
    const used = result?.type === 'succeeded' ? usageOf(result.message.usage) : null
    const at = batch.ended_at ? Date.parse(batch.ended_at) : Date.now()
    const e = { id: row.id, ...(row.custom ? { custom: row.custom } : {}), ...(row.run ? { run: row.run } : {}), ...(row.label ? { label: row.label } : {}), ...(row.step ? { step: row.step } : {}), ...(row.model ? { model: row.model } : {}), result: result?.type ?? 'missing', ...(row.sentAt ? { ms: at - Date.parse(row.sentAt) } : {}), ...(used && row.model ? { usd: usd(row.model, used, true), input: used.input + used.cacheRead + used.cacheWrite, output: used.output } : {}), ...(result?.type === 'errored' ? { error: result.error.error.message } : {}) }
    logBatch(dir, { event: 'ended', ...e })
    void notify(e)
    ended++
  }
  return { checked: waiting.length, ended, ...(failed.length ? { failed } : {}) }
}
