// Crack Trader's timing (rules version 22, GameData.crackTraderAtTrade, RULES.md
// AMBIG-34): "play at the start of a trade" is read as once the partner is
// chosen, before any card is put up, so the partner can decide knowing it
// trades. The other trade cards stay at the start of the Trade action.

import { createRandom } from '@game-platform/sdk'
import { describe, expect, it } from 'vitest'
import { CE_CARDS, CE_ID_BASE } from '../data/cards/ce/index.ts'
import { firstLevelOf } from '../data/progress.ts'
import type { Ctx } from '../engine/context.ts'
import { playEvent } from '../engine/events.ts'
import { takeOnRules } from '../engine/rulesUpdates.ts'
import { beginTurn, resumeWindow, runAction } from '../engine/turn.ts'
import { passWindow, windowCards } from '../engine/windows.ts'
import { tradeCard, tradeWith } from '../engine/trade.ts'
import { answerReaction, contextFor, pendingOf } from '../rules.ts'
import { newGame } from '../testing.ts'
import type { Empire } from '../types.ts'

const card = (no: number) => CE_ID_BASE + no
const CRACK_TRADER = 98
const JOINT_VENTURE = 85
const BAD_AUGURY = 15

function raise(ctx: Ctx, no: number, owner: string, area: string): Empire {
  const id = `e${no}`
  const e: Empire = {
    id, cardId: card(no), owner, counterSet: owner === 'p2' ? 'blue-dark' : 'red-dark',
    name: CE_CARDS.find((c) => c.id === card(no))!.empire.name, level: firstLevelOf(2), money: 10,
    capital: null, homeland: area, elites: 0, cardArtefacts: [], plusGo: 0, plusGoUsedTurn: 0,
    noCavalry: false, noShips: false, usedWildTurn: 0, tradedTurn: 0, startedTurn: 0, startAge: 2, lostAreaTurn: 0,
    defendedAgainst: [], renouncedReligions: [], passed49At: null,
  }
  ctx.g.empires[id] = e
  ctx.g.areas[area].heldBy = id
  ctx.g.units[`u${no}`] = { id: `u${no}`, empireId: id, type: 'spear', set: e.counterSet, area, mp: 0 }
  return e
}

function trading(atTrade: boolean, holder = 'p2', more: number[] = []) {
  const s = newGame({ players: 3, playMode: 'hotseat', options: { map: 'ce', cardSets: ['ce'] } })
  const ctx = contextFor(s, createRandom('crack-trader', 1))
  for (const p of Object.values(ctx.g.players)) p.hand = []
  ctx.g.firstPlayer = 'p1'
  ctx.g.crackTraderAtTrade = atTrade
  const e = raise(ctx, 40, 'p1', 'egypt')
  const x = raise(ctx, 41, 'p2', 'palestine')
  const marker = { id: 'mt', owner: 'p1', face: 'trade' as const, empireId: e.id, flipped: true, usedAs: null }
  ctx.g.markers.push(marker)
  ctx.g.players[holder].hand.push(card(CRACK_TRADER), ...more.map(card))
  ctx.g.players.p1.hand.push(card(1), card(2))
  ctx.g.players.p2.hand.push(card(3), card(4))
  runAction(ctx, marker, 'trade')
  return { ctx, e, x }
}

const pass = (ctx: Ctx) => passWindow(ctx, ctx.g.window!.asked[0], (c, w) => resumeWindow(c, w))
const trade = (ctx: Ctx) => {
  const st = ctx.g.step
  if (st.kind !== 'trade') throw new Error('no trade')
  return st.trade
}

describe('Crack Trader once the partner is chosen (rules version 22)', () => {
  it('is not asked at the start of the Trade, but once the partner is chosen, before the cards', () => {
    const { ctx, e, x } = trading(true)
    expect(ctx.g.window).toBeUndefined()
    expect(ctx.g.step.kind).toBe('tradePartner')
    tradeWith(ctx, 'p1', x.id)
    expect(ctx.g.window?.moment).toBe('tradeBegun')
    expect(pendingOf(ctx.g)).toEqual(['p2'])
    expect(windowCards(ctx, 'p2', 'tradeBegun')).toEqual([card(CRACK_TRADER)])
    playEvent(ctx, 'p2', card(CRACK_TRADER), e.id)
    pass(ctx)
    expect(ctx.g.window).toBeUndefined()
    tradeCard(ctx, 'p1', trade(ctx).prompt, card(1))
    tradeCard(ctx, 'p2', trade(ctx).prompt, card(3))
    const r = trade(ctx).result!
    const winner = r.winner
    if (winner && winner !== 'deck' && r.advanced[winner]) expect((r.why?.[winner] ?? []).some((w) => /Crack Trader/.test(w.why))).toBe(true)
  })

  it('can no longer be played at the start of the Trade; the other trade cards still can', () => {
    const { ctx, e } = trading(true, 'p1', [JOINT_VENTURE])
    expect(ctx.g.window?.moment).toBe('tradeStart')
    expect(windowCards(ctx, 'p1', 'tradeStart')).toEqual([card(JOINT_VENTURE)])
    expect(() => playEvent(ctx, 'p1', card(CRACK_TRADER), e.id)).toThrow(/partner is chosen/)
  })

  it('the trader holding it is asked too, once it has chosen the partner', () => {
    const { ctx, e, x } = trading(true, 'p1')
    expect(ctx.g.window).toBeUndefined()
    tradeWith(ctx, 'p1', x.id)
    expect(ctx.g.window?.asked).toEqual(['p1'])
    playEvent(ctx, 'p1', card(CRACK_TRADER), e.id)
    expect(ctx.g.players.p1.hand).not.toContain(card(CRACK_TRADER))
  })

  it('before version 22 it is still asked at the start of the Trade', () => {
    const { ctx, x } = trading(false)
    expect(ctx.g.window?.moment).toBe('tradeStart')
    expect(windowCards(ctx, 'p2', 'tradeStart')).toEqual([card(CRACK_TRADER)])
    pass(ctx)
    tradeWith(ctx, 'p1', x.id)
    expect(ctx.g.window).toBeUndefined()
  })

  it('played under the old rules and waiting for an answer, it still works when the rules change meanwhile', () => {
    const { ctx, e } = trading(false, 'p2', [])
    ctx.g.players.p1.hand.push(card(BAD_AUGURY))
    expect(ctx.g.window?.moment).toBe('tradeStart')
    playEvent(ctx, 'p2', card(CRACK_TRADER), e.id)
    expect(ctx.g.reaction?.asked).toEqual(['p1'])
    takeOnRules(ctx, 21, 22)
    answerReaction(ctx, 'p1', undefined)
    expect(ctx.g.reaction).toBeUndefined()
    expect(e.eventEffects?.some((x) => x.effect === 'crackTrader')).toBe(true)
  })

  it('crackTraderFromTurn turns it on at the start of that turn', () => {
    const { ctx } = trading(false)
    ctx.g.window = undefined
    ctx.opts.crackTraderFromTurn = ctx.g.turn + 1
    beginTurn(ctx)
    expect(ctx.g.crackTraderAtTrade).toBe(true)
  })
})
