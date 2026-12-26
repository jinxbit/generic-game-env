// Rules version 61 (`GameData.printedStarts`, RULES.md AMBIG-200) in a game on
// older rules, and in one that moves to it: one case of ../../effects/starting
// for each thing it changed.

import { expect, it } from 'vitest'
import { runCase } from '../../effects/kit.ts'
import { cases as ending } from '../../effects/starting/ending.cases.ts'
import { cases as starting } from '../../effects/starting/starting.cases.ts'
import { cases as unusual } from '../../effects/starting/unusual.cases.ts'
import { takeOnRules } from '../engine/rulesUpdates.ts'
import { contextFor } from '../rules.ts'
import { arrange } from '../testing.ts'

const CHANGED = ['S1-7a', 'S124-7a', 'S32-7a', 'S54-7a', 'S54-9a', 'S105-7a', 'S134-7a', 'S134-8a', 'S20-8a', 'UNT-9a', 'UNT-10a', 'OCC-14a', 'FRT-2a', 'CDN-15a', 'FAL-3a']

for (const id of CHANGED) {
  const found = [...starting, ...ending, ...unusual].find((c) => c.id === id)!
  const older = () => arrange(found.start(), (g) => void delete g.printedStarts)

  it(`${id} doesn't play out so in an older game`, () => {
    expect(runCase({ ...found, start: older }).ok).toBe(false)
  })

  it(`${id} does once the game moves to these rules`, () => {
    const start = () => {
      const state = older()
      const ctx = contextFor(state, null)
      takeOnRules(ctx, 60, 61)
      return { ...state, game: ctx.g }
    }
    expect(runCase({ ...found, start }).problems).toEqual([])
  })
}
