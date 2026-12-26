// Rules version 50 (engine/map.ts LATE_BORDERS, RULES.md AMBIG-58): Cis-Alpine
// borders Illyria by land at the head of the Adriatic, as printed. Older games
// play on without the border until they move to these rules.

import { createNewGame, createRandom, registerGame } from '@game-platform/sdk'
import { seatPlayers } from '@game-platform/sdk/testing'
import { describe, expect, it } from 'vitest'
import { borderBetween, indexMap } from '../engine/map.ts'
import { takeOnRules } from '../engine/rulesUpdates.ts'
import { contextFor, gameDefinition, gameDefinitionV49, type GameState } from '../rules.ts'
import { testRandom } from '../testing.ts'
import { gridFor, sharedEdges } from '../view/grid/gridLayout.ts'

registerGame(gameDefinition)
registerGame(gameDefinitionV49)

const start = (rulesVersion: number) =>
  createNewGame({ gameId: 'g', gameType: gameDefinition.id, rulesVersion, playMode: 'hotseat', options: { map: 'ce', cardSets: ['ce'] }, players: seatPlayers(3), setupRandom: testRandom(1) }) as GameState
const border = (s: GameState) => borderBetween(indexMap(s.game.map), 'cisalpine', 'illyria')

describe('Cis-Alpine and Illyria (rules version 50)', () => {
  it('border by land in a new game, not in an older one', () => {
    expect(border(start(50))).toEqual({ a: 'cisalpine', b: 'illyria' })
    expect(border(start(49))).toBeUndefined()
  })

  it('do so in a running game once it moves to these rules', () => {
    const ctx = contextFor(start(49), createRandom('illyria', 1))
    takeOnRules(ctx, 49, 50)
    expect(ctx.g.map).toEqual(start(50).game.map)
  })

  it('touch on both grids, where the Alps don’t reach the sea', () => {
    for (const old of [false, true]) {
      const g = gridFor('ce-world', old)!
      expect(sharedEdges(g, 'cisalpine', 'illyria').length).toBeGreaterThan(0)
      expect(sharedEdges(g, 'alps', 'centralMediterranean')).toEqual([])
    }
  })
})
