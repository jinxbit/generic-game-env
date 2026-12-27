// "What happened" (../view/table/recap.ts, Recap.tsx): stepping through what
// the others did since your last turn.

import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { applyUndoAction, buildGameLogFrom, createGameLogBuilder, createRandom, replayActions, type GameLogBuilder } from '@game-platform/sdk'
import type { PlatformSlots } from '@game-platform/sdk/ui'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { candidateMoves } from '../bots.ts'
import { gameDefinition, type GameState } from '../rules.ts'
import { newGame, play, simplestMove } from '../testing.ts'
import type { GameAction } from '../types.ts'
import { GameView } from '../view/GameView.tsx'
import { gameLog } from '../view/table/gameLog.ts'
import { eventNumbers, marchArrows, newsFor, recapSteps, sinceTurnOf, yoursIn } from '../view/table/recap.ts'

if (!('ResizeObserver' in globalThis)) {
  ;(globalThis as Record<string, unknown>).ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
}

const PREFER = ['START_EMPIRE', 'SETUP_CAPITAL', 'BUILD', 'MOVES', 'MOVE', 'TRADE_WITH', 'URBANISE']
const ok = (s: GameState, a: GameAction) => {
  try {
    return gameDefinition.applyAction(s, a, createRandom('log', s.actionHistory.length)).ok
  } catch {
    return false
  }
}
function eager(s: GameState, seed: number): GameAction {
  for (const p of s.pendingPlayerIds) {
    const moves = candidateMoves(s, p, seed)
    for (const type of PREFER) {
      const a = moves.find((c) => c.type === type && ok(s, c))
      if (a) return a
    }
  }
  return simplestMove(s, seed)
}

const genesis = newGame({ players: 4, options: { map: 'ce', cardSets: ['ce'], artefactEffects: true }, seed: 11 })
let live = genesis
for (let i = 0; live.game.turn < 6; i++) live = play(live, eager(live, 1 + (i % 5)), 100 + i)

const builder = createGameLogBuilder(genesis)
const told = builder.build(live.actionHistory)
const boardOf = (b: GameLogBuilder, index: number) => {
  const steps = b.stateAfter(index)
  let step = steps.next()
  while (!step.done) step = steps.next()
  return step.value as GameState | null
}
const stateAfter = (index: number) => boardOf(builder, index)
const log = gameLog(told.events, told.state)
const steps = recapSteps(log)

afterEach(cleanup)

describe('the steps', () => {
  it('cover the log in order, each with something to tell', () => {
    for (const { beat } of steps) {
      expect(beat.parts.length + beat.details.length).toBeGreaterThan(0)
      expect(beat.to).toBeGreaterThanOrEqual(beat.from)
    }
    for (const e of log) {
      expect(e.beats[0].from).toBe(e.from)
      expect(e.beats[e.beats.length - 1].to).toBe(e.to)
      expect(e.details).toEqual(e.beats.flatMap((b) => b.details))
    }
  })

  it('show a battle apart from what led to it and what came after', () => {
    const fought = log.find((e) => e.action === 'start' && e.beats.some((b) => b.battles.length))!
    const battle = fought.beats.findIndex((b) => b.battles.length)
    expect(battle).toBe(1)
    expect(fought.beats[0].parts[0]).toMatch(/^rise in /)
    expect(fought.beats[1].parts[0]).toMatch(/^(beat|lose to|fight) /)
    expect(fought.beats[2].parts[0]).toMatch(/^march from /)
  })

  it('begin right after my last turn, stepping over the one I am in', () => {
    for (const me of live.turnOrder) {
      for (let end = 1; end <= steps.length; end++) {
        const i = sinceTurnOf(steps, me, end)
        if (i > 0) expect(steps[i - 1].entry.player).toBe(me)
        if (i < end) expect(steps[i].entry.player).not.toBe(me)
        // From there on nobody but the others, then at most what I do now.
        const rest = steps.slice(i, end).map((s) => s.entry.player === me)
        expect(rest).toEqual([...rest].sort((a, b) => Number(a) - Number(b)))
      }
    }
  })

  it('count as news only what came after my last move', () => {
    const last = steps.findLast((s) => s.entry.player)!.entry.player!
    const upTo = steps.slice(0, steps.findLastIndex((s) => s.entry.player === last) + 1)
    expect(newsFor(upTo, last)).toBe(0)
    const other = live.turnOrder.find((p) => p !== last)!
    expect(newsFor(upTo, other)).toBeGreaterThan(0)
    expect(newsFor(upTo, null)).toBe(0)
  })

  it('begin with the Harvest when my own move brought it on', () => {
    const end = steps.findIndex((s, i) => i > 0 && s.entry.kind === 'end' && steps[i - 1].entry.player)
    const upTo = steps.slice(0, end + 1)
    const me = steps[end - 1].entry.player
    expect(sinceTurnOf(upTo, me)).toBe(end)
    expect(newsFor(upTo, me)).toBe(1)
  })

  it('draw their marches from where the units stood', () => {
    const marching = steps.filter((s) => s.beat.parts.some((p) => p.startsWith('march from ')))
    expect(marching.length).toBeGreaterThan(2)
    for (const { beat } of marching) {
      const before = stateAfter(beat.from - 1)!.game
      const arrows = marchArrows(live.actionHistory, beat, before)
      expect(arrows.length).toBeGreaterThan(0)
      for (const a of arrows) {
        expect(beat.areas).toContain(a.from)
        expect(before.units[Object.keys(before.units).find((id) => before.units[id].area === a.from)!]).toBeTruthy()
      }
    }
  })

  it('number the areas they happened in', () => {
    const start = Math.max(0, steps.length - 12)
    const all = eventNumbers(steps, start, start - 1)
    steps.slice(start).forEach(({ beat }, i) => {
      for (const a of beat.areas) expect(all[a]).toMatchObject({ tone: 'ok', number: true })
      const first = beat.areas.find((a) => !steps.slice(start, start + i).some((s) => s.beat.areas.includes(a)))
      if (first) expect(all[first].text.split(' ')[0]).toBe(`${i + 1}`)
    })
    const fight = steps.findIndex((s) => s.beat.battles.length)
    const at = eventNumbers(steps, 0, fight)
    expect(at[steps[fight].beat.battles[0]]).toEqual({ text: `${fight + 1} ⚔`, tone: 'danger', number: true })
    expect(Object.entries(at).filter(([a, b]) => !steps[fight].beat.areas.includes(a) && b.tone !== 'off')).toEqual([])
    // One the log names no area for goes where the map changed.
    const nowhere = [{ ...steps[0], beat: { ...steps[0].beat, areas: [], battles: [] } }]
    expect(eventNumbers(nowhere, 0, 0, ['egypt'])).toEqual({ egypt: { text: '1', tone: 'ok', number: true } })
  })

  it('say when my own empires were in it', () => {
    const hit = steps.find((s) => s.beat.battles.length && s.beat.empires.length > 1)!
    const me = [...live.game.fallen, ...Object.values(live.game.empires)].find((e) => hit.beat.empires.includes(e.id) && e.owner !== hit.entry.player)?.owner
    if (me) expect(yoursIn(hit, live.game, me)).toHaveLength(1)
    expect(yoursIn(hit, live.game, hit.entry.player)).toEqual([])
  })
})

describe('the board after an entry', () => {
  // Something taken back along the way, for the boards to step over.
  let s = genesis
  for (let i = 0; i < 150; i++) {
    s = play(s, eager(s, 1 + (i % 5)), 100 + i)
    if (i % 40 !== 39) continue
    const undone = applyUndoAction(genesis, s, null)
    if (undone.ok) s = undone.state as GameState
  }

  it('is what a replay up to it gives, near the end and far back', () => {
    const n = s.actionHistory.length
    const undo = s.actionHistory.findIndex((e) => e.action.type === 'UNDO_ACTION')
    expect(undo).toBeGreaterThan(0)
    const reader = createGameLogBuilder(genesis)
    reader.build(s.actionHistory)
    // Taken up again from what a browser saved, it has only a few states near the end to start from.
    const restored = createGameLogBuilder(genesis)
    expect(restored.restore(reader.save()!, s.actionHistory)).toBe(true)
    for (const b of [reader, restored]) {
      for (const index of [n - 1, n - 2, n - 30, undo + 1, undo, undo - 1, undo - 2, 0]) {
        expect(JSON.stringify(boardOf(b, index)!.game)).toBe(JSON.stringify(replayActions(genesis, s.actionHistory.slice(0, index + 1)).game))
      }
      expect(boardOf(b, -1)).toBe(genesis)
      expect(boardOf(b, n)).toBeNull()
    }
  })
})

describe('on the table', () => {
  let wide = 0
  beforeEach(() => {
    wide = window.innerWidth
    window.innerWidth = 390
  })
  afterEach(() => {
    window.innerWidth = wide
  })
  const me = live.turnOrder.find((p) => newsFor(steps, p) > 1)!
  const show = (over: Partial<PlatformSlots> = {}) => {
    const platform = { title: 'Room', menu: null, nextGame: null, history: null, reviewBanner: null, notices: null, chat: null, chatUnread: 0, log: null, logEvents: buildGameLogFrom(genesis, live.actionHistory), stateAfter: async (i: number) => stateAfter(i), ...over } as PlatformSlots
    return render(<GameView state={live} players={live.players.map((p) => ({ id: p.id, display_name: p.displayName, color: '#888' }))} myPlayerId={me} submitting={false} onAction={() => {}} platform={platform} />)
  }

  it('opens on the end of my turn, steps through to now and gives the map back', async () => {
    show()
    const since = steps.slice(sinceTurnOf(steps, me))
    fireEvent.click(screen.getByRole('button', { name: /What happened/ }))
    const panel = screen.getByRole('region', { name: 'Since your turn' })
    expect(within(panel).getByText('The end of your turn')).toBeTruthy()
    expect(within(panel).getAllByRole('listitem')).toHaveLength(since.length)
    expect(within(panel).getAllByRole('listitem').map((x) => x.textContent!.match(/^\d+/)![0])).toEqual(since.map((_, i) => `${i + 1}`))
    for (let i = 0; i < since.length; i++) {
      fireEvent.click(within(panel).getByRole('button', { name: 'Next' }))
      await waitFor(() => expect(within(panel).getByText(`${i + 1} of ${since.length}`)).toBeTruthy())
    }
    fireEvent.click(within(panel).getByRole('button', { name: 'Done' }))
    expect(screen.queryByRole('region', { name: 'Since your turn' })).toBeNull()
    expect(screen.getByRole('button', { name: /What happened/ })).toBeTruthy()
  }, 30_000)

  it('goes a turn further back, and says when a board cannot be read', async () => {
    show({ stateAfter: async () => null })
    fireEvent.click(screen.getByRole('button', { name: /What happened/ }))
    const panel = screen.getByRole('region', { name: 'Since your turn' })
    const before = within(panel).getAllByRole('listitem').length
    fireEvent.click(within(panel).getByRole('button', { name: 'A turn earlier' }))
    expect(within(panel).getAllByRole('listitem').length).toBeGreaterThan(before)
    expect((await within(panel).findByRole('alert')).textContent).toContain('could not be read')
  }, 30_000)

  it('goes back past the end of my turn, to the beginning of the game', async () => {
    show()
    fireEvent.click(screen.getByRole('button', { name: /What happened/ }))
    const panel = screen.getByRole('region', { name: 'Since your turn' })
    const back = () => within(panel).getByRole<HTMLButtonElement>('button', { name: 'Back' })
    const start = sinceTurnOf(steps, me)
    const before = sinceTurnOf(steps, me, start)
    fireEvent.click(back())
    await waitFor(() => expect(within(panel).getByText(`${start - before} of ${steps.length - before}`)).toBeTruthy())
    for (let i = 0; i < 1000 && !back().disabled; i++) fireEvent.click(back())
    expect(back().disabled).toBe(true)
    expect(within(panel).getByText('The beginning of the game')).toBeTruthy()
    expect(within(panel).getAllByRole('listitem')).toHaveLength(steps.length)
    expect(within(panel).queryByRole('button', { name: 'A turn earlier' })).toBeNull()
  }, 60_000)

  it('is offered on a phone only while the panel is shut', () => {
    show()
    expect(screen.getByRole('button', { name: /What happened/ })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /^Open the orders/ }))
    expect(screen.queryByRole('button', { name: /What happened/ })).toBeNull()
    fireEvent.click(screen.getAllByRole('button', { name: 'Close the panel' })[0])
    expect(screen.getByRole('button', { name: /What happened/ })).toBeTruthy()
  }, 30_000)

  it('is not offered where the platform cannot show the past', () => {
    show({ stateAfter: undefined })
    expect(screen.queryByRole('button', { name: /What happened/ })).toBeNull()
  }, 30_000)
})
