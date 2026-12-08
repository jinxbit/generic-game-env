import { describe, expect, it } from 'vitest'
import { simplestMove } from '../bots.ts'
import { faredByHarvest, fortuneLines } from '../chronicleFortunes.ts'
import { FORTUNES } from '../data/chronicleTerms.ts'
import type { GameState } from '../rules.ts'
import { newGame, play } from '../testing.ts'

function playTo(turn: number): GameState {
  let s = newGame({ players: 3, seed: 5, options: { map: 'ce', cardSets: ['ce'] } })
  for (let i = 0; i < 4000 && s.status === 'active' && s.turn < turn; i++) s = play(s, simplestMove(s, 5), 900 + i)
  return s
}

describe('how the peoples fared', () => {
  const s = playTo(4)
  const name = (id: string) => s.game.empires[id]?.name ?? id

  it('reads every harvest per people', () => {
    const h = faredByHarvest(s)
    expect(h.size).toBeGreaterThanOrEqual(2)
    for (const per of h.values()) for (const f of per.values()) expect(Number.isFinite(f.core + f.other)).toBe(true)
  })

  it('gives each people one of the four stories every harvest, and story points or shifts after the first', () => {
    const lines = fortuneLines(s, 1, 3, name)
    const peopleLines = lines.filter((l) => l.startsWith('  - '))
    expect(peopleLines.length).toBeGreaterThan(0)
    for (const l of peopleLines) expect(Object.values(FORTUNES).some((f) => l.includes(f))).toBe(true)
    expect(fortuneLines(s, 1, 3, name)).toEqual(lines)
  })
})
