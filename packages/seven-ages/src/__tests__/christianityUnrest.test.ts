// Rules version 44 (GameData.christianityUnrest, RULES.md AMBIG-53): an
// empire that gains Christianity, by its card, by adopting it or by a
// Religious leader starting it, has its capital disordered.

import { createRandom } from '@game-platform/sdk'
import { describe, expect, it } from 'vitest'
import { CE_CARDS } from '../data/cards/ce/index.ts'
import { firstLevelOf } from '../data/progress.ts'
import { adopt, foundReligion, playArtefact, startWithArtefact } from '../engine/civilise.ts'
import type { Ctx } from '../engine/context.ts'
import { takeOnRules } from '../engine/rulesUpdates.ts'
import { contextFor } from '../rules.ts'
import { newGame } from '../testing.ts'
import type { Empire } from '../types.ts'

/** Two empires of p1 around Palestine in age 2, the first civilising, with its capital in Egypt. */
function world(cardArtefacts: string[] = []): { ctx: Ctx; e: Empire } {
  const ctx = contextFor(newGame({ players: 3, options: { map: 'ce', cardSets: ['ce'], artefactEffects: true } }), createRandom('christianity-card', 1))
  for (const p of Object.values(ctx.g.players)) p.hand = []
  const raise = (id: string, areas: string[], artefacts: string[]) => {
    const e: Empire = {
      id, cardId: CE_CARDS[0].id, owner: 'p1', counterSet: id === 'e1' ? 'red-dark' : 'blue-dark',
      name: id, level: firstLevelOf(2), money: 10,
      capital: areas[0], homeland: areas[0], elites: 0, cardArtefacts: artefacts, plusGo: 0, plusGoUsedTurn: 0,
      noCavalry: false, noShips: false, usedWildTurn: 0, tradedTurn: 0, startedTurn: 0, startAge: 2, lostAreaTurn: 0,
      defendedAgainst: [], renouncedReligions: [], passed49At: null,
    }
    ctx.g.empires[id] = e
    for (const area of areas) {
      ctx.g.areas[area].heldBy = id
      ctx.g.units[`u-${id}-${area}`] = { id: `u-${id}-${area}`, empireId: id, type: 'spear', set: e.counterSet, area, mp: 0 }
    }
    return e
  }
  const e = raise('e1', ['egypt', 'palestine'], cardArtefacts)
  ctx.g.step = { kind: 'civilise', marker: 'm1', player: 'p1', empireId: 'e1', stage: 0, used: [], leaderDraws: 0, drawnLeader: null, urbanised: [] }
  raise('e2', ['greece'], ['christianity'])
  return { ctx, e }
}

function play(ctx: Ctx, artefact = 'christianity'): void {
  const cardId = CE_CARDS.find((c) => c.artefact === artefact)!.id
  ctx.g.players.p1.hand.push(cardId)
  playArtefact(ctx, 'p1', cardId, 'e1', undefined, undefined, undefined)
}

const disordered = (ctx: Ctx) => Object.keys(ctx.g.areas).filter((a) => ctx.g.areas[a].disordered)

describe('gaining Christianity (rules version 44)', () => {
  it('disorders the capital when the card is played, and says why', () => {
    const { ctx, e } = world()
    play(ctx)
    expect(e.cardArtefacts).toEqual(['christianity'])
    expect(disordered(ctx)).toEqual(['egypt'])
    expect(ctx.g.chronicle.at(-1)!.text).toMatch(/falls into disorder: the coming of Christianity\.$/)
  })

  it('disorders it too when the religion is adopted or started by a leader', () => {
    const adopted = world()
    adopt(adopted.ctx, 'p1', 'christianity', 'e2', undefined)
    const founded = world()
    founded.ctx.g.leaders.l1 = { id: 'l1', counter: 'Re', name: 'Religious', types: ['religious'], named: false, empireId: 'e1', area: 'egypt' }
    foundReligion(founded.ctx, 'p1', 'christianity')
    for (const { ctx, e } of [adopted, founded]) {
      expect(e.cardArtefacts).toEqual(['christianity'])
      expect(disordered(ctx)).toEqual(['egypt'])
    }
  })

  it('spares a Socialist empire, one without a capital (the Crusaders at their start), and one gaining another religion', () => {
    const socialist = world(['socialism'])
    play(socialist.ctx)
    const none = world()
    none.e.capital = null
    startWithArtefact(none.ctx, none.e, 'christianity')
    const jewish = world()
    play(jewish.ctx, 'judaism')
    for (const { ctx } of [socialist, none, jewish]) expect(disordered(ctx)).toEqual([])
  })

  it('left the capital alone before, until a running game takes the new rules on', () => {
    const { ctx } = world()
    delete ctx.g.christianityUnrest
    play(ctx)
    expect(disordered(ctx)).toEqual([])
    const later = world().ctx
    delete later.g.christianityUnrest
    takeOnRules(later, 43, 44)
    play(later)
    expect(disordered(later)).toEqual(['egypt'])
  })
})
