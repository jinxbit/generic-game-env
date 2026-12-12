// The metrics every run records, with no switch to turn them on (Lior, 9 Dec
// 2026: "Testing methodology and metrics should be defined and always
// used"). Two layers here, both free:
// - cost and time per call: tokens as the API reports them (estimated at
//   about 4 characters a token only when a reply was pasted by hand), dollars
//   from PRICES, wall time and time to the first word;
// - deterministic checks of what a stage wrote: parse errors and problems,
//   game words, repetition, coverage of the events, length, and the names it
//   minted (compared with earlier runs of the same game in the summary).
// The third layer, a blind judge, comes with the workbench's next step.

/** Dollars per million tokens. Check against https://platform.claude.com/docs/en/about-claude/pricing when a price changes. */
type Price = { input: number; output: number; cacheRead: number; cacheWrite: number }
/** `long`: the price of a call whose prompt (input, cache reads and writes) is over `over` tokens (Haiku 5.5: five times as much above 100K). */
export const PRICES: Record<string, Price & { long?: Price & { over: number } }> = {
  'claude-opus-5-5': { input: 4, output: 20, cacheRead: 0.2, cacheWrite: 5 },
  'claude-sonnet-5-5': { input: 2, output: 10, cacheRead: 0.1, cacheWrite: 2.5 },
  'claude-haiku-5-5': { input: 0.1, output: 0.5, cacheRead: 0.01, cacheWrite: 0.125, long: { over: 100_000, input: 0.5, output: 2.5, cacheRead: 0.05, cacheWrite: 0.625 } },
  'claude-fable-5-2': { input: 8, output: 40, cacheRead: 0.2, cacheWrite: 10 },
}

/** The Message Batches API's discount: every token at half price (writers.ts, the batch writer). */
export const BATCH_DISCOUNT = 0.5

export interface Usage {
  input: number
  output: number
  cacheRead: number
  cacheWrite: number
}

export interface CallMetrics extends Usage {
  model: string
  effort: string
  /** Dollars, or null when the price is unknown or the reply was pasted. */
  usd: number | null
  ms: number | null
  firstTokenMs: number | null
  /** Fix rounds sent after a reply that couldn't be kept. */
  fixRounds: number
  /** True when the tokens are counted from the text (a pasted reply), not reported by the API. */
  estimated: boolean
  /** Sent through the Message Batches API (half price; `ms` then includes the time the batch waited). */
  batch?: boolean
}

export const estimateTokens = (text: string): number => Math.round(text.length / 4)

/** What these tokens cost on `model`, at half price when they went through a batch. */
export function usd(model: string, u: Usage, batch = false): number | null {
  const price = PRICES[model]
  if (!price) return null
  const p = price.long && u.input + u.cacheRead + u.cacheWrite > price.long.over ? price.long : price
  return Math.round(((u.input * p.input + u.output * p.output + u.cacheRead * p.cacheRead + u.cacheWrite * p.cacheWrite) / 1e6) * (batch ? BATCH_DISCOUNT : 1) * 10000) / 10000
}

/** A brief cut at its `#` and `##` headings (not inside code fences), each part with its text and tokens. */
export function briefParts(prompt: string): { title: string; tokens: number; text: string }[] {
  const out: { title: string; tokens: number; text: string }[] = [{ title: '(before the first heading)', tokens: 0, text: '' }]
  let inFence = false
  for (const line of prompt.split('\n')) {
    if (line.startsWith('```')) inFence = !inFence
    if (!inFence && /^#{1,2} /.test(line)) out.push({ title: line.replace(/^#+\s*/, ''), tokens: 0, text: '' })
    out[out.length - 1].text += line + '\n'
  }
  return out.filter((s) => s.text.trim()).map((s) => ({ ...s, tokens: estimateTokens(s.text) }))
}

/** A brief's tokens by section (its `#` and `##` headings), so a long brief shows where its weight is. */
export function briefSections(prompt: string): { title: string; tokens: number }[] {
  return briefParts(prompt).map(({ title, tokens }) => ({ title, tokens }))
}

/** The sections' text, by title, for comparing two briefs section by section. */
export function sectionTexts(prompt: string): Map<string, string> {
  const map = new Map<string, string>()
  let title = '(before the first heading)'
  let inFence = false
  for (const line of prompt.split('\n')) {
    if (line.startsWith('```')) inFence = !inFence
    if (!inFence && /^#{1,2} /.test(line)) title = line.replace(/^#+\s*/, '')
    map.set(title, (map.get(title) ?? '') + line + '\n')
  }
  return map
}

/** The share of 6-word runs that occur more than once, in percent. */
export function repeated6gramPct(text: string): number {
  const words = text.toLowerCase().replace(/[^\p{L}\p{N}' ]+/gu, ' ').split(/\s+/).filter(Boolean)
  const grams = new Map<string, number>()
  for (let i = 0; i + 6 <= words.length; i++) {
    const g = words.slice(i, i + 6).join(' ')
    grams.set(g, (grams.get(g) ?? 0) + 1)
  }
  const repeated = [...grams.values()].filter((n) => n > 1).reduce((t, n) => t + n, 0)
  return Math.round((1000 * repeated) / Math.max(1, words.length)) / 10
}

export function duplicateLines(text: string): number {
  const lines = text.split('\n').map((l) => l.trim()).filter((l) => l.length > 20)
  return lines.length - new Set(lines).size
}

export const wordCount = (text: string): number => text.split(/\s+/).filter(Boolean).length

/** The names a ledger lists under its "Names" section ("- `char:x` Name: where it is"), without their ids. */
export function ledgerNames(ledger: string): string[] {
  const lines = ledger.split('\n')
  const start = lines.findIndex((l) => /^#{2,3}\s+names\b/i.test(l))
  if (start < 0) return []
  const out: string[] = []
  for (const l of lines.slice(start + 1)) {
    if (/^#{2,3}\s/.test(l)) break
    const m = /^\s*-\s*(?:`[^`]+`\s*)?\**([^:*—–(]+?)\**\s*(?:[:—–(]|$)/.exec(l)
    if (m && m[1].trim()) out.push(m[1].trim())
  }
  return out
}
