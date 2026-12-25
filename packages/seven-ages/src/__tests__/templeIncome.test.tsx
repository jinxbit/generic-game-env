// A temple halves its area's income (option 12): the area's details show the
// full figure and name the temple among the halvings, and the income
// breakdown marks the area (Lior, 25 Dec 2026).
import type { ReactElement } from 'react'
import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { areaPays, incomeOf } from '../engine/production.ts'
import { areasOf } from '../engine/query.ts'
import { contextFor, type GameState } from '../rules.ts'
import { arrange, newGame, play, simplestMove } from '../testing.ts'
import type { Table } from '../view/table/context.ts'
import { HoverCard } from '../view/table/HoverCard.tsx'
import { ProductionLines } from '../view/table/ProductionTip.tsx'

afterEach(cleanup)

/** An empire with a capital and an undisordered land area that pays; `temple` puts a temple there, `autocracy` halves its total. */
function moment({ temple = false, autocracy = false, deusVult = true }) {
  let s: GameState = newGame({ players: 2, options: { deusVult, artefactEffects: true } })
  const find = () => {
    const ctx = contextFor(s, null)
    const land = (a: string) => s.game.map.areas.some((d) => d.id === a && d.kind === 'land')
    for (const e of Object.values(s.game.empires)) {
      const area = areasOf(ctx, e.id).find((a) => land(a) && (areaPays(ctx, a)?.value ?? 0) >= 2)
      if (e.capital && area && !incomeOf(ctx, e).halvings.length) return { e, area }
    }
  }
  for (let i = 0; i < 2000 && !find(); i++) s = play(s, simplestMove(s, 1), i)
  const { e, area } = find()!
  const game = arrange(s, (g) => {
    g.areas[area].temple = temple ? { religion: 'buddhism', empireId: e.id } : null
    if (autocracy) g.empires[e.id].cardArtefacts.push('autocracy')
    g.empires[e.id].name = 'The Shogunate'
  })
  const after = contextFor(game, null)
  const g = after.g
  const t = {
    g,
    view: g,
    ctx: after,
    viewCtx: after,
    me: e.owner,
    empireName: (id: string) => g.empires[id]?.name ?? id,
    areaName: (id: string) => g.map.areas.find((a) => a.id === id)?.name ?? id,
  } as unknown as Table
  return { t, ctx: after, e: g.empires[e.id], area, pays: areaPays(after, area)! }
}

const text = (node: ReactElement) => render(node).container.textContent!

describe('a temple halving its area’s income', () => {
  it('is shown on the area, from the full figure', () => {
    const full = moment({}).pays.value
    const { t, area, pays } = moment({ temple: true })
    expect(pays).toMatchObject({ value: full / 2, temple: true, halvings: [] })
    const half = `${Math.floor(full / 2)}${full % 2 ? '½' : ''}`
    expect(text(<HoverCard t={t} area={area} inline />)).toContain(`Income +$${full} to the Shogunate at Production, halved to $${half} (temple)`)
  })

  it('counts with the empire’s own halvings', () => {
    const { t, area, pays } = moment({ temple: true, autocracy: true })
    expect(pays.halvings).toEqual(['Autocracy'])
    expect(text(<HoverCard t={t} area={area} inline />)).toMatch(/halved 2 times to \$\S+ \(temple, Autocracy\)/)
  })

  it('is marked in the income breakdown, whose figures stay what Production adds', () => {
    const { t, ctx, e, area } = moment({ temple: true })
    const value = incomeOf(ctx, e).areas.find((x) => x.area === area)!.value
    expect(text(<ProductionLines t={t} ctx={ctx} e={e} />)).toContain(`${t.areaName(area)} (halved: temple)${Number.isInteger(value) ? value : value.toFixed(1)}`)
  })

  it('is not there without Deus Vult!', () => {
    const { t, area, pays } = moment({ temple: true, deusVult: false })
    expect(pays.temple).toBe(false)
    expect(text(<HoverCard t={t} area={area} inline />)).not.toContain('halved')
  })
})
