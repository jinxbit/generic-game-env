// The area card's "To remove the disorder" lines (view/table/disorderHelp.ts):
// the units a Manoeuvre needs and the money Civilise asks, exactly as the
// engine's own removeDisorder and payDisorder check them.
import { describe, expect, it } from 'vitest'
import { CASES, buildCase } from '../../ux/playtestCases.ts'
import { disorderCost } from '../engine/civilise.ts'
import { unitsToCalm } from '../engine/manoeuvre.ts'
import { areasOf, unitsIn } from '../engine/query.ts'
import { contextFor } from '../rules.ts'
import { disorderHelp } from '../view/table/disorderHelp.ts'

function setup() {
  const s = buildCase(CASES.find((c) => c.id === 'P16')!).genesis
  const ctx = contextFor(s, null)
  const e = Object.values(s.game.empires).find((x) => areasOf(ctx, x.id).some((a) => ctx.g.map.areas.find((d) => d.id === a)?.kind === 'land' && ctx.g.areas[a].city > 0))!
  const land = areasOf(ctx, e.id).find((a) => ctx.g.map.areas.find((d) => d.id === a)?.kind === 'land' && ctx.g.areas[a].city > 0)!
  return { s, e, land }
}

describe('disorderHelp', () => {
  it('is null for an area in order', () => {
    const { s, land } = setup()
    expect(disorderHelp(contextFor(s, null), land)).toBeNull()
  })

  it('gives the engine’s unit count and price for a disordered area', () => {
    const { s, e, land } = setup()
    s.game.areas[land].disordered = true
    const ctx = contextFor(s, null)
    const h = disorderHelp(ctx, land)!
    expect(h.empireId).toBe(e.id)
    expect(h.need).toBe(unitsToCalm(ctx, e, land, [], []))
    expect(h.have).toBe(unitsIn(ctx, land, e.id).length + (s.game.areas[land].fort ? 1 : 0))
    expect(h.cost).toBe(disorderCost(ctx, e, [land]))
    expect(h.cost).toBeGreaterThanOrEqual(5)
    expect(h.money).toBe(e.money)
    expect(h.parts[0]).toBe('base 2')
    expect(h.parts.some((p) => p.startsWith('city'))).toBe(true)
  })

  it('counts a fort as one unit', () => {
    const { s, land } = setup()
    s.game.areas[land].disordered = true
    const without = disorderHelp(contextFor(s, null), land)!
    s.game.areas[land].fort = !s.game.areas[land].fort
    const other = disorderHelp(contextFor(s, null), land)!
    expect(Math.abs(other.have - without.have)).toBe(1)
  })
})
