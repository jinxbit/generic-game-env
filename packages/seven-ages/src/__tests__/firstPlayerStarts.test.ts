// The room option GameOptions.firstPlayerStarts: no bid for First player
// (00.008-00.010); the first seated player moves first and colours go in
// seat order from them (00.011). Hands are dealt one card short, the card a
// bid would have spent. New rooms have it on; a stored room without the key
// keeps the bid.

import { describe, expect, it } from 'vitest'
import { newGame, play, simplestMove } from '../testing.ts'
import { NEW_ROOM_OPTIONS, normalizeGameOptions, type GameState } from '../rules.ts'

/** Choose colours with the simplest move until turn 1 begins, recording who chose. */
function chooseColours(s: GameState): { s: GameState; order: string[] } {
  const order: string[] = []
  for (let i = 0; i < 20 && s.game.step.kind === 'colour'; i++) {
    order.push(s.game.step.player)
    s = play(s, simplestMove(s, 1), i)
  }
  return { s, order }
}

describe('first player starts', () => {
  it('reads as off (the bid) when a room stored no key, and is on for new rooms', () => {
    expect(normalizeGameOptions({}).firstPlayerStarts).toBe(false)
    expect(normalizeGameOptions({ firstPlayerStarts: true }).firstPlayerStarts).toBe(true)
    expect(NEW_ROOM_OPTIONS.firstPlayerStarts).toBe(true)
  })

  it('skips the bid: the first seat is First and chooses a colour first, the others in seat order', () => {
    const s = newGame({ players: 4, options: { firstPlayerStarts: true } })
    const seats = s.turnOrder
    expect(s.game.firstPlayer).toBe(seats[0])
    expect(s.game.step).toMatchObject({ kind: 'colour', player: seats[0] })
    for (const p of seats) {
      expect(s.game.players[p].hand).toHaveLength(6)
      expect(s.game.players[p].bids).toEqual([])
    }
    const { s: after, order } = chooseColours(s)
    expect(order).toEqual(seats)
    expect(after.game.firstPlayer).toBe(seats[0])
    expect(after.game.step.kind).not.toBe('bid')
  })

  it('with Enhanced start, deals 9 and still discards down to 6', () => {
    const s = newGame({ players: 3, options: { firstPlayerStarts: true, enhancedStart: true } })
    for (const p of s.turnOrder) expect(s.game.players[p].hand).toHaveLength(9)
    const { s: after } = chooseColours(s)
    expect(after.game.step).toMatchObject({ kind: 'enhancedDiscard', player: s.turnOrder[0] })
  })

  it('without it the game still opens with the bid and hands of 7', () => {
    const s = newGame({ players: 4 })
    expect(s.game.step.kind).toBe('bid')
    for (const p of s.turnOrder) expect(s.game.players[p].hand).toHaveLength(7)
  })
})
