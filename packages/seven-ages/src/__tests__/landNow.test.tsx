// Land by its holder's age (../view/landNow.ts; Lior, 26 Dec 2026): forest
// turned fertile and grain or oil not in use yet, on the maps and in the
// area's details, in step with what Production pays.

import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { GRAIN_INCOME, OIL_INCOME, terrainRow } from '../data/terrain.ts'
import { firstLevelOf } from '../data/progress.ts'
import { areaIncome } from '../engine/production.ts'
import { contextFor } from '../rules.ts'
import { newGame, play } from '../testing.ts'
import { simplestMove } from '../bots.ts'
import type { MapArea } from '../types.ts'
import { MapSvg, TERRAIN_FILL } from '../view/Board.tsx'
import { GridMap } from '../view/grid/GridMap.tsx'
import { DEFAULT_LAYERS } from '../view/MapPieces.tsx'
import { resourceAsleep, terrainNow, turnedFrom } from '../view/landNow.ts'

afterEach(cleanup)

function world() {
  let s = newGame({ players: 2, options: { map: 'ce', cardSets: ['ce'] } })
  for (let i = 0; i < 300 && !Object.keys(s.game.empires).length; i++) s = play(s, simplestMove(s, 1), i)
  const g = structuredClone(s.game)
  const e = Object.values(g.empires)[0]
  const find = (ok: (a: MapArea) => boolean) => g.map.areas.find((a) => a.kind === 'land' && !g.areas[a.id].heldBy && ok(a))!
  const hold = (a: MapArea, age: number) => {
    g.areas[a.id].heldBy = e.id
    e.level = firstLevelOf(age)
  }
  return { s, g, e, find, hold }
}

describe('land by its holder’s age', () => {
  it('forest counts as fertile from age 6', () => {
    const { g, find, hold } = world()
    const forest = find((a) => a.terrain === 'forest' && !a.resources?.length)
    expect(turnedFrom(g, forest)).toBeNull()
    hold(forest, 5)
    expect(turnedFrom(g, forest)).toBeNull()
    hold(forest, 6)
    expect(turnedFrom(g, forest)).toBe('forest')
    expect(terrainNow(g, forest)).toBe('fertile')
  })

  it('grain and oil sleep in exactly the ages Production leaves them out', () => {
    const { s, g, e, find, hold } = world()
    const cases = [
      ['grain', GRAIN_INCOME, find((a) => Boolean(a.resources?.includes('grain')) && a.terrain === 'fertile')],
      ['grain', GRAIN_INCOME, find((a) => Boolean(a.resources?.includes('grain')) && a.terrain !== 'fertile')],
      ['oil', OIL_INCOME, find((a) => Boolean(a.resources?.includes('oil')) && !a.resources?.includes('grain'))],
    ] as const
    for (const [resource, pays, area] of cases) {
      expect(resourceAsleep(g, area, resource)).toBeNull()
      for (let age = 1; age <= 7; age++) {
        hold(area, age)
        const income = areaIncome(contextFor({ ...s, game: g }, null), e, area.id)
        const extra = income - terrainRow(area.terrain!, age).income
        expect(`${area.name} ${age}: ${resourceAsleep(g, area, resource) === null}`).toBe(`${area.name} ${age}: ${extra >= pays}`)
      }
    }
  })

  it('both maps stripe turned forest and strike out sleeping oil', () => {
    const { g, find, hold } = world()
    const forest = find((a) => a.terrain === 'forest' && !a.resources?.length)
    const oil = find((a) => Boolean(a.resources?.includes('oil')))
    for (const Drawn of [MapSvg, GridMap]) {
      g.areas[oil.id].heldBy = null
      hold(forest, 6)
      const open = () => render(<Drawn map={g.map} game={g} layers={DEFAULT_LAYERS} />).container
      let c = open()
      const stripes = c.querySelector('pattern[id="turned-forest-fertile"]')!
      expect(stripes.querySelector('rect')?.getAttribute('fill')).toBe(TERRAIN_FILL.fertile)
      expect(c.querySelector('[fill="url(#turned-forest-fertile)"]')).toBeTruthy()
      const awake = c.querySelectorAll('[data-mark="oil"][data-asleep]').length
      cleanup()
      hold(oil, 6)
      c = open()
      // The grid draws the world more than once, side by side.
      expect(c.querySelectorAll('[data-mark="oil"][data-asleep]').length).toBeGreaterThan(awake)
      cleanup()
    }
  })
})
