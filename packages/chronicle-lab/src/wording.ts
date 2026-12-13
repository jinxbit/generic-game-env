// A run's wording, checked by code from its annals.md (no AI, nothing written):
// the phrases its entries share, how they open, and the pipeline's own words
// that leaked into them. The run page shows it as wording.md; `npm run lab --
// check <run>` prints it. It works on any run, also one made before the
// checks existed (Lior, 13 Dec 2026).

import { join } from 'node:path'
import { pipelineWords, sameOpenings, wornPhrases } from '@game-platform/seven-ages/lab'
import { ledgerNames } from './metrics.ts'
import { readText } from './store.ts'

export const WORDING_FILE = 'wording.md'

/** The entries of an annals.md ("### <id> · turn <n> · …", the text, then an italic line of events). */
export function annalsMdEntries(md: string): { id: string; turn: number; text: string }[] {
  return md.split(/^### /m).slice(1).map((block) => {
    const [head, ...rest] = block.split('\n')
    const turn = Number(/· turn (\d+)/.exec(head)?.[1] ?? 0)
    return { id: head.split(' · ')[0].trim(), turn, text: rest.join('\n').split(/\n_events /)[0].trim() }
  }).filter((e) => e.text)
}

/** The wording report of a run, or null when it has no annals yet. */
export function wordingReport(runs: string, id: string): string | null {
  const md = readText(join(runs, id, 'annals.md'))
  if (md === null) return null
  const entries = annalsMdEntries(md)
  if (!entries.length) return null
  const names = ledgerNames(readText(join(runs, id, 'ledger.md')) ?? '')
  const worn = wornPhrases(entries, { names })
  const openings = sameOpenings(entries)
  const leaks = entries.map((e) => ({ id: e.id, words: pipelineWords(e.text) })).filter((x) => x.words.length)
  const turnOf = new Map(entries.map((e) => [e.id, e.turn]))
  const where = (ids: string[]) => {
    const turns = [...new Set(ids.map((x) => turnOf.get(x)))].sort((a, b) => (a ?? 0) - (b ?? 0))
    return `turns ${turns.join(', ')}`
  }
  const out = [`# Wording`, '', `Checked by code from annals.md: ${entries.length} entries; ${worn.length} phrases of four words or more in three entries or more; ${openings.reduce((t, o) => t + o.entries.length, 0)} entries open alike; ${leaks.length} entries with the pipeline's own words. Names from the ledger are left out.`, '']
  if (leaks.length) out.push('## Pipeline words', '', ...leaks.map((l) => `- ${l.id}: ${l.words.join(', ')}`), '')
  if (openings.length) out.push('## Openings', '', '| Entries | Open with | Where |', '| --- | --- | --- |', ...openings.map((o) => `| ${o.entries.length} | "${o.phrase}…" | ${where(o.entries)} |`), '')
  out.push('## Worn phrases', '')
  if (!worn.length) out.push('None.')
  else out.push('| Entries | Phrase | Where |', '| --- | --- | --- |', ...worn.map((p) => `| ${p.entries.length} | "${p.phrase}" | ${where(p.entries)} |`))
  return out.join('\n') + '\n'
}
