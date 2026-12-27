// The computer player's numbers (ai/weights.ts), which the training and the
// lab change around a call and the game never does.

import { describe, expect, it } from 'vitest'
import { chooseMove, tuned, WEIGHT_INFO, WEIGHTS } from '../ai/player.ts'
import { NEW_ROOM_OPTIONS, pendingOf } from '../rules.ts'
import { newGame, play, testRandom } from '../testing.ts'

describe('the computer player’s weights', () => {
  it('are the ones described, within the range worth trying', () => {
    expect(Object.keys(WEIGHTS)).toEqual(Object.keys(WEIGHT_INFO))
    for (const [id, w] of Object.entries(WEIGHT_INFO)) {
      expect(WEIGHTS[id as keyof typeof WEIGHTS], id).toBe(w.value)
      expect(w.value >= w.min && w.value <= w.max, id).toBe(true)
    }
  })

  it('are back as they were after a call, one that fails too', () => {
    const before = { ...WEIGHTS }
    expect(tuned({ rivals: 2 }, () => WEIGHTS.rivals)).toBe(2)
    expect(() =>
      tuned({ rivals: 2 }, () => {
        throw new Error('no')
      }),
    ).toThrow('no')
    expect(WEIGHTS).toEqual(before)
  })

  it('leave nothing behind for the next decision: others in between change no move', { timeout: 60_000 }, () => {
    const random = testRandom(6)
    let s = newGame({ players: 2, seed: 6, playMode: 'hotseat', options: { ...NEW_ROOM_OPTIONS, endAfterTurn: 3 } })
    let differ = 0
    for (let i = 0; i < 60 && s.status === 'active'; i++) {
      const me = pendingOf(s.game)[0]
      const move = chooseMove(s, me)
      const other = tuned({ rivals: 0, unit: 1, card: 1, level: 0, land: 0.5, opportunity: 0 }, () => chooseMove(s, me))
      if (JSON.stringify(other) !== JSON.stringify(move)) differ++
      expect(chooseMove(s, me)).toEqual(move)
      s = play(s, move, random)
    }
    expect(differ).toBeGreaterThan(0)
  })
})
