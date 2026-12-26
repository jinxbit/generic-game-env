// Cadenced progress (option 9): the three cadence markers lie face-down, so
// until the End of turn only the First player, who placed them, may be sent
// what they are.

import { expect, it } from 'vitest'
import { runCase } from '../../effects/kit.ts'
import { cases } from '../../effects/starting/ending.cases.ts'
import { gameDefinition, redact } from '../rules.ts'
import type { GameAction } from '../types.ts'

const play = (id: string) => runCase(cases.find((c) => c.id === id)!).frames

it('only the First player sees the cadence markers during the turn', () => {
  const state = play('CDN-1a').at(-1)!.state
  const placed = { noProgress: 'trade', noProgressIfTradeNeg: 'civilise', extraIfTradeHigh: 'production' }
  expect(redact(state, 'p1').cadence).toEqual(placed)
  const hidden = { noProgress: 'wild', noProgressIfTradeNeg: 'wild', extraIfTradeHigh: 'wild' }
  for (const other of ['p2', 'p3', null]) expect(redact(state, other).cadence).toEqual(hidden)
})

it('the log says nothing about them either', () => {
  const frames = play('CDN-1a')
  const [before, after] = frames.slice(-2).map((f) => f.state)
  const entry = after.actionHistory.at(-1)!
  expect(entry.action.type).toBe('PLACE_CADENCE')
  expect(gameDefinition.isActionSecret!(entry, after, 'p1')).toBe(false)
  expect(gameDefinition.isActionSecret!(entry, after, 'p2')).toBe(true)
  expect(gameDefinition.describeAction!(entry.action as GameAction, before, after)).toMatchObject({ redactedMessage: expect.stringMatching(/made a secret choice\.$/) })
})

it('an earlier turn’s markers stay in the open, also when this turn’s are the same', () => {
  const after = play('CDN-1a').at(-1)!.state
  const entry = after.actionHistory.at(-1)!
  expect(gameDefinition.isActionSecret!({ ...entry, turn: entry.turn - 1 }, after, 'p2')).toBe(false)
})

it('a placing that was undone stays secret', () => {
  const [before, after] = play('CDN-1a').slice(-2).map((f) => f.state)
  expect(gameDefinition.isActionSecret!(after.actionHistory.at(-1)!, before, 'p2')).toBe(true)
})

it('everyone sees them at the End of turn', () => {
  const state = play('CDN-11a').find((f) => f.state.game.step.kind === 'cadenceChoice')!.state
  expect(redact(state, 'p2').cadence).toEqual(state.game.cadence)
})
