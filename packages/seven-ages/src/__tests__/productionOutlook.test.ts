// The Production summary (the tooltip on the Production action) must say what
// Production actually does: for every Production a bot game takes, the
// outlook read just before the flip equals the treasury the empire is left
// to build with — or, when short, the game asks for upkeep instead.

import { describe, expect, it } from 'vitest'
import { simplestMove } from '../bots.ts'
import { productionOutlook } from '../engine/production.ts'
import { CE_ID_BASE } from '../data/cards/ce/index.ts'
import { contextFor } from '../rules.ts'
import { newGame, play } from '../testing.ts'

describe('productionOutlook', () => {
  it('charges a Barbarian empire no upkeep (13.009): the Early Finns', () => {
    let s = newGame({ players: 2, seed: 3 })
    for (let i = 0; i < 2000 && s.status === 'active' && !Object.values(s.game.empires).some((e) => Object.values(s.game.units).some((u) => u.empireId === e.id)); i++) s = play(s, simplestMove(s, 3), i)
    const e = Object.values(s.game.empires).find((x) => Object.values(s.game.units).some((u) => u.empireId === x.id))!
    const before = productionOutlook(contextFor(s, null), e)
    expect(before.maintenance).toBeGreaterThan(0)
    s = structuredClone(s)
    s.game.empires[e.id].cardId = CE_ID_BASE + 94
    expect(s.game.barbarianIcons).toBe(true)
    const finns = productionOutlook(contextFor(s, null), s.game.empires[e.id])
    expect(finns.units).toBeGreaterThan(0)
    expect(finns.maintenance).toBe(0)
    // A game started under rules version 2 played them as non-Barbarians, paying upkeep: it replays that way.
    delete s.game.barbarianIcons
    expect(productionOutlook(contextFor(s, null), s.game.empires[e.id]).maintenance).toBe(before.maintenance)
  })

  for (const options of [{ endAfterTurn: 4 }, { endAfterTurn: 4, artefactEffects: true }]) {
    it(`matches the treasury Production leaves (${options.artefactEffects ? 'artefact effects' : 'core rules'})`, () => {
      let s = newGame({ players: 3, seed: 4, options })
      let checked = 0
      for (let i = 0; i < 3000 && s.status === 'active'; i++) {
        const a = simplestMove(s, 4)
        const step = s.game.step
        if (step.kind === 'flip' && step.action === 'production' && a.type === 'FLIP' && !a.forumPass) {
          const m = s.game.markers.find((x) => x.id === a.markerId)!
          const e = m.empireId ? s.game.empires[m.empireId] : null
          if (e && (m.face === 'production' || a.as === 'production')) {
            const o = productionOutlook(contextFor(s, null), e)
            expect(o.remaining).toBe(o.money + o.income.total - o.tithes.length - o.maintenance)
            const next = play(s, a, i)
            const after = next.game.step
            // No pre-action power in between (those can change the treasury).
            if (after.kind === 'build' && after.empireId === e.id) {
              expect(next.game.empires[e.id].money).toBe(o.remaining)
              checked++
            } else if (after.kind === 'maintain' && after.empireId === e.id) {
              expect(o.remaining).toBeLessThan(0)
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
