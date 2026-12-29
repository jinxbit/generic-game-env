// An event in play that takes units for marching (engine/conflict.ts
// marchToll) is counted before the computer player marches (ai/plans.ts), and
// how far its forecast lets units march is what the rules allow.

import { beforeAll, describe, expect, it } from 'vitest'
import { paces } from '../ai/analysis/potential.ts'
import { chooseMove } from '../ai/player.ts'
import { tuned, type Weights } from '../ai/weights.ts'
import { simplestMove } from '../bots.ts'
import { empire, ix } from '../engine/query.ts'
import { contextFor, NEW_ROOM_OPTIONS, type GameState } from '../rules.ts'
import { arrange, newGame, play } from '../testing.ts'
import type { GameAction, UnitId } from '../types.ts'

let midGame: GameState
/** The position after a move, or null where the rules refuse it. */
const tryPlay = (s: GameState, move: Extract<GameAction, { type: 'MOVE' }>): GameState | null => {
  try {
    return play(s, move, 0)
  } catch {
    return null
  }
}
beforeAll(() => {
  let s = newGame({ players: 3, seed: 5, playMode: 'hotseat', options: { ...NEW_ROOM_OPTIONS, endAfterTurn: 14 } })
  for (let i = 0; !(s.game.turn >= 3 && s.game.step.kind === 'move') && i < 4000; i++) s = play(s, simplestMove(s, 5), i)
  midGame = s
}, 60_000)

/** Three Spears of the marching empire in one area, and nobody else on the map. */
function alone(home: string): GameState {
  const { step } = midGame.game
  if (step.kind !== 'move') throw new Error('no Manoeuvre reached')
  const { empireId } = step
  return arrange(midGame, (g) => {
    g.units = {}
    g.leaders = {}
    for (const st of Object.values(g.areas)) Object.assign(st, { heldBy: null, city: 0, fort: false, disordered: false, temple: null, capitalOf: null, artefacts: [] })
    for (let k = 0; k < 3; k++) g.units[`u${k}` as UnitId] = { id: `u${k}` as UnitId, empireId, type: 'spear', set: g.empires[empireId].counterSet, area: home, mp: 0 }
    g.areas[home].heldBy = empireId
    Object.assign(g.empires[empireId], { homeland: home, capital: null })
    if (g.step.kind === 'move') Object.assign(g.step, { startControl: [home], invaded: [], crossed: [] })
  })
}

describe('how far a march is foreseen to get', () => {
  it('is as far as the rules let units go, by movement points and terrain', () => {
    const m = ix(contextFor(midGame, null))
    const land = (a: string) => m.area.get(a)!.kind === 'land'
    const next = (a: string) => (m.neighbours.get(a) ?? []).filter(land)
    const seen = { near: 0, far: 0 }
    for (const home of Object.keys(midGame.game.areas).filter(land).slice(0, 40)) {
      const s = alone(home)
      const ctx = contextFor(s, null)
      const { step } = s.game
      if (step.kind !== 'move') throw new Error('no Manoeuvre')
      const ways = paces(ctx, empire(ctx, step.empireId), [home], () => true, land)
      for (const to of new Set(next(home).flatMap(next))) {
        if (to === home || next(home).includes(to)) continue
        const go = (from: GameState, unit: string, path: string[]) => tryPlay(from, { type: 'MOVE', playerId: step.player, unitIds: [unit], path })
        const allowed = next(home).filter((z) => next(z).includes(to)).some((z) => {
          const first = go(s, 'u0', [z])
          return Boolean(first && go(first, 'u1', [z, to]))
        })
        expect([home, to, (ways.get(to)?.steps ?? 9) <= 2]).toEqual([home, to, allowed])
        seen[allowed ? 'near' : 'far']++
      }
    }
    expect(Math.min(seen.near, seen.far)).toBeGreaterThan(10)
  })
})

/** Spears of an empire, `stacks` of them in areas side by side with empty land around, march as the computer player likes, under Guerillas or not. What is left of it. */
function marched(stacks: number[], guerillas: boolean, weights: Partial<Weights> = {}): { units: number; areas: number } {
  const { step } = midGame.game
  if (step.kind !== 'move') throw new Error('no Manoeuvre reached')
  const { player: me, empireId, marker } = step
  const m = ix(contextFor(midGame, null))
  const land = (a: string) => m.area.get(a)!.kind === 'land'
  const around = (a: string) => (m.neighbours.get(a) ?? []).filter(land)
  const home = Object.keys(midGame.game.areas).filter(land).sort((a, b) => around(b).length - around(a).length)[0]
  const own = [home, ...around(home)].slice(0, stacks.length)
  let s = arrange(midGame, (g) => {
    g.units = {}
    g.leaders = {}
    for (const st of Object.values(g.areas)) Object.assign(st, { heldBy: null, city: 0, fort: false, disordered: false, temple: null, capitalOf: null, artefacts: [] })
    for (const p of Object.values(g.players)) p.hand = []
    stacks.forEach((n, i) => {
      for (let k = 0; k < n; k++) g.units[`u${i}${k}` as UnitId] = { id: `u${i}${k}` as UnitId, empireId, type: 'spear', set: g.empires[empireId].counterSet, area: own[i], mp: 0 }
      g.areas[own[i]].heldBy = empireId
    })
    Object.assign(g.empires[empireId], { homeland: home, capital: null, eventEffects: guerillas ? [{ effect: 'guerillas', marker }] : [] })
    if (g.step.kind === 'move') Object.assign(g.step, { startControl: own, invaded: [], crossed: [] })
  })
  for (let i = 0; s.game.step.kind === 'move' && s.game.step.player === me && i < 40; i++) s = play(s, tuned(weights, () => chooseMove(s, me)), i)
  const left = Object.values(s.game.units).filter((u) => u.empireId === empireId)
  return { units: left.length, areas: new Set(left.map((u) => u.area)).size }
}

const NEW = { greedy: 1, relay: 1, won: 1, settle: 1, fed: 1, rehearse: 0 }

describe('a march under Guerillas', () => {
  for (const [name, weights] of [['usual', {}], ['glory alone', NEW]] as const) {
    it(`isn’t made by one unit at a time, which would all be lost (${name})`, () => {
      const free = marched([5], false, weights)
      expect(free).toMatchObject({ units: 5 })
      expect(free.areas).toBeGreaterThan(2)
      const { units, areas } = marched([5], true, weights)
      // What it takes it keeps: a unit is only paid where another stays.
      expect(areas).toBeGreaterThan(5 - units)
      expect(units).toBeGreaterThanOrEqual(3)
    })
  }
})
