// Rules version 54 (`GameData.printedCombat`, RULES.md AMBIG-63) in a game on
// older rules, and in one that moves to it: one case of ../../effects/combat
// for each thing it changed.

import { expect, it } from 'vitest'
import { cases as after } from '../../effects/combat/after.cases.ts'
import { cases as defence } from '../../effects/combat/defence.cases.ts'
import { cases as options } from '../../effects/combat/options.cases.ts'
import { cases as rounds } from '../../effects/combat/rounds.cases.ts'
import { runCase } from '../../effects/kit.ts'
import { takeOnRules } from '../engine/rulesUpdates.ts'
import { contextFor } from '../rules.ts'
import { arrange } from '../testing.ts'

const CHANGED = ['TOT-10a', 'OUT-6a', 'DFN-11b', 'DFN-13a', 'DFN-17b', 'ROU-2a', 'RET-9a', 'RET-10a', 'RET-11a', 'END-8a', 'END-10a', 'END-11a', 'END-12b', 'NUK-3b', 'NUK-5a', 'NUK-6a', 'PUR-1d', 'PUR-4c', 'QUI-8b', 'QUI-9a', 'MRN-3a', 'KIN-6a']

for (const id of CHANGED) {
  const found = [...after, ...defence, ...options, ...rounds].find((c) => c.id === id)!
  const older = () => arrange(found.start(), (g) => void delete g.printedCombat)

  it(`${id} doesn't play out so in an older game`, () => {
    expect(runCase({ ...found, start: older }).ok).toBe(false)
  })

  it(`${id} does once the game moves to these rules`, () => {
    const start = () => {
      const state = older()
      const ctx = contextFor(state, null)
      takeOnRules(ctx, 53, 54)
      return { ...state, game: ctx.g }
    }
    expect(runCase({ ...found, start }).problems).toEqual([])
  })
}
