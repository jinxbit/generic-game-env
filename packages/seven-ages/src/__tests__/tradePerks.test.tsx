// "Trade with whom?" says what each partner brings beyond its trade number
// (view/tradePerks.ts; Lior, 25 Dec 2026): Renaissance, a Scientist, its
// card's special… and leaves out what the number already counts.

import { createRandom } from '@game-platform/sdk'
import type { PlatformSlots } from '@game-platform/sdk/ui'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { CE_CARDS, CE_ID_BASE } from '../data/cards/ce/index.ts'
import { firstLevelOf } from '../data/progress.ts'
import type { Ctx } from '../engine/context.ts'
import { rankedTradePartners, tradeValue } from '../engine/trade.ts'
import { runAction } from '../engine/turn.ts'
import { contextFor, type GameState } from '../rules.ts'
import { arrange, newGame } from '../testing.ts'
import type { Empire } from '../types.ts'
import { GameView } from '../view/GameView.tsx'
import { ownTradePerks, tradePerks } from '../view/tradePerks.ts'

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

function raise(ctx: Ctx, no: number, owner: string, area: string): Empire {
  const id = `e${no}`
  const e: Empire = {
    id, cardId: card(no), owner, counterSet: owner === 'p2' ? 'blue-dark' : 'red-dark',
    name: CE_CARDS.find((c) => c.id === card(no))!.empire.name, level: firstLevelOf(4), money: 10,
    capital: area, homeland: area, elites: 0, cardArtefacts: [], plusGo: 0, plusGoUsedTurn: 0,
    noCavalry: false, noShips: false, usedWildTurn: 0, tradedTurn: 0, startedTurn: 0, startAge: 4, lostAreaTurn: 0,
    defendedAgainst: [], renouncedReligions: [], passed49At: null,
  }
  ctx.g.empires[id] = e
  ctx.g.areas[area].heldBy = id
  ctx.g.units[`u${no}`] = { id: `u${no}`, empireId: id, type: 'spear', set: e.counterSet, area, mp: 0 }
  return e
}

/** p1's empire begins a Trade in reach of p2's empire of card `no`. */
function trading(no: number) {
  const state = newGame({ players: 3, playMode: 'hotseat', options: { map: 'ce', cardSets: ['ce'], artefactEffects: true } })
  const ctx = contextFor(state, createRandom('trade-perks', 1))
  for (const p of Object.values(ctx.g.players)) p.hand = [card(1), card(2)]
  ctx.g.firstPlayer = 'p1'
  const e = raise(ctx, 40, 'p1', 'egypt')
  const x = raise(ctx, no, 'p2', 'palestine')
  const marker = { id: 'mt', owner: 'p1', face: 'trade' as const, empireId: e.id, flipped: true, usedAs: 'trade' as const }
  ctx.g.markers.push(marker)
  runAction(ctx, marker, 'trade')
  const give = (id: string) => void ctx.g.areas.palestine.artefacts.push({ id, empireId: x.id })
  return { state, ctx, e, x, give, names: () => tradePerks(ctx, x, e).map((p) => p.name) }
}

describe('what a trade partner brings beyond its trade number', () => {
  it('lists Renaissance, and says when no second card is left to play', () => {
    const { ctx, e, x, give, names } = trading(41)
    expect(names()).not.toContain('Renaissance')
    give('renaissance')
    expect(tradePerks(ctx, x, e)).toContainEqual(expect.objectContaining({ name: 'Renaissance', short: '2 cards' }))
    ctx.g.players.p2.hand = [card(1)]
    expect(tradePerks(ctx, x, e)).toContainEqual(expect.objectContaining({ name: 'Renaissance', short: 'no card for a 2nd' }))
  })

  it('lists the other artefacts, but not one the number already counts whole', () => {
    const { ctx, e, x, give, names } = trading(41)
    for (const id of ['printing', 'computing', 'renaissance', 'universalSuffrage', 'greatUniversity']) give(id)
    x.cardArtefacts = ['democracy']
    expect(names()).toEqual(expect.arrayContaining(['Printing', 'Computing', 'Universal suffrage']))
    expect(names()).not.toContain('Great University')
    // Two Democracies trading: only when the trader is one too.
    expect(names()).not.toContain('Democracy')
    e.cardArtefacts = ['democracy']
    expect(names()).toContain('Democracy')
    expect(ctx.g.step.kind).toBe('tradePartner')
  })

  it('lists a Scientist and the special on its card', () => {
    const carthage = trading(92)
    expect(tradePerks(carthage.ctx, carthage.x, carthage.e)).toContainEqual(expect.objectContaining({ name: 'Special', text: 'If it wins, it earns the value of your cards.' }))
    carthage.ctx.g.leaders.s = { id: 's', counter: 'x', name: 'Testus', types: ['scientist'], named: true, empireId: carthage.x.id, area: 'palestine' } as Ctx['g']['leaders'][string]
    expect(carthage.names()).toContain('Scientist')
  })

  it('shows them on the partner’s button, and in full in its tooltip', () => {
    const { state, ctx, x, give } = trading(41)
    give('renaissance')
    const s: GameState = { ...arrange(state, (g) => void Object.assign(g, ctx.g)), pendingPlayerIds: ['p1'] }
    render(<GameView state={s} players={s.players.map((p) => ({ id: p.id, display_name: p.displayName, color: '#e11d48' }))} myPlayerId="p1" submitting={false} onAction={() => {}} platform={platform} />)
    const button = screen.getByRole('button', { name: new RegExp(`^${x.name}`) })
    expect(button).toHaveTextContent('Renaissance 2 cards')
    fireEvent.mouseMove(button, { clientX: 10, clientY: 10 })
    expect(screen.getByRole('tooltip', { name: `${x.name} empire` })).toHaveTextContent('May play a second card from hand, added to its total. 2 cards in hand.')
  })

  it('lists the trading empire’s own effects, with those only a trader has', () => {
    const { state, ctx, e, x } = trading(41)
    ctx.g.areas.egypt.artefacts.push({ id: 'renaissance', empireId: e.id })
    e.cardArtefacts = ['autocracy']
    expect(ownTradePerks(ctx, e).map((p) => p.name)).toEqual(expect.arrayContaining(['Renaissance', 'Autocracy']))
    x.cardArtefacts = ['autocracy']
    expect(tradePerks(ctx, x, e).map((p) => p.name)).not.toContain('Autocracy')
    const s: GameState = { ...arrange(state, (g) => void Object.assign(g, ctx.g)), pendingPlayerIds: ['p1'] }
    render(<GameView state={s} players={s.players.map((p) => ({ id: p.id, display_name: p.displayName, color: '#e11d48' }))} myPlayerId="p1" submitting={false} onAction={() => {}} platform={platform} />)
    expect(screen.getByRole('group', { name: `${e.name} in this trade` })).toHaveTextContent('Renaissance 2 cards')
  })

  it('ranks the partners by the lead in trade value, then by progress', () => {
    const { ctx, e, x } = trading(41)
    const y = raise(ctx, 92, 'p2', 'cyrenaica')
    const z = raise(ctx, 114, 'p3', 'nubia')
    // Two of the same card, so of one trade value: the more advanced comes first.
    z.cardId = x.cardId
    z.level = x.level + 2
    const value = (p: Empire) => tradeValue(ctx, p).total
    expect(value(x)).toBe(value(z))
    expect(value(y)).not.toBe(value(x))
    expect(rankedTradePartners(ctx, e)).toEqual(value(y) < value(x) ? [y.id, z.id, x.id] : [z.id, x.id, y.id])
  })
})
