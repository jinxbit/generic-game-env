import { mkdtempSync, writeFileSync, mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { annalsMdEntries, wordingReport } from '../wording.ts'

describe("a run's wording report (no AI, from annals.md)", () => {
  it('reads the entries of an annals.md and reports worn phrases, openings and pipeline words, by turn', () => {
    const md = ['# Annals', '', ...[1, 2, 3].flatMap((t) => [`### annal:${t} · turn ${t} · c. 1700 BC · Rushanta`, '', `In the years of the Vow ${t}, the founder was long dead and only remembered. No tracked people stood near.`, '', `_events #${t} · known to empire:e7_`, ''])].join('\n')
    expect(annalsMdEntries(md).map((e) => [e.id, e.turn])).toEqual([['annal:1', 1], ['annal:2', 2], ['annal:3', 3]])
    const runs = mkdtempSync(join(tmpdir(), 'lab-wording-'))
    mkdirSync(join(runs, 'r1'))
    expect(wordingReport(runs, 'r1')).toBeNull()
    writeFileSync(join(runs, 'r1', 'annals.md'), md)
    const report = wordingReport(runs, 'r1')!
    expect(report).toContain('3 entries; ')
    expect(report).toContain('- annal:1: tracked')
    expect(report).toContain('| 3 | "in the years of…" | turns 1, 2, 3 |')
    expect(report).toContain('| 3 | "the founder was long dead and only remembered" | turns 1, 2, 3 |')
  })
})
