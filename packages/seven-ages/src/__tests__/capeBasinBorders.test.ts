// Rules version 43 (engine/map.ts LATE_BORDERS and FALSE_BORDERS, RULES.md
// AMBIG-52): the Cape Basin reaches round The Cape to Namibia, as printed, so
// it borders the seas west of it and The Cape doesn't. Older games play on
// with the borders they started with until they move to these rules.

import { createNewGame, createRandom, registerGame } from '@game-platform/sdk'
import { seatPlayers } from '@game-platform/sdk/testing'
import { describe, expect, it } from 'vitest'
import { indexMap } from '../engine/map.ts'
import { takeOnRules } from '../engine/rulesUpdates.ts'
import { contextFor, gameDefinition, gameDefinitionV42, type GameState } from '../rules.ts'
import { testRandom } from '../testing.ts'
import type { MapData } from '../types.ts'

registerGame(gameDefinition)
registerGame(gameDefinitionV42)

const start = (rulesVersion: number) =>
  createNewGame({ gameId: 'g', gameType: gameDefinition.id, rulesVersion, playMode: 'hotseat', options: { map: 'ce', cardSets: ['ce'] }, players: seatPlayers(3), setupRandom: testRandom(1) }) as GameState
const round = (map: MapData, id: string) => [...indexMap(map).neighbours.get(id)!].sort()

const PRINTED = {
  capeBasin: ['mozambiqueChannel', 'namibia', 'theCape', 'tristanDeCunha', 'westAfricanCoast'],
  theCape: ['botswana', 'capeBasin', 'mozambiqueChannel', 'namibia', 'zululand'],
  westAfricanCoast: ['angola', 'capeBasin', 'gabon', 'gulfOfGuinea', 'namibia', 'tristanDeCunha'],
}
const bordersOf = (map: MapData) => Object.fromEntries(Object.keys(PRINTED).map((id) => [id, round(map, id)]))

describe('the borders of the Cape Basin (rules version 43)', () => {
  it('a new game has the printed ones, an older one those it started with', () => {
    expect(bordersOf(start(43).game.map)).toEqual(PRINTED)
    const old = start(42).game.map
    expect(round(old, 'capeBasin')).toEqual(['mozambiqueChannel', 'theCape'])
    expect(round(old, 'theCape')).toContain('westAfricanCoast')
    expect(round(old, 'theCape')).toContain('tristanDeCunha')
  })

  it('a running game gets them when it moves to these rules', () => {
    const ctx = contextFor(start(42), createRandom('cape', 1))
    takeOnRules(ctx, 42, 43)
    expect(bordersOf(ctx.g.map)).toEqual(PRINTED)
    expect(new Set(ctx.g.map.borders.map((b) => [b.a, b.b].sort().join()))).toEqual(new Set(start(43).game.map.borders.map((b) => [b.a, b.b].sort().join())))
  })
})
