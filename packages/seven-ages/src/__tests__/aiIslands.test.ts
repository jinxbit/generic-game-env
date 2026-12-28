// An empire that can only leave over the sea is stuck once its one ship is lost:
// the Minoans of the computer player's own games started with a single Galley,
// lost it to a hurricane and then sat on Crete for ten turns
// (ai/evaluate.ts, WEIGHTS.spareShip).

import { beforeAll, describe, expect, it } from 'vitest'
import { Evaluator } from '../ai/evaluate.ts'
import { tuned } from '../ai/weights.ts'
import { simplestMove } from '../bots.ts'
import { contextFor, NEW_ROOM_OPTIONS, type GameState } from '../rules.ts'
import { arrange, newGame, play } from '../testing.ts'
import type { AreaId, UnitId } from '../types.ts'

let midGame: GameState
beforeAll(() => {
  let s = newGame({ players: 3, seed: 5, playMode: 'hotseat', options: { ...NEW_ROOM_OPTIONS, endAfterTurn: 14 } })
  for (let i = 0; !(s.game.turn >= 6 && s.game.step.kind === 'build') && i < 4000; i++) s = play(s, simplestMove(s, 5), i)
  midGame = s
}, 60_000)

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
  const worth = (spareShip: number) => tuned({ spareShip }, () => new Evaluator(contextFor(s, null), me).value(contextFor(s, null)))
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
