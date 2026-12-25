// Canals and the land between their seas (RULES.md AMBIG-51, rules version
// 41, and 42 for ships already there): a ship in Egypt stays on the coast it
// came from until a Great Canal opens Suez, and the same at Panama.

import { describe, expect, it } from 'vitest'
import { CASES, buildCase } from '../../ux/playtestCases.ts'
import { retreatOptions } from '../engine/conflict.ts'
import { contextFor } from '../rules.ts'
import { takeOnRules } from '../engine/rulesUpdates.ts'
import { arrange, play, rejection } from '../testing.ts'
import type { GameAction, GameData, Unit } from '../types.ts'
import { destinations } from '../view/movePlanner.ts'

function fleet(at: string, edit: (g: GameData, empireId: string) => void = () => {}, type = 'shipOfTheLine') {
  const s0 = buildCase(CASES.find((c) => c.id === 'F4')!).genesis
  const st = s0.game.step
  if (st.kind !== 'move') throw new Error('F4 doesn’t start in a Manoeuvre')
  const me = st.player
  const proto = Object.values(s0.game.units).find((u) => u.empireId === st.empireId)!
  const s = arrange(s0, (g) => {
    g.shipsKeepCoast = true
    for (const id of ['s1', 's2']) {
      const u: Unit = { ...proto, id, type, area: at, mp: 0 }
      delete u.aboard
      delete u.landed
      g.units[id] = u
    }
    edit(g, st.empireId)
  })
  const go = (...path: string[]) => ({ type: 'MOVE', playerId: me, unitIds: ['s1'], leaderIds: [], path }) as GameAction
  return { s, me, go, empireId: st.empireId }
}
const openCanal = (canal: string, area: string) => (g: GameData, e: string) => {
  g.empires[e].level = 30
  g.canals.push({ canal, area, empireId: e })
}
/** As on a later turn: every unit may move again, and a garrison stands where the ship is. */
const rested = (s: ReturnType<typeof fleet>['s']) =>
  arrange(s, (g) => {
    for (const u of Object.values(g.units)) u.mp = 0
    const { coast: _, ...ship } = g.units.s1
    g.units[`guard-${ship.area}`] = { ...ship, id: `guard-${ship.area}` }
  })

describe('ships at a closed canal (AMBIG-51)', () => {
  it('don’t cross Egypt, in one move, in two, or a turn later', () => {
    const { s, go } = fleet('easternMediterranean')
    expect(rejection(s, go('egypt', 'redSea'))).toMatch(/Suez canal is closed/)
    const inEgypt = play(s, go('egypt'))
    expect(inEgypt.game.units.s1.coast).toEqual({ area: 'egypt', sea: 'easternMediterranean' })
    expect(rejection(inEgypt, go('redSea'))).toMatch(/Suez canal is closed/)
    expect(rejection(rested(inEgypt), go('redSea'))).toMatch(/Suez canal is closed/)
    const back = play(rested(inEgypt), go('easternMediterranean'))
    expect(back.game.units.s1.coast).toBeUndefined()
  })

  it('don’t get round it by hugging the coast to Palestine', () => {
    const { s, go } = fleet('easternMediterranean')
    const there = play(rested(play(s, go('egypt'))), go('palestine'))
    expect(there.game.units.s1.coast).toEqual({ area: 'palestine', sea: 'easternMediterranean' })
    expect(rejection(rested(there), go('redSea'))).toMatch(/Suez canal is closed/)
  })

  it('aren’t offered the way by the planner', () => {
    const { s, me } = fleet('easternMediterranean')
    const to = destinations(s, s.game, me, ['s1'], [])
    expect(to.has('egypt')).toBe(true)
    expect(to.has('redSea')).toBe(false)
  })

  it('don’t retreat across it either', () => {
    const { s, go } = fleet('easternMediterranean')
    const inEgypt = arrange(play(s, go('egypt')), (g) => {
      for (const a of ['redSea', 'easternMediterranean']) g.areas[a].heldBy = g.units.s1.empireId
    })
    const options = retreatOptions(contextFor(inEgypt, null), 'egypt', inEgypt.game.units.s1)
    expect(options).toContain('easternMediterranean')
    expect(options).not.toContain('redSea')
  })

  it('don’t cross at Panama, nor beside it through Yucatan', () => {
    const { s, go } = fleet('carribean')
    expect(rejection(s, go('centralAmerica', 'gulfOfPanama'))).toMatch(/Panama canal is closed/)
    expect(rejection(rested(play(s, go('gulfOfMexico'))), go('yucatan', 'gulfOfPanama'))).toMatch(/Panama canal doesn’t run there/)
    // The Gulf of Mexico and the Caribbean are one side.
    expect(play(rested(play(s, go('centralAmerica'))), go('gulfOfMexico')).game.units.s1.area).toBe('gulfOfMexico')
  })
})

describe('ships that may cross', () => {
  it('sail through once the Great Canal is there, directly or by way of Egypt', () => {
    const { s, go } = fleet('easternMediterranean', openCanal('suez', 'egypt'))
    expect(play(s, go('redSea')).game.units.s1.area).toBe('redSea')
    expect(play(rested(play(s, go('egypt'))), go('redSea')).game.units.s1.area).toBe('redSea')
  })

  it('leave on either side when they were built there', () => {
    const { s, go } = fleet('egypt')
    expect(play(s, go('redSea')).game.units.s1.area).toBe('redSea')
    expect(play(s, go('easternMediterranean')).game.units.s1.area).toBe('easternMediterranean')
  })

  it('pass Schleswig from the Baltic to the North Sea: Kiel is open water', () => {
    const { s, go } = fleet('balticSea')
    expect(play(rested(play(s, go('schleswig'))), go('northSea')).game.units.s1.area).toBe('northSea')
  })

  it('keep the coast they came from when a running game takes on the rule', () => {
    const { s, go } = fleet('sicily', (g) => delete g.shipsKeepCoast)
    const before = play(s, go('centralMediterranean', 'easternMediterranean', 'egypt'))
    const updated = arrange(before, (g) => {
      const { coast: _, ...u } = g.units.s1
      g.units.built = { ...u, id: 'built' }
      takeOnRules({ ...contextFor(before, null), g }, 40, 42)
    })
    expect(updated.game.units.s1.coast).toEqual({ area: 'egypt', sea: 'easternMediterranean' })
    expect(rejection(rested(updated), go('redSea'))).toMatch(/Suez canal is closed/)
    // No move brought this one there: it still picks its side.
    expect(updated.game.units.built.coast).toBeUndefined()
    // A game that had already moved to version 41.
    const from41 = arrange(before, (g) => {
      g.shipsKeepCoast = true
      takeOnRules({ ...contextFor(before, null), g }, 41, 42)
    })
    expect(from41.game.units.s1.coast).toEqual({ area: 'egypt', sea: 'easternMediterranean' })
    // By way of Palestine, between the same two seas.
    const hopped = play(rested(before), go('palestine'))
    const after = arrange(hopped, (g) => takeOnRules({ ...contextFor(hopped, null), g }, 40, 42))
    expect(after.game.units.s1.coast).toEqual({ area: 'palestine', sea: 'easternMediterranean' })
  })

  it('still cross in a game on older rules', () => {
    const { s, go } = fleet('easternMediterranean', (g) => delete g.shipsKeepCoast)
    const inEgypt = play(s, go('egypt'))
    expect(inEgypt.game.units.s1.coast).toBeUndefined()
    expect(play(rested(inEgypt), go('redSea')).game.units.s1.area).toBe('redSea')
  })
})
