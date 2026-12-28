// Mistakes found by going through finished games of the computer player: money
// that lay idle because no land needed the units, a hand kept though none of
// its cards could start an empire, and empires kept long after their last glory.

import { beforeAll, describe, expect, it } from 'vitest'
import { judge } from '../ai/goals/index.ts'
import { lately, outlived } from '../ai/outlived.ts'
import { planBuilds, unwanted } from '../ai/plans.ts'
import { tuned } from '../ai/weights.ts'
import { simplestMove } from '../bots.ts'
import { ALL_CARDS } from '../data/cards/index.ts'
import { ix } from '../engine/query.ts'
import { contextFor, NEW_ROOM_OPTIONS, type GameState } from '../rules.ts'
import { arrange, newGame, play } from '../testing.ts'
import type { EmpireId, UnitId } from '../types.ts'

let building: GameState
beforeAll(() => {
  let s = newGame({ players: 3, seed: 5, playMode: 'hotseat', options: { ...NEW_ROOM_OPTIONS, maxEmpires: 1, endAfterTurn: 14 } })
  for (let i = 0; !(s.game.turn >= 6 && s.game.step.kind === 'build') && i < 4000; i++) s = play(s, simplestMove(s, 5), i)
  building = s
}, 60_000)

const turnOf = (s: GameState) => s.game.step as { player: string; empireId: EmpireId }

describe('an army beyond what its lands need', () => {
  /** The empire in its homeland and two lands beside it, with more Spears than they need, and money to spend. */
  const rich = () => {
    const { empireId: id } = turnOf(building)
    const m = ix(contextFor(building, null))
    return arrange(building, (g) => {
      const home = g.empires[id].homeland!
      const lands = [home, ...m.neighbours.get(home)!.filter((a) => m.area.get(a)!.kind === 'land')].slice(0, 3)
      g.units = {}
      for (const [a, st] of Object.entries(g.areas)) if (a !== home) Object.assign(st, { heldBy: null, city: 0, fort: false, disordered: false, temple: null, capitalOf: null })
      for (const [i, area] of lands.entries()) {
        g.areas[area].heldBy = id
        for (let k = 0; k < 4; k++) {
          const unit = `army-${i}-${k}` as UnitId
          g.units[unit] = { id: unit, empireId: id, type: 'spear', set: g.empires[id].counterSet, area, mp: 0 }
        }
      }
      g.empires[id].money = 60
    })
  }
  const builds = (army: number) => {
    const s = rich()
    const { player } = turnOf(s)
    return tuned({ army }, () => planBuilds(s, player, judge(contextFor(s, null), player)))
  }

  it('is worth its money to a rich empire, a unit in each land', () => {
    const units = (army: number) => builds(army).parts.filter((p) => p.type === 'BUILD' && p.unitType).length
    // Without it, only a ship or a stronger type than it has.
    expect(units(0)).toBeLessThanOrEqual(1)
    expect(units(0.6)).toBe(3)
  })
})

const cardOf = (name: RegExp) => ALL_CARDS.find((c) => name.test(c.empire.name))!.id

it('changes its whole hand while there is room for another empire and no card to start it', () => {
  const { player } = turnOf(building)
  const s = structuredClone(arrange(building, (g) => {
    g.players[player].hand = [/^Successor State/, /^Free State/, /^Italians/, /^Golden Horde/, /^Ottomans/, /^Castile/].map(cardOf)
  }))
  ;(s.options as { maxEmpires: number }).maxEmpires = 3
  const given = (redraw: number) => tuned({ redraw }, () => unwanted(s, player, judge(contextFor(s, null), player)))
  expect(given(1).length).toBeLessThan(6)
  expect(given(2)).toHaveLength(6)
})

describe('an empire that has had its day', () => {
  /** The empire took this much at each of the last three Harvests. */
  const after = (took: number) => {
    const { empireId: id, player } = turnOf(building)
    return arrange(building, (g) => {
      for (let i = 0; i < 3; i++) g.chronicle.push({ ...g.chronicle[0], kind: 'harvest', data: { owners: { [id]: player }, lines: took ? [{ empireId: id, glory: took }] : [] } } as never)
    })
  }

  it('is one that took nothing lately, with turns enough left for another', () => {
    const { player, empireId } = turnOf(building)
    const found = (took: number, turns: number) => outlived(contextFor(after(took), null), player, turns, true)
    expect(lately(contextFor(after(3), null), empireId)).toBe(3)
    expect(found(0, 8)?.id).toBe(empireId)
    expect(found(0, 2)).toBeNull()
    expect(found(3, 8)).toBeNull()
  })
})
