// Rules version 21 (`GameData.discardForts`, RULES.md AMBIG-33): discarding an
// empire (09.002) takes its forts off the map with its other non-city markers,
// also where its units become kingdom units (09.003). Lior 2026-12-20, after
// the Qin's free start fort stayed in Shensi as a kingdom's. Version 20 games
// replay as before, and an earlier room can take it on with the `discardForts`
// option.

import { createNewGame, createRandom, registerGame } from '@game-platform/sdk'
import { seatPlayers } from '@game-platform/sdk/testing'
import { describe, expect, it } from 'vitest'
import type { Ctx } from '../engine/context.ts'
import { discardEmpire } from '../engine/upkeep.ts'
import { contextFor, gameDefinition, gameDefinitionV20, type GameState } from '../rules.ts'
import { newGame, testRandom } from '../testing.ts'
import type { AreaId, Empire } from '../types.ts'

const options = { map: 'ce', cardSets: ['ce'], neutralKingdoms: true }

function world(state: GameState = newGame({ players: 2, options })): Ctx {
  return contextFor(state, createRandom('discard-forts', 1))
}

/** An empire holding two free land areas with a fort and a spear each. */
function raise(ctx: Ctx): { e: Empire; areas: AreaId[] } {
  const e = { id: 'e1', cardId: 1001, owner: 'p1', counterSet: 'red-dark', name: 'Testers', capital: null } as unknown as Empire
  ctx.g.empires[e.id] = e
  const areas = ctx.g.map.areas.filter((a) => a.kind === 'land' && !ctx.g.areas[a.id].heldBy && !Object.values(ctx.g.units).some((u) => u.area === a.id)).slice(0, 2).map((a) => a.id)
  for (const a of areas) {
    ctx.g.areas[a].heldBy = e.id
    ctx.g.areas[a].fort = true
    ctx.g.units[`u-${a}`] = { id: `u-${a}`, empireId: e.id, type: 'spear', set: e.counterSet, area: a, mp: 0 }
  }
  return { e, areas }
}

describe("a discarded empire's forts leave the map (rules version 21)", () => {
  it('takes the fort also where the units become a kingdom', () => {
    const ctx = world()
    expect(gameDefinition.rulesVersion).toBeGreaterThanOrEqual(21)
    expect(ctx.g.discardForts).toBe(true)
    const { e, areas } = raise(ctx)
    discardEmpire(ctx, e, 'test')
    for (const a of areas) {
      expect(ctx.g.areas[a].heldBy).toBe('kingdom')
      expect(ctx.g.areas[a].fort).toBe(false)
    }
  })

  it('version 20 lets the kingdom keep the fort, unless the room has the discardForts option', () => {
    registerGame(gameDefinitionV20)
    const old = (extra: Record<string, unknown>) =>
      createNewGame({ gameId: 'g', gameType: gameDefinition.id, rulesVersion: 20, playMode: 'live', options: { ...options, ...extra }, players: seatPlayers(2), setupRandom: testRandom(1) }) as GameState
    const v20 = world(old({}))
    expect(v20.g.discardForts).toBeUndefined()
    const { e, areas } = raise(v20)
    discardEmpire(v20, e, 'test')
    for (const a of areas) {
      expect(v20.g.areas[a].heldBy).toBe('kingdom')
      expect(v20.g.areas[a].fort).toBe(true)
    }
    expect(world(old({ discardForts: true })).g.discardForts).toBe(true)
  })
})
