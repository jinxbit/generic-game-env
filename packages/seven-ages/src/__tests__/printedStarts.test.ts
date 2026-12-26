// Rules version 61 (`GameData.printedStarts`, RULES.md AMBIG-200) in a game on
// older rules, and in one that moves to it: one case of ../../effects/starting
// for each thing it changed.

import { expect, it } from 'vitest'
import { runCase } from '../../effects/kit.ts'
import { cases as ending } from '../../effects/starting/ending.cases.ts'
import { cases as starting } from '../../effects/starting/starting.cases.ts'
import { cases as unusual } from '../../effects/starting/unusual.cases.ts'
import { before, start, turnOver } from '../../effects/starting/parts.ts'
import { takeOnRules } from '../engine/rulesUpdates.ts'
import { contextFor } from '../rules.ts'
import { arrange, play } from '../testing.ts'

const CHANGED = ['S1-7a', 'S124-7a', 'S32-7a', 'S54-7a', 'S54-9a', 'S105-7a', 'S134-7a', 'S134-8a', 'S20-8a', 'S116-7a', 'S124-10b', 'FST-9a', 'FST-10a', 'OCC-14a', 'FRT-2a', 'CDN-15a', 'FAL-3a']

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

it.each([true, false])('Time Ripple starts Brazil in age 5 where its own condition for that age isn’t met (rules version 61: %s)', (printed) => {
  // An empire with a capital in good order holds the start area: no early start, but age 5 is next to age 6.
  const flipped = play(before({ cards: [135], top: 32, blue: { areas: ['rome', 'rioGrandeDoSul'] } }), turnOver.move!(before({ cards: [135], top: 32, blue: { areas: ['rome', 'rioGrandeDoSul'] } })), 1)
  const ripple = arrange(flipped, (g) => {
    if (!printed) delete g.printedStarts
    if (g.step.kind === 'startEmpire') g.step.ripple = true
  })
  const after = play(ripple, start(135)(ripple), 1)
  expect(Object.values(after.game.empires).find((e) => e.owner === 'p1')).toMatchObject({ level: 29, startAge: 5 })
})
