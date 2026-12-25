// A player's own cards while planning a Production, Manoeuvre or Destiny
// (rules version 32, GameData.cardsInPlan, RULES.md AMBIG-44; Lior, 24 Dec
// 2026: "Show cards that can be used as part of their action planning, not as
// an selection before"). The others involved are still asked first.

import { createRandom } from '@game-platform/sdk'
import type { PlatformSlots } from '@game-platform/sdk/ui'
import { act, cleanup, fireEvent, render, renderHook, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { CE_CARDS, CE_ID_BASE } from '../data/cards/ce/index.ts'
import { firstLevelOf } from '../data/progress.ts'
import type { Ctx } from '../engine/context.ts'
import { runAction } from '../engine/turn.ts'
import { contextFor, gameDefinition, type GameState } from '../rules.ts'
import { arrange, newGame, play } from '../testing.ts'
import type { ActionKind, Empire, GameAction } from '../types.ts'
import { GameView } from '../view/GameView.tsx'
import { useMovePlan } from '../view/useMovePlan.ts'

const platform: PlatformSlots = { title: 'Test game', menu: null, nextGame: null, history: null, reviewBanner: null, notices: null, chat: null, chatUnread: 0, log: <p>the log</p> }
if (!('ResizeObserver' in globalThis)) {
  ;(globalThis as Record<string, unknown>).ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
}
afterEach(() => {
  cleanup()
  localStorage.clear()
})

const card = (no: number) => CE_ID_BASE + no
const no = (name: string) => CE_CARDS.find((c) => c.event.name === name)!.id - CE_ID_BASE
const FORCED_MARCH = no('Forced March')
const LOST = no('Lost!')
const SECRET = no('Secret Mobilisation')
const KISMET = 7
const AUGURY = no('Bad Augury')
const GOLDEN_AGE = 161
const MIGRATION = no('Mass Migration')

function raise(ctx: Ctx, id: number, owner: string, area: string): Empire {
  const key = `e${id}`
  const e: Empire = {
    id: key, cardId: card(id), owner, counterSet: owner === 'p2' ? 'blue-dark' : 'red-dark',
    name: CE_CARDS.find((c) => c.id === card(id))!.empire.name, level: firstLevelOf(2), money: 10,
    capital: null, homeland: area, elites: 0, cardArtefacts: [], plusGo: 0, plusGoUsedTurn: 0,
    noCavalry: false, noShips: false, usedWildTurn: 0, tradedTurn: 0, startedTurn: 0, startAge: 2, lostAreaTurn: 0,
    defendedAgainst: [], renouncedReligions: [], passed49At: null,
  }
  ctx.g.empires[key] = e
  ctx.g.areas[area].heldBy = key
  for (const n of [1, 2]) ctx.g.units[`u${id}-${n}`] = { id: `u${id}-${n}`, empireId: key, type: 'spear', set: e.counterSet, area, mp: 0 }
  return e
}

/** p1's empire (egypt) begins `action`; p1 and its neighbour p2 (palestine) hold these cards. */
function acting(action: ActionKind, mine: number[], theirs: number[] = [], rulesVersion = 32, third?: number): { s: GameState; e: Empire } {
  const state = newGame({ players: 3, playMode: 'hotseat', options: { map: 'ce', cardSets: ['ce'] } })
  const ctx = contextFor(state, createRandom('cards-in-plan', 1))
  for (const p of Object.values(ctx.g.players)) p.hand = []
  ctx.g.firstPlayer = 'p1'
  if (rulesVersion < 32) delete ctx.g.cardsInPlan
  if (rulesVersion < 40) delete ctx.g.moverCardsInPlan
  const e = raise(ctx, 40, 'p1', 'egypt')
  raise(ctx, 41, 'p2', 'palestine')
  if (third) raise(ctx, third, 'p3', 'mesopotamia')
  const marker = { id: 'm1', owner: 'p1', face: action as never, empireId: e.id, flipped: true, usedAs: action }
  ctx.g.markers.push(marker)
  ctx.g.players.p1.hand.push(...mine.map(card))
  ctx.g.players.p2.hand.push(...theirs.map(card))
  runAction(ctx, marker, action)
  const s = arrange(state, (g) => void Object.assign(g, ctx.g))
  return { s: { ...s, pendingPlayerIds: ctx.g.window ? [ctx.g.window.asked[0]] : ['p1'] }, e }
}
const refused = (s: GameState, a: object) => {
  const r = gameDefinition.applyAction(s, a as GameAction, createRandom('x', 1))
  return r.ok ? null : r.error
}
const ev = (no: number, target?: string) => ({ type: 'PLAY_EVENT' as const, cardId: card(no), ...(target ? { target } : {}) })

describe('cards that only help the empire moving (rules version 40)', () => {
  const HELPFUL = ['Shortcut', 'Forced March', 'Mass Migration', 'Breakthrough!', 'Blitzkrieg', 'Veni! Vidi! Vici!', 'Ships in the Night', 'Conservator'].map(no)

  it('ask no other player before the Manoeuvre, and its own player plays them in the plan', () => {
    for (const c of HELPFUL) {
      expect(acting('manoeuvre', [], [c], 39).s.game.window?.asked, `${c} before`).toEqual(['p2'])
      const { s } = acting('manoeuvre', [], [c], 40)
      expect(s.game.window, `${c}`).toBeUndefined()
      expect(s.game.step.kind).toBe('move')
    }
    const { s, e } = acting('manoeuvre', [no('Conservator')], [], 40)
    expect(play(s, { ...ev(no('Conservator'), e.id), playerId: 'p1' } as GameAction).game.empires[e.id].eventEffects?.map((x) => x.effect)).toEqual(['conservator'])
  })

  it('cards against the mover still ask first, and passing goes on to the plan', () => {
    const { s } = acting('manoeuvre', [], [LOST, no('Conservator')], 40)
    expect(s.game.window).toMatchObject({ moment: 'manoeuvreStart', asked: ['p2'] })
    expect(play(s, { type: 'PASS_WINDOW', playerId: 'p2' } as GameAction).game.step.kind).toBe('move')
  })

  it('Infiltration doesn’t ask for another empire’s helpful card', () => {
    // The Hapsburgs, whose card is Conservator, are in play.
    const asked = (v: number) => acting('manoeuvre', [], [no('Infiltration')], v, no('Conservator')).s.game.window?.asked
    expect(asked(39)).toEqual(['p2'])
    expect(asked(40)).toBeUndefined()
  })
})

describe('your own cards while planning (rules version 32)', () => {
  it('a Manoeuvre, Production or Destiny starts with no question to its player', () => {
    for (const [action, no, step] of [['manoeuvre', FORCED_MARCH, 'move'], ['production', SECRET, 'build'], ['destiny', KISMET, 'destiny']] as const) {
      const { s } = acting(action, [no])
      expect(s.game.window, action).toBeUndefined()
      expect(s.game.step.kind).toBe(step)
      expect(acting(action, [no], [], 31).s.game.window?.asked, `${action} before`).toEqual(['p1'])
    }
  })

  it('still asks the others involved first', () => {
    expect(acting('manoeuvre', [FORCED_MARCH], [LOST]).s.game.window).toMatchObject({ moment: 'manoeuvreStart', asked: ['p2'] })
  })

  it('MOVES plays its cards before the moves, and none once a unit has moved', () => {
    const { s, e } = acting('manoeuvre', [FORCED_MARCH, LOST])
    const events = [{ cardId: card(FORCED_MARCH), target: e.id }]
    const moved = play(s, { type: 'MOVES', playerId: 'p1', moves: [{ unitIds: ['u40-1'], path: ['nubia'] }], events } as GameAction)
    expect(moved.game.empires[e.id].eventEffects?.map((x) => x.effect)).toEqual(['forcedMarch'])
    expect(moved.game.units['u40-1'].area).toBe('nubia')
    expect(refused(moved, { ...ev(LOST, e.id), playerId: 'p1' })).toMatch(/only at your own moment/)
    // Cards alone may be sent too; nothing at all may not.
    expect(refused(s, { type: 'MOVES', playerId: 'p1', moves: [], events })).toBeNull()
    expect(refused(s, { type: 'MOVES', playerId: 'p1', moves: [] })).toMatch(/at least one move/)
  })

  it('MOVES refuses a card another player can answer', () => {
    const { s, e } = acting('manoeuvre', [GOLDEN_AGE, LOST], [AUGURY])
    expect(refused(s, { type: 'MOVES', playerId: 'p1', moves: [], events: [{ cardId: card(GOLDEN_AGE), target: 'palestine' }] })).toMatch(/on its own first/)
    // On its own, the planner knows it; a card on your own empire is nobody else's to answer.
    const { result } = renderHook(() => useMovePlan(s, 'p1'))
    expect(result.current!.answered(ev(GOLDEN_AGE, 'palestine'))).toBe(true)
    expect(result.current!.answered(ev(LOST, e.id))).toBe(false)
  })

  it('Secret Mobilisation and Kismet work from the plan, only under these rules', () => {
    const p = acting('production', [SECRET])
    expect(refused(p.s, { type: 'BUILD_PLAN', playerId: 'p1', parts: [ev(SECRET, p.e.id)] })).toBeNull()
    const d = acting('destiny', [KISMET])
    const played = play(d.s, { ...ev(KISMET, 'p1'), playerId: 'p1' } as GameAction)
    expect(play(played, { type: 'DESTINY', playerId: 'p1', discard: [] } as GameAction).game.step).toMatchObject({ kind: 'destiny', kismet: { left: 3 } })
    const old = arrange(d.s, (g) => void delete g.cardsInPlan)
    expect(refused(old, { ...ev(KISMET, 'p1'), playerId: 'p1' })).toMatch(/can’t be played in/)
  })
})

describe('the move plan with cards', () => {
  it('a planned card changes what the rules allow, and is sent with the moves', () => {
    const { s, e } = acting('manoeuvre', [MIGRATION])
    const { result } = renderHook(() => useMovePlan(s, 'p1'))
    const all = [{ unitIds: ['u40-1', 'u40-2'], leaderIds: [], path: ['nubia'] }]
    act(() => result.current!.addEvent(ev(MIGRATION, e.id)))
    act(() => result.current!.replacePlan(all))
    expect(result.current!.error).toBeNull()
    expect(result.current!.action()).toEqual({ type: 'MOVES', playerId: 'p1', moves: all, events: [{ cardId: card(MIGRATION), target: e.id }] })
    // A reload keeps both; dropping the card leaves a move the rules refuse.
    const again = renderHook(() => useMovePlan(s, 'p1')).result
    expect(again.current!.events).toHaveLength(1)
    expect(again.current!.plan).toHaveLength(1)
    act(() => again.current!.removeEvent(0))
    expect(again.current!.error).toMatch(/Leave at least one unit/)
  })

  it('moves planned so far stay when a card is played on its own', () => {
    const { s, e } = acting('manoeuvre', [FORCED_MARCH])
    const first = renderHook(({ s }) => useMovePlan(s, 'p1'), { initialProps: { s } })
    act(() => first.result.current!.replacePlan([{ unitIds: ['u40-1'], leaderIds: [], path: ['nubia'] }]))
    const action = { ...ev(FORCED_MARCH, e.id), playerId: 'p1' } as GameAction
    const after = play(s, action)
    first.rerender({ s: after })
    expect(first.result.current!.plan).toHaveLength(1)
  })

  it('the Orders offer the card beside the moves, and it joins the plan', () => {
    const { s, e } = acting('manoeuvre', [FORCED_MARCH])
    const sent: GameAction[] = []
    render(<GameView state={s} players={s.players.map((p) => ({ id: p.id, display_name: p.displayName, color: '#e11d48' }))} myPlayerId="p1" submitting={false} onAction={(a) => void sent.push(a as GameAction)} platform={platform} />)
    expect(screen.queryByText(/Play a card\?/)).toBeNull()
    const events = screen.getByRole('group', { name: 'Play an event' })
    fireEvent.click(within(events).getByRole('button', { name: /Forced March/ }))
    fireEvent.click(within(events).getByRole('button', { name: new RegExp(`Play Forced March on ${e.name}`) }))
    expect(sent).toEqual([])
    fireEvent.click(screen.getByRole('button', { name: 'Submit 1 card' }))
    expect(sent).toMatchObject([{ type: 'MOVES', moves: [], events: [{ cardId: card(FORCED_MARCH), target: e.id }] }])
  })
})

describe('Vizier in the Orders', () => {
  it('its buttons name the card it takes', () => {
    const { s } = acting('destiny', [92])
    const top = CE_CARDS.find((c) => c.id === card(10))!
    const state = arrange(s, (g) => void g.discard.push(card(11), top.id))
    const sent: GameAction[] = []
    render(<GameView state={state} players={state.players.map((p) => ({ id: p.id, display_name: p.displayName, color: '#e11d48' }))} myPlayerId="p1" submitting={false} onAction={(a) => void sent.push(a as GameAction)} platform={platform} />)
    const events = screen.getByRole('group', { name: 'Play an event' })
    const listed = within(events).getByRole('button', { name: /^Vizier/ })
    expect(listed.textContent).toContain(`Take ${top.empire.name} · ${top.event.name}`)
    fireEvent.click(listed)
    const playIt = within(events).getByRole('button', { name: /^Play Vizier/ })
    expect(playIt.textContent).toContain(`Play Vizier: take ${top.empire.name} · ${top.event.name}`)
    fireEvent.mouseMove(playIt)
    expect(screen.getByRole('tooltip', { name: `${top.empire.name} card` })).toBeTruthy()
    fireEvent.click(playIt)
    expect(sent).toMatchObject([{ type: 'PLAY_EVENT', cardId: card(92) }])
  })
})
