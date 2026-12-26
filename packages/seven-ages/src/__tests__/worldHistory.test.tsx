// The History map mode: the moments of the world read from the past the
// platform hands over (view/table/worldHistory.ts), and the timeline that
// steps the map through them (view/table/WorldHistory.tsx).

import { act, cleanup, fireEvent, render, renderHook, screen, waitFor, within } from '@testing-library/react'
import { applyLoggedAction, applyUndoAction, resolveHistory, type GameState as PlatformState } from '@game-platform/sdk'
import type { PastStates, PlatformSlots } from '@game-platform/sdk/ui'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { GameState } from '../rules.ts'
import { newGame, play, simplestMove } from '../testing.ts'
import type { AnnalEntry, GameData } from '../types.ts'
import { GameView } from '../view/GameView.tsx'
import { CE_MAP } from '../data/maps/ce.ts'
import { offMiddle, REST, whenStill } from '../view/grid/whenStill.ts'
import { MapSvg, type Reach } from '../view/Board.tsx'
import { earnedTurn, GloryByTurn } from '../view/table/GloryByTurn.tsx'
import { GloryGraph } from '../view/table/GloryGraph.tsx'
import type { Table } from '../view/table/context.ts'
import { useWorldHistory } from '../view/table/WorldHistory.tsx'
import { changesText, eventLine, worldHistory, yearsOf, type WorldMoment } from '../view/table/worldHistory.ts'
import { MAP_WIDTH } from '../view/mapShapes.ts'

if (!('ResizeObserver' in globalThis)) {
  ;(globalThis as Record<string, unknown>).ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
}

afterEach(cleanup)

const genesis = newGame({ players: 3 })

function advance(from: GameState, until: (s: GameState) => boolean): GameState {
  let s = from
  for (let i = 0; i < 1500 && s.status === 'active' && !until(s); i++) s = play(s, simplestMove(s, i % 3), i)
  return s
}

const live = advance(genesis, (s) => s.game.turn >= 6)

function pastOf(state: PlatformState): PastStates {
  return {
    start: genesis,
    steps: resolveHistory(state.actionHistory).effective.map((entry) => ({ entry, inEffect: true })),
    next: (before, { entry }) => {
      const r = applyLoggedAction(before, entry)
      if (!r.ok) throw new Error(r.error)
      return r.state
    },
  }
}

const holders = (g: GameData) => Object.fromEntries(Object.entries(g.areas).map(([id, a]) => [id, a.heldBy]))

describe('the moments of the world', () => {
  it('begin before the first empire, end now, and keep the map as it was at each', async () => {
    const moments = (await worldHistory().read(pastOf(live)))!
    expect(Object.keys(moments[0].game.empires)).toEqual([])
    expect(holders(moments.at(-1)!.game)).toEqual(holders(live.game))
    expect(moments.at(-1)!.game.units).toEqual(live.game.units)
    // Every moment but the first and now has something to show.
    for (const m of moments.slice(1, -1)) expect(m.changed.length + m.events.length).toBeGreaterThan(0)
    // One the chronicle is silent on is told from the map.
    moments.slice(1, -1).forEach((m, i) => {
      if (!m.events.length) expect(changesText(moments[i].game, m).length).toBeGreaterThan(0)
    })
    // Every rise and battle is told once.
    const told = moments.flatMap((m) => m.events.map((e) => e.seq))
    expect(new Set(told).size).toBe(told.length)
    for (const e of live.game.chronicle) if (e.kind === 'empireRises' || e.kind === 'battle') expect(told).toContain(e.seq)
    // Heavy texts are left behind.
    for (const m of moments) expect(m.game.chronicle).toEqual([])
  })

  it('goes on from what it has read after a move, and gives what a fresh read gives', async () => {
    const history = worldHistory()
    await history.read(pastOf(live))
    const later = advance(live, (s) => s.game.turn >= 7)
    const past = pastOf(later)
    const next = vi.fn(past.next)
    const moments = await history.read({ ...past, next })
    expect(next).toHaveBeenCalledTimes(past.steps.length - pastOf(live).steps.length)
    expect(moments).toEqual(await worldHistory().read(pastOf(later)))
  })

  it('leaves out moves an Undo took back', async () => {
    const history = worldHistory()
    await history.read(pastOf(live))
    let undone: PlatformState = live
    for (let i = 0; i < 12; i++) {
      const r = applyUndoAction(genesis, undone, 'p1')
      if (!r.ok) throw new Error(r.error)
      undone = r.state
    }
    const moments = (await history.read(pastOf(undone)))!
    expect(moments).toEqual(await worldHistory().read(pastOf(undone)))
    expect(holders(moments.at(-1)!.game)).toEqual(holders(undone.game as GameData))
  })

  it('takes over cleanly from a read that was stopped', async () => {
    const history = worldHistory()
    let slow = 0
    const past = pastOf(live)
    const stopped = history.read({ ...past, next: (b, s) => (slow++ < 3 ? (until(performance.now() + 15), past.next(b, s)) : past.next(b, s)) }, undefined, () => true)
    const moments = await history.read(past)
    expect(await stopped).toBeNull()
    expect(moments).toEqual(await worldHistory().read(past))
  })

  it('add up each empire’s glory: every Harvest, and what it won or lost in between', async () => {
    const moments = (await worldHistory().read(pastOf(live)))!
    const now = moments.at(-1)!.glory
    // Nobody bought glory or was held at 0 here, so the empires' sums are the players' totals.
    const owner = new Map([...Object.values(live.game.empires), ...live.game.fallen].map((e) => [e.id, e.owner]))
    for (const p of Object.keys(live.game.players)) {
      const sum = Object.entries(now).reduce((n, [id, v]) => n + (owner.get(id) === p ? v : 0), 0)
      expect(sum).toBe(live.game.players[p].glory)
    }
    expect(Object.values(now).some((n) => n > 0)).toBe(true)
    expect(moments[0].glory).toEqual({})
    // Every Harvest is a moment of its own, told in one short line.
    const harvest = moments.flatMap((m) => m.events).find((e) => e.kind === 'harvest')!
    expect(eventLine(harvest, (id) => id)).toMatch(/^Harvest of turn \d+/)
    expect(eventLine(harvest, (id) => id, true)).toMatch(/^Harvest of turn \d+\.$/)
  })

  it('keep each turn’s earnings apart, adding up to the totals', async () => {
    const now = (await worldHistory().read(pastOf(live)))!.at(-1)!
    const sums: Record<string, number> = {}
    for (const row of Object.values(now.earned)) for (const [id, n] of Object.entries(row)) sums[id] = (sums[id] ?? 0) + n
    expect(sums).toEqual(Object.fromEntries(Object.entries(now.glory).filter(([, n]) => n)))
    const harvest = live.game.chronicle.findLast((e) => e.kind === 'harvest')!
    const lines = harvest.data!.lines as { empireId: string; glory: number }[]
    for (const l of lines) if (l.glory) expect(now.earned[harvest.turn][l.empireId]).toBeGreaterThanOrEqual(l.glory)
  })

  it('are dated from the annals, where they are written', async () => {
    const moments = (await worldHistory().read(pastOf(live)))!
    const i = moments.findIndex((m) => m.events.length)
    const annal = { events: [moments[i].events[0].seq], year: 'c. 2400 BC' } as AnnalEntry
    const years = yearsOf(moments, [annal])
    expect(years.slice(0, i).every((y) => y === null)).toBe(true)
    expect(years[i]).toBe('c. 2400 BC')
    expect(years.at(-1)).toBe('c. 2400 BC')
  })
})

/** Holds the page, as a slow replay would. */
function until(at: number) {
  while (performance.now() < at);
}

describe('the History map', { timeout: 30000 }, () => {
  /** The past is read beside a whole map being drawn: allow a busy CI runner its time. */
  const SLOW = { timeout: 10000 }
  const slots = (pastStates: PlatformSlots['pastStates']): PlatformSlots => ({ title: 'Test game', menu: null, nextGame: null, history: null, reviewBanner: null, notices: null, chat: null, chatUnread: 0, log: null, pastStates })
  const view = (platform: PlatformSlots, onAction = () => {}) => <GameView state={live} players={live.players.map((p) => ({ id: p.id, display_name: p.displayName, color: '#e11d48' }))} myPlayerId={live.pendingPlayerIds[0]} submitting={false} onAction={onAction} platform={platform} />

  it('is not offered where the platform has no past to give', () => {
    render(view(slots(undefined)))
    expect(screen.queryByRole('button', { name: 'History' })).toBeNull()
  })

  it('steps the map back to the empty world and forward again, sending nothing', async () => {
    const sent = vi.fn()
    render(view(slots(async () => pastOf(live)), sent))
    fireEvent.click(screen.getByRole('button', { name: 'History' }))
    const bar = await screen.findByRole('region', { name: 'World history' }, SLOW)
    const slider = (await within(bar).findByRole('slider', { name: 'Moment in history' }, SLOW)) as HTMLInputElement
    expect(slider.value).toBe(slider.max)
    expect(within(bar).getByText('Now')).toBeTruthy()
    fireEvent.click(within(bar).getByRole('button', { name: 'To the beginning' }))
    expect(within(bar).getByText('Before the first turn')).toBeTruthy()
    fireEvent.change(slider, { target: { value: '1' } })
    expect(within(bar).getByText(/^2 of /)).toBeTruthy()
    fireEvent.click(document.querySelector('[data-area]')!)
    expect(sent).not.toHaveBeenCalled()
  })

  it('draws each empire’s glory over the same line of time, and lifts one out', async () => {
    render(view(slots(async () => pastOf(live))))
    fireEvent.click(screen.getByRole('button', { name: 'History' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Glory' }, SLOW))
    const list = screen.getByRole('list', { name: 'Glory gained by then' })
    const values = within(list).getAllByRole('button').map((b) => Number(b.querySelector('strong')!.textContent))
    expect(values).toEqual([...values].sort((a, b) => b - a))
    expect(document.querySelectorAll('[data-glory-line]').length).toBe(values.length)
    fireEvent.click(within(list).getAllByRole('button')[0])
    expect([...document.querySelectorAll('[data-glory-line]')].filter((g) => g.getAttribute('opacity') === '1').length).toBe(1)
    // The slider is still there: back at the beginning nobody has any.
    fireEvent.change(screen.getByRole('slider', { name: 'Moment in history' }), { target: { value: '0' } })
    expect(within(list).queryAllByRole('button')).toEqual([])
  })

  it('keeps secret glory back until the game is over, then shows all of its past', async () => {
    const past = await worldHistory().read(pastOf(live))
    const secret = (ended: GameData['ended']) => past!.map((m, i) => ({ ...m, game: { ...m.game, gloryBank: 50, ended: i === past!.length - 1 ? ended : null } }))
    const graph = (moments: WorldMoment[]) => <GloryGraph moments={moments} at={moments.length - 3} axis={null}>{null}</GloryGraph>
    const { rerender } = render(graph(secret(null)))
    expect(screen.getByText('Glory is secret in this game.')).toBeTruthy()
    rerender(graph(secret({ reason: 'Over.' })))
    expect(screen.getByRole('list', { name: 'Glory gained by then' })).toBeTruthy()
  })

  it('counts bought glory for the empire that paid for it', async () => {
    // The harness's players bought none: put a purchase before the last Harvest.
    const last = live.game.chronicle.findLast((e) => e.kind === 'harvest')!
    const buyer = last.empires![0]
    const plain = (await worldHistory().read(pastOf(live)))!.at(-1)!
    const past = pastOf(live)
    const next = past.next
    past.next = (s, step) => {
      const g = next(s, step) as GameState
      const chronicle = g.game.chronicle.flatMap((e) => (e.seq === last.seq && e.kind === 'harvest' ? [{ ...e, seq: e.seq - 0.5, kind: 'gloryBought', text: '', empires: [buyer], data: { glory: 3, cost: 150 } }, e] : [e]))
      return { ...g, game: { ...g.game, chronicle } }
    }
    const now = (await worldHistory().read(past))!.at(-1)!
    expect(now.glory[buyer]).toBe((plain.glory[buyer] ?? 0) + 3)
    expect(now.earned[last.turn][buyer]).toBe((plain.earned[last.turn]?.[buyer] ?? 0) + 3)
  })

  it('shows the glory each empire earned in the turn shown', async () => {
    const moments = (await worldHistory().read(pastOf(live)))!
    const at = moments.findIndex((m) => m.events.some((e) => e.kind === 'harvest' && Object.keys(m.earned[e.turn] ?? {}).length))
    const turn = moments[at].events.find((e) => e.kind === 'harvest')!.turn
    const { earned } = moments.at(-1)!
    expect(earnedTurn(moments[at], earned)).toBe(turn)
    render(<GloryByTurn moments={moments} at={at} axis={null}>{null}</GloryByTurn>)
    const list = screen.getByRole('list', { name: `Glory earned in turn ${turn}` })
    expect(within(list).getAllByRole('button').length).toBe(Object.values(earned[turn]).filter(Boolean).length)
    expect(document.querySelectorAll(`[data-turn="${turn}"] [data-earned]`).length).toBe(Object.values(earned[turn]).filter(Boolean).length)
    // Each column is stacked in the list's order, the most on top.
    const top = [...document.querySelectorAll(`[data-turn="${turn}"] [data-earned]`)].sort((a, b) => Number(a.getAttribute('y')) - Number(b.getAttribute('y')))
    const names = top.map((x) => moments.at(-1)!.game.empires[x.getAttribute('data-earned')!]?.name ?? moments[at].game.empires[x.getAttribute('data-earned')!]?.name)
    within(list).getAllByRole('button').forEach((b, i) => expect(b.textContent).toContain(names[i]))
    // The turn being played has none yet: the last one scored shows instead.
    expect(earnedTurn({ ...moments.at(-1)!, turn: 99, events: [] }, earned)).toBe(Math.max(...Object.keys(earned).map(Number)))
  })

  it('minimises to the play controls and back', async () => {
    render(view(slots(async () => pastOf(live))))
    fireEvent.click(screen.getByRole('button', { name: 'History' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Minimise to the play controls' }, SLOW))
    expect(screen.queryByRole('slider', { name: 'Moment in history' })).toBeNull()
    expect(screen.queryByRole('group', { name: 'Chart' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Play' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Show the whole history panel' }))
    expect(screen.getByRole('slider', { name: 'Moment in history' })).toBeTruthy()
  })

  it('plays on by itself from the beginning', async () => {
    render(view(slots(async () => pastOf(live))))
    fireEvent.click(screen.getByRole('button', { name: 'History' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Play' }, SLOW))
    fireEvent.click(screen.getByRole('button', { name: '4×' }))
    expect(screen.getByText(/^1 of /)).toBeTruthy()
    await waitFor(() => expect(screen.getByText(/^2 of /)).toBeTruthy(), { timeout: 10000 })
    fireEvent.click(screen.getByRole('button', { name: 'Pause' }))
  })

  it('glides to a moment out of view first, and shows it once the map is there', async () => {
    const platform = slots(async () => pastOf(live))
    const table = { mode: 'history', state: live, players: [], g: live.game } as unknown as Table
    const { result } = renderHook(() => useWorldHistory(table, platform))
    await waitFor(() => expect(result.current.moments.length).toBeGreaterThan(0), SLOW)
    const to = result.current.moments.findIndex((m) => m.changed.length)
    act(() => result.current.go(to - 1))
    // In view: shown at once.
    const reach = vi.fn((_area: string, _then: () => void): (() => void) | null => null)
    result.current.reach.current = reach
    act(() => result.current.step(1))
    expect(result.current.at).toBe(to)
    act(() => result.current.go(to - 1))
    const cancel = vi.fn()
    let arrived = () => {}
    reach.mockImplementation((_, then) => ((arrived = then), cancel))
    act(() => result.current.step(1))
    expect(reach.mock.lastCall![0]).toBe(result.current.moments[to].changed[0])
    expect(result.current.at).toBe(to - 1)
    act(() => arrived())
    expect(result.current.at).toBe(to)
    // The slider calls a glide off.
    act(() => result.current.go(to - 1))
    act(() => result.current.step(1))
    act(() => result.current.go(0))
    expect(cancel).toHaveBeenCalledTimes(1)
    expect(result.current.at).toBe(0)
  })

  it('glides on the outlined map only to an area far from the middle of the view', () => {
    const reach: { current: Reach | null } = { current: null }
    const map = CE_MAP
    const { container } = render(<MapSvg map={map} fill reach={reach} />)
    const el = container.querySelector<HTMLElement>('.overflow-auto')!
    // jsdom lays nothing out: a view of a tenth of the map, at its top left corner.
    const [w, h] = [MAP_WIDTH[map.id], map.height!]
    Object.defineProperties(el, { clientWidth: { value: w / 10 }, clientHeight: { value: h / 10 }, scrollWidth: { value: w }, scrollHeight: { value: h } })
    const rect = (width: number, height: number) => () => ({ left: 0, top: 0, right: width, bottom: height, width, height }) as DOMRect
    el.getBoundingClientRect = rect(w / 10, h / 10)
    ;(el.firstElementChild as HTMLElement).getBoundingClientRect = rect(w, h)
    el.scrollTo = vi.fn() as unknown as typeof el.scrollTo
    const far = map.areas.find((a) => a.x > w / 5)!
    const stop = reach.current!(far.id, () => {})
    expect(stop).not.toBeNull()
    stop!()
    expect(el.scrollTo).toHaveBeenCalledWith({ left: far.x - w / 20, top: expect.closeTo(far.y - h / 20), behavior: 'smooth' })
    ;(el.firstElementChild as HTMLElement).getBoundingClientRect = rect(w / 10, h / 10)
    expect(reach.current!(far.id, () => {})).toBeNull()
  })

  it('leaves a moment near the middle where it is, and one the map cannot centre', () => {
    const el = { clientWidth: 400, clientHeight: 600, scrollLeft: 0, scrollTop: 500, scrollWidth: 2000, scrollHeight: 2000 } as HTMLElement
    expect(offMiddle(el, { left: 90, top: 640 })).toBe(false)
    expect(offMiddle(el, { left: 110, top: 500 })).toBe(true)
    expect(offMiddle(el, { left: 0, top: 660 })).toBe(true)
    // At the map's left edge already: nowhere to go.
    expect(offMiddle(el, { left: -150, top: 500 })).toBe(false)
  })

  it('counts the map as still once it has rested a moment', () => {
    vi.useFakeTimers()
    try {
      const el = document.createElement('div')
      const then = vi.fn()
      whenStill(el, then)
      vi.advanceTimersByTime(REST - 1)
      el.dispatchEvent(new Event('scroll'))
      vi.advanceTimersByTime(REST - 1)
      expect(then).not.toHaveBeenCalled()
      vi.advanceTimersByTime(1)
      expect(then).toHaveBeenCalledTimes(1)
      whenStill(el, then)()
      vi.advanceTimersByTime(REST * 2)
      expect(then).toHaveBeenCalledTimes(1)
    } finally {
      vi.useRealTimers()
    }
  })

  it('says so when the past could not be read, and tries again', async () => {
    let calls = 0
    render(view(slots(async () => (calls++ ? pastOf(live) : null))))
    fireEvent.click(screen.getByRole('button', { name: 'History' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Try again' }, SLOW))
    expect(await screen.findByRole('slider', { name: 'Moment in history' }, SLOW)).toBeTruthy()
  })
})
