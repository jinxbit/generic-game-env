// Rules version 19 (engine/map.ts LATE_BORDERS, RULES.md AMBIG-31): the
// printed CE map joins the Black Sea to the Eastern Mediterranean, which the
// first digitisation missed (Lior 2026-12-20). A new game's copy of the map
// has the border; a version 18 game replays without it, unless the room has
// the `lateBorders` option. The built-in map data itself is unchanged
// (builtInMapsFrozen.test.ts).

import { createNewGame, registerGame } from '@game-platform/sdk'
import { seatPlayers } from '@game-platform/sdk/testing'
import { describe, expect, it } from 'vitest'
import { MAPS } from '../data/maps/index.ts'
import { indexMap } from '../engine/map.ts'
import { gameDefinition, gameDefinitionV18, type GameState } from '../rules.ts'
import { newGame, testRandom } from '../testing.ts'

const joined = (s: GameState) => indexMap(s.game.map).neighbours.get('blackSea')!.includes('easternMediterranean')

describe('the Black Sea meets the Eastern Mediterranean (rules version 19)', () => {
  it('a new CE game has the border, both ways', () => {
    expect(gameDefinition.rulesVersion).toBeGreaterThanOrEqual(19)
    const s = newGame({ players: 2, options: { map: 'ce', cardSets: ['ce'] } })
    expect(joined(s)).toBe(true)
    expect(indexMap(s.game.map).neighbours.get('easternMediterranean')).toContain('blackSea')
    // The built-in map is left as it was.
    expect(indexMap(MAPS.ce.map).neighbours.get('blackSea')).not.toContain('easternMediterranean')
  })

  it('version 18 has no border, unless the room has the lateBorders option', () => {
    registerGame(gameDefinitionV18)
    const old = (options: Record<string, unknown>) =>
      createNewGame({ gameId: 'g', gameType: gameDefinition.id, rulesVersion: 18, playMode: 'live', options: { map: 'ce', cardSets: ['ce'], ...options }, players: seatPlayers(2), setupRandom: testRandom(1) }) as GameState
    expect(joined(old({}))).toBe(false)
    expect(joined(old({ lateBorders: true }))).toBe(true)
  })
})
