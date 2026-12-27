// The copies of the game every action and every look ahead start from
// (engine/context.ts clone), and the questions asked without one
// (rules.ts readingContext), which must leave the game as it was.

import { describe, expect, it } from 'vitest'
import { chooseMove } from '../ai/player.ts'
import { clone } from '../engine/context.ts'
import { areaEntries } from '../engine/query.ts'
import { NEW_ROOM_OPTIONS, contextFor, pendingOf } from '../rules.ts'
import { newGame, play, testRandom } from '../testing.ts'

function deepFreeze(value: unknown): void {
  if (value === null || typeof value !== 'object' || Object.isFrozen(value)) return
  Object.freeze(value)
  for (const item of Object.values(value)) deepFreeze(item)
}

describe('copies of the game', () => {
  it('come out as a JSON round trip would make them, whatever their size', () => {
    const odd = { n: NaN, gone: undefined, call: () => 1, zero: 0, no: false, nothing: null, list: [1, undefined, Infinity, { x: undefined, y: 'z' }], empty: {} }
    const many = (n: number) => Object.fromEntries(Array.from({ length: n }, (_, i) => [`k${i}`, i % 7 ? { id: i, tags: ['a'] } : undefined]))
    for (const value of [odd, many(5), many(40), many(300), { deep: { odd, big: many(200) } }]) {
      expect(JSON.stringify(clone(value))).toBe(JSON.stringify(value))
      expect(clone(value)).toStrictEqual(JSON.parse(JSON.stringify(value)))
    }
  })

  it('share nothing with the original', () => {
    const big = Object.fromEntries(Array.from({ length: 200 }, (_, i) => [`a${i}`, { list: [i], in: { x: i } }]))
    const copy = clone(big)
    copy.a3.list.push(9)
    copy.a4.in.x = -1
    expect(big.a3.list).toEqual([3])
    expect(big.a4.in.x).toBe(4)
  })

  it('list their own areas, with the changes made to them', () => {
    const s = newGame({ players: 2, options: { ...NEW_ROOM_OPTIONS } })
    const [a, b] = [contextFor(s, null), contextFor(s, null)]
    const id = areaEntries(a.g)[0][0]
    areaEntries(b.g)
    a.g.areas[id].city = 3
    expect(areaEntries(a.g)[0]).toEqual([id, a.g.areas[id]])
    expect(areaEntries(a.g)[0][1].city).toBe(3)
    expect(areaEntries(b.g)[0][1].city).not.toBe(3)
  })
})

describe('the computer player', () => {
  it('never changes the game it is asked about, and plays the same on one that can’t change', { timeout: 120_000 }, () => {
    const random = testRandom(8)
    let s = newGame({ players: 3, seed: 8, playMode: 'hotseat', options: { ...NEW_ROOM_OPTIONS, endAfterTurn: 3 } })
    for (let i = 0; i < 1000 && s.status === 'active'; i++) {
      const player = pendingOf(s.game)[0]
      // An attempt to write throws; the player would take it for a position it can't think about, so the moves are compared too.
      const loose = structuredClone(s)
      const before = JSON.stringify(s)
      const move = chooseMove(loose, player)
      expect(JSON.stringify(loose)).toBe(before)
      deepFreeze(s.game)
      expect(chooseMove(s, player)).toEqual(move)
      s = play(s, move, random)
    }
    expect(s.status).toBe('completed')
  })
})
