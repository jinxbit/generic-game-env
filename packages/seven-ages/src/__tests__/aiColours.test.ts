// The computer player's counters look like its player colour (ai/colours.ts).

import { describe, expect, it } from 'vitest'
import { chooseMove } from '../ai/player.ts'
import { matchingCounterSet } from '../ai/colours.ts'
import { NEW_ROOM_OPTIONS, pendingOf, type GameState } from '../rules.ts'
import { arrange, newGame, play } from '../testing.ts'
import type { Empire } from '../types.ts'

const RED = '#ef4444', BLUE = '#3b82f6', GREEN = '#22c55e', YELLOW = '#eab308', PURPLE = '#a855f7', ORANGE = '#f97316', CYAN = '#06b6d4'

/** A new game of players in these colours, up to its first counter colour choice. */
function choosing(colours: string[]): GameState {
  const fresh = newGame({ players: colours.length, seed: 3, playMode: 'hotseat', options: { ...NEW_ROOM_OPTIONS } })
  let s: GameState = { ...fresh, players: fresh.players.map((p, i) => ({ ...p, color: colours[i] })) }
  for (let i = 0; s.game.step.kind !== 'colour' && i < 50; i++) s = play(s, chooseMove(s, pendingOf(s.game)[0]), i)
  return s
}

/** The counter colour each player takes, in the order of `colours`. */
function taken(colours: string[]): (string | null)[] {
  let s = choosing(colours)
  while (s.game.step.kind === 'colour') s = play(s, chooseMove(s, s.game.step.player), 1)
  return s.players.map((p) => s.game.players[p.id].colour)
}

describe('the counters of a computer player', () => {
  it('are of its player colour', () => {
    expect(taken([RED, BLUE, GREEN, YELLOW, PURPLE])).toEqual(['red', 'blue', 'green', 'orange', 'purple'])
    expect(taken([PURPLE, GREEN, RED])).toEqual(['purple', 'green', 'red'])
  })

  it('leave a colour to the player it suits better, whoever chooses first', () => {
    const all = [RED, BLUE, GREEN, YELLOW, PURPLE, ORANGE, CYAN]
    const match = ['red', 'blue', 'green', 'brown', 'purple', 'orange', 'grey']
    expect(taken(all)).toEqual(match)
    expect(taken([...all].reverse())).toEqual([...match].reverse())
  })

  it('are the next best where a person took its colour', () => {
    const s = arrange(choosing([BLUE, RED]), (g) => {
      const { step } = g
      if (step.kind !== 'colour') return
      g.players.p2.colour = 'blue'
      g.step = { kind: 'colour', player: 'p1', order: ['p2', 'p1'] }
    })
    const move = chooseMove({ ...s, pendingPlayerIds: ['p1'] }, 'p1')
    expect(move).toMatchObject({ type: 'CHOOSE_COLOUR', colour: 'purple' })
  })

  it('are of the nearest shade still free', () => {
    const s = arrange(choosing([BLUE, RED]), (g) => (g.players.p1.colour = 'blue'))
    expect(matchingCounterSet(s, 'p1')).toBe('blue-striped')
  })

  it('keep to a second colour once it is taken', () => {
    const wearing = (...sets: string[]) =>
      arrange(choosing([BLUE, RED]), (g) => {
        g.players.p1.colour = 'blue'
        for (const id of sets) g.empires[id] = { id, owner: 'p1', counterSet: id } as Empire
      })
    const blues = ['blue-light', 'blue-striped', 'blue-dark']
    const second = matchingCounterSet(wearing(...blues), 'p1')!
    expect(second).toMatch(/^purple/)
    // Orange is the last it would choose; having it, it takes the rest of it.
    expect(matchingCounterSet(wearing(...blues, 'orange-dark'), 'p1')).toMatch(/^orange/)
  })
})
