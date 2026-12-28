// Leaders lost for nothing, as Lior saw in a game of 28 Dec 2026: an army that
// marched off beside a rival's and left its capital and a Strategist to one
// Spear (ai/goals/dangers.ts `ifLeft`), and a new leader put where the danger
// was greatest (ai/player.ts, KEEP_LEADER).

import { beforeAll, describe, expect, it } from 'vitest'
import { judge } from '../ai/goals/index.ts'
import { planMoves } from '../ai/plans.ts'
import { prospectsOf } from '../ai/goals/life.ts'
import { chooseMove } from '../ai/player.ts'
import { tuned, type Weights } from '../ai/weights.ts'
import { LEADER_CUP } from '../data/leaders.ts'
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

const put = (g: GameData, e: EmpireId, area: AreaId, n: number) => {
  for (let i = 0; i < n; i++) {
    const id = `${e}-${area}-${i}` as UnitId
    g.units[id] = { id, empireId: e, type: 'spear', set: g.empires[e].counterSet, area, mp: 0 }
  }
  g.areas[area].heldBy = e
}

/** The player's capital with `garrison` Spears, a rival's five beside it, and land of the player's on the far side. */
function capitalBeside(garrison: number) {
  const step = midGame.game.step
  if (step.kind !== 'build') throw new Error('no Production reached')
  const { player: me, empireId } = step
  const m = ix(contextFor(midGame, null))
  const rival = Object.values(midGame.game.empires).find((e) => e.owner !== me)!.id
  const home = 'mesopotamia'
  const land = (a: string) => m.area.get(a)!.kind === 'land'
  const [camp] = m.neighbours.get(home)!.filter(land)
  const away = m.neighbours.get(home)!.find((a) => land(a) && a !== camp && !m.neighbours.get(camp)!.includes(a))!
  const state = arrange(midGame, (g) => {
    g.units = {}
    g.leaders = {}
    for (const st of Object.values(g.areas)) Object.assign(st, { heldBy: null, city: 0, fort: false, disordered: false, temple: null, capitalOf: null, artefacts: [] })
    put(g, empireId, home, garrison)
    put(g, empireId, away, 1)
    put(g, rival, camp, 5)
    Object.assign(g.areas[home], { city: 2, capitalOf: empireId })
    Object.assign(g.empires[empireId], { capital: home, homeland: home })
    Object.assign(g.empires[rival], { capital: camp, homeland: camp })
  })
  return { state, me, empireId, home, away }
}

describe('a march out of a capital', () => {
  /** What the threats make of sending these many away, against staying. */
  const fear = (sent: number, exposed: number, tempted = 0, garrison = 6, more: Weights = {}): number => {
    const { state, me, empireId, home, away } = capitalBeside(garrison)
    return tuned({ exposed, tempted, ...more }, () => {
      const ev = judge(contextFor(state, null), me)
      const next = contextFor(state, null)
      const before = ev.parts(next).get('security') ?? 0
      Object.values(next.g.units).filter((u) => u.empireId === empireId && u.area === home).slice(0, sent).forEach((u) => (u.area = away))
      const after = contextFor({ ...state, game: next.g }, null)
      return (ev.parts(after).get('security') ?? 0) - before
    })
  }

  it('counts the danger it would call up', () => {
    expect(fear(5, 0)).toBeGreaterThan(-0.05)
    expect(fear(5, 1)).toBeLessThan(-0.1)
  })

  it('fears nothing while enough of them stay', () => {
    expect(fear(1, 1)).toBeGreaterThan(-0.05)
  })

  // The Sumerians of an age 1 game of 28 Dec 2026 marched four of five Spears out of Mesopotamia beside eight Mitanni units, who took it the same turn:
  // the danger was known, but what it tempted them was still judged by the garrison that had left.
  it('counts how tempting the few who stay make it, where a danger is known', () => {
    expect(fear(2, 0, 1, 3)).toBeLessThan(fear(2, 0, 0, 3) - 1)
    expect(fear(0, 0, 1, 3)).toBe(0)
  })

  // Young empires of an age 1 game of 28 Dec 2026 stayed at home beside free land: what they won was counted a few Harvests ahead, what they risked over the empire's life.
  it('counts what it risks by the measure of what it wins', () => {
    expect(fear(2, 0, 1, 3, { alike: 1 })).toBeGreaterThan(fear(2, 0, 1, 3) + 0.5)
    expect(fear(2, 0, 1, 3, { alike: 1 })).toBeLessThan(0)
  })

  // The Mitanni of the same game left their capital to one unit beside four empires, each just too weak to take it even so.
  it('counts rivals just too weak a little, whether they are now or would be then', () => {
    expect(fear(5, 1, 1, 8, { nearly: 0.12 })).toBeLessThan(fear(5, 1, 1, 8) - 0.1)
    expect(fear(0, 1, 1, 8, { nearly: 0.12 })).toBe(0)
  })
})

describe('an attack on the leader’s capital', () => {
  // As the Mitanni did in a game of 28 Dec 2026, which Lior liked: seven of eight units out of their only area into the capital of the best
  // empire of whoever leads, with other troops of that empire beside the one Spear that stays.
  it('is made, though it leaves its own home to one unit', () => {
    const { state, me, empireId, home, away } = capitalBeside(8)
    const m = ix(contextFor(state, null))
    const rival = Object.values(state.game.empires).find((e) => e.owner !== me)!
    const camp = rival.capital as AreaId
    const near = m.neighbours.get(home)!.find((a) => m.area.get(a)!.kind === 'land' && a !== camp && a !== away)!
    const s = arrange(state, (g) => {
      for (const u of Object.values(g.units)) if (u.area === away || u.area === camp) delete g.units[u.id]
      g.areas[away].heldBy = null
      put(g, rival.id, camp, 3)
      put(g, rival.id, near, 3)
      g.areas[camp].city = 3
      g.players[rival.owner].glory = g.players[me].glory + 10
      g.step = { kind: 'move', marker: 'm', player: me, empireId, pass: 1, strategistOnly: false, specialLeft: 0, invaded: [], crossed: [], censured: false, startControl: [home] }
    })
    for (const [exposed, tempted, alike, nearly] of [[0, 0, 0, 0], [1, 0, 0, 0], [0, 1, 0, 0], [1, 1, 0, 0], [0, 1, 1, 0.12], [1, 1, 1, 0.12]]) {
      const { moves } = tuned({ exposed, tempted, alike, nearly }, () => planMoves(s, me, judge(contextFor(s, null), me)))
      expect(moves.filter((x) => x.path.at(-1) === camp).reduce((n, x) => n + x.unitIds.length, 0)).toBeGreaterThanOrEqual(6)
    }
  })
})

describe('what a march leaves open', () => {
  it('counts by what the area is worth now, as a conquest does, not over a whole life', () => {
    const { state, me, empireId, home } = capitalBeside(8)
    const ctx = contextFor(state, null)
    const ev = judge(ctx, me, [])
    const lost = arrange(state, (g) => {
      for (const u of Object.values(g.units)) if (u.area === home && u.empireId === empireId) delete g.units[u.id]
      g.areas[home].heldBy = null
    })
    const [risk] = tuned({ exposed: 1 }, () => prospectsOf(ctx, me, ev)).exposed.filter((d) => d.area === home)
    expect(risk.loss).toBeGreaterThan(0)
    expect(risk.loss).toBeLessThan(ev.plain(ctx) - ev.plain(contextFor(lost, null)))
  })
})

describe('a new leader', () => {
  it('goes where the danger is least', () => {
    const { state, me, empireId, home, away } = capitalBeside(1)
    const drawn = arrange(state, (g) => {
      g.step = { kind: 'civilise', marker: 'm', player: me, empireId, stage: 0, used: [], leaderDraws: 1, drawnLeader: LEADER_CUP[0].id, urbanised: [] }
    })
    const area = (shelter: number) => tuned({ shelter }, () => (chooseMove(drawn, me) as { area?: string }).area)
    expect(area(0)).toBe(home)
    expect(area(1)).toBe(away)
  })
})
