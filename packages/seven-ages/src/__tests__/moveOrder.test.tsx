// The Manoeuvre planner, destination first (Lior, 23 Dec 2026): a press on any
// area makes it the destination, presses on areas that can reach it add
// origins, each press on a unit sends one more; opening a destination again
// brings its origins back. The destination list puts the empire's own areas
// last and the richest first; units planned to go elsewhere come last.

import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import type { PlatformSlots } from '@game-platform/sdk/ui'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { newGame, play, simplestMove } from '../testing.ts'
import type { GameState } from '../rules.ts'
import { areaTypeColour, KINGDOM_FILL, unitColour } from '../view/Board.tsx'
import { GameView } from '../view/GameView.tsx'
import { reachers, sendAll } from '../view/movePlanner.ts'
import { groupAreasByRegion } from '../view/areaGroups.ts'
import { destinationGroup } from '../view/destinationOrder.ts'
import { BY_REGION_OVER } from '../view/table/AreaList.tsx'
import { gridFor } from '../view/grid/gridLayout.ts'

const platform: PlatformSlots = { title: 'Test game', menu: null, nextGame: null, history: null, reviewBanner: null, notices: null, chat: null, chatUnread: 0, log: <p>the log</p> }

// jsdom has no ResizeObserver; the resizable docks need one.
if (!('ResizeObserver' in globalThis)) {
  ;(globalThis as Record<string, unknown>).ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
}


// Nor scrollIntoView, which the phone's tab row uses.
Element.prototype.scrollIntoView ??= () => {}

afterEach(cleanup)

function manoeuvre(): GameState {
  let s = newGame({ players: 2 })
  for (let i = 0; i < 3000 && s.status === 'active'; i++) {
    const st = s.game.step
    if (st.kind === 'move' && s.game.turn >= 2 && !s.game.disorderRemovedThisPass) {
      const reach = reachers(s, st.player, [])
      const held = [...reach.keys()].map((a) => s.game.areas[a]?.heldBy === st.empireId)
      if (held.some(Boolean) && held.some((x) => !x)) return s
    }
    s = play(s, simplestMove(s, 1), i)
  }
  throw new Error('no Manoeuvre reaching both own and other areas')
}

function view(s: GameState) {
  const st = s.game.step
  if (st.kind !== 'move') throw new Error('not moving')
  render(<GameView state={s} players={s.players.map((p) => ({ id: p.id, display_name: p.displayName, color: '#e11d48' }))} myPlayerId={st.player} submitting={false} onAction={() => {}} platform={platform} />)
  return st
}

const destinations = () => within(screen.getByRole('group', { name: 'Move to' })).getAllByRole('button', { name: /^Move to / })
const label = (b: HTMLElement) => b.getAttribute('aria-label')!.replace(/^Move to (.*): .*$/, '$1')

describe('Manoeuvre planning order', () => {
  it('the destinations list conflicts, then elsewhere, the empire’s own areas last, a long group by region, in map order in each (left, then top)', () => {
    const s = manoeuvre()
    const st = view(s)
    const name = (a: string) => s.game.map.areas.find((x) => x.id === a)!.name
    const byName = new Map(s.game.map.areas.map((a) => [a.name, a.id]))
    const shown = destinations().map((b) => byName.get(label(b))!)
    expect(shown.map(name).sort()).toEqual([...reachers(s, st.player, []).keys()].map(name).sort())
    const rank = { conflict: 0, elsewhere: 1, own: 2 }
    const grid = gridFor(s.game.map.id)
    const at = (a: string) => grid?.anchor.get(a) ?? [s.game.map.areas.find((x) => x.id === a)!.x, s.game.map.areas.find((x) => x.id === a)!.y]
    const groups = ['conflict', 'elsewhere', 'own'].map((k) => shown.filter((a) => destinationGroup(s.game, st.empireId, a) === k))
    const region = new Map(groups.flatMap((ids) => (ids.length > BY_REGION_OVER ? groupAreasByRegion(s.game.map, ids).flatMap((x, i) => x.areas.map((a): [string, number] => [a, i])) : ids.map((a): [string, number] => [a, 0]))))
    const keys = shown.map((a) => [rank[destinationGroup(s.game, st.empireId, a)], region.get(a)!, at(a)[0], at(a)[1]])
    const sorted = [...keys].sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2] || a[3] - b[3])
    expect(keys).toEqual(sorted)
    expect(rank[destinationGroup(s.game, st.empireId, shown[shown.length - 1])]).toBe(2)
  })

  it('each destination wears the colour of whoever holds it now, a plain button where nobody does', () => {
    const s = manoeuvre()
    // A neutral kingdom among them, whatever the bots played.
    const st = s.game.step
    if (st.kind !== 'move') throw new Error('not moving')
    const other = [...reachers(s, st.player, []).keys()].find((a) => !s.game.areas[a]?.heldBy)!
    s.game.areas[other].heldBy = 'kingdom'
    view(s)
    const byName = new Map(s.game.map.areas.map((a) => [a.name, a.id]))
    const seen = new Set<string>()
    for (const b of destinations()) {
      const holder = s.game.areas[byName.get(label(b))!]?.heldBy
      const fill = !holder ? '' : holder === 'kingdom' ? KINGDOM_FILL : unitColour(s.game.empires[holder].counterSet)
      const want = document.createElement('i')
      want.style.background = fill
      expect(b.style.background, label(b)).toBe(want.style.background)
      expect(/held by/.test(b.getAttribute('aria-label')!)).toBe(Boolean(holder))
      const area = s.game.map.areas.find((x) => x.name === label(b))!
      want.style.background = areaTypeColour(area)
      expect(b.querySelector<HTMLElement>('[data-terrain]')!.style.background, `terrain of ${area.name}`).toBe(want.style.background)
      seen.add(!holder ? 'nobody' : holder === 'kingdom' ? 'kingdom' : 'empire')
    }
    expect(seen).toContain('empire')
    expect(seen).toContain('kingdom')
  })

  it('on a phone, holding a destination down opens its area card, also after a tap on the map, and does not choose it', () => {
    const wide = window.innerWidth
    window.innerWidth = 390
    vi.useFakeTimers()
    try {
      const s = manoeuvre()
      view(s)
      fireEvent.click(screen.getByRole('button', { name: /^Open the orders/ }))
      const b = destinations()[0]
      // What a phone's tap on the map sends: the mouse enters an area and never leaves.
      fireEvent.mouseEnter(document.querySelector('[data-area]')!)
      fireEvent.touchStart(b, { touches: [{ clientX: 50, clientY: 500 }] })
      act(() => void vi.advanceTimersByTime(600))
      expect(document.body.lastElementChild!.className).toContain('fixed')
      expect(document.body.lastElementChild!.textContent).toContain(label(b))
      fireEvent.touchEnd(b)
      fireEvent.click(b)
      expect(screen.getByRole('group', { name: 'Move to' })).toBeTruthy()
    } finally {
      vi.useRealTimers()
      window.innerWidth = wide
    }
  })

  it('areas only units already planned to go elsewhere can reach are in a group of their own, last (Lior, 31 Dec 2026)', () => {
    const s = manoeuvre()
    const st = view(s)
    const name = (a: string) => s.game.map.areas.find((x) => x.id === a)!.name
    const REROUTE = 'Only by rerouting planned units'
    expect(screen.queryByRole('group', { name: REROUTE })).toBeNull()
    // Everyone who can get to one area goes there: whatever nobody else reaches is left to them.
    const [target] = [...reachers(s, st.player, [])].find(([, x]) => !x[0].byShip)!
    press(target)
    fireEvent.click(screen.getByRole('button', { name: 'Add all units' }))
    press(target)
    const plan = sendAll(s, st.player, [], target, reachers(s, st.player, []).get(target)!).plan
    expect(plan.length).toBeGreaterThan(0)
    const after = reachers(s, st.player, plan)
    const only = [...after].filter(([, rs]) => rs.every((r) => r.redirect)).map(([a]) => name(a))
    expect(only.length).toBeGreaterThan(0)
    const group = screen.getByRole('group', { name: REROUTE })
    const inGroup = within(group).getAllByRole('button', { name: /^Move to / })
    expect(inGroup.map(label).sort()).toEqual(only.sort())
    for (const b of inGroup) expect(b.getAttribute('aria-label')).toContain('can reach it if rerouted')
    const all = destinations()
    expect(all.slice(-inGroup.length)).toEqual(inGroup)
    // The others count only the units that need no rerouting.
    for (const b of all.slice(0, -inGroup.length)) {
      const free = [...after].find(([a]) => name(a) === label(b))![1].filter((r) => !r.redirect)
      expect(b.getAttribute('aria-label')).toContain(`: ${free.reduce((n, r) => n + r.unitIds.length, 0)} unit`)
    }
  })

  it('a list is highlighted on the map by its button, everything else darkened, until it is pressed again or the list is gone (Lior, 31 Dec 2026)', () => {
    const s = manoeuvre()
    view(s)
    const id = (n: string) => s.game.map.areas.find((x) => x.name === n)!.id
    const group = screen.getByRole('group', { name: 'Your areas' })
    const own = within(group).getAllByRole('button', { name: /^Move to / }).map((b) => id(label(b)))
    const button = () => screen.getByRole('button', { name: 'Highlight on the map: Your areas' })
    const dark = (a: string) => [...document.querySelectorAll(`[data-area="${a}"]`)].some((x) => Number(x.getAttribute('opacity') ?? 1) <= 0.3)
    const land = s.game.map.areas.filter((a) => a.kind === 'land').map((a) => a.id)
    const darkened = () => land.filter(dark)
    expect(darkened()).toEqual([])
    fireEvent.click(button())
    expect(button().getAttribute('aria-pressed')).toBe('true')
    expect(darkened()).toEqual(land.filter((a) => !own.includes(a)))
    fireEvent.click(button())
    expect(darkened()).toEqual([])
    // A destination chosen: its list is gone, and the highlight with it.
    fireEvent.click(button())
    fireEvent.click(within(group).getAllByRole('button', { name: /^Move to / })[0])
    expect(darkened()).toEqual([])
  })

  const open = (n: string) => {
    fireEvent.click(screen.getByRole('button', { name: new RegExp(`^Move to ${n}: `) }))
    return screen.getByRole('group', { name: `Units that can reach ${n}` })
  }
  const press = (a: string) => fireEvent.click(document.querySelector(`[data-area="${a}"]`)!)
  const chips = (box: HTMLElement) => within(box).queryAllByRole('button', { name: / from .*: \d+ of \d+ going/ })
  const goingOf = (b: HTMLElement) => b.getAttribute('aria-label')!.match(/: (\d+) of (\d+) going/)!.slice(1).map(Number)

  it('on the map: a press makes a destination, areas that reach it become origins, their units go one press at a time; opened again, the origins are back', () => {
    const s = manoeuvre()
    const st = view(s)
    const name = (a: string) => s.game.map.areas.find((x) => x.id === a)!.name
    // A destination two areas reach, one of them with a kind of two or more if there is one.
    const all = [...reachers(s, st.player, [])]
    const [target, rs] = all.find(([, x]) => new Set(x.map((r) => r.start)).size > 1 && x.every((r) => !r.byShip)) ?? all.find(([, x]) => x.every((r) => !r.byShip))!
    const starts = [...new Set(rs.map((r) => r.start))]
    press(target)
    const box = () => screen.getByRole('group', { name: `Units that can reach ${name(target)}` })
    expect(chips(box()), 'no units before an origin').toHaveLength(0)
    let sent = 0
    for (const a of starts) {
      press(a)
      const from = () => within(box()).getByRole('group', { name: `From ${name(a)}` })
      expect(chips(from())).toHaveLength(rs.filter((r) => r.start === a).length)
      // Each kind is its icon and values; the name is only in the label and tooltip (Lior, 24 Dec 2026).
      for (const b of chips(from())) {
        const unitName = b.getAttribute('aria-label')!.split(' from ')[0]
        expect(b.querySelector('[data-unit-icon]')).toBeTruthy()
        expect(within(b).getByTestId('unit-values')).toBeTruthy()
        expect(b.textContent).not.toContain(unitName)
        expect(b.title).toContain(unitName)
      }
      // The picked areas' units are above the list of areas to pick (Lior, 24 Dec 2026).
      expect(from().compareDocumentPosition(within(box()).getByRole('group', { name: 'Move from' })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
      // Pressed on and on: one more each time, then none again.
      const [, of] = goingOf(chips(from())[0])
      const seen: number[] = []
      for (let k = 0; k <= of; k++) {
        fireEvent.click(chips(from())[0])
        seen.push(goingOf(chips(from())[0])[0])
      }
      const most = Math.max(...seen)
      if (most) expect(seen.slice(0, most + 1)).toEqual([...Array.from({ length: most }, (_, k) => k + 1), 0])
      while (goingOf(chips(from())[0])[0] !== Math.min(1, most)) fireEvent.click(chips(from())[0])
      if (most) sent++
    }
    expect(sent).toBeGreaterThan(0)
    expect(screen.getByRole('button', { name: new RegExp(`^Submit ${sent} move`) })).toBeTruthy()
    // The destination again: closed, its moves kept. Once more: every area units go there from is open.
    press(target)
    expect(screen.getByRole('group', { name: 'Move to' })).toBeTruthy()
    expect(screen.getByRole('button', { name: new RegExp(`^Submit ${sent} move`) })).toBeTruthy()
    press(target)
    expect(within(box()).getAllByRole('group', { name: /^From / })).toHaveLength(sent)
    expect(chips(box()).reduce((n, b) => n + goingOf(b)[0], 0)).toBe(sent)
    // An origin pressed again is out, and its units stay.
    for (const g of within(box()).getAllByRole('group', { name: /^From / })) press(s.game.map.areas.find((x) => `From ${x.name}` === g.getAttribute('aria-label'))!.id)
    expect(screen.queryByRole('button', { name: /^Submit \d/ })).toBeNull()
  })

  it('the area just added is on top of the others and brought into view; opened again, still newest first (Lior, 25 Dec 2026)', () => {
    let s = newGame({ players: 2 })
    let found: { target: string; starts: string[] } | null = null
    for (let i = 0; i < 3000 && s.status === 'active' && !found; i++) {
      const st = s.game.step
      if (st.kind === 'move' && !s.game.disorderRemovedThisPass) {
        for (const [target, rs] of reachers(s, st.player, [])) {
          const starts = [...new Set(rs.filter((r) => !r.byShip && !r.redirect).map((r) => r.start))]
          if (starts.length > 1) found = { target, starts: starts.slice(0, 3) }
        }
      }
      if (!found) s = play(s, simplestMove(s, 1), i)
    }
    const { target, starts } = found!
    const name = (a: string) => s.game.map.areas.find((x) => x.id === a)!.name
    view(s)
    const box = () => screen.getByRole('group', { name: `Units that can reach ${name(target)}` })
    const order = () => within(box()).getAllByRole('group', { name: /^From / }).map((x) => x.getAttribute('aria-label'))
    press(target)
    const seen: (string | null)[] = []
    const scroll = vi.spyOn(Element.prototype, 'scrollIntoView').mockImplementation(function (this: Element) {
      seen.push(this.getAttribute('aria-label'))
    })
    try {
      for (const a of starts) {
        fireEvent.click(within(box()).getByRole('button', { name: new RegExp(`^From ${name(a)}: `) }))
        expect(seen.at(-1)).toBe(`From ${name(a)}`)
        fireEvent.click(chips(within(box()).getByRole('group', { name: `From ${name(a)}` }))[0])
      }
    } finally {
      scroll.mockRestore()
    }
    const newestFirst = [...starts].reverse().map((a) => `From ${name(a)}`)
    expect(order()).toEqual(newestFirst)
    press(target)
    press(target)
    expect(order()).toEqual(newestFirst)
  })

  it('any area can be the destination: one nothing can reach says so', () => {
    const s = manoeuvre()
    const st = view(s)
    const reach = reachers(s, st.player, [])
    const far = s.game.map.areas.find((a) => !reach.has(a.id) && !Object.values(s.game.units).some((u) => u.area === a.id && u.empireId === st.empireId) && document.querySelector(`[data-area="${a.id}"]`))!
    press(far.id)
    expect(within(screen.getByRole('group', { name: `Units that can reach ${far.name}` })).getByText(/None of your units can get there/)).toBeTruthy()
    // An area with none of the empire's units, pressed then, is the destination instead.
    const other = [...reach.keys()].find((a) => !Object.values(s.game.units).some((u) => u.area === a && u.empireId === st.empireId))!
    press(other)
    expect(screen.getByRole('group', { name: `Units that can reach ${s.game.map.areas.find((x) => x.id === other)!.name}` })).toBeTruthy()
  })

  it('units already planned to go elsewhere come after the rest', () => {
    const s = manoeuvre()
    const st = view(s)
    const name = (a: string) => s.game.map.areas.find((x) => x.id === a)!.name
    const [target, rs] = [...reachers(s, st.player, [])].find(([, x]) => !x[0].byShip)!
    const box = open(name(target))
    fireEvent.click(within(box).getByRole('button', { name: new RegExp(`^From ${name(rs[0].start)}: `) }))
    fireEvent.click(chips(box)[0])
    fireEvent.click(screen.getByRole('button', { name: '← Other area' }))
    let found = false
    for (const n of destinations().map(label)) {
      if (n === name(target)) continue
      const at = open(n)
      const from = within(at).queryByRole('button', { name: new RegExp(`^From ${name(rs[0].start)}: `) })
      if (from) {
        fireEvent.click(from)
        const redirect = chips(at).map((b) => /, redirect/.test(b.getAttribute('aria-label')!))
        if (redirect.some(Boolean) && redirect.some((x) => !x)) {
          expect(redirect).toEqual([...redirect].sort((a, b) => Number(a) - Number(b)))
          found = true
          break
        }
      }
      fireEvent.click(screen.getByRole('button', { name: '← Other area' }))
    }
    expect(found).toBe(true)
  })

  it('"Add all units" sends as many as the rules let go, from every area, "Clear all" none (Lior, 20 Dec 2026)', () => {
    const s = manoeuvre()
    const st = view(s)
    const name = (a: string) => s.game.map.areas.find((x) => x.id === a)!.name
    const [target] = [...reachers(s, st.player, [])][0]
    const box = open(name(target))
    expect(within(box).getByRole('button', { name: 'Clear all' }).hasAttribute('disabled')).toBe(true)
    fireEvent.click(within(box).getByRole('button', { name: 'Add all units' }))
    const short = chips(box).filter((b) => goingOf(b)[0] < goingOf(b)[1])
    expect(chips(box).some((b) => goingOf(b)[0] > 0)).toBe(true)
    // Whoever stays, the rules say why.
    if (short.length) expect(within(box).getByRole('status').textContent).toMatch(/^Not all can go/)
    fireEvent.click(within(box).getByRole('button', { name: 'Clear all' }))
    expect(chips(box).every((b) => goingOf(b)[0] === 0)).toBe(true)
    expect(screen.queryByRole('button', { name: /^Submit \d/ })).toBeNull()
  })
})
