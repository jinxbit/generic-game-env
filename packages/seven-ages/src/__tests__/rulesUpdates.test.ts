// A running game moved to newer rules (CHANGE_RULES, engine/rulesUpdates.ts).

import { applyUndoAction, createRandom, registerGame, replayActions } from '@game-platform/sdk'
import { describe, expect, it } from 'vitest'
import { simplestMove } from '../bots.ts'
import { narrativeFeed } from '../chronicleFeed.ts'
import { RULES_NOTES, takeOnRules, UPDATES_FROM } from '../engine/rulesUpdates.ts'
import { contextFor, gameDefinition, gameDefinitionV14, NEW_ROOM_OPTIONS, type GameState } from '../rules.ts'
import { arrange, newGame, play, withoutTimestamps } from '../testing.ts'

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
  const change = (s: GameState) => play(s, { type: 'CHANGE_RULES', playerId: null, rulesVersion: NEWEST } as never, 5)

  it('has a note for every version it can move to', () => {
    // 54 to 59 are the versions of effect tests still on their way (combat, event cards, specials, glory, movement, disorder).
    for (let v = UPDATES_FROM + 1; v <= NEWEST; v++) if (v < 54 || v > 59) expect(RULES_NOTES[v]).toBeTruthy()
  })

  it('counts at once, in the middle of a turn, and is then what a new room plays by', () => {
    expect(rulesOf(midway)).toEqual(rulesOf(genesis))
    expect(rulesOf(changed)).toEqual(rulesOf(start(NEWEST)))
    expect(changed.game.step).toEqual(midway.game.step)
    expect(rulesOf(next)).toEqual(rulesOf(changed))
  })

  it('leaves every position playable, battles included', () => {
    const seen = new Set<string>()
    let battles = 0
    for (const playMode of ['hotseat', 'live'] as const) {
      let s = start(14, playMode)
      for (let i = 0; i < 700 && s.status === 'active'; i++) {
        const st = s.game.step
        const fighting = st.kind === 'conflicts' && st.conflict !== null
        const place = `${playMode} ${st.kind}${fighting ? ` ${st.conflict!.sub}` : ''}${s.game.window ? ` ${s.game.window.moment}` : ''}`
        // Each kind of position a first time, and battles a few times over.
        if (!seen.has(place) || (fighting && battles < 12)) {
          seen.add(place)
          if (fighting) battles++
          let after = change(s)
          expect(rulesOf(after)).toEqual(rulesOf(start(NEWEST, playMode)))
          for (let k = 0; k < 25 && after.status === 'active'; k++) after = step(after, i + k)
        }
        s = step(s, i)
      }
    }
    expect(battles).toBeGreaterThan(3)
  }, 120_000)

  it('spares the kingdom units in the battle being fought when kingdoms shrink to their counters', () => {
    const over = arrange(midway, (g) => {
      const area = Object.keys(g.areas)[0]
      const other = Object.keys(g.areas)[1]
      for (let i = 0; i < 6; i++) g.units[`k${i}`] = { id: `k${i}`, empireId: 'kingdom', type: 'archer', set: 'kingdom', area, mp: 0 } as never
      for (let i = 6; i < 20; i++) g.units[`k${i}`] = { id: `k${i}`, empireId: 'kingdom', type: 'archer', set: 'kingdom', area: other, mp: 0 } as never
      g.step = { kind: 'conflicts', marker: 'm', player: 'p1', empireId: 'e', areas: [area], after: 'move', conflict: { area, sub: 'commit', active: { player: 'p1' }, defender: { player: 'p2' } } } as never
    })
    const ctx = contextFor(over, createRandom('trim', 1))
    takeOnRules(ctx, 19, 20)
    const left = Object.values(ctx.g.units).filter((u) => u.empireId === 'kingdom' && u.type === 'archer')
    expect(left.length).toBeLessThan(20)
    for (let i = 0; i < 6; i++) expect(ctx.g.units[`k${i}`]).toBeDefined()
  })

  it('goes on from later rules the room had taken on by option', () => {
    const byHand = newGame({ players: 3, rulesVersion: 14, playMode: 'hotseat', seed: 4, options: { ...NEW_ROOM_OPTIONS, templesStay: true, lateBorders: true, discardForts: true, kingdomPoolFromTurn: 2, tighterAsksFromTurn: 2, loneCommitFromTurn: 2 } })
    const moved = play(playTo(byHand, 2), { type: 'CHANGE_RULES', playerId: null, rulesVersion: NEWEST } as never, 5)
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
