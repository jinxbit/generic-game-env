// Rules version 47 (engine/map.ts LATE_RIVERS and LATE_BORDERS, RULES.md
// AMBIG-56): the lower Don is a river between the Don Basin and the Caucasus,
// and Mordovia borders the Caucasus by land between the Don and the Volga.
// Older games play on with the map they started with until they move to these
// rules.

import { createNewGame, createRandom, registerGame } from '@game-platform/sdk'
import { seatPlayers } from '@game-platform/sdk/testing'
import { describe, expect, it } from 'vitest'
import { borderBetween, indexMap } from '../engine/map.ts'
import { riversOf } from '../engine/rivers.ts'
import { takeOnRules } from '../engine/rulesUpdates.ts'
import { contextFor, gameDefinition, gameDefinitionV46, type GameState } from '../rules.ts'
import { testRandom } from '../testing.ts'
import type { MapData } from '../types.ts'
import { MAP_EDGES } from '../view/mapShapes.ts'
import { gridFor, sharedEdges } from '../view/grid/gridLayout.ts'

registerGame(gameDefinition)
registerGame(gameDefinitionV46)

const start = (rulesVersion: number) =>
  createNewGame({ gameId: 'g', gameType: gameDefinition.id, rulesVersion, playMode: 'hotseat', options: { map: 'ce', cardSets: ['ce'] }, players: seatPlayers(3), setupRandom: testRandom(1) }) as GameState
const between = (map: MapData, a: string, b: string) => borderBetween(indexMap(map), a, b)
const don = (map: MapData) => riversOf(map).find((r) => r.includes('donBasin'))!.toSorted()

function expectPrinted(map: MapData) {
  expect(between(map, 'donBasin', 'caucasus')?.river).toBe(true)
  expect(between(map, 'mordovia', 'caucasus')).toEqual({ a: 'mordovia', b: 'caucasus' })
  expect(don(map)).toEqual(['caucasus', 'donBasin', 'mordovia'])
}

describe('the lower Don (rules version 47)', () => {
  it('a new game has the river and the land border, an older one neither', () => {
    expectPrinted(start(47).game.map)
    const old = start(46).game.map
    expect(between(old, 'donBasin', 'caucasus')).toEqual({ a: 'donBasin', b: 'caucasus' })
    expect(between(old, 'mordovia', 'caucasus')).toBeUndefined()
    expect(don(old)).toEqual(['donBasin', 'mordovia'])
  })

  it('a running game gets them when it moves to these rules', () => {
    const ctx = contextFor(start(46), createRandom('don', 1))
    takeOnRules(ctx, 46, 47)
    expectPrinted(ctx.g.map)
    expect(ctx.g.map).toEqual(start(47).game.map)
  })

  it('both are drawn: the river on the map, the borders on both grids', () => {
    expect(MAP_EDGES['ce-world']['donBasin|caucasus']).toBeDefined()
    for (const old of [false, true]) {
      const g = gridFor('ce-world', old)!
      for (const id of ['donBasin', 'mordovia', 'volga']) expect(sharedEdges(g, id, 'caucasus').length, id).toBeGreaterThan(0)
    }
  })
})
