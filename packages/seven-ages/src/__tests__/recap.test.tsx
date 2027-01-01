// "What happened" (../view/table/recap.ts, Recap.tsx): stepping through what
// the others did since your last turn.

import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { applyUndoAction, buildGameLogFrom, createGameLogBuilder, createRandom, replayActions, type GameLogBuilder } from '@game-platform/sdk'
import type { PlatformSlots } from '@game-platform/sdk/ui'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { cases as SPECIALS } from '../../effects/specials/costs.cases.ts'
import { runCase } from '../../effects/kit.ts'
import { candidateMoves } from '../bots.ts'
import { gameDefinition, type GameState } from '../rules.ts'
import { newGame, play, simplestMove } from '../testing.ts'
import type { GameAction } from '../types.ts'
import { GameView } from '../view/GameView.tsx'
import { gameLog } from '../view/table/gameLog.ts'
import { eventNumbers, marchArrows, newsFor, numberOf, recapSteps, sinceTurnOf, turnAround, turnsOf, yoursIn } from '../view/table/recap.ts'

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

  it('begin each turn with every player’s choice of actions, named once the turn is over', () => {
    for (const turn of turnsOf(steps).filter((n) => n >= 1)) {
      const [start, end] = turnAround(steps, steps.findIndex((s) => s.entry.turn === turn))
      const own = steps.slice(start, end)
      const chosen = own.filter((s) => s.beat.choice)
      expect(own.slice(0, chosen.length)).toEqual(chosen)
      const placed = live.actionHistory.filter((e) => e.turn === turn && e.action.type === 'PLACE_MARKERS')
      expect(chosen.map((s) => s.beat.choice!.player)).toEqual(placed.map((e) => e.action.playerId))
      for (const { beat } of chosen) {
        expect(live.actionHistory[beat.choice!.at].action).toMatchObject({ type: 'PLACE_MARKERS', playerId: beat.choice!.player })
        if (turn === live.game.turn) expect(beat.bits[0].text).toMatch(/chooses actions, face-down until they are used$/)
        else expect(beat.bits[0].text).toMatch(/ chooses .*(Production|Manoeuvre|Civilise|Trade|Destiny|Start|Discard|Wild)/)
      }
    }
    expect(steps.filter((s) => s.beat.choice).length).toBeGreaterThan(8)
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
      const after = stateAfter(beat.to)!.game
      const arrows = marchArrows(live.actionHistory, beat, before, after)
      expect(arrows.length).toBeGreaterThan(0)
      for (const a of arrows) {
        expect(beat.areas).toContain(a.from)
      }
    }
  })

  // Huns and others may march right after they are set up, all in one step: their units aren't on the board it starts from.
  it.each(['E19-1a', 'E41-1a'])('draw the marches of an empire that starts and marches off at once (%s)', (id) => {
    const { frames } = runCase(SPECIALS.find((c) => c.id === id)!)
    const [first, last] = [frames[0].state, frames[frames.length - 1].state]
    const beat = { ...steps[0].beat, from: first.actionHistory.length, to: last.actionHistory.length - 1, battles: [] }
    const moves = last.game.chronicle.filter((e) => e.kind === 'movement').flatMap((e) => e.data!.moves as { from: string; to: string; unitIds: string[] }[])
    expect(moves.length).toBeGreaterThan(0)
    expect(moves.every((m) => m.unitIds.every((u) => !first.game.units[u]))).toBe(true)
    const arrows = marchArrows(last.actionHistory, beat, first.game, last.game)
    expect(arrows.map((a) => [a.from, a.path[a.path.length - 1]])).toEqual(moves.map((m) => [m.from, m.to]))
    for (const a of arrows) expect(a).toMatchObject({ count: 1, empireId: expect.any(String), units: [{ type: expect.any(String) }] })
  })

  it('give every sub-step a number, on the area it happened in', () => {
    const start = Math.max(0, steps.length - 12)
    const all = eventNumbers(steps, start, start - 1)
    let n = 0
    const by = new Map<string, number[]>()
    steps.slice(start).forEach(({ beat }, i) => {
      expect(numberOf(steps, start, start + i)).toBe(n + 1)
      expect(beat.bits.length).toBeGreaterThan(0)
      for (const bit of beat.bits) {
        n++
        for (const a of bit.areas) by.set(a, [...(by.get(a) ?? []), n])
      }
    })
    expect(Object.keys(all).sort()).toEqual([...by.keys()].sort())
    for (const [a, ns] of by) expect(all[a]).toMatchObject({ text: expect.stringMatching(new RegExp(`^${ns.slice(0, 3).join(' · ')}`)), tone: 'ok', number: true })
    const fight = steps.findIndex((s) => s.beat.battles.length)
    const at = eventNumbers(steps, 0, fight)
    const nth = numberOf(steps, 0, fight) + steps[fight].beat.bits.findIndex((b) => b.battle)
    expect(at[steps[fight].beat.battles[0]]).toMatchObject({ text: expect.stringContaining(`${nth}`), tone: 'danger' })
    expect(at[steps[fight].beat.battles[0]].text).toMatch(/ ⚔$/)
    // One the log names no area for goes where the map changed.
    const nowhere = [{ ...steps[0], beat: { ...steps[0].beat, areas: [], battles: [], bits: [{ text: 'x', areas: [], battle: false }] } }]
    expect(eventNumbers(nowhere, 0, 0, ['egypt'])).toEqual({ egypt: { text: '1', tone: 'ok', number: true } })
  })

  it('take marches and builds told in one sentence apart', () => {
    const at = live.actionHistory.length - 1
    const last = live.game.chronicle[live.game.chronicle.length - 1]
    const [me] = Object.values(live.game.empires)
    const event = (seq: number, kind: string, text: string, areas: string[], data: Record<string, unknown>) => ({ ...last, seq, kind, text: `The ${me.name} ${text}`, empires: [me.id], areas, data })
    const march = (from: string, to: string, by: string, types: string[], cargo: string[] = []) => ({ from, to, by, units: types.length, carried: cargo.length, types, cargo })
    const state = {
      ...told.state,
      game: {
        ...live.game,
        chronicle: [
          ...live.game.chronicle,
          event(9001, 'movement', 'ship 1 Spear from Syria to Cyprus, carried by a Galley, and march from Syria and Egypt into Palestine (2 Spears), and march from Egypt into Nubia (a Spear). Nubia is entered empty, and its city is reduced.', ['syria', 'cyprus', 'egypt', 'palestine', 'nubia'], {
            moves: [march('syria', 'cyprus', 'sea', ['spear'], ['spear']), march('syria', 'palestine', 'land', ['spear']), march('egypt', 'palestine', 'land', ['spear']), march('egypt', 'nubia', 'land', ['spear'])],
          }),
          event(9002, 'built', 'build a fort in Egypt; 2 spears in Egypt; 1 spear in Syria, keeping a little back.', ['egypt', 'syria'], { units: [{ type: 'spear', area: 'egypt', count: 2 }, { type: 'spear', area: 'syria', count: 1 }], forts: ['egypt'], elite: false, left: 3 }),
        ],
      },
    } as unknown as GameState
    const events = [...told.events.filter((e) => e.entryIndex !== at), { entryIndex: at, playerId: null, message: 'x', data: { act: { player: me.owner, empireId: me.id, action: 'manoeuvre' }, ev: [9001, 9002] } }] as typeof told.events
    const beat = gameLog(events, state).at(-1)!.beats.at(-1)!
    expect(beat.bits.map((b) => [b.text, b.areas])).toEqual([
      ['ship 1 spear from Syria to Cyprus', ['cyprus']],
      ['march from Syria and Egypt into Palestine (2 spears)', ['palestine']],
      ['march from Egypt into Nubia (1 spear)', ['nubia']],
      ['Nubia is entered empty, and its city is reduced', ['nubia']],
      ['build a fort and 2 spears in Egypt', ['egypt']],
      ['build 1 spear in Syria ($3 left)', ['syria']],
    ])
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
    const total = since.reduce((n, s) => n + s.beat.bits.length, 0)
    expect(within(panel).getAllByRole('listitem')).toHaveLength(new Set(since.map((s) => s.entry)).size)
    const numbers = () => within(panel).getAllByRole('listitem').flatMap((x) => [...x.querySelectorAll('.bg-amber-300')].map((n) => Number(n.textContent)))
    expect(numbers()).toEqual(Array.from({ length: total }, (_, i) => i + 1))
    for (let i = 0; i < since.length; i++) {
      fireEvent.click(within(panel).getByRole('button', { name: 'Next' }))
      await waitFor(() => expect(within(panel).getByRole('status').textContent).toMatch(new RegExp(`^${numberOf(since, 0, i)}(–\\d+)? of ${total}$`)))
      expect(numbers()).toHaveLength(since[i].beat.bits.length)
    }
    fireEvent.click(within(panel).getByRole('button', { name: 'Done' }))
    expect(screen.queryByRole('region', { name: 'Since your turn' })).toBeNull()
    expect(screen.getByRole('button', { name: /What happened/ })).toBeTruthy()
  }, 30_000)

  it('jumps to any turn, shows that turn alone and goes on to the next', async () => {
    show()
    fireEvent.click(screen.getByRole('button', { name: /What happened/ }))
    const panel = screen.getByRole('region', { name: 'Since your turn' })
    const button = (name: string) => within(panel).getByRole<HTMLButtonElement>('button', { name })
    const turn = within(panel).getByRole<HTMLSelectElement>('combobox', { name: 'Go to turn' })
    expect([...turn.options].map((o) => Number(o.value))).toEqual(turnsOf(steps))
    const entriesOf = (n: number) => new Set(steps.filter((s) => s.entry.turn === n).map((s) => s.entry)).size
    fireEvent.change(turn, { target: { value: '3' } })
    expect(within(panel).getByRole('heading', { name: 'Turn 3' })).toBeTruthy()
    expect(within(panel).getAllByRole('listitem')).toHaveLength(entriesOf(3))
    fireEvent.click(button('The turn before'))
    expect(within(panel).getByRole('heading', { name: 'Turn 2' })).toBeTruthy()
    // Through the whole turn: Next then opens the one after, and Back returns to its last step.
    const own = steps.filter((s) => s.entry.turn === 2)
    const total = own.reduce((n, s) => n + s.beat.bits.length, 0)
    for (let i = 0; i < own.length; i++) fireEvent.click(button('Next'))
    await waitFor(() => expect(within(panel).getByRole('status').textContent).toMatch(new RegExp(`${total} of ${total}$`)))
    expect(turn.value).toBe('2')
    fireEvent.click(button('Next'))
    expect(within(panel).getByRole('heading', { name: 'Turn 3' })).toBeTruthy()
    fireEvent.click(button('Back'))
    await waitFor(() => expect(within(panel).getByRole('status').textContent).toMatch(new RegExp(`${total} of ${total}$`)))
    const last = turnsOf(steps).at(-1)!
    fireEvent.change(turn, { target: { value: `${last}` } })
    expect(button('The turn after').disabled).toBe(true)
    for (let i = 0; i < steps.filter((s) => s.entry.turn === last).length; i++) fireEvent.click(button('Next'))
    expect(button('Done')).toBeTruthy()
  }, 30_000)

  it('says when a board cannot be read', async () => {
    show({ stateAfter: async () => null })
    fireEvent.click(screen.getByRole('button', { name: /What happened/ }))
    const panel = screen.getByRole('region', { name: 'Since your turn' })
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
    await waitFor(() => expect(within(panel).getByRole('status').textContent).toMatch(new RegExp(` of ${numberOf(steps, before, steps.length) - 1}$`)))
    for (let i = 0; i < 1000 && !back().disabled; i++) fireEvent.click(back())
    expect(back().disabled).toBe(true)
    expect(within(panel).getByText('The beginning of the game')).toBeTruthy()
    expect(within(panel).getAllByRole('listitem')).toHaveLength(new Set(steps.map((s) => s.entry)).size)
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
