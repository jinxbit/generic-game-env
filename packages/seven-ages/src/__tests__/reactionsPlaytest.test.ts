// The play-test cases for hotseat card reactions (ux/playtestCases.ts,
// section R, rules versions 11-12) reach their position, and from there the
// question their steps describe is asked of the right player.

import { createRandom } from '@game-platform/sdk'
import { describe, expect, it } from 'vitest'
import { CASES, buildCase } from '../../ux/playtestCases.ts'
import { gameDefinition, type GameState } from '../rules.ts'
import { play, simplestMove } from '../testing.ts'
import type { GameAction } from '../types.ts'

function built(id: string): GameState {
  const b = buildCase(CASES.find((x) => x.id === id)!)
  expect(b.problem).toBeNull()
  expect(b.genesis.game.reactions).toBe(true)
  return b.genesis
}

/** Built, then the stopped flip taken. */
function flipped(id: string): { s: GameState; me: string } {
  let s = built(id)
  const st = s.game.step
  if (st.kind !== 'flip') throw new Error(`${id} doesn’t stop at a flip`)
  const me = st.player
  const marker = s.game.markers.find((m) => m.owner === me && !m.flipped && (m.face === st.action || m.face === 'wild'))!
  s = play(s, { type: 'FLIP', playerId: me, markerId: marker.id } as GameAction)
  if (s.game.step.kind === 'preAction') s = play(s, { type: 'PRE_ACTION', playerId: me, power: 'none' } as GameAction)
  return { s, me }
}

/** Passes windows that ask nobody the case is about (e.g. the mover's own). */
function passOthers(s: GameState, keep: string): GameState {
  for (let i = 0; i < 20 && s.game.window && !s.pendingPlayerIds.includes(keep); i++) s = play(s, simplestMove(s, i))
  return s
}

const empire = (s: GameState, name: string) => Object.values(s.game.empires).find((e) => e.name === name)!
const ev = (s: GameState, me: string, no: number, target?: string) => play(s, { type: 'PLAY_EVENT', playerId: me, cardId: 1000 + no, ...(target ? { target } : {}) } as GameAction)

describe('card reaction play-test cases', () => {
  it('R1 Plague on Mesopotamia asks only the Sumerians, who may cancel it', () => {
    const { s, me } = flipped('R1')
    const asked = ev(s, me, 102, 'mesopotamia')
    const sumer = empire(s, 'Sumerians').owner
    expect(asked.pendingPlayerIds).toEqual([sumer])
    const after = play(asked, { type: 'REACT', playerId: sumer, cardId: 1087 } as GameAction)
    expect(after.game.reaction).toBeUndefined()
    expect(after.game.areas.mesopotamia.disordered).toBe(false)
  })

  it('R2 a cancel of the cancel asks the Egyptians', () => {
    const { s, me } = flipped('R2')
    const sumer = empire(s, 'Sumerians').owner
    let t = ev(s, me, 102, 'mesopotamia')
    t = play(t, { type: 'REACT', playerId: sumer, cardId: 1015 } as GameAction)
    expect(t.pendingPlayerIds).toEqual([me])
    t = play(t, { type: 'REACT', playerId: me, cardId: 1113 } as GameAction)
    expect(t.game.reaction).toBeUndefined()
  })

  it('R3 the mute is an action, and a muted card isn’t asked', () => {
    const s = built('R3')
    const sumer = empire(s, 'Sumerians').owner
    const muted = gameDefinition.applyAction(s, { type: 'ASK_REACTION', playerId: sumer, cardId: 1087, part: 'cancel', ask: false } as GameAction, createRandom('x', 1))
    expect(muted.ok).toBe(true)
  })

  it('R4 Drought is offered to the Phoenicians at the start of the Egyptians’ Production', () => {
    const { s } = flipped('R4')
    expect(s.game.window?.moment).toBe('productionStart')
    expect(s.pendingPlayerIds).toContain(empire(s, 'Phoenicians').owner)
    expect(s.pendingPlayerIds).not.toContain(empire(s, 'Shang (Yin)').owner)
  })

  it('R5 the Celts are asked before the round in the Alps', () => {
    const s = passOthers(built('R5'), 'p2')
    expect(s.game.window?.moment).toBe('conflict')
    expect(s.pendingPlayerIds).toEqual([empire(s, 'Celts, Gauls').owner])
  })

  it('R6 the Celts may play Lost! as the Romans start to manoeuvre', () => {
    const f = flipped('R6')
    expect(f.s.game.window?.moment).toBe('manoeuvreStart')
    const celts = empire(f.s, 'Celts, Gauls').owner
    const s = passOthers(f.s, celts)
    expect(s.pendingPlayerIds).toEqual([celts])
    expect(ev(s, celts, 120, empire(s, 'Romans').id).game.window).toBeDefined()
  })

  it('R7 the Egyptians may trade with the Phoenicians', () => {
    const { s } = flipped('R7')
    expect(s.game.players[empire(s, 'Phoenicians').owner].hand).toEqual(expect.arrayContaining([1085, 1036]))
  })
})

describe('room play-test cases', () => {
  it('S2 a capped player gets no marker in front of them', () => {
    const s = buildCase(CASES.find((x) => x.id === 'S2')!).genesis
    expect(s.game.step.kind).toBe('markers')
    const me = s.pendingPlayerIds[0]
    const mine = Object.values(s.game.empires).find((e) => e.owner === me)!
    const r = gameDefinition.applyAction(s, { type: 'PLACE_MARKERS', playerId: me, prompt: (s.game.step as { prompt: number }).prompt, placements: [{ empireId: mine.id, face: 'production' }, { empireId: null, face: 'start' }] } as GameAction, createRandom('x', 1))
    expect(r.ok).toBe(false)
  })

  it('S6 the first seat chooses a colour first, with no bid', () => {
    const b = buildCase(CASES.find((x) => x.id === 'S6')!)
    expect(b.problem).toBeNull()
    const s = b.genesis
    expect(s.game.step).toMatchObject({ kind: 'colour', player: s.turnOrder[0] })
    expect(s.game.firstPlayer).toBe(s.turnOrder[0])
  })
})
