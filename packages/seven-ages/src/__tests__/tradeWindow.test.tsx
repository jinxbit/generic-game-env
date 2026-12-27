// The trade window shows each side's trade value with what makes it up, the
// levels it would gain by winning and its other effects (Lior, 27 Dec 2026:
// "show the trade number, its breakdown, and all other relevant effects").

import { createRandom } from '@game-platform/sdk'
import type { PlatformSlots } from '@game-platform/sdk/ui'
import { cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { CE_CARDS, CE_ID_BASE } from '../data/cards/ce/index.ts'
import { firstLevelOf } from '../data/progress.ts'
import { addActionEffect } from '../engine/cardEvents.ts'
import type { Ctx } from '../engine/context.ts'
import { levelsIfWon, tradeCard, tradeValue, tradeWith } from '../engine/trade.ts'
import { runAction } from '../engine/turn.ts'
import { contextFor, type GameState } from '../rules.ts'
import { arrange, newGame } from '../testing.ts'
import type { Empire, TradeState } from '../types.ts'
import { GameView } from '../view/GameView.tsx'
import { tradeSidePerks } from '../view/tradePerks.ts'

const platform: PlatformSlots = { title: 'Test game', menu: null, nextGame: null, history: null, reviewBanner: null, notices: null, chat: null, chatUnread: 0, log: <p>the log</p> }
if (!('ResizeObserver' in globalThis)) {
  ;(globalThis as Record<string, unknown>).ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
}
afterEach(cleanup)

const card = (no: number) => CE_ID_BASE + no
const byValue = (v: number, not: number[] = []) => CE_CARDS.find((c) => c.value === v && !not.includes(c.id))!.id
const HIGH = byValue(7)
const LOW = byValue(0)

function raise(ctx: Ctx, no: number, owner: string, area: string, level: number): Empire {
  const id = `e${no}`
  const e: Empire = {
    id, cardId: card(no), owner, counterSet: owner === 'p2' ? 'blue-dark' : 'red-dark',
    name: CE_CARDS.find((c) => c.id === card(no))!.empire.name, level, money: 10,
    capital: area, homeland: area, elites: 0, cardArtefacts: [], plusGo: 0, plusGoUsedTurn: 0,
    noCavalry: false, noShips: false, usedWildTurn: 0, tradedTurn: 0, startedTurn: 0, startAge: 4, lostAreaTurn: 0,
    defendedAgainst: [], renouncedReligions: [], passed49At: null,
  }
  ctx.g.empires[id] = e
  ctx.g.areas[area].heldBy = id
  ctx.g.units[`u${no}`] = { id: `u${no}`, empireId: id, type: 'spear', set: e.counterSet, area, mp: 0 }
  return e
}

/** p1's empire is about to choose p2's, more advanced, as its trade partner. */
function trading() {
  const state = newGame({ players: 3, playMode: 'hotseat', options: { map: 'ce', cardSets: ['ce'], artefactEffects: true } })
  const ctx = contextFor(state, createRandom('trade-window', 1))
  for (const p of Object.values(ctx.g.players)) p.hand = []
  ctx.g.players.p1.hand = [HIGH]
  ctx.g.players.p2.hand = [LOW]
  ctx.g.firstPlayer = 'p1'
  const e = raise(ctx, 40, 'p1', 'egypt', firstLevelOf(4))
  const x = raise(ctx, 41, 'p2', 'palestine', firstLevelOf(4) + 2)
  const marker = { id: 'mt', owner: 'p1', face: 'trade' as const, empireId: e.id, flipped: true, usedAs: 'trade' as const }
  ctx.g.markers.push(marker)
  runAction(ctx, marker, 'trade')
  const trade = (): TradeState => {
    if (ctx.g.step.kind !== 'trade') throw new Error('no trade')
    return ctx.g.step.trade
  }
  const give = (to: Empire, id: string) => void ctx.g.areas[to.homeland!].artefacts.push({ id, empireId: to.id })
  const play = () => {
    const { prompt } = trade()
    tradeCard(ctx, 'p1', prompt, HIGH)
    tradeCard(ctx, 'p2', prompt, LOW)
    return trade().result!
  }
  const show = () => {
    const s: GameState = { ...arrange(state, (g) => void Object.assign(g, ctx.g)), pendingPlayerIds: ['p1'] }
    render(<GameView state={s} players={s.players.map((p) => ({ id: p.id, display_name: p.displayName, color: '#e11d48' }))} myPlayerId="p1" submitting={false} onAction={() => {}} platform={platform} />)
    return (who: Empire) => within(screen.getByRole('dialog', { name: 'Trade table' })).getByRole('group', { name: `${who.name} in this trade` })
  }
  return { ctx, e, x, give, trade, play, show }
}

describe('the trade window’s numbers', () => {
  it('shows each side’s trade value, its parts, the levels at stake and the other effects', () => {
    const { ctx, e, x, give, show } = trading()
    give(x, 'greatUniversity')
    give(x, 'renaissance')
    ctx.g.areas.egypt.disordered = true
    tradeWith(ctx, 'p1', x.id)
    const side = show()
    expect(side(e)).toHaveTextContent(`Trade value${tradeValue(ctx, e).total}`.replace('-', '−'))
    expect(side(e)).toHaveTextContent('Disordered area−1')
    expect(side(e)).toHaveTextContent(`If it wins3 levelswinning+1started the trade+1${x.name} are more advanced+1`)
    expect(side(x)).toHaveTextContent('Great University+1')
    expect(side(x)).toHaveTextContent('If it wins1 level')
    expect(side(x)).toHaveTextContent('Renaissance no card for a 2nd')
  })

  it('adds the cards to the parts once they are revealed', () => {
    const { ctx, e, x, play, show } = trading()
    tradeWith(ctx, 'p1', x.id)
    const r = play()
    const side = show()
    expect(side(e)).toHaveTextContent(`Total${r.values[e.id]}`)
    expect(side(e)).toHaveTextContent('Card+7')
    expect(side(e)).not.toHaveTextContent('If it wins')
  })

  it.each([[[]], [['crackTrader']], [['jointVenture']], [['crackTrader', 'jointVenture']]])('promises the levels the reveal gives (%s)', (effects) => {
    const { ctx, e, x, trade, play } = trading()
    e.cardArtefacts = ['autocracy']
    tradeWith(ctx, 'p1', x.id)
    for (const fx of effects) addActionEffect(e, fx, 'mt')
    const promised = levelsIfWon(ctx, trade(), e)
    const r = play()
    expect(r.winner).toBe(e.id)
    expect(promised.total).toBe(r.advanced[e.id])
    expect(promised.parts).toEqual(r.why![e.id])
  })

  it('leaves out what a trade with the deck can’t bring', () => {
    const { ctx, e, x, trade } = trading()
    e.cardArtefacts = ['democracy']
    tradeWith(ctx, 'p1', x.id)
    const names = (t: TradeState, who = e) => tradeSidePerks(ctx, t, who).map((p) => p.name)
    expect(names(trade())).not.toContain('Democracy')
    x.cardArtefacts = ['democracy']
    expect(names(trade())).toContain('Democracy')
    expect(names(trade(), x)).toContain('Democracy')
    expect(names({ ...trade(), partner: 'deck' })).not.toContain('Democracy')
    addActionEffect(e, 'blindAlley:partner', 'mt')
    addActionEffect(e, 'cyberthief:p3', 'mt')
    expect(names(trade())).toEqual(expect.arrayContaining(['Blind Alley', 'Cyberthief']))
  })
})
