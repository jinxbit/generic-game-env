// The map table (the in-game screen inside the platform): it renders the
// top bar, the Orders panel and the map for a game in progress, and the
// Orders panel offers only what the rules accept.

import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import type { PlatformSlots } from '@game-platform/sdk/ui'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { arrange, newGame, play, scenarioGame, simplestMove } from '../testing.ts'
import type { GameState } from '../rules.ts'
import type { GameAction } from '../types.ts'
import { ALL_CARDS, cardById } from '../data/cards/index.ts'
import { contextFor } from '../rules.ts'
import { religiousValue } from '../engine/harvest.ts'
import { productionOutlook } from '../engine/production.ts'
import { startAge } from '../engine/start.ts'
import { ageOf, firstLevelOf } from '../data/progress.ts'
import { buildOptions, type BuildArea, type BuildChoice } from '../view/buildOptions.ts'
import { parseCounterSet, STATS } from '../data/units.ts'
import { gridFor, scalePath } from '../view/grid/gridLayout.ts'
import { DESTINATION_COLOUR } from '../view/Board.tsx'
import { CE_CARDS } from '../data/cards/ce/index.ts'
import { markerCodes } from '../view/table/ProgressTrack.tsx'
import { GameView } from '../view/GameView.tsx'
import { UNIT_TYPE, areasOf as areasOfEmpire } from '../engine/query.ts'
import { ARTEFACT_BY_ID } from '../data/artefacts.ts'
import { problem } from '../view/probe.ts'
import { reachers } from '../view/movePlanner.ts'

const platform: PlatformSlots = { title: 'Test game', menu: null, nextGame: null, history: null, reviewBanner: null, notices: null, chat: null, chatUnread: 0, log: <p>the log</p> }

function untilMarkers(state: GameState): GameState {
  let s = state
  for (let i = 0; i < 300 && s.game.step.kind !== 'markers'; i++) s = play(s, simplestMove(s, 1), i)
  return s
}

afterEach(cleanup)

// jsdom has no ResizeObserver; the resizable docks need one.
if (!('ResizeObserver' in globalThis)) {
  ;(globalThis as Record<string, unknown>).ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
}

describe('map table', () => {
  it('asks a player to place their markers, and locks them in only once every empire has one', () => {
    const s = untilMarkers(newGame({ players: 3 }))
    expect(s.game.step.kind).toBe('markers')
    const me = s.pendingPlayerIds[0]
    const sent: GameAction[] = []
    render(<GameView state={s} players={s.players.map((p, i) => ({ id: p.id, display_name: p.displayName, color: ['#e11d48', '#2563eb', '#16a34a'][i] }))} myPlayerId={me} submitting={false} onAction={(a) => sent.push(a)} platform={platform} />)
    expect(screen.getByText('Place your markers')).toBeTruthy()
    expect(screen.getByRole('list', { name: 'Action track' })).toBeTruthy()
    const lock = screen.getByText('Lock in markers').closest('button')!
    const empires = Object.values(s.game.empires).filter((e) => e.owner === me)
    if (empires.length) expect(lock.hasAttribute('disabled')).toBe(true)
    // Pick a face for every row (empires, then markers in front) and lock in.
    const rows = screen.getAllByTitle(/^Production \(/)
    for (const b of rows) fireEvent.click(b)
    if (!lock.hasAttribute('disabled')) {
      fireEvent.click(lock)
      expect(sent[0]?.type).toBe('PLACE_MARKERS')
    }
  })

  it('plans a Civilise and sends it as one action', () => {
    let s = newGame({ players: 2 })
    for (let i = 0; i < 2000 && s.status === 'active'; i++) {
      const st = s.game.step
      if (st.kind === 'civilise' && st.empireId && !st.drawnLeader) break
      s = play(s, simplestMove(s, 1), i)
    }
    const st = s.game.step
    if (st.kind !== 'civilise') throw new Error('no Civilise reached')
    const sent: GameAction[] = []
    render(<GameView state={s} players={s.players.map((p) => ({ id: p.id, display_name: p.displayName, color: '#e11d48' }))} myPlayerId={st.player} submitting={false} onAction={(a) => sent.push(a)} platform={platform} />)
    expect(screen.getByRole('region', { name: 'Your plan' })).toBeTruthy()
    fireEvent.click(screen.getByText('End Civilise'))
    // The empire's last move opens the stance window (Stances.tsx); Enter sends it unchanged.
    if (screen.queryByRole('dialog')) fireEvent.keyDown(window, { key: 'Enter' })
    expect(sent[0]).toMatchObject({ type: 'CIVILISE', parts: [], end: true })
  })

  it('says why Urbanise offers nothing: a city at its age’s limit (08.044), a disordered area it can’t afford to calm (08.042)', () => {
    let s = newGame({ players: 2 })
    for (let i = 0; i < 2000 && s.status === 'active'; i++) {
      const st = s.game.step
      if (st.kind === 'civilise' && st.empireId && !st.drawnLeader) break
      s = play(s, simplestMove(s, 1), i)
    }
    const st = s.game.step
    if (st.kind !== 'civilise' || !st.empireId) throw new Error('no Civilise reached')
    const id = st.empireId
    s = arrange(s, (g) => {
      const e = g.empires[id]
      e.level = firstLevelOf(1)
      e.money = 0
      const card = ALL_CARDS.find((c) => !c.empire.barbarianThroughout && !c.empire.barbarianAges?.includes(1) && c.empire.ages.includes(1))!
      e.cardId = card.id
      const mine = Object.values(g.units).filter((u) => u.empireId === id)
      const [a, b] = g.map.areas.filter((x) => x.kind === 'land' && !g.areas[x.id].heldBy).map((x) => x.id)
      mine[0].area = a
      ;(mine[1] ?? mine[0]).area = b
      for (const u of mine.slice(2)) u.area = a
      for (const [k, st] of Object.entries(g.areas)) if (st.heldBy === id && k !== a && k !== b) st.heldBy = null
      g.areas[a] = { ...g.areas[a], heldBy: id, city: 1, disordered: false }
      g.areas[b] = { ...g.areas[b], heldBy: id, city: 0, disordered: true }
    })
    render(<GameView state={s} players={s.players.map((p) => ({ id: p.id, display_name: p.displayName, color: '#e11d48' }))} myPlayerId={st.player} submitting={false} onAction={() => {}} platform={platform} />)
    const why = screen.getByRole('list', { name: 'Why not urbanise' })
    expect(why.textContent).toMatch(/city 1 is the largest age 1 allows \(08\.044\)/)
    expect(why.textContent).toMatch(/disordered \(08\.042\): removing it costs \$\d+, the treasury has \$0/)
  })

  it('raises a named leader in Civilise: the leader first, then where, into the plan', () => {
    let s = newGame({ players: 2 })
    for (let i = 0; i < 2000 && s.status === 'active'; i++) {
      const st = s.game.step
      if (st.kind === 'civilise' && st.empireId && !st.drawnLeader) break
      s = play(s, simplestMove(s, 1), i)
    }
    const st = s.game.step
    if (st.kind !== 'civilise' || !st.empireId) throw new Error('no Civilise reached')
    // Give the empire a card with a named leader of its age (and room for one).
    const e = s.game.empires[st.empireId]
    const age = ageOf(e.level)
    const card = ALL_CARDS.find((c) => c.empire.leaders > 0 && c.empire.namedLeaders?.some((l) => l.age === age && l.types.length))!
    const named = card.empire.namedLeaders!.find((l) => l.age === age && l.types.length)!
    s = structuredClone(s)
    s.game.empires[e.id].cardId = card.id
    for (const id of Object.keys(s.game.leaders)) if (s.game.leaders[id].empireId === e.id) delete s.game.leaders[id]
    const sent: GameAction[] = []
    render(<GameView state={s} players={s.players.map((p) => ({ id: p.id, display_name: p.displayName, color: '#e11d48' }))} myPlayerId={st.player} submitting={false} onAction={(a) => sent.push(a)} platform={platform} />)
    // The empire card says there is a leader to raise, with its abilities.
    expect(screen.getAllByText('1 to raise').length).toBeGreaterThan(0)
    fireEvent.click(screen.getByRole('button', { name: new RegExp(`^Raise ${named.name} `) }))
    const to = screen.getByText(`${named.name} to`).parentElement!
    const area = to.querySelector<HTMLElement>('button:has([data-terrain])')!
    const areaName = area.textContent
    fireEvent.click(area)
    const plan = screen.getByRole('region', { name: 'Your plan' })
    expect(plan.textContent).toContain(`Promote ${named.name}`)
    expect(plan.textContent).toContain(`→ ${areaName}`)
    fireEvent.click(screen.getByText(/and end Civilise/))
    if (screen.queryByRole('dialog')) fireEvent.keyDown(window, { key: 'Enter' })
    expect(sent[0]).toMatchObject({ type: 'CIVILISE', parts: [{ type: 'PROMOTE_NAMED', name: named.name }], end: true })
  })

  it('offers Urbanise only where the rules allow, adds it in one click, and marks a Builder’s options', () => {
    let s = newGame({ players: 2 })
    const landOf = (x: typeof s, id: string) => Object.keys(x.game.areas).filter((a) => x.game.areas[a].heldBy === id && x.game.map.areas.find((m) => m.id === a)?.kind === 'land')
    for (let i = 0; i < 2000 && s.status === 'active'; i++) {
      const st = s.game.step
      if (st.kind === 'civilise' && st.empireId && !st.drawnLeader && landOf(s, st.empireId).length >= 2) break
      s = play(s, simplestMove(s, 1), i)
    }
    const st = s.game.step
    if (st.kind !== 'civilise' || !st.empireId) throw new Error('no Civilise reached')
    const e = s.game.empires[st.empireId]
    const [calm, unrest] = landOf(s, e.id)
    s = structuredClone(s)
    s.game.areas[unrest].disordered = true
    s.game.areas[unrest].city = 0
    s.game.leaders['test-builder'] = { id: 'test-builder', counter: 'test', name: 'Builder', types: ['builder'], named: false, empireId: e.id, area: calm }
    const name = (a: string) => s.game.map.areas.find((m) => m.id === a)!.name
    const sent: GameAction[] = []
    render(<GameView state={s} players={s.players.map((p) => ({ id: p.id, display_name: p.displayName, color: '#e11d48' }))} myPlayerId={st.player} submitting={false} onAction={(a) => sent.push(a)} platform={platform} />)
    const offers = () => screen.queryAllByRole('button', { name: /^Urbanise / })
    // A disordered area is not offered at all (08.042); the old "pick areas, then Urbanise" button is gone.
    expect(offers().some((b) => b.getAttribute('aria-label')!.startsWith(`Urbanise ${name(unrest)}:`))).toBe(false)
    // The Builder's fort is its own button, marked with the leader.
    const fort = offers().find((b) => b.getAttribute('aria-label')!.startsWith(`Urbanise ${name(calm)}: Fort (Builder)`))
    expect(fort).toBeTruthy()
    expect(fort!.querySelector('[title*="Builder"]')).toBeTruthy()
    // The city there is one button, the Builder's (the plain Urbanise is left for another area), until he raises the fort: then one click adds the plain Urbanise to the plan.
    const cities = () => offers().filter((b) => b.getAttribute('aria-label')!.startsWith(`Urbanise ${name(calm)}: `) && !b.getAttribute('aria-label')!.includes('Fort'))
    expect(cities()).toHaveLength(1)
    expect(cities()[0].getAttribute('aria-label')).toContain('(Builder)')
    fireEvent.click(fort!)
    expect(cities()).toHaveLength(1)
    expect(cities()[0].getAttribute('aria-label')).not.toContain('(Builder)')
    fireEvent.click(cities()[0])
    const plan = screen.getByRole('region', { name: 'Your plan' })
    expect(plan.textContent).toContain(`Urbanise ${name(calm)}: city`)
    expect(sent).toHaveLength(0)
  })

  it('summarises Production (income, upkeep, what is left) when its marker face is hovered', () => {
    let s = newGame({ players: 2 })
    for (let i = 0; i < 2000 && s.status === 'active'; i++) {
      const st = s.game.step
      if (st.kind === 'markers' && Object.values(s.game.empires).some((e) => e.owner === st.waiting[0])) break
      s = play(s, simplestMove(s, 1), i)
    }
    const st = s.game.step
    if (st.kind !== 'markers') throw new Error('no marker placement reached')
    const me = st.waiting[0]
    render(<GameView state={s} players={s.players.map((p) => ({ id: p.id, display_name: p.displayName, color: '#e11d48' }))} myPlayerId={me} submitting={false} onAction={() => {}} platform={platform} />)
    fireEvent.mouseMove(screen.getAllByRole('button', { name: /^Production \(/ })[0], { clientX: 50, clientY: 50 })
    const card = screen.getByRole('tooltip', { name: 'Production outlook' })
    for (const text of ['Treasury now', 'Upkeep for', 'Income']) expect(card.textContent).toContain(text)
    expect(card.textContent).toMatch(/After production|Short for upkeep/)
    // The P face itself shows the treasury after production, green when more than now, red when less (or short for upkeep).
    const empire = Object.values(s.game.empires).find((e) => e.owner === me)!
    const o = productionOutlook(contextFor(s, null), empire)
    const net = o.remaining - o.money
    const p = screen.getAllByRole('button', { name: /^Production \(/ })[0]
    expect(p.textContent).toBe(`P${o.remaining < 0 ? `short $${-o.remaining}` : `$${o.remaining}`}`)
    if (net !== 0) expect(p.querySelector('span')!.className).toContain(net > 0 && o.remaining >= 0 ? 'text-emerald-300' : 'text-rose-300')
    // The card lists what the empire could build after it (productionBuilds).
    expect(card.textContent).toMatch(/Can build/)
  })

  it('lists the empires that can start when the Start face is hovered, and turns it red when none can', () => {
    let s = newGame({ players: 2 })
    for (let i = 0; i < 2000 && s.status === 'active'; i++) {
      if (s.game.step.kind === 'markers') break
      s = play(s, simplestMove(s, 1), i)
    }
    const st = s.game.step
    if (st.kind !== 'markers') throw new Error('no marker placement reached')
    const me = st.waiting[0]
    const ctx = contextFor(s, null)
    const hand = (s.game.players[me].hand ?? []).filter(Boolean)
    const can = hand.filter((id) => 'age' in startAge(ctx, cardById(id)))
    const view = (state: GameState) => <GameView state={state} players={state.players.map((p) => ({ id: p.id, display_name: p.displayName, color: '#e11d48' }))} myPlayerId={me} submitting={false} onAction={() => {}} platform={platform} />
    const { rerender } = render(view(s))
    const start = screen.getAllByRole('button', { name: /^Start \(/ })[0]
    fireEvent.mouseMove(start, { clientX: 50, clientY: 50 })
    const card = screen.getByRole('tooltip', { name: 'Empires that can start' })
    for (const id of can) expect(card.textContent).toContain(cardById(id).empire.name)
    expect(start.className.includes('text-rose-300')).toBe(can.length === 0)
    fireEvent.mouseLeave(start)
    // With no empire card in hand, nothing can start: the face is red and the card says so.
    const empty: GameState = { ...s, game: { ...s.game, players: { ...s.game.players, [me]: { ...s.game.players[me], hand: [] } } } }
    rerender(view(empty))
    const red = screen.getAllByRole('button', { name: /^Start \(/ })[0]
    expect(red.className).toContain('text-rose-300')
    fireEvent.mouseMove(red, { clientX: 50, clientY: 50 })
    expect(screen.getByRole('tooltip', { name: 'Empires that can start' }).textContent).toContain('You hold no empire cards.')
  })

  it('lists every shortcut while ? is held, and hides it on release', () => {
    const s = newGame({ players: 2 })
    render(<GameView state={s} players={s.players.map((p) => ({ id: p.id, display_name: p.displayName, color: '#e11d48' }))} myPlayerId={s.players[0].id} submitting={false} onAction={() => {}} platform={platform} />)
    expect(screen.queryByRole('dialog', { name: 'Keyboard shortcuts' })).toBeNull()
    fireEvent.keyDown(window, { key: '?', shiftKey: true })
    const overlay = screen.getByRole('dialog', { name: 'Keyboard shortcuts' })
    for (const label of ['homeland', 'battle board', 'tooltips', 'Zoom the map']) expect(overlay.textContent).toContain(label)
    fireEvent.keyUp(window, { key: '?', shiftKey: true })
    fireEvent.keyUp(window, { key: 'Shift', shiftKey: false })
    expect(screen.queryByRole('dialog', { name: 'Keyboard shortcuts' })).toBeNull()
  })

  it('shows the units gained on each Progress track space, and hides them when unticked', () => {
    let s = newGame({ players: 2 })
    for (let i = 0; i < 2000 && s.status === 'active'; i++) {
      if (s.game.step.kind === 'markers' && Object.keys(s.game.empires).length >= 2) break
      s = play(s, simplestMove(s, 1), i)
    }
    try {
      render(<GameView state={s} players={s.players.map((p) => ({ id: p.id, display_name: p.displayName, color: '#e11d48' }))} myPlayerId={s.players[0].id} submitting={false} onAction={() => {}} platform={platform} />)
      fireEvent.click(screen.getAllByRole('tab', { name: 'Progress' })[0])
      const track = screen.getAllByLabelText('Progress track')[0]
      expect(within(track).getByRole('img', { name: 'Rifle from level 28' })).toBeTruthy()
      expect(within(track).getByRole('img', { name: 'Star Wars from level 49' })).toBeTruthy()
      fireEvent.click(within(track.parentElement!).getByRole('checkbox', { name: 'Units gained' }))
      expect(within(track).queryByRole('img', { name: 'Rifle from level 28' })).toBeNull()
      expect(localStorage.getItem('seven-ages:progressUnits')).toBe('0')
    } finally {
      localStorage.clear()
    }
  })

  it('marks each blue artefact on its Progress track space, named under its row at a tap, and in the space itself over the whole screen', () => {
    let s = newGame({ players: 2 })
    for (let i = 0; i < 2000 && s.status === 'active'; i++) {
      if (s.game.step.kind === 'markers' && Object.keys(s.game.empires).length >= 2) break
      s = play(s, simplestMove(s, 1), i)
    }
    s = { ...s, game: { ...s.game, blueMarkers: { renaissance: 25, printing: 23, railways: 52 } } }
    render(<GameView state={s} players={s.players.map((p) => ({ id: p.id, display_name: p.displayName, color: '#e11d48' }))} myPlayerId={s.players[0].id} submitting={false} onAction={() => {}} platform={platform} />)
    fireEvent.click(screen.getAllByRole('tab', { name: 'Progress' })[0])
    const track = screen.getAllByLabelText('Progress track')[0]
    const marker = within(track).getByRole('button', { name: 'Blue artefact at 25: Renaissance' })
    expect(marker.getAttribute('title')).toContain('Blue marker at level 25')
    expect(marker.parentElement!.textContent).toMatch(/^25/)
    expect(within(track).getByRole('button', { name: 'Blue artefact at 50+: Railways' }).parentElement!.textContent).toMatch(/^50\+/)
    const names = () => within(track).queryAllByLabelText('Blue artefacts').map((l) => l.textContent)
    expect(names()).toEqual([])
    fireEvent.click(marker)
    expect(names()).toEqual(['25Renaissance'])
    fireEvent.click(marker)
    expect(names()).toEqual([])

    vi.useFakeTimers()
    try {
      fireEvent.mouseEnter(screen.getAllByRole('tab', { name: 'Progress' })[0])
      act(() => vi.advanceTimersByTime(1000))
      const whole = within(screen.getByRole('dialog', { name: 'Progress preview' })).getByLabelText('Progress track')
      expect(within(whole).getByText('Renaissance').closest('div')!.textContent).toMatch(/^25/)
      // The empires there are the panel's counters, bigger.
      const codes = markerCodes(Object.values(s.game.empires).map((e) => e.name))
      for (const e of Object.values(s.game.empires)) expect(within(whole).getAllByText(codes.get(e.name)!).length).toBeGreaterThan(0)
    } finally {
      vi.useRealTimers()
    }
  })

  it('tells the empires on the Progress track apart by two letters, with no list of them under it', () => {
    let s = newGame({ players: 2 })
    for (let i = 0; i < 2000 && s.status === 'active'; i++) {
      if (s.game.step.kind === 'markers' && Object.keys(s.game.empires).length >= 2) break
      s = play(s, simplestMove(s, 1), i)
    }
    const [a, b] = Object.values(s.game.empires)
    // The first past level 49 comes first in the 50+ box.
    s = { ...s, game: { ...s.game, empires: { [a.id]: { ...a, name: 'Manchu (Qing)', level: 52, passed49At: 9 }, [b.id]: { ...b, name: 'Magyars', level: 51, passed49At: 4 } } } }
    render(<GameView state={s} players={s.players.map((p) => ({ id: p.id, display_name: p.displayName, color: '#e11d48' }))} myPlayerId={s.players[0].id} submitting={false} onAction={() => {}} platform={platform} />)
    fireEvent.click(screen.getAllByRole('tab', { name: 'Progress' })[0])
    const track = screen.getAllByLabelText('Progress track')[0]
    const markers = within(track).getAllByRole('button')
    const current = markers.find((m) => m.dataset.current)?.textContent
    const names = markers.map((m) => m.textContent)
    expect(names).toEqual(current === 'Mn' ? ['Mn', 'Mg'] : ['Mg', 'Mn'])
    expect(within(track).queryAllByRole('listitem')).toEqual([])
    const codes = markerCodes(['Magyars', 'Manchu (Qing)', 'Mapuche', 'The Shogunate', 'Castile & Leon', 'Ming', 'Medes'])
    expect(Object.fromEntries(codes)).toEqual({ Magyars: 'Mg', 'Manchu (Qing)': 'Mn', Mapuche: 'Mp', 'The Shogunate': 'Sh', 'Castile & Leon': 'CL', Ming: 'Mi', Medes: 'Me' })
    const every = CE_CARDS.map((c) => c.empire.name)
    expect(new Set(markerCodes(every.slice(0, 40)).values()).size).toBe(40)
  })

  it('floats the Treasury window over the map on M: every empire’s money, grouped by player or richest first', () => {
    let s = newGame({ players: 2 })
    for (let i = 0; i < 2000 && s.status === 'active'; i++) {
      if (s.game.step.kind === 'markers' && Object.keys(s.game.empires).length >= 2) break
      s = play(s, simplestMove(s, 1), i)
    }
    const empires = Object.values(s.game.empires)
    if (empires.length < 2) throw new Error('no empires reached')
    try {
      render(<GameView state={s} players={s.players.map((p) => ({ id: p.id, display_name: p.displayName, color: '#e11d48' }))} myPlayerId={s.players[0].id} submitting={false} onAction={() => {}} platform={platform} />)
      expect(screen.getByRole('button', { name: '$ Treasury' }).getAttribute('aria-pressed')).toBe('false')
      fireEvent.keyDown(window, { key: 'm' })
      expect(screen.getByRole('button', { name: '$ Treasury' }).getAttribute('aria-pressed')).toBe('true')
      const table = screen.getByRole('table', { name: 'Treasury' })
      const ctx = contextFor(s, null)
      for (const e of empires) {
        const row = within(table).getByRole('button', { name: e.name }).closest('tr')!
        expect(row.textContent).toContain(`$${e.money}`)
        expect(row.textContent).toContain(`+$${productionOutlook(ctx, e).income.total}`)
      }
      // Richest first: one list, the most money on top.
      fireEvent.click(screen.getByRole('button', { name: 'Richest first' }))
      const names = within(table).getAllByRole('button').map((b) => b.textContent)
      const richest = [...empires].sort((a, b) => b.money - a.money || a.name.localeCompare(b.name)).map((e) => e.name)
      expect(names).toEqual(richest)
      // M again puts it back in its dock, as a tab under the Empires.
      fireEvent.keyDown(window, { key: 'm' })
      expect(screen.getByRole('button', { name: '$ Treasury' }).getAttribute('aria-pressed')).toBe('false')
      expect(screen.getByRole('tab', { name: 'Treasury' }).getAttribute('aria-selected')).toBe('true')
    } finally {
      localStorage.clear()
    }
  })

  it('keeps a leader planned to retire in the area hover card, marked as retiring', () => {
    let s = newGame({ players: 2 })
    for (let i = 0; i < 2000 && s.status === 'active'; i++) {
      const st = s.game.step
      if (st.kind === 'civilise' && st.empireId && !st.drawnLeader) break
      s = play(s, simplestMove(s, 1), i)
    }
    const st = s.game.step
    if (st.kind !== 'civilise' || !st.empireId) throw new Error('no Civilise reached')
    const e = s.game.empires[st.empireId]
    const where = e.capital ?? Object.keys(s.game.areas).find((a) => s.game.areas[a].heldBy === e.id)!
    s = structuredClone(s)
    s.game.leaders['test-leader'] = { id: 'test-leader', counter: 'test', name: 'Tactician', types: ['tactician'], named: false, empireId: e.id, area: where }
    const sent: GameAction[] = []
    render(<GameView state={s} players={s.players.map((p) => ({ id: p.id, display_name: p.displayName, color: '#e11d48' }))} myPlayerId={st.player} submitting={false} onAction={(a) => sent.push(a)} platform={platform} />)
    const retire = screen.getAllByRole('button').find((x) => x.textContent?.includes('Retire') && x.textContent.includes(s.game.map.areas.find((a) => a.id === where)!.name))!
    fireEvent.click(retire)
    const plan = screen.getByRole('region', { name: 'Your plan' })
    fireEvent.mouseMove(plan.querySelector('li')!, { clientX: 100, clientY: 100 })
    const card = screen.getByRole('tooltip')
    expect(card.textContent).toContain('retiring (planned)')
    expect(sent).toHaveLength(0)
  })

  it('shows a planned build in the area hover card before it is sent', () => {
    let s = newGame({ players: 2 })
    let b = null as ReturnType<typeof buildOptions>
    for (let i = 0; i < 2000 && s.status === 'active'; i++) {
      const st = s.game.step
      if (st.kind === 'build') {
        b = buildOptions(s, st.player)
        if (b?.areas.some((a) => a.choices.some((c) => c.kind === 'unit' && c.cost <= b!.money))) break
      }
      s = play(s, simplestMove(s, 1), i)
    }
    const st = s.game.step
    if (st.kind !== 'build' || !b) throw new Error('no Production reached')
    const area = b.areas.find((a) => a.choices.some((c) => c.kind === 'unit' && c.cost <= b!.money))!
    const unit = area.choices.find((c) => c.kind === 'unit' && c.cost <= b!.money)!
    const sent: GameAction[] = []
    render(<GameView state={s} players={s.players.map((p) => ({ id: p.id, display_name: p.displayName, color: '#e11d48' }))} myPlayerId={st.player} submitting={false} onAction={(a) => sent.push(a)} platform={platform} />)
    const chipFor = () => screen.getByRole('button', { name: new RegExp(`^Build in ${area.name}\\b`) })
    fireEvent.click(chipFor())
    const build = screen.getByRole('button', { name: `Build ${unit.name} for ${unit.cost}, ${unit.pool!.left} of ${unit.pool!.total} left` })
    // The unit's printed strength and movement, from the empire's counter shade (Lior, 19 Dec 2026).
    const stats = STATS[unit.id][parseCounterSet(s.game.empires[st.empireId].counterSet).shade]
    expect(build.textContent).toContain(`${stats.front}-${stats.support}|${stats.move}`)
    fireEvent.click(build)
    fireEvent.mouseMove(chipFor(), { clientX: 100, clientY: 100 })
    const card = screen.getByRole('tooltip')
    expect(card.textContent).toContain(area.name)
    expect(card.textContent).toContain('new (planned)')
    // …with the same printed values beside it (Lior, 20 Dec 2026).
    expect(card.textContent).toContain(`${unit.name}${stats.front}-${stats.support}|${stats.move}`)
    expect(sent).toHaveLength(0)
  })

  it('builds in several picked areas at once, and marks a unit the treasury can only pay for in some', () => {
    let s = newGame({ players: 2 })
    let b = null as ReturnType<typeof buildOptions>
    const takers = (o: NonNullable<typeof b>) => {
      const unit = o.areas.flatMap((a) => a.choices).find((c) => c.kind === 'unit' && (c.pool?.left ?? 0) >= 2 && o.areas.filter((a) => a.choices.some((x) => x.kind === 'unit' && x.id === c.id)).length >= 2)
      return unit ? { unit, areas: o.areas.filter((a) => a.choices.some((x) => x.kind === 'unit' && x.id === unit.id)).slice(0, 2) } : null
    }
    for (let i = 0; i < 3000 && s.status === 'active'; i++) {
      const st = s.game.step
      if (st.kind === 'build') {
        b = buildOptions(s, st.player)
        if (b && takers(b)) break
      }
      s = play(s, simplestMove(s, 1), i)
    }
    const st = s.game.step
    if (st.kind !== 'build' || !b) throw new Error('no Production reached')
    const { unit, areas } = takers(b)!
    // Money for both builds.
    s = arrange(s, (g) => {
      g.empires[st.empireId].money = Math.max(g.empires[st.empireId].money, unit.cost * 2 + 10)
    })
    const view = (state: GameState) => render(<GameView state={state} players={state.players.map((p) => ({ id: p.id, display_name: p.displayName, color: '#e11d48' }))} myPlayerId={st.player} submitting={false} onAction={() => {}} platform={platform} />)
    const chip = (name: string) => screen.getAllByRole('button').find((x) => x.getAttribute('aria-pressed') !== null && x.textContent?.startsWith(name))!
    view(s)
    fireEvent.click(chip(areas[0].name))
    fireEvent.click(chip(areas[1].name))
    expect(chip(areas[0].name).getAttribute('aria-pressed')).toBe('true')
    expect(chip(areas[1].name).getAttribute('aria-pressed')).toBe('true')
    const rich = s.game.empires[st.empireId].money
    // The money left sits beside the units: the whole treasury before anything is planned…
    expect(screen.getByText(/^Money left/).textContent).toBe(`Money left $${rich}`)
    fireEvent.click(screen.getByRole('button', { name: new RegExp(`^Build ${unit.name} in 2 of 2 areas for `) }))
    expect(screen.getByText(/Finish building \(2\)/)).toBeTruthy()
    // …and what's left after the two builds, of how much.
    expect(screen.getByText(/^Money left/).textContent).toMatch(new RegExp(`^Money left \\$${rich - 2 * unit.cost}of \\$${rich} · −\\$${2 * unit.cost} planned$`))
    cleanup()
    localStorage.clear() // the plan kept in this browser (planStore.ts)
    // Money for only one: the unit says so, and one click plans one.
    const poor = arrange(s, (g) => {
      g.empires[st.empireId].money = unit.cost
    })
    view(poor)
    fireEvent.click(chip(areas[0].name))
    fireEvent.click(chip(areas[1].name))
    const button = screen.getByRole('button', { name: new RegExp(`^Build ${unit.name} in 1 of 2 areas for .*\\(money for 1\\)$`) })
    expect(button.textContent).toContain('×1/2')
    fireEvent.click(button)
    expect(screen.getByText(/Finish building \(1\)/)).toBeTruthy()
  })

  it('dims a unit in another area once the plan has taken its last counter, and counts none left (Lior, 26 Dec 2026)', () => {
    let s = newGame({ players: 2 })
    let found = null as { unit: BuildChoice; areas: BuildArea[] } | null
    for (let i = 0; i < 3000 && s.status === 'active' && !found; i++) {
      const st = s.game.step
      if (st.kind === 'build') {
        const areas = buildOptions(s, st.player)?.areas ?? []
        const inAreas = (id: string) => areas.filter((a) => a.choices.some((c) => c.kind === 'unit' && c.id === id))
        const unit = areas.flatMap((a) => a.choices).find((c) => c.kind === 'unit' && c.pool && c.pool.left > 0 && inAreas(c.id).length > 1)
        if (unit) found = { unit, areas: inAreas(unit.id) }
      }
      if (!found) s = play(s, simplestMove(s, 1), i)
    }
    const st = s.game.step
    if (st.kind !== 'build' || !found) throw new Error('no Production reached')
    const { unit, areas } = found
    // One counter left, and money for plenty.
    s = arrange(s, (g) => {
      const e = g.empires[st.empireId]
      e.money = 100
      const elsewhere = Object.keys(g.areas).find((a) => !areas.some((x) => x.id === a) && g.areas[a].heldBy === e.id) ?? areas[0].id
      for (let i = 1; i < unit.pool!.left; i++) g.units[`spare-${i}`] = { id: `spare-${i}`, empireId: e.id, type: unit.id, set: e.counterSet, area: elsewhere, mp: 0 }
    })
    render(<GameView state={s} players={s.players.map((p) => ({ id: p.id, display_name: p.displayName, color: '#e11d48' }))} myPlayerId={st.player} submitting={false} onAction={() => {}} platform={platform} />)
    const chip = (name: string) => screen.getAllByRole('button').find((x) => x.getAttribute('aria-pressed') !== null && x.textContent?.startsWith(name))!
    fireEvent.click(chip(areas[0].name))
    fireEvent.click(screen.getByRole('button', { name: new RegExp(`^Build ${unit.name} for .*, 1 of ${unit.pool!.total} left$`) }))
    if (chip(areas[0].name).getAttribute('aria-pressed') === 'true') fireEvent.click(chip(areas[0].name))
    fireEvent.click(chip(areas[1].name))
    const button = screen.getAllByRole('button').find((x) => x.getAttribute('aria-disabled') === 'true' && x.textContent?.includes(unit.name))!
    expect(button.textContent).toContain('×0')
    expect(button.className).toContain('aria-disabled:opacity-60')
    // A tap still says why.
    fireEvent.click(button)
    expect(screen.getByRole('tooltip').textContent).toContain(`No ${unit.name} counters left`)
  })

  it('greys an area that takes no more units, though a fort still can go there, and keeps it clickable (Lior, 26 Dec 2026)', () => {
    let s = newGame({ players: 2 })
    // An area with room for one more unit and no fort yet, in a Production.
    let area: BuildArea | undefined
    for (let i = 0; i < 3000 && s.status === 'active' && !area; i++) {
      const st = s.game.step
      if (st.kind === 'build') area = buildOptions(s, st.player)?.areas.find((a) => !s.game.areas[a.id].city && a.choices.some((c) => c.kind === 'unit') && [...a.choices, ...a.unavailable].some((c) => c.kind === 'fort'))
      if (!area) s = play(s, simplestMove(s, 1), i)
    }
    const st = s.game.step
    if (st.kind !== 'build' || !area) throw new Error('no Production reached')
    s = arrange(s, (g) => {
      g.empires[st.empireId].money = 100
    })
    render(<GameView state={s} players={s.players.map((p) => ({ id: p.id, display_name: p.displayName, color: '#e11d48' }))} myPlayerId={st.player} submitting={false} onAction={() => {}} platform={platform} />)
    const { name } = area
    const chip = () => screen.getAllByRole('button').find((x) => x.getAttribute('aria-pressed') !== null && x.textContent?.startsWith(name))! as HTMLButtonElement
    fireEvent.click(chip())
    expect(chip().className).not.toContain('opacity-50')
    const unit = area.choices.find((c) => c.kind === 'unit')!
    fireEvent.click(screen.getByRole('button', { name: new RegExp(`^Build ${unit.name} for `) }))
    // One unit is all it takes: greyed, picked or not; a fort is still offered there.
    expect(chip().textContent).toContain('1 built')
    expect(chip().className).toContain('opacity-50')
    expect(screen.getByRole('button', { name: /^Build Fort for / })).toBeTruthy()
    // A click still drops it and picks it again, and the unit can be taken back there.
    expect(chip().disabled).toBe(false)
    fireEvent.click(chip())
    expect(chip().getAttribute('aria-pressed')).toBe('false')
    expect(chip().className).toContain('opacity-50')
    fireEvent.click(chip())
    expect(chip().getAttribute('aria-pressed')).toBe('true')
    fireEvent.click(screen.getByRole('button', { name: new RegExp(`^Take back ${unit.name}`) }))
    expect(chip().className).not.toContain('opacity-50')
  })

  it('picks and drops build areas on the map as well as with the area buttons', () => {
    let s = newGame({ players: 2 })
    let b = null as ReturnType<typeof buildOptions>
    const offered = (o: NonNullable<typeof b>) => o.areas.filter((a) => a.choices.length > 0)
    for (let i = 0; i < 3000 && s.status === 'active'; i++) {
      const st = s.game.step
      if (st.kind === 'build') {
        b = buildOptions(s, st.player)
        if (b && offered(b).length >= 2) break
      }
      s = play(s, simplestMove(s, 1), i)
    }
    const st = s.game.step
    if (st.kind !== 'build' || !b) throw new Error('no Production reached')
    const [one, two] = offered(b)
    const { container } = render(<GameView state={s} players={s.players.map((p) => ({ id: p.id, display_name: p.displayName, color: '#e11d48' }))} myPlayerId={st.player} submitting={false} onAction={() => {}} platform={platform} />)
    const chip = (name: string) => screen.getAllByRole('button').find((x) => x.getAttribute('aria-pressed') !== null && x.textContent?.startsWith(name))!
    const onMap = (id: string) => fireEvent.click(container.querySelector(`[data-area="${id}"]`)!)
    onMap(one.id)
    onMap(two.id)
    expect(chip(one.name).getAttribute('aria-pressed')).toBe('true')
    expect(chip(two.name).getAttribute('aria-pressed')).toBe('true')
    // Both are outlined as picked, not only the last one (Lior, 23 Dec 2026).
    const outlined = () => offered(b!).map((x) => x.id).filter((id) => container.querySelector(`[data-area="${id}"] [stroke="#fbbf24"], [data-area="${id}"][stroke="#fbbf24"], [data-picked="${id}"], [data-lit="${id}"][stroke="#fbbf24"]`))
    expect(outlined().sort()).toEqual([one.id, two.id].sort())
    // A second click on the map drops it, and the other stays picked.
    onMap(one.id)
    expect(outlined()).toEqual([two.id])
    expect(chip(one.name).getAttribute('aria-pressed')).toBe('false')
    expect(chip(two.name).getAttribute('aria-pressed')).toBe('true')
    // Map and buttons pick into the same set.
    fireEvent.click(chip(one.name))
    expect(chip(one.name).getAttribute('aria-pressed')).toBe('true')
    expect(chip(two.name).getAttribute('aria-pressed')).toBe('true')
  })

  it('opens a build plan again, filled, after it is undone', () => {
    let s = newGame({ players: 2 })
    let b = null as ReturnType<typeof buildOptions>
    for (let i = 0; i < 2000 && s.status === 'active'; i++) {
      const st = s.game.step
      if (st.kind === 'build') {
        b = buildOptions(s, st.player)
        if (b?.areas.some((a) => a.choices.some((c) => c.kind === 'unit' && c.cost <= b!.money))) break
      }
      s = play(s, simplestMove(s, 1), i)
    }
    const st = s.game.step
    if (st.kind !== 'build' || !b) throw new Error('no Production reached')
    const area = b.areas.find((a) => a.choices.some((c) => c.kind === 'unit' && c.cost <= b!.money))!
    const unit = area.choices.find((c) => c.kind === 'unit' && c.cost <= b!.money)!
    const built = play(s, { type: 'BUILD_PLAN', playerId: st.player, parts: [{ type: 'BUILD', unitType: unit.id, area: area.id, count: 1 }], end: true })
    // What an Undo leaves: the game as before the plan, with the plan and the UNDO_ACTION still in the log.
    const back = { ...s, actionHistory: [...built.actionHistory, { action: { type: 'UNDO_ACTION' as const, playerId: st.player }, turn: s.turn, timestamp: '' }] }
    expect(back.game.step.kind).toBe('build')
    render(<GameView state={back} players={back.players.map((p) => ({ id: p.id, display_name: p.displayName, color: '#e11d48' }))} myPlayerId={st.player} submitting={false} onAction={() => {}} platform={platform} />)
    expect(screen.getByText(/Restored from your undone plan/)).toBeTruthy()
    expect(screen.getByText(/Finish building \(1\)/)).toBeTruthy()
    fireEvent.click(screen.getByText('clear it'))
    expect(screen.queryByText(/Restored from your undone plan/)).toBeNull()
  })

  it('offers unpaid upkeep as one button per unit type in an area, with how many are unpaid', () => {
    let s = newGame({ players: 2 })
    for (let i = 0; i < 2000 && s.status === 'active' && s.game.step.kind !== 'build'; i++) s = play(s, simplestMove(s, 1), i)
    const st = s.game.step
    if (st.kind !== 'build') throw new Error('no Production reached')
    const unit = Object.values(s.game.units).find((u) => u.empireId === st.empireId)!
    // Three alike units in one area, and a treasury short of their upkeep.
    s = arrange(s, (g) => {
      g.units['twin-1'] = { ...unit, id: 'twin-1' }
      g.units['twin-2'] = { ...unit, id: 'twin-2' }
      g.step = { kind: 'maintain', marker: st.marker, player: st.player, empireId: st.empireId }
      g.empires[st.empireId].money = 0
    })
    render(<GameView state={s} players={s.players.map((p) => ({ id: p.id, display_name: p.displayName, color: '#e11d48' }))} myPlayerId={st.player} submitting={false} onAction={() => {}} platform={platform} />)
    const leave = () => screen.getByRole('button', { name: /^Leave one .* unpaid \(\d of 3 unpaid\)$/ })
    expect(leave().getAttribute('aria-label')).toMatch(/0 of 3/)
    expect(leave().textContent).toContain('×3')
    fireEvent.click(leave())
    fireEvent.click(leave())
    expect(leave().getAttribute('aria-label')).toMatch(/2 of 3/)
    expect(leave().textContent).toContain('2 unpaid')
    fireEvent.click(screen.getByRole('button', { name: /^Pay for one .* in .* again$/ }))
    expect(leave().getAttribute('aria-label')).toMatch(/1 of 3/)
  })

  it('pays every unit where a card has brought the money for it since', () => {
    let s = newGame({ players: 2 })
    for (let i = 0; i < 2000 && s.status === 'active' && s.game.step.kind !== 'build'; i++) s = play(s, simplestMove(s, 1), i)
    const st = s.game.step
    if (st.kind !== 'build') throw new Error('no Production reached')
    s = arrange(s, (g) => {
      g.step = { kind: 'maintain', marker: st.marker, player: st.player, empireId: st.empireId }
      g.empires[st.empireId].money = 40
    })
    const sent: GameAction[] = []
    render(<GameView state={s} players={s.players.map((p) => ({ id: p.id, display_name: p.displayName, color: '#e11d48' }))} myPlayerId={st.player} submitting={false} onAction={(a) => sent.push(a as GameAction)} platform={platform} />)
    fireEvent.click(screen.getByRole('button', { name: 'Pay every unit' }))
    expect(play(s, sent[0]).game.step.kind).toBe('build')
  })

  it('opens a Manoeuvre on the Contents map, where each area shows what it holds (Lior, 17 Dec 2026)', () => {
    let s = newGame({ players: 2, options: { map: 'ce', cardSets: ['ce'] } })
    for (let i = 0; i < 3000 && s.status === 'active'; i++) {
      if (s.game.step.kind === 'move' && !s.game.disorderRemovedThisPass) break
      s = play(s, simplestMove(s, 1), i)
    }
    const st = s.game.step
    if (st.kind !== 'move') throw new Error('no Manoeuvre reached')
    render(<GameView state={s} players={s.players.map((p) => ({ id: p.id, display_name: p.displayName, color: '#e11d48' }))} myPlayerId={st.player} submitting={false} onAction={() => {}} platform={platform} />)
    expect(within(screen.getByRole('group', { name: 'Map mode' })).getByRole('button', { name: 'Contents' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('opens every step on Contents, and leaves a mode the player picked alone (Lior, 24 Dec 2026)', () => {
    const show = (s: GameState) => <GameView state={s} players={s.players.map((p) => ({ id: p.id, display_name: p.displayName, color: '#e11d48' }))} myPlayerId={s.pendingPlayerIds[0] ?? s.players[0].id} submitting={false} onAction={() => {}} platform={platform} />
    const reach = (from: GameState, kind: string) => {
      let s = from
      for (let i = 0; i < 3000 && s.status === 'active' && s.game.step.kind !== kind; i++) s = play(s, simplestMove(s, 1), i)
      expect(s.game.step.kind).toBe(kind)
      return s
    }
    const mode = (name: string) => within(screen.getByRole('group', { name: 'Map mode' })).getByRole('button', { name })
    const first = newGame({ players: 2, options: { map: 'ce', cardSets: ['ce'] } })
    const markers = reach(first, 'markers')
    const { rerender } = render(show(first))
    expect(mode('Contents')).toHaveAttribute('aria-pressed', 'true')
    rerender(show(markers))
    expect(mode('Contents')).toHaveAttribute('aria-pressed', 'true')
    fireEvent.click(mode('Political'))
    rerender(show(reach(markers, 'move')))
    expect(mode('Political')).toHaveAttribute('aria-pressed', 'true')
  })

  it('shows Contents as a grid, and leaves it for the printed map', () => {
    localStorage.clear()
    const s = newGame({ players: 2, options: { map: 'ce', cardSets: ['ce'] } })
    render(<GameView state={s} players={s.players.map((p) => ({ id: p.id, display_name: p.displayName, color: '#e11d48' }))} myPlayerId={s.players[0].id} submitting={false} onAction={() => {}} platform={platform} />)
    const views = within(screen.getByRole('group', { name: 'Map or grid' }))
    const modes = within(screen.getByRole('group', { name: 'Map mode' }))
    expect(views.getByRole('button', { name: 'Grid' })).toHaveAttribute('aria-pressed', 'true')
    fireEvent.click(views.getByRole('button', { name: 'Map' }))
    expect(views.getByRole('button', { name: 'Map' })).toHaveAttribute('aria-pressed', 'true')
    expect(modes.getByRole('button', { name: 'Terrain' })).toHaveAttribute('aria-pressed', 'true')
    fireEvent.click(modes.getByRole('button', { name: 'Contents' }))
    expect(views.getByRole('button', { name: 'Grid' })).toHaveAttribute('aria-pressed', 'true')
    localStorage.clear()
  })

  it('draws the world as a globe, in the mode it is in (Lior, 24 Dec 2026)', async () => {
    localStorage.clear()
    // jsdom has no WebGL: the names and pieces are still laid out, and it says why there is no globe under them.
    const noCanvas = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
    const s = newGame({ players: 2, options: { map: 'ce', cardSets: ['ce'] } })
    const { container } = render(<GameView state={s} players={s.players.map((p) => ({ id: p.id, display_name: p.displayName, color: '#e11d48' }))} myPlayerId={s.players[0].id} submitting={false} onAction={() => {}} platform={platform} />)
    fireEvent.click(within(screen.getByRole('group', { name: 'Map or grid' })).getByRole('button', { name: 'Globe' }))
    const globe = await screen.findByRole('img', { name: /^Globe:/ }, { timeout: 5000 })
    expect(await within(globe).findByText(/This browser can't draw the globe/)).toBeInTheDocument()
    expect(container.querySelectorAll('[data-area]')).toHaveLength(s.game.map.areas.length)
    expect(within(screen.getByRole('group', { name: 'Map mode' })).getByRole('button', { name: 'Contents' })).toHaveAttribute('aria-pressed', 'true')
    noCanvas.mockRestore()
    localStorage.clear()
  })

  it('lets the globe clear units, cities and sites in any mode, and names each empire over its realm (Lior, 25 Dec 2026)', async () => {
    localStorage.clear()
    const noCanvas = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
    let s = newGame({ players: 2, options: { map: 'ce', cardSets: ['ce'] } })
    for (let i = 0; i < 3000 && s.status === 'active' && !Object.values(s.game.areas).some((a) => a.heldBy && a.heldBy !== 'kingdom'); i++) s = play(s, simplestMove(s, 1), i)
    const [home] = Object.entries(s.game.areas).find(([, a]) => a.heldBy && a.heldBy !== 'kingdom')!
    s = arrange(s, (g) => {
      Object.assign(g.areas[home], { city: 2, capitalOf: null, fort: true })
    })
    const empire = s.game.empires[s.game.areas[home].heldBy!]
    const { container } = render(<GameView state={s} players={s.players.map((p) => ({ id: p.id, display_name: p.displayName, color: '#e11d48' }))} myPlayerId={s.players[0].id} submitting={false} onAction={() => {}} platform={platform} />)
    const layers = within(screen.getByRole('group', { name: 'Map layers' }))
    fireEvent.click(within(screen.getByRole('group', { name: 'Map or grid' })).getByRole('button', { name: 'Grid' }))
    expect(layers.getByRole('button', { name: 'Units' })).toBeDisabled()
    fireEvent.click(within(screen.getByRole('group', { name: 'Map or grid' })).getByRole('button', { name: 'Globe' }))
    await screen.findByRole('img', { name: /^Globe:/ }, { timeout: 5000 })
    const pieces = () => container.querySelector(`[data-area="${home}"] svg`)
    const cityShown = () => [...(pieces()?.querySelectorAll('text') ?? [])].some((t) => t.textContent === '2')
    expect(cityShown()).toBe(true)
    fireEvent.click(layers.getByRole('button', { name: 'Units' }))
    fireEvent.click(layers.getByRole('button', { name: 'Cities' }))
    expect(cityShown()).toBe(false)
    expect(pieces()).not.toBeNull()
    fireEvent.click(layers.getByRole('button', { name: 'Sites' }))
    fireEvent.click(layers.getByRole('button', { name: 'Grain & oil' }))
    fireEvent.click(layers.getByRole('button', { name: 'Holy sites' }))
    expect(pieces()).toBeNull()
    for (const mode of ['Contents', 'Terrain', 'Political']) {
      fireEvent.click(within(screen.getByRole('group', { name: 'Map mode' })).getByRole('button', { name: mode }))
      expect(container.querySelector(`[data-realm="${empire.name.toUpperCase()}"]`)).not.toBeNull()
    }
    noCanvas.mockRestore()
    localStorage.clear()
  })

  it('marks grain, oil and holy sites on the map and the grid, each kind with its own switch (Lior, 25 Dec 2026)', () => {
    const s = newGame({ players: 2, options: { map: 'ce', cardSets: ['ce'] } })
    const { container } = render(<GameView state={s} players={s.players.map((p) => ({ id: p.id, display_name: p.displayName, color: '#e11d48' }))} myPlayerId={s.players[0].id} submitting={false} onAction={() => {}} platform={platform} />)
    const marks = () => new Set([...container.querySelectorAll('[data-mark]')].map((m) => m.getAttribute('data-mark')))
    const views = within(screen.getByRole('group', { name: 'Map or grid' }))
    const layers = within(screen.getByRole('group', { name: 'Map layers' }))
    for (const view of ['Map', 'Grid']) {
      fireEvent.click(views.getByRole('button', { name: view }))
      expect(marks()).toEqual(new Set(['grain', 'oil', 'buddhism', 'christianity', 'confucianism', 'hinduism', 'islam', 'judaism']))
    }
    fireEvent.click(layers.getByRole('button', { name: 'Holy sites' }))
    expect(marks()).toEqual(new Set(['grain', 'oil']))
    // Nobody has started an empire, so no oil is of use yet; grain is, on fertile land.
    fireEvent.click(layers.getByRole('button', { name: 'Unused grain & oil' }))
    expect(marks()).toEqual(new Set(['grain']))
    fireEvent.click(layers.getByRole('button', { name: 'Grain & oil' }))
    expect(marks()).toEqual(new Set())
    expect(layers.getByRole('button', { name: 'Unused grain & oil' })).toBeDisabled()
    localStorage.clear()
  })

  it('draws the grid in its present shapes, or in its earlier ones as Old grid (Lior, 22 Dec 2026)', () => {
    const s = newGame({ players: 2, options: { map: 'ce', cardSets: ['ce'] } })
    const { container } = render(<GameView state={s} players={s.players.map((p) => ({ id: p.id, display_name: p.displayName, color: '#e11d48' }))} myPlayerId={s.players[0].id} submitting={false} onAction={() => {}} platform={platform} />)
    const views = within(screen.getByRole('group', { name: 'Map or grid' }))
    const gaul = (old: boolean) => container.querySelector(`path[d="${scalePath(gridFor('ce-world', old)!.shapes.get('gaul')!, 24)}"]`)
    fireEvent.click(views.getByRole('button', { name: 'Old grid' }))
    expect(gaul(true)).not.toBeNull()
    expect(gaul(false)).toBeNull()
    fireEvent.click(views.getByRole('button', { name: 'Grid' }))
    expect(gaul(true)).toBeNull()
    expect(gaul(false)).not.toBeNull()
    // The choice is remembered per browser: leave none for the next test.
    localStorage.clear()
  })

  it('washes land in its holder’s religion on the Religion map, names each faith across its land, with a foldable key of who holds each (each empire its own shade) and its temples', () => {
    let s = newGame({ players: 2, options: { map: 'ce', cardSets: ['ce'] } })
    for (let i = 0; i < 3000 && s.status === 'active' && !Object.values(s.game.areas).some((a) => a.heldBy && a.heldBy !== 'kingdom'); i++) s = play(s, simplestMove(s, 1), i)
    const e = Object.values(s.game.empires).find((x) => Object.values(s.game.areas).some((a) => a.heldBy === x.id))
    if (!e) throw new Error('no empire on the map')
    const islam = Object.values(ARTEFACT_BY_ID).find((a) => a.kind === 'religion' && a.religion === 'islam')!
    const free = s.game.map.areas.find((a) => a.kind === 'land' && !s.game.areas[a.id].heldBy)!
    const other = Object.values(s.game.empires).find((x) => x.id !== e.id)
    s = arrange(s, (g) => {
      g.empires[e.id].cardArtefacts.push(islam.id)
      if (other) g.empires[other.id].cardArtefacts.push(islam.id)
      g.areas[free.id].temple = { religion: 'judaism', empireId: e.id }
    })
    render(<GameView state={s} players={s.players.map((p) => ({ id: p.id, display_name: p.displayName, color: '#e11d48' }))} myPlayerId={s.players[0].id} submitting={false} onAction={() => {}} platform={platform} />)
    fireEvent.click(within(screen.getByRole('group', { name: 'Map mode' })).getByRole('button', { name: 'Religion' }))
    const key = screen.getByLabelText('Religions')
    expect(key).toHaveTextContent(`Islam · ${e.name}`)
    expect(key).toHaveTextContent('Judaism · no empire · 1 temple')
    expect(within(screen.getByRole('group', { name: 'Map layers' })).getByRole('button', { name: 'Sites' })).toHaveAttribute('aria-pressed', 'true')
    // The faith is written across its land on the printed map, like an empire's name on the political map; temple-only land goes unnamed.
    expect(screen.getAllByText('ISLAM').length).toBeGreaterThan(0)
    expect(screen.queryByText('JUDAISM')).toBeNull()
    // Two empires of one faith: each its own shade of it (Lior, 21 Dec 2026).
    if (other) {
      const chips = [...key.querySelectorAll('span[style]')].map((x) => (x as HTMLElement).style.background)
      expect(chips).toHaveLength(2)
      expect(chips[0]).not.toBe(chips[1])
    }
    // The key folds away, and opens again.
    fireEvent.click(within(key).getByRole('button', { name: 'Religions' }))
    expect(key).not.toHaveTextContent('Judaism')
    fireEvent.click(within(key).getByRole('button', { name: 'Religions' }))
    expect(key).toHaveTextContent('Judaism')
    // The grid writes it too, and the empires' names on its political map (Lior, 23 Dec 2026).
    fireEvent.click(within(screen.getByRole('group', { name: 'Map or grid' })).getByRole('button', { name: 'Grid' }))
    expect(screen.getAllByText('ISLAM').length).toBeGreaterThan(0)
    expect(screen.queryByText('JUDAISM')).toBeNull()
    fireEvent.click(within(screen.getByRole('group', { name: 'Map mode' })).getByRole('button', { name: 'Political' }))
    // A long name may stand on two lines.
    expect(screen.getAllByText(e.name.toUpperCase().split(/[ ,]/)[0], { exact: false }).length).toBeGreaterThan(0)
    localStorage.clear()
  }, 30000)

  it('colours land by continent and region on the Zones map, names each, and lists them in a key that shows one on the map', () => {
    const s = newGame({ players: 2, options: { map: 'ce', cardSets: ['ce'] } })
    try {
      render(<GameView state={s} players={s.players.map((p) => ({ id: p.id, display_name: p.displayName, color: '#e11d48' }))} myPlayerId={s.players[0].id} submitting={false} onAction={() => {}} platform={platform} />)
      fireEvent.click(within(screen.getByRole('group', { name: 'Map mode' })).getByRole('button', { name: 'Zones' }))
      const key = screen.getByRole('group', { name: 'Continents and regions' })
      for (const r of s.game.map.regions) {
        const lands = s.game.map.areas.filter((a) => a.kind === 'land' && a.regions.includes(r.id)).length
        expect(within(key).getByRole('button', { name: `${r.name} ${lands}` })).toBeInTheDocument()
      }
      expect(screen.getAllByText('CHINA').length).toBeGreaterThan(0)
      expect(screen.getAllByText('AFRICA').length).toBeGreaterThan(0)
      fireEvent.click(within(key).getByRole('button', { name: /^India/ }))
      fireEvent.click(within(key).getByRole('button', { name: 'Continents and regions' }))
      expect(key).not.toHaveTextContent('Europe')
    } finally {
      localStorage.clear()
    }
  })

  it('lists every religion in the Religions tab: its followers, temples and holy sites, then those not on the board', () => {
    let s = newGame({ players: 2, options: { map: 'ce', cardSets: ['ce'], deusVult: true } })
    for (let i = 0; i < 3000 && s.status === 'active' && !Object.values(s.game.areas).some((a) => a.heldBy && a.heldBy !== 'kingdom'); i++) s = play(s, simplestMove(s, 1), i)
    const e = Object.values(s.game.empires).find((x) => Object.values(s.game.areas).some((a) => a.heldBy === x.id))
    if (!e) throw new Error('no empire on the map')
    const held = s.game.map.areas.find((a) => a.kind === 'land' && s.game.areas[a.id].heldBy === e.id)!
    const free = s.game.map.areas.find((a) => a.kind === 'land' && !s.game.areas[a.id].heldBy)!
    s = arrange(s, (g) => {
      g.empires[e.id].cardArtefacts.push('islam')
      g.empires[e.id].defenderOfFaith = 'islam'
      g.areas[held.id].temple = { religion: 'islam', empireId: e.id }
      g.areas[held.id].disordered = false
      g.areas[free.id].temple = { religion: 'judaism', empireId: e.id }
    })
    const score = religiousValue(contextFor(s, null), s.game.empires[e.id], 'islam')
    try {
      render(<GameView state={s} players={s.players.map((p) => ({ id: p.id, display_name: p.displayName, color: '#e11d48' }))} myPlayerId={s.players[0].id} submitting={false} onAction={() => {}} platform={platform} />)
      fireEvent.click(screen.getByRole('tab', { name: 'Religions' }))
      const islam = screen.getByRole('region', { name: 'Islam' })
      expect(islam).toHaveTextContent('1 marker in play')
      const row = within(islam).getByRole('button', { name: e.name }).closest('tr')!
      expect(row).toHaveTextContent('Defender of the faith')
      expect(within(row).getAllByRole('cell')[1]).toHaveTextContent(String(score))
      expect(within(islam).getByRole('group', { name: 'Temples' })).toHaveTextContent(`${held.name} (${e.name})`)
      expect(within(islam).getByRole('group', { name: 'Holy sites' }).querySelector('button')).toBeTruthy()
      const judaism = screen.getByRole('region', { name: 'Judaism' })
      expect(judaism).toHaveTextContent('No empire follows it now.')
      expect(judaism).toHaveTextContent(`${free.name} (nobody)`)
      expect(screen.getByRole('region', { name: 'Not on the board' })).toHaveTextContent('Buddhism · ages 2–7 · Only on an empire within Range of India')
      // The button turns the map to the Religion mode.
      fireEvent.click(screen.getByRole('button', { name: 'Show on the map' }))
      expect(within(screen.getByRole('group', { name: 'Map mode' })).getByRole('button', { name: 'Religion' })).toHaveAttribute('aria-pressed', 'true')
    } finally {
      localStorage.clear()
    }
  })

  it('plans a whole Manoeuvre from the Orders panel: area, destination, then the units that can get there', () => {
    let s = newGame({ players: 2 })
    for (let i = 0; i < 3000 && s.status === 'active'; i++) {
      const st = s.game.step
      if (st.kind === 'move' && s.game.turn >= 2 && !s.game.disorderRemovedThisPass) break
      s = play(s, simplestMove(s, 1), i)
    }
    const st = s.game.step
    if (st.kind !== 'move') throw new Error('no Manoeuvre reached')
    const name = (a: string) => s.game.map.areas.find((x) => x.id === a)!.name
    const sent: GameAction[] = []
    render(<GameView state={s} players={s.players.map((p) => ({ id: p.id, display_name: p.displayName, color: '#e11d48' }))} myPlayerId={st.player} submitting={false} onAction={(a) => sent.push(a)} platform={platform} />)
    // Where to, then where from, then one unit.
    const [target, rs] = [...reachers(s, st.player, [])].find(([, x]) => !x[0].byShip)!
    fireEvent.click(screen.getByRole('button', { name: new RegExp(`^Move to ${name(target)}: `) }))
    const box = screen.getByRole('group', { name: `Units that can reach ${name(target)}` })
    fireEvent.click(within(box).getByRole('button', { name: new RegExp(`^From ${name(rs[0].start)}: `) }))
    const offered = within(box).getAllByRole('button', { name: / from .*: \d+ of \d+ going/ })
    expect(offered).toHaveLength(rs.filter((r) => r.start === rs[0].start).length)
    fireEvent.click(offered[0])
    // Under the planned move, which units go: each kind by name, as drawn icons.
    const moving = within(screen.getByRole('region', { name: 'Your moves' })).getByLabelText('Moving units')
    fireEvent.click(screen.getByRole('button', { name: /^Submit 1 move$/ }))
    expect(sent).toHaveLength(1)
    expect(sent[0].type).toBe('MOVES')
    const ids = (sent[0] as Extract<GameAction, { type: 'MOVES' }>).moves[0].unitIds
    for (const id of ids) expect(moving.textContent).toContain(UNIT_TYPE[s.game.units[id].type].name)
    expect(moving.querySelectorAll('[data-unit-icon]').length).toBeGreaterThan(0)
  })

  it('plans a Manoeuvre "to an area": the targets the units can reach, units from several areas, one send', () => {
    let s: GameState | null = null
    for (let seed = 1; seed <= 6 && !s; seed++) {
      let x = scenarioGame('conflict', { players: 2 })
      for (let i = 0; i < 600 && x.status === 'active'; i++) {
        const st = x.game.step
        if (st.kind === 'move' && [...reachers(x, st.player, []).values()].some((rs) => new Set(rs.map((r) => r.start)).size >= 2)) {
          s = x
          break
        }
        x = play(x, simplestMove(x, seed), seed * 1000 + i)
      }
    }
    if (!s) throw new Error('no Manoeuvre with an area reachable from two areas')
    const st = s.game.step
    if (st.kind !== 'move') throw new Error('not moving')
    const reach = reachers(s, st.player, [])
    const name = (a: string) => s.game.map.areas.find((x) => x.id === a)!.name
    const sent: GameAction[] = []
    render(<GameView state={s} players={s.players.map((p) => ({ id: p.id, display_name: p.displayName, color: '#e11d48' }))} myPlayerId={st.player} submitting={false} onAction={(a) => sent.push(a)} platform={platform} />)
    // The targets are the areas units can reach, each with how many can.
    const targets = within(screen.getByRole('group', { name: 'Move to' })).getAllByRole('button', { name: /^Move to / })
    expect(targets.map((b) => b.getAttribute('aria-label')!.replace(/^Move to (.*): .*$/, '$1')).sort()).toEqual([...reach.keys()].map(name).sort())
    const [target, rs] = [...reach].find(([, x]) => new Set(x.map((r) => r.start)).size >= 2)!
    fireEvent.click(screen.getByRole('button', { name: new RegExp(`^Move to ${name(target)}: `) }))
    const box = screen.getByRole('group', { name: `Units that can reach ${name(target)}` })
    // One unit from each of two areas: a press on an area adds it, a press on a unit sends it.
    const starts = [...new Set(rs.map((r) => r.start))].slice(0, 2)
    for (const a of starts) {
      fireEvent.click(within(box).getByRole('button', { name: new RegExp(`^From ${name(a)}: `) }))
      fireEvent.click(within(box).getAllByRole('button', { name: new RegExp(` from ${name(a)}: 0 of `) })[0])
    }
    // The map tells the destination from the areas units come from (Lior, 24 Dec 2026).
    const lit = (a: string) => document.querySelector(`circle[data-ring="${a}"]`)?.getAttribute('stroke')
    expect(lit(target)).toBe(DESTINATION_COLOUR)
    for (const a of starts) expect(lit(a)).toBe('#fbbf24')
    fireEvent.click(screen.getByRole('button', { name: /^Submit 2 moves$/ }))
    expect(sent).toHaveLength(1)
    const mv = sent[0]
    if (mv.type !== 'MOVES') throw new Error('not MOVES')
    expect(mv.moves.map((m) => m.path[m.path.length - 1])).toEqual([target, target])
  })

  it('removes disorder in a Manoeuvre from buttons: every disordered area held at its start, disabled with the rules’ reason', () => {
    let s = newGame({ players: 2 })
    for (let i = 0; i < 3000 && s.status === 'active'; i++) {
      const st = s.game.step
      if (st.kind === 'move' && s.game.turn >= 2 && !s.game.disorderRemovedThisPass && st.startControl.length) break
      s = play(s, simplestMove(s, 1), i)
    }
    const st = s.game.step
    if (st.kind !== 'move') throw new Error('no Manoeuvre reached')
    // Every area held at the start disordered; one of them crowded enough to calm.
    const crowded = st.startControl[0]
    const unit = Object.values(s.game.units).find((u) => u.empireId === st.empireId)!
    // And one more held area with a single unit: too few to calm it (it takes 2 at least).
    const empty = s.game.map.areas.find((a) => a.kind === 'land' && !st.startControl.includes(a.id) && !s.game.areas[a.id]?.heldBy && !Object.values(s.game.units).some((u) => u.area === a.id))!.id
    s = arrange(s, (g) => {
      g.areas[empty].heldBy = st.empireId
      g.units['lone'] = { ...unit, id: 'lone', area: empty, aboard: undefined }
      if (g.step.kind === 'move') g.step.startControl = [...st.startControl, empty]
      for (const a of [...st.startControl, empty]) g.areas[a].disordered = true
      for (let k = 0; k < 6; k++) g.units[`calm-${k}`] = { ...unit, id: `calm-${k}`, area: crowded, aboard: undefined }
    })
    const sent: GameAction[] = []
    render(<GameView state={s} players={s.players.map((p) => ({ id: p.id, display_name: p.displayName, color: '#e11d48' }))} myPlayerId={st.player} submitting={false} onAction={(a) => sent.push(a)} platform={platform} />)
    const box = screen.getByRole('group', { name: 'Remove disorder' })
    const name = (a: string) => s.game.map.areas.find((x) => x.id === a)!.name
    const button = (a: string) => within(box).queryByRole('button', { name: `Remove disorder in ${name(a)}` })
    const held = [...st.startControl, empty]
    for (const a of held) {
      const reason = problem(s, { type: 'REMOVE_DISORDER', playerId: st.player, area: a })
      expect(within(box).getByText(name(a))).toBeTruthy()
      // A button where the rules allow it, their reason where they don't.
      expect(button(a) === null, name(a)).toBe(Boolean(reason))
      if (reason) expect(within(box).getAllByText(reason).length).toBeGreaterThan(0)
    }
    expect(problem(s, { type: 'REMOVE_DISORDER', playerId: st.player, area: crowded })).toBeNull()
    expect(button(empty)).toBeNull()
    expect(problem(s, { type: 'REMOVE_DISORDER', playerId: st.player, area: empty })).toMatch(/You need \d+ units there/)
    fireEvent.click(button(crowded)!)
    expect(sent).toHaveLength(1)
    expect(sent[0]).toMatchObject({ type: 'REMOVE_DISORDER', area: crowded })
    // Movement is then over, and the other areas are still offered, with End manoeuvre.
    cleanup()
    const after = play(s, { type: 'REMOVE_DISORDER', playerId: st.player, area: crowded })
    render(<GameView state={after} players={after.players.map((p) => ({ id: p.id, display_name: p.displayName, color: '#e11d48' }))} myPlayerId={st.player} submitting={false} onAction={() => {}} platform={platform} />)
    expect(after.game.step.kind).toBe('move')
    expect(screen.getByText(/Movement is over/)).toBeTruthy()
    const others = [...st.startControl, empty].filter((a) => a !== crowded).map(name)
    const group = screen.queryByRole('group', { name: 'Remove disorder' })
    for (const other of others) expect(within(group!).getByText(other)).toBeTruthy()
    expect(group && within(group).queryByText(name(crowded))).toBeNull()
    expect(screen.getByRole('button', { name: 'End manoeuvre' })).toBeEnabled()
  })
})



describe('empires dock on a desktop', () => {
  it('pins the empire acting now at the top, even when another player owns it', () => {
    let s = newGame({ players: 3 })
    const actingOf = (x: GameState) => {
      const st = x.game.step as { empireId?: unknown }
      return typeof st.empireId === 'string' ? st.empireId : null
    }
    for (let i = 0; i < 400 && !actingOf(s); i++) s = play(s, simplestMove(s, 1), i)
    const acting = actingOf(s)!
    expect(acting).toBeTruthy()
    const owner = s.game.empires[acting].owner
    const viewer = s.players.find((p) => p.id !== owner)!.id
    render(<GameView state={s} players={s.players.map((p, i) => ({ id: p.id, display_name: p.displayName, color: ['#e11d48', '#2563eb', '#16a34a'][i] }))} myPlayerId={viewer} submitting={false} onAction={() => {}} platform={platform} />)
    const pinned = screen.getByRole('region', { name: `Current empire: ${s.game.empires[acting].name}` })
    expect(within(pinned).getByText('Acting now')).toBeTruthy()
    expect(within(pinned).getByText('acting')).toBeTruthy()
  })

  it('ends the empire card and its tooltip with the rest of its printed card', () => {
    let s = newGame({ players: 3 })
    const actingOf = (x: GameState) => {
      const st = x.game.step as { empireId?: unknown }
      return typeof st.empireId === 'string' ? st.empireId : null
    }
    for (let i = 0; i < 400 && !actingOf(s); i++) s = play(s, simplestMove(s, 1), i)
    const e = s.game.empires[actingOf(s)!]
    const c = cardById(e.cardId!)
    render(<GameView state={s} players={s.players.map((p, i) => ({ id: p.id, display_name: p.displayName, color: ['#e11d48', '#2563eb', '#16a34a'][i] }))} myPlayerId={e.owner} submitting={false} onAction={() => {}} platform={platform} />)
    const pinned = screen.getByRole('region', { name: `Current empire: ${e.name}` })
    const details = pinned.querySelector(`[data-empire-card-details="${c.id}"]`)!
    expect(details).toBeTruthy()
    // Folded by default under its first line; the rest is there once opened.
    expect(details.tagName).toBe('DETAILS')
    expect((details as HTMLDetailsElement).open).toBe(false)
    expect(details.querySelector('summary')!.textContent).toContain(`#${c.id} · value ${c.value}`)
    expect(details.textContent).toContain(`#${c.id} · value ${c.value}`)
    expect(details.textContent).toContain('Start conditions')
    expect(details.textContent).toContain(`Event: ${c.event.name}`)
    expect(details.textContent).toContain(c.event.text.split('\n')[0])
    // The card's artefact sits in the details only, not above them (Lior, 21 Dec 2026).
    expect(details.textContent).toContain(`Artefact: ${ARTEFACT_BY_ID[c.artefact]?.name ?? c.artefact}`)
    expect(pinned.textContent).not.toContain('Its card’s artefact')
    // Last thing on the card.
    expect(details.parentElement!.lastElementChild).toBe(details)
    // Above it, folded: the expected income and spending, line by line (Lior, 24 Dec 2026).
    const money = within(pinned).getByRole('button', { name: /Income and spending/ })
    expect(money.getAttribute('aria-expanded')).toBe('false')
    fireEvent.click(money)
    const lines = within(pinned).getByRole('group', { name: `Income and spending of ${e.name}` })
    for (const x of ['Treasury now', 'Income', 'Upkeep for', 'After production']) expect(lines.textContent).toContain(x)
    fireEvent.click(money)
    expect(within(pinned).queryByRole('group', { name: /^Income and spending/ })).toBeNull()
    // The tooltip: the same, at its foot.
    // (Its name is a disabled button before the empire holds an area; its Trade figure opens the tooltip too.)
    fireEvent.mouseMove(within(pinned).getByText('Trade', { selector: 'span' }), { clientX: 50, clientY: 50 })
    const tip = screen.getByRole('tooltip', { name: `${e.name} empire` })
    expect(tip.lastElementChild!.getAttribute('data-empire-card-details')).toBe(String(c.id))
  })
})

describe('leaders, artefacts and areas on the empire card', () => {
  it('shows each leader with its types, the artefacts it owns, and per area its income, leaders and artefacts', () => {
    let s = newGame({ players: 3 })
    const ctxOf = (x: GameState) => contextFor(x, null)
    const holder = (x: GameState) => Object.values(x.game.empires).find((e) => areasOfEmpire(ctxOf(x), e.id).length > 0)
    for (let i = 0; i < 600 && !holder(s); i++) s = play(s, simplestMove(s, 1), i)
    const e = holder(s)!
    const area = areasOfEmpire(ctxOf(s), e.id)[0]
    // A named scientist-tactician and a Great Wall marker of its own in its first area.
    const game = structuredClone(s.game)
    game.leaders = { ...game.leaders, testLeader: { id: 'testLeader', counter: 'x', name: 'Testus', types: ['scientist', 'tactician'], named: true, empireId: e.id, area } } as typeof game.leaders
    game.areas[area] = { ...game.areas[area], artefacts: [...game.areas[area].artefacts, { id: 'greatWall', empireId: e.id }] }
    s = { ...s, game }
    render(<GameView state={s} players={s.players.map((p, i) => ({ id: p.id, display_name: p.displayName, color: ['#e11d48', '#2563eb', '#16a34a'][i] }))} myPlayerId={e.owner} submitting={false} onAction={() => {}} platform={platform} />)
    const onMap = screen.getAllByLabelText('Leaders on the map').find((x) => x.textContent?.includes('Testus'))!
    expect(onMap.textContent).toContain('Scientist')
    expect(onMap.textContent).toContain('Tactician')
    const arts = screen.getAllByLabelText('Artefacts').find((x) => x.textContent?.includes('Great Wall'))!
    expect(arts.textContent).toContain(`in ${s.game.map.areas.find((a) => a.id === area)!.name}`)
    // The Areas list: the area's row has its income, the leader's types and the artefact by name.
    const card = arts.parentElement!
    fireEvent.click(within(card).getByRole('button', { name: /Areas \(/ }))
    const row = within(card).getAllByRole('button').find((b) => b.textContent?.startsWith(s.game.map.areas.find((a) => a.id === area)!.name))!
    expect(row.textContent).toContain('Testus')
    expect(row.textContent).toContain('Great Wall')
    expect(row.textContent).toMatch(/\$\d+/)
    // The scientist lifts its trade value: the card's own figure, then the modified one (Lior, 21 Dec 2026).
    const trade = card.querySelector('[data-trade-printed]')!
    const printed = Number(trade.getAttribute('data-trade-printed'))
    expect(Number(trade.getAttribute('data-trade-value'))).toBe(printed + 1)
    expect(trade.textContent).toBe(`${printed}→${printed + 1}`)
    expect(trade.getAttribute('title')).toContain('Scientist: +1')
  }, 60000)
})

describe('dark ages on the empire card', () => {
  it('tags an empire on a Dark age space, the tag\'s title saying it gets no Free progress without a Scientist', () => {
    const s = structuredClone(untilMarkers(newGame({ players: 3 })))
    const me = s.pendingPlayerIds[0]
    const mine = Object.values(s.game.empires).find((e) => e.owner === me)
    if (!mine) return
    s.game.empires[mine.id].level = 7
    for (const l of Object.values(s.game.leaders)) if (l.empireId === mine.id) l.types = l.types.filter((x) => x !== 'scientist')
    render(<GameView state={s} players={s.players.map((p, i) => ({ id: p.id, display_name: p.displayName, color: ['#e11d48', '#2563eb', '#16a34a'][i] }))} myPlayerId={me} submitting={false} onAction={() => {}} platform={platform} />)
    const tags = screen.getAllByText(/☾ Dark age/)
    expect(tags.length).toBeGreaterThan(0)
    // The tag alone on the card: what it does is its title (and the tooltip's line), not a line of its own.
    expect(tags[0].getAttribute('title')).toMatch(/Level 7 is a Dark age space: no Free progress without a Scientist/)
    expect(screen.queryByText(/Level 7 is a Dark age space/)).toBeNull()
  })
})

describe('a lifted Dark age on the Progress track', () => {
  it('marks the counter of an empire on a Dark age space only while a Scientist or a card lifts it', () => {
    let s = newGame({ players: 2 })
    for (let i = 0; i < 2000 && s.status === 'active'; i++) {
      if (s.game.step.kind === 'markers' && Object.keys(s.game.empires).length >= 2) break
      s = play(s, simplestMove(s, 1), i)
    }
    const e = Object.values(s.game.empires)[0]
    const track = (change: (g: typeof s.game) => void) => {
      cleanup()
      const now = structuredClone(s)
      for (const l of Object.values(now.game.leaders)) l.types = l.types.filter((x) => x !== 'scientist')
      for (const x of Object.values(now.game.empires)) x.level = x.id === e.id ? 7 : 8
      change(now.game)
      render(<GameView state={now} players={s.players.map((p, i) => ({ id: p.id, display_name: p.displayName, color: ['#e11d48', '#2563eb', '#16a34a'][i] }))} myPlayerId={s.pendingPlayerIds[0]} submitting={false} onAction={() => {}} platform={platform} />)
      fireEvent.click(screen.getAllByRole('tab', { name: 'Progress' })[0])
      return screen.getAllByLabelText('Progress track')[0]
    }
    const marked = (el: HTMLElement) => within(el).queryAllByRole('button', { name: /Dark age lifted/ }).map((b) => b.getAttribute('aria-label'))

    const plain = track(() => {})
    expect(marked(plain)).toEqual([])
    expect(within(plain).queryByText('Dark age lifted')).toBeNull()

    // Enlightenment lifts every dark age; the empires on level 8 aren't in one.
    const light = track((g) => { g.progressMods = { turn: g.turn, light: true } as typeof g.progressMods })
    expect(marked(light)).toEqual([expect.stringMatching(new RegExp(`^${e.name} .*Dark age lifted by Enlightenment$`))])
    expect(light.querySelectorAll('button [data-dark-age-lifted]').length).toBe(1)
    expect(within(light).getByText('Dark age lifted')).toBeTruthy()

    // Last turn's card lifts nothing now.
    expect(marked(track((g) => { g.progressMods = { turn: g.turn - 1, light: true } as typeof g.progressMods }))).toEqual([])
  })
})

describe('the map turns to the empire whose turn it is', () => {
  it('aims at its homeland, else its capital', async () => {
    const { turnFocusArea } = await import('../view/table/EmpiresPanel.tsx')
    const s = untilMarkers(newGame({ players: 3 }))
    const e = Object.values(s.game.empires)[0]
    const t = {} as Parameters<typeof turnFocusArea>[0]
    expect(turnFocusArea(t, { ...e, homeland: 'h', capital: 'c' })).toBe('h')
    expect(turnFocusArea(t, { ...e, homeland: null, capital: 'c' })).toBe('c')
  })
})

describe('placing markers: one empire highlighted at a time', () => {
  it('highlights the top empire, pins its card, moves the highlight to a clicked row, and on to the next empire once an action is chosen', () => {
    // A marker placement where the viewer and someone else both hold an empire.
    let g = untilMarkers(newGame({ players: 3 }))
    for (let i = 0; i < 2000; i++) {
      const owners = new Set(Object.values(g.game.empires).map((e) => e.owner))
      if (g.game.step.kind === 'markers' && owners.has(g.pendingPlayerIds[0]) && owners.size > 1) break
      g = play(g, simplestMove(g, 1), 500 + i)
    }
    const s = structuredClone(g)
    const me = s.pendingPlayerIds[0]
    // Give the viewer a second empire, so there is a row to click.
    const other = Object.values(s.game.empires).find((e) => e.owner !== me)!
    other.owner = me
    for (const m of s.game.markers) if (m.empireId === other.id) m.owner = me
    const mine = Object.values(s.game.empires).filter((e) => e.owner === me)
    render(<GameView state={s} players={s.players.map((p, i) => ({ id: p.id, display_name: p.displayName, color: ['#e11d48', '#2563eb', '#16a34a'][i] }))} myPlayerId={me} submitting={false} onAction={() => {}} platform={platform} />)
    const pinned = () => screen.getByRole('region', { name: /^Current empire: / })
    expect(pinned().getAttribute('aria-label')).toBe(`Current empire: ${mine[0].name}`)
    expect(within(pinned()).getByText('Choosing its action')).toBeTruthy()
    expect(document.querySelectorAll('[aria-current="true"]').length).toBe(1)
    fireEvent.click(screen.getAllByText(mine[1].name).find((el) => el.closest('[class*="cursor-pointer"]'))!)
    expect(pinned().getAttribute('aria-label')).toBe(`Current empire: ${mine[1].name}`)
    // Back to the first, then choose its action: the highlight moves on to the second.
    fireEvent.click(screen.getAllByText(mine[0].name).find((el) => el.closest('[class*="cursor-pointer"]'))!)
    expect(pinned().getAttribute('aria-label')).toBe(`Current empire: ${mine[0].name}`)
    const firstRow = document.querySelector('[aria-current="true"]') as HTMLElement
    fireEvent.click(within(firstRow).getAllByRole('button').find((b) => /^Destiny \(/.test(b.getAttribute('aria-label') ?? ''))!)
    expect(pinned().getAttribute('aria-label')).toBe(`Current empire: ${mine[1].name}`)
  })
})

describe('asked whether to flip a marker', () => {
  it('highlights the empire whose marker could act and pins its card', async () => {
    const { candidates } = await import('../engine/turn.ts')
    let s = newGame({ players: 3 })
    const ready = (x: GameState) => {
      const st = x.game.step
      return st.kind === 'flip' && candidates(contextFor(x, null), st.player, st.action).some((m) => m.empireId && x.game.empires[m.empireId])
    }
    for (let i = 0; i < 2000 && !ready(s); i++) s = play(s, simplestMove(s, 1), 900 + i)
    expect(ready(s)).toBe(true)
    const st = s.game.step
    if (st.kind !== 'flip') throw new Error('no flip step')
    const first = candidates(contextFor(s, null), st.player, st.action).find((m) => m.empireId && s.game.empires[m.empireId])!
    render(<GameView state={s} players={s.players.map((p, i) => ({ id: p.id, display_name: p.displayName, color: ['#e11d48', '#2563eb', '#16a34a'][i] }))} myPlayerId={st.player} submitting={false} onAction={() => {}} platform={platform} />)
    const pinned = screen.getByRole('region', { name: `Current empire: ${s.game.empires[first.empireId!].name}` })
    expect(within(pinned).getByText('Act now?')).toBeTruthy()
    expect(document.querySelectorAll('[aria-current="true"]').length).toBe(1)
    // The Progress track doubles that empire's marker too.
    const progressTab = screen.queryAllByRole('tab', { name: 'Progress' })[0]
    if (progressTab && progressTab.getAttribute('aria-selected') !== 'true') fireEvent.click(progressTab)
    const big = [...document.querySelectorAll('[data-current="true"]')]
    expect(big.map((el) => el.getAttribute('aria-label'))).toEqual([expect.stringContaining(`${s.game.empires[first.empireId!].name} (`)])
  })
})
