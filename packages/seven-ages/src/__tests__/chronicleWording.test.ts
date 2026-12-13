import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { decodeGameStateExport } from '../../../../src/lib/gameStateExport.ts'
import { annalsBrief } from '../chronicleAnnals.ts'
import { phrasesReused, pipelineWords, sameOpenings, TRACKED_LINE, varietyBrief, VARIETY_GUIDE, wornPhrases } from '../chronicleWording.ts'

const GAME = resolve(process.cwd(), 'packages/seven-ages/src/__tests__/fixtures/annals-game.json')

// Lior, 13 Dec 2026: a whole-game run wore "long dead and only remembered" and "In the years of the" out, and wrote "no tracked people".
const entries = [
  { id: 'annal:1', text: 'In the years of the Vow, the Hittites came to be. Their founder was long dead and only remembered. They met no tracked people.' },
  { id: 'annal:2', text: 'In the years of the Canals, the Mitanni rose; their first chief was long dead and only remembered.' },
  { id: 'annal:3', text: 'In the years of the Copper Hill a host marched. The lord who led it was long dead and only remembered by then.' },
  { id: 'annal:4', text: 'Grain failed at Rushanta, and in the same way as before the villages fed the town.' },
]

describe('the wording of the annals, checked by code', () => {
  it('finds the phrases three entries share, the longest form of each, within a sentence', () => {
    expect(wornPhrases(entries).map((p) => [p.phrase, p.entries.length])).toEqual([['was long dead and only remembered', 3], ['in the years of the', 3]])
    // A name from the ledger is not a worn phrase.
    expect(wornPhrases(entries, { names: ['long dead and only remembered'] }).map((p) => p.phrase)).toEqual(['in the years of the'])
    expect(sameOpenings(entries).map((p) => [p.phrase, p.entries])).toEqual([['in the years of', ['annal:1', 'annal:2', 'annal:3']]])
    expect(pipelineWords(entries[0].text)).toEqual(['tracked'])
    expect(pipelineWords(entries[3].text)).toEqual([])
  })

  it("names what a step's entries reuse from two or more earlier ones", () => {
    const now = [{ id: 'annal:9', text: 'The old chief was long dead and only remembered. Grain came in.' }]
    expect(phrasesReused(now, entries)).toEqual([{ phrase: 'was long dead and only remembered', earlier: 3, in: ['annal:9'] }])
    expect(phrasesReused(now, entries.slice(0, 1))).toEqual([])
  })

  it('asks for fresh words in the register, lists the worn phrases at the end, and rewords the "tracked people" line', async () => {
    const { gameState } = await decodeGameStateExport(readFileSync(GAME, 'utf8'))
    const prompt = annalsBrief(gameState as never, { only: [75, 77, 79] })!.prompt
    expect(prompt).toContain(TRACKED_LINE)
    const fresh = varietyBrief(prompt, entries)
    expect(fresh).not.toMatch(/tracked/)
    expect(fresh).toContain(`${VARIETY_GUIDE}\n\n## Forces and presence`)
    expect(fresh).toMatch(/## Worn phrases\n\n[^\n]+\n\n- opening: "in the years of…" \(3\)\n- "was long dead and only remembered" \(3\)\n- "in the years of the" \(3\)\n$/)
    // Nothing else changes: off, the brief is the game's, and every earlier run's prompt stays the same.
    const before = prompt.trimEnd().split('\n')
    const after = fresh.replace(`\n${VARIETY_GUIDE}\n`, '').split('\n\n## Worn phrases')[0].split('\n')
    expect(after).toHaveLength(before.length)
    // Only the lines that said "tracked" differ.
    expect(after.filter((l, i) => l !== before[i]).length).toBe(before.filter((l) => /tracked/.test(l)).length)
    expect(varietyBrief(prompt, [])).not.toContain('## Worn phrases')
    expect(() => varietyBrief('no register', [])).toThrow(/no register/)
  })
})
