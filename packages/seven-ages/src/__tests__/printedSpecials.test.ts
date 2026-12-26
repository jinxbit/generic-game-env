// Rules version 56 (`GameData.printedSpecials`, RULES.md AMBIG-100) in a game on
// older rules, and in one that moves to it. The new way is what these cases of
// ../../effects/specials and ../../effects/leaders show.

import { expect, it } from 'vitest'
import { cases as leaders } from '../../effects/leaders/all.cases.ts'
import { cases as named } from '../../effects/leaders/named.cases.ts'
import { cases as types } from '../../effects/leaders/types.cases.ts'
import { runCase } from '../../effects/kit.ts'
import { cases as converts } from '../../effects/specials/converts.cases.ts'
import { cases as land } from '../../effects/specials/land.cases.ts'
import { cases as unique } from '../../effects/specials/unique.cases.ts'
import { takeOnRules } from '../engine/rulesUpdates.ts'
import { contextFor } from '../rules.ts'
import { arrange } from '../testing.ts'

for (const id of ['LGE-16a', 'LGE-16c', 'LGE-16e', 'N15-2a', 'N50-2a', 'N78-1a', 'N91-1a', 'LEX-4a', 'LRE-6a', 'E37-1a', 'E57-1a', 'E57-2a', 'E30-3a', 'E12-4a', 'E12-4b', 'E15-4b', 'E99-2a']) {
  const found = [...leaders, ...named, ...types, ...converts, ...land, ...unique].find((c) => c.id === id)!
  const older = () =>
    arrange(found.start(), (g) => {
      delete g.printedSpecials
      // Version 58 goes further with the Explorer.
      delete g.printedMovement
    })

  it(`${id} doesn't play out so in an older game`, () => {
    expect(runCase({ ...found, start: older }).ok).toBe(false)
  })

  it(`${id} does once the game moves to these rules`, () => {
    const start = () => {
      const state = older()
      const ctx = contextFor(state, null)
      takeOnRules(ctx, 53, 56)
      return { ...state, game: ctx.g }
    }
    expect(runCase({ ...found, start }).problems).toEqual([])
  })
}
