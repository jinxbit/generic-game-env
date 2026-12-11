// The room's maximum empires per player (GameOptions.maxEmpires, 01.002):
// 0 keeps the rulebook's number (empires ÷ players, rounded up); a set cap
// means a player holding that many empires gets no marker in front of them,
// so they can only act with the empires they have (01.003).

import { describe, expect, it } from 'vitest'
import { newGame, play, rejection, simplestMove } from '../testing.ts'
import { normalizeGameOptions, type GameState } from '../rules.ts'
import type { GameOptions } from '../types.ts'

/** The first marker placement where a waiting player owns an empire. */
function markersWithEmpire(options: Partial<GameOptions>): { s: GameState; me: string; empire: string } {
  let s = newGame({ players: 2, options })
  for (let i = 0; i < 2000 && s.status === 'active'; i++) {
    const st = s.game.step
    if (st.kind === 'markers') {
      const me = st.waiting.find((p) => Object.values(s.game.empires).some((e) => e.owner === p))
      if (me) return { s, me, empire: Object.values(s.game.empires).find((e) => e.owner === me)!.id }
    }
    s = play(s, simplestMove(s, 1), i)
  }
  throw new Error('no marker placement with an empire reached')
}

describe('maximum empires per player', () => {
  it('reads as the rulebook number when a room stored none', () => {
    expect(normalizeGameOptions({}).maxEmpires).toBe(0)
    expect(normalizeGameOptions({ maxEmpires: 3 }).maxEmpires).toBe(3)
    expect(normalizeGameOptions({ maxEmpires: -1 }).maxEmpires).toBe(0)
  })

  it('a player at the room’s cap may place markers only on their empires', () => {
    const { s, me, empire } = markersWithEmpire({ maxEmpires: 1 })
    const prompt = (s.game.step as { prompt: number }).prompt
    expect(rejection(s, { type: 'PLACE_MARKERS', playerId: me, prompt, placements: [{ empireId: empire, face: 'production' }, { empireId: null, face: 'manoeuvre' }] })).toMatch(/maximum number of empires/)
    expect(rejection(s, { type: 'PLACE_MARKERS', playerId: me, prompt, placements: [{ empireId: empire, face: 'production' }] })).toBeNull()
  })

  it('without a cap the same player still gets a marker in front of them', () => {
    const { s, me, empire } = markersWithEmpire({})
    const prompt = (s.game.step as { prompt: number }).prompt
    expect(rejection(s, { type: 'PLACE_MARKERS', playerId: me, prompt, placements: [{ empireId: empire, face: 'production' }, { empireId: null, face: 'manoeuvre' }] })).toBeNull()
  })
})
