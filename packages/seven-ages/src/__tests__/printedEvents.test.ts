// Rules version 55 (`GameData.printedEvents`, RULES.md AMBIG-80) in a game on
// older rules, and in one that moves to it. The new way is these cases of
// ../../effects/events.

import { expect, it } from 'vitest'
import { cases as answers } from '../../effects/events/answers.cases.ts'
import { cases as cancels } from '../../effects/events/cancels.cases.ts'
import { cases as manoeuvre } from '../../effects/events/manoeuvre.cases.ts'
import { cases as turn } from '../../effects/events/turn.cases.ts'
import { runCase } from '../../effects/kit.ts'
import { takeOnRules } from '../engine/rulesUpdates.ts'
import { contextFor } from '../rules.ts'
import { arrange } from '../testing.ts'

for (const id of ['EQ-12a', 'EQ-14a', 'E159-6a', 'E161-1a', 'E161-5a', 'E46-3a']) {
  const found = [...answers, ...cancels, ...manoeuvre, ...turn].find((c) => c.id === id)!
  const older = () => arrange(found.start(), (g) => void delete g.printedEvents)

  it(`${id} doesn't play out so in an older game`, () => {
    expect(runCase({ ...found, start: older }).ok).toBe(false)
  })

  it(`${id} does once the game moves to these rules`, () => {
    const start = () => {
      const state = older()
      const ctx = contextFor(state, null)
      takeOnRules(ctx, 53, 55)
      return { ...state, game: ctx.g }
    }
    expect(runCase({ ...found, start }).problems).toEqual([])
  })
}
