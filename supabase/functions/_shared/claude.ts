// One call to Claude for the chronicle functions (write-chronicle,
// chronicle-assist): streamed, so a long chapter can't hit an HTTP timeout,
// with adaptive thinking and the server-side refusal fallback. The key is the
// `ANTHROPIC_API_KEY` secret; `CHRONICLE_MODEL` overrides the model.
import Anthropic from 'npm:@anthropic-ai/sdk@1.17.0'

export type ClaudeMessage = Anthropic.Beta.BetaMessageParam
export type Effort = 'low' | 'medium' | 'high' | 'xhigh' | 'max'

export const CHRONICLE_MODEL = Deno.env.get('CHRONICLE_MODEL') || 'claude-opus-5-5'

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
export async function askClaude(apiKey: string, params: { system: string; messages: ClaudeMessage[]; effort: Effort; maxTokens: number; usage: ClaudeUsage }): Promise<string> {
  const client = new Anthropic({ apiKey })
  const message = await client.beta.messages
    .stream({
      model: CHRONICLE_MODEL,
      max_tokens: params.maxTokens,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      thinking: { type: 'adaptive' },
      output_config: { effort: params.effort },
      // The instructions and the brief are cached between a first answer and a follow-up.
      cache_control: { type: 'ephemeral' },
      system: params.system,
      messages: params.messages,
    })
    .finalMessage()
  params.usage.input += message.usage.input_tokens
  params.usage.output += message.usage.output_tokens
  params.usage.cacheRead += message.usage.cache_read_input_tokens ?? 0
  params.usage.cacheWrite += message.usage.cache_creation_input_tokens ?? 0
  if (message.stop_reason === 'refusal') throw new Error('Claude declined to answer.')
  if (message.stop_reason === 'max_tokens') throw new Error('The answer ran past the token limit.')
  params.messages.push({ role: 'assistant', content: message.content })
  return message.content.flatMap((block) => (block.type === 'text' ? [block.text] : [])).join('')
}
