// The stacks in an area's details (../view/table/HoverCard.tsx): one cell per
// unit kind and per leader, what a plan moves in cells of its own, on top, and
// how to remove a disorder after everything else (Lior, 25 Dec 2026).
import { cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { contextFor } from '../rules.ts'
import { arrange, newGame, play, simplestMove } from '../testing.ts'
import type { Unit } from '../types.ts'
import type { Table } from '../view/table/context.ts'
import { HoverCard } from '../view/table/HoverCard.tsx'

afterEach(cleanup)

/** An empire's area with two galleys, a spear and a leader, disordered; the plan sends one galley away and brings a spear. */
function moment(mine: boolean, contested = false, populist: 'here' | 'away' | 'none' = 'here') {
  let s = newGame({ players: 2 })
  const held = () => Object.values(s.game.units).find((u) => u.empireId !== 'kingdom' && s.game.areas[u.area]?.heldBy === u.empireId)
  for (let i = 0; i < 2000 && !held(); i++) s = play(s, simplestMove(s, 1), i)
  const base = held()!
  const area = base.area
  const away = s.game.map.areas.find((a) => a.kind === 'land' && a.id !== area)!
  const unit = (id: string, type: string, at = area): Unit => ({ ...base, id, type, area: at })
  const was = arrange(s, (g) => {
    g.units = Object.fromEntries([unit('g1', 'galley'), unit('g2', 'galley'), unit('s1', 'spear'), unit('s2', 'spear', away.id)].map((u) => [u.id, u]))
    g.leaders = populist === 'none' ? {} : { l1: { id: 'l1', counter: 'l1', name: 'Populist', types: ['populist'], named: false, empireId: base.empireId as string, area: populist === 'here' ? area : away.id } }
    g.areas[area].disordered = true
    // A neutral kingdom's unit beside them, so the headings alone don't say who holds the area.
    if (contested) g.units.k1 = { ...unit('k1', 'sword'), empireId: 'kingdom', set: 'kingdom' }
  })
  const now = arrange(was, (g) => {
    g.units.g2.area = away.id
    g.units.s2.area = area
  })
  const ctx = contextFor(was, null)
  const viewCtx = contextFor(now, null)
  const owner = ctx.g.empires[base.empireId as string].owner
  const t = {
    g: ctx.g,
    view: mine ? viewCtx.g : ctx.g,
    ctx,
    viewCtx: mine ? viewCtx : ctx,
    me: mine ? owner : 'someone else',
    empireName: (id: string) => ctx.g.empires[id]?.name ?? id,
    areaName: (id: string) => ctx.g.map.areas.find((a) => a.id === id)?.name ?? id,
  } as unknown as Table
  render(<HoverCard t={t} area={area} inline />)
  return { cells: screen.getAllByTestId('stack-cell').map((r) => r.textContent!), away: away.name }
}

describe('the stacks in an area’s details', () => {
  it('has a cell per kind, leader and planned change', () => {
    const { cells, away } = moment(true)
    const spears = cells.filter((r) => r.startsWith('Spear'))
    expect(cells).toHaveLength(5)
    // The spear already here, and the one arriving, each once.
    expect(spears).toHaveLength(2)
    expect(spears.filter((r) => r.includes(`arriving from ${away} (planned)`))).toHaveLength(1)
    const galleys = cells.filter((r) => /galley/i.test(r))
    expect(galleys).toHaveLength(2)
    expect(galleys.filter((r) => r.includes(`leaving → ${away} (planned)`))).toHaveLength(1)
    expect(cells.filter((r) => r.endsWith('Populist'))).toHaveLength(1)
  })

  it('shows the top counter, how many are hidden under it, and the leaders of someone else’s stack', () => {
    const { cells } = moment(false)
    expect(cells).toHaveLength(3)
    expect(cells[0]).toContain('top')
    expect(cells[1]).toContain('2 more counters')
    expect(cells[1]).toContain('hidden under the top one')
    expect(screen.getByText('3 counters')).toBeInTheDocument()
  })

  it('puts the stacks on top, under the area’s name and regions', () => {
    moment(true)
    const list = screen.getAllByTestId('stack-cell')[0].parentElement!.closest('li')!.parentElement!
    const above = [...list.parentElement!.children].slice(0, [...list.parentElement!.children].indexOf(list))
    expect(above).toHaveLength(2)
    expect(above[1]).toHaveTextContent(/^Regions?: /)
  })

  it('names the holder once: "Held by" only when the stacks don’t already say it', () => {
    moment(true)
    expect(screen.queryByText(/Held by/)).toBeNull()
    expect(screen.getByText('No income while disordered')).toBeInTheDocument()
    cleanup()
    moment(true, true)
    expect(screen.getByText(/Held by/)).toBeInTheDocument()
  })

  it('puts how to remove a disorder last', () => {
    moment(true)
    const help = screen.getByTestId('restore-order')
    expect(help.nextElementSibling).toBeNull()
    expect(within(help).getByText('Manoeuvre:')).toBeInTheDocument()
  })

  it('always names the Populist among the ways to remove a disorder', () => {
    moment(true, false, 'none')
    expect(screen.getByTestId('restore-order')).toHaveTextContent('Populist: one here during a Manoeuvre removes it, no units needed, none lost. You have none.')
    cleanup()
    const { away } = moment(true, false, 'away')
    expect(screen.getByTestId('restore-order')).toHaveTextContent(`none lost. You have a Populist in ${away}.`)
    cleanup()
    moment(true)
    expect(screen.getByTestId('restore-order')).toHaveTextContent('the Populist here removes it, no unit lost.')
    expect(screen.queryByText('Populist:')).toBeNull()
  })
})
