// Rules version 59 (`GameData.printedDisorder`, RULES.md AMBIG-160) in a game on
// older rules, and in one that moves to it. The new way is DTE-9a, DTE-10a and
// DMA-15a in ../../effects/disorder.

import { expect, it } from 'vitest'
import { cases as causes } from '../../effects/disorder/causes.cases.ts'
import { cases as order } from '../../effects/disorder/order.cases.ts'
import { runCase } from '../../effects/kit.ts'
import { takeOnRules } from '../engine/rulesUpdates.ts'
import { contextFor } from '../rules.ts'
import { arrange } from '../testing.ts'

for (const id of ['DTE-9a', 'DTE-10a', 'DMA-15a']) {
  const found = [...causes, ...order].find((c) => c.id === id)!
  const older = () => arrange(found.start(), (g) => void delete g.printedDisorder)

  it(`${id} doesn't play out so in an older game`, () => {
    expect(runCase({ ...found, start: older }).ok).toBe(false)
  })

  it(`${id} does once the game moves to these rules`, () => {
    const start = () => {
      const state = older()
      const ctx = contextFor(state, null)
      takeOnRules(ctx, 53, 59)
      return { ...state, game: ctx.g }
    }
    expect(runCase({ ...found, start }).problems).toEqual([])
  })
}
