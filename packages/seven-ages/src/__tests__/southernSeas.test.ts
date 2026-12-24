// Rules version 38 (engine/map.ts LATE_BORDERS, RULES.md AMBIG-48): the
// southern seas join round the edge of the CE map (Lior 2026-12-24), and meet
// on the grid map. Older games keep the edge they started with until they move
// to these rules (rulesUpdates.test.ts).

import { createNewGame, createRandom, registerGame } from '@game-platform/sdk'
import { seatPlayers } from '@game-platform/sdk/testing'
import { describe, expect, it } from 'vitest'
import { borderBetween, indexMap, LATE_BORDERS } from '../engine/map.ts'
import { contextFor, gameDefinition, gameDefinitionV37, type GameState } from '../rules.ts'
import { takeOnRules } from '../engine/rulesUpdates.ts'
import { testRandom } from '../testing.ts'
import { gridFor, sharedEdges } from '../view/grid/gridLayout.ts'

registerGame(gameDefinition)
registerGame(gameDefinitionV37)

const PAIRS = LATE_BORDERS['ce-world'].filter((b) => b.since === 38)
const start = (rulesVersion: number) =>
  createNewGame({ gameId: 'g', gameType: gameDefinition.id, rulesVersion, playMode: 'hotseat', options: { map: 'ce', cardSets: ['ce'] }, players: seatPlayers(3), setupRandom: testRandom(1) }) as GameState
const joined = (s: GameState) => PAIRS.filter((p) => borderBetween(indexMap(s.game.map), p.a, p.b)).length

describe('the southern seas join round the edge of the map (rules version 38)', () => {
  it('a new game has the borders, all between seas and round the edge; an older one none', () => {
    const s = start(gameDefinition.rulesVersion)
    const ix = indexMap(s.game.map)
    expect(joined(s)).toBe(7)
    for (const p of PAIRS) {
      expect(borderBetween(ix, p.a, p.b)?.wrap).toBe(true)
      expect([ix.area.get(p.a)!.kind, ix.area.get(p.b)!.kind]).not.toContain('land')
    }
    expect(joined(start(37))).toBe(0)
  })

  it('a running game gets them when it moves to these rules', () => {
    const s = start(37)
    const ctx = contextFor(s, createRandom('southern-seas', 1))
    takeOnRules(ctx, 37, 38)
    expect(PAIRS.every((p) => borderBetween(indexMap(ctx.g.map), p.a, p.b))).toBe(true)
  })

  it('they share an edge on the grid map', () => {
    const g = gridFor('ce-world')!
    for (const p of PAIRS) expect(sharedEdges(g, p.a, p.b).length, `${p.a}-${p.b}`).toBeGreaterThan(0)
  })
})
