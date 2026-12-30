// The dots of a religion's temples and holy sites on an empire's ambitions
// (view/Ambitions.tsx): filled for the glory a Harvest now would pay, the rest
// hollow up to the most it could (engine/harvest.ts ambitionExtras `most`).

import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { simplestMove } from '../bots.ts'
import { ambitionExtras, type AmbitionExtra, type AmbitionStanding } from '../engine/harvest.ts'
import { contextFor } from '../rules.ts'
import { play, scenarioGame } from '../testing.ts'
import { Ambitions } from '../view/Ambitions.tsx'

const text = (x: AmbitionExtra, rows = false) => render(<Ambitions cats={[]} immediate={[]} map={null} extras={[x]} rows={rows} />).container.textContent

describe('glory lost', () => {
  const hinduism = (glory: number): AmbitionExtra => ({ what: 'Hinduism', glory, value: glory < 0 ? 9 : 1, rows: [] })

  it('writes Hinduism’s glory out, with no ✚ that reads as a gain', () => {
    expect(text(hinduism(-1))).toBe('Hinduism−1')
    expect(text(hinduism(1))).toBe('Hinduism+1')
    expect(text(hinduism(-1), true)).not.toContain('✚')
  })

  it('writes a lost homeland’s −1 out, a held one keeps its dot', () => {
    const chip = (s: AmbitionStanding) => render(<Ambitions cats={[{ kind: 'homeland' }]} immediate={[]} map={null} standings={[s]} />).container.textContent
    expect(chip({ status: 'out', glory: -1, most: 1 })).toBe('Hold its homeland−1')
    expect(chip({ status: 'maxed', glory: 1, most: 1 })).toBe('Hold its homeland●')
  })
})

describe('temple and holy site dots', () => {
  it('fills the glory it would take, in chips and in rows', () => {
    const x: AmbitionExtra = { what: 'temples of islam', glory: 2, most: 3, rank: 2, rows: [] }
    expect(text(x)).toContain('Temples of Islam●●○')
    expect(text(x, true)).toContain('Temples of Islam●●○')
  })

  it('counts them when there are too many', () => {
    const x = (glory: number): AmbitionExtra => ({ what: 'religious sites of islam', glory, most: 7, rows: [] })
    expect(text(x(2))).toContain('●×2 ○×5')
    expect(text(x(0))).toContain(')○×7')
    expect(text(x(7))).toContain(')●×7✚')
  })

  it('offers the religion’s sites on the map, held or not', () => {
    let s = scenarioGame('standard', { players: 3, options: { artefactEffects: true, deusVult: true } })
    for (let i = 0; i < 400; i++) s = play(s, simplestMove(s, 1), i)
    const ctx = contextFor(structuredClone(s), null)
    const [e, other] = Object.values(ctx.g.empires)
    for (const x of Object.values(ctx.g.empires)) x.cardArtefacts = []
    e.cardArtefacts = ['islam']
    for (const [id, a] of Object.entries(ctx.g.areas)) if (id === 'mecca' || a.heldBy === e.id) a.temple = null
    const sites = () => ambitionExtras(ctx, e).find((x) => x.what === 'religious sites of islam')
    expect(sites()).toMatchObject({ glory: 0, most: 1 })
    expect(ambitionExtras(ctx, other).some((x) => x.what === 'religious sites of islam')).toBe(false)
    // Mecca held, with a temple: the one site there is, and 1st of the faithful.
    const unit = Object.values(ctx.g.units).find((u) => u.empireId === e.id)!
    for (const [id, u] of Object.entries(ctx.g.units)) if (u.area === 'mecca') delete ctx.g.units[id]
    ctx.g.units.pilgrim = { ...unit, id: 'pilgrim', area: 'mecca' }
    ctx.g.areas.mecca = { ...ctx.g.areas.mecca, heldBy: e.id, disordered: false, temple: { religion: 'islam', empireId: e.id }, city: 1 }
    expect(sites()).toMatchObject({ glory: 1, most: 1 })
    const temples = ambitionExtras(ctx, e).find((x) => x.what === 'temples of islam')!
    expect(temples.glory).toBe(temples.most)
  })
})
