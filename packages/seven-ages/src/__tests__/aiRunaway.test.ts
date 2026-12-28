// The computer player against an empire that runs away with the glory
// (ai/goals/runaway.ts): it names it, finds the attack on it, a few marches
// ahead too, and sets out. And it doesn't throw units away on the way.

import { beforeAll, describe, expect, it } from 'vitest'
import { judge } from '../ai/goals/index.ts'
import { runaway, runawaysOf } from '../ai/goals/runaway.ts'
import { Evaluator } from '../ai/evaluate.ts'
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

/** The player's army in one area, a rival's capital three away: too far for one Manoeuvre. `way` is next to the capital. */
function line(army: string[], garrison: string[], edit: (g: GameData, places: { home: AreaId; way: AreaId; prize: AreaId }) => void = () => {}) {
  const step = midGame.game.step
  if (step.kind !== 'build') throw new Error('no Production reached')
  const { player: me, empireId } = step
  const m = ix(contextFor(midGame, null))
  const land = (a: string) => m.area.get(a)!.kind === 'land'
  const round = (a: string) => (m.neighbours.get(a) ?? []).filter(land)
  const [home, way, prize] = Object.keys(midGame.game.areas).filter(land).flatMap((prize) => {
    const near = round(prize)
    const next = near.flatMap((way) => round(way).filter((a) => a !== prize && !near.includes(a)).map((a) => [a, way]))
    return next.flatMap(([a, way]) => round(a).filter((home) => home !== prize && !near.includes(home) && !next.some(([b]) => b === home)).map((home) => [home, way, prize]))
  })[0]
  const scene = (rival: EmpireId) => arrange(midGame, (g) => {
    g.units = {}
    g.leaders = {}
    for (const st of Object.values(g.areas)) Object.assign(st, { heldBy: null, city: 0, fort: false, disordered: false, temple: null, capitalOf: null, artefacts: [] })
    put(g, empireId, home, army)
    put(g, rival, prize, garrison)
    g.areas[prize].city = 1
    g.areas[prize].capitalOf = rival
    Object.assign(g.empires[rival], { capital: prize, homeland: prize })
    Object.assign(g.empires[empireId], { capital: home, homeland: home })
    g.step = { kind: 'move', marker: 'm', player: me, empireId, pass: 1, strategistOnly: false, specialLeft: 0, invaded: [], crossed: [], censured: false, startControl: [home] }
    edit(g, { home, way, prize })
  })
  // The one whose card scores most there.
  const earns = (id: EmpireId) => new Evaluator(contextFor(scene(id), null), me).harvest(contextFor(scene(id), null)).get(id) ?? 0
  const [rival] = Object.values(midGame.game.empires).filter((e) => e.owner !== me).map((e) => e.id).sort((a, b) => earns(b) - earns(a))
  const s = scene(rival)
  return { s, me, empireId, rival, home, way, prize }
}

/** The rival is the only one that is sure to earn something: easily a runaway. */
const watch = { runawayFrom: 1, counter: 4 }
const spears = (n: number) => Array<string>(n).fill('spear')

describe('a runaway empire', () => {
  it('is named, with what its glory rests on and the attack that is two marches away', () => {
    const { s, me, rival, home, prize } = line(spears(8), spears(1))
    tuned(watch, () => {
      const ctx = contextFor(s, null)
      const ev = new Evaluator(ctx, me)
      const [found] = runawaysOf(ctx, me, ev)
      expect(found.empire.id).toBe(rival)
      expect(found.targets[0].area).toBe(prize)
      const [finding] = runaway.assess(ctx, me, ev).findings
      expect(finding).toMatchObject({ empireId: rival, verdict: 'answer' })
      const attack = finding.reasons.find((r) => r.areas[1] === home)!
      expect(attack.areas[0]).toBe(prize)
      expect(attack.parts.find((p) => p.label === 'Manoeuvres')?.shown).toBe('2')
    })
  })

  it('is also the best empire of the player in front, however little it is ahead', () => {
    const { s, me, rival } = line(spears(8), spears(1))
    const led = arrange(s, (g) => (g.players[g.empires[rival].owner].glory += 50))
    const watched = (state: GameState, foremost: number) => tuned({ runawayFrom: 1000, foremost }, () => runawaysOf(contextFor(state, null), me, new Evaluator(contextFor(state, null), me)).map((r) => r.empire.id))
    expect(watched(led, 0.7)).toEqual([rival])
    expect(watched(led, 0)).toEqual([])
    // Not the player's own, when it leads itself.
    expect(watched(arrange(s, (g) => (g.players[me].glory += 500)), 0.7)).toEqual([])
  })

  it('counts a march towards it, which brings nothing by itself', () => {
    const { s, me, empireId, home, way } = line(spears(8), spears(1))
    const marched = arrange(s, (g) => {
      for (const u of Object.values(g.units).filter((u) => u.area === home).slice(1)) u.area = way
      g.areas[way].heldBy = empireId
    })
    tuned(watch, () => {
      const ctx = contextFor(s, null)
      const { worth } = runaway.assess(ctx, me, new Evaluator(ctx, me))
      const rates = new Evaluator(ctx, me).harvest(ctx)
      expect(worth(contextFor(marched, null), rates)).toBeGreaterThan(worth(ctx, rates))
    })
  })

  it('is none of a player’s own empires, and none at all where nobody stands out', () => {
    const { s, rival } = line(spears(8), spears(1))
    const owner = s.game.empires[rival].owner
    tuned({ runawayFrom: 1 }, () => expect(runawaysOf(contextFor(s, null), owner, new Evaluator(contextFor(s, null), owner)).map((r) => r.empire.id)).not.toContain(rival))
    const { s: bare, me } = line(spears(8), spears(1), (g) => {
      g.units = {}
      for (const st of Object.values(g.areas)) st.heldBy = null
    })
    expect(runawaysOf(contextFor(bare, null), me, new Evaluator(contextFor(bare, null), me))).toEqual([])
  })

  // Lior's first "Bad move" report (27 Dec 2026): "The attack against Mesopotamia had zero chance to succeed. 1 spear attacked against 4 + archer + Tactician".
  it('sends no lone unit into a walled capital with an army in it', () => {
    const { s, me, prize } = line(spears(3), [...spears(4), 'archer'], (g, { home, way, prize }) => {
      // Next door this time.
      for (const u of Object.values(g.units)) if (u.area === home) u.area = way
      Object.assign(g.areas[home], { heldBy: null })
      Object.assign(Object.values(g.empires).find((e) => e.capital === home)!, { capital: way, homeland: way })
      g.areas[way].heldBy = Object.values(g.units).find((u) => u.area === way)!.empireId
      Object.assign(g.areas[prize], { city: 3, fort: true })
      if (g.step.kind === 'move') g.step.startControl = [way]
    })
    for (const counter of [0, 1]) {
      const moves = tuned({ counter }, () => planMoves(s, me, judge(contextFor(s, null), me)).moves)
      expect(moves.map((m) => m.path.at(-1))).not.toContain(prize)
    }
  })
})
