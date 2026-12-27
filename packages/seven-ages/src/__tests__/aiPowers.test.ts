// What an empire may do right before it acts (engine/powers.ts), as the
// computer player uses it, and that its actions still count for it then.

import { beforeAll, expect, it } from 'vitest'
import { chooseMove, explain } from '../ai/player.ts'
import { simplestMove } from '../bots.ts'
import { ix, landAreasOf, unitsOf } from '../engine/query.ts'
import { contextFor, NEW_ROOM_OPTIONS, pendingOf, type GameState } from '../rules.ts'
import { arrange, newGame, play } from '../testing.ts'

let midGame: GameState
beforeAll(() => {
  let s = newGame({ players: 3, seed: 5, playMode: 'hotseat', options: { ...NEW_ROOM_OPTIONS, endAfterTurn: 14 } })
  for (let i = 0; !(s.game.turn >= 6 && s.game.step.kind === 'markers' && !s.game.window) && i < 4000; i++) s = play(s, simplestMove(s, i))
  midGame = s
}, 60_000)

/** A player about to place markers, whose first empire is Christian and has a neutral area beside a stack of its own. */
function christian() {
  const ctx = contextFor(midGame, null)
  const land = (a: string) => ix(ctx).area.get(a)!.kind === 'land'
  for (const me of pendingOf(midGame.game)) {
    for (const e of Object.values(midGame.game.empires).filter((x) => x.owner === me)) {
      const units = unitsOf(ctx, e.id)
      const from = landAreasOf(ctx, e.id).find((a) => (ix(ctx).neighbours.get(a) ?? []).some(land))
      if (!units.length || !from) continue
      const to = ix(ctx).neighbours.get(from)!.find(land)!
      const s = arrange(midGame, (g) => {
        for (const u of Object.values(g.units)) if (u.area === to) delete g.units[u.id]
        for (const l of Object.values(g.leaders)) if (l.area === to) delete g.leaders[l.id]
        Object.assign(g.areas[to], { heldBy: null, city: 0, disordered: false, temple: null, capitalOf: null, artefacts: [] })
        for (let i = 0; i < 4; i++) g.units[`x${i}`] = { id: `x${i}`, empireId: e.id, type: 'sword', set: e.counterSet, area: from, mp: 0 }
        g.empires[e.id].cardArtefacts = ['christianity']
      })
      return { s, me, id: e.id }
    }
  }
  throw new Error('no empire to baptise')
}

it('still sees what its actions bring when it may do something before them', () => {
  const { s, me, id } = christian()
  const choice = explain(s, me).choices.find((c) => c.about === 'Its action this turn' && c.empireId === id)!
  expect(Math.max(...choice.options.map((o) => o.worth))).toBeGreaterThan(0)
  const placed = chooseMove(s, me)
  expect(placed.type === 'PLACE_MARKERS' && placed.placements.find((p) => p.empireId === id)!.face).not.toBe('start')
})

it('converts a neutral area before it acts', () => {
  const { s, me, id } = christian()
  const acting = arrange(s, (g) => {
    g.markers = [{ id: 'm', owner: me, face: 'production', empireId: id, flipped: true, usedAs: 'production' }]
    g.step = { kind: 'preAction', marker: 'm', action: 'production', player: me, used: [] }
  })
  expect(chooseMove({ ...acting, pendingPlayerIds: [me] }, me)).toMatchObject({ type: 'PRE_ACTION', power: 'christianityConvert' })
})
