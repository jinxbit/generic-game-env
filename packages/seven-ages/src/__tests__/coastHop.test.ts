// Ships hugging the coast (RULES.md AMBIG-27): a ship may step straight from
// one coastal land area to a neighbouring one when both face a sea it could
// enter, as from Greece to Epirus (both on the Central Mediterranean) — it
// crosses no land mass. A step between land areas that share no such sea is
// still refused (06.012), and so is one only across an ocean for galleys.

import { describe, expect, it } from 'vitest'
import { CASES, buildCase } from '../../ux/playtestCases.ts'
import { arrange, play, rejection } from '../testing.ts'
import type { GameAction, Unit } from '../types.ts'

function withFleetInGreece() {
  const s0 = buildCase(CASES.find((c) => c.id === 'F4')!).genesis
  const st = s0.game.step
  if (st.kind !== 'move') throw new Error('F4 doesn’t start in a Manoeuvre')
  const proto = Object.values(s0.game.units).find((u) => u.empireId === st.empireId)!
  const unit = (id: string, type: string, area: string): Unit => ({ ...proto, id, type, area, mp: 0 })
  const s = arrange(s0, (g) => {
    for (const u of [unit('g1', 'galley', 'greece'), unit('g2', 'galley', 'greece'), unit('s1', 'sword', 'greece'), unit('s2', 'sword', 'greece'), unit('g3', 'galley', 'thracia')]) {
      delete u.aboard
      delete u.landed
      g.units[u.id] = u
    }
  })
  return { s, me: st.player }
}

describe('ships hugging the coast (AMBIG-27)', () => {
  it('sail straight from Greece to Epirus, carrying a land unit, which lands', () => {
    const { s, me } = withFleetInGreece()
    const after = play(s, { type: 'MOVE', playerId: me, unitIds: ['g1', 's1'], leaderIds: [], path: ['epirus'] } as GameAction)
    expect(after.game.units.g1.area).toBe('epirus')
    expect(after.game.units.s1.area).toBe('epirus')
    expect(after.game.units.s1.landed).toBe(true)
    expect(after.game.units.g1.mp).toBe(1)
  })

  it('still carry only one land unit per ship', () => {
    const { s, me } = withFleetInGreece()
    expect(rejection(s, { type: 'MOVE', playerId: me, unitIds: ['g1', 's1', 's2'], leaderIds: [], path: ['epirus'] } as GameAction)).toMatch(/carries one land unit/)
  })

  it('can’t step between coastal areas that face no common sea', () => {
    const { s, me } = withFleetInGreece()
    // Thracia and Epirus border each other, but Thracia faces the Black Sea and the Eastern Mediterranean, Epirus only the Central.
    const msg = rejection(s, { type: 'MOVE', playerId: me, unitIds: ['g3'], leaderIds: [], path: ['epirus'] } as GameAction)
    expect(msg).toMatch(/land area to land area/)
  })

  it('is a single step: no hugging on into the sea in the same move', () => {
    const { s, me } = withFleetInGreece()
    expect(rejection(s, { type: 'MOVE', playerId: me, unitIds: ['g1'], leaderIds: [], path: ['epirus', 'illyria'] } as GameAction)).toBeTruthy()
  })
})
