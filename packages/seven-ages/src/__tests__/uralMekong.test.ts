// Rules version 49 (engine/map.ts LATE_RIVERS, RULES.md AMBIG-57): the Ural
// runs on beside Bashkir and the Mekong between Tong King and Burma, as
// printed. West Siberia and Yunnan, which they only touch with their ends, are
// no River areas.

import { createNewGame, createRandom, registerGame } from '@game-platform/sdk'
import { seatPlayers } from '@game-platform/sdk/testing'
import { describe, expect, it } from 'vitest'
import { artefactProblem } from '../engine/civilise.ts'
import { borderBetween, indexMap } from '../engine/map.ts'
import { riversOf } from '../engine/rivers.ts'
import { takeOnRules } from '../engine/rulesUpdates.ts'
import { contextFor, gameDefinition, gameDefinitionV48, type GameState } from '../rules.ts'
import { ARTEFACT_BY_ID } from '../data/artefacts.ts'
import { testRandom } from '../testing.ts'
import type { MapData } from '../types.ts'
import { MAP_EDGES } from '../view/mapShapes.ts'
import { gridFor, sharedEdges } from '../view/grid/gridLayout.ts'
import { game } from './artefactWorld.ts'

registerGame(gameDefinition)
registerGame(gameDefinitionV48)

const NEW: [string, string][] = [['bashkir', 'kalmyk'], ['bashkir', 'transOxiana'], ['tongKing', 'burma']]
const start = (rulesVersion: number) =>
  createNewGame({ gameId: 'g', gameType: gameDefinition.id, rulesVersion, playMode: 'hotseat', options: { map: 'ce', cardSets: ['ce'] }, players: seatPlayers(3), setupRandom: testRandom(1) }) as GameState
const wet = (map: MapData) => NEW.map(([a, b]) => !!borderBetween(indexMap(map), a, b)?.river)
const along = (map: MapData, area: string) => riversOf(map).find((r) => r.includes(area))!.toSorted()

describe('the Ural and the Mekong (rules version 49)', () => {
  it('a new game has them as printed, an older one as it started', () => {
    const map = start(49).game.map
    expect(wet(map)).toEqual([true, true, true])
    expect(along(map, 'kalmyk')).toEqual(['bashkir', 'kalmyk', 'transOxiana', 'volga'])
    expect(along(map, 'siam')).toEqual(['burma', 'cambodia', 'champa', 'siam', 'tongKing'])
    const old = start(48).game.map
    expect(wet(old)).toEqual([false, false, false])
    expect(along(old, 'kalmyk')).toEqual(['kalmyk', 'volga'])
  })

  it('a running game gets them when it moves to these rules', () => {
    const ctx = contextFor(start(48), createRandom('ural', 1))
    takeOnRules(ctx, 48, 49)
    expect(ctx.g.map).toEqual(start(49).game.map)
  })

  it('Irrigation goes on Bashkir, not on West Siberia', () => {
    const ctx = contextFor(game('civilise', { areas: ['westSiberia', 'bashkir'] }, { areas: ['greece'] }), createRandom('ural', 1))
    const problem = (area: string) => artefactProblem(ctx, ARTEFACT_BY_ID.irrigation, ctx.g.empires.e1, { area })
    expect(problem('bashkir')).toBeNull()
    expect(problem('westSiberia')).toMatch(/River area/)
  })

  it('are drawn on the map and both grids', () => {
    for (const [a, b] of NEW) {
      expect(MAP_EDGES['ce-world'][`${a}|${b}`]).toBeDefined()
      for (const old of [false, true]) expect(sharedEdges(gridFor('ce-world', old)!, a, b).length, `${a}-${b}`).toBeGreaterThan(0)
    }
  })
})
