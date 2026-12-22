// The Range map mode counts every area in one go (areasInRange, ../engine/query.ts);
// it must agree with the check the rules make for one target at a time. So must
// the empires within Range (empiresInRange) and the areas an empire controls (areasOf).

import { expect, it } from 'vitest'
import { simplestMove } from '../bots.ts'
import { areasInRange, areasOf, controller, empiresInRange, inRangeOfAreas, inRangeOfEmpire } from '../engine/query.ts'
import { contextFor } from '../rules.ts'
import { newGame, play } from '../testing.ts'

it('finds the areas each range check would, for every empire as a game goes on', { timeout: 60_000 }, () => {
  let s = newGame({ players: 3, seed: 5, options: { endAfterTurn: 9, artefactEffects: true, map: 'ce', cardSets: ['ce'] } })
  let checked = 0
  let turn = 0
  for (let i = 0; i < 4000 && s.status === 'active'; i++) {
    s = play(s, simplestMove(s, 5), i)
    if (s.game.turn === turn || s.game.step.kind !== 'flip') continue
    turn = s.game.turn
    const ctx = contextFor(s, null)
    for (const e of Object.values(ctx.g.empires)) {
      const within = areasInRange(ctx, e)
      expect([...within].sort(), `${e.name}, turn ${turn}`).toEqual(ctx.g.map.areas.map((a) => a.id).filter((a) => inRangeOfAreas(ctx, e, [a])).sort())
      const others = Object.values(ctx.g.empires).filter((o) => o.id !== e.id)
      expect(empiresInRange(ctx, e, others)).toEqual(others.filter((o) => inRangeOfEmpire(ctx, e, o.id)))
      expect(areasOf(ctx, e.id)).toEqual(ctx.g.map.areas.map((a) => a.id).filter((a) => controller(ctx, a) === e.id))
      checked++
    }
  }
  expect(checked).toBeGreaterThan(10)
})
