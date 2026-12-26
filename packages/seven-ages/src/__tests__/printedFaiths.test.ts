// Rules version 53 (`GameData.printedFaiths`, RULES.md AMBIG-62) in a game on
// older rules, and in one that moves to it. The new way is FTH-6a, SLM-5a and
// CHR-12a in ../../effects/faiths.

import { expect, it } from 'vitest'
import { cases as gaining } from '../../effects/faiths/gaining.cases.ts'
import { cases as governments } from '../../effects/faiths/governments.cases.ts'
import { cases as religions } from '../../effects/faiths/religions.cases.ts'
import { runCase } from '../../effects/kit.ts'
import { takeOnRules } from '../engine/rulesUpdates.ts'
import { contextFor } from '../rules.ts'
import { arrange } from '../testing.ts'

for (const id of ['FTH-6a', 'SLM-5a', 'CHR-12a']) {
  const found = [...gaining, ...governments, ...religions].find((c) => c.id === id)!
  const older = () => arrange(found.start(), (g) => void delete g.printedFaiths)

  it(`${id} doesn't play out so in an older game`, () => {
    expect(runCase({ ...found, start: older }).ok).toBe(false)
  })

  it(`${id} does once the game moves to these rules`, () => {
    const start = () => {
      const state = older()
      const ctx = contextFor(state, null)
      takeOnRules(ctx, 52, 53)
      return { ...state, game: ctx.g }
    }
    expect(runCase({ ...found, start }).problems).toEqual([])
  })
}
