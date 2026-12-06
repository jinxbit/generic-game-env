// CIVILISE: a whole Civilise planned on the table and sent as one action.
// Its parts run in order through the same rules as the single actions (so
// the result is the same as sending them one by one), it may end Civilise,
// it takes only Civilise parts, and a plan that modernises is as secret as
// MODERNISE itself.

import { describe, expect, it } from 'vitest'
import { simplestMove } from '../bots.ts'
import { actionIsSecret, type GameState } from '../rules.ts'
import { play, rejection, scenarioGame } from '../testing.ts'
import type { GameAction } from '../types.ts'

/** Plays simple moves until a player is civilising an empire (or gives up). */
function civilising(): GameState {
  for (let seed = 1; seed <= 8; seed++) {
    let s = scenarioGame('conflict', { players: 2 })
    for (let i = 0; i < 600 && s.status === 'active'; i++) {
      const st = s.game.step
      if (st.kind === 'civilise' && st.empireId && !st.drawnLeader && st.stage === 0) return s
      s = play(s, simplestMove(s, seed), seed * 1000 + i)
    }
  }
  throw new Error('no Civilise reached')
}

describe('CIVILISE', () => {
  const s = civilising()
  const st = s.game.step
  if (st.kind !== 'civilise') throw new Error('not civilising')
  const me = st.player
  const e = s.game.empires[st.empireId!]

  it('ends Civilise with an empty plan, in one log entry', () => {
    const after = play(s, { type: 'CIVILISE', playerId: me, parts: [], end: true })
    expect(after.game.step.kind === 'civilise' && after.game.step.marker === st.marker).toBe(false)
    expect(after.actionHistory.length).toBe(s.actionHistory.length + 1)
  })

  it('refuses an empty plan that doesn’t end, and parts that aren’t Civilise', () => {
    expect(rejection(s, { type: 'CIVILISE', playerId: me, parts: [] })).toMatch(/Plan something/)
    expect(rejection(s, { type: 'CIVILISE', playerId: me, parts: [{ type: 'END_ACTION' } as never] })).toMatch(/can’t be part of a Civilise plan/)
    const other = s.turnOrder.find((p) => p !== me)!
    expect(rejection(s, { type: 'CIVILISE', playerId: other, parts: [], end: true })).toMatch(/not civilising/)
  })

  it('runs its parts as the single actions would', () => {
    const part = { type: 'SET_HOMELAND' } as const
    const unit = Object.values(s.game.units).find((u) => u.empireId === e.id)!
    const parts: GameAction[] = [{ type: 'MODERNISE', playerId: me, unitIds: [unit.id], toType: unit.type }, { ...part, playerId: me }]
    // Whatever the rules say about these parts one by one, they say about the plan.
    let one: GameState | string = s
    for (const a of parts) {
      if (typeof one === 'string') break
      const why = rejection(one, a)
      one = why ?? play(one, a)
    }
    const plan: GameAction = { type: 'CIVILISE', playerId: me, parts: parts.map(({ playerId: _, ...p }) => p) as never }
    const why = rejection(s, plan)
    const reason = (x: string | null) => x?.replace(/^\w+ rejected: /, '') ?? null
    if (typeof one === 'string') expect(reason(why)).toBe(reason(one))
    else {
      expect(why).toBeNull()
      expect(play(s, plan).game.units).toEqual(one.game.units)
    }
  })

  it('is secret from the others when it modernises', () => {
    const unit = Object.values(s.game.units).find((u) => u.empireId === e.id)!
    const action: GameAction = { type: 'CIVILISE', playerId: me, parts: [{ type: 'MODERNISE', unitIds: [unit.id], toType: unit.type }] }
    const other = s.turnOrder.find((p) => p !== me)!
    const entry = { action, seq: 0 } as never
    const hidden = { ...s, hiddenInformationEnabled: true }
    expect(actionIsSecret(entry, hidden, other)).toBe(true)
    expect(actionIsSecret(entry, hidden, me)).toBe(false)
    expect(actionIsSecret({ action: { type: 'CIVILISE', playerId: me, parts: [], end: true }, seq: 0 } as never, hidden, other)).toBe(false)
  })
})
