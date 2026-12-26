// Rules version 57 (`GameData.printedGlory`, RULES.md AMBIG-120) in a game on
// older rules, and in one that moves to it. The new way is these cases of
// ../../effects/glory.

import { expect, it } from 'vitest'
import { cases as categories } from '../../effects/glory/categories.cases.ts'
import { cases as ending } from '../../effects/glory/ending.cases.ts'
import { cases as faith } from '../../effects/glory/faith.cases.ts'
import { cases as general } from '../../effects/glory/general.cases.ts'
import { runCase } from '../../effects/kit.ts'
import { takeOnRules } from '../engine/rulesUpdates.ts'
import { contextFor } from '../rules.ts'
import { arrange } from '../testing.ts'

for (const id of ['HRV-10a', 'HRV-11a', 'TIE-6a', 'CAV-3a', 'ARF-11a', 'RLG-1a', 'RLG-9a', 'SIT-1a', 'GLC-4a', 'GLC-5a', 'SCV-2a']) {
  const found = [...general, ...categories, ...faith, ...ending].find((c) => c.id === id)!
  const older = () => arrange(found.start(), (g) => void delete g.printedGlory)

  it(`${id} doesn't play out so in an older game`, () => {
    expect(runCase({ ...found, start: older }).ok).toBe(false)
  })

  it(`${id} does once the game moves to these rules`, () => {
    const start = () => {
      const state = older()
      const ctx = contextFor(state, null)
      takeOnRules(ctx, 53, 57)
      return { ...state, game: ctx.g }
    }
    expect(runCase({ ...found, start }).problems).toEqual([])
  })
}
