// What the Production card forecasts an empire could build (productionBuilds)
// must be what the build step then offers: for every Production a bot game
// takes, the types forecast just before the flip are exactly those buildCheck
// lets into some area of the empire once building starts, at the same
// cheapest cost, and a fort is forecast exactly when one could go somewhere.

import { describe, expect, it } from 'vitest'
import { simplestMove } from '../bots.ts'
import { buildCheck, fortCheck, productionBuilds } from '../engine/production.ts'
import { areasOf, UNIT_TYPE } from '../engine/query.ts'
import { contextFor } from '../rules.ts'
import { newGame, play } from '../testing.ts'

describe('productionBuilds', () => {
  for (const options of [{ endAfterTurn: 4 }, { endAfterTurn: 4, artefactEffects: true }]) {
    it(`forecasts what the build step offers (${options.artefactEffects ? 'artefact effects' : 'core rules'})`, () => {
      let s = newGame({ players: 3, seed: 4, options })
      let checked = 0
      for (let i = 0; i < 3000 && s.status === 'active'; i++) {
        const a = simplestMove(s, 4)
        const step = s.game.step
        if (step.kind === 'flip' && step.action === 'production' && a.type === 'FLIP' && !a.forumPass) {
          const m = s.game.markers.find((x) => x.id === a.markerId)!
          const e = m.empireId ? s.game.empires[m.empireId] : null
          if (e && (m.face === 'production' || a.as === 'production')) {
            const forecast = productionBuilds(contextFor(s, null), e)
            const next = play(s, a, i)
            if (next.game.step.kind === 'build' && next.game.step.empireId === e.id) {
              const ctx = contextFor(next, null)
              const own = areasOf(ctx, e.id)
              const offered = Object.values(UNIT_TYPE)
                .map((type) => ({ id: type.id, costs: own.map((area) => buildCheck(ctx, type.id, area)).filter((c) => !c.never).map((c) => c.cost!) }))
                .filter((x) => x.costs.length)
              expect(forecast.filter((b) => b.id !== 'fort').map((b) => [b.id, b.cost])).toEqual(offered.map((x) => [x.id, Math.min(...x.costs)]))
              const fortSomewhere = own.some((area) => !fortCheck(ctx, area).never)
              expect(forecast.some((b) => b.id === 'fort')).toBe(fortSomewhere)
              checked++
            }
            s = next
            continue
          }
        }
        s = play(s, a, i)
      }
      expect(checked).toBeGreaterThan(2)
    })
  }
})
