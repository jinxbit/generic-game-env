// The computer player paying its units in a Production (ai/plans.ts planUpkeep).

import { expect, it } from 'vitest'
import { chooseMove } from '../ai/player.ts'
import { simplestMove } from '../bots.ts'
import { maintenanceCost } from '../engine/production.ts'
import { unitsOf } from '../engine/query.ts'
import { contextFor, NEW_ROOM_OPTIONS, type GameState } from '../rules.ts'
import { arrange, newGame, play } from '../testing.ts'

/** An empire of a game under way that has to say which units it can't keep, with this much money. */
function unpaid(short: number): { s: GameState; me: string; empireId: string } {
  let s = newGame({ players: 3, seed: 5, playMode: 'hotseat', options: { ...NEW_ROOM_OPTIONS, endAfterTurn: 14 } })
  for (let i = 0; !(s.game.turn >= 5 && s.game.step.kind === 'build') && i < 4000; i++) s = play(s, simplestMove(s, 5), i)
  const { step } = s.game
  if (step.kind !== 'build') throw new Error('no Production reached')
  const { player: me, empireId, marker } = step
  const held = arrange(s, (g) => {
    for (const p of Object.values(g.players)) p.hand = []
    g.step = { kind: 'maintain', marker, player: me, empireId }
    g.empires[empireId].money = 0
  })
  const ctx = contextFor(held, null)
  const cost = maintenanceCost(ctx, ctx.g.empires[empireId])
  return { s: arrange(held, (g) => (g.empires[empireId].money = Math.max(0, cost - short))), me, empireId }
}

it('gives up the units it can’t pay, and no more', () => {
  const { s, me, empireId } = unpaid(1)
  const move = chooseMove(s, me)
  const before = unitsOf(contextFor(s, null), empireId).length
  const next = play(s, move)
  expect(next.game.step.kind).not.toBe('maintain')
  expect(unitsOf(contextFor(next, null), empireId).length).toBeGreaterThanOrEqual(before - 1)
})

it('goes on where a card has brought the money since', () => {
  const { s, me } = unpaid(0)
  expect(play(s, chooseMove(s, me)).game.step.kind).not.toBe('maintain')
})
