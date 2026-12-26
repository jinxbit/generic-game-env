// The Strategist's second movement (06.074) comes after the conflicts of the
// first: move → conflicts → the Strategist's movement. Pinned on the
// play-test case F4 (Celts in the Alps with a Strategist, facing the Romans).
// Rules version 4 also stops a stack that moved into another empire's units
// where it is until the battle (06.017): before it, such a stack could walk on
// in a later move of the same pass — a movement that looked like the
// Strategist's, before the conflict.

import { describe, expect, it } from 'vitest'
import { CASES, buildCase } from '../../ux/playtestCases.ts'
import type { GameState } from '../rules.ts'
import { arrange, play, rejection, simplestMove } from '../testing.ts'
import type { GameAction } from '../types.ts'
import { destinations, movesTo, reachers } from '../view/movePlanner.ts'

function f4() {
  const s = buildCase(CASES.find((c) => c.id === 'F4')!).genesis
  const st = s.game.step
  if (st.kind !== 'move') throw new Error('F4 doesn’t start in a Manoeuvre')
  const me = st.player
  const units = (state: GameState, area: string) => Object.values(state.game.units).filter((u) => u.empireId === st.empireId && u.area === area)
  const alps = units(s, 'alps')
  const swords = alps.filter((u) => u.type === 'sword').map((u) => u.id)
  const archer = alps.find((u) => u.type === 'archer')!.id
  const chariot = alps.find((u) => u.type === 'chariot')!.id
  const strategist = Object.values(s.game.leaders).find((l) => l.empireId === st.empireId && l.types.includes('strategist'))!.id
  // A sword and the archer into the Romans in Cis-Alpine; a sword and the chariot stay in the Alps with the Strategist.
  const moved = play(s, { type: 'MOVES', playerId: me, moves: [{ unitIds: [swords[1], archer], leaderIds: [], path: ['cisalpine'] }] } as GameAction)
  return { s, moved, me, attackers: [swords[1], archer], chariot, strategist, empire: st.empireId }
}

describe('the Strategist’s movement', () => {
  it('comes after the conflicts: move → conflicts → only units with the Strategist move', () => {
    const { moved, me, chariot, strategist } = f4()
    expect(moved.game.step).toMatchObject({ kind: 'move', pass: 1, strategistOnly: false })
    let s = play(moved, { type: 'END_MOVEMENT', playerId: me } as GameAction)
    expect(s.game.step.kind).toBe('conflicts')
    for (let i = 0; i < 300 && s.game.step.kind !== 'move' && s.status === 'active'; i++) s = play(s, simplestMove(s, 1), 10 + i)
    expect(s.game.step).toMatchObject({ kind: 'move', pass: 2, strategistOnly: true })
    // Only units stacked with the Strategist may move now.
    expect(rejection(s, { type: 'MOVE', playerId: me, unitIds: [chariot], leaderIds: [], path: ['burgundy'] } as GameAction)).toMatch(/Strategist/)
    const after = play(s, { type: 'MOVE', playerId: me, unitIds: [chariot], leaderIds: [strategist], path: ['burgundy'] } as GameAction)
    expect(after.game.units[chariot].area).toBe('burgundy')
    expect(after.game.leaders[strategist].area).toBe('burgundy')
  })

  it('offers the planner’s "From"/"To an area" the units that can move with their Strategist', () => {
    const { moved, me, chariot, strategist } = f4()
    let s = play(moved, { type: 'END_MOVEMENT', playerId: me } as GameAction)
    for (let i = 0; i < 300 && s.game.step.kind !== 'move' && s.status === 'active'; i++) s = play(s, simplestMove(s, 1), 10 + i)
    expect(s.game.step).toMatchObject({ kind: 'move', strategistOnly: true })
    // Alone they can't move now; with the Strategist they can, and the planner says so.
    const reach = reachers(s, me, [])
    const burgundy = reach.get('burgundy') ?? []
    const r = burgundy.find((x) => x.unitIds.includes(chariot))
    expect(r, 'the chariot reaches Burgundy with its Strategist').toBeTruthy()
    expect(r!.leaderIds).toEqual([strategist])
    const sent = movesTo(s, me, [], 'burgundy', [{ start: r!.start, unitIds: [chariot], leaderIds: r!.leaderIds! }])
    expect(sent.error).toBeNull()
    expect(sent.problems).toEqual({})
    const after = play(s, { type: 'MOVES', playerId: me, moves: sent.plan } as GameAction)
    expect(after.game.units[chariot].area).toBe('burgundy')
  })

  it('counts as a new Manoeuvre: units that landed from ships move again with the Strategist (AMBIG-26)', () => {
    const { moved, me, chariot, strategist } = f4()
    // As if the chariot had been carried to the Alps by ship in the first movement.
    let s = arrange(moved, (g) => {
      g.units[chariot].landed = true
    })
    expect(rejection(s, { type: 'MOVE', playerId: me, unitIds: [chariot], leaderIds: [strategist], path: ['burgundy'] } as GameAction)).toMatch(/landed/)
    s = play(s, { type: 'END_MOVEMENT', playerId: me } as GameAction)
    for (let i = 0; i < 300 && s.game.step.kind !== 'move' && s.status === 'active'; i++) s = play(s, simplestMove(s, 1), 10 + i)
    expect(s.game.step).toMatchObject({ kind: 'move', strategistOnly: true })
    expect(s.game.units[chariot].landed).toBeUndefined()
    expect(reachers(s, me, []).get('burgundy')?.some((r) => r.unitIds.includes(chariot))).toBe(true)
    expect(play(s, { type: 'MOVE', playerId: me, unitIds: [chariot], leaderIds: [strategist], path: ['burgundy'] } as GameAction).game.units[chariot].area).toBe('burgundy')
  })

  it('stops units that moved into another empire’s units until the battle (rules version 4)', () => {
    const { moved, me, attackers } = f4()
    expect(moved.game.stopAtConflict).toBe(true)
    const v3 = arrange(moved, (g) => {
      delete g.stopAtConflict
      delete g.printedMovement
    })
    // Under version 3 they could walk on before the battle; a game started then still replays as it was played.
    const [to, path] = [...destinations(v3, v3.game, me, attackers, [])][0]
    expect(to).toBeTruthy()
    expect(play(v3, { type: 'MOVE', playerId: me, unitIds: attackers, leaderIds: [], path } as GameAction).game.units[attackers[0]].area).toBe(to)
    // Now they stay to fight.
    expect(rejection(moved, { type: 'MOVE', playerId: me, unitIds: attackers, leaderIds: [], path } as GameAction)).toMatch(/stay to fight.*06\.017/)
    expect(destinations(moved, moved.game, me, attackers, []).size).toBe(0)
  })
})
