// Ask Claude which model fits a brief (Lior, 12 Dec 2026: "a way to ask
// Claude's opinion about a brief which model is best fitting to handle it;
// as always, allow copying the prompt and running it directly via the api").
//
// The advice is built from one llm step's files: its brief (the edited one
// when there is one), its system prompt, what it was last run with and what
// that cost, and the reply it got. The page copies the prompt (to ask in a
// chat, then paste the answer) or sends it through the API; either way the
// answer is kept beside the step as model-advice.md, which nothing in a run
// reads, so asking never makes a step stale. Asked through the API (or a
// batch), Claude's reasoning summary is kept beside it as
// model-advice.thinking.md and shown under the advice, like a step's reply.
import { existsSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { EFFORTS, MODELS, apiSettingText, type StepApi } from './commands.ts'
import { DEFAULT_MODEL } from './env.ts'
import { estimateTokens, PRICES, type CallMetrics } from './metrics.ts'
import { GAME_RECIPE } from './recipe.ts'
import { readJson, readText, runConfig, writeText } from './store.ts'

export const ADVICE_FILE = 'model-advice.md'
export const ADVICE_THINKING_FILE = 'model-advice.thinking.md'

/** Keeps an answer asked through the API in the step folder `sdir`, with its reasoning summary (or none: an older one goes). */
export function keepAdvice(sdir: string, reply: string, thinking?: string) {
  writeText(join(sdir, ADVICE_FILE), reply)
  if (thinking) writeText(join(sdir, ADVICE_THINKING_FILE), thinking)
  else rmSync(join(sdir, ADVICE_THINKING_FILE), { force: true })
}

/** How the advice is asked for through the API: a short judgement, not a long piece of writing. */
export const ADVICE_SETTINGS = { model: DEFAULT_MODEL, effort: 'medium', maxTokens: 8000 } as const

/** The longest reply shown to the adviser, in characters (the rest is cut, and it is told so). */
const REPLY_CHARS = 40_000

export const ADVICE_SYSTEM = `You advise on which Claude model, effort and reply budget should handle one prompt in a pipeline that writes the chronicle of a board game (dated annals, the sources about them, stories): an llm step that is run once per turn of each game, so its cost adds up.

Judge the task the prompt sets, not its subject: how much reasoning it needs (keeping many facts consistent, inferring causes, following a long set of rules, a strict output format that a parser checks), how much writing quality matters, how long the input and the reply are. Weigh what a weaker choice would likely get wrong against what it saves. Say plainly when the step as last run is already the right choice, and when a cheaper one would likely do as well. Base your view on the prompt and the reply you are shown; do not invent facts about the models beyond what you are told and what you know.

Answer in Markdown, briefly: your recommendation and why (a few sentences), what to watch for when trying it, and a runner-up if the choice is close. End with exactly one fenced \`json\` block: {"model": "<model id>", "effort": "<${EFFORTS.join(' | ')}>", "maxTokens": <number>, "why": "<one sentence>"}.`

export interface AdviceInput {
  /** The step's key for the run's API settings (`game/write`, `judge`). */
  key: string
  brief: string
  system: string
  /** The step's reply, when it has one. */
  reply?: string | null
  /** What it was last run with, and what that cost. */
  metrics?: CallMetrics | null
  /** Whether the brief shown is an edited one. */
  edited?: boolean
}

const price = (m: string) => {
  const p = PRICES[m]
  return p ? `$${p.input} in / $${p.output} out per million tokens${p.long ? ` ($${p.long.input} / $${p.long.output} for a prompt over ${p.long.over / 1000}K tokens)` : ''}` : 'price not known to the lab'
}

/** The user prompt for the adviser. */
export function advicePrompt(input: AdviceInput): string {
  const m = input.metrics
  const reply = input.reply?.trim()
  const lines = [
    `# The step`,
    ``,
    `\`${input.key}\` (an llm step of the chronicle pipeline).`,
    ``,
    `## The models it can run on`,
    ``,
    ...MODELS.map((id) => `- \`${id}\`: ${price(id)}${id === DEFAULT_MODEL ? ' (what the game uses by default)' : ''}`),
    ``,
    `Efforts: ${EFFORTS.join(', ')} (more effort: more thinking, more output tokens, slower). Thinking is adaptive and counts against the reply budget (max tokens). A run can also go through the Message Batches API at half price, slower.`,
    ``,
    `## As it last ran`,
    ``,
    m
      ? `${m.model}, effort ${m.effort}: ${m.input + m.cacheRead + m.cacheWrite} tokens in, ${m.output} out${m.usd != null ? `, $${m.usd.toFixed(4)}` : ''}${m.ms != null ? `, ${Math.round(m.ms / 1000)} s` : ''}${m.fixRounds ? `, after ${m.fixRounds} fix round(s): its first reply could not be kept` : ''}${m.estimated ? ' (tokens estimated: the reply was pasted by hand)' : ''}.`
      : `Not run yet: about ${estimateTokens(input.system + input.brief)} tokens in.`,
    ``,
    `# Its system prompt`,
    ``,
    '````',
    input.system || '(none)',
    '````',
    ``,
    `# Its prompt${input.edited ? ' (edited by hand)' : ''}`,
    ``,
    '````',
    input.brief,
    '````',
    ``,
    `# The reply it got`,
    ``,
    ...(reply
      ? ['````', reply.length > REPLY_CHARS ? `${reply.slice(0, REPLY_CHARS)}\n…(cut: ${reply.length - REPLY_CHARS} more characters)` : reply, '````']
      : ['(none yet)']),
    ``,
    `Which model, effort and reply budget should this step run with?`,
  ]
  return lines.join('\n')
}

/** The settings the advice ends with (its json block), or null when it has none that read. */
export function parseAdvice(text: string): (StepApi & { why?: string }) | null {
  const blocks = [...text.matchAll(/```json\s*\n([\s\S]*?)```/g)]
  const last = blocks.at(-1)?.[1]
  if (!last) return null
  try {
    const j = JSON.parse(last) as { model?: unknown; effort?: unknown; maxTokens?: unknown; why?: unknown }
    const out: StepApi & { why?: string } = {}
    if (typeof j.model === 'string' && /^[\w.-]+$/.test(j.model)) out.model = j.model
    if (typeof j.effort === 'string' && (EFFORTS as readonly string[]).includes(j.effort)) out.effort = j.effort as StepApi['effort']
    if (typeof j.maxTokens === 'number' && j.maxTokens > 0) out.maxTokens = Math.round(j.maxTokens)
    if (typeof j.why === 'string') out.why = j.why
    return out.model || out.effort || out.maxTokens ? out : null
  } catch {
    return null
  }
}

/** A pass's record: pass.json, or step.json in a run made before recipes. */
type PassRecord = { recipe?: string; metrics?: CallMetrics | null; chain?: { name: string; folder: string; metrics?: CallMetrics | null }[] }

/**
 * Everything the page shows for one llm step's advice: the step's key in a
 * run's API settings (`<recipe>/<step>`, the recipe being the one its stage
 * ran), the prompt to copy, and the advice kept so far. `folder` is the
 * step's folder in the pass (`2-write`), empty for a run made before recipes.
 */
export function adviceView(runs: string, id: string, pass: string, folder: string): { key: string; system: string; prompt: string; tokens: number; advice: string | null; thinking: string | null; parsed: ReturnType<typeof parseAdvice>; setting: string | null } {
  const pdir = join(runs, id, pass)
  const sdir = folder ? join(pdir, folder) : pdir
  const override = join(sdir, 'brief.override.md')
  const edited = existsSync(override)
  const brief = edited ? readText(override) : readText(join(sdir, 'brief.md'))
  if (!brief) throw new Error('This step has no brief yet.')
  const record = readJson<PassRecord>(join(pdir, 'pass.json')) ?? readJson<PassRecord>(join(pdir, 'step.json'))
  const link = folder ? record?.chain?.find((c) => c.folder === folder) : undefined
  const config = runConfig(runs, id)
  const stage = pass.split('/')[0]
  const recipe = stage === '4-formats' ? record?.recipe : stage === '2-relations' ? config.relations : stage === '3-sources' ? config.sources : config.recipe
  const key = `${recipe ?? GAME_RECIPE}/${link?.name ?? (folder.replace(/^\d+-/, '') || 'write')}`
  const metrics = link ? (link.metrics ?? readJson<CallMetrics>(join(sdir, 'metrics.json'))) : (record?.metrics ?? null)
  const prompt = advicePrompt({ key, brief, system: readText(join(sdir, 'system.md')) ?? '', reply: readText(join(sdir, 'reply.md')), metrics, edited })
  const advice = readText(join(sdir, ADVICE_FILE))
  const parsed = advice ? parseAdvice(advice) : null
  return { key, system: ADVICE_SYSTEM, prompt, tokens: estimateTokens(ADVICE_SYSTEM + prompt), advice, thinking: advice ? readText(join(sdir, ADVICE_THINKING_FILE)) : null, parsed, setting: parsed ? apiSettingText(key, parsed) : null }
}
