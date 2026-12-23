// Rules version 27 (GameData.halvedDisorder, RULES.md AMBIG-39): the bonus for
// the opponent's conflict disorder markers. The numbers for the big rounds are
// the rulebook's France against Russia battle. Positions are arranged by hand
// on the engine's working copy, as in moreSpecials.test.ts.

import { createRandom } from '@game-platform/sdk'
import { describe, expect, it } from 'vitest'
import { CE_ID_BASE } from '../data/cards/ce/index.ts'
import { firstLevelOf } from '../data/progress.ts'
import { commit } from '../engine/conflict.ts'
import type { Ctx } from '../engine/context.ts'
import { ix } from '../engine/query.ts'
import { beginTurn } from '../engine/turn.ts'
import { contextFor, gameDefinition, gameDefinitionV26 } from '../rules.ts'
import { newGame } from '../testing.ts'
import type { ConflictSide, Empire } from '../types.ts'

function world(halved: boolean): Ctx {
  const ctx = contextFor(newGame({ players: 2, options: { map: 'ce', cardSets: ['ce'] } }), createRandom('halved-disorder', 1))
  if (!halved) delete ctx.g.halvedDisorder
  return ctx
}

function raise(ctx: Ctx, no: number, owner: string, age: number, counterSet: Empire['counterSet']): Empire {
  const e: Empire = {
    id: `e${no}`,
    cardId: CE_ID_BASE + no,
    owner,
    counterSet,
    name: `Empire ${no}`,
    level: firstLevelOf(age),
    money: 10,
    capital: null,
    homeland: null,
    elites: 0,
    cardArtefacts: [],
    plusGo: 0,
    plusGoUsedTurn: 0,
    noCavalry: false,
    noShips: false,
    usedWildTurn: 0,
    tradedTurn: 0,
    startedTurn: 0,
    startAge: age,
    lostAreaTurn: 0,
    defendedAgainst: [],
    renouncedReligions: [],
    passed49At: null,
  }
  ctx.g.empires[e.id] = e
  return e
}

const side = (e: Empire, conflictDisorder: number, card: number): ConflictSide => ({ empireId: e.id, player: e.owner, card, redrawn: false, committed: [], setAside: [], tactician: false, conflictDisorder, lost: 0, total: null, ready: false })

/** One round in a forest: France (dark blue) attacks Russia (light green). What each side adds for the other's markers. */
function bonuses(french: string[], russian: string[], markers: { french: number; russian: number }, halved = true) {
  const ctx = world(halved)
  const area = ctx.g.map.areas.find((a) => a.kind === 'land' && !ctx.g.areas[a.id].heldBy)!.id
  ix(ctx).area.get(area)!.terrain = 'forest'
  const france = raise(ctx, 32, 'p1', 5, 'blue-dark')
  const russia = raise(ctx, 34, 'p2', 4, 'green-light')
  ctx.g.areas[area].heldBy = russia.id
  let n = 0
  const put = (e: Empire, type: string) => {
    const id = `test-u${++n}`
    ctx.g.units[id] = { id, empireId: e.id, type, set: e.counterSet, area, mp: 0 }
    return id
  }
  const attackers = french.map((type) => put(france, type))
  const defenders = russian.map((type) => put(russia, type))
  // Troops held back, so the battle goes on after the round.
  for (const e of [france, france, russia, russia]) put(e, 'spear')
  const c = { area, round: 1, active: side(france, markers.french, CE_ID_BASE + 1), defender: side(russia, markers.russian, CE_ID_BASE + 2), sub: 'commit' as const, prompt: 1, retreatAsked: { active: false, defender: false }, log: [], duringStart: false, controllerBefore: null }
  ctx.g.step = { kind: 'conflicts', marker: 'mk', player: 'p1', empireId: france.id, areas: [], conflict: c, after: 'move' }
  commit(ctx, 'p1', 1, attackers, false, false)
  commit(ctx, 'p2', 1, defenders, false, false)
  const round = (c.log as { active: { detail?: { modifiers: { label: string; value: number }[] } }; defender: { detail?: { modifiers: { label: string; value: number }[] } } }[])[0]
  const of = (key: 'active' | 'defender') => round[key].detail!.modifiers.find((m) => m.label === 'opponent’s conflict disorder')?.value ?? 0
  return { french: of('active'), russian: of('defender') }
}

describe('the bonus for the opponent’s conflict disorder', () => {
  const army = ['rifle', 'knight', 'knight', 'cannon', 'cannon']
  const grande = ['rifle', 'rifle', 'artillery', 'horseArtillery']

  it('adds the best front and best support value committed, per marker, as in the rulebook’s battle', () => {
    expect(bonuses(['rifle', 'artillery', 'knight'], army, { french: 1, russian: 0 })).toEqual({ french: 0, russian: 11 })
    expect(bonuses(grande, army, { french: 2, russian: 1 })).toEqual({ french: 14, russian: 22 })
  })

  it('counts both values of a lone unit', () => {
    expect(bonuses(grande, ['ltHorse'], { french: 1, russian: 0 }).russian).toBe(3)
  })

  it('halves the front value too when foot units meet only cavalry', () => {
    expect(bonuses(['rifle', 'rifle'], ['knight'], { french: 0, russian: 1 }).french).toBe(3 + 3)
    expect(bonuses(['rifle', 'rifle'], ['knight'], { french: 0, russian: 2 }).french).toBe(12)
    expect(bonuses(['rifle', 'rifle'], ['knight', 'rifle'], { french: 0, russian: 1 }).french).toBe(6 + 3)
  })

  it('keeps the full front value before version 27', () => {
    expect(bonuses(['rifle', 'rifle'], ['knight'], { french: 0, russian: 1 }, false).french).toBe(6 + 3)
  })
})

describe('which games halve it', () => {
  it('new games do; version 26 stays registered without it', () => {
    expect(gameDefinition.rulesVersion).toBeGreaterThanOrEqual(27)
    expect(gameDefinitionV26.rulesVersion).toBe(26)
    expect(newGame({}).game.halvedDisorder).toBe(true)
  })

  it('an older game takes it on from the turn its option names', () => {
    const ctx = world(false)
    ctx.opts = { ...ctx.opts, halvedDisorderFromTurn: ctx.g.turn + 2 }
    beginTurn(ctx)
    expect(ctx.g.halvedDisorder).toBeUndefined()
    beginTurn(ctx)
    expect(ctx.g.halvedDisorder).toBe(true)
  })
})
