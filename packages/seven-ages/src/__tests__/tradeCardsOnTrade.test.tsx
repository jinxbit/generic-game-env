// Gazumped! and the other trade cards printed "before the cards are revealed"
// (rules version 62, GameData.tradeCardsOnTrade, RULES.md AMBIG-220; Lior, 27
// Dec 2026: "I can't play gazumped!", with the trade on the table): either side
// plays them while choosing the card it puts up, and the screen says so.

import { createRandom } from '@game-platform/sdk'
import type { PlatformSlots } from '@game-platform/sdk/ui'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { chooseMove, tuned } from '../ai/player.ts'
import { CE_CARDS, CE_ID_BASE } from '../data/cards/ce/index.ts'
import { firstLevelOf } from '../data/progress.ts'
import type { Ctx } from '../engine/context.ts'
import { runAction } from '../engine/turn.ts'
import { contextFor, gameDefinitionV61, type GameState } from '../rules.ts'
import { arrange, newGame, play } from '../testing.ts'
import type { Empire, GameAction } from '../types.ts'
import { GameView } from '../view/GameView.tsx'

const platform: PlatformSlots = { title: 'Test game', menu: null, nextGame: null, history: null, reviewBanner: null, notices: null, chat: null, chatUnread: 0, log: <p>the log</p> }
if (!('ResizeObserver' in globalThis)) {
  ;(globalThis as Record<string, unknown>).ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
}
afterEach(cleanup)

const GAZUMPED = CE_ID_BASE + 132
const byValue = (v: number) => CE_CARDS.find((c) => c.value === v && c.event.timing.every((x) => x !== 'trade' && x !== 'any'))!.id
const [FIVE, FOUR] = [byValue(5), byValue(4)]

function raise(ctx: Ctx, no: number, owner: string, area: string): Empire {
  const id = `e${no}`
  const e: Empire = {
    id, cardId: CE_ID_BASE + no, owner, counterSet: owner === 'p2' ? 'blue-dark' : 'red-dark',
    name: CE_CARDS.find((c) => c.id === CE_ID_BASE + no)!.empire.name, level: firstLevelOf(2), money: 10,
    capital: null, homeland: area, elites: 0, cardArtefacts: [], plusGo: 0, plusGoUsedTurn: 0,
    noCavalry: false, noShips: false, usedWildTurn: 0, tradedTurn: 0, startedTurn: 0, startAge: 2, lostAreaTurn: 0,
    defendedAgainst: [], renouncedReligions: [], passed49At: null,
  }
  ctx.g.empires[id] = e
  ctx.g.areas[area].heldBy = id
  ctx.g.units[`u${no}`] = { id: `u${no}`, empireId: id, type: 'spear', set: e.counterSet, area, mp: 0 }
  return e
}

/** p1's empire chooses its partner, p2's; each holds these cards. */
function choosing(hands: { p1: number[]; p2: number[] }, late = true) {
  const s = newGame({ players: 3, playMode: 'hotseat', options: { map: 'ce', cardSets: ['ce'] } })
  const ctx = contextFor(s, createRandom('on-trade', 1))
  for (const p of Object.values(ctx.g.players)) p.hand = []
  Object.assign(ctx.g.players.p1, { hand: hands.p1 })
  Object.assign(ctx.g.players.p2, { hand: hands.p2 })
  ctx.g.firstPlayer = 'p1'
  if (!late) delete ctx.g.tradeCardsOnTrade
  const e = raise(ctx, 40, 'p1', 'egypt')
  const x = raise(ctx, 41, 'p2', 'palestine')
  const marker = { id: 'mt', owner: 'p1', face: 'trade' as const, empireId: e.id, flipped: true, usedAs: 'trade' as const }
  ctx.g.markers.push(marker)
  runAction(ctx, marker, 'trade')
  const state: GameState = { ...arrange(s, (g) => {
    Object.assign(g, ctx.g)
    if (!late) delete g.tradeCardsOnTrade
  }), pendingPlayerIds: ['p1'] }
  return { state, e, x }
}
const withPartner = (s: GameState, partner: string) => play(s, { type: 'TRADE_WITH', playerId: 'p1', partner } as GameAction)
const gazump = (playerId: string, target: string) => ({ type: 'PLAY_EVENT', playerId, cardId: GAZUMPED, target }) as GameAction
const tradeOf = (s: GameState) => {
  if (s.game.step.kind !== 'trade') throw new Error('no trade')
  return s.game.step.trade
}
const show = (s: GameState, me: string, sent: GameAction[] = []) => render(<GameView state={s} players={s.players.map((p) => ({ id: p.id, display_name: p.displayName, color: '#e11d48' }))} myPlayerId={me} submitting={false} onAction={(a) => void sent.push(a as GameAction)} platform={platform} />)

describe('trade cards on the trade itself (rules version 62)', () => {
  it('is on for new games, and version 61 plays them before the partner is chosen', () => {
    expect(newGame({}).game.tradeCardsOnTrade).toBe(true)
    expect(gameDefinitionV61.rulesVersion).toBe(61)
    const { state, e, x } = choosing({ p1: [GAZUMPED, FIVE], p2: [FOUR] }, false)
    expect(play(state, gazump('p1', e.id)).game.empires[e.id].eventEffects).toMatchObject([{ effect: 'gazumped' }])
    expect(() => play(withPartner(state, x.id), gazump('p1', e.id))).toThrow()
    // Lior's way out in a game under the old rules: back to the partners, play it, and the same partner again.
    const back = play(withPartner(state, x.id), { type: 'TRADE_BACK', playerId: 'p1' } as GameAction)
    expect(tradeOf(withPartner(play(back, gazump('p1', e.id)), x.id)).partner).toBe(x.id)
  })

  it('a side whose last card it was trades with the top of the deck', () => {
    const { state, e, x } = choosing({ p1: [GAZUMPED], p2: [FOUR] })
    const s = play(withPartner(state, x.id), gazump('p1', e.id))
    expect(tradeOf(s).waiting).toEqual(['p2'])
    expect(tradeOf(s).cards.p1).toHaveLength(1)
  })

  it('can’t name an empire that isn’t trading', () => {
    const { state, x } = choosing({ p1: [GAZUMPED, FIVE], p2: [FOUR] })
    const s = withPartner(state, x.id)
    const third = arrange(s, (g) => void (g.empires.other = { ...g.empires[x.id], id: 'other', owner: 'p3' }))
    expect(() => play(third, gazump('p1', 'other'))).toThrow(/two empires trading/)
  })

  it('the computer player, as the partner, plays it on its own empire where a level pays, then puts up its card', () => {
    const { state: open, x } = choosing({ p1: [FIVE], p2: [GAZUMPED, FOUR] })
    // With no place left for the empire on the card: it would keep it to start that one.
    const state = { ...open, options: { ...open.options, maxEmpires: 1 } }
    // On card 28 a level more brings glory; the computer player keeps the card where it doesn't, or where cards count for much more than here.
    const s = arrange(withPartner(state, x.id), (g) => void (g.empires[x.id].cardId = CE_ID_BASE + 28))
    expect(s.game.window).toBeUndefined()
    const move = tuned({ card: 0.12 }, () => chooseMove(s, 'p2'))
    expect(move).toMatchObject({ type: 'PLAY_EVENT', cardId: GAZUMPED, target: x.id })
    expect(chooseMove(play(s, move), 'p2')).toMatchObject({ type: 'TRADE_CARD', cardId: FOUR })
  })

  it('the partner screen says when it comes', () => {
    const { state } = choosing({ p1: [GAZUMPED, FIVE], p2: [FOUR] })
    show(state, 'p1')
    expect(screen.getByText(/Once you have chosen a partner you can play/)).toHaveTextContent('Gazumped!')
  })

  it('the trade window names it, and the Orders play it', () => {
    const { state, e, x } = choosing({ p1: [GAZUMPED, FIVE], p2: [FOUR] })
    const sent: GameAction[] = []
    show(withPartner(state, x.id), 'p1', sent)
    expect(within(screen.getByRole('dialog', { name: 'Trade table' })).getByText(/You can play/)).toHaveTextContent('You can play Gazumped! now')
    const events = within(screen.getByRole('region', { name: 'Your trade events' }))
    fireEvent.click(events.getByRole('button', { name: /Gazumped!/ }))
    fireEvent.click(events.getByRole('button', { name: new RegExp(`Play Gazumped! on ${e.name}`) }))
    expect(sent).toMatchObject([{ type: 'PLAY_EVENT', cardId: GAZUMPED, target: e.id }])
  })
})
