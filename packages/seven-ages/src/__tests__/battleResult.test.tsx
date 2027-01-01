// The battle board stays up after a battle ends, with its result, until the
// player closes it (Lior, 11 Dec 2026: in hotseat the board vanished as soon
// as the last side committed, so the result could not be looked at).

import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import type { PlatformSlots } from '@game-platform/sdk/ui'
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { eventOnCard } from '../playedCard.ts'
import { simplestMove } from '../bots.ts'
import type { GameState } from '../rules.ts'
import { play, scenarioGame } from '../testing.ts'
import { battleCardLines } from '../view/battleCards.ts'
import { GameView } from '../view/GameView.tsx'

const platform: PlatformSlots = { title: 'Test game', menu: null, nextGame: null, history: null, reviewBanner: null, notices: null, chat: null, chatUnread: 0, log: <p>the log</p> }

if (!('ResizeObserver' in globalThis)) {
  ;(globalThis as Record<string, unknown>).ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
}

// jsdom has no scrollIntoView; the phone's tab row uses it.
Element.prototype.scrollIntoView ??= () => {}

const battles = (s: GameState) => s.game.chronicle.filter((e) => e.kind === 'battle').length

/** A state in a conflict, and the next state after that battle has ended. */
let found: [GameState, GameState] | null = null
function aroundBattle(): [GameState, GameState] {
  return (found ??= findBattle())
}

function findBattle(): [GameState, GameState] {
  for (let seed = 1; seed <= 6; seed++) {
    let s = scenarioGame('conflict', { players: 2 })
    let inConflict: GameState | null = null
    for (let i = 0; i < 400 && s.status === 'active'; i++) {
      if (s.game.step.kind === 'conflicts' && s.game.step.conflict) inConflict ??= s
      const next = play(s, simplestMove(s, seed), seed * 1000 + i)
      if (inConflict && battles(next) > battles(inConflict)) return [s, next]
      s = next
    }
  }
  throw new Error('no battle ended')
}

// Playing up to a battle takes a while on a busy machine: not on the first test's clock.
beforeAll(() => void aroundBattle(), 60_000)
beforeEach(() => localStorage.clear())
afterEach(cleanup)

describe('battle result', () => {
  it('keeps the battle board up with the result until Close', () => {
    const [before, after] = aroundBattle()
    const props = (s: GameState) => ({ state: s, players: s.players.map((p) => ({ id: p.id, display_name: p.displayName, color: '#e11d48' })), myPlayerId: s.players[0].id, submitting: false, onAction: () => {}, platform })
    const r = render(<GameView {...props(before)} />)
    expect(screen.queryByText(/— over/)).toBeNull()
    act(() => r.rerender(<GameView {...props(after)} />))
    expect(screen.getByText(/Battle of .* — over/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Close' }))
    expect(screen.queryByText(/— over/)).toBeNull()
  })

  it('on a phone, holds back the next player\'s Orders until the result is closed', () => {
    const wide = window.innerWidth
    window.innerWidth = 390
    try {
      const [before, after] = aroundBattle()
      const [one, two] = before.players.map((p) => p.id)
      const props = (s: GameState, me: string) => ({ state: { ...s, gameId: 'result-handover', pendingPlayerIds: [me] }, players: s.players.map((p) => ({ id: p.id, display_name: p.displayName, color: '#e11d48' })), myPlayerId: me, submitting: false, onAction: () => {}, platform })
      const r = render(<GameView {...props(before, one)} />)
      act(() => r.rerender(<GameView {...props(after, two)} />))
      expect(screen.getByText(/Battle of .* — over/)).toBeTruthy()
      expect(screen.queryByRole('tab', { name: 'Orders' })).toBeNull()
      fireEvent.click(screen.getByRole('button', { name: 'Close' }))
      expect(screen.getByRole('tab', { name: 'Orders' }).getAttribute('aria-selected')).toBe('true')
    } finally {
      window.innerWidth = wide
    }
  })

  it('shows nothing for a battle fought before the game was opened', () => {
    const [, after] = aroundBattle()
    render(<GameView state={after} players={after.players.map((p) => ({ id: p.id, display_name: p.displayName, color: '#e11d48' }))} myPlayerId={after.players[0].id} submitting={false} onAction={() => {}} platform={platform} />)
    expect(screen.queryByText(/— over/)).toBeNull()
  })

  it('lists each card played in the battle, who played it and what it did', () => {
    const [before, after] = aroundBattle()
    const round = { round: 2, active: { card: 4, units: ['spear'], total: 16, tactician: false }, defender: { card: 3, units: ['spear'], total: 13, tactician: false }, loser: 'defender' as const }
    const withCards: GameState = {
      ...after,
      game: {
        ...after.game,
        chronicle: after.game.chronicle.map((e) =>
          e.kind === 'battle'
            ? {
                ...e,
                data: {
                  rounds: [round],
                  sides: { active: 'Zhou', defender: 'The kingdom' },
                  winner: 'active',
                  cards: [
                    { cardId: 1106, player: after.players[0].id, round: 2, effect: 'trainedBands', side: 'active', text: 'Trained Bands: +1 front and support for the infantry of the Zhou.', without: [{ round: 2, active: 13, defender: 13, loser: 'both' }] },
                    { cardId: 1064, player: after.players[1].id, round: 2, effect: 'outflank', side: 'active', text: 'Outflank: uncommitted units may go round the flank.', without: [{ round: 2, active: 16, defender: 13, loser: 'defender' }] },
                  ],
                },
              }
            : e,
        ),
      },
    }
    const props = (s: GameState) => ({ state: s, players: s.players.map((p) => ({ id: p.id, display_name: p.displayName, color: '#e11d48' })), myPlayerId: s.players[0].id, submitting: false, onAction: () => {}, platform })
    const r = render(<GameView {...props(before)} />)
    act(() => r.rerender(<GameView {...props(withCards)} />))
    const board = within(screen.getByRole('dialog', { name: /Result of the battle/ }))
    expect(board.getByText(eventOnCard(1106)).parentElement?.textContent).toBe(`${eventOnCard(1106)} · played by ${after.players[0].displayName} on Zhou, before round 2`)
    const numbered = within(board.getByRole('region', { name: 'Cards played' })).getByRole('list')
    expect(numbered.tagName).toBe('OL')
    expect([...numbered.children].map((c) => c.querySelector('strong')?.textContent)).toEqual([eventOnCard(1106), expect.stringMatching(/^Outflank \(.+ card\)$/)])
    expect(board.getByText('Round 2: Zhou total 16 instead of 13. Zhou won the round; without the card it would have been a draw.')).toBeTruthy()
    expect(board.getByText('No effect: no held-back units were sent round the flank.')).toBeTruthy()
  })

  it('says that a card was played after a round, and how a retreat ended the battle', () => {
    const [before, after] = aroundBattle()
    const battle = after.game.chronicle.findLast((e) => e.kind === 'battle')!
    const fled = 'The Zhou retreat, losing a Spear to the pursuit (06.047).'
    const round = { round: 1, active: { card: 1, units: ['spear'], total: 17, tactician: false }, defender: { card: 2, units: ['spear'], total: 6, tactician: false }, loser: 'defender' as const }
    const chronicle = [
      ...after.game.chronicle.filter((e) => e.seq < battle.seq),
      { ...battle, seq: battle.seq - 0.5, kind: 'retreat', text: fled, data: { to: {}, pursued: 1, stranded: 0 } },
      { ...battle, data: { rounds: [round], sides: { active: 'Persia', defender: 'Zhou' }, winner: 'active', cards: [{ cardId: 1020, player: after.players[0].id, round: 1, afterRound: true, effect: 'reservesForward', side: 'defender', text: 'Reserves Forward!: 1 unit stands again.' }] } },
    ] as GameState['game']['chronicle']
    const props = (s: GameState) => ({ state: s, players: s.players.map((p) => ({ id: p.id, display_name: p.displayName, color: '#e11d48' })), myPlayerId: s.players[0].id, submitting: false, onAction: () => {}, platform })
    const r = render(<GameView {...props(before)} />)
    act(() => r.rerender(<GameView {...props({ ...after, game: { ...after.game, chronicle } })} />))
    const board = within(screen.getByRole('dialog', { name: /Result of the battle/ }))
    expect(board.getByText(eventOnCard(1020)).parentElement?.textContent).toContain('after round 1')
    expect(board.getByText(fled, { exact: false }).textContent).toBe(`After round 1: ${fled}`)
  })

  it('a battle fought before its cards were recorded shows them from the chronicle', () => {
    const line = { turn: 15, when: 'manoeuvre' }
    const chronicle = [
      { ...line, seq: 1, kind: 'event', text: 'Ann play Outflank on Saxons.', players: ['p1'], data: { cardId: 1064 } },
      { ...line, seq: 2, kind: 'battle', text: 'An earlier battle.' },
      { ...line, seq: 3, kind: 'event', text: 'Bob play Trained Bands on Zhou.', players: ['p2'], data: { cardId: 1106 } },
      { ...line, seq: 4, kind: 'event', text: 'Trained Bands: +1 front and support for the infantry.' },
      { ...line, seq: 5, kind: 'battle', text: 'Battle of Honan.', data: {} },
    ]
    expect(battleCardLines(chronicle[4], chronicle)).toMatchObject([{ name: eventOnCard(1106), player: 'p2', lines: ['+1 front and support for the infantry.', 'What it changed was not recorded for this battle.'], changed: 'unknown' }])
  })

  it('a phone has a Combat tab, that opens the result of a battle again', () => {
    const wide = window.innerWidth
    window.innerWidth = 390
    try {
      const [, after] = aroundBattle()
      render(<GameView state={after} players={after.players.map((p) => ({ id: p.id, display_name: p.displayName, color: '#e11d48' }))} myPlayerId={after.players[0].id} submitting={false} onAction={() => {}} platform={platform} />)
      fireEvent.click(screen.getByRole('button', { name: /Open the orders/ }))
      fireEvent.click(screen.getByRole('tab', { name: 'Combat' }))
      fireEvent.click(screen.getAllByRole('button', { name: 'Open the result' })[0])
      expect(screen.getByRole('dialog', { name: /Result of the battle/ })).toBeTruthy()
    } finally {
      window.innerWidth = wide
    }
  })

  it('a phone gets back to a minimised battle board from the map', () => {
    const wide = window.innerWidth
    window.innerWidth = 390
    try {
      const [before] = aroundBattle()
      render(<GameView state={before} players={before.players.map((p) => ({ id: p.id, display_name: p.displayName, color: '#e11d48' }))} myPlayerId={before.players[0].id} submitting={false} onAction={() => {}} platform={platform} />)
      fireEvent.click(screen.getByRole('button', { name: /Minimise/ }))
      expect(screen.queryByRole('dialog', { name: /Battle in/ })).toBeNull()
      fireEvent.click(screen.getByRole('button', { name: /^Battle in/ }))
      expect(screen.getByRole('dialog', { name: /Battle in/ })).toBeTruthy()
    } finally {
      window.innerWidth = wide
    }
  })
})
