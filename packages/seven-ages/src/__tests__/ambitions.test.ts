// An empire's ambitions (view/Ambitions.tsx) are the glory categories the
// Harvest scores: for an empire on the map, exactly what engine/harvest.ts
// gloryCategoriesOf hands scoreEmpire; for a card, its printed icons in words.

import { describe, expect, it } from 'vitest'
import { CE_ID_BASE } from '../data/cards/ce/index.ts'
import { cardById, hasCard } from '../data/cards/index.ts'
import { CE_MAP } from '../data/maps/ce.ts'
import { gloryCategoriesOf, scoreEmpire } from '../engine/harvest.ts'
import { contextFor } from '../rules.ts'
import { scenarioGame } from '../testing.ts'
import { ambitionOf, immediateAmbitions } from '../view/Ambitions.tsx'

describe('empire ambitions', () => {
  it('puts a CE card’s glory icons in words, ranked ones with their places', () => {
    // Pharaonic Egyptians: homeland AFR:land1 World:all2 artefacts2.
    const egypt = cardById(CE_ID_BASE + 1)
    expect(egypt.empire.glory.map((c) => ambitionOf(c, CE_MAP))).toEqual([
      { label: 'Hold its homeland', pays: '+1 held, −1 lost', places: 0 },
      { label: 'Most land areas in Africa', pays: '1st +1', places: 1 },
      { label: 'Most areas in the world', pays: '1st +2 · 2nd +1', places: 2 },
      { label: 'Most artefacts', pays: '1st +2 · 2nd +1', places: 2 },
    ])
  })

  it('lists immediate glory, from the engine’s vocabulary or the printed text', () => {
    const all = Array.from({ length: 200 }, (_, i) => CE_ID_BASE + i + 1).filter(hasCard).map((id) => cardById(id))
    const trade = all.find((c) => c.empire.immediateGlory?.some((x) => x.on === 'winTrade'))!
    expect(immediateAmbitions(trade)[0]).toMatch(/^\+\d per trade won$/)
    const printed = all.find((c) => /Immediate glory: 1 per land liberated/.test(c.empire.specialText ?? ''))!
    expect(immediateAmbitions(printed)).toContain('1 per land liberated from a more advanced empire')
  })

  it('shows for an empire on the map the categories its Harvest scores', () => {
    const s = scenarioGame('standard', { players: 3 })
    const ctx = contextFor(s, null)
    for (const e of Object.values(s.game.empires)) {
      const cats = gloryCategoriesOf(ctx, e)
      const scored = scoreEmpire(ctx, e).length
      // Every scored line comes from one category (a religion the empire lacks drops out).
      expect(scored).toBeLessThanOrEqual(cats.length)
      for (const c of cats) expect(ambitionOf(c, s.game.map).label).toBeTruthy()
    }
  })
})
