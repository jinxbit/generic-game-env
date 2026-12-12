// How the table's chronicle calls Claude, step by step (Lior, 12 Dec 2026:
// "setting the model configuration for each LLM step, in the game and in the
// lab"). Each kind of request (the Frame and Tell of the annals, critiques,
// sources, chapters, the wiki, podcasts, stories...) can run on its own
// model, effort and reply budget, and go through the Message Batches API
// (half the price, the reply minutes later). Left out, a step runs as its
// request builder in chronicleAI.ts says, on the deployment's default model.
//
// The settings are the table's, kept in the game (CHRONICLE_SETTINGS
// `claude`, so every player's requests run alike and an export carries
// them), and applied to each request just before it is sent
// (`withClaudeSettings`, called by the view). The server checks the model
// against what the deployment allows (supabase/functions/_shared/claude.ts).
// Narrative only: nothing here changes what a move does.

import type { ChronicleAIEffort } from '@game-platform/sdk'
import type { ClaudeStepSettings } from './types.ts'

/** The steps of the chronicle that call Claude: the request kinds of chronicleAI.ts, in the order a player meets them. */
export const CLAUDE_STEPS = [
  { kind: 'frame', label: 'Frame (each empire’s recall and motives, before the annals)' },
  { kind: 'annals', label: 'Tell (the annals)' },
  { kind: 'arcs', label: 'Arcs of the annals' },
  { kind: 'critique', label: 'Critique of a subject’s annals' },
  { kind: 'sources', label: 'Sources found about a subject' },
  { kind: 'question', label: 'A player’s question to the annals' },
  { kind: 'ask', label: 'Ask the chronicler' },
  { kind: 'chapter', label: 'Chapters and “Tell it as one story”' },
  { kind: 'retell', label: 'Retellings' },
  { kind: 'article', label: 'Wiki articles' },
  { kind: 'podcast', label: 'Podcast episodes' },
  { kind: 'shortStory', label: 'Short stories' },
] as const

export type ClaudeStepKind = (typeof CLAUDE_STEPS)[number]['kind']

export const CLAUDE_EFFORTS: readonly ChronicleAIEffort[] = ['low', 'medium', 'high', 'xhigh', 'max']

/** The models offered; the deployment may allow fewer (CHRONICLE_MODELS), and refuses a request for any other. */
export const CLAUDE_MODELS = ['claude-opus-5-5', 'claude-sonnet-5-5', 'claude-haiku-5-5', 'claude-fable-5-2']

export const MIN_MAX_TOKENS = 1000
export const MAX_MAX_TOKENS = 128000

/** One step's settings, cleaned: what is not a valid setting is dropped; null when nothing is left. */
export function cleanStepSettings(s: unknown): ClaudeStepSettings | null {
  if (!s || typeof s !== 'object') return null
  const x = s as Record<string, unknown>
  const out: ClaudeStepSettings = {}
  if (typeof x.model === 'string' && /^claude-[a-z0-9.-]{1,48}$/.test(x.model)) out.model = x.model
  if (CLAUDE_EFFORTS.includes(x.effort as ChronicleAIEffort)) out.effort = x.effort as ChronicleAIEffort
  if (typeof x.maxTokens === 'number' && Number.isInteger(x.maxTokens) && x.maxTokens >= MIN_MAX_TOKENS && x.maxTokens <= MAX_MAX_TOKENS) out.maxTokens = x.maxTokens
  if (x.batch === true) out.batch = true
  return Object.keys(out).length ? out : null
}

/** A whole settings map, cleaned: known steps only, empty ones dropped. */
export function cleanClaudeSettings(settings: unknown): Partial<Record<ClaudeStepKind, ClaudeStepSettings>> {
  const out: Partial<Record<ClaudeStepKind, ClaudeStepSettings>> = {}
  if (!settings || typeof settings !== 'object') return out
  for (const { kind } of CLAUDE_STEPS) {
    const s = cleanStepSettings((settings as Record<string, unknown>)[kind])
    if (s) out[kind] = s
  }
  return out
}

/** A request as the table's settings for its kind say to send it. */
export function withClaudeSettings<R extends { kind: string; effort?: ChronicleAIEffort; maxTokens?: number; model?: string; batch?: boolean }>(settings: Partial<Record<string, ClaudeStepSettings>> | undefined, request: R): R {
  const s = settings?.[request.kind]
  if (!s) return request
  return { ...request, ...(s.model ? { model: s.model } : {}), ...(s.effort ? { effort: s.effort } : {}), ...(s.maxTokens ? { maxTokens: s.maxTokens } : {}), ...(s.batch ? { batch: true } : {}) }
}

/** The settings as one line, for the log and the settings' summary. */
export function claudeSettingsText(settings: Partial<Record<string, ClaudeStepSettings>> | undefined): string {
  const parts = CLAUDE_STEPS.flatMap(({ kind }) => {
    const s = settings?.[kind]
    if (!s) return []
    const bits = [s.model?.replace(/^claude-/, ''), s.effort && `${s.effort} effort`, s.maxTokens && `${s.maxTokens} tokens`, s.batch && 'batch'].filter(Boolean)
    return [`${kind}: ${bits.join(', ')}`]
  })
  return parts.length ? parts.join('; ') : 'every step as the game sets it'
}
