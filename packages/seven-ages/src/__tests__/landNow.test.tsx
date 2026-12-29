// Land by the acting empire's age (../view/landNow.ts; Lior, 26 Dec 2026): forest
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
import { landMarks } from '../view/landMarks.tsx'
import { forestViews, resourceAsleep, resourceIdle, terrainNow, turnedFrom } from '../view/landNow.ts'

afterEach(cleanup)

function world() {
  let s = newGame({ players: 2, options: { map: 'ce', cardSets: ['ce'] } })
  for (let i = 0; i < 300 && !Object.keys(s.game.empires).length; i++) s = play(s, simplestMove(s, 1), i)
  const g = structuredClone(s.game)
  g.step = { kind: 'gameOver' }
  const e = Object.values(g.empires)[0]
  const find = (ok: (a: MapArea) => boolean) => g.map.areas.find((a) => a.kind === 'land' && !g.areas[a.id].heldBy && ok(a))!
  const hold = (a: MapArea, age: number) => {
    g.areas[a.id].heldBy = e.id
    e.level = firstLevelOf(age)
  }
  return { s, g, e, find, hold }
}

describe('land through the eyes of the empire acting', () => {
  it('with nobody acting, a forest goes by its holder: fertile from age 6', () => {
    const { g, find, hold } = world()
    const forest = find((a) => a.terrain === 'forest' && !a.resources?.length)
    expect(turnedFrom(g, forest)).toBeNull()
    hold(forest, 5)
    expect(turnedFrom(g, forest)).toBeNull()
    hold(forest, 6)
    expect(turnedFrom(g, forest)).toBe('forest')
    expect(terrainNow(g, forest)).toBe('fertile')
  })

  it('goes by the empire acting, whoever holds the area', () => {
    const { g, e, find } = world()
    const forest = find((a) => a.terrain === 'forest')
    const oil = find((a) => Boolean(a.resources?.includes('oil')))
    const early = { ...e, id: 'early', level: 1 }
    g.empires[early.id] = early
    e.level = firstLevelOf(7)
    for (const heldBy of [null, 'kingdom', e.id, early.id]) {
      g.areas[forest.id].heldBy = heldBy
      g.areas[oil.id].heldBy = heldBy
      g.step = { kind: 'maintain', marker: 'x', player: e.owner, empireId: e.id }
      expect(turnedFrom(g, forest)).toBe('forest')
      expect(resourceAsleep(g, oil, 'oil')).toBeNull()
      g.step = { ...g.step, empireId: early.id }
      expect(turnedFrom(g, forest)).toBeNull()
      expect(resourceAsleep(g, oil, 'oil')).toMatch(/until age 7/)
    }
  })

  it('tells the four states of a forest: what it is to the empire acting, and to its holder', () => {
    const { g, e, find } = world()
    const forest = find((a) => a.terrain === 'forest')
    const holder = { ...e, id: 'holder', name: 'Holders' }
    g.empires[holder.id] = holder
    g.areas[forest.id].heldBy = holder.id
    g.step = { kind: 'maintain', marker: 'x', player: e.owner, empireId: e.id }
    for (const [acting, holding, mark] of [[5, 5, null], [6, 6, null], [6, 5, 'heldForest'], [5, 6, 'heldFertile']] as const) {
      e.level = firstLevelOf(acting)
      holder.level = firstLevelOf(holding)
      expect(turnedFrom(g, forest)).toBe(acting >= 6 ? 'forest' : null)
      expect(landMarks(g, forest, DEFAULT_LAYERS).find((m) => m.startsWith('held')) ?? null).toBe(mark)
      expect(forestViews(g, forest).map((v) => [v.terrain, v.empires.length])).toEqual(mark ? [[acting >= 6 ? 'fertile' : 'forest', 1], [holding >= 6 ? 'fertile' : 'forest', 1]] : [[acting >= 6 ? 'fertile' : 'forest', 2]])
    }
    const [mine, theirs] = forestViews(g, forest)
    expect(mine.effects).toBe('land income $2; +1 when defending; cavalry, ships and aircraft at −1 front and support')
    expect(theirs.effects).toBe('land income $3; no bonus when defending; cavalry, ships and aircraft at full strength')
    // Land the empire acting holds itself, or no empire does, has one view.
    for (const heldBy of [e.id, 'kingdom', null]) {
      g.areas[forest.id].heldBy = heldBy
      expect(forestViews(g, forest)).toHaveLength(1)
    }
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

  it('unused oil can be left off the map: no use to the empire acting nor the holder, or to nobody (Lior, 29 Dec 2026)', () => {
    const { g, e, find } = world()
    const oil = find((a) => Boolean(a.resources?.includes('oil')))
    const rival = { ...e, id: 'rival' }
    g.empires = { [e.id]: e, [rival.id]: rival }
    const shown = (idleResources: boolean) => landMarks(g, oil, { ...DEFAULT_LAYERS, idleResources }).includes('oil')
    for (const [acting, other, heldBy, seen] of [
      [6, 6, null, false],
      [7, 6, null, true],
      [6, 7, null, false],
      [6, 7, 'rival', true],
      [7, 6, 'rival', true],
      [6, 7, 'kingdom', false],
    ] as const) {
      e.level = firstLevelOf(acting)
      rival.level = firstLevelOf(other)
      g.areas[oil.id].heldBy = heldBy
      g.step = { kind: 'maintain', marker: 'x', player: e.owner, empireId: e.id }
      expect([acting, other, heldBy, shown(false), shown(true)]).toEqual([acting, other, heldBy, seen, true])
    }
    // Nobody acting, land nobody holds: any empire of age 7 brings it back.
    g.areas[oil.id].heldBy = null
    g.step = { kind: 'gameOver' }
    expect(shown(false)).toBe(true)
    rival.level = firstLevelOf(6)
    e.level = firstLevelOf(6)
    expect(shown(false)).toBe(false)
    g.empires = {}
    expect(resourceIdle(g, oil, 'oil')).toBe(true)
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
