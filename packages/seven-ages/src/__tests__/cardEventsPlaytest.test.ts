// The play-test cases for card events (ux/playtestCases.ts, section O) reach
// their position, and from there the events they ask for are offered on the
// targets the steps name — so a case never opens on a position where its
// steps can't be done.

import { describe, expect, it } from 'vitest'
import { CASES, buildCase } from '../../ux/playtestCases.ts'
import type { GameState } from '../rules.ts'
import { play, simplestMove } from '../testing.ts'
import type { GameAction } from '../types.ts'
import { allowedCounterSets } from '../engine/start.ts'
import { contextFor } from '../rules.ts'
import { eventCards, eventChoices, eventImplemented, eventTargets } from '../view/eventTargets.ts'

function flipped(id: string): { s: GameState; me: string } {
  const c = CASES.find((x) => x.id === id)!
  const built = buildCase(c)
  expect(built.problem).toBeNull()
  let s = built.genesis
  const st = s.game.step
  if (st.kind !== 'flip') throw new Error(`${id} doesn’t stop at a flip`)
  const me = st.player
  const marker = s.game.markers.find((m) => m.owner === me && !m.flipped && (m.face === st.action || m.face === 'wild'))!
  s = play(s, { type: 'FLIP', playerId: me, markerId: marker.id } as GameAction)
  // Powers before the action (the French's Oracle, …): go straight on.
  if (s.game.step.kind === 'preAction') s = play(s, { type: 'PRE_ACTION', playerId: me, power: 'none' } as GameAction)
  // Card windows other players are asked in (rules version 12, hotseat): they pass.
  for (let i = 0; i < 20 && (s.game.window || s.game.reaction); i++) s = play(s, simplestMove(s, i))
  return { s, me }
}

const ev = (s: GameState, me: string, no: number, target?: string, choice?: string) => play(s, { type: 'PLAY_EVENT', playerId: me, cardId: 1000 + no, ...(target ? { target } : {}), ...(choice ? { choice } : {}) } as GameAction)
const empire = (s: GameState, name: string) => Object.values(s.game.empires).find((e) => e.name === name)!

describe('card event play-test cases', () => {
  it('O1 money: Gold Mine doubled, Merchant Fleet only for the Phoenicians', () => {
    const { s, me } = flipped('O1')
    expect(s.game.step.kind).toBe('civilise')
    const eg = empire(s, 'Pharaonic Egyptians')
    const after = ev(s, me, 93, eg.id)
    expect(empire(after, 'Pharaonic Egyptians').money).toBe(eg.money + 30)
    expect(eventTargets(s, me, 1014).empires).toEqual([empire(s, 'Phoenicians').id])
  })

  it('O2 disasters: Tsunami on held seas, Urban Riots on Mesopotamia', () => {
    const { s, me } = flipped('O2')
    expect(eventTargets(s, me, 1101).areas).toContain('easternMediterranean')
    expect(eventTargets(s, me, 1059).empires).toContain(empire(s, 'Sumerians').id)
    const after = ev(s, me, 1059 - 1000, empire(s, 'Sumerians').id)
    expect(after.game.areas.mesopotamia.city).toBe(1)
  })

  it('O3: Chaos, Land Reforms choices, Vital Heir', () => {
    const { s, me } = flipped('O3')
    expect(eventTargets(s, me, 1068).areas.length).toBeGreaterThan(0)
    const fr = empire(s, 'French')
    expect(eventChoices(s, me, 1091, fr.id).map((c) => c.id)).toEqual(['revolution', 'disorder'])
    // A neighbour may cancel it by name (rules version 55); nobody does.
    let after = ev(s, me, 2, fr.id)
    while (after.game.reaction) after = play(after, { type: 'REACT', playerId: after.game.reaction.asked[0] } as GameAction)
    expect(after.game.areas.burgundy.city).toBe(7)
  })

  it('O4, O5, O8 reach their step and the events play', () => {
    const o4 = flipped('O4')
    expect(eventTargets(o4.s, o4.me, 1034).players.length).toBeGreaterThan(0)
    const o5 = flipped('O5')
    expect(eventTargets(o5.s, o5.me, 1157).areas).toContain('nubia')
    expect(eventChoices(o5.s, o5.me, 1155, empire(o5.s, 'Pharaonic Egyptians').id).length).toBeGreaterThan(0)
    const o8 = flipped('O8')
    const after = ev(o8.s, o8.me, 86, empire(o8.s, 'Pharaonic Egyptians').id)
    expect(after.game.step.kind === 'destiny' && after.game.step.limit).toBe(9)
  })

  it('O6 Production events are offered in the build step', () => {
    const { s, me } = flipped('O6')
    expect(['build', 'maintain']).toContain(s.game.step.kind)
    const eg = empire(s, 'Pharaonic Egyptians')
    expect(eventTargets(s, me, 1107).empires).toEqual([eg.id])
    expect(ev(s, me, 107, eg.id).game.empires[eg.id].money).toBeGreaterThan(eg.money)
  })

  it('O7 Time Ripple in Start empire', () => {
    const { s, me } = flipped('O7')
    expect(s.game.step.kind).toBe('startEmpire')
    expect(eventTargets(s, me, 1024).players).toEqual([me])
  })
})

describe('more card event play-test cases (rules version 9)', () => {
  it('O9 Secret Mobilisation is offered in Production and has its effect (rules version 13)', () => {
    const { s, me } = flipped('O9')
    expect(eventCards(s, me, 'production')).toContain(1079)
    expect(eventImplemented(s, 1079)).toBe(true)
  })

  it('Q1 Vizier, Currency Crisis and Tribute are offered', () => {
    const { s, me } = flipped('Q1')
    const eg = empire(s, 'Pharaonic Egyptians')
    expect(eventTargets(s, me, 1092).why).toBeNull()
    expect(eventTargets(s, me, 1074).empires).toEqual([eg.id])
    expect(eventChoices(s, me, 1074, eg.id).map((c) => c.id)).toContain(`${empire(s, 'Phoenicians').id}:8`)
    expect(eventChoices(s, me, 1027, 'egypt').map((c) => c.id)).toContain('cyrenaica')
  })

  it('Q2 New World on Greece, Union on Egypt, Anschluss! on Palestine, Flood on Nubia', () => {
    const { s, me } = flipped('Q2')
    const eg = empire(s, 'Pharaonic Egyptians')
    expect(eventTargets(s, me, 1016).areas).toEqual(['greece'])
    expect(eventChoices(s, me, 1016, 'greece').length).toBeGreaterThanOrEqual(2)
    expect(eventTargets(s, me, 1154).areas).toContain('egypt')
    expect(eventChoices(s, me, 1112, eg.id).map((c) => c.id)).toEqual(['palestine'])
    expect(eventTargets(s, me, 1063).areas).toContain('nubia')
  })

  it('Q3 the leader events are offered on the French and Castile', () => {
    const { s, me } = flipped('Q3')
    const fr = empire(s, 'French')
    expect(eventChoices(s, me, 1004, fr.id).length).toBeGreaterThan(0)
    expect(eventTargets(s, me, 1148).empires).toContain(fr.id)
    expect(eventChoices(s, me, 1053, fr.id).some((c) => c.id.startsWith('named:'))).toBe(true)
    expect(eventTargets(s, me, 1103).areas).toContain('castile')
  })

  it('Q4 the king is dead, Reform the Army, Hidden Treasure, Exotic Artefact', () => {
    const { s, me } = flipped('Q4')
    const fr = empire(s, 'French')
    expect(eventChoices(s, me, 1159, fr.id).map((c) => c.id)).toEqual(expect.arrayContaining(['autocracy', 'christianity']))
    expect(eventTargets(s, me, 1146).empires).toContain(fr.id)
    expect(eventTargets(s, me, 1133).empires).toContain(empire(s, 'Ottomans').id)
    expect(eventTargets(s, me, 1006).why).toBeNull()
  })

  it('Q5 New Dynasty may target the Shang', () => {
    const { s, me } = flipped('Q5')
    expect(eventTargets(s, me, 1001).empires).toContain(empire(s, 'Shang (Yin)').id)
  })

  it('Q6 Gods’ Favourite opens a Civilise from the Destiny', () => {
    const { s, me } = flipped('Q6')
    const after = ev(s, me, 108, empire(s, 'Pharaonic Egyptians').id)
    expect(after.game.step.kind).toBe('civilise')
  })

  it('Q7 Near Enough is offered in the set-up build', () => {
    const { s, me } = flipped('Q7')
    let t = play(s, { type: 'START_EMPIRE', playerId: me, cardId: 1001, counterSet: allowedCounterSets(contextFor(s, null), me)[0] } as GameAction)
    expect(t.game.step).toMatchObject({ kind: 'setup', stage: 'build' })
    const eg = empire(t, 'Pharaonic Egyptians')
    expect(eventChoices(t, me, 1023, eg.id).length).toBeGreaterThan(0)
    t = ev(t, me, 23, eg.id, eventChoices(t, me, 1023, eg.id)[0].id)
    expect(t.game.empires[eg.id].starts?.length).toBe(1)
  })
})
