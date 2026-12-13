// The annals' deterministic checks and their readable result, shared by the
// keepAnnals transform (transforms.ts) and the run summary (run.ts).
import { gameWords, phrasesReused, pipelineWords, type AnnalEntry, type ParsedAnnals } from '@game-platform/seven-ages/lab'
import { duplicateLines, ledgerNames, repeated6gramPct, wordCount } from './metrics.ts'

export interface StepChecks {
  errors: string[]
  problems: string[]
  entries: number
  words: number
  wordsPerEntry: number
  eventsInStep: number
  eventsTold: number
  missingEvents: number[]
  gameWords: { id: string; words: string[] }[]
  repeated6gramPct: number
  duplicateLines: number
  newNames: string[]
  /**
   * Phrases of four words or more this step's entries reuse from two or more
   * earlier entries of the run ("long dead and only remembered"): a warning,
   * never a fix round (Lior, 13 Dec 2026). Runs made before then have none.
   */
  wornPhrases?: { phrase: string; earlier: number; in: string[] }[]
  /** The pipeline's own words in an entry ("no tracked people", from the annals brief itself): a warning too. */
  pipelineWords?: { id: string; words: string[] }[]
  /** Contests whose ledger line named another lens than the engine's sheet gave: runs made before 12 Dec 2026, when a contest still had a rolled lens. */
  lensMismatches?: string[]
}


export function entryMarkdown(e: AnnalEntry): string {
  const head = [e.id, `turn ${e.turn}`, e.year, e.place].filter(Boolean).join(' · ')
  const meta = [`events ${e.events.map((n) => `#${n}`).join(', ')}`, e.knownTo?.length ? `known to ${e.knownTo.join(', ')}` : '', e.followsFrom?.length ? `follows from ${e.followsFrom.join(', ')}` : '', e.serves?.length ? `serves ${e.serves.join(', ')}` : ''].filter(Boolean).join(' · ')
  return `### ${head}\n\n${e.text}\n\n_${meta}_\n`
}

/** `earlier`: the run's entries before this step's, for the worn phrases. */
export function checksOf(parsed: ParsedAnnals, stepEvents: number[], ledgerBefore: string, ledgerAfter: string, earlier: AnnalEntry[] = []): StepChecks {
  const entries = parsed.entries
  const text = entries.map((e) => e.text).join('\n')
  const told = new Set(entries.flatMap((e) => e.events))
  const before = new Set(ledgerNames(ledgerBefore))
  const words = wordCount(text)
  return {
    errors: parsed.errors,
    problems: parsed.problems,
    entries: entries.length,
    words,
    wordsPerEntry: entries.length ? Math.round(words / entries.length) : 0,
    eventsInStep: stepEvents.length,
    eventsTold: stepEvents.filter((n) => told.has(n)).length,
    missingEvents: stepEvents.filter((n) => !told.has(n)),
    gameWords: entries.map((e) => ({ id: e.id, words: gameWords(e.text) })).filter((x) => x.words.length),
    pipelineWords: entries.map((e) => ({ id: e.id, words: pipelineWords(e.text) })).filter((x) => x.words.length),
    repeated6gramPct: repeated6gramPct(text),
    duplicateLines: duplicateLines(text),
    newNames: ledgerNames(ledgerAfter).filter((n) => !before.has(n)),
    wornPhrases: phrasesReused(entries, earlier.filter((e) => !entries.some((x) => x.id === e.id)), { names: ledgerNames(ledgerAfter) }),
  }
}

export function resultMarkdown(step: string, parsed: ParsedAnnals, checks: StepChecks): string {
  const out = [`# ${step}`, '']
  if (checks.errors.length) out.push('**Errors (not kept):**', ...checks.errors.map((e) => `- ${e}`), '')
  if (checks.problems.length) out.push('**Problems (kept anyway):**', ...checks.problems.map((e) => `- ${e}`), '')
  if (checks.gameWords.length) out.push('**Game words:**', ...checks.gameWords.map((g) => `- ${g.id}: ${g.words.join(', ')}`), '')
  if (checks.pipelineWords?.length) out.push('**Pipeline words (a warning):**', ...checks.pipelineWords.map((g) => `- ${g.id}: ${g.words.join(', ')}`), '')
  if (checks.wornPhrases?.length) out.push('**Worn phrases (a warning; already in earlier entries):**', ...checks.wornPhrases.map((w) => `- "${w.phrase}" (${w.earlier} earlier) in ${w.in.join(', ')}`), '')
  if (checks.missingEvents.length) out.push(`**Events not told:** ${checks.missingEvents.map((n) => `#${n}`).join(', ')}`, '')
  if (checks.newNames.length) out.push(`**New names:** ${checks.newNames.join(', ')}`, '')
  if (checks.lensMismatches?.length) out.push('**Lens not the engine\'s:**', ...checks.lensMismatches.map((l) => `- ${l}`), '')
  out.push(...parsed.entries.map(entryMarkdown))
  return out.join('\n')
}

