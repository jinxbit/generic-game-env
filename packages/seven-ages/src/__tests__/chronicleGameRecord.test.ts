// The game record beside the annals (chronicleGameRecord.ts): shown in the
// explorer, never in any narration brief.
import { existsSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { articleRequest } from '../chronicleAI.ts'
import { subjectGameRecord } from '../chronicleGameRecord.ts'
import { critiqueBrief } from '../chronicleSources.ts'
import type { GameState } from '../rules.ts'
import { FULL_ANNALS_GAME, fullAnnalsState } from './annalsFixture.ts'

const KUSH = 'empire:e69'

describe.skipIf(!existsSync(FULL_ANNALS_GAME))('the game record in the annals explorer', async () => {
  const state = existsSync(FULL_ANNALS_GAME) ? await fullAnnalsState() : (null as unknown as GameState)

  it('lists a subject’s engine events by turn, each with the entry telling it', () => {
    const record = subjectGameRecord(state, KUSH)
    expect(record.map((r) => r.turn)).toEqual([3, 4, 5])
    const lines = record.flatMap((r) => r.lines)
    const battle = lines.find((l) => l.event.kind === 'battle' && l.event.turn === 5)!
    expect(battle.event.text).toMatch(/Battle of Nubia/)
    expect(battle.toldBy).toMatch(/^annal:/)
    expect(lines.some((l) => ['turn', 'colour', 'firstPlayer'].includes(l.event.kind))).toBe(false)
    // A record reads its people's events.
    expect(subjectGameRecord(state, 'record:annals:e69').flatMap((r) => r.lines).length).toBe(lines.length)
  })

  it('stays out of the narration: no brief carries the engine’s event lines', () => {
    const battle = subjectGameRecord(state, KUSH).flatMap((r) => r.lines).find((l) => l.event.kind === 'battle')!.event.text
    expect(critiqueBrief(state, KUSH)!.prompt).not.toContain(battle)
    expect(articleRequest(state, KUSH).prompt).not.toContain(battle)
  })
})
