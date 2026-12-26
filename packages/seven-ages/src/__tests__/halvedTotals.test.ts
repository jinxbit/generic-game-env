// Rules version 52 (`GameData.halvedTotals`, RULES.md AMBIG-61): a Production
// at half cost halves the total. A game on older rules goes on halving, and
// rounding, each unit's price. The new way is WAR-3a in ../../effects/artefacts.

import { expect, it } from 'vitest'
import { build, flip, world } from '../../effects/kit.ts'
import { takeOnRules } from '../engine/rulesUpdates.ts'
import { contextFor } from '../rules.ts'
import { arrange, play } from '../testing.ts'

const older = () => arrange(world({ red: { areas: ['rome'], level: 44, money: 40 }, blue: { areas: ['greece'], age: 7, has: ['worldWar'] }, markers: [['red', 'production']] }), (g) => void delete g.halvedTotals)
const twoFighters = (state: ReturnType<typeof older>) => {
  const building = play(state, flip('red', 'production')(state))
  return building.game.empires.red.money - play(building, build('red', 'fighter', 'rome', 2)(building)).game.empires.red.money
}

it('an older game halves each unit’s price', () => {
  expect(twoFighters(older())).toBe(8)
})

it('a running game halves the total once it moves to these rules', () => {
  const state = older()
  const ctx = contextFor(state, null)
  takeOnRules(ctx, 51, 52)
  expect(twoFighters({ ...state, game: ctx.g })).toBe(7)
})
