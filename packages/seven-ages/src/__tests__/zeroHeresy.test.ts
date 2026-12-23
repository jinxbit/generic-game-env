// Rules version 30 (GameData.zeroHeresyPasses, RULES.md AMBIG-42): a Heresy
// vote on a card of 0 passes without asking anyone.

import { createRandom, registerGame, replayActions } from '@game-platform/sdk'
import { expect, it } from 'vitest'
import { CE_ID_BASE } from '../data/cards/ce/index.ts'
import { cardById } from '../data/cards/index.ts'
import { religionsOf } from '../engine/query.ts'
import { flip } from '../engine/turn.ts'
import { contextFor, gameDefinitionV29, withEnvelope, type GameState } from '../rules.ts'
import { newGame, play } from '../testing.ts'
import type { Empire } from '../types.ts'

registerGame(gameDefinitionV29)

/** p1 is about to flip a Civilise marker for a Christian empire under a Heresy; `value` is the card the vote draws. */
function world(value: number, rulesVersion?: number): GameState {
  const s = newGame({ players: 3, playMode: 'hotseat', rulesVersion, options: { map: 'ce', cardSets: ['ce'], artefactEffects: true } })
  const g = contextFor(s, createRandom('heresy', 1)).g
  g.empires.e1 = { id: 'e1', cardId: CE_ID_BASE + 40, owner: 'p1', counterSet: 'red-dark', name: 'Faithful', level: 20, money: 10, capital: null, homeland: 'palestine', elites: 0, cardArtefacts: ['christianity', 'heresy', 'religiousStrife'], heresy: true, religiousStrife: true, plusGo: 0, plusGoUsedTurn: 0, noCavalry: false, noShips: false, usedWildTurn: 0, tradedTurn: 0, startedTurn: 0, startAge: 3, lostAreaTurn: 0, defendedAgainst: [], renouncedReligions: [], passed49At: null } as unknown as Empire
  g.areas.palestine.heldBy = 'e1'
  expect(religionsOf(g.empires.e1)).toHaveLength(1)
  // Only cards of that value are left to draw.
  for (const p of Object.values(g.players)) p.hand = []
  g.discard = []
  g.removed = g.cardIds.filter((c) => cardById(c).value !== value && c !== g.empires.e1.cardId)
  g.markers = [
    { id: 'm1', owner: 'p1', face: 'civilise', empireId: 'e1', flipped: false, usedAs: null },
    { id: 'm2', owner: 'p1', face: 'civilise', empireId: 'e1', flipped: false, usedAs: null },
  ] as never
  g.openPrompts = []
  g.units['e1-u'] = { id: 'e1-u', empireId: 'e1', type: 'archer', set: 'red-dark', area: 'palestine', mp: 0 }
  g.step = { kind: 'flip', action: 'civilise', player: 'p1', passed: [] }
  return withEnvelope(s, g)
}
const flipped = (s: GameState) => {
  const ctx = contextFor(s, createRandom('flip', 1))
  flip(ctx, 'p1', 'm1', undefined, false)
  return withEnvelope(s, ctx.g)
}
const change = (s: GameState) => play(s, { type: 'CHANGE_RULES', playerId: null, rulesVersion: 30 } as never)

it('passes at once on a 0: no proposal, no levels lost, the heresy over and the action spent', () => {
  const after = flipped(world(0))
  expect(after.game.step.kind).not.toBe('heresyVote')
  expect(after.game.openPrompts).toEqual([])
  expect(after.game.empires.e1).toMatchObject({ level: 20, heresy: false, religiousStrife: false, cardArtefacts: ['christianity'] })
  expect(after.game.markers.find((m) => m.id === 'm1')).toMatchObject({ flipped: true, usedAs: 'vote' })
  expect(after.game.lastEvents.map((e) => (typeof e === 'string' ? e : JSON.stringify(e))).join('\n')).toMatch(/card drawn is a 0/)
})

it('still asks for a proposal on any other card, and on a 0 under older rules', () => {
  expect(flipped(world(1)).game.step).toMatchObject({ kind: 'heresyVote', pick: 1, proposal: null })
  expect(flipped(world(0, 29)).game.step).toMatchObject({ kind: 'heresyVote', pick: 0, proposal: null, waiting: ['p1'] })
})

it('settles a vote on a 0 that is waiting when a running game moves to these rules, also half way', () => {
  const asked = flipped(world(0, 29))
  const proposed = play(asked, { type: 'HERESY_PROPOSE', playerId: 'p1', removeWithLeader: false, proposal: {} } as never)
  expect(proposed.game.step.kind).toBe('heresyVote')
  for (const s of [asked, proposed]) {
    const after = change(s)
    expect(after.game.step.kind).not.toBe('heresyVote')
    expect(after.game.step).toMatchObject({ kind: 'flip', player: 'p1' })
    expect(after.game.empires.e1).toMatchObject({ level: 20, heresy: false })
    expect(replayActions(asked, after.actionHistory).game).toEqual(after.game)
  }
  expect(change(flipped(world(1, 29))).game.step).toMatchObject({ kind: 'heresyVote', pick: 1 })
})
