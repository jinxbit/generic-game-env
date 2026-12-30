// A player out of their own colour commits to a second one (rules version 66,
// RULES.md AMBIG-300). The rule itself is played in effects/starting (CLR-7 on);
// here: rooms of older rules, a shortage of colours, and what the player is told.

import { describe, expect, it } from 'vitest'
import { allowedCounterSets, secondColourNote } from '../engine/start.ts'
import { NEW_ROOM_OPTIONS, readingContext } from '../rules.ts'
import { arrange, newGame } from '../testing.ts'
import type { Empire } from '../types.ts'

const all = (colour: string) => ['light', 'striped', 'dark'].map((shade) => `${colour}-${shade}`)

/** Red's and Blue's players with empires in these counters. */
const wearing = (sets: { p1: string[]; p2?: string[] }, rulesVersion?: number) =>
  readingContext(
    arrange(newGame({ players: 2, options: NEW_ROOM_OPTIONS, ...(rulesVersion ? { rulesVersion } : {}) }), (g) => {
      g.players.p1.colour = 'red'
      g.players.p2.colour = 'blue'
      for (const owner of ['p1', 'p2'] as const) for (const id of sets[owner] ?? []) g.empires[id] = { id, owner, counterSet: id } as Empire
    }),
  )
const SPARE = ['orange', 'brown', 'green', 'grey', 'purple']

describe('a second colour', () => {
  it('commits its player until its sets are used, and is any colour again once it has fallen', () => {
    expect(allowedCounterSets(wearing({ p1: [...all('red'), 'grey-dark'] }), 'p1')).toEqual(['grey-light', 'grey-striped'])
    expect(allowedCounterSets(wearing({ p1: all('red') }), 'p1')).toEqual(SPARE.flatMap(all))
  })

  it('commits nobody under the rules before version 66', () => {
    expect(allowedCounterSets(wearing({ p1: [...all('red'), 'grey-dark'], p2: ['brown-dark'] }, 65), 'p1')).toHaveLength(13)
  })

  it('is shared when every spare colour is somebody’s', () => {
    const theirs = SPARE.map((c) => `${c}-dark`)
    expect(allowedCounterSets(wearing({ p1: all('red'), p2: theirs.slice(1) }), 'p1')).toEqual(all('orange'))
    expect(allowedCounterSets(wearing({ p1: all('red'), p2: theirs }), 'p1')).toHaveLength(10)
  })

  it('is explained where the counters are chosen', () => {
    expect(secondColourNote(wearing({ p1: ['red-dark'] }), 'p1')).toBeNull()
    expect(secondColourNote(wearing({ p1: all('red') }), 'p1')).toMatch(/your next empires get its other shades/)
    expect(secondColourNote(wearing({ p1: [...all('red'), 'grey-dark'] }), 'p1')).toMatch(/grey is your next colour/)
  })
})
