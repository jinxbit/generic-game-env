// Land units aboard ships show like any other unit, on the map and in the
// area's details, to their owner only (Lior, 1 Jan 2027: "just show things normally").

import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { contextFor } from '../rules.ts'
import { arrange, newGame, play, simplestMove } from '../testing.ts'
import type { Unit } from '../types.ts'
import { GridMap } from '../view/grid/GridMap.tsx'
import type { Table } from '../view/table/context.ts'
import { HoverCard } from '../view/table/HoverCard.tsx'

afterEach(cleanup)

const SEA = 'westernMediterranean'

function atSea() {
  let s = newGame({ players: 2, options: { map: 'ce', cardSets: ['ce'] }, hidden: true } as never)
  const held = () => Object.values(s.game.units).find((u) => u.empireId !== 'kingdom')
  for (let i = 0; i < 2000 && !held(); i++) s = play(s, simplestMove(s, 1), i)
  const base = held()!
  const unit = (id: string, type: string, aboard?: string): Unit => ({ ...base, id, type, area: SEA, ...(aboard ? { aboard } : {}) })
  const state = arrange(s, (g) => {
    g.units = Object.fromEntries([unit('g1', 'galley'), unit('g2', 'galley'), unit('g3', 'galley'), unit('p1', 'spear', 'g1'), unit('p2', 'spear', 'g2')].map((u) => [u.id, u]))
  })
  const owner = state.game.empires[base.empireId as string].owner!
  return { state, owner, other: state.players.find((p) => p.id !== owner)!.id }
}

const details = (state: ReturnType<typeof atSea>['state'], me: string) => {
  const ctx = contextFor(state, null)
  render(<HoverCard t={{ g: ctx.g, view: ctx.g, ctx, viewCtx: ctx, me, empireName: (id: string) => id, areaName: (id: string) => id } as unknown as Table} area={SEA} inline />)
  return screen.getAllByTestId('stack-cell').map((c) => c.textContent!)
}

describe('land units aboard ships', () => {
  it('have their own icon and count on the map', () => {
    const { state, owner } = atSea()
    const { container } = render(<GridMap map={state.game.map} game={state.game} me={owner} contents />)
    const sea = container.querySelector(`[data-contents="${SEA}"]`)!
    expect([...sea.querySelectorAll('[data-unit-icon]')].map((x) => [x.getAttribute('data-unit-icon'), x.querySelector('[data-unit-count]')?.textContent])).toEqual([['galley', '3'], ['spear', '2']])
    expect(sea.textContent).not.toContain('Crg')
  })

  it('are listed in the area’s details', () => {
    const { state, owner } = atSea()
    const cells = details(state, owner)
    expect(cells).toHaveLength(2)
    expect(cells[1]).toContain('Spear')
    expect(screen.getByText('5 units')).toBeInTheDocument()
  })

  it('show nowhere to another player, not even that there are any', () => {
    const { state, other } = atSea()
    const { container } = render(<GridMap map={state.game.map} game={state.game} me={other} contents />)
    expect(container.querySelector(`[data-contents="${SEA}"] [data-units-more]`)?.textContent).toBe('+2')
    details(state, other)
    expect(screen.getByText('3 counters')).toBeInTheDocument()
  })
})
