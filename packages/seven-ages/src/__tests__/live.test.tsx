// The computer players' moves shown as they happen (../view/table/Live.tsx):
// one step after the other on a countdown, waiting on what hits the viewer or
// what they click on, and only then
// what is asked of them.

import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { createGameLogBuilder, createRandom, type GameState as PlatformState } from '@game-platform/sdk'
import type { PlatformSlots } from '@game-platform/sdk/ui'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { candidateMoves } from '../bots.ts'
import { gameDefinition, type GameState } from '../rules.ts'
import { newGame, play, simplestMove } from '../testing.ts'
import type { GameAction } from '../types.ts'
import { GameView } from '../view/GameView.tsx'
import { gameLog } from '../view/table/gameLog.ts'
import { foughtBy, isSeen, recapSteps, seenUpTo, shownLive, touchedBy } from '../view/table/recap.ts'

if (!('ResizeObserver' in globalThis)) {
  ;(globalThis as Record<string, unknown>).ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
}

const PREFER = ['START_EMPIRE', 'SETUP_CAPITAL', 'BUILD', 'MOVES', 'MOVE', 'TRADE_WITH', 'URBANISE']
function eager(s: GameState, seed: number): GameAction {
  const ok = (a: GameAction) => {
    try {
      return gameDefinition.applyAction(s, a, createRandom('log', s.actionHistory.length)).ok
    } catch {
      return false
    }
  }
  for (const p of s.pendingPlayerIds) {
    const moves = candidateMoves(s, p, seed)
    for (const type of PREFER) {
      const a = moves.find((c) => c.type === type && ok(c))
      if (a) return a
    }
  }
  return simplestMove(s, seed)
}

const genesis = newGame({ players: 4, options: { map: 'ce', cardSets: ['ce'], artefactEffects: true }, seed: 11 })
/** The game after each move; `at[n]` has n moves in its log. */
const at: GameState[] = [genesis]
for (let i = 0; at[i].game.turn < 9; i++) at.push(play(at[i], eager(at[i], 1 + (i % 5)), 100 + i))
const whole = at[at.length - 1]
const me = whole.turnOrder[0]
const computers = whole.turnOrder.slice(1)

const builder = createGameLogBuilder(genesis)
const told = builder.build(whole.actionHistory)
const steps = recapSteps(gameLog(told.events, told.state))
const boardAt = (index: number): PlatformState | null => {
  const reading = builder.stateAfter(index)
  let step = reading.next()
  while (!step.done) step = reading.next()
  return step.value
}
const game = (index: number) => (boardAt(index) as GameState).game
const touched = (i: number) => touchedBy(steps[i], game(steps[i].beat.from - 1), game(steps[i].beat.to), me)

describe('the steps shown', () => {
  it('are the computers’ actions, without the choosing and the Harvest', () => {
    const shown = steps.filter((s) => shownLive(s, computers))
    expect(shown.length).toBeGreaterThan(20)
    for (const s of shown) {
      expect(s.entry.kind).toBe('action')
      expect(computers).toContain(s.entry.player)
    }
    expect(steps.some((s) => s.beat.choice && shownLive(s, computers))).toBe(false)
  })

  it('include a card a computer plays in the viewer’s own action', () => {
    const mine = steps.find((s) => s.entry.kind === 'action' && s.entry.player === me)!
    expect(shownLive(mine, computers)).toBe(false)
    expect(shownLive({ ...mine, beat: { ...mine.beat, cardsBy: [computers[0]] } }, computers)).toBe(true)
  })

  it('know what they did to the viewer, and not the Harvest that follows a turn’s last action', () => {
    const hits = steps.flatMap((s, i) => (shownLive(s, computers) && touched(i).empires.length ? [i] : []))
    expect(hits.length).toBeGreaterThan(0)
    // Units of the viewer's taken over by an empire that starts on their land.
    expect(hits.some((i) => steps[i].beat.bits.some((b) => /^convert the /.test(b.text)))).toBe(true)
    const closing = steps.findIndex((s, i) => shownLive(s, computers) && steps[i + 1]?.entry.kind === 'end' && !s.beat.empires.some((id) => whole.game.empires[id]?.owner === me))
    expect(closing).toBeGreaterThan(0)
    expect(touched(closing)).toEqual({ empires: [], self: false })
  })

  it('leave a battle of the viewer’s to its result window', () => {
    const fought = steps.filter((s) => foughtBy(s, whole.game, me) !== null)
    expect(fought.length).toBeGreaterThan(0)
    for (const s of fought) expect(whole.game.chronicle.find((e) => e.seq === foughtBy(s, whole.game, me))?.kind).toBe('battle')
  })

  it('count as seen up to a step, until it grows', () => {
    const seen = seenUpTo(steps[5])
    expect(steps.map((s) => isSeen(s, seen)).lastIndexOf(true)).toBe(5)
    const grown = { ...steps[5], beat: { ...steps[5].beat, bits: [...steps[5].beat.bits, steps[5].beat.bits[0]] } }
    expect(isSeen(grown, seen)).toBe(false)
    expect(seenUpTo(undefined)).toEqual({ from: -1, bits: 0 })
  })
})

describe('on the table', () => {
  let wide = 0
  beforeEach(() => {
    wide = window.innerWidth
    window.innerWidth = 390
    localStorage.clear()
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  })
  afterEach(() => {
    cleanup()
    vi.useRealTimers()
    window.innerWidth = wide
  })

  const view = (n: number) => {
    const log = createGameLogBuilder(genesis).build(at[n].actionHistory)
    const platform = { title: 'Room', menu: null, nextGame: null, history: null, reviewBanner: null, notices: null, chat: null, chatUnread: 0, log: null, computerPlayers: computers, logEvents: log, stateAfter: async (i: number) => boardAt(i) } as PlatformSlots
    return <GameView state={at[n]} players={whole.players.map((p) => ({ id: p.id, display_name: p.displayName, color: '#888' }))} myPlayerId={me} submitting={false} onAction={() => {}} platform={platform} />
  }
  const pass = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)))
  const panel = () => screen.queryByRole('region', { name: 'What the computers do' })
  const count = () => within(panel()!).queryByRole('button', { name: 'Stay on this step' })?.textContent ?? null
  const text = (i: number) => steps[i].beat.bits[0].text.slice(1)
  /** Two steps in a row that go by on their own, and the log's length once each is over and a computer still has to move. */
  const pair = steps.findIndex((s, i) => {
    const b = steps[i + 1]
    if (!b || !steps[i + 2] || s.entry.turn < 2) return false
    return [i, i + 1].every((k) => shownLive(steps[k], computers) && !steps[k].beat.fights.length && !touched(k).empires.length && !touched(k).self) && at[b.beat.to + 1].pendingPlayerIds.every((p) => p !== me)
  })
  const before = steps[pair].beat.from
  const after = steps[pair + 1].beat.to + 1

  it('goes from step to step by itself, and closes once the viewer is asked something', async () => {
    const { rerender } = render(view(before))
    await pass(10)
    expect(panel()).toBeNull()
    rerender(view(after))
    await pass(10)
    expect(panel()!.textContent).toContain(text(pair))
    expect(count()).toBe('3')
    await pass(1100)
    expect(count()).toBe('2')
    expect(panel()!.textContent).toContain(text(pair))
    await pass(2000)
    expect(panel()!.textContent).toContain(text(pair + 1))
    expect(count()).toBe('3')
    // All later steps with it, up to the viewer's next decision.
    const asked = at.findIndex((s, n) => n > after && s.pendingPlayerIds.includes(me) && s.game.turn > at[after].game.turn)
    rerender(view(asked))
    await pass(10)
    fireEvent.click(within(panel()!).getByRole('button', { name: 'Skip' }))
    await pass(10)
    expect(panel()).toBeNull()
  }, 30_000)

  it('stays on a step once clicked anywhere, and counts down the next one after Go on', async () => {
    const { rerender } = render(view(before))
    await pass(10)
    rerender(view(after))
    await pass(10)
    fireEvent.pointerDown(document.body)
    await pass(20_000)
    expect(panel()!.textContent).toContain(text(pair))
    expect(count()).toBeNull()
    fireEvent.click(within(panel()!).getByRole('button', { name: 'Go on' }))
    await pass(10)
    expect(panel()!.textContent).toContain(text(pair + 1))
    expect(count()).toBe('3')
  }, 30_000)

  it('stays on the last step too when clicked while a computer thinks', async () => {
    const { rerender } = render(view(before))
    await pass(10)
    rerender(view(steps[pair].beat.to + 1))
    await pass(4000)
    expect(panel()!.textContent).toContain(text(pair))
    fireEvent.pointerDown(document.body)
    rerender(view(after))
    await pass(10_000)
    expect(panel()!.textContent).toContain(text(pair))
    fireEvent.click(within(panel()!).getByRole('button', { name: 'Go on' }))
    await pass(10)
    expect(panel()!.textContent).toContain(text(pair + 1))
  }, 30_000)

  it('doesn’t stop the countdown for the button that goes on', async () => {
    const { rerender } = render(view(before))
    await pass(10)
    rerender(view(after))
    await pass(10)
    fireEvent.pointerDown(within(panel()!).getByRole('button', { name: 'Next' }))
    expect(count()).toBe('3')
    fireEvent.click(within(panel()!).getByRole('button', { name: 'Next' }))
    await pass(10)
    expect(panel()!.textContent).toContain(text(pair + 1))
  }, 30_000)

  it('waits on a step that hit the viewer', async () => {
    const hit = steps.findIndex((s, i) => shownLive(s, computers) && !s.beat.fights.length && touched(i).empires.length > 0)
    const { rerender } = render(view(steps[hit].beat.from))
    await pass(10)
    rerender(view(steps[hit].beat.to + 1))
    await pass(10)
    await pass(30_000)
    expect(panel()!.textContent).toContain(text(hit))
    expect(panel()!.textContent).toMatch(/Your /)
    expect(count()).toBeNull()
    fireEvent.click(within(panel()!).getByRole('button', { name: 'Go on' }))
    await pass(10)
    expect(panel()?.textContent ?? '').not.toMatch(/Go on/)
  }, 30_000)

  it('shows the result of the viewer’s battle in its window', async () => {
    const fought = steps.findIndex((s) => foughtBy(s, whole.game, me) !== null)
    const { rerender } = render(view(steps[fought].beat.from))
    await pass(10)
    rerender(view(steps[fought].beat.to + 1))
    await pass(10)
    expect(screen.getByRole('dialog', { name: /^Result of the battle/ })).toBeTruthy()
  }, 30_000)

  it('shows it after What happened, when that was open as the battle came', async () => {
    const fought = steps.findIndex((s) => foughtBy(s, whole.game, me) !== null)
    const { rerender } = render(view(steps[fought].beat.from))
    await pass(10)
    fireEvent.click(screen.getByRole('button', { name: /What happened/ }))
    rerender(view(steps[fought].beat.to + 1))
    await pass(10)
    expect(screen.queryByRole('dialog', { name: /^Result of the battle/ })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Back to now' }))
    await pass(10)
    expect(screen.getByRole('dialog', { name: /^Result of the battle/ })).toBeTruthy()
  }, 30_000)

  it('can be turned off, and on again in What happened', async () => {
    const { rerender } = render(view(before))
    await pass(10)
    rerender(view(after))
    await pass(10)
    fireEvent.click(within(panel()!).getByRole('button', { name: 'Turn off' }))
    await pass(10)
    expect(panel()).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: /What happened/ }))
    const box = screen.getByRole<HTMLInputElement>('checkbox', { name: /as they happen/ })
    expect(box.checked).toBe(false)
    fireEvent.click(box)
    expect(box.checked).toBe(true)
  }, 30_000)
})
