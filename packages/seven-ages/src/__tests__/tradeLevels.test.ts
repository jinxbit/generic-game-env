// Why a trade gains its levels (Lior, 20 Dec 2026: "why is Benin advancing
// only one level and not 2?"): the trade result lists each part (won, started
// it, a more advanced partner, Autocracy…), and the parts add up to the levels.

import { describe, expect, it } from 'vitest'
import { CE_CARDS, CE_ID_BASE } from '../data/cards/ce/index.ts'
import { firstLevelOf } from '../data/progress.ts'
import type { Ctx } from '../engine/context.ts'
import { tradeCard, tradeWith } from '../engine/trade.ts'
import { contextFor } from '../rules.ts'
import { newGame } from '../testing.ts'
import type { Empire, Step, TradeResult } from '../types.ts'

function world(): Ctx {
  return contextFor(newGame({ players: 2, options: { map: 'ce', cardSets: ['ce'], artefactEffects: true } }), null)
}

function raise(ctx: Ctx, no: number, owner: string, level: number, cardArtefacts: string[] = []): Empire {
  const area = ctx.g.map.areas.find((a) => a.kind === 'land' && !ctx.g.areas[a.id].heldBy)!.id
  const e = {
    id: `e${no}`,
    cardId: CE_ID_BASE + no,
    owner,
    counterSet: owner === 'p2' ? 'blue-dark' : 'red-dark',
    name: CE_CARDS.find((c) => c.id === CE_ID_BASE + no)!.empire.name,
    level,
    money: 10,
    capital: null,
    homeland: area,
    elites: 0,
    cardArtefacts,
    plusGo: 0,
    plusGoUsedTurn: 0,
    noCavalry: false,
    noShips: false,
    usedWildTurn: 0,
    tradedTurn: 0,
    startedTurn: 0,
    startAge: 2,
    lostAreaTurn: 0,
    defendedAgainst: [],
    renouncedReligions: [],
    passed49At: null,
  } as Empire
  ctx.g.empires[e.id] = e
  ctx.g.areas[area].heldBy = e.id
  ctx.g.units[`u${no}`] = { id: `u${no}`, empireId: e.id, type: 'spear', set: e.counterSet, area, mp: 0 }
  return e
}

const byValue = (v: number, not: number[] = []) => CE_CARDS.find((c) => c.value === v && !not.includes(c.id))!.id

/** p1's empire `e` starts a trade with `partner` and wins it (7 against 0); the revealed result. */
function win(ctx: Ctx, e: Empire, partner: Empire): TradeResult {
  const mine = byValue(7)
  const theirs = byValue(0, [mine])
  ctx.g.players.p1.hand = [mine]
  ctx.g.players.p2.hand = [theirs]
  ctx.g.markers = [{ id: 'mk', owner: 'p1', face: 'trade', empireId: e.id, flipped: true, usedAs: null }]
  ctx.g.step = { kind: 'tradePartner', marker: 'mk', player: 'p1', empireId: e.id }
  tradeWith(ctx, 'p1', partner.id)
  const step = (): Step => ctx.g.step
  const now = step()
  const prompt = now.kind === 'trade' ? now.trade.prompt : 0
  tradeCard(ctx, 'p1', prompt, mine)
  tradeCard(ctx, 'p2', prompt, theirs)
  const after = step()
  if (after.kind !== 'trade' || !after.trade.result) throw new Error('no trade result')
  return after.trade.result
}

const total = (r: TradeResult, id: string) => (r.why?.[id] ?? []).reduce((a, p) => a + p.n, 0)

describe('trade level breakdown', () => {
  it('Autocracy takes 1 off a trade it starts against a less advanced partner (Benin vs Saxons, ULU5V turn 20)', () => {
    const ctx = world()
    const e = raise(ctx, 63, 'p1', firstLevelOf(2) + 3, ['autocracy'])
    const partner = raise(ctx, 64, 'p2', firstLevelOf(2))
    const r = win(ctx, e, partner)
    expect(r.advanced[e.id]).toBe(1)
    expect(r.why?.[e.id]?.map((p) => [p.n, p.why])).toEqual([
      [1, 'won the trade'],
      [1, 'started the trade'],
      [-1, 'Autocracy: a trade it starts gains 1 less'],
    ])
    expect(total(r, e.id)).toBe(r.advanced[e.id])
  })

  it('a more advanced partner adds a level, and the parts add up', () => {
    const ctx = world()
    const e = raise(ctx, 63, 'p1', firstLevelOf(2))
    const partner = raise(ctx, 64, 'p2', firstLevelOf(2) + 3)
    const r = win(ctx, e, partner)
    expect(r.advanced[e.id]).toBe(3)
    expect(r.why?.[e.id]?.map((p) => p.why)).toEqual(['won the trade', 'started the trade', `${partner.name} are more advanced`])
    expect(total(r, e.id)).toBe(3)
  })
})
