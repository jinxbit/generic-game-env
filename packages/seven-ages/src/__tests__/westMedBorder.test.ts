// Rules version 26 (engine/map.ts LATE_BORDERS, RULES.md AMBIG-38): the
// Pillars of Hercules meet the Western Mediterranean, which the first
// digitisation missed (Lior 2026-12-22). A new game's copy of the map has the
// border; an older game replays without it, unless the room takes it on from a
// turn with the `westMedBorderFromTurn` option. The built-in map data itself
// is unchanged (builtInMapsFrozen.test.ts).

import { applyUndoAction, createNewGame, registerGame, replayActions } from '@game-platform/sdk'
import { seatPlayers } from '@game-platform/sdk/testing'
import { describe, expect, it } from 'vitest'
import { CASES, buildCase } from '../../ux/playtestCases.ts'
import { simplestMove } from '../bots.ts'
import { MAPS } from '../data/maps/index.ts'
import { indexMap } from '../engine/map.ts'
import { gameDefinition, gameDefinitionV18, gameDefinitionV19, gameDefinitionV25, type GameState } from '../rules.ts'
import { arrange, newGame, play, testRandom, withoutTimestamps } from '../testing.ts'
import type { GameAction, Unit } from '../types.ts'

registerGame(gameDefinitionV18)
registerGame(gameDefinitionV19)
registerGame(gameDefinitionV25)

const joins = (s: GameState, a: string, b: string) => {
  const n = indexMap(s.game.map).neighbours
  expect(n.get(a)!.includes(b)).toBe(n.get(b)!.includes(a))
  return n.get(a)!.includes(b)
}
const west = (s: GameState) => joins(s, 'pillarsOfHercules', 'westernMediterranean')
const black = (s: GameState) => joins(s, 'blackSea', 'easternMediterranean')
const old = (rulesVersion: number, options: Record<string, unknown> = {}) =>
  createNewGame({ gameId: 'g', gameType: gameDefinition.id, rulesVersion, playMode: 'hotseat', options: { map: 'ce', cardSets: ['ce'], ...options }, players: seatPlayers(3), setupRandom: testRandom(1) }) as GameState

describe('the Pillars of Hercules meet the Western Mediterranean (rules version 26)', () => {
  it('a new CE game has the border, both ways, and the built-in map is left as it was', () => {
    const s = newGame({ players: 2, options: { map: 'ce', cardSets: ['ce'] } })
    expect(west(s)).toBe(true)
    expect(black(s)).toBe(true)
    expect(s.game.map.borders).toContainEqual({ a: 'pillarsOfHercules', b: 'westernMediterranean' })
    expect(indexMap(MAPS.ce.map).neighbours.get('pillarsOfHercules')).not.toContain('westernMediterranean')
  })

  it('a galley sails through the strait', () => {
    const s0 = buildCase(CASES.find((c) => c.id === 'F4')!).genesis
    const st = s0.game.step
    if (st.kind !== 'move') throw new Error('F4 doesn’t start in a Manoeuvre')
    const proto = Object.values(s0.game.units).find((u) => u.empireId === st.empireId)!
    const s = arrange(s0, (g) => {
      g.empires[st.empireId].level = 9
      const galley: Unit = { ...proto, id: 'g1', type: 'galley', area: 'westernMediterranean', mp: 0 }
      delete galley.aboard
      delete galley.landed
      g.units.g1 = galley
    })
    const after = play(s, { type: 'MOVE', playerId: st.player, unitIds: ['g1'], leaderIds: [], path: ['pillarsOfHercules'] } as GameAction)
    expect(after.game.units.g1.area).toBe('pillarsOfHercules')
  })

  it('older games have only the borders their version had', () => {
    expect([black(old(25)), west(old(25))]).toEqual([true, false])
    expect([black(old(19)), west(old(19))]).toEqual([true, false])
    // The earlier option gives the earlier border alone: rooms that have it replay as they were.
    expect(west(old(19, { lateBorders: true }))).toBe(false)
  })

  it.each([[18, false], [25, true]])('a version %i room takes it on from a turn, that border alone, and replays and undoes across it', (version, hasBlack) => {
    const FROM = 2
    const genesis = old(version, { westMedBorderFromTurn: FROM })
    const states = [genesis]
    const last = () => states[states.length - 1]
    for (let i = 0; i < 1000 && last().game.turn < FROM; i++) states.push(play(last(), simplestMove(last(), 4), 4000 + i))
    expect(last().game.turn).toBe(FROM)
    expect(west(last())).toBe(true)
    expect(black(last())).toBe(hasBlack)
    for (const s of states.slice(0, -1)) expect(west(s)).toBe(false)
    expect(withoutTimestamps(replayActions(genesis, last().actionHistory) as GameState)).toEqual(withoutTimestamps(last()))
    const undone = applyUndoAction(genesis, last(), null)
    if (!undone.ok) throw new Error(undone.error)
    expect(west(undone.state as GameState)).toBe(false)
  }, 60_000)
})
