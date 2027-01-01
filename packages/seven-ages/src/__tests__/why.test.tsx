// "Why" in "What happened" (../view/table/Why.tsx): a computer player's reasons
// beside what it did, and the switch for its cards and coming plans.

import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { buildGameLogFrom, createGameLogBuilder } from '@game-platform/sdk'
import type { PlatformSlots } from '@game-platform/sdk/ui'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { chooseMove } from '../ai/player.ts'
import { cardById } from '../data/cards/index.ts'
import { NEW_ROOM_OPTIONS, pendingOf, type GameState } from '../rules.ts'
import { newGame, play, simplestMove, testRandom } from '../testing.ts'
import { turnDone } from '../view/table/bestMove.ts'
import { GameView } from '../view/GameView.tsx'

if (!('ResizeObserver' in globalThis)) {
  ;(globalThis as Record<string, unknown>).ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
}

const start = newGame({ players: 3, seed: 4, playMode: 'hotseat', options: { ...NEW_ROOM_OPTIONS, endAfterTurn: 14 } })
let live: GameState
beforeAll(() => {
  const random = testRandom(4)
  live = start
  // To the middle of a turn: p1 to act, p2 with an action still face-down.
  const there = () => live.game.turn >= 3 && live.game.step.kind !== 'markers' && pendingOf(live.game)[0] === 'p1' && live.game.markers.some((m) => m.owner === 'p2' && !m.flipped) && live.actionHistory[live.actionHistory.length - 1].action.playerId !== 'p1'
  for (let i = 0; i < 1500 && !there(); i++) {
    const player = pendingOf(live.game)[0]
    live = play(live, player === 'p1' ? simplestMove(live, 4) : chooseMove(live, player), random)
  }
  expect(there()).toBe(true)
}, 120_000)

afterEach(() => {
  cleanup()
  localStorage.clear()
})

function show(computerPlayers: string[], more: Partial<PlatformSlots> = {}) {
  const builder = createGameLogBuilder(start)
  builder.build(live.actionHistory)
  const stateAfter = async (index: number) => {
    const steps = builder.stateAfter(index)
    let step = steps.next()
    while (!step.done) step = steps.next()
    return step.value
  }
  const platform = { title: 'T', menu: null, nextGame: null, history: null, reviewBanner: null, notices: null, chat: null, chatUnread: 0, log: null, logEvents: buildGameLogFrom(start, live.actionHistory), stateAfter, computerPlayers, ...more } as unknown as PlatformSlots
  render(<GameView state={live} players={live.players.map((p) => ({ id: p.id, display_name: p.displayName, color: '#888' }))} myPlayerId="p1" submitting={false} onAction={() => {}} platform={platform} />)
}

/** Opens "What happened" and goes back from the end to a step that fits. */
async function walk(until: (panel: HTMLElement) => boolean | Promise<boolean>): Promise<HTMLElement> {
  fireEvent.click(screen.getByRole('button', { name: /What happened/ }))
  const panel = screen.getByRole('region', { name: 'Since your turn' })
  for (let i = 0; i < 60; i++) {
    const next = within(panel).queryByRole('button', { name: 'Next' }) ?? within(panel).queryByRole('button', { name: 'Start' })
    if (!next) break
    fireEvent.click(next)
    if (await until(panel)) return panel
  }
  throw new Error('no such step')
}

describe('why a computer player did it', () => {
  it('is told beside what it did, from step to step, once asked for', async () => {
    show(['p2', 'p3'], { effortOf: () => ({ counts: { positions: 1240, forecasts: 31 }, cores: 3, seconds: 1.5 }) })
    const panel = await walk(async (p) => {
      const why = within(p).queryByRole('button', { name: 'Why' })
      if (!why) return false
      if (why.getAttribute('aria-pressed') !== 'true') fireEvent.click(why)
      await waitFor(() => expect(within(p).getByRole('region', { name: 'Why' }).textContent).not.toMatch(/Thinking/), { timeout: 10_000 })
      return within(p).queryAllByRole('list', { name: 'What it compared' }).length > 0
    })
    expect(within(panel).getByRole('region', { name: 'Why' }).textContent).toMatch(/It expected|It saw nothing|It took what/)
    expect(within(panel).getAllByText('It weighed 1,240 positions and made 31 forecasts for this, in 1.5 seconds: about 827 positions a second on 3 cores.').length).toBeGreaterThan(0)
    expect(within(panel).getAllByText('chosen').length).toBeGreaterThan(0)
  })

  it('says why the action was the one chosen, and what another would have changed', async () => {
    show(['p2', 'p3'])
    fireEvent.click(screen.getByRole('button', { name: /What happened/ }))
    const panel = screen.getByRole('region', { name: 'Since your turn' })
    fireEvent.change(within(panel).getByRole('combobox', { name: 'Go to turn' }), { target: { value: '2' } })
    let choices = 0
    let actions = 0
    for (let i = 0; i < 40 && !(choices && actions); i++) {
      fireEvent.click(within(panel).getByRole('button', { name: 'Next' }))
      const why = within(panel).queryByRole('button', { name: 'Why' })
      if (!why) continue
      if (why.getAttribute('aria-pressed') !== 'true') fireEvent.click(why)
      await waitFor(() => expect(within(panel).getByRole('region', { name: 'Why' }).textContent).not.toMatch(/Thinking/), { timeout: 20_000 })
      const text = within(panel).getByRole('region', { name: 'Why' })
      if (within(panel).queryByText('Choice of actions')) {
        expect(text.textContent).toMatch(/Its action this turn/)
        choices++
        continue
      }
      const action = within(text).queryByRole('region', { name: 'Why this action' })
      if (!action) continue
      expect(within(action).getAllByText('chosen')).toHaveLength(1)
      const other = within(action).queryAllByRole('button')[0]
      if (!other) continue
      fireEvent.click(other)
      expect(within(action).getByLabelText(`What ${other.textContent} would have changed`)).toBeTruthy()
      actions++
    }
    expect(choices).toBeGreaterThan(0)
    expect(actions).toBeGreaterThan(0)
  }, 60_000)

  it('is not offered for what people did', async () => {
    show([])
    await expect(walk((p) => within(p).queryByRole('button', { name: 'Why' }) !== null)).rejects.toThrow('no such step')
  })
})

describe('"Bad move" beside Why', () => {
  const badMove = (p: HTMLElement) => within(p).queryByRole('button', { name: 'Bad move' })

  it('reports the move of the step with a comment, keeps the words when that fails, and says when it is saved', async () => {
    const reportMove = vi.fn<NonNullable<PlatformSlots['reportMove']>>().mockResolvedValueOnce({ ok: false, error: 'no line' }).mockResolvedValue({ ok: true })
    show(['p2', 'p3'], { reportMove })
    const panel = await walk((p) => badMove(p) !== null)
    fireEvent.click(badMove(panel)!)
    fireEvent.change(within(panel).getByRole('textbox'), { target: { value: 'It should have waited.' } })
    fireEvent.click(within(panel).getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(within(panel).getByText(/no line/)).toBeTruthy())
    expect((within(panel).getByRole('textbox') as HTMLTextAreaElement).value).toBe('It should have waited.')
    fireEvent.click(within(panel).getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(within(panel).getByText(/Saved/)).toBeTruthy())
    const { from, to, comment } = reportMove.mock.calls[1][0]
    expect(comment).toBe('It should have waited.')
    expect(from).toBeLessThanOrEqual(to)
    expect(['p2', 'p3']).toContain(live.actionHistory[from].action.playerId)
  })

  it('is not there for what people did, or where nothing keeps it', async () => {
    show([], { reportMove: async () => ({ ok: true }) })
    await expect(walk((p) => badMove(p) !== null)).rejects.toThrow('no such step')
    cleanup()
    show(['p2', 'p3'])
    await expect(walk((p) => badMove(p) !== null)).rejects.toThrow('no such step')
  })
})

describe('"Best move"', () => {
  const star = (p: HTMLElement) => within(p).queryByRole('button', { name: 'Best move' })

  it('says of anybody’s action that it was the best, whole', async () => {
    const reportMove = vi.fn<NonNullable<PlatformSlots['reportMove']>>().mockResolvedValue({ ok: true })
    show(['p2', 'p3'], { reportMove })
    const panel = await walk((p) => star(p) !== null && within(p).queryByRole('button', { name: 'Why' }) !== null)
    fireEvent.click(star(panel)!)
    expect(within(panel).queryByRole('button', { name: 'Play it again' })).toBeNull()
    fireEvent.click(within(panel).getByRole('button', { name: 'What was played' }))
    await waitFor(() => expect(within(panel).getByText(/Saved as the best move/)).toBeTruthy())
    const { from, to, notes } = reportMove.mock.calls[0][0]
    expect(['p2', 'p3']).toContain((notes as { player: string }).player)
    expect(live.actionHistory[from].action.type).toMatch(/PLACE_MARKERS|FLIP/)
    expect(to).toBeGreaterThanOrEqual(from)
  })

  it('plays the turn again from its beginning, for the seat it was', async () => {
    const startReplay = vi.fn<NonNullable<PlatformSlots['startReplay']>>().mockResolvedValue({ ok: true })
    show(['p2', 'p3'], { startReplay })
    const panel = await walk((p) => star(p) !== null)
    fireEvent.click(star(panel)!)
    fireEvent.click(within(panel).getByRole('button', { name: 'Play it again' }))
    await waitFor(() => expect(startReplay).toHaveBeenCalled())
    const { from, playerId, notes } = startReplay.mock.calls[0][0]
    expect(notes).toMatchObject({ best: 'replayed', player: playerId })
    expect((notes as { instead: unknown[] }).instead[0]).toBe(live.actionHistory[from])
  })

  it('is on the map while the game waits for you, from the start of your turn', async () => {
    const startReplay = vi.fn<NonNullable<PlatformSlots['startReplay']>>().mockResolvedValue({ ok: true })
    show(['p2', 'p3'], { startReplay })
    fireEvent.click(screen.getByRole('button', { name: 'Best move' }))
    await waitFor(() => expect(startReplay).toHaveBeenCalled())
    expect(startReplay.mock.calls[0][0]).toMatchObject({ playerId: 'p1', from: live.actionHistory.length })
  })

  it('knows when a turn is over: an action from its flipped marker to its end, or the choice of actions', () => {
    let s = live
    const random = testRandom(9)
    const from = s
    const over = () => turnDone(from, s, s.actionHistory.slice(from.actionHistory.length), 'p1')
    expect(over()).toBe(false)
    for (let i = 0; i < 200 && !over(); i++) s = play(s, chooseMove(s, pendingOf(s.game)[0]), random)
    expect(over()).toBe(true)
    expect(s.game.turn).toBe(from.game.turn)
    expect(s.actionHistory.slice(from.actionHistory.length).filter((x) => /^(FLIP|PASS_ACTION)$/.test(x.action.type))).toHaveLength(1)
  })

  it('is saved, then gone on from or left, under the table', async () => {
    const replay = { playerId: 'p2', moves: live.actionHistory.slice(-1), done: true, answering: null, error: null, undo: () => {}, save: vi.fn().mockResolvedValueOnce({ ok: false, error: 'no line' }).mockResolvedValue({ ok: true }), takesBack: 3, playOn: vi.fn(), leave: vi.fn() }
    show(['p2', 'p3'], { replay })
    const bar = screen.getByRole('region', { name: 'Best move' })
    fireEvent.change(within(bar).getByRole('textbox'), { target: { value: 'It keeps the capital.' } })
    fireEvent.click(within(bar).getByRole('button', { name: 'Save as best move' }))
    await waitFor(() => expect(within(bar).getByText('no line')).toBeTruthy())
    fireEvent.click(within(bar).getByRole('button', { name: 'Save as best move' }))
    await waitFor(() => expect(within(bar).getByText(/takes back the last 3 moves/)).toBeTruthy())
    expect(replay.save).toHaveBeenLastCalledWith('It keeps the capital.')
    fireEvent.click(within(bar).getByRole('button', { name: 'Go on from this move' }))
    expect(replay.playOn).toHaveBeenCalled()
    fireEvent.click(within(bar).getByRole('button', { name: 'Back to the game' }))
    expect(replay.leave).toHaveBeenCalled()
  })
})

describe('the switch for the computer’s cards and coming plans', () => {
  it('is off at first, shows them when on, and is remembered', () => {
    show(['p2', 'p3'])
    fireEvent.click(screen.getByRole('tab', { name: 'Goals' }))
    const goals = screen.getByRole('region', { name: 'Goals' })
    fireEvent.click(within(goals).getByRole('button', { name: live.players.find((p) => p.id === 'p2')!.displayName }))
    const cards = live.game.players.p2.hand.map((id) => cardById(id).event.name)
    expect(cards.length).toBeGreaterThan(0)
    for (const c of cards) expect(goals.textContent).not.toContain(c)
    const box = within(goals).getByRole('checkbox', { name: /cards and coming plans/ }) as HTMLInputElement
    expect(box.checked).toBe(false)
    fireEvent.click(box)
    for (const c of cards) expect(goals.textContent).toContain(c)
    expect(within(goals).queryByText('None chosen.')).toBeNull()
    expect(localStorage.getItem('seven-ages:computer-cards-open')).toBe('1')
    fireEvent.click(box)
    expect(localStorage.getItem('seven-ages:computer-cards-open')).toBe('0')
  })
})
