// The Empire history panel (../view/table/EmpireHistory.tsx): one empire's
// battles, trades, glory and realm by turn (../view/table/empireHistory.ts).

import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { applyLoggedAction, resolveHistory } from '@game-platform/sdk'
import type { PastStates, PlatformSlots } from '@game-platform/sdk/ui'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { CE_ID_BASE } from '../data/cards/ce/index.ts'
import type { GameState } from '../rules.ts'
import { arrange, newGame, play, simplestMove } from '../testing.ts'
import type { ChronicleEvent } from '../types.ts'
import { GameView } from '../view/GameView.tsx'
import type { Table } from '../view/table/context.ts'
import { EmpireBattle } from '../view/table/EmpireBattle.tsx'
import { averageGlory, battlesOf, everyEmpire, eventsOf, gloryOf, linesOf, realmOf, stopsOf, stopText, tradesOf } from '../view/table/empireHistory.ts'
import { addressOf, askedIn } from '../view/table/historyLink.tsx'
import type { HarvestData } from '../view/table/HarvestReport.tsx'
import { worldHistory } from '../view/table/worldHistory.ts'

if (!('ResizeObserver' in globalThis)) {
  ;(globalThis as Record<string, unknown>).ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
}

afterEach(() => {
  cleanup()
  window.history.replaceState(null, '', '/')
  localStorage.clear()
})

const genesis = newGame({ players: 3 })
let live: GameState = genesis
for (let i = 0; i < 1500 && live.status === 'active' && live.game.turn < 10; i++) live = play(live, simplestMove(live, i % 3), i)
const log = live.game.chronicle

const past = (): PastStates => ({
  start: genesis,
  steps: resolveHistory(live.actionHistory).effective.map((entry) => ({ entry, inEffect: true })),
  next: (before, { entry }) => {
    const r = applyLoggedAction(before, entry)
    if (!r.ok) throw new Error(r.error)
    return r.state
  },
})

const event = (e: Partial<ChronicleEvent>): ChronicleEvent => ({ seq: 1, turn: 1, when: 'manoeuvre', kind: 'x', text: 'x', ...e })
const total = (rows: { parts: { n: number }[] }[]) => rows.flatMap((r) => r.parts).reduce((n, p) => n + p.n, 0)

describe('one empire’s history', () => {
  it('tells a battle from each side', () => {
    const b = [event({ kind: 'battle', empires: ['a', 'b'], areas: ['rome'], data: { losses: { active: 1, defender: 3 }, winner: 'active' } })]
    expect(battlesOf(b, 'a')[0]).toMatchObject({ other: 'b', attacked: true, outcome: 'won', lost: 1, destroyed: 3 })
    expect(battlesOf(b, 'b')[0]).toMatchObject({ other: 'a', attacked: false, outcome: 'lost', lost: 3, destroyed: 1 })
    expect(battlesOf(b, 'c')).toEqual([])
    const kingdom = [event({ kind: 'battle', empires: ['a'], data: { losses: { active: 2, defender: 2 }, winner: null } })]
    expect(battlesOf(kingdom, 'a')[0]).toMatchObject({ other: 'kingdom', outcome: 'even', area: null })
  })

  it('tells a trade from each side, and one with the deck', () => {
    const trade = [event({ kind: 'trade', empires: ['a', 'b'], data: { winner: 'b', advanced: { b: 2 } } })]
    expect(tradesOf(trade, 'a')[0]).toMatchObject({ other: 'b', outcome: 'lost', levels: 0 })
    expect(tradesOf(trade, 'b')[0]).toMatchObject({ other: 'a', outcome: 'won', levels: 2 })
    expect(tradesOf([event({ kind: 'trade', empires: ['a'], data: { winner: null, advanced: { a: 1 } } })], 'a')[0]).toMatchObject({ other: 'deck', outcome: 'even', levels: 1 })
  })

  it('adds up to the players’ glory, and matches the world as it was', async () => {
    const all = everyEmpire(live.game)
    for (const p of Object.keys(live.game.players)) expect(all.filter((x) => x.empire.owner === p).reduce((n, x) => n + total(gloryOf(log, x.empire.id)), 0)).toBe(live.game.players[p].glory)
    const moments = (await worldHistory().read(past()))!
    for (const { empire, fallen } of all) {
      const rows = realmOf(moments, empire.id)
      expect(rows.map((r) => r.turn)).toEqual([...new Set(rows.map((r) => r.turn))].sort((a, b) => a - b))
      if (fallen) continue
      expect(rows.at(-1)).toEqual({
        turn: live.game.turn,
        level: empire.level,
        units: Object.values(live.game.units).filter((u) => u.empireId === empire.id).length,
        land: live.game.map.areas.filter((a) => a.kind === 'land' && live.game.areas[a.id].heldBy === empire.id).length,
        cities: Object.values(live.game.areas).filter((a) => a.heldBy === empire.id && a.city > 0).length,
      })
    }
  }, 30000)

  it('averages glory over the turns it stood in, without the one under way', () => {
    const harvest = (turn: number, glory: number) => event({ kind: 'harvest', turn, empires: ['a'], data: { lines: [{ empireId: 'a', what: 'cities', glory }] } })
    const events = [harvest(2, 3), harvest(3, 0), harvest(4, 2), event({ kind: 'glory', turn: 5, empires: ['a'], data: { glory: 9 } })]
    expect(averageGlory(events, 'a', 2, null)).toBeCloseTo(5 / 3)
    // Risen this turn: nothing to average yet.
    expect(averageGlory(events, 'a', 5, null)).toBeNull()
    // Fallen in turn 5, before its Harvest: that turn and its glory count.
    expect(averageGlory(events, 'a', 2, 5)).toBe(14 / 4)
  })

  it('lists its own events by topic, without its glory while that is secret', () => {
    const events = [event({ kind: 'movement', empires: ['b', 'a'] }), event({ kind: 'movement', empires: ['a'] }), event({ kind: 'event', data: { cardId: 1, target: 'a' } }), event({ kind: 'glory', empires: ['a'], data: { glory: 2 } }), event({ kind: 'action', empires: ['a'] })]
    const kinds = (topic: 'all' | 'realm' | 'glory', secret = false) => eventsOf(events, 'a', topic, secret).map((e) => e.kind)
    expect(kinds('all')).toEqual(['event', 'glory'])
    expect(kinds('realm')).toEqual(['movement'])
    expect(kinds('all', true)).toEqual(['event'])
    expect(kinds('glory', true)).toEqual([])
  })
})

describe('the moments of one empire', () => {
  it('are those with something of its own, and tell all of its overview once', async () => {
    const moments = (await worldHistory().read(past()))!
    for (const { empire } of everyEmpire(live.game)) {
      const stops = stopsOf(moments, log, [empire.id], false)
      expect(stops.flatMap((s) => s.parts.flatMap((p) => p.events))).toEqual(eventsOf(log, empire.id, 'all', false))
      expect(stops.map((s) => s.at)).toEqual([...new Set(stops.map((s) => s.at))].sort((a, b) => a - b))
      const held = (at: number) => Object.keys(moments[at].game.areas).filter((a) => moments[at].game.areas[a].heldBy === empire.id)
      moments.forEach((_, at) => {
        if (at && held(at).join() !== held(at - 1).join()) expect(stops.map((s) => s.at)).toContain(at)
      })
      for (const s of stops) expect(stopText(moments, s, (id) => id).length).toBeGreaterThan(0)
    }
  }, 30000)
})

describe('several empires together', () => {
  it('tell what they share once, and what each has its own words for once for each', async () => {
    const battle = event({ seq: 1, kind: 'battle', text: 'A fights B.', empires: ['a', 'b'] })
    const trade = event({ seq: 2, kind: 'trade', empires: ['a', 'b'], data: { winner: 'a', advanced: { a: 1 } } })
    const lines = linesOf(['a', 'b'].map((id) => ({ id, events: eventsOf([battle, trade], id, 'all', false) })), (id) => id, true)
    expect(lines.map((l) => [l.e!.seq, l.ids])).toEqual([[1, ['a', 'b']], [2, ['a']], [2, ['b']]])
    // Their moments are those of each, and nobody else's.
    const moments = (await worldHistory().read(past()))!
    const [a, b] = everyEmpire(live.game).map((x) => x.empire.id)
    const of = (ids: string[]) => stopsOf(moments, log, ids, false).map((s) => s.at)
    expect(of([a, b])).toEqual([...new Set([...of([a]), ...of([b])])].sort((x, y) => x - y))
  }, 30000)
})

describe('the Empire history panel', () => {
  const show = (state: GameState, pastStates: PlatformSlots['pastStates']) =>
    render(
      <GameView
        state={state}
        players={state.players.map((p) => ({ id: p.id, display_name: p.displayName, color: '#888' }))}
        myPlayerId={state.pendingPlayerIds[0]}
        submitting={false}
        onAction={() => {}}
        platform={{ title: 'x', menu: null, nextGame: null, history: null, reviewBanner: null, notices: null, chat: null, chatUnread: 0, log: null, pastStates }}
      />,
    )
  const open = () => fireEvent.click(screen.getByRole('tab', { name: 'Empire history' }))
  const topic = (name: string) => fireEvent.click(within(screen.getByRole('group', { name: 'Topic' })).getByRole('button', { name }))

  it('reads the past only once open, and keeps the empire, topic and turn picked', async () => {
    const pastStates = vi.fn(async () => past())
    show(live, pastStates)
    expect(pastStates).not.toHaveBeenCalled()
    open()
    // An empire that scored in a turn, a fallen one if there is one.
    const { empire, fallen } = everyEmpire(live.game).findLast((x) => gloryOf(log, x.empire.id).length)!
    fireEvent.click(screen.getByTitle(/^Pick another empire/))
    fireEvent.click(within(screen.getByRole('group', { name: 'Empire' })).getByRole('button', { name: `${empire.name}${fallen ? ' (fallen)' : ''}` }))
    expect(screen.getByRole('button', { name: /^Glory per turn/ })).toBeTruthy()
    topic('Glory')
    expect(screen.getByText(/^Average .* a turn$/)).toBeTruthy()
    const row = gloryOf(log, empire.id)[0]
    fireEvent.click(within(screen.getByRole('figure', { name: 'Glory by turn' })).getByRole('button', { name: new RegExp(`^Turn ${row.turn}:`) }))
    expect(screen.getByText(`What happened in turn ${row.turn}`)).toBeTruthy()
    fireEvent.click(screen.getByRole('tab', { name: 'Area' }))
    open()
    expect(screen.getByText(`What happened in turn ${row.turn}`)).toBeTruthy()
    topic('Realm')
    expect(await screen.findByRole('figure', { name: 'Land areas' }, { timeout: 20000 })).toBeTruthy()
    topic('Money')
    expect(screen.getByRole('figure', { name: 'Money by turn' })).toBeTruthy()
  }, 40000)

  it('follows the empire on the map, through its own moments only, and back', async () => {
    show(live, async () => past())
    open()
    const { empire, fallen } = everyEmpire(live.game).findLast((x) => gloryOf(log, x.empire.id).length)!
    fireEvent.click(screen.getByTitle(/^Pick another empire/))
    fireEvent.click(within(screen.getByRole('group', { name: 'Empire' })).getByRole('button', { name: `${empire.name}${fallen ? ' (fallen)' : ''}` }))
    const mode = () => within(screen.getByRole('group', { name: 'Map mode' })).getAllByRole('button').find((b) => b.getAttribute('aria-pressed') === 'true')!.textContent
    const before = mode()
    fireEvent.click(screen.getByRole('button', { name: 'Follow on the map' }))
    expect(mode()).toBe('History')
    const box = screen.getByRole('region', { name: `Following ${empire.name}` })
    const stops = stopsOf((await worldHistory().read(past()))!, log, [empire.id], false)
    await within(box).findByText(`1 of ${stops.length}`, undefined, { timeout: 20000 })
    const slider = () => Number((screen.getByRole('slider', { name: 'Moment in history' }) as HTMLInputElement).value)
    expect(slider()).toBe(stops[0].at)
    fireEvent.click(within(box).getByRole('button', { name: 'One moment on' }))
    expect(slider()).toBe(stops[1].at)
    fireEvent.click(within(box).getByRole('button', { name: 'To the last moment' }))
    expect(slider()).toBe(stops.at(-1)!.at)
    // A tap on an event goes to its moment, and marks it in the list.
    const first = screen.getAllByTitle('Show the map as it was then').at(-1)!
    fireEvent.click(first)
    expect(slider()).toBe(stops.find((x) => x.parts[0].events.length)!.at)
    expect(first.closest('li')!.getAttribute('aria-current')).toBe('true')
    // Any other mode keeps following: the same moment, and the steps go on (Lior, 28 Dec 2026).
    const pick = (name: string) => fireEvent.click(within(screen.getByRole('group', { name: 'Map mode' })).getByRole('button', { name }))
    fireEvent.click(within(box).getByRole('button', { name: 'To the beginning' }))
    for (const [i, name] of ['Political', 'Religion', 'History'].entries()) {
      pick(name)
      expect(mode()).toBe(name)
      expect(slider()).toBe(stops[i].at)
      fireEvent.click(within(box).getByRole('button', { name: 'One moment on' }))
      expect(slider()).toBe(stops[i + 1].at)
    }
    // Another turn asked for keeps the mode picked too.
    pick('Religion')
    fireEvent.click(first)
    expect(mode()).toBe('Religion')
    pick('History')
    fireEvent.click(within(box).getByRole('button', { name: 'Stop' }))
    expect(mode()).toBe(before)
    expect(screen.queryByRole('region', { name: 'World history' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Follow on the map' }))
    pick('Religion')
    expect(screen.getByRole('region', { name: 'World history' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Stop' }))
    expect(mode()).toBe('Religion')
    expect(screen.queryByRole('region', { name: 'World history' })).toBeNull()
  }, 40000)

  it('opens on the empire and turn in the page’s address, and keeps the address up with what is shown', async () => {
    const { empire } = everyEmpire(live.game).findLast((x) => gloryOf(log, x.empire.id).length)!
    const stops = stopsOf((await worldHistory().read(past()))!, log, [empire.id], false)
    const turn = stops[Math.floor(stops.length / 2)].turn
    window.history.replaceState(null, '', `/watch.html?round=r1&game=5&empire=${encodeURIComponent(empire.name.toLowerCase())}&turn=${turn}`)
    show(live, async () => past())
    const box = await screen.findByRole('region', { name: `Following ${empire.name}` })
    const at = stops.findIndex((x) => x.turn >= turn)
    await within(box).findByText(`${at + 1} of ${stops.length}`, undefined, { timeout: 20000 })
    fireEvent.click(within(box).getByRole('button', { name: 'To the last moment' }))
    const params = () => new URLSearchParams(window.location.search)
    expect([params().get('game'), params().get('empire'), params().get('turn')]).toEqual(['5', empire.name, String(stops.at(-1)!.turn)])
    fireEvent.click(within(box).getByRole('button', { name: 'Stop' }))
    expect(window.location.search).toBe('?round=r1&game=5')
  }, 40000)

  it('puts empires side by side, follows them together, and leaves one out again', async () => {
    const [a, b] = everyEmpire(live.game).map((x) => x.empire)
    window.history.replaceState(null, '', `/?empire=${a.id}`)
    show(live, async () => past())
    await screen.findByRole('region', { name: `Following ${a.name}` })
    fireEvent.click(screen.getByRole('button', { name: /Add empire/ }))
    fireEvent.click(within(screen.getByRole('group', { name: 'Add an empire' })).getByTitle(new RegExp(`^${b.name} of`)))
    const box = screen.getByRole('region', { name: `Following ${a.name}, ${b.name}` })
    const stops = stopsOf((await worldHistory().read(past()))!, log, [a.id, b.id], false)
    await within(box).findByText(new RegExp(` of ${stops.length}$`), undefined, { timeout: 20000 })
    const table = screen.getByRole('table', { name: 'Side by side' })
    expect(within(table).getAllByRole('columnheader').map((x) => x.textContent)).toEqual([a.name, b.name].map((x) => expect.stringContaining(x)))
    const stood = (id: string) => everyEmpire(live.game).filter((x) => x.empire.id === id).map(({ empire, fallen }) => (fallen ? log.findLast((e) => e.kind === 'empireFalls' && e.empires?.[0] === id)!.turn : live.game.turn) - empire.startedTurn + 1)[0]
    expect(within(within(table).getByRole('row', { name: /^Turns/ })).getAllByRole('cell').map((x) => Number.parseInt(x.textContent!))).toEqual([stood(a.id), stood(b.id)])
    topic('Glory')
    expect(screen.getByRole('figure', { name: `Glory by turn, ${a.name}` })).toBeTruthy()
    expect(screen.getByRole('figure', { name: `Glory by turn, ${b.name}` })).toBeTruthy()
    expect(new URLSearchParams(window.location.search).getAll('empire')).toHaveLength(2)
    fireEvent.click(screen.getByRole('button', { name: `Leave out ${a.name}` }))
    expect(screen.getByRole('region', { name: `Following ${b.name}` })).toBeTruthy()
    expect(screen.getByRole('figure', { name: 'Glory by turn' })).toBeTruthy()
  }, 40000)

  it('writes a Harvest out by category while following, with every empire’s place as it was then', async () => {
    const moments = (await worldHistory().read(past()))!
    const harvestOf = (id: string) => stopsOf(moments, log, [id], false).flatMap((stop, i) => stop.parts.flatMap((p) => p.events).filter((e) => e.kind === 'harvest').map((e) => ({ i, stop, e, data: e.data as unknown as HarvestData })))
    const { empire } = everyEmpire(live.game).findLast((x) => harvestOf(x.empire.id).some(({ data }) => data.lines!.some((l) => l.empireId === x.empire.id && l.contest)))!
    // Its first Harvest: the ranks since have changed.
    const { stop, data } = harvestOf(empire.id).find((x) => x.data.lines!.some((l) => l.empireId === empire.id && l.contest))!
    window.history.replaceState(null, '', `/?empire=${empire.id}&turn=${stop.turn}`)
    show(live, async () => past())
    const box = await screen.findByRole('region', { name: `Following ${empire.name}` })
    await within(box).findByText(/^\d+ of \d+$/, undefined, { timeout: 20000 })
    for (let i = 0; i < 20 && !within(box).queryByRole('group', { name: /^Harvest of the/ }); i++) fireEvent.click(within(box).getByRole('button', { name: 'One moment on' }))
    const card = within(box).getByRole('group', { name: `Harvest of the ${empire.name}` })
    const own = data.lines!.filter((l) => l.empireId === empire.id)
    expect(within(card).getAllByRole('listitem')).toHaveLength(own.length)
    const ranked = own.filter((l) => l.contest)
    const buttons = within(card).getAllByRole('button')
    expect(buttons).toHaveLength(ranked.length)
    const at = buttons.findIndex((b) => / of \d+/.test(b.textContent!))
    expect(at).toBeGreaterThanOrEqual(0)
    fireEvent.click(buttons[at])
    const contests = data.contests!.filter((c) => ranked.some((l) => l.contest === c.what)).map((c) => c.competitors.filter((x) => x.rank !== undefined).map((x) => x.value))
    const rows = within(within(card).getByRole('list', { name: /: every empire$/ })).getAllByRole('listitem')
    expect(contests).toContainEqual(rows.map((r) => Number(r.querySelector('.tabular-nums')!.textContent)))
    expect(rows.filter((r) => r.getAttribute('aria-current')).map((r) => r.textContent)).toEqual([expect.stringContaining(empire.name)])
  }, 40000)

  it('writes a battle out while following: both armies as they began, and what fell', async () => {
    const moments = (await worldHistory().read(past()))!
    const fought = log.filter((e) => e.kind === 'battle')
    expect(fought.length).toBeGreaterThan(0)
    const armies = Object.assign({}, ...moments.map((m) => m.armies)) as (typeof moments)[number]['armies']
    for (const e of fought) {
      const units = e.data!.units as Record<'active' | 'defender', { lived: string[]; fell: string[] }>
      for (const k of ['active', 'defender'] as const) {
        expect(armies[e.seq][k].lived).toHaveLength(units[k].lived.length)
        expect(armies[e.seq][k].fell).toHaveLength(units[k].fell.length)
        // Every unit is known by its type, the ones that fell in an earlier move of the battle too.
        expect([...armies[e.seq][k].lived, ...armies[e.seq][k].fell]).not.toContain(null)
      }
    }
    const battle = fought.find((e) => (e.data!.rounds as unknown[]).length)!
    const { empire } = everyEmpire(live.game).find((x) => x.empire.id === battle.empires![0])!
    window.history.replaceState(null, '', `/?empire=${empire.id}&turn=${battle.turn}`)
    show(live, async () => past())
    const box = await screen.findByRole('region', { name: `Following ${empire.name}` })
    await within(box).findByText(/^\d+ of \d+$/, undefined, { timeout: 20000 })
    for (let i = 0; i < 20 && !within(box).queryByText(battle.text); i++) fireEvent.click(within(box).getByRole('button', { name: 'One moment on' }))
    const told = within(within(box).getByText(battle.text)).getByRole('group', { name: /^Battle of .* in detail$/ })
    expect(told.textContent).toMatch(new RegExp(`${empire.name} attacked with (an?|\\d+) [A-Z]`))
    expect(within(within(told).getByRole('list', { name: 'Rounds' })).getAllByRole('listitem')).toHaveLength((battle.data!.rounds as unknown[]).length)
  }, 40000)

  it('says why a battle without a round cost the winner more', () => {
    const t = { g: { ...live.game, chronicle: [] }, ctx: {}, areaName: () => 'Austria', name: () => 'Alice' } as unknown as Table
    const battle = event({
      seq: 5,
      kind: 'battle',
      areas: ['austria'],
      empires: ['a', 'b'],
      data: { rounds: [], sides: { active: 'Thracians', defender: 'Celts' }, losses: { active: 4, defender: 1 }, winner: 'active', cards: [{ cardId: CE_ID_BASE + 160, player: 'p1', round: 1, effect: 'scorchedEarth', side: 'defender', text: 'Scorched Earth: the defenders burn what they leave behind and fall back.' }] },
    })
    const spears = (n: number) => Array.from({ length: n }, () => 'spear')
    const army = { active: { lived: spears(3), fell: [...spears(2), 'archer', 'archer'] }, defender: { lived: [], fell: spears(1) } }
    const { container, rerender } = render(<EmpireBattle t={t} event={battle} army={army} ids={['a']} />)
    const text = container.textContent!
    expect(text).toContain('Thracians attacked with 5 Spears and 2 Archers')
    expect(text).toContain('lost 2 Spears and 2 Archers, 3 Spears left')
    expect(text).toContain('lost a Spear, none left')
    expect(text).toContain('Scorched Earth (Tongan card), played by Alice on Celts')
    expect(text).toContain('each side lost half its units there, rounded up')
    expect(text).toContain('No round was fought.')
    // The other side's retreat is told, unless nobody was left to make it.
    const retreat = (to: Record<string, number>) => ({ ...t, g: { ...t.g, chronicle: [event({ seq: 4, kind: 'retreat', text: 'The Celts retreat.', areas: ['austria'], empires: ['b'], data: { to, pursued: 0, stranded: 0 } }), battle] } })
    rerender(<EmpireBattle t={retreat({})} event={battle} army={army} ids={['a']} />)
    expect(container.textContent).not.toContain('retreat.')
    rerender(<EmpireBattle t={retreat({ alps: 1 })} event={battle} army={army} ids={['a']} />)
    expect(container.textContent).toContain('The Celts retreat.')
    // A battle from before the units were kept, or with types nobody may see: the counts alone.
    rerender(<EmpireBattle t={t} event={battle} army={undefined} ids={['a']} />)
    expect(container.textContent).toContain('lost 4 units')
    rerender(<EmpireBattle t={t} event={battle} army={{ ...army, active: { lived: [null], fell: [null, null, null, null] } }} ids={['a']} />)
    expect(container.textContent).toContain('attacked with 5 units')
  })

  it('opens from an empire’s card', async () => {
    show(live, async () => past())
    const button = screen.getAllByRole('button', { name: /^History of / })[0]
    fireEvent.click(button)
    expect(await screen.findByRole('region', { name: `Following ${button.getAttribute('aria-label')!.slice('History of '.length)}` })).toBeTruthy()
  }, 40000)

  it('reads an address by name or id, and leaves alone one that names no empire of the game', () => {
    const { empire } = everyEmpire(live.game)[0]
    expect(askedIn(`?empire=${empire.id}`, live.game)).toMatchObject({ empires: [empire.id], turn: null })
    expect(askedIn(`?empire=${encodeURIComponent(empire.name.toUpperCase())}&turn=3`, live.game)).toMatchObject({ empires: [empire.id], turn: 3 })
    expect(askedIn(`?empire=${empire.id}&turn=x`, live.game)).toMatchObject({ turn: null })
    const other = everyEmpire(live.game)[1].empire
    expect(askedIn(`?empire=${empire.id}&empire=nobody&empire=${other.id}`, live.game)).toMatchObject({ empires: [empire.id, other.id] })
    const both = new URL(addressOf('http://x/', live.game, { empires: [empire.id, other.id], turn: 4 }))
    expect(askedIn(both.search, live.game)).toMatchObject({ empires: [empire.id, other.id], turn: 4 })
    expect(askedIn('?empire=nobody', live.game)).toBeNull()
    expect(askedIn('?game=5', live.game)).toBeNull()
    expect(addressOf('http://x/?a=1&empire=b&turn=2', live.game, null)).toBe('http://x/?a=1')
  })

  it('has no glory topic while glory is secret, and says when there is no empire yet', () => {
    show(arrange(live, (g) => void (g.gloryBank = 50)), null)
    open()
    expect(within(screen.getByRole('group', { name: 'Topic' })).queryByRole('button', { name: 'Glory' })).toBeNull()
    cleanup()
    show(genesis, null)
    open()
    expect(screen.getByText(/No empires yet/)).toBeTruthy()
  })
})
