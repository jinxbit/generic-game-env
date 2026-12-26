// Rules version 60 (`GameData.printedProduction` and LATE_TERRAIN, RULES.md
// AMBIG-180) in a game on older rules, and in one that moves to it. The new
// way is these cases of ../../effects/production.

import { expect, it } from 'vitest'
import { runCase } from '../../effects/kit.ts'
import { cases as building } from '../../effects/production/building.cases.ts'
import { cases as income } from '../../effects/production/income.cases.ts'
import { cases as trades } from '../../effects/production/trade.cases.ts'
import { cases as upkeep } from '../../effects/production/upkeep.cases.ts'
import { CE_MAP } from '../data/maps/ce.ts'
import { LATE_TERRAIN } from '../engine/map.ts'
import { takeOnRules } from '../engine/rulesUpdates.ts'
import { contextFor } from '../rules.ts'
import { arrange } from '../testing.ts'

const all = [...income, ...upkeep, ...building, ...trades]

for (const id of ['TER-11a', 'INC-18a', 'UPK-16a', 'ELE-12a', 'ELE-17a', 'ELE-18a', 'ELE-19a', 'ELE-20a', 'TRM-8a']) {
  const found = all.find((c) => c.id === id)!
  const older = () =>
    arrange(found.start(), (g) => {
      delete g.printedProduction
      for (const { area } of LATE_TERRAIN['ce-world']) g.map.areas.find((a) => a.id === area)!.terrain = CE_MAP.areas.find((a) => a.id === area)!.terrain
    })

  it(`${id} doesn't play out so in an older game`, () => {
    expect(runCase({ ...found, start: older }).ok).toBe(false)
  })

  it(`${id} does once the game moves to these rules`, () => {
    const start = () => {
      const state = older()
      const ctx = contextFor(state, null)
      takeOnRules(ctx, 53, 60)
      return { ...state, game: ctx.g }
    }
    expect(runCase({ ...found, start }).problems).toEqual([])
  })
}
