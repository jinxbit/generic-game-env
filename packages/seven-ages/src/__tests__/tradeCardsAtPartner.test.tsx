// The trader's own trade cards (rules version 28, GameData.tradeCardsAtPartner,
// RULES.md AMBIG-40; Lior, 23 Dec 2026: "allow choosing them in the same screen
// where the trade target is chosen"): no question before the partner is chosen;
// the partner screen offers them. The others involved are still asked first.

import { createRandom } from '@game-platform/sdk'
import type { PlatformSlots } from '@game-platform/sdk/ui'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { CE_CARDS, CE_ID_BASE } from '../data/cards/ce/index.ts'
import { cardById } from '../data/cards/index.ts'
import { firstLevelOf } from '../data/progress.ts'
import type { Ctx } from '../engine/context.ts'
import { playEvent } from '../engine/events.ts'
import { resumeWindow, runAction } from '../engine/turn.ts'
import { passWindow } from '../engine/windows.ts'
import { contextFor, gameDefinitionV27, type GameState } from '../rules.ts'
import { arrange, newGame } from '../testing.ts'
import type { Empire, GameAction } from '../types.ts'
import { eventSummary } from '../view/eventSummaries.ts'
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

const card = (no: number) => CE_ID_BASE + no
const JOINT_VENTURE = 85
const GRIFTER = 36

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

/** p1's empire begins a Trade, holding Joint Venture; `other`: p2 (its neighbour) holds Grifter. */
function trading(atPartner: boolean, other = false) {
  const state = newGame({ players: 3, playMode: 'hotseat', options: { map: 'ce', cardSets: ['ce'] } })
  const ctx = contextFor(state, createRandom('trade-cards', 1))
  for (const p of Object.values(ctx.g.players)) p.hand = []
  ctx.g.firstPlayer = 'p1'
  if (!atPartner) delete ctx.g.tradeCardsAtPartner
  const e = raise(ctx, 40, 'p1', 'egypt')
  const x = raise(ctx, 41, 'p2', 'palestine')
  const marker = { id: 'mt', owner: 'p1', face: 'trade' as const, empireId: e.id, flipped: true, usedAs: 'trade' as const }
  ctx.g.markers.push(marker)
  ctx.g.players.p1.hand.push(card(JOINT_VENTURE), card(1))
  ctx.g.players.p2.hand.push(card(3), ...(other ? [card(GRIFTER)] : []))
  runAction(ctx, marker, 'trade')
  return { state, ctx, e, x }
}
const pass = (ctx: Ctx) => passWindow(ctx, ctx.g.window!.asked[0], (c, w) => resumeWindow(c, w))

describe('the trader’s trade cards (rules version 28)', () => {
  it('goes straight to the partner, where the card can be played', () => {
    const { ctx, e } = trading(true)
    expect(ctx.g.window).toBeUndefined()
    expect(ctx.g.step.kind).toBe('tradePartner')
    playEvent(ctx, 'p1', card(JOINT_VENTURE), e.id)
    expect(ctx.g.players.p1.hand).not.toContain(card(JOINT_VENTURE))
    expect(ctx.g.step.kind).toBe('tradePartner')
  })

  it('still asks the others involved first', () => {
    const { ctx } = trading(true, true)
    expect(ctx.g.window).toMatchObject({ moment: 'tradeStart', asked: ['p2'] })
    pass(ctx)
    expect(ctx.g.window).toBeUndefined()
    expect(ctx.g.step.kind).toBe('tradePartner')
  })

  it('version 27 asked the trader before the partner', () => {
    expect(gameDefinitionV27.rulesVersion).toBe(27)
    expect(newGame({}).game.tradeCardsAtPartner).toBe(true)
    expect(trading(false).ctx.g.window).toMatchObject({ moment: 'tradeStart', asked: ['p1'] })
  })

  it('the partner screen offers the events above the partners', () => {
    const { state, ctx, e, x } = trading(true)
    const s: GameState = { ...arrange(state, (g) => void Object.assign(g, ctx.g)), pendingPlayerIds: ['p1'] }
    const sent: GameAction[] = []
    render(<GameView state={s} players={s.players.map((p) => ({ id: p.id, display_name: p.displayName, color: '#e11d48' }))} myPlayerId="p1" submitting={false} onAction={(a) => void sent.push(a as GameAction)} platform={platform} />)
    // The partner's button wears that empire's colour, as a band on its left edge (Lior, 23 and 25 Dec 2026).
    expect(screen.getByRole('button', { name: new RegExp(`^${x.name}`) }).style.borderLeftColor).toBe('rgb(30, 58, 138)')
    const events = screen.getByRole('group', { name: 'Play an event' })
    const question = screen.getByText('Trade with whom?')
    expect(events.compareDocumentPosition(question) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    // Its summary is there to read before it is picked (Lior, 23 Dec 2026).
    const summary = eventSummary(cardById(card(JOINT_VENTURE)))!
    expect(summary).toBeTruthy()
    expect(within(events).getByRole('button', { name: /Joint Venture/ })).toHaveTextContent(summary)
    fireEvent.click(within(events).getByRole('button', { name: /Joint Venture/ }))
    fireEvent.click(within(events).getByRole('button', { name: new RegExp(`Play Joint Venture on ${e.name}`) }))
    expect(sent).toMatchObject([{ type: 'PLAY_EVENT', cardId: card(JOINT_VENTURE), target: e.id }])
  })
})
