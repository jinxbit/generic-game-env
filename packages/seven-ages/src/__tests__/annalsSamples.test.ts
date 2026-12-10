// Annals briefs for chosen events of a recorded game, kept as files (Lior,
// 9 Dec 2026: "make it into a unit test. After you make code changes, you
// can create the updated annals"). The recorded game is a game export
// (GamePage's "Copy game export") in fixtures/annals-game.json; each sample
// below names the events to focus on, and its brief is written to
// fixtures/annals-samples/<name>.md. A change to the brief changes these
// files: run `npx vitest run packages/seven-ages/src/__tests__/annalsSamples.test.ts -u`
// to rewrite them, and read the diff.
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { decodeGameStateExport } from '../../../../src/lib/gameStateExport.ts'
import { annalsBrief, UNTOLD_KINDS } from '../chronicleAnnals.ts'
import type { GameState } from '../rules.ts'

const GAME = resolve(process.cwd(), 'packages/seven-ages/src/__tests__/fixtures/annals-game.json')

/** The events each sample focuses on (by #seq, as the in-game chronicle numbers them). */
const SAMPLES: { name: string; events: number[]; fresh?: boolean }[] = [
  { name: 'nubia-and-the-fall-of-kush', events: [75, 76, 77, 78, 79], fresh: true },
  { name: 'babylon-against-phoenicia-in-assyria', events: [19, 21, 22, 23, 57], fresh: true },
]

/**
 * Cheap measures of a brief (Lior, 9 Dec 2026: easy for an LLM to work with,
 * not repeating itself): its size in tokens (about 4 characters each), how
 * much of it is the record of the stretch, tokens per event to tell, lines
 * of the record that sit under no event, repeated lines, and the share of
 * 6-word runs that occur more than once.
 */
export function briefMetrics(prompt: string, events: number): Record<string, number> {
  const tokens = (t: string) => Math.round(t.length / 4)
  const at = prompt.indexOf('# This stretch')
  const end = prompt.indexOf('## Ids in this stretch')
  const record = at >= 0 ? prompt.slice(at, end > at ? end : undefined) : ''
  const recordLines = record.split('\n').filter((l) => l.trim())
  let under = false
  let loose = 0
  for (const l of recordLines) {
    if (/^- #\d+/.test(l)) under = true
    else if (/^(##|- )/.test(l)) under = false
    else if (!under && l.startsWith('  ')) loose += 1
  }
  const lines = prompt.split('\n').map((l) => l.trim()).filter((l) => l.length > 20)
  const dupLines = lines.length - new Set(lines).size
  const words = prompt.toLowerCase().replace(/[^a-z0-9' ]+/g, ' ').split(/\s+/).filter(Boolean)
  const grams = new Map<string, number>()
  for (let i = 0; i + 6 <= words.length; i++) {
    const g = words.slice(i, i + 6).join(' ')
    grams.set(g, (grams.get(g) ?? 0) + 1)
  }
  const repeated = [...grams.values()].filter((n) => n > 1).reduce((t, n) => t + n, 0)
  return {
    tokens: tokens(prompt),
    recordTokens: tokens(record),
    tokensPerEvent: Math.round(tokens(prompt) / Math.max(1, events)),
    recordShare: Math.round((100 * record.length) / prompt.length),
    looseRecordLines: loose,
    duplicateLines: dupLines,
    repeated6gramPct: Math.round((1000 * repeated) / Math.max(1, words.length)) / 10,
  }
}

describe.skipIf(!existsSync(GAME))('annals briefs from the recorded game', async () => {
  const { gameState } = existsSync(GAME) ? await decodeGameStateExport(readFileSync(GAME, 'utf8')) : { gameState: null }
  const state = gameState as unknown as GameState

  it('lists the events the annals tell', async () => {
    const told = state.game.chronicle.filter((e) => !UNTOLD_KINDS.has(e.kind)).map((e) => `#${e.seq}\tturn ${e.turn}\t${e.kind}\t${e.text}`)
    await expect(told.join('\n') + '\n').toMatchFileSnapshot('./fixtures/annals-samples/_events.txt')
  })

  for (const sample of SAMPLES) {
    it(`writes the brief for ${sample.name}`, async () => {
      let s = state
      if (sample.fresh) {
        const g = { ...s.game }
        delete g.annals
        delete g.annalsLedger
        delete g.annalsThroughEvent
        s = { ...s, game: g }
      }
      const brief = annalsBrief(s, { only: sample.events })
      expect(brief).not.toBeNull()
      await expect(brief!.prompt + '\n').toMatchFileSnapshot(`./fixtures/annals-samples/${sample.name}.md`)
      const told = state.game.chronicle.filter((e) => sample.events.includes(e.seq) && !UNTOLD_KINDS.has(e.kind)).length
      await expect(JSON.stringify(briefMetrics(brief!.prompt, told), null, 2) + '\n').toMatchFileSnapshot(`./fixtures/annals-samples/${sample.name}.metrics.json`)
    })
  }
})
