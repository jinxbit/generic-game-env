// Universal suffrage (04.021): units in an undisordered city area cost the
// city's value less upkeep, 1 at least. The Production breakdown says so
// (with Renaissance and Democracy, which it takes: RULES.md AMBIG-55)
// under the upkeep it shows (Lior, 25 Dec 2026).
import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { productionOutlook } from '../engine/production.ts'
import { contextFor, type GameState } from '../rules.ts'
import { arrange, newGame, play, simplestMove } from '../testing.ts'
import type { Table } from '../view/table/context.ts'
import { ProductionLines } from '../view/table/ProductionTip.tsx'

afterEach(cleanup)

/** An empire with `count` units in one area with a city of `city`, and what its Production looks like. */
function moment({ city, count, disordered = false, artefacts = ['universalSuffrage', 'renaissance', 'democracy'] }: { city: number; count: number; disordered?: boolean; artefacts?: string[] }) {
  let s: GameState = newGame({ players: 2, options: { artefactEffects: true } })
  const unit = () => Object.values(s.game.units).find((u) => s.game.empires[u.empireId]?.capital === u.area)
  for (let i = 0; i < 2000 && !unit(); i++) s = play(s, simplestMove(s, 1), i)
  const { empireId, area, type, set } = unit()!
  const game = arrange(s, (g) => {
    for (const u of Object.values(g.units)) if (u.empireId === empireId) delete g.units[u.id]
    for (let i = 0; i < count; i++) g.units[`t${i}`] = { id: `t${i}`, empireId, type, set, area, mp: 0 }
    g.areas[area].city = city
    g.areas[area].disordered = disordered
    g.empires[empireId].cardArtefacts.push(...(artefacts as typeof g.empires[string]['cardArtefacts']))
  })
  const ctx = contextFor(game, null)
  const e = ctx.g.empires[empireId]
  const t = { g: ctx.g, ctx, areaName: () => 'Castile' } as unknown as Table
  return { o: productionOutlook(ctx, e), text: render(<ProductionLines t={t} ctx={ctx} e={e} />).container.textContent!, area }
}

describe('Universal suffrage in the upkeep', () => {
  it('takes the city’s value off, and the breakdown says where', () => {
    const { o, text, area } = moment({ city: 5, count: 8 })
    expect(o).toMatchObject({ units: 8, maintenance: 3, suffrage: [{ area, saved: 5 }] })
    expect(text).toContain('Upkeep for 8 units−$3Universal suffrage: city in Castile$5 less')
  })

  it('leaves 1 to pay at least', () => {
    expect(moment({ city: 5, count: 3 }).o).toMatchObject({ maintenance: 1, suffrage: [{ saved: 2 }] })
    expect(moment({ city: 5, count: 1 }).o).toMatchObject({ maintenance: 1, suffrage: [] })
  })

  it('does nothing in disorder, without the artefact, or under Autocracy', () => {
    for (const { m, maintenance } of [
      { m: moment({ city: 5, count: 8, disordered: true }), maintenance: 8 },
      { m: moment({ city: 5, count: 8, artefacts: [] }), maintenance: 8 },
      { m: moment({ city: 5, count: 8, artefacts: ['universalSuffrage', 'autocracy'] }), maintenance: 0 },
    ]) {
      expect(m.o).toMatchObject({ maintenance, suffrage: [] })
      expect(m.text).not.toContain('Universal suffrage')
    }
  })
})
