// A battle is decided in one window (Lior, 26 Dec 2026): a card asked for
// between its rounds is played or passed on the battle board
// (view/table/CombatBoard.tsx), and in the Orders only while the board is
// minimised — never in both, never in neither.

import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import type { PlatformSlots } from '@game-platform/sdk/ui'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { buildCase, CASES } from '../../ux/playtestCases.ts'
import { CE_ID_BASE } from '../data/cards/ce/index.ts'
import { ALL_CARDS } from '../data/cards/index.ts'
import type { GameState } from '../rules.ts'
import { arrange, play, simplestMove } from '../testing.ts'
import type { GameAction } from '../types.ts'
import { GameView } from '../view/GameView.tsx'

const platform: PlatformSlots = { title: 'Test game', menu: null, nextGame: null, history: null, reviewBanner: null, notices: null, chat: null, chatUnread: 0, log: <p>the log</p> }

if (!('ResizeObserver' in globalThis)) {
  ;(globalThis as Record<string, unknown>).ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
}
Element.prototype.scrollIntoView ??= () => {}

// The whole table is drawn and searched by role, which takes seconds on a slow machine.
vi.setConfig({ testTimeout: 30_000 })

const CELTS = 'p2'
let sent: GameAction[] = []

beforeEach(() => {
  localStorage.clear()
  sent = []
})
afterEach(cleanup)

/** Play-test case R5: the Romans attack the Alps, and the Celts are asked for a card before the first round. */
function asked(): GameState {
  let s = buildCase(CASES.find((x) => x.id === 'R5')!).genesis
  for (let i = 0; i < 20 && s.game.window && !s.pendingPlayerIds.includes(CELTS); i++) s = play(s, simplestMove(s, i))
  expect(s.game.window?.moment).toBe('conflict')
  return s
}

const view = (s: GameState, me = CELTS) => <GameView state={s} players={s.players.map((p) => ({ id: p.id, display_name: p.displayName, color: '#e11d48' }))} myPlayerId={me} submitting={false} onAction={(a) => void sent.push(a as GameAction)} platform={platform} />
const board = () => screen.getByRole('dialog', { name: /^Battle in/ })

it('asks for the card on the battle board, and nowhere else', () => {
  render(view(asked()))
  expect(screen.getAllByText(/Play a card\?/)).toHaveLength(1)
  expect(within(board()).getByText(/Play a card\?/)).toBeTruthy()
  expect(within(board()).getByRole('button', { name: /^Trained Bands/ })).toBeTruthy()
  expect(screen.queryByRole('button', { name: /^Commit/ })).toBeNull()
  fireEvent.click(within(board()).getByRole('button', { name: 'Pass' }))
  expect(sent).toEqual([expect.objectContaining({ type: 'PASS_WINDOW', playerId: CELTS })])
})

it('asks in the Orders while the board is minimised, and on the board again once it is back', () => {
  render(view(asked()))
  fireEvent.click(within(board()).getByRole('button', { name: /Minimise/ }))
  expect(screen.queryByRole('dialog', { name: /^Battle in/ })).toBeNull()
  expect(screen.getAllByText(/Play a card\?/)).toHaveLength(1)
  expect(screen.getAllByRole('button', { name: 'Pass' })).toHaveLength(1)
  fireEvent.click(screen.getByRole('button', { name: 'Open the battle board' }))
  expect(screen.getAllByText(/Play a card\?/)).toHaveLength(1)
  expect(within(board()).getByRole('button', { name: 'Pass' })).toBeTruthy()
})

it('gives the board the keys for the cards', async () => {
  render(view(asked()))
  await waitFor(() => expect(within(board()).getByRole('button', { name: 'Pass' }).getAttribute('data-key')).toBeTruthy())
})

it('tells the other players who is being asked', () => {
  const s = asked()
  render(view(s, s.players.find((p) => p.id !== CELTS)!.id))
  expect(within(board()).getByText(/^Cards first: waiting for/)).toBeTruthy()
  expect(screen.queryByText(/Play a card\?/)).toBeNull()
})

// Lior, 31 Dec 2026: the computer played Infiltration in a battle, and neither the event nor the side it helped was named.
it('names the event Infiltration plays, and the side it picks, before it is answered', () => {
  const card = (name: string) => ALL_CARDS.find((c) => c.id > CE_ID_BASE && c.event.name === name)!.id
  const infiltration = card('Infiltration')
  let s = asked()
  const attacker = s.players.find((p) => p.id !== CELTS)!.id
  const from = Object.values(s.game.empires).find((e) => e.owner === CELTS)!
  s = arrange(s, (g) => {
    g.empires[from.id].cardId = card('Treachery')
    g.players[CELTS].hand = [infiltration]
    g.players[attacker].hand = [card('Bad Augury')]
  })
  const { area, defender: { empireId: defender } } = (s.game.step as { conflict?: { area: string; defender: { empireId: string } } }).conflict!
  s = play(s, { type: 'PLAY_EVENT', playerId: CELTS, cardId: infiltration, target: area, choice: `${from.id}>defender` })
  expect(s.game.reaction?.asked).toEqual([attacker])
  render(view(s, attacker))
  const text = board().textContent!
  expect(text).toContain('played Infiltration (Ming card) for Treachery (Minoans card) on')
  expect(text).toContain(`Treachery, on the ${from.name}’ card: `)
  expect(text).toContain(`Chosen: ${s.game.empires[defender].name} win`)
  expect(within(board()).getByRole('button', { name: /^Cancel it with Bad Augury/ })).toBeTruthy()
})
