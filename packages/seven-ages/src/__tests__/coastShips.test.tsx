// Ships beside a closed canal are drawn off the coast they came from, and the
// area's details name it (RULES.md AMBIG-51; Lior, 25 Dec 2026).

import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { contextFor, gameDefinition } from '../rules.ts'
import { arrange, newGame, play, simplestMove } from '../testing.ts'
import type { Unit } from '../types.ts'
import { GridMap } from '../view/grid/GridMap.tsx'
import type { Table } from '../view/table/context.ts'
import { HoverCard } from '../view/table/HoverCard.tsx'

afterEach(cleanup)

function inEgypt() {
  let s = newGame({ players: 2, options: { map: 'ce', cardSets: ['ce'] }, hidden: true } as never)
  const held = () => Object.values(s.game.units).find((u) => u.empireId !== 'kingdom')
  for (let i = 0; i < 2000 && !held(); i++) s = play(s, simplestMove(s, 1), i)
  const base = held()!
  const unit = (id: string, type: string, sea?: string): Unit => ({ ...base, id, type, area: 'egypt', ...(sea ? { coast: { area: 'egypt', sea } } : {}) })
  const state = arrange(s, (g) => {
    g.units = Object.fromEntries([unit('g1', 'galley', 'easternMediterranean'), unit('g2', 'galley', 'easternMediterranean'), unit('s1', 'shipOfTheLine', 'redSea'), unit('g3', 'galley'), unit('p1', 'spear')].map((u) => [u.id, u]))
  })
  const owner = state.game.empires[base.empireId as string].owner!
  return { state, owner, other: state.players.find((p) => p.id !== owner)!.id }
}

const icons = (el: Element | null) => [...(el?.querySelectorAll('[data-unit-icon]') ?? [])].map((x) => x.getAttribute('data-unit-icon'))

describe('ships beside a closed canal', () => {
  it.each([false, true])('lie off the coast they came from (old grid: %s)', (old) => {
    const { state, owner } = inEgypt()
    const { container } = render(<GridMap map={state.game.map} game={state.game} me={owner} contents old={old} />)
    const egypt = container.querySelector('[data-contents="egypt"]')!
    expect(icons(egypt.querySelector('[data-coast="easternMediterranean"]'))).toEqual(['galley'])
    expect(icons(egypt.querySelector('[data-coast="redSea"]'))).toEqual(['shipOfTheLine'])
    expect(egypt.textContent).toContain('2 × Galley, on the Eastern Mediterranean')
    // The spear and the galley that may still leave either way stand in the area.
    expect(icons(egypt).sort()).toEqual(['galley', 'galley', 'shipOfTheLine', 'spear'])
  })

  it('show no coast to another player, not even a lone ship', () => {
    const { state, other } = inEgypt()
    const alone = arrange(state, (g) => { g.units = { g1: g.units.g1 } })
    const { container } = render(<GridMap map={alone.game.map} game={alone.game} me={other} contents />)
    const egypt = container.querySelector('[data-contents="egypt"]')!
    expect(egypt.querySelector('[data-coast]')).toBeNull()
    expect(icons(egypt)).toEqual(['galley'])
    const ctx = contextFor(alone, null)
    const t = { g: ctx.g, view: ctx.g, ctx, viewCtx: ctx, me: other, empireName: (id: string) => id, areaName: (id: string) => id } as unknown as Table
    render(<HoverCard t={t} area="egypt" inline />)
    expect(screen.getAllByTestId('stack-cell').map((c) => c.textContent).join()).not.toContain('coast')
  })

  it('stay in another player’s pile, which may hold anything', () => {
    const { state, other } = inEgypt()
    const { container } = render(<GridMap map={state.game.map} game={state.game} me={other} contents />)
    expect(container.querySelector('[data-contents="egypt"] [data-coast]')).toBeNull()
  })

  it('keep their coast from other players’ browsers', () => {
    const { state, other } = inEgypt()
    const seen = gameDefinition.redactGame!(state, other)
    const units = Object.values(seen.units)
    expect(units.filter((u) => u.type === 'hidden').length).toBe(4)
    expect(units.filter((u) => u.coast)).toEqual([])
  })

  it('have their coast named in the area’s details', () => {
    const { state, owner } = inEgypt()
    const ctx = contextFor(state, null)
    const t = { g: ctx.g, view: ctx.g, ctx, viewCtx: ctx, me: owner, empireName: (id: string) => id, areaName: (id: string) => ctx.g.map.areas.find((a) => a.id === id)?.name ?? id } as unknown as Table
    render(<HoverCard t={t} area="egypt" inline />)
    const cells = screen.getAllByTestId('stack-cell').map((c) => c.textContent!)
    expect(cells.find((c) => c.includes('Galley'))).toContain('2 on the Eastern Mediterranean')
    expect(cells.find((c) => c.includes('Ship-of-the-line'))).toContain('on the Red Sea coast')
  })
})
