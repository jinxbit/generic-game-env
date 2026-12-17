// Rules version 17 (`GameData.templesStay`, RULES.md AMBIG-29): temples stay
// on the map until an empire destroys one. A discarded empire's temples no
// longer leave with it (Lior 2026-12-17), and a temple in a liberated area
// becomes the liberator's. Version 16 games replay with the old reading, and
// an earlier room can take the new one on with the `templesStay` option.

import { createNewGame, createRandom, registerGame } from '@game-platform/sdk'
import { seatPlayers } from '@game-platform/sdk/testing'
import { describe, expect, it } from 'vitest'
import type { Ctx } from '../engine/context.ts'
import { discardEmpire } from '../engine/upkeep.ts'
import { contextFor, gameDefinition, gameDefinitionV16, type GameState } from '../rules.ts'
import { newGame, testRandom } from '../testing.ts'
import type { Empire } from '../types.ts'

function world(state: GameState = newGame({ players: 2, options: { map: 'ce', cardSets: ['ce'], deusVult: true } })): Ctx {
  return contextFor(state, createRandom('temples-stay', 1))
}

function raise(ctx: Ctx, id: string, areas: string[]): Empire {
  const e = { id, cardId: 1001, owner: 'p1', counterSet: 'red-dark', name: id, capital: null } as unknown as Empire
  ctx.g.empires[id] = e
  for (const area of areas) {
    ctx.g.areas[area].heldBy = id
    ctx.g.units[`u-${id}-${area}`] = { id: `u-${id}-${area}`, empireId: id, type: 'spear', set: e.counterSet, area, mp: 0 }
  }
  return e
}

const lands = (ctx: Ctx, n: number) => ctx.g.map.areas.filter((a) => a.kind === 'land' && !ctx.g.areas[a.id].heldBy).slice(0, n).map((a) => a.id)

describe('temples stay until destroyed (rules version 17)', () => {
  it('a discarded empire leaves its temples on the map', () => {
    const ctx = world()
    expect(gameDefinition.rulesVersion).toBeGreaterThanOrEqual(17)
    expect(ctx.g.templesStay).toBe(true)
    const [a, b] = lands(ctx, 2)
    const e = raise(ctx, 'e1', [a])
    ctx.g.areas[a].temple = { religion: 'islam', empireId: e.id }
    ctx.g.areas[b].temple = { religion: 'judaism', empireId: e.id }
    raise(ctx, 'e2', [b])
    discardEmpire(ctx, e, 'test')
    expect(ctx.g.areas[a].temple).toEqual({ religion: 'islam', empireId: 'e1' })
    // A temple in an area someone else holds is now theirs.
    expect(ctx.g.areas[b].temple).toEqual({ religion: 'judaism', empireId: 'e2' })
  })

  it('version 16 still removes them, unless the room has the templesStay option', () => {
    registerGame(gameDefinitionV16)
    const old = (options: Record<string, unknown>) =>
      createNewGame({ gameId: 'g', gameType: gameDefinition.id, rulesVersion: 16, playMode: 'live', options: { map: 'ce', cardSets: ['ce'], deusVult: true, ...options }, players: seatPlayers(2), setupRandom: testRandom(1) }) as GameState
    const v16 = world(old({}))
    expect(v16.g.templesStay).toBeUndefined()
    const [a] = lands(v16, 1)
    const e = raise(v16, 'e1', [a])
    v16.g.areas[a].temple = { religion: 'islam', empireId: e.id }
    discardEmpire(v16, e, 'test')
    expect(v16.g.areas[a].temple).toBeNull()
    expect(world(old({ templesStay: true })).g.templesStay).toBe(true)
  })
})
