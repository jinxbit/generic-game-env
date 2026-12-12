// Claude for the chronicle functions (chronicle-ai): a live call, streamed so
// a long chapter can't hit an HTTP timeout, with adaptive thinking and, where
// the model takes it, the server-side refusal fallback; or the same request
// as a one-request batch through the Message Batches API (half the price,
// the reply minutes later; no fallback, which batches don't take). The key is
// the `ANTHROPIC_API_KEY` secret. `CHRONICLE_MODEL` is the default model; a
// request may name another of `CHRONICLE_MODELS` (comma-separated; by
// default the default model, Opus 5.5, Sonnet 5.5, Haiku 5.5 and Fable 5.2),
// so a game can run each step on its own model (Lior, 12 Dec 2026).
import Anthropic from 'npm:@anthropic-ai/sdk@1.17.0'

export type ClaudeMessage = Anthropic.Beta.BetaMessageParam
export type Effort = 'low' | 'medium' | 'high' | 'xhigh' | 'max'
export const EFFORTS: readonly Effort[] = ['low', 'medium', 'high', 'xhigh', 'max']

export const CHRONICLE_MODEL = Deno.env.get('CHRONICLE_MODEL') || 'claude-opus-5-5'

/** The models a request may name. */
export const CHRONICLE_MODELS: readonly string[] = (Deno.env.get('CHRONICLE_MODELS') || 'claude-opus-5-5,claude-sonnet-5-5,claude-haiku-5-5,claude-fable-5-2')
  .split(',')
  .map((m) => m.trim())
  .filter(Boolean)
  .concat(CHRONICLE_MODEL)

/** The model to use for a request that asked for `requested`: the default when it named none, null when it named one the deployment doesn't allow. */
export function chronicleModel(requested: unknown): string | null {
  if (requested === undefined || requested === null || requested === '') return CHRONICLE_MODEL
  return typeof requested === 'string' && CHRONICLE_MODELS.includes(requested) ? requested : null
}

/** Models that take the server-side refusal fallback (`fallbacks: 'default'`). */
export const takesFallback = (model: string) => /^claude-(opus-5|sonnet-5-5|fable-5|mythos-5)/.test(model)

/** What one request to Claude is: the same whether it goes live or as a batch. */
export interface ClaudeRequest {
  system: string
  messages: ClaudeMessage[]
  model: string
  effort: Effort
  maxTokens: number
}

/** The Messages API parameters for a request (no fallback: the live call adds it). */
function paramsOf(r: ClaudeRequest) {
  return {
    model: r.model,
    max_tokens: r.maxTokens,
    thinking: { type: 'adaptive' as const },
    output_config: { effort: r.effort },
    // The instructions and the brief are cached between a first answer and a follow-up.
    cache_control: { type: 'ephemeral' as const },
    // The system prompt is the same for every call of a kind: cached on its own.
    system: r.system ? [{ type: 'text' as const, text: r.system, cache_control: { type: 'ephemeral' as const } }] : undefined,
    messages: r.messages,
  }
}

/**
 * Where a prompt's fixed part ends (ChronicleAIRequest.prompt): the text before
 * each mark is sent as its own block, cached, so calls that share the fixed
 * instructions read them from the cache. At most two marks count (with the
 * system prompt and the conversation's own breakpoint, the API's four); a
 * prompt without one is one block, as before.
 */
export const PROMPT_CACHE_MARK = '<!-- cache -->\n\n'

/** A prompt as the user turn's content: one cached block per marked part, then the rest. */
export function promptContent(prompt: string): string | Anthropic.Beta.BetaTextBlockParam[] {
  const parts = prompt.split(PROMPT_CACHE_MARK)
  if (parts.length === 1) return prompt
  const head = parts.slice(0, 3)
  const tail = parts.slice(3).join('')
  return [...head.slice(0, -1).map((text) => ({ type: 'text' as const, text, cache_control: { type: 'ephemeral' as const } })), { type: 'text' as const, text: head.at(-1)! + tail }].filter((b) => b.text.length)
}

/** The API key, or null when the deployment has none (the chronicle functions are then off). */
export function anthropicKey(): string | null {
  return Deno.env.get('ANTHROPIC_API_KEY') || null
}

export interface ClaudeUsage {
  input: number
  output: number
  cacheRead: number
  cacheWrite: number
}

export function emptyUsage(): ClaudeUsage {
  return { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 }
}

/**
 * Sends `messages` and returns the reply's text. Appends Claude's turn to
 * `messages` (so a follow-up can be asked in the same conversation) and adds
 * its tokens to `usage`. Throws on a refusal or a reply cut off by the limit.
 */
export async function askClaude(apiKey: string, params: ClaudeRequest & { usage: ClaudeUsage }): Promise<string> {
  const client = new Anthropic({ apiKey })
  const message = await client.beta.messages
    .stream({
      ...paramsOf(params),
      ...(takesFallback(params.model) ? { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' as const } : {}),
    })
    .finalMessage()
  return replyOf(message, params.messages, params.usage)
}

/** Adds a reply's tokens to `usage`, checks the reply, appends Claude's turn to `messages` and returns its text. */
export function replyOf(message: { stop_reason: string | null; usage: Anthropic.Usage | Anthropic.Beta.BetaUsage; content: unknown[] }, messages: ClaudeMessage[], usage: ClaudeUsage): string {
  usage.input += message.usage.input_tokens
  usage.output += message.usage.output_tokens
  usage.cacheRead += message.usage.cache_read_input_tokens ?? 0
  usage.cacheWrite += message.usage.cache_creation_input_tokens ?? 0
  if (message.stop_reason === 'refusal') throw new Error('Claude declined to answer.')
  if (message.stop_reason === 'max_tokens') throw new Error('The answer ran past the token limit.')
  messages.push({ role: 'assistant', content: message.content as Anthropic.Beta.BetaContentBlock[] })
  return (message.content as { type: string; text?: string }[]).flatMap((block) => (block.type === 'text' ? [block.text ?? ''] : [])).join('')
}

/** Sends a request as a one-request batch; its id back. */
export async function submitBatch(apiKey: string, request: ClaudeRequest): Promise<string> {
  const client = new Anthropic({ apiKey })
  const batch = await client.messages.batches.create({ requests: [{ custom_id: 'ask', params: paramsOf(request) as unknown as Anthropic.Messages.MessageCreateParamsNonStreaming }] })
  return batch.id
}

/** Where a batch is: still processing, or ended with Claude's message or why there is none. */
export type BatchState = { state: 'processing' } | { state: 'ended'; message: Anthropic.Message } | { state: 'ended'; error: string }

export async function batchState(apiKey: string, batchId: string): Promise<BatchState> {
  const client = new Anthropic({ apiKey })
  const batch = await client.messages.batches.retrieve(batchId)
  if (batch.processing_status !== 'ended') return { state: 'processing' }
  for await (const r of await client.messages.batches.results(batchId)) {
    if (r.custom_id !== 'ask') continue
    if (r.result.type === 'succeeded') return { state: 'ended', message: r.result.message }
    return { state: 'ended', error: r.result.type === 'errored' ? r.result.error.error.message : `The batch was ${r.result.type}.` }
  }
  return { state: 'ended', error: 'The batch ended with no result.' }
}
