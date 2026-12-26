// Rules version 51 (engine/map.ts LATE_BORDERS, FALSE_BORDERS, LATE_ARROWS,
// RULES.md AMBIG-59): the last borders and crossing arrows of the CE map that
// differed from the printed one. Older games play on with theirs until they
// move to these rules.

import { createNewGame, createRandom, registerGame } from '@game-platform/sdk'
import { seatPlayers } from '@game-platform/sdk/testing'
import { describe, expect, it } from 'vitest'
import { borderBetween, indexMap } from '../engine/map.ts'
import { takeOnRules } from '../engine/rulesUpdates.ts'
import { contextFor, gameDefinition, gameDefinitionV50, gameDefinitionV51, gameDefinitionV52, gameDefinitionV53, gameDefinitionV54, type GameState } from '../rules.ts'
import { testRandom } from '../testing.ts'
import type { MapData } from '../types.ts'

registerGame(gameDefinition)
registerGame(gameDefinitionV50)
registerGame(gameDefinitionV51)
registerGame(gameDefinitionV52)
registerGame(gameDefinitionV53)
registerGame(gameDefinitionV54)

const start = (rulesVersion: number) =>
  createNewGame({ gameId: 'g', gameType: gameDefinition.id, rulesVersion, playMode: 'hotseat', options: { map: 'ce', cardSets: ['ce'] }, players: seatPlayers(3), setupRandom: testRandom(1) }) as GameState

const PRINTED: [string, string][] = [
  ['england', 'theFaeroes'],
  ['wales', 'theFaeroes'],
  ['norway', 'balticSea'],
  ['donBasin', 'blackSea'],
  ['gulfOfAlaska', 'beringSea'],
  ['seaOfJapan', 'japaneseCoast'],
  ['seaOfJapan', 'shikokuKyushu'],
  ['javaSea', 'bayOfBengal'],
  ['javaSea', 'northWestCape'],
  ['theSolomons', 'coralSea'],
  ['roaringForties', 'greatSouthernOcean'],
]
const NOT_PRINTED: [string, string][] = [
  ['scotland', 'bayOfBiscay'],
  ['sweden', 'northSea'],
  ['bismarckArchipelago', 'coralSea'],
]
const ARROWS: [string, string, string][] = [
  ['alaska', 'aleutianIs', 'beringSea'],
  ['papua', 'bismarckArchipelago', 'theSolomons'],
  ['bismarckArchipelago', 'solomons', 'theSolomons'],
]
const between = (map: MapData, a: string, b: string) => borderBetween(indexMap(map), a, b)

function expectPrinted(map: MapData) {
  for (const [a, b] of PRINTED) expect(between(map, a, b), `${a}-${b}`).toBeDefined()
  for (const [a, b] of NOT_PRINTED) expect(between(map, a, b), `${a}-${b}`).toBeUndefined()
  for (const [a, b, sea] of ARROWS) expect(between(map, a, b)?.arrow?.seas, `${a}-${b}`).toEqual([sea])
}

describe('the borders as printed (rules version 51)', () => {
  it('a new game has them', () => {
    expectPrinted(start(51).game.map)
  })

  it('an older game has those it started with', () => {
    const map = start(50).game.map
    for (const [a, b] of PRINTED) expect(between(map, a, b), `${a}-${b}`).toBeUndefined()
    for (const [a, b] of NOT_PRINTED) expect(between(map, a, b), `${a}-${b}`).toBeDefined()
    for (const [a, b] of ARROWS) expect(between(map, a, b)?.arrow?.seas, `${a}-${b}`).toHaveLength(2)
  })

  it('a running game gets them when it moves to these rules', () => {
    const ctx = contextFor(start(50), createRandom('printed', 1))
    takeOnRules(ctx, 50, 51)
    expectPrinted(ctx.g.map)
    expect(ctx.g.map).toEqual(start(51).game.map)
  })
})
