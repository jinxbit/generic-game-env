// Pressure on a runaway empire (ai/goals/pressure.ts): troops at its borders
// count together, whoever they belong to, and adding to them is worth something.

import { beforeAll, describe, expect, it } from 'vitest'
import { judge } from '../ai/goals/index.ts'
import { pressure } from '../ai/goals/pressure.ts'
import { Evaluator } from '../ai/evaluate.ts'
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

const put = (g: GameData, e: EmpireId, area: AreaId, n: number) => {
  for (let i = 0; i < n; i++) {
    const id = `${e}-${area}-${i}` as UnitId
    g.units[id] = { id, empireId: e, type: 'spear', set: g.empires[e].counterSet, area, mp: 0 }
  }
  g.areas[area].heldBy = e
}

/** A rival's capital held by five Spears, and round it as many of the player's and of a third player's as asked. */
function border(mine: number, third: number) {
  const { player: me, empireId } = midGame.game.step as { player: string; empireId: EmpireId }
  const m = ix(contextFor(midGame, null))
  const land = (a: string) => m.area.get(a)!.kind === 'land'
  const prize = Object.keys(midGame.game.areas).filter((a) => land(a) && (m.neighbours.get(a) ?? []).filter(land).length >= 3)[0]
  const [a, b] = m.neighbours.get(prize)!.filter(land)
  const empires = Object.values(midGame.game.empires)
  const scene = (rival: EmpireId) => arrange(midGame, (g) => {
    g.units = {}
    g.leaders = {}
    g.peaceTreaties = []
    for (const st of Object.values(g.areas)) Object.assign(st, { heldBy: null, city: 0, fort: false, disordered: false, temple: null, capitalOf: null, artefacts: [] })
    put(g, rival, prize, 5)
    Object.assign(g.areas[prize], { city: 1, capitalOf: rival })
    Object.assign(g.empires[rival], { capital: prize, homeland: prize })
    const other = empires.find((e) => e.owner !== me && e.owner !== g.empires[rival].owner)!
    if (mine) put(g, empireId, a, mine)
    if (third) put(g, other.id, b, third)
  })
  const earns = (id: EmpireId) => new Evaluator(contextFor(scene(id), null), me).harvest(contextFor(scene(id), null)).get(id) ?? 0
  const [rival] = empires.filter((e) => e.owner !== me).map((e) => e.id).sort((x, y) => earns(y) - earns(x))
  const ctx = contextFor(scene(rival), null)
  return { ctx, me, prize, rival }
}

const watch = { runawayFrom: 1 }
const assess = ({ ctx, me }: ReturnType<typeof border>) => pressure.assess(ctx, me, new Evaluator(ctx, me))
const pressed = (b: ReturnType<typeof border>) => assess(b).findings[0].reasons[0].parts[0].value

describe('pressure on a runaway empire', () => {
  it('adds up the troops of all its neighbours', () => {
    tuned(watch, () => {
      const [none, alone, both, many] = [border(0, 0), border(3, 0), border(3, 3), border(6, 6)]
      expect(assess(none).findings[0]).toMatchObject({ empireId: none.rival, verdict: 'loose' })
      expect(pressed(none)).toBe(0)
      expect(pressed(alone)).toBeGreaterThan(0)
      expect(pressed(both)).toBeGreaterThan(pressed(alone))
      expect(assess(many).findings[0].verdict).toBe('pressed')
      expect(assess(both).findings[0].reasons[0].text).toContain('2 empires stand at its border')
    })
  })

  it('makes troops at the border worth something, though they could not win alone', () => {
    const [none, some] = [border(0, 3), border(3, 3)]
    const gain = (weight: number) =>
      tuned({ ...watch, pressure: weight }, () => {
        const goal = judge(none.ctx, none.me, [pressure]).goals[0]
        return goal.worth(some.ctx, new Map()) - goal.worth(none.ctx, new Map())
      })
    expect(gain(0.5)).toBeGreaterThan(0)
    expect(gain(0)).toBe(0)
  })

  it('counts a hopeless attack for less than a fair one', () => {
    /** What the attack adds, with this many of the player's Spears marched into the capital. */
    const attack = (n: number, fray: number) => {
      const before = border(0, 0)
      const { empireId } = midGame.game.step as { empireId: EmpireId }
      const g = structuredClone(before.ctx.g)
      const held = g.areas[before.prize].heldBy
      put(g, empireId, before.prize, n)
      g.areas[before.prize].heldBy = held
      const after = contextFor({ ...midGame, game: g }, null)
      return tuned({ ...watch, pressure: 4, fray }, () => {
        const goal = judge(before.ctx, before.me, [pressure]).goals[0]
        return goal.worth(after, new Map()) - goal.worth(before.ctx, new Map())
      })
    }
    expect(attack(1, 0)).toBeGreaterThan(0)
    expect(attack(1, 1)).toBeLessThan(attack(1, 0) / 4)
    expect(attack(9, 1)).toBeCloseTo(attack(9, 0))
  })
})
