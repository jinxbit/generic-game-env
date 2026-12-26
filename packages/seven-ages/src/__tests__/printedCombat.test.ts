// Rules version 54 (`GameData.printedCombat`, RULES.md AMBIG-63) in a game on
// older rules, and in one that moves to it: one case of ../../effects/combat
// for each thing it changed.

import { expect, it } from 'vitest'
import { cases as after } from '../../effects/combat/after.cases.ts'
import { cases as defence } from '../../effects/combat/defence.cases.ts'
import { cases as options } from '../../effects/combat/options.cases.ts'
import { cases as rounds } from '../../effects/combat/rounds.cases.ts'
import { runCase } from '../../effects/kit.ts'
import { previewConflict } from '../engine/conflict.ts'
import { takeOnRules } from '../engine/rulesUpdates.ts'
import { contextFor } from '../rules.ts'
import { arrange, play } from '../testing.ts'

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

it('the preview of a battle to come counts a river and an arrow both', () => {
  const found = defence.find((c) => c.id === 'DFN-11b')!
  const { frames } = runCase(found)
  // Both armies have moved; the movement isn't over yet.
  const moving = frames[3].state
  expect(moving.game.step.kind).toBe('move')
  const ctx = contextFor(moving, null)
  expect(previewConflict(ctx, 'thracia', 'p1')!.defender.detail.modifiers).toContainEqual({ label: 'river or crossing', value: 2 })
})

it('Sauve Qui Peut! saves a quick conflict’s loser from the pursuit, not from what it owes the reserves', () => {
  const found = options.find((c) => c.id === 'QUI-9a')!
  const before = runCase({ ...found, script: found.script.slice(0, -1) }).frames.at(-1)!.state
  const withCard = arrange(before, (g) => {
    if (g.step.kind === 'conflicts') g.step.conflict!.cards = [{ effect: 'sauveQuiPeut', side: 'defender' }] as never
  })
  const units = (s: typeof before) => Object.values(s.game.units).filter((u) => u.empireId === 'blue').length
  const done = play(withCard, found.script.at(-1)!.move!(withCard), 1)
  // Its Spear in the battle, and one Chariot for the two reserves.
  expect(units(before) - units(done)).toBe(2)
})
