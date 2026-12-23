// A running game moved to newer rules (CHANGE_RULES, engine/rulesUpdates.ts).

import { applyUndoAction, registerGame, replayActions } from '@game-platform/sdk'
import { describe, expect, it } from 'vitest'
import { simplestMove } from '../bots.ts'
import { narrativeFeed } from '../chronicleFeed.ts'
import { RULES_NOTES, UPDATES_FROM } from '../engine/rulesUpdates.ts'
import { gameDefinition, gameDefinitionV14, NEW_ROOM_OPTIONS, type GameState } from '../rules.ts'
import { newGame, play, withoutTimestamps } from '../testing.ts'

registerGame(gameDefinitionV14)

const NEWEST = gameDefinition.rulesVersion
const start = (rulesVersion: number, playMode: 'hotseat' | 'live' = 'hotseat') => newGame({ players: 3, rulesVersion, playMode, seed: 4, options: NEW_ROOM_OPTIONS })
const step = (s: GameState, i: number) => play(s, simplestMove(s, 4), 4000 + i)
function playTo(from: GameState, turn: number): GameState {
  let s = from
  for (let i = 0; i < 3000 && s.game.turn < turn && s.status === 'active'; i++) s = step(s, i)
  expect(s.game.turn).toBe(turn)
  return s
}
/** The rules a game plays by: every flag that is set, and the map's borders. */
const rulesOf = (s: GameState) => ({
  flags: Object.entries(s.game)
    .filter(([, v]) => v === true)
    .map(([k]) => k)
    .sort(),
  borders: s.game.map.borders.map((b) => [b.a, b.b].sort().join('|')).sort(),
})

describe('newer rules for a running game', () => {
  const genesis = start(14)
  const midway = step(step(playTo(genesis, 2), 1), 2)
  const changed = play(midway, { type: 'CHANGE_RULES', playerId: null, rulesVersion: NEWEST } as never)
  const next = playTo(changed, 3)

  it('has a note for every version it can move to', () => {
    for (let v = UPDATES_FROM + 1; v <= NEWEST; v++) expect(RULES_NOTES[v]).toBeTruthy()
  })

  it('counts from the next turn, and is then what a new room plays by', () => {
    expect(rulesOf(changed)).toEqual(rulesOf(midway))
    expect(rulesOf(midway)).toEqual(rulesOf(genesis))
    expect(rulesOf(next)).toEqual(rulesOf(start(NEWEST)))
    expect(next.game.newRules).toBeUndefined()
  })

  it('goes on from later rules the room had taken on by option', () => {
    const byHand = newGame({ players: 3, rulesVersion: 14, playMode: 'hotseat', seed: 4, options: { ...NEW_ROOM_OPTIONS, templesStay: true, lateBorders: true, discardForts: true, kingdomPoolFromTurn: 2, tighterAsksFromTurn: 2, loneCommitFromTurn: 2 } })
    const moved = play(playTo(byHand, 2), { type: 'CHANGE_RULES', playerId: null, rulesVersion: NEWEST } as never)
    const after = playTo(moved, 3)
    expect(rulesOf(after)).toEqual(rulesOf(start(NEWEST)))
    expect(withoutTimestamps(replayActions(byHand, after.actionHistory) as GameState)).toEqual(withoutTimestamps(after))
  }, 60_000)

  it('replays, and undoes back to the old rules', () => {
    expect(withoutTimestamps(replayActions(genesis, next.actionHistory) as GameState)).toEqual(withoutTimestamps(next))
    let s = next
    while (s.rulesVersion === NEWEST) {
      const r = applyUndoAction(genesis, s, null)
      if (!r.ok) throw new Error(r.error)
      s = r.state as GameState
    }
    expect(s.game).toEqual(midway.game)
  }, 60_000)

  it('is no event of the chronicle', () => {
    const feed = narrativeFeed(next)
    expect(feed.problem).toBeFalsy()
    expect(JSON.stringify(feed)).not.toContain('CHANGE_RULES')
  })
})
