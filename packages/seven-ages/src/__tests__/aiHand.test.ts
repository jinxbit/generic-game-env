// Which cards the computer player gives up at a Destiny (ai/plans.ts unwanted).

import { expect, it } from 'vitest'
import { judge } from '../ai/goals/index.ts'
import { unwanted } from '../ai/plans.ts'
import { tuned } from '../ai/weights.ts'
import { simplestMove } from '../bots.ts'
import { ALL_CARDS } from '../data/cards/index.ts'
import { contextFor, NEW_ROOM_OPTIONS } from '../rules.ts'
import { arrange, newGame, play } from '../testing.ts'

const cardOf = (name: RegExp) => ALL_CARDS.find((c) => name.test(c.empire.name))!.id

it('changes its whole hand while it has no empire and could start none', () => {
  const start = newGame({ players: 5, seed: 52, playMode: 'hotseat', options: { ...NEW_ROOM_OPTIONS, totalHistory: true, maxEmpires: 3, endAfterTurn: 12 } })
  const me = Object.keys(start.game.players)[0]
  // The hand one player sat on for five turns: a point or two in each, and nobody to start.
  const hand = [/^Successor State/, /^Free State/, /^Italians/, /^Golden Horde/, /^Ottomans/, /^Castile/].map(cardOf)
  const s = arrange(start, (g) => {
    g.players[me].hand = hand
  })
  const given = (redraw: number) => tuned({ redraw }, () => unwanted(s, me, judge(contextFor(s, null), me)))
  expect([...given(1)].sort()).toEqual([...hand].sort())
  expect(given(0).length).toBeLessThan(hand.length)
})

it('changes its whole hand while there is room for another empire and no card to start it', () => {
  let s = newGame({ players: 3, seed: 5, playMode: 'hotseat', options: { ...NEW_ROOM_OPTIONS, maxEmpires: 3, endAfterTurn: 14 } })
  for (let i = 0; !(s.game.turn >= 2 && s.game.step.kind === 'build') && i < 4000; i++) s = play(s, simplestMove(s, 5), i)
  const me = (s.game.step as { player: string }).player
  const at = arrange(s, (g) => {
    g.players[me].hand = [/^Successor State/, /^Free State/, /^Italians/, /^Golden Horde/, /^Ottomans/, /^Castile/].map(cardOf)
  })
  expect(Object.values(at.game.empires).some((e) => e.owner === me)).toBe(true)
  const given = (redraw: number) => tuned({ redraw }, () => unwanted(at, me, judge(contextFor(at, null), me)))
  expect(given(1).length).toBeLessThan(6)
  expect(given(2)).toHaveLength(6)
})
