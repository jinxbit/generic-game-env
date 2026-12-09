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
]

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
    })
  }
})
