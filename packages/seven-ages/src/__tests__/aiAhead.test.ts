// Plans played some turns ahead (Lior, 28 Dec 2026): ai/ahead.ts, the room the
// others have to grow in ai/room.ts, and what a religion gives the others who
// follow it ("if an empire is participating but not leading, it feeds even
// more other empires"), `fed` in ai/evaluate.ts.

import { beforeAll, describe, expect, it } from 'vitest'
import { paidThen } from '../ai/ahead.ts'
import { Evaluator, sorted } from '../ai/evaluate.ts'
import { gloryNow } from '../ai/goals/sources.ts'
import { plansOf } from '../ai/player.ts'
import { Room } from '../ai/room.ts'
import { tuned } from '../ai/weights.ts'
import { simplestMove } from '../bots.ts'
import { templeGlory } from '../data/artefacts.ts'
import { landAreasOf } from '../engine/query.ts'
import { contextFor, NEW_ROOM_OPTIONS, type GameState } from '../rules.ts'
import { arrange, newGame, play } from '../testing.ts'
import type { EmpireId, GameData } from '../types.ts'

let placing: GameState
beforeAll(() => {
  let s = newGame({ players: 3, seed: 5, playMode: 'hotseat', options: { ...NEW_ROOM_OPTIONS, endAfterTurn: 14 } })
  for (let i = 0; !(s.game.turn >= 6 && s.game.step.kind === 'markers' && !s.game.window) && i < 4000; i++) s = play(s, simplestMove(s, 5), i)
  placing = s
}, 60_000)

const ctxOf = (s: GameState) => sorted(contextFor(s, null))

/** The empires with land, the first `n` of them Buddhists with a temple in each of their first `temples` areas, and nobody else of any faith. */
function buddhists(n: number, temples: (i: number) => number): { state: GameState; ids: EmpireId[] } {
  const ids = Object.keys(placing.game.empires).filter((id) => landAreasOf(ctxOf(placing), id).length > 1)
  const state = arrange(placing, (g: GameData) => {
    for (const e of Object.values(g.empires)) Object.assign(e, { cardArtefacts: [], renouncedReligions: [] })
    for (const a of Object.values(g.areas)) a.temple = null
    ids.slice(0, n).forEach((id, i) => {
      g.empires[id].cardArtefacts = ['buddhism']
      for (const a of landAreasOf(ctxOf(placing), id).slice(0, temples(i))) Object.assign(g.areas[a], { disordered: false, city: 2, temple: { religion: 'buddhism', empireId: id } })
    })
  })
  return { state, ids }
}

describe('what a religion gives the others', () => {
  // The third believer turns the leader's 1 glory into 2 (TEMPLE_GLORY).
  const worthOfJoining = (fed: number) =>
    tuned({ fed }, () => {
      const { state, ids } = buddhists(2, () => 1)
      const me = state.game.empires[ids[2]].owner
      const joined = arrange(state, (g) => void (g.empires[ids[2]].cardArtefacts = ['buddhism']))
      const ev = new Evaluator(contextFor(state, null), me)
      return { gain: ev.value(contextFor(joined, null), new Set([ids[2]])) - ev.value(contextFor(state, null), new Set([ids[2]])), owners: ids.slice(0, 2).map((id) => state.game.empires[id].owner === me), ids }
    })

  it('counts what joining without leading brings those who lead', () => {
    expect([templeGlory(2, 0), templeGlory(3, 0)]).toEqual([1, 2])
    const [before, after] = [worthOfJoining(0), worthOfJoining(1)]
    expect(before.ids.length).toBeGreaterThan(2)
    expect(after.owners).toEqual([false, false])
    expect(after.gain).toBeLessThan(before.gain)
  })

  it('leaves everything as it was where no religion changes', () => {
    const { state, ids } = buddhists(2, () => 1)
    const value = (fed: number) => tuned({ fed }, () => new Evaluator(contextFor(state, null), state.game.empires[ids[0]].owner).value(contextFor(state, null), new Set([ids[0]])))
    expect(value(1)).toBe(value(0))
  })
})

describe('the room the others have to grow', () => {
  it('lets temples grow only where there is a place for one', () => {
    const { state, ids } = buddhists(1, () => 1)
    const grows = (s: GameState) => new Room(ctxOf(s)).temples(s.game.empires[ids[0]], 3)
    const full = arrange(state, (g) => {
      for (const a of landAreasOf(ctxOf(state), ids[0])) g.areas[a].temple = { religion: 'buddhism', empireId: ids[0] }
    })
    expect(grows(state)).toBeGreaterThan(0)
    expect(grows(full)).toBe(0)
  })

  it('pays about what a Harvest would now, a tie for half, and never more for standing still', () => {
    const ctx = ctxOf(placing)
    for (const e of Object.values(ctx.g.empires)) {
      const now = paidThen(ctx, e, 0)
      expect(Math.abs(now - gloryNow(ctx, e))).toBeLessThanOrEqual(1)
      expect(paidThen(ctx, e, 3)).toBeLessThanOrEqual(now)
    }
  })
})

describe('plans some turns ahead', () => {
  it('plays one for each first action, the best first, and the same each time', () => {
    const [{ id, owner }] = Object.values(placing.game.empires)
    const plans = tuned({ plans: 2 }, () => plansOf(placing, owner, id))
    expect(new Set(plans.map((p) => p.actions[0]))).toEqual(new Set(['production', 'trade', 'manoeuvre', 'civilise', 'destiny']))
    for (const p of plans) expect([p.actions.length, p.paid.length, p.others.length]).toEqual([2, 2, 2])
    expect(plans.map((p) => p.total)).toEqual(plans.map((p) => p.total).sort((a, b) => b - a))
    expect(tuned({ plans: 2 }, () => plansOf(placing, owner, id))).toEqual(plans)
  }, 60_000)
})
