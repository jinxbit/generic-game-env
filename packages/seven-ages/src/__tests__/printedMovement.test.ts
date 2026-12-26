// Rules version 58 (`GameData.printedMovement`, RULES.md AMBIG-140) in a game
// on older rules, and in one that moves to it: one case of
// ../../effects/movement for each thing it changed.

import { expect, it } from 'vitest'
import { cases as passing } from '../../effects/movement/passing.cases.ts'
import { cases as seas } from '../../effects/movement/seas.cases.ts'
import { cases as ways } from '../../effects/movement/ways.cases.ts'
import { runCase } from '../../effects/kit.ts'
import { LATE_ARROWS } from '../engine/map.ts'
import { takeOnRules } from '../engine/rulesUpdates.ts'
import { contextFor } from '../rules.ts'
import { arrange } from '../testing.ts'
import type { GameData } from '../types.ts'


const CHANGED = [
  'LEV-2a', 'LEV-5a', 'VAC-1a', 'VAC-6a', 'LDM-2a', 'LDM-3a', 'EXP-2a', 'STG-1a',
  'CAR-4a', 'CAR-4b', 'CAR-8a', 'CAR-10a', 'CAR-11b', 'COA-3a', 'COA-3b', 'COA-3c', 'CNL-3a', 'CNL-4a',
  'AIR-1a', 'AIR-2a', 'AIR-8a', 'PAS-2a', 'PAS-4a', 'PAS-5a', 'FLT-4a', 'FLT-5a', 'FLT-6a',
  'ARW-7a', 'ARW-8a', 'ARW-9a', 'ARW-10a',
]

/** The position as a game on older rules has it: without the flag, and with the crossings that had no sea. */
function before(g: GameData): void {
  delete g.printedMovement
  const late = (LATE_ARROWS[g.map.id] ?? []).filter((x) => x.since === 58)
  g.map = { ...g.map, borders: g.map.borders.map((b) => (late.some((x) => [x.a, x.b].sort().join() === [b.a, b.b].sort().join()) ? { ...b, arrow: { seas: [] } } : b)) }
}

for (const id of CHANGED) {
  const found = [...passing, ...seas, ...ways].find((c) => c.id === id)!
  const older = () => arrange(found.start(), before)

  it(`${id} doesn't play out so in an older game`, () => {
    expect(runCase({ ...found, start: older }).ok).toBe(false)
  })

  it(`${id} does once the game moves to these rules`, () => {
    const start = () => {
      const state = older()
      const ctx = contextFor(state, null)
      takeOnRules(ctx, 57, 58)
      return { ...state, game: ctx.g }
    }
    expect(runCase({ ...found, start }).problems).toEqual([])
  })
}
