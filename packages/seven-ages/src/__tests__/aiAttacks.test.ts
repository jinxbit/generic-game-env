// Attacks the computer player has to see (ai/plans.ts planMoves): those that
// only win with units of several types or from several areas together.

import { beforeAll, describe, expect, it } from 'vitest'
import { judge } from '../ai/goals/index.ts'
import { planMoves } from '../ai/plans.ts'
import { tuned } from '../ai/weights.ts'
import { simplestMove } from '../bots.ts'
import { ix } from '../engine/query.ts'
import { contextFor, NEW_ROOM_OPTIONS, type GameState } from '../rules.ts'
import { arrange, newGame, play } from '../testing.ts'
import type { AreaId, EmpireId, GameData, UnitId } from '../types.ts'

let midGame: GameState
beforeAll(() => {
  let s = newGame({ players: 3, seed: 5, playMode: 'hotseat', options: { ...NEW_ROOM_OPTIONS, endAfterTurn: 14 } })
  for (let i = 0; !(s.game.turn >= 6 && s.game.step.kind === 'build') && i < 4000; i++) s = play(s, simplestMove(s, 5), i)
  midGame = s
}, 60_000)

const put = (g: GameData, e: EmpireId, area: AreaId, types: string[]) => {
  types.forEach((type, i) => {
    const id = `${e}-${area}-${i}` as UnitId
    g.units[id] = { id, empireId: e, type, set: g.empires[e].counterSet, area, mp: 0 }
  })
  g.areas[area].heldBy = e
}

/** A rival's capital with land of the player's on two sides, and nobody else about. How many units the plan sends into it, and from how many areas. */
function sent(left: string[], right: string[], garrison: string[], together: number) {
  const step = midGame.game.step
  if (step.kind !== 'build') throw new Error('no Production reached')
  const { player: me, empireId } = step
  const m = ix(contextFor(midGame, null))
  const land = (a: string) => m.area.get(a)!.kind === 'land'
  const rival = Object.values(midGame.game.empires).find((e) => e.owner !== me)!.id
  const prize = 'mesopotamia'
  const [a, b] = m.neighbours.get(prize)!.filter(land)
  const s = arrange(midGame, (g) => {
    g.units = {}
    g.leaders = {}
    for (const st of Object.values(g.areas)) Object.assign(st, { heldBy: null, city: 0, fort: false, disordered: false, temple: null, capitalOf: null, artefacts: [] })
    put(g, empireId, a, left)
    if (right.length) put(g, empireId, b, right)
    put(g, rival, prize, garrison)
    Object.assign(g.empires[rival], { capital: prize, homeland: prize })
    Object.assign(g.empires[empireId], { capital: a, homeland: a })
    g.step = { kind: 'move', marker: 'm', player: me, empireId, pass: 1, strategistOnly: false, specialLeft: 0, invaded: [], crossed: [], censured: false, startControl: right.length ? [a, b] : [a] }
  })
  return tuned({ together, threat: 0, counter: 4, runawayFrom: 1, unit: 0.18, horizon: 3, approach: 1 }, () => {
    const { state } = planMoves(s, me, judge(contextFor(s, null), me), true)
    const there = Object.values(state.game.units).filter((u) => u.empireId === empireId && u.area === prize)
    return { units: there.length, areas: new Set(there.map((u) => s.game.units[u.id].area)).size }
  })
}

describe('a joint attack', () => {
  const spears = (n: number) => Array<string>(n).fill('spear')

  it('goes in from two areas where neither army would win alone', () => {
    expect(sent(spears(4), spears(4), spears(3), 0).areas).toBeLessThan(2)
    expect(sent(spears(4), spears(4), spears(3), 1)).toEqual({ units: 6, areas: 2 })
  })

  it('goes in with units of several types, and leaves one behind', () => {
    expect(sent([...spears(3), 'archer', 'archer', 'chariot'], [], spears(2), 1)).toEqual({ units: 5, areas: 1 })
  })
})
