// The annals' deterministic checks and their readable result, shared by the
// keepAnnals transform (transforms.ts) and the run summary (run.ts).
import { gameWords, type AnnalEntry, type ParsedAnnals } from '@game-platform/seven-ages/lab'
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
  /** Contests whose ledger line named another lens than the engine's sheet gave: runs made before 12 Dec 2026, when a contest still had a rolled lens. */
  lensMismatches?: string[]
}


export function entryMarkdown(e: AnnalEntry): string {
  const head = [e.id, `turn ${e.turn}`, e.year, e.place].filter(Boolean).join(' · ')
  const meta = [`events ${e.events.map((n) => `#${n}`).join(', ')}`, e.knownTo?.length ? `known to ${e.knownTo.join(', ')}` : '', e.followsFrom?.length ? `follows from ${e.followsFrom.join(', ')}` : '', e.serves?.length ? `serves ${e.serves.join(', ')}` : ''].filter(Boolean).join(' · ')
  return `### ${head}\n\n${e.text}\n\n_${meta}_\n`
}

export function checksOf(parsed: ParsedAnnals, stepEvents: number[], ledgerBefore: string, ledgerAfter: string): StepChecks {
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
    repeated6gramPct: repeated6gramPct(text),
    duplicateLines: duplicateLines(text),
    newNames: ledgerNames(ledgerAfter).filter((n) => !before.has(n)),
  }
}

export function resultMarkdown(step: string, parsed: ParsedAnnals, checks: StepChecks): string {
  const out = [`# ${step}`, '']
  if (checks.errors.length) out.push('**Errors (not kept):**', ...checks.errors.map((e) => `- ${e}`), '')
  if (checks.problems.length) out.push('**Problems (kept anyway):**', ...checks.problems.map((e) => `- ${e}`), '')
  if (checks.gameWords.length) out.push('**Game words:**', ...checks.gameWords.map((g) => `- ${g.id}: ${g.words.join(', ')}`), '')
  if (checks.missingEvents.length) out.push(`**Events not told:** ${checks.missingEvents.map((n) => `#${n}`).join(', ')}`, '')
  if (checks.newNames.length) out.push(`**New names:** ${checks.newNames.join(', ')}`, '')
  if (checks.lensMismatches?.length) out.push('**Lens not the engine\'s:**', ...checks.lensMismatches.map((l) => `- ${l}`), '')
  out.push(...parsed.entries.map(entryMarkdown))
  return out.join('\n')
}

