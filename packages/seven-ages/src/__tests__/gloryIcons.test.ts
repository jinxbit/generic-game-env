// The cards' area glory icons as printed (rules version 14): green continents
// on a yellow-green disc are land areas, blue continents are sea and ocean
// areas, green continents on light blue (green and blue together) are total
// areas. The first transcription had land and total swapped on most cards;
// a game started before version 14 keeps scoring those icons, so it replays
// exactly as it was played (data/cards/ce/gloryBeforeV14.ts).

import { describe, expect, it } from 'vitest'
import { createNewGame, registerGame } from '@game-platform/sdk'
import { cardById } from '../data/cards/index.ts'
import { CE_ID_BASE } from '../data/cards/ce/index.ts'
import { CE_GLORY_BEFORE_V14 } from '../data/cards/ce/gloryBeforeV14.ts'
import { gloryIconsOf } from '../engine/harvest.ts'
import { contextFor, gameDefinition, gameDefinitionV12, gameDefinitionV13, type GameState } from '../rules.ts'
import { seatPlayers } from '@game-platform/sdk/testing'
import { testRandom } from '../testing.ts'
import type { GloryCategory } from '../types.ts'

const areas = (glory: GloryCategory[]) => glory.filter((c) => c.kind === 'areas' || c.kind === 'nonEuropean').map((c) => `${c.kind === 'areas' ? c.region : 'nonEuropean'}:${c.areaKind}${c.n}`)

function started(definition: typeof gameDefinition): GameState {
  registerGame(definition)
  return createNewGame({ gameId: 'game_1', gameType: definition.id, rulesVersion: definition.rulesVersion, playMode: 'live', options: { map: 'ce', cardSets: ['ce'] }, players: seatPlayers(2), setupRandom: testRandom(1) }) as GameState
}

describe('area glory icons', () => {
  it('reads each card as printed', () => {
    // Early Finns (c94): EUR and World, both green on yellow-green — land areas.
    expect(areas(cardById(CE_ID_BASE + 94).empire.glory)).toEqual(['europe:land1', 'world:land1'])
    // Hellenes (c5): World in blue — sea and ocean areas.
    expect(areas(cardById(CE_ID_BASE + 5).empire.glory)).toEqual(['world:sea2'])
    // Pharaonic Egyptians (c1): AFR and World, green on light blue — total areas.
    expect(areas(cardById(CE_ID_BASE + 1).empire.glory)).toEqual(['africa:all1', 'world:all2'])
    // Ottomans (c28): the second icon is the crossed-out Europe — non-European areas.
    expect(areas(cardById(CE_ID_BASE + 28).empire.glory)).toEqual(['europe:all2', 'nonEuropean:all2'])
  })

  it('keeps the first transcription for games started before rules version 14', () => {
    expect(areas(cardById(CE_ID_BASE + 94).empire.gloryBeforeV14!)).toEqual(['europe:all1', 'world:all1'])
    expect(areas(cardById(CE_ID_BASE + 1).empire.gloryBeforeV14!)).toEqual(['africa:land1', 'world:all2'])
    expect(cardById(CE_ID_BASE + 5).empire.gloryBeforeV14).toBeUndefined()
    // Only cards whose areas changed carry one.
    for (const no of Object.keys(CE_GLORY_BEFORE_V14)) expect(cardById(CE_ID_BASE + Number(no)).empire.gloryBeforeV14).toBeDefined()
  })

  it('scores the printed icons from version 14, the old ones under 12 and 13', () => {
    const finns = cardById(CE_ID_BASE + 94)
    const v14 = started(gameDefinition)
    expect(gameDefinition.rulesVersion).toBeGreaterThanOrEqual(14)
    expect(v14.game.printedAreaIcons).toBe(true)
    expect(areas(gloryIconsOf(contextFor(v14, null), finns))).toEqual(['europe:land1', 'world:land1'])
    for (const d of [gameDefinitionV12, gameDefinitionV13]) {
      const old = started(d)
      expect(old.game.printedAreaIcons).toBeUndefined()
      expect(areas(gloryIconsOf(contextFor(old, null), finns))).toEqual(['europe:all1', 'world:all1'])
    }
  })
})
