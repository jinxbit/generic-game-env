import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { decodeGameStateExport } from '../../../../src/lib/gameStateExport.ts'
import { annalsBrief, mergeLedger } from '../chronicleAnnals.ts'
import { narrativeFeed } from '../chronicleFeed.ts'
import { frameBrief, parseFrameReply, withFrame } from '../chronicleFrame.ts'
import { grudgeProblems, grudgesBetween, grudgesFed, toldGrudges } from '../chronicleGrudges.ts'
import type { GameState } from '../rules.ts'

const GAME = resolve(process.cwd(), 'packages/seven-ages/src/__tests__/fixtures/annals-game.json')

describe('grudges: what one people holds against another, found by the engine, kept by the telling, believed in Frame', async () => {
  const { gameState } = await decodeGameStateExport(readFileSync(GAME, 'utf8'))
  const state = gameState as unknown as GameState
  const feed = narrativeFeed(state)
  const only = [75, 77, 79]
  const withLedger = (s: GameState, lines: string[]) => ({ ...s, game: { ...s.game, annalsLedger: mergeLedger(s.game.annalsLedger ?? '### Calendar\n', { Grudges: lines }) } }) as unknown as GameState

  it('finds the grievances both ways from the battle of period 4', () => {
    const g = grudgesBetween(state, feed, ['e27', 'e69'], 5)
    expect(g.map((x) => [x.id, x.grievances.map((v) => v.seq), x.grievances[0].what.split(':')[0]])).toEqual([
      ['grudge:e27:e69', [60], 'attacked by them'],
      ['grudge:e69:e27', [60], 'beaten by them'],
    ])
    // Nothing yet in period 4: the past only.
    expect(grudgesBetween(state, feed, ['e27', 'e69'], 4)).toEqual([])
  })

  it('shows the grudges in the Frame scope, with what the annals keep of them, and lets beliefs rest on their grievances', () => {
    const told = withLedger(state, ['`grudge:e69:e27` Kush has not forgiven Crete the field of Egypt (since period 4)'])
    const prompt = frameBrief(told, { only, feed })!.prompt
    expect(prompt).toContain('## The Kingdom of Kush (`empire:e69`) against the Minoans (`grudge:e69:e27`)\n\n- as the annals keep it: Kush has not forgiven Crete the field of Egypt (since period 4)\n- #60 (period 4): beaten by them')
    expect(prompt).toContain('**A grudge is a belief.**')
    expect(toldGrudges(told).get('grudge:e69:e27')).toMatch(/^Kush has not forgiven/)
  })

  it("asks the telling to keep each grudge the action feeds, and sends back a telling that didn't", () => {
    const fed = grudgesFed(state, feed, [59, 60])
    expect(fed.map((g) => g.id).sort()).toEqual(['grudge:e27:e69', 'grudge:e69:e27'])
    const parsed = parseFrameReply('```json\n{}\n```', state, { only: [59, 60], feed })
    expect(withFrame(annalsBrief(state, { only: [59, 60], feed })!.prompt, state, parsed)).toMatch(/# Grudges to keep[\s\S]*- `grudge:e69:e27`: the Kingdom of Kush against the Minoans; now: not yet told\n  - #60: beaten by them/)
    expect(grudgeProblems(state, fed, state.game.annalsLedger ?? '')).toHaveLength(2)
    const kept = withLedger(state, ['`grudge:e69:e27` Kush remembers Egypt', '`grudge:e27:e69` Crete remembers the march on Egypt'])
    expect(grudgeProblems(state, fed, kept.game.annalsLedger!)).toEqual([])
    // A grudge already kept must be rewritten when fed again.
    expect(grudgeProblems(kept, grudgesFed(kept, feed, [59, 60]), kept.game.annalsLedger!).join('\n')).toMatch(/unchanged/)
  })
})
