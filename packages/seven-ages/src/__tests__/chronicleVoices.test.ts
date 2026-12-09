// The peoples' voices in the sources (chronicleVoices.ts, data/voices.ts).

import { existsSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { critiqueBrief } from '../chronicleSources.ts'
import { rolledVoice, voicesSection } from '../chronicleVoices.ts'
import { VOICES } from '../data/voices.ts'
import type { GameState } from '../rules.ts'
import { play, rejection } from '../testing.ts'
import { FULL_ANNALS_GAME, fullAnnalsState } from './annalsFixture.ts'

describe('the voices', () => {
  it('gives every voice a manner and a passage', () => {
    for (const v of Object.values(VOICES)) {
      expect(v.manner.length).toBeGreaterThanOrEqual(3)
      expect(v.example.split(/\s+/).length).toBeGreaterThan(40)
    }
  })

  it('rolls a people’s voice: the same within a game, different between games', () => {
    expect(rolledVoice('game-a', 1107, 'e14')).toBe(rolledVoice('game-a', 1107, 'e14'))
    const seen = new Set(Array.from({ length: 60 }, (_, i) => rolledVoice(`game-${i}`, 1107, 'e14').id))
    expect(seen.size).toBeGreaterThan(8)
  })
})

describe.skipIf(!existsSync(FULL_ANNALS_GAME))('voices in the sources briefs', async () => {
  const state = existsSync(FULL_ANNALS_GAME) ? await fullAnnalsState() : (null as unknown as GameState)
  const BABYLON = 'empire:e14'

  it('puts the subject’s own voice first, and the voices of the peoples involved', () => {
    const lines = voicesSection(state, [BABYLON], BABYLON)
    expect(lines[0]).toBe('# The voices of the peoples')
    expect(lines[4]).toContain(`: ${rolledVoice(state.gameId, state.game.empires.e14?.cardId ?? [...state.game.fallen].find((e) => e.id === 'e14')!.cardId, 'e14').name}`)
    const brief = critiqueBrief(state, BABYLON)?.prompt ?? ''
    expect(brief).toContain('# The voices of the peoples')
  })

  it('switches voices off and on for the table', () => {
    const me = state.players[0].id
    const off = play(state, { type: 'CHRONICLE_SETTINGS', playerId: me, voices: false })
    expect(off.game.annalVoicesOff).toBe(true)
    expect(voicesSection(off, [BABYLON], BABYLON)).toEqual([])
    expect(rejection(off, { type: 'CHRONICLE_SETTINGS', playerId: me, voices: false })).toMatch(/already off/)
    expect(play(off, { type: 'CHRONICLE_SETTINGS', playerId: me, voices: true }).game.annalVoicesOff).toBeUndefined()
  })
})
