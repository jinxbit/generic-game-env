// The Manoeuvre planner's order and map clicks (Lior, 13 Dec 2026): a click
// on an area the moving empire doesn't hold sets it as the destination; the
// destination lists put the empire's own areas last and the richest first;
// units already planned to move come last.

import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import type { PlatformSlots } from '@game-platform/sdk/ui'
import { afterEach, describe, expect, it } from 'vitest'
import { newGame, play, simplestMove } from '../testing.ts'
import type { GameState } from '../rules.ts'
import { GameView } from '../view/GameView.tsx'
import { reachers } from '../view/movePlanner.ts'
import { destinationGroup } from '../view/destinationOrder.ts'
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

const label = (b: HTMLElement) => b.getAttribute('aria-label')!.replace(/^Move to (.*): .*$/, '$1')

describe('Manoeuvre planning order', () => {
  it('"To an area" lists conflicts, then elsewhere, the empire’s own areas last, in map order in each (left, then top)', () => {
    const s = manoeuvre()
    const st = view(s)
    const name = (a: string) => s.game.map.areas.find((x) => x.id === a)!.name
    const byName = new Map(s.game.map.areas.map((a) => [a.name, a.id]))
    fireEvent.click(screen.getByRole('button', { name: 'To an area' }))
    const shown = within(screen.getByRole('group', { name: 'Move to' })).getAllByRole('button').map((b) => byName.get(label(b))!)
    expect(shown.map(name).sort()).toEqual([...reachers(s, st.player, []).keys()].map(name).sort())
    const rank = { conflict: 0, elsewhere: 1, own: 2 }
    const grid = gridFor(s.game.map.id)
    const at = (a: string) => grid?.anchor.get(a) ?? [s.game.map.areas.find((x) => x.id === a)!.x, s.game.map.areas.find((x) => x.id === a)!.y]
    const keys = shown.map((a) => [rank[destinationGroup(s.game, st.empireId, a)], at(a)[0], at(a)[1]])
    const sorted = [...keys].sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2])
    expect(keys).toEqual(sorted)
    expect(rank[destinationGroup(s.game, st.empireId, shown[shown.length - 1])]).toBe(2)
  })

  it('a click on the map on an area the empire doesn’t hold makes it the destination', () => {
    const s = manoeuvre()
    const st = view(s)
    const name = (a: string) => s.game.map.areas.find((x) => x.id === a)!.name
    const target = [...reachers(s, st.player, []).keys()].find((a) => s.game.areas[a]?.heldBy !== st.empireId)!
    const area = document.querySelector(`[data-area="${target}"]`)
    expect(area).toBeTruthy()
    fireEvent.click(area!)
    expect(screen.getByRole('group', { name: `Units that can reach ${name(target)}` })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'To an area' }).getAttribute('aria-pressed')).toBe('true')
  })

  it('units already planned to move come after the rest', () => {
    const s = manoeuvre()
    const st = view(s)
    const name = (a: string) => s.game.map.areas.find((x) => x.id === a)!.name
    const reach = reachers(s, st.player, [])
    // Plan one unit to a target, then pick that target again: the planned unit is a "redirect", listed last.
    const [target, rs] = [...reach].find(([, x]) => x.some((r) => r.unitIds.length >= 1))!
    fireEvent.click(screen.getByRole('button', { name: 'To an area' }))
    fireEvent.click(screen.getByRole('button', { name: new RegExp(`^Move to ${name(target)}: `) }))
    let box = screen.getByRole('group', { name: `Units that can reach ${name(target)}` })
    fireEvent.click(within(box).getAllByRole('button', { name: new RegExp(` from ${name(rs[0].start)}: 0 of `) })[0])
    const send = within(box).getByRole('button', { name: /^Send / })
    if (send.hasAttribute('disabled')) return // a ship that needs loading: covered elsewhere
    fireEvent.click(send)
    fireEvent.click(screen.getByRole('button', { name: '← Other area' }))
    // Wherever the planned unit can go alongside others, its button comes after every unplanned one.
    let found = false
    const other = within(screen.getByRole('group', { name: 'Move to' })).getAllByRole('button').map(label)
    for (const n of other) {
      fireEvent.click(screen.getByRole('button', { name: new RegExp(`^Move to ${n}: `) }))
      box = screen.getByRole('group', { name: `Units that can reach ${n}` })
      const chips = within(box).getAllByRole('button', { name: / from .*: \d+ of \d+ chosen/ }).map((b) => /, redirect/.test(b.getAttribute('aria-label')!))
      if (chips.some(Boolean) && chips.some((x) => !x)) {
        expect(chips).toEqual([...chips].sort((a, b) => Number(a) - Number(b)))
        found = true
        break
      }
      fireEvent.click(screen.getByRole('button', { name: '← Other area' }))
    }
    expect(found).toBe(true)
  })

  it('"Add all units" picks every unit that can reach the target, "Clear all" none (Lior, 20 Dec 2026)', () => {
    const s = manoeuvre()
    const st = view(s)
    const name = (a: string) => s.game.map.areas.find((x) => x.id === a)!.name
    const [target, rs] = [...reachers(s, st.player, [])][0]
    fireEvent.click(screen.getByRole('button', { name: 'To an area' }))
    fireEvent.click(screen.getByRole('button', { name: new RegExp(`^Move to ${name(target)}: `) }))
    const box = screen.getByRole('group', { name: `Units that can reach ${name(target)}` })
    const chosen = () => within(box).getAllByRole('button', { name: / from .*: \d+ of \d+ chosen/ }).map((b) => b.getAttribute('aria-label')!.match(/: (\d+) of (\d+) chosen/)!.slice(1).map(Number))
    expect(within(box).getByRole('button', { name: 'Clear all' }).hasAttribute('disabled')).toBe(true)
    fireEvent.click(within(box).getByRole('button', { name: 'Add all units' }))
    expect(chosen().every(([n, of]) => n === of)).toBe(true)
    const total = rs.reduce((n, r) => n + r.unitIds.length, 0)
    expect(within(box).getByRole('button', { name: /^Send / }).textContent).toBe(`Send ${total} to ${name(target)}`)
    expect(within(box).getByRole('button', { name: 'Add all units' }).hasAttribute('disabled')).toBe(true)
    fireEvent.click(within(box).getByRole('button', { name: 'Clear all' }))
    expect(chosen().every(([n]) => n === 0)).toBe(true)
  })
})
