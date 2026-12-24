// The events a hand can play and what each can be played on (../view/eventTargets.ts)
// are found without trying every target; this holds them to what trying every one gives.

import { beforeAll, describe, expect, it } from 'vitest'
import { simplestMove } from '../bots.ts'
import { CE_ID_BASE, CE_CARDS } from '../data/cards/ce/index.ts'
import { ceEventEffect } from '../engine/events.ts'
import type { GameState } from '../rules.ts'
import { arrange, newGame, play } from '../testing.ts'
import type { GameAction } from '../types.ts'
import { eventChoices, eventTargets, neverAlone, playableEventCards } from '../view/eventTargets.ts'
import { problem } from '../view/probe.ts'

let civilising: GameState
let me: string

beforeAll(() => {
  let s = newGame({ players: 3, seed: 5, options: { endAfterTurn: 14, artefactEffects: true, neutralKingdoms: true, kingdomsUnits: true, map: 'ce', cardSets: ['ce'] } })
  for (let i = 0; !(s.game.turn >= 6 && s.game.step.kind === 'civilise') && i < 4000; i++) s = play(s, simplestMove(s, 5), i)
  if (s.game.step.kind !== 'civilise') throw new Error('no Civilise reached')
  civilising = s
  me = s.game.step.player
}, 60_000)

const holding = (cardId: number, stage = 0) =>
  arrange(civilising, (g) => {
    g.players[me].hand = [cardId]
    if (g.step.kind === 'civilise') g.step.stage = stage
  })

describe('event targets', () => {
  it('are the ones the rules take, for every CE event with an effect', { timeout: 60_000 }, () => {
    // Every area somebody holds, and a spread of the rest (all 341 for every card would take ten seconds).
    const sample = new Set(civilising.game.map.areas.filter((a, i) => civilising.game.areas[a.id].heldBy || i % (Number(process.env.EVERY ?? 12)) === 0).map((a) => a.id))
    let aimed = 0
    for (const { id } of CE_CARDS) {
      if (!ceEventEffect(civilising.game, id)) continue
      const s = holding(id)
      const takes = (target?: string) => !problem(s, { type: 'PLAY_EVENT', playerId: me, cardId: id, ...(target ? { target } : {}) } as GameAction) || (target !== undefined && eventChoices(s, me, id, target).length > 0)
      const got = eventTargets(s, me, id)
      expect(got.free, `card ${id - CE_ID_BASE}`).toBe(takes())
      if (got.free) continue
      const want = { empires: Object.keys(s.game.empires).filter(takes), areas: [...sample].filter(takes), players: Object.keys(s.game.players).filter(takes) }
      expect({ empires: got.empires, areas: got.areas.filter((a) => sample.has(a)), players: got.players }, `card ${id - CE_ID_BASE}`).toEqual(want)
      expect(playableEventCards(s, me, 'any').concat(playableEventCards(s, me, 'civilise')).includes(id), `card ${id - CE_ID_BASE}`).toBe(got.empires.length + got.areas.length + got.players.length > 0)
      if (want.empires.length || want.areas.length || want.players.length) aimed++
    }
    expect(aimed).toBeGreaterThan(15)
  })

  it('ask the rules once, not once per area, when the target can’t matter', () => {
    const mine = CE_CARDS.find((c) => c.event.name === 'Silver Mine')!.id
    let asked = 0
    const counting = (s: GameState) => (b: { cardId: number; target?: string; choice?: string }) => {
      asked++
      return problem(s, { type: 'PLAY_EVENT', playerId: me, cardId: b.cardId, ...(b.target ? { target: b.target } : {}) } as GameAction)
    }
    // An event on an empire: bare, each empire, then one area and one player to learn it takes neither.
    const now = holding(mine)
    expect(eventTargets(now, me, mine, counting(now)).empires).toEqual(Object.keys(now.game.empires))
    expect(asked).toBe(Object.keys(now.game.empires).length + 3)
    // A Civilise already past its cards.
    asked = 0
    const late = holding(mine, 3)
    expect(playableEventCards(late, me, 'civilise', counting(late))).toEqual([])
    expect(asked).toBe(1)
  })

  it('leave out the cards that only answer another card, or do nothing yet', () => {
    const names = [...new Set(CE_CARDS.filter((c) => neverAlone(c.id)).map((c) => c.event.name))].sort()
    expect(names).toEqual(['Bad Augury', 'Blowback', 'Decisive? Not sure', 'Intervention', 'Proactive Panic', 'Strange Omen'])
    const augury = CE_CARDS.find((c) => c.event.name === 'Bad Augury')!.id
    const mine = CE_CARDS.find((c) => c.event.name === 'Silver Mine')!.id
    const s = arrange(holding(augury), (g) => g.players[me].hand.push(mine))
    expect(playableEventCards(s, me, 'civilise')).toEqual([mine])
  })
})
