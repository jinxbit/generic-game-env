// The area card's Income line (engine/production.ts areaPays): each area's
// share is exactly what Production's incomeOf counts for it.
import { describe, expect, it } from 'vitest'
import { CASES, buildCase } from '../../ux/playtestCases.ts'
import { areaPays, incomeOf, templeHalves } from '../engine/production.ts'
import { areasOf } from '../engine/query.ts'
import { contextFor } from '../rules.ts'

describe('areaPays', () => {
  it('gives every controlled area its share of incomeOf, and nothing to areas nobody controls', () => {
    const s = buildCase(CASES.find((c) => c.id === 'P16')!).genesis
    const ctx = contextFor(s, null)
    let checked = 0
    for (const e of Object.values(s.game.empires)) {
      const income = incomeOf(ctx, e)
      for (const area of areasOf(ctx, e.id)) {
        const pays = areaPays(ctx, area)
        const entry = income.areas.find((x) => x.area === area)
        if (!entry) continue
        expect(pays).toEqual({ empireId: e.id, value: entry.value, temple: templeHalves(ctx, area), tribute: false, disordered: false, halvings: income.halvings })
        checked++
      }
    }
    expect(checked).toBeGreaterThan(0)
    const empty = s.game.map.areas.find((a) => !Object.values(s.game.units).some((u) => u.area === a.id) && !(s.game.tributes ?? []).some((t) => t.neutral === a.id))!
    expect(areaPays(ctx, empty.id)).toBeNull()
  })

  it('a disordered area pays its controller nothing', () => {
    const s = buildCase(CASES.find((c) => c.id === 'P16')!).genesis
    const ctx = contextFor(s, null)
    const e = Object.values(s.game.empires).find((x) => areasOf(ctx, x.id).some((a) => ctx.g.map.areas.find((d) => d.id === a)?.kind === 'land'))!
    const land = areasOf(ctx, e.id).find((a) => ctx.g.map.areas.find((d) => d.id === a)?.kind === 'land')!
    s.game.areas[land].disordered = true
    expect(areaPays(contextFor(s, null), land)).toMatchObject({ empireId: e.id, value: 0, disordered: true })
  })
})
