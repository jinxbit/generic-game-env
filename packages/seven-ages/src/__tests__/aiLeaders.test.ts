// Leaders as a reason to go one way or another (Lior, 28 Dec 2026: "a big
// contributor to an empire’s direction is the leaders it has access to"): a
// Strategist is taken along to march twice (`marshal`), and a drawn leader is
// kept or returned by the plans of the empire (`thinking` in ai/player.ts).

import { beforeAll, describe, expect, it } from 'vitest'
import { Evaluator } from '../ai/evaluate.ts'
import { planMoves } from '../ai/plans.ts'
import { thinking, type Piece } from '../ai/player.ts'
import { tuned } from '../ai/weights.ts'
import { simplestMove } from '../bots.ts'
import { LEADER_CUP } from '../data/leaders.ts'
import { ix } from '../engine/query.ts'
import { contextFor, NEW_ROOM_OPTIONS, type GameState } from '../rules.ts'
import { arrange, newGame, play } from '../testing.ts'
import type { AreaId, GameData, LeaderId, UnitId } from '../types.ts'

let placing: GameState
beforeAll(() => {
  let s = newGame({ players: 3, seed: 5, playMode: 'hotseat', options: { ...NEW_ROOM_OPTIONS, endAfterTurn: 14 } })
  for (let i = 0; !(s.game.turn >= 6 && s.game.step.kind === 'markers' && !s.game.window) && i < 4000; i++) s = play(s, simplestMove(s, 5), i)
  placing = s
}, 60_000)

const cup = (type: string) => LEADER_CUP.find((c) => c.types.length === 1 && c.types[0] === type)!

/** An empire's own step, its marker flipped, with nobody else on the map: four Spears in one area, and maybe a leader beside them. */
function alone(step: (marker: string, player: string, empireId: string, home: AreaId) => GameData['step'], leader?: string): GameState {
  const [{ id, owner }] = Object.values(placing.game.empires)
  const m = ix(contextFor(placing, null))
  const lands = (a: AreaId) => (m.neighbours.get(a) ?? []).filter((x) => m.area.get(x)!.kind === 'land')
  const home = [...m.area.keys()].filter((a) => m.area.get(a)!.kind === 'land').sort((a, b) => lands(b).length - lands(a).length)[0]
  return arrange(placing, (g) => {
    g.units = {}
    g.leaders = {}
    for (const a of Object.values(g.areas)) Object.assign(a, { heldBy: null, city: 0, temple: null, capitalOf: null, disordered: false })
    for (let i = 0; i < 4; i++) {
      const unit = `lone-${i}` as UnitId
      g.units[unit] = { id: unit, empireId: id, type: 'spear', set: g.empires[id].counterSet, area: home, mp: 0 }
    }
    if (leader) g.leaders['lead' as LeaderId] = { id: 'lead' as LeaderId, counter: cup(leader).id, name: cup(leader).name, types: [...cup(leader).types], named: false, empireId: id, area: home }
    g.areas[home].heldBy = id
    Object.assign(g.empires[id], { capital: null, homeland: null, cardArtefacts: [], level: 3, money: 20 })
    g.markers = [{ id: 'now', owner, face: 'wild', empireId: id, flipped: true, usedAs: 'civilise' }]
    g.step = step('now', owner, id, home)
  })
}

describe('a Strategist', () => {
  const march = (marshal: number) =>
    tuned({ marshal, doneFor: 0 }, () => {
      const s = alone((marker, player, empireId, home) => ({ kind: 'move', marker, player, empireId, pass: 1, strategistOnly: false, specialLeft: 0, startControl: [home], invaded: [], crossed: [], censured: false }), 'strategist')
      const me = s.game.markers[0].owner
      return planMoves(s, me, new Evaluator(contextFor(s, null), me)).moves
    })

  it('goes with units that can march on, and stayed at home before', () => {
    expect(march(0).length).toBeGreaterThan(0)
    expect(march(0).some((m) => m.leaderIds?.length)).toBe(false)
    const led = march(1).find((m) => m.leaderIds?.length)
    expect(led?.unitIds.length).toBeGreaterThan(1)
  })
})

describe('a leader drawn from the cup', () => {
  /** What it does with a drawn Artist when its best plan comes to this much with it and without. */
  const decide = (kept: number, returned: number, draws = 0) => {
    const s = alone((marker, player, empireId) => ({ kind: 'civilise', marker, player, empireId, stage: 1, used: [], leaderDraws: draws, drawnLeader: cup('artist').id }) as unknown as GameData['step'])
    return tuned({ plans: 2 }, () => {
      const thoughts = thinking(s, s.game.markers[0].owner)
      const asked = thoughts.next([])
      if (asked.done) return asked.value
      const pieces = asked.value as Extract<Piece, { kind: 'plan' }>[]
      expect(pieces).toHaveLength(10)
      const end = thoughts.next(pieces.map((p) => ({ actions: [p.first], paid: [], others: [], total: p.after?.type === 'KEEP_LEADER' && p.after.keep ? kept : returned })))
      expect(end.done).toBe(true)
      return end.value
    })
  }

  it('stays when the empire’s plans gain by it, and else makes way for another', () => {
    expect(decide(9, 4)).toMatchObject({ type: 'KEEP_LEADER', keep: true })
    expect(decide(4, 4)).toMatchObject({ type: 'KEEP_LEADER', keep: false })
  })

  it('stays when there is no other draw', () => {
    expect(decide(4, 4, 99)).toMatchObject({ type: 'KEEP_LEADER', keep: true })
  })
})
