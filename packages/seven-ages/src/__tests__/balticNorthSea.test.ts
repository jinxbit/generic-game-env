// The Baltic and the North Sea meet round Denmark (RULES.md AMBIG-28): ships
// pass between them in every age. The border was digitised only as the Kiel
// Canal (06.013, ages 5-7), which kept an age-4 fleet in the Baltic; it keeps
// the canal (a Great Canal may still go next to it) but is open water too.
// Suez stays a canal only.

import { describe, expect, it } from 'vitest'
import { CASES, buildCase } from '../../ux/playtestCases.ts'
import { arrange, play, rejection } from '../testing.ts'
import type { GameAction, Unit } from '../types.ts'

function withGalleys() {
  const s0 = buildCase(CASES.find((c) => c.id === 'F4')!).genesis
  const st = s0.game.step
  if (st.kind !== 'move') throw new Error('F4 doesn’t start in a Manoeuvre')
  const proto = Object.values(s0.game.units).find((u) => u.empireId === st.empireId)!
  const unit = (id: string, area: string): Unit => ({ ...proto, id, type: 'galley', area, mp: 0 })
  const s = arrange(s0, (g) => {
    g.empires[st.empireId].level = 9
    for (const u of [unit('g1', 'balticSea'), unit('g2', 'easternMediterranean')]) {
      delete u.aboard
      delete u.landed
      g.units[u.id] = u
    }
  })
  return { s, me: st.player }
}

describe('the Baltic and the North Sea (AMBIG-28)', () => {
  it('a galley sails from the Baltic Sea into the North Sea before age 5', () => {
    const { s, me } = withGalleys()
    const after = play(s, { type: 'MOVE', playerId: me, unitIds: ['g1'], leaderIds: [], path: ['northSea'] } as GameAction)
    expect(after.game.units.g1.area).toBe('northSea')
  })

  it('Suez is still closed before age 5', () => {
    const { s, me } = withGalleys()
    expect(rejection(s, { type: 'MOVE', playerId: me, unitIds: ['g2'], leaderIds: [], path: ['redSea'] } as GameAction)).toMatch(/suez canal is closed/)
  })
})

describe('a game started before the fix (AMBIG-28)', () => {
  it('its own copy of the map, with the canal only, still lets the galley through', () => {
    const { s, me } = withGalleys()
    const old = arrange(s, (g) => {
      g.map = { ...g.map, borders: g.map.borders.map((b) => (b.canal === 'kiel' ? { a: b.a, b: b.b, canal: 'kiel' } : b)) }
    })
    expect(old.game.map.borders.find((b) => b.canal === 'kiel')?.strait).toBeUndefined()
    const after = play(old, { type: 'MOVE', playerId: me, unitIds: ['g1'], leaderIds: [], path: ['northSea'] } as GameAction)
    expect(after.game.units.g1.area).toBe('northSea')
  })
})
