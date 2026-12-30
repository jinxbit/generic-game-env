// An empire that is done for (Lior, 28 Dec 2026: "I would like the ai to
// realize the empire is done for"): the verdict (ai/goals/future.ts), that it
// can change back, and what follows from it when the markers are placed.

import { beforeAll, describe, expect, it } from 'vitest'
import { livesOf, rankedGoals } from '../ai/goals/index.ts'
import { chooseMove, explain } from '../ai/player.ts'
import { tuned } from '../ai/weights.ts'
import { simplestMove } from '../bots.ts'
import { ix } from '../engine/query.ts'
import { contextFor, NEW_ROOM_OPTIONS, type GameState } from '../rules.ts'
import { arrange, newGame, play } from '../testing.ts'
import type { AreaId, EmpireId, GameData, PlayerId, UnitId } from '../types.ts'

let placing: GameState
beforeAll(() => {
  let s = newGame({ players: 3, seed: 5, playMode: 'hotseat', options: { ...NEW_ROOM_OPTIONS, endAfterTurn: 14 } })
  for (let i = 0; !(s.game.turn >= 6 && s.game.step.kind === 'markers' && !s.game.window) && i < 4000; i++) s = play(s, simplestMove(s, 5), i)
  placing = s
}, 60_000)

/** A player whose first empire has `units` Spears in one area in disorder and scores only for its level, far behind all others. */
function spent(units = 4, edit: (g: GameData, id: EmpireId, home: AreaId) => void = () => {}) {
  const { game } = placing
  const mine = Object.values(game.empires)[0]
  const me: PlayerId = mine.owner
  const m = ix(contextFor(placing, null))
  const home = Object.keys(game.areas).find((a) => m.area.get(a)!.kind === 'land' && (m.neighbours.get(a) ?? []).length > 0 && !Object.values(game.units).some((u) => u.area === a))!
  const state = arrange(placing, (g) => {
    for (const u of Object.values(g.units)) if (u.empireId === mine.id) delete g.units[u.id]
    for (const l of Object.values(g.leaders)) if (l.empireId === mine.id) delete g.leaders[l.id]
    for (const a of Object.values(g.areas)) if (a.heldBy === mine.id) Object.assign(a, { heldBy: null, city: 0, temple: null, capitalOf: null })
    for (let i = 0; i < units; i++) {
      const id = `spent-${i}` as UnitId
      g.units[id] = { id, empireId: mine.id, type: 'spear', set: mine.counterSet, area: home, mp: 0 }
    }
    Object.assign(g.areas[home], { heldBy: mine.id, disordered: true, city: 0 })
    // It lost its homeland: one without any counts as still to choose it.
    const lost = Object.keys(g.areas).find((a) => g.areas[a].heldBy && g.areas[a].heldBy !== mine.id)!
    Object.assign(g.empires[mine.id], { startedTurn: 1, level: 0, money: 0, homeland: lost, capital: null, cardArtefacts: [], plusGo: 0 })
    edit(g, mine.id, home)
  })
  return { state, me, id: mine.id }
}

const verdictOf = (s: GameState, me: PlayerId, id: EmpireId) => rankedGoals(s, me).find((f) => f.goal.id === 'future' && f.empireId === id)

describe('an empire that can win nothing any more', () => {
  it('is judged done for, with what it earns, what is near, in reach, and its income', () => {
    const { state, me, id } = spent()
    const found = verdictOf(state, me, id)
    expect(found?.answer.label).toBe('Done for')
    expect(found?.reasons[0].parts.map((p) => p.label)).toEqual(['Earns', 'Near', 'In reach', 'Income'])
    expect(Object.fromEntries(livesOf(state, me))[id]).toMatchObject({ doneFor: true, course: 'finished' })
  })

  it('is not so called while it is young, nor with income to build itself up', () => {
    const young = spent(4, (g, id) => (g.empires[id].startedTurn = g.turn - 1))
    expect(verdictOf(young.state, young.me, young.id)).toBeUndefined()
    const rich = spent(1, (g, _, home) => Object.assign(g.areas[home], { disordered: false, city: 6 }))
    expect(verdictOf(rich.state, rich.me, rich.id)).toBeUndefined()
  })

  it('is played on with once its chances are back', () => {
    const { state, me, id } = spent()
    expect(verdictOf(state, me, id)).toBeDefined()
    const back = arrange(state, (g) => {
      g.empires[id].homeland = Object.values(g.units).find((u) => u.empireId === id)!.area
      g.empires[id].level = 60
      g.empires[id].money = 200
      for (const a of Object.values(g.areas)) if (a.heldBy === id) Object.assign(a, { disordered: false, city: 6 })
    })
    expect(verdictOf(back, me, id)).toBeUndefined()
  })

  it('gets no action but Destiny that is worth much, and says why', () => {
    const { state, me, id } = spent()
    const move = chooseMove(state, me)
    expect(move.type).toBe('PLACE_MARKERS')
    const told = explain(state, me, move)
    const { options } = told.choices.find((c) => c.empireId === id)!
    for (const o of options) if (!o.text.startsWith('Destiny') && !o.text.startsWith('Discard')) expect(o.worth).toBeLessThan(1)
    expect(JSON.stringify(told)).toContain('done for')
  })

  it('is not given up on the last turn, when no other could start any more', () => {
    const { state, me, id } = spent()
    const last: GameState = { ...state, game: { ...state.game, turn: 14 } }
    const discard = (s: GameState) => explain(s, me, chooseMove(s, me)).choices.find((c) => c.empireId === id)!.options.find((o) => o.text === 'Discard the empire')!
    expect(verdictOf(last, me, id)).toBeDefined()
    expect(discard(last).worth).toBeLessThan(0)
  })

  it('is all as before with the number at 0', () => {
    const { state, me, id } = spent()
    tuned({ doneFor: 0 }, () => {
      expect(verdictOf(state, me, id)).toBeUndefined()
      expect(Object.fromEntries(livesOf(state, me))[id].doneFor).toBe(false)
    })
  })
})
