// Why the computer player made its moves (ai/thoughts.ts): thinking a move
// through again finds the same move, says what it compared, and doesn't give
// away what is still in its hand.

import { beforeAll, describe, expect, it } from 'vitest'
import { chooseMove, explain, type Thought } from '../ai/player.ts'
import { options } from '../ai/thoughts.ts'
import { cardById } from '../data/cards/index.ts'
import { NEW_ROOM_OPTIONS, pendingOf, type GameState } from '../rules.ts'
import { newGame, play, testRandom } from '../testing.ts'
import type { PlayerId } from '../types.ts'

const moves: { state: GameState; after: GameState; player: PlayerId; thought: Thought }[] = []

beforeAll(() => {
  const random = testRandom(4)
  let s = newGame({ players: 3, seed: 4, playMode: 'hotseat', options: { ...NEW_ROOM_OPTIONS, endAfterTurn: 14 } })
  for (let i = 0; i < 1500 && s.status === 'active' && s.game.turn < 5; i++) {
    const player = pendingOf(s.game)[0]
    const made = chooseMove(s, player)
    const before = i % 10 ? '' : JSON.stringify(s)
    const thought = explain(s, player, made)
    if (before) expect(JSON.stringify(s)).toBe(before)
    const after = play(s, made, random)
    moves.push({ state: s, after, player, thought })
    s = after
  }
}, 120_000)

describe('why the computer player made a move', () => {
  it('is found by thinking the same move through again', () => {
    expect(moves.length).toBeGreaterThan(60)
    expect(moves.filter((m) => !m.thought.same)).toEqual([])
  })

  it('says so when it would choose differently', () => {
    const { state, player, thought } = moves[0]
    expect(explain(state, player, { ...thought.action, type: 'PASS' } as never).same).toBe(false)
  })

  it('names what it chose first, then the best of the rest, each with a worth', () => {
    const choices = moves.flatMap((m) => m.thought.choices)
    expect(choices.length).toBeGreaterThan(40)
    for (const { about, options, because } of choices) {
      expect(about).toBeTruthy()
      expect(options[0].chosen).toBe(true)
      const rest = options.slice(options.findIndex((o) => !o.chosen)).filter(() => options.some((o) => !o.chosen))
      expect(rest.every((o) => !o.chosen)).toBe(true)
      expect(options.every((o) => Number.isFinite(o.worth) && o.text)).toBe(true)
      expect(because.every((c) => Number.isFinite(c.glory))).toBe(true)
    }
  })

  it('tells of builds, moves, markers and new empires, with what weighed most', () => {
    const kinds = new Set(moves.filter((m) => m.thought.choices.some((c) => c.because.length)).map((m) => m.state.game.step.kind))
    for (const kind of ['markers', 'build', 'move', 'startEmpire']) expect(kinds).toContain(kind)
  })

  it('keeps the choice of markers secret, and names no card still in hand without words that don’t', () => {
    for (const { state, after, player, thought } of moves) {
      if (state.game.step.kind === 'markers') {
        // A card may be played in this step too, for all to see.
        expect(thought.choices.filter((c) => !c.secret && c.about !== 'Whether to play an event')).toEqual([])
      }
      const kept = after.game.players[player].hand.map((id) => cardById(id).event.name)
      for (const o of thought.choices.filter((c) => !c.secret).flatMap((c) => c.options)) {
        for (const name of kept) if (!o.chosen) expect(o.openly ?? o.text).not.toContain(name)
      }
      if (state.game.step.kind !== 'startEmpire') continue
      const empires = after.game.players[player].hand.map((id) => cardById(id).empire.name)
      for (const o of thought.choices.flatMap((c) => c.options)) for (const name of empires) if (!o.chosen) expect(o.openly ?? o.text).not.toContain(name)
    }
  })
})

describe('the options of a plan', () => {
  it('put alike ones together and leave out what was done', () => {
    const idea = (text: string, worth: number) => ({ text, worth })
    expect(options([idea('Spear', 2), idea('Spear', 1)], [idea('Spear', 1), idea('City', 0.5), idea('Fort', 0.7)])).toEqual([
      { text: 'Spear, 2 times', worth: 3, chosen: true },
      { text: 'Fort', worth: 0.7, chosen: false },
      { text: 'City', worth: 0.5, chosen: false },
    ])
  })

  it('are to do nothing when nothing was chosen', () => {
    expect(options([], [{ text: 'City', worth: -1 }], 4, 'Keep the money')[0]).toEqual({ text: 'Keep the money', worth: 0, chosen: true })
  })
})
