// Random battles against the computer (battles/make.ts): any seed makes one
// that can be fought to its end, and the same seed makes the same one again.

import { describe, expect, it } from 'vitest'
import { chooseMove } from '../ai/player.ts'
import { computerSeat, ERAS, makeBattle, muster, outcome, owed, resume, SEATS, send, winner, type Era, type Recipe } from '../battles/make.ts'
import { ageOf } from '../data/progress.ts'
import type { GameState } from '../rules.ts'
import type { GameAction } from '../types.ts'

const dice = (n: number) => () => (n = (Math.imul(n, 1664525) + 1013904223) >>> 0)
const recipe = (i: number): Recipe => ({ seed: i * 7919, era: (Object.keys(ERAS) as Era[])[i % 4], side: i % 2 ? 'attack' : 'defend' })

/** Fought to its end, the person's moves chosen as the computer would; `watch` sees each move before it is made. */
function fight(r: Recipe, watch: (s: GameState, a: GameAction) => void = () => {}): GameState {
  let s = makeBattle(r)
  const roll = dice(r.seed)
  for (let i = 0; i < 80 && !outcome(s); i++) {
    const a = owed(s, r) ?? chooseMove(s, SEATS[r.side], i)
    if (!a) throw new Error(`nobody to move in battle ${r.seed}`)
    watch(s, a)
    const done = send(s, a, roll)
    if (!done.ok) throw new Error(`battle ${r.seed}: ${done.error}`)
    s = done.state
  }
  return s
}

describe('a random battle', () => {
  it('is the same one for the same recipe, whichever side is asked for', () => {
    expect(makeBattle(recipe(3))).toEqual(makeBattle(recipe(3)))
    const armies = (r: Recipe) => makeBattle(r).game.units
    expect(armies({ ...recipe(3), side: 'defend' })).toEqual(armies({ ...recipe(3), side: 'attack' }))
    expect(armies({ ...recipe(3), seed: 5 })).not.toEqual(armies(recipe(3)))
  })

  it('comes from the ages asked for, on land and at sea, with an army on each side', () => {
    const kinds = new Set<string>()
    for (let i = 0; i < 40; i++) {
      const r = recipe(i)
      const s = makeBattle(r)
      const { attack, defend, area } = muster(s)
      kinds.add(s.game.map.areas.find((a) => a.id === area)!.kind)
      expect(attack.detail.units.length, `seed ${r.seed}`).toBeGreaterThan(0)
      expect(defend.detail.units.length, `seed ${r.seed}`).toBeGreaterThan(0)
      for (const e of [s.game.empires.attack, s.game.empires.defend]) {
        const age = ageOf(e.level)
        if (r.era === 'ancient') expect(age).toBeLessThanOrEqual(2)
        if (r.era === 'middle') expect([3, 4]).toContain(age)
        if (r.era === 'modern') expect(age).toBeGreaterThanOrEqual(5)
      }
    }
    expect(kinds.size).toBeGreaterThan(1)
  })

  it('is fought to an end, one side or nobody left in the area', () => {
    const won = new Set<string | null>()
    for (let i = 0; i < 16; i++) won.add(winner(fight(recipe(i))))
    expect(won).not.toContain(null)
    expect(won).toContain('attack')
    expect(won).toContain('defend')
    // The computer thinks for both sides here: seconds on a slow machine.
  }, 30_000)

  it('has the computer commit before the person does', () => {
    for (let i = 0; i < 6; i++) {
      const r = recipe(i)
      fight(r, (s, a) => {
        if (a.type === 'COMMIT' && a.playerId === SEATS[r.side]) expect(s.pendingPlayerIds).not.toContain(computerSeat(r))
      })
    }
  })

  it('is taken up where it was left from its recorded moves', () => {
    const end = fight(recipe(2))
    const half = end.actionHistory.slice(0, 2)
    expect(resume(recipe(2), end.actionHistory).game).toEqual(end.game)
    expect(resume(recipe(2), half).actionHistory).toHaveLength(2)
  })
})
