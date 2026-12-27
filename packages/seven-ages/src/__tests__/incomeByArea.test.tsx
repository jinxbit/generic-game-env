// The empire card's income breakdown: what makes up each area's income, and
// the areas that pay nothing with the reason (Lior, 27 Dec 2026).
import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { incomeByArea, incomeOf } from '../engine/production.ts'
import { areasOf } from '../engine/query.ts'
import { contextFor, type GameState } from '../rules.ts'
import { arrange, newGame, play, simplestMove } from '../testing.ts'
import type { Table } from '../view/table/context.ts'
import { ProductionLines } from '../view/table/ProductionTip.tsx'

afterEach(cleanup)

const landsOf = (s: GameState, id: string) => areasOf(contextFor(s, null), id).filter((a) => s.game.map.areas.find((d) => d.id === a)!.kind === 'land')

/** A game with an empire holding three land areas. */
function start() {
  let s: GameState = newGame({ players: 2 })
  const find = () => Object.values(s.game.empires).find((e) => landsOf(s, e.id).length >= 3)
  for (let i = 0; i < 3000 && !find(); i++) s = play(s, simplestMove(s, 1), i)
  const e = find()!
  return { s, id: e.id, lands: landsOf(s, e.id) }
}

/** Its first area a fertile one with grain and a city, its second in disorder, its third a desert. */
function moment() {
  const { s, id, lands } = start()
  const [rich, disordered, desert] = lands
  const after = arrange(s, (g) => {
    g.map = structuredClone(g.map)
    const set = (a: string, terrain: 'fertile' | 'desert', resources: 'grain'[]) => Object.assign(g.map.areas.find((d) => d.id === a)!, { terrain, resources })
    set(rich, 'fertile', ['grain'])
    set(disordered, 'fertile', [])
    set(desert, 'desert', [])
    for (const a of [rich, disordered, desert]) Object.assign(g.areas[a], { city: 0, disordered: false, temple: null })
    g.areas[rich].city = 5
    g.areas[disordered].disordered = true
  })
  const ctx = contextFor(after, null)
  const g = ctx.g
  const areaName = (a: string) => g.map.areas.find((d) => d.id === a)?.name ?? a
  const t = { g, view: g, ctx, viewCtx: ctx, areaName, empireName: (x: string) => g.empires[x]?.name ?? x } as unknown as Table
  return { t, ctx, e: g.empires[id], rich, disordered, desert, areaName }
}

describe('income by area', () => {
  it('lists every area, and its figures are the ones Production pays', () => {
    const { ctx, e, disordered } = moment()
    const lines = incomeByArea(ctx, e)
    expect(lines.map((l) => l.area).sort()).toEqual([...areasOf(ctx, e.id)].sort())
    for (const { area, value } of incomeOf(ctx, e).areas) expect(lines.find((l) => l.area === area)).toMatchObject({ value, full: value, unpaid: null })
    expect(lines.find((l) => l.area === disordered)).toMatchObject({ value: 0, unpaid: 'disordered' })
  })

  it('says beside each area what pays, and why the others don’t', () => {
    const { t, ctx, e, rich, disordered, desert, areaName } = moment()
    const text = render(<ProductionLines t={t} ctx={ctx} e={e} detail />).container.textContent!
    expect(text).toContain(`${areaName(rich)} fertile 3 + grain 2 + city 5`)
    expect(text).toMatch(new RegExp(`${areaName(disordered)} disordered, would pay \\d+0`))
    expect(text).toContain(`${areaName(desert)} desert pays nothing0`)
  })

  it('only counts the areas without income in the tooltips', () => {
    const { t, ctx, e, desert, areaName } = moment()
    const text = render(<ProductionLines t={t} ctx={ctx} e={e} />).container.textContent!
    expect(text).toMatch(/\d+ areas without income0/)
    expect(text).not.toContain(areaName(desert))
  })
})
