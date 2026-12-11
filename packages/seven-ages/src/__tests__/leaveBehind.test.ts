// 06.021: "Unless otherwise stated on its card, during its manoeuvre actions,
// an empire must always leave at least 1 non-aircraft unit in each Land area
// it controls." A stack that passes through a land area controls it while
// there, so it may not move on and leave it empty — unless an Explorer goes
// with it the whole move (06.007: "you do not need to leave any units behind
// in the area(s) the explorer moves through"). Rules version 6
// (`GameData.leaveBehind`); under 1-4 only the area a move started from had
// to keep a unit, and old games replay that way.

import { describe, expect, it } from 'vitest'
import { firstLevelOf } from '../data/progress.ts'
import { indexMap } from '../engine/map.ts'
import { gameDefinition, gameDefinitionV4, type GameState } from '../rules.ts'
import { arrange, newGame, play, rejection } from '../testing.ts'
import type { AreaId, Empire, GameData } from '../types.ts'
import { destinations, movesTo } from '../view/movePlanner.ts'

/** A CE-map game; p1's empire e1 manoeuvring, with a chariot and a spear in `home` and nothing else on the map. */
function position(leaveBehind: boolean, opts: { explorer?: boolean } = {}): { s: GameState; home: AreaId; chariot: string; spear: string } {
  const base = newGame({ players: 2, options: { map: 'ce', cardSets: ['ce'] } })
  const m = indexMap(base.game.map)
  // A fertile area with a fertile neighbour that has another fertile neighbour: room for a two-area move.
  const fertile = (a: AreaId) => m.area.get(a)?.kind === 'land' && m.area.get(a)?.terrain === 'fertile'
  const home = base.game.map.areas.find((a) => fertile(a.id) && (m.neighbours.get(a.id) ?? []).some((b) => fertile(b) && (m.neighbours.get(b) ?? []).some((c) => c !== a.id && fertile(c))))!.id
  const s = arrange(base, (g: GameData) => {
    g.units = {}
    g.leaders = {}
    g.leaveBehind = leaveBehind || undefined
    const e = {
      id: 'e1', cardId: 1, owner: 'p1', counterSet: 'red-dark', name: 'Testers', level: firstLevelOf(3), money: 10, capital: null, homeland: home, elites: 0, cardArtefacts: [], plusGo: 0, plusGoUsedTurn: 0,
      noCavalry: false, noShips: false, usedWildTurn: 0, tradedTurn: 0, startedTurn: 0, startAge: 3, lostAreaTurn: 0, defendedAgainst: [], renouncedReligions: [], passed49At: null,
    } as Empire
    g.empires = { e1: e }
    for (const st of Object.values(g.areas)) st.heldBy = null
    g.areas[home].heldBy = 'e1'
    g.units.c1 = { id: 'c1', empireId: 'e1', type: 'chariot', set: 'red-dark', area: home, mp: 0 }
    g.units.s1 = { id: 's1', empireId: 'e1', type: 'spear', set: 'red-dark', area: home, mp: 0 }
    if (opts.explorer) g.leaders.x1 = { id: 'x1', counter: 'explorer', name: 'Explorer', types: ['explorer'], named: false, empireId: 'e1', area: home }
    g.markers = [{ id: 'mk', owner: 'p1', face: 'manoeuvre', empireId: 'e1', flipped: true, usedAs: 'manoeuvre' }]
    g.step = { kind: 'move', marker: 'mk', player: 'p1', empireId: 'e1', pass: 1, strategistOnly: false, specialLeft: 0, startControl: [home], invaded: [], crossed: [], censured: false }
  })
  return { s, home, chariot: 'c1', spear: 's1' }
}

/** A two-area path for the chariot through vacant land (found with the old rule). */
function twoStep(s: GameState, chariot: string, leaders: string[] = []): AreaId[] {
  const old = { ...s, game: { ...s.game, leaveBehind: undefined } }
  const path = [...destinations(old, old.game, 'p1', [chariot], leaders).values()].find((p) => p.length === 2)
  if (!path) throw new Error('no two-area move for the chariot')
  return path
}

const move = (unitIds: string[], path: AreaId[], leaderIds: string[] = []) => ({ type: 'MOVE' as const, playerId: 'p1', unitIds, leaderIds, path })

describe('06.021: leave a unit in every land area moved through (rules version 6)', () => {
  it('a new game has the rule; version 4 stays registered without it', () => {
    expect(gameDefinition.rulesVersion).toBeGreaterThanOrEqual(10)
    expect(gameDefinitionV4.rulesVersion).toBe(4)
    const rng = { next: () => 0.5, int: () => 0, pick: <T,>(xs: T[]) => xs[0], shuffle: <T,>(xs: T[]) => xs } as never
    const lobby = (v: number) => ({ ...newGame(), rulesVersion: v, status: 'lobby' }) as unknown as Parameters<typeof gameDefinition.setup>[0]
    expect(gameDefinition.setup(lobby(6), rng).game.leaveBehind).toBe(true)
    expect(gameDefinitionV4.setup(lobby(4), rng).game.leaveBehind).toBeUndefined()
  })

  it('refuses a move through a land area it would leave empty (06.021)', () => {
    const { s, chariot } = position(true)
    const path = twoStep(s, chariot)
    expect(rejection(s, move([chariot], path))).toMatch(/would leave it empty \(06\.021\)/)
    // One area at a time is fine: the first area keeps the unit, then it is the start of the next move — and that one empties it.
    const t = play(s, move([chariot], path.slice(0, 1)))
    expect(rejection(t, move([chariot], path.slice(1)))).toMatch(/Leave at least one unit .*\(06\.021\)/)
  })

  it('lets a stack drop a unit on the way and go on with the rest', () => {
    const { s, chariot } = position(true)
    const path = twoStep(s, chariot)
    const t = arrange(s, (g) => {
      g.units.c2 = { id: 'c2', empireId: 'e1', type: 'chariot', set: 'red-dark', area: g.units[chariot].area, mp: 0 }
    })
    const mid = play(t, move([chariot, 'c2'], path.slice(0, 1)))
    const end = play(mid, move([chariot], path.slice(1)))
    expect(end.game.units[chariot].area).toBe(path[1])
    expect(end.game.units.c2.area).toBe(path[0])
  })

  it('an Explorer moving with the stack needn’t leave units in the areas passed through (06.007)', () => {
    const { s, chariot } = position(true, { explorer: true })
    const path = twoStep(s, chariot, ['x1'])
    expect(rejection(s, move([chariot], path, ['x1']))).toBeNull()
  })

  it('a version 4 game still allows the old move (replays unchanged)', () => {
    const { s, chariot } = position(false)
    const path = twoStep(s, chariot)
    expect(rejection(s, move([chariot], path))).toBeNull()
  })

  it('the planner offers only one-area moves into vacant land, and says why the farther area is out of reach', () => {
    const { s, home, chariot } = position(true)
    const path = twoStep(s, chariot)
    const dest = destinations(s, s.game, 'p1', [chariot], [])
    expect(dest.has(path[0])).toBe(true)
    expect([...dest.values()].every((p) => p.length === 1)).toBe(true)
    const r = movesTo(s, 'p1', [], path[1], [{ start: home, unitIds: [chariot], leaderIds: [] }])
    expect(r.problems[home]).toMatch(/leave .* empty \(06\.021\)/)
  })
})
