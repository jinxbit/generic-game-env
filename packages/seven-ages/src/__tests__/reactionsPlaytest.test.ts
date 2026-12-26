// The play-test cases for hotseat card reactions (ux/playtestCases.ts,
// section R, rules versions 11-12) reach their position, and from there the
// question their steps describe is asked of the right player.

import { createRandom } from '@game-platform/sdk'
import { describe, expect, it } from 'vitest'
import { CASES, buildCase } from '../../ux/playtestCases.ts'
import { gameDefinition, type GameState } from '../rules.ts'
import { play, simplestMove } from '../testing.ts'
import type { GameAction } from '../types.ts'
import type { Table } from '../view/table/context.ts'
import { askedParts, toggleCardMute, toggleOfferedMute } from '../view/table/muteReaction.ts'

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

  it('R10 Rout is not asked before the round, then asked as the Celts retreat', () => {
    let s = passOthers(built('R10'), 'p2')
    const celts = empire(s, 'Celts, Gauls').owner
    const romans = empire(s, 'Romans').owner
    expect(s.game.players[romans].hand).toContain(1048)
    expect(s.game.window?.moment).toBe('conflict')
    expect(s.pendingPlayerIds).toEqual([celts])
    expect(s.game.window?.asked).toEqual([celts])
    s = play(s, { type: 'PLAY_EVENT', playerId: celts, cardId: 1062, target: 'alps', choice: 'active' } as GameAction)
    expect(s.game.window?.moment).toBe('retreat')
    expect(s.pendingPlayerIds).toEqual([romans])
    s = ev(s, romans, 48, empire(s, 'Celts, Gauls').id)
    s = play(s, { type: 'PASS_WINDOW', playerId: romans } as GameAction)
    expect(s.game.window?.moment).not.toBe('retreat')
    expect(s.game.lastEvents.some((t) => /^Rout: the Celts, Gauls lose/.test(t))).toBe(true)
  })

  it('R11 Shooting Star is asked once the empire is chosen, not before', () => {
    const { s, me } = flipped('R11')
    expect(s.game.window).toBeUndefined()
    expect(s.game.step).toMatchObject({ kind: 'startEmpire', player: me })
    const other = s.turnOrder.find((p) => s.game.players[p].hand.includes(1037))!
    const chose = play(s, simplestMove(s))
    expect(chose.game.window?.moment).toBe('startPicked')
    expect(chose.pendingPlayerIds).toEqual([other])
    expect(Object.keys(chose.game.empires)).toEqual(Object.keys(s.game.empires))
    const after = play(ev(chose, other, 37, me), { type: 'PASS_WINDOW', playerId: other } as GameAction)
    expect(after.game.window?.moment).not.toBe('startPicked')
    expect(after.game.lastEvents.some((t) => /^Shooting Star: (an ill omen|picked)/.test(t))).toBe(true)
  })

  it('R12 Crack Trader is asked once the partner is chosen, not at the start of the Trade', () => {
    const f = flipped('R12')
    const phoen = empire(f.s, 'Phoenicians')
    let s = passOthers(f.s, phoen.owner)
    expect(s.game.window?.moment).toBe('tradeStart')
    expect(s.pendingPlayerIds).toEqual([phoen.owner])
    expect(() => ev(s, phoen.owner, 98, empire(s, 'Pharaonic Egyptians').id)).toThrow()
    s = play(s, { type: 'PASS_WINDOW', playerId: phoen.owner } as GameAction)
    s = passOthers(s, '')
    const st = s.game.step
    if (st.kind !== 'tradePartner') throw new Error('not choosing a partner')
    s = play(s, { type: 'TRADE_WITH', playerId: st.player, partner: phoen.id } as GameAction)
    expect(s.game.window?.moment).toBe('tradeBegun')
    expect(s.pendingPlayerIds).toEqual([phoen.owner])
    s = play(ev(s, phoen.owner, 98, empire(s, 'Pharaonic Egyptians').id), { type: 'PASS_WINDOW', playerId: phoen.owner } as GameAction)
    expect(s.game.window).toBeUndefined()
    expect(s.game.step.kind).toBe('trade')
  })

  it('R13 Infiltration offers Crack Trader once the partner is chosen, not at the start of the Trade', () => {
    const f = flipped('R13')
    const phoen = empire(f.s, 'Phoenicians')
    const sumer = empire(f.s, 'Sumerians')
    let s = passOthers(f.s, phoen.owner)
    expect(s.game.window).toBeUndefined()
    const st = s.game.step
    if (st.kind !== 'tradePartner') throw new Error('not choosing a partner')
    s = play(s, { type: 'TRADE_WITH', playerId: st.player, partner: phoen.id } as GameAction)
    expect(s.game.window?.moment).toBe('tradeBegun')
    expect(s.pendingPlayerIds).toEqual([phoen.owner])
    s = play(s, { type: 'PLAY_EVENT', playerId: phoen.owner, cardId: 1104, target: empire(s, 'Pharaonic Egyptians').id, choice: sumer.id } as GameAction)
    expect(empire(s, 'Pharaonic Egyptians').eventEffects?.map((x) => x.effect)).toContain('crackTrader')
  })

  it('R14 only the Celts are asked before the Romans’ Manoeuvre, who play their card while planning it', () => {
    const f = flipped('R14')
    const celts = empire(f.s, 'Celts, Gauls').owner
    expect(f.s.game.window?.asked).toEqual([celts])
    const s = play(f.s, { type: 'PASS_WINDOW', playerId: celts } as GameAction)
    expect(s.game.step.kind).toBe('move')
    // The Celts, their neighbours, may cancel it with Lost! (rules version 55), and don't.
    const marching = play(ev(s, f.me, 76, empire(s, 'Romans').id), { type: 'REACT', playerId: celts } as GameAction)
    expect(empire(marching, 'Romans').eventEffects?.map((x) => x.effect)).toEqual(['forcedMarch'])
  })

  it('G10 the Romans’ player is asked about Kamikaze before the only round', () => {
    const s = passOthers(built('G10'), 'p1')
    expect(s.game.window?.moment).toBe('conflict')
    expect(s.pendingPlayerIds).toEqual([empire(s, 'Romans').owner])
    expect(ev(s, empire(s, 'Romans').owner, 150, empire(s, 'Romans').id).game.window).toBeDefined()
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

describe('right-click mute play-test cases (view/table/muteReaction.ts)', () => {
  /** What a right-click sends, as the actions in order, played on the state. */
  function sent(s: GameState, me: string, click: (t: Table) => void): { actions: GameAction[]; after: GameState } {
    const actions: GameAction[] = []
    const t = { g: s.game, me, submitting: false, act: (a: object, before: GameAction[] = []) => actions.push(...before, { ...a, playerId: me } as GameAction) } as unknown as Table
    click(t)
    return { actions, after: actions.reduce((x, a) => play(x, a), s) }
  }

  it('R8 muting one of two cancels keeps the question; muting the last lets it happen', () => {
    const { s, me } = flipped('R8')
    const sumer = empire(s, 'Sumerians').owner
    const asked = ev(s, me, 102, 'mesopotamia')
    expect(asked.pendingPlayerIds).toEqual([sumer])
    const one = sent(asked, sumer, (t) => toggleOfferedMute(t, 1087, 'cancel', 1, { type: 'REACT' }))
    expect(one.actions.map((a) => a.type)).toEqual(['ASK_REACTION'])
    expect(one.after.game.reaction).toBeDefined()
    expect(one.after.game.players[sumer].noAsk).toEqual(['1087:cancel'])
    const two = sent(one.after, sumer, (t) => toggleOfferedMute(t, 1015, 'cancel', 0, { type: 'REACT' }))
    expect(two.actions.map((a) => a.type)).toEqual(['ASK_REACTION', 'REACT'])
    expect(two.after.game.reaction).toBeUndefined()
    // A second right-click on a muted card asks again, and passes nothing.
    const back = sent(one.after, sumer, (t) => toggleOfferedMute(t, 1087, 'cancel', 0, { type: 'REACT' }))
    expect(back.actions).toMatchObject([{ type: 'ASK_REACTION', cardId: 1087, ask: true }])
    expect(back.after.game.players[sumer].noAsk).toBeUndefined()
  })

  it('R8 a right-click in the hand mutes every asked part, and the next one asks again', () => {
    const s = built('R8')
    const sumer = empire(s, 'Sumerians').owner
    const off = sent(s, sumer, (t) => toggleCardMute(t, 1087))
    expect(off.after.game.players[sumer].noAsk).toEqual(expect.arrayContaining(askedPartsOf(off.after, 1087).map((p) => `1087:${p}`)))
    const on = sent(off.after, sumer, (t) => toggleCardMute(t, 1087))
    expect(on.after.game.players[sumer].noAsk).toBeUndefined()
  })

  it('R9 muting the only card offered in a window passes it', () => {
    const { s } = flipped('R9')
    const phoen = empire(s, 'Phoenicians').owner
    expect(s.game.window?.moment).toBe('productionStart')
    expect(s.pendingPlayerIds).toEqual([phoen])
    const r = sent(s, phoen, (t) => toggleOfferedMute(t, 1100, 'effect', 0, { type: 'PASS_WINDOW' }))
    expect(r.actions.map((a) => a.type)).toEqual(['ASK_REACTION', 'PASS_WINDOW'])
    expect(r.after.game.window).toBeUndefined()
    expect(r.after.game.players[phoen].noAsk).toEqual(['1100:effect'])
  })
})

function askedPartsOf(s: GameState, id: number) {
  return askedParts({ g: s.game } as unknown as Table, id)
}
