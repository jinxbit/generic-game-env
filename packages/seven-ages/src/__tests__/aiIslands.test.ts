// An empire that can only leave over the sea is stuck once its one ship is lost:
// the Minoans of the computer player's own games started with a single Galley,
// lost it to a hurricane and then sat on Crete for ten turns
// (ai/evaluate.ts, WEIGHTS.spareShip).

import { beforeAll, describe, expect, it } from 'vitest'
import { Evaluator } from '../ai/evaluate.ts'
import { planMoves } from '../ai/plans.ts'
import { tuned } from '../ai/weights.ts'
import { simplestMove } from '../bots.ts'
import { contextFor, NEW_ROOM_OPTIONS, type GameState } from '../rules.ts'
import { arrange, newGame, play } from '../testing.ts'
import type { AreaId, EmpireId, UnitId } from '../types.ts'

let midGame: GameState
beforeAll(() => {
  let s = newGame({ players: 3, seed: 5, playMode: 'hotseat', options: { ...NEW_ROOM_OPTIONS, endAfterTurn: 14 } })
  for (let i = 0; !(s.game.turn >= 6 && s.game.step.kind === 'build') && i < 4000; i++) s = play(s, simplestMove(s, 5), i)
  midGame = s
}, 60_000)

// These empires have next to nothing on the board, so they would count as done for (aiFuture.test.ts): switched off here, as it is not what is tested.

/** What the rule adds for an empire with a Spear and so many Galleys in one area. */
function added(area: AreaId, galleys: number): number {
  const step = midGame.game.step
  if (step.kind !== 'build') throw new Error('no Production reached')
  const { player: me, empireId } = step
  const s = arrange(midGame, (g) => {
    g.units = {}
    g.leaders = {}
    for (const st of Object.values(g.areas)) Object.assign(st, { heldBy: null, capitalOf: null })
    const all = ['spear', ...Array<string>(galleys).fill('galley')]
    all.forEach((type, i) => {
      const id = `x${i}` as UnitId
      g.units[id] = { id, empireId, type, set: g.empires[empireId].counterSet, area, mp: 0 }
    })
    g.areas[area].heldBy = empireId
  })
  const worth = (spareShip: number) => tuned({ spareShip, doneFor: 0 }, () => new Evaluator(contextFor(s, null), me).value(contextFor(s, null)))
  return worth(2) - worth(0)
}

describe('ships of an island empire', () => {
  it('count for more up to the second', () => {
    expect(added('crete', 0)).toBe(0)
    expect(added('crete', 1)).toBeGreaterThan(0)
    expect(added('crete', 2)).toBeCloseTo(2 * added('crete', 1))
    expect(added('crete', 3)).toBeCloseTo(added('crete', 2))
  })

  it('count as before where it can march', () => {
    expect(added('mesopotamia', 2)).toBe(0)
  })
})

describe('an army on an island', () => {
  /** A Manoeuvre of an empire with only these units, all in Ireland, and a rival's single Spear in Wales. */
  const plan = (types: string[], ferry: number) => {
    const { player: me, empireId } = midGame.game.step as { player: string; empireId: EmpireId }
    const rival = Object.values(midGame.game.empires).find((e) => e.owner !== me)!
    const s = arrange(midGame, (g) => {
      g.units = {}
      g.leaders = {}
      for (const st of Object.values(g.areas)) Object.assign(st, { heldBy: null, city: 0, capitalOf: null, artefacts: [], disordered: false, temple: null, fort: false })
      const put = (id: string, type: string, owner: EmpireId, area: AreaId) => {
        g.units[id as UnitId] = { id: id as UnitId, empireId: owner, type, set: g.empires[owner].counterSet, area, mp: 0 }
        g.areas[area].heldBy = owner
      }
      types.forEach((type, i) => put(`x${i}`, type, empireId, 'ireland'))
      put('foe', 'spear', rival.id, 'wales')
      Object.assign(g.areas.wales, { city: 3, capitalOf: rival.id })
      g.step = { kind: 'move', marker: (g.step as { marker: string }).marker, player: me, empireId, pass: 1, strategistOnly: false, specialLeft: 0, startControl: ['ireland'], invaded: [], crossed: [], censured: false }
    })
    const { moves } = tuned({ ferry, city: 4, doneFor: 0 }, () => planMoves(s, me, new Evaluator(contextFor(s, null), me)))
    return moves.filter((m) => m.path[m.path.length - 1] === 'wales').flatMap((m) => m.unitIds.map((id) => s.game.units[id].type)).sort()
  }
  const army = ['spear', 'spear', 'spear', 'spear']

  it('crosses the sea with its ships, one unit in each', () => {
    expect(plan([...army, 'galley', 'galley', 'galley'], 1)).toEqual(['galley', 'galley', 'galley', 'spear', 'spear', 'spear'])
  })

  it('stayed at home before, whatever its ships did', () => {
    expect(plan([...army, 'galley', 'galley', 'galley'], 0)).not.toContain('spear')
  })

  it('stays without a ship', () => {
    expect(plan(army, 1)).toEqual([])
  })
})
