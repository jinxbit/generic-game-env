// Rules version 38 (engine/map.ts LATE_BORDERS, RULES.md AMBIG-48): the
// borders of the Tasman Sea and New Zealand that the printed map shows and
// the first digitisation missed. Older games play on without them until they
// move to these rules. The southern seas stay apart round the edge of the map.

import { createNewGame, createRandom, registerGame } from '@game-platform/sdk'
import { seatPlayers } from '@game-platform/sdk/testing'
import { describe, expect, it } from 'vitest'
import { borderBetween, indexMap, LATE_BORDERS } from '../engine/map.ts'
import { takeOnRules } from '../engine/rulesUpdates.ts'
import { contextFor, gameDefinition, gameDefinitionV37, type GameState } from '../rules.ts'
import { testRandom } from '../testing.ts'
import type { MapData } from '../types.ts'
import { gridFor } from '../view/grid/gridLayout.ts'

registerGame(gameDefinition)
registerGame(gameDefinitionV37)

const PAIRS = LATE_BORDERS['ce-world'].filter((b) => b.since === 38)
const start = (rulesVersion: number) =>
  createNewGame({ gameId: 'g', gameType: gameDefinition.id, rulesVersion, playMode: 'hotseat', options: { map: 'ce', cardSets: ['ce'] }, players: seatPlayers(3), setupRandom: testRandom(1) }) as GameState
const joined = (map: MapData) => PAIRS.filter((p) => borderBetween(indexMap(map), p.a, p.b)).length

describe('the borders of the Tasman Sea and New Zealand (rules version 38)', () => {
  it('a new game has them, an older one does not', () => {
    expect(PAIRS).toHaveLength(5)
    expect(joined(start(38).game.map)).toBe(5)
    expect(joined(start(37).game.map)).toBe(0)
  })

  it('a running game gets them when it moves to these rules', () => {
    const ctx = contextFor(start(37), createRandom('tasman', 1))
    takeOnRules(ctx, 37, 38)
    expect(joined(ctx.g.map)).toBe(5)
  })

  it('nothing crosses the barrier lines of the grid map', () => {
    const ix = indexMap(start(38).game.map)
    for (const [a, b] of gridFor('ce-world')!.barriers) expect(borderBetween(ix, a, b), `${a}-${b}`).toBeUndefined()
  })
})
