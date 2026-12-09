// The peoples' voices in the sources (chronicleVoices.ts, data/voices.ts).

import { existsSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { critiqueBrief } from '../chronicleSources.ts'
import { voicesSection } from '../chronicleVoices.ts'
import { PRINTED_CARDS } from '../data/cards/ce/printed.ts'
import { CE_VOICES, VOICES, voiceOfCard } from '../data/voices.ts'
import type { GameState } from '../rules.ts'
import { play, rejection } from '../testing.ts'
import { FULL_ANNALS_GAME, fullAnnalsState } from './annalsFixture.ts'

describe('the voices', () => {
  it('gives every CE empire card a voice, each with a manner and a passage', () => {
    for (const c of PRINTED_CARDS) expect(CE_VOICES[c.no], `card ${c.no} ${c.name}`).toBeDefined()
    for (const v of Object.values(VOICES)) {
      expect(v.manner.length).toBeGreaterThanOrEqual(3)
      expect(v.example.split(/\s+/).length).toBeGreaterThan(40)
    }
    expect(voiceOfCard(1107)?.id).toBe('clay')
    expect(voiceOfCard(7)).toBeNull()
  })

  it('uses every voice', () => {
    const used = new Set(Object.values(CE_VOICES))
    for (const id of Object.keys(VOICES)) expect(used.has(id), id).toBe(true)
  })
})

describe.skipIf(!existsSync(FULL_ANNALS_GAME))('voices in the sources briefs', async () => {
  const state = existsSync(FULL_ANNALS_GAME) ? await fullAnnalsState() : (null as unknown as GameState)
  const BABYLON = 'empire:e14'

  it('puts the subject’s own voice first, and the voices of the peoples involved', () => {
    const lines = voicesSection(state, [BABYLON], BABYLON)
    expect(lines[0]).toBe('# The voices of the peoples')
    expect(lines.join('\n')).toContain('The clay chronicle')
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
