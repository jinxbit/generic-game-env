// Rules version 20 (`GameData.kingdomPool`, RULES.md AMBIG-32): neutral
// kingdoms (Option 10) get only the black kingdom counters in the box
// (data/units.ts KINGDOM_MIX), per line. Lior 2026-12-20: "Is there a limit to
// the number of kingdom units? Because there should be." Version 19 games
// replay without the limit, and an earlier room can take it on with the
// `kingdomPool` option.

import { createNewGame, createRandom, registerGame } from '@game-platform/sdk'
import { seatPlayers } from '@game-platform/sdk/testing'
import { describe, expect, it } from 'vitest'
import { KINGDOM_MIX } from '../data/units.ts'
import type { Ctx } from '../engine/context.ts'
import { kingdomPoolLeft } from '../engine/query.ts'
import { discardEmpire } from '../engine/upkeep.ts'
import { contextFor, gameDefinition, gameDefinitionV19, type GameState } from '../rules.ts'
import { newGame, testRandom } from '../testing.ts'
import type { Empire } from '../types.ts'

const options = { map: 'ce', cardSets: ['ce'], neutralKingdoms: true }

function world(state: GameState = newGame({ players: 2, options })): Ctx {
  return contextFor(state, createRandom('kingdom-pool', 1))
}

const kingdomUnits = (ctx: Ctx, line?: string) => Object.values(ctx.g.units).filter((u) => u.empireId === 'kingdom' && (!line || u.type === line))

/** An empire with `n` units of `type`, one per free land area. */
function raise(ctx: Ctx, type: string, n: number): Empire {
  const e = { id: 'e1', cardId: 1001, owner: 'p1', counterSet: 'red-dark', name: 'Testers', capital: null } as unknown as Empire
  ctx.g.empires[e.id] = e
  const lands = ctx.g.map.areas.filter((a) => a.kind === 'land' && !ctx.g.areas[a.id].heldBy && !Object.values(ctx.g.units).some((u) => u.area === a.id)).slice(0, n)
  for (const a of lands) {
    ctx.g.areas[a.id].heldBy = e.id
    ctx.g.units[`u-${a.id}`] = { id: `u-${a.id}`, empireId: e.id, type, set: e.counterSet, area: a.id, mp: 0 }
  }
  return e
}

describe('kingdom units are limited to the black counters (rules version 20)', () => {
  it('a discarded empire leaves no more kingdom units than the line has counters', () => {
    const ctx = world()
    expect(gameDefinition.rulesVersion).toBeGreaterThanOrEqual(20)
    expect(ctx.g.kingdomPool).toBe(true)
    const before = kingdomUnits(ctx, 'archer').length
    expect(kingdomPoolLeft(ctx, 'archer')).toBe(KINGDOM_MIX.archer - before)
    raise(ctx, 'archer', KINGDOM_MIX.archer + 3)
    discardEmpire(ctx, ctx.g.empires.e1, 'test')
    expect(kingdomUnits(ctx, 'archer')).toHaveLength(KINGDOM_MIX.archer)
    expect(kingdomPoolLeft(ctx, 'archer')).toBe(0)
  })

  it('has no kingdom elephants', () => {
    const ctx = world()
    raise(ctx, 'elephant', 2)
    discardEmpire(ctx, ctx.g.empires.e1, 'test')
    expect(kingdomUnits(ctx, 'elephant')).toHaveLength(0)
  })

  it('version 19 has no limit, unless the room has the kingdomPool option', () => {
    registerGame(gameDefinitionV19)
    const old = (extra: Record<string, unknown>) =>
      createNewGame({ gameId: 'g', gameType: gameDefinition.id, rulesVersion: 19, playMode: 'live', options: { ...options, ...extra }, players: seatPlayers(2), setupRandom: testRandom(1) }) as GameState
    const v19 = world(old({}))
    expect(v19.g.kingdomPool).toBeUndefined()
    expect(kingdomPoolLeft(v19, 'archer')).toBe(Infinity)
    const before = kingdomUnits(v19, 'archer').length
    raise(v19, 'archer', KINGDOM_MIX.archer + 3)
    discardEmpire(v19, v19.g.empires.e1, 'test')
    expect(kingdomUnits(v19, 'archer')).toHaveLength(before + KINGDOM_MIX.archer + 3)
    expect(world(old({ kingdomPool: true })).g.kingdomPool).toBe(true)
  })
})

describe('a running room takes on the limit from a turn (kingdomPoolFromTurn)', () => {
  it('removes kingdom units over the counters at random, freeing emptied areas', async () => {
    const { trimKingdoms } = await import('../engine/upkeep.ts')
    registerGame(gameDefinitionV19)
    const v19 = world(createNewGame({ gameId: 'g', gameType: gameDefinition.id, rulesVersion: 19, playMode: 'live', options: { ...options, kingdomPoolFromTurn: 2 }, players: seatPlayers(2), setupRandom: testRandom(1) }) as GameState)
    raise(v19, 'archer', KINGDOM_MIX.archer + 3)
    discardEmpire(v19, v19.g.empires.e1, 'test')
    for (const u of kingdomUnits(v19, 'archer')) v19.g.areas[u.area].heldBy = 'kingdom'
    const before = kingdomUnits(v19, 'archer').map((u) => u.area)
    v19.g.kingdomPool = true
    trimKingdoms(v19)
    const after = kingdomUnits(v19, 'archer')
    expect(after).toHaveLength(KINGDOM_MIX.archer)
    for (const a of before) if (!after.some((u) => u.area === a)) expect(v19.g.areas[a].heldBy).toBeNull()
  })
})
