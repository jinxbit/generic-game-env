// The play-test cases for card events (ux/playtestCases.ts, section O) reach
// their position, and from there the events they ask for are offered on the
// targets the steps name — so a case never opens on a position where its
// steps can't be done.

import { describe, expect, it } from 'vitest'
import { CASES, buildCase } from '../../ux/playtestCases.ts'
import type { GameState } from '../rules.ts'
import { play } from '../testing.ts'
import type { GameAction } from '../types.ts'
import { eventChoices, eventTargets } from '../view/eventTargets.ts'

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
    const after = ev(s, me, 2, fr.id)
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
