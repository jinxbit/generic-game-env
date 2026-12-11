// The play-test cases for the empire specials of rules versions 8-10
// (ux/playtestCases.ts, section P) reach their position, and from there the
// special their steps ask for is offered — so a case never opens on a
// position where its steps can't be done.

import { createRandom } from '@game-platform/sdk'
import { describe, expect, it } from 'vitest'
import { CASES, buildCase } from '../../ux/playtestCases.ts'
import { CE_CARDS } from '../data/cards/ce/index.ts'
import { assassinationTargets } from '../engine/assassination.ts'
import { commitChoices, evadeTo, pendingBribe } from '../engine/conflict.ts'
import { marriageTargets } from '../engine/marriage.ts'
import { incomeOf } from '../engine/production.ts'
import { specialsOf } from '../engine/query.ts'
import { allowedCounterSets, startAge, startOptions } from '../engine/start.ts'
import { contextFor, gameDefinition, type GameState } from '../rules.ts'
import { play, simplestMove } from '../testing.ts'
import type { GameAction } from '../types.ts'

function built(id: string): GameState {
  const b = buildCase(CASES.find((x) => x.id === id)!)
  expect(b.problem).toBeNull()
  return b.genesis
}

/** Built, then the stopped flip taken (and any power before the action skipped). */
function flipped(id: string): { s: GameState; me: string } {
  let s = built(id)
  const st = s.game.step
  if (st.kind !== 'flip') throw new Error(`${id} doesn’t stop at a flip`)
  const me = st.player
  const marker = s.game.markers.find((m) => m.owner === me && !m.flipped && (m.face === st.action || m.face === 'wild'))!
  s = play(s, { type: 'FLIP', playerId: me, markerId: marker.id } as GameAction)
  if (s.game.step.kind === 'preAction') s = play(s, { type: 'PRE_ACTION', playerId: me, power: 'none' } as GameAction)
  // Card windows other players are asked in (rules version 12, hotseat): they pass.
  for (let i = 0; i < 20 && (s.game.window || s.game.reaction); i++) s = play(s, simplestMove(s, i))
  return { s, me }
}

const ok = (s: GameState, a: Record<string, unknown>) => gameDefinition.applyAction(s, a as unknown as GameAction, createRandom('playtest', 1))
const empire = (s: GameState, name: string) => Object.values(s.game.empires).find((e) => e.name === name)!
const card = (no: number) => CE_CARDS.find((c) => c.id === 1000 + no)!
const conflictOf = (s: GameState) => (s.game.step.kind === 'conflicts' ? s.game.step.conflict ?? null : null)

describe('empire specials play-test cases', () => {
  it('P1 the Pirate State fights at sea with a prize to choose', () => {
    const s = built('P1')
    const c = conflictOf(s)!
    expect(c.area).toBe('easternMediterranean')
    expect(specialsOf(contextFor(s, null), empire(s, 'Pirate State')).prize).toBeTruthy()
    const pirate = empire(s, 'Pirate State').owner
    if (s.pendingPlayerIds.includes(pirate)) expect(commitChoices(contextFor(s, null), pirate)?.prize ?? true).toBe(true)
  })

  it('P2 the Phoenicians are offered the bribe', () => {
    const s = built('P2')
    expect(pendingBribe(contextFor(s, null), conflictOf(s)!)).toMatchObject({ side: 'defender' })
  })

  it('P3 a Celtic archer rides with the chariot to Illyria, not alone', () => {
    const s = built('P3')
    const alps = Object.values(s.game.units).filter((u) => u.area === 'alps')
    const chariot = alps.find((u) => u.type === 'chariot')!.id
    const archer = alps.find((u) => u.type === 'archer')!.id
    const moves = (ids: string[]) => ok(s, { type: 'MOVES', playerId: s.pendingPlayerIds[0], moves: [{ unitIds: ids, path: ['austria', 'illyria'] }] }).ok
    expect(moves([archer])).toBe(false)
    expect(moves([chariot, archer])).toBe(true)
  })

  it('P4 the Celts fight the Romans in Cisalpine', () => {
    expect(conflictOf(built('P4'))?.area).toBe('cisalpine')
  })

  it('P5 the Hellenes may start with Democracy; Novgorod not in age 2', () => {
    const { s, me } = flipped('P5')
    const after = play(s, { type: 'START_EMPIRE', playerId: me, cardId: 1005, counterSet: allowedCounterSets(contextFor(s, null), me)[0], startsWith: 'democracy' } as GameAction)
    expect(empire(after, 'Hellenes').cardArtefacts).toContain('democracy')
    expect(startAge(contextFor(s, null), card(159))).toHaveProperty('problem')
  })

  it('P6 the Free State may start in Greece; the Successor State on the Shang', () => {
    const { s } = flipped('P6')
    const ctx = contextFor(s, null)
    expect(startOptions(ctx, card(99)).flat()).toContain('greece')
    expect(startOptions(ctx, card(162)).flat()).toContain('shansi')
  })

  it('P7 one Saxon galley carries two spears', () => {
    const s = built('P7')
    const syria = Object.values(s.game.units).filter((u) => u.area === 'syria')
    const galley = syria.find((u) => u.type === 'galley')!.id
    const spears = syria.filter((u) => u.type === 'spear').map((u) => u.id)
    const go = (n: number) => ok(s, { type: 'MOVES', playerId: s.pendingPlayerIds[0], moves: [{ unitIds: [galley, ...spears.slice(0, n)], path: ['easternMediterranean', 'cyprus'] }] }).ok
    expect(go(2)).toBe(true)
    expect(go(3)).toBe(false)
  })

  it('P8 the Numidians have the cavalry swap', () => {
    const { s } = flipped('P8')
    expect(specialsOf(contextFor(s, null), empire(s, 'Numidians')).cavalrySwap).toBeTruthy()
  })

  it('P9 Tibet may promote the Dalai Lama again', () => {
    const { s } = flipped('P9')
    expect(specialsOf(contextFor(s, null), empire(s, 'Tibet')).repromote).toBeTruthy()
  })

  it('P10 the Vietnamese may evade to Cappadocia', () => {
    const s = built('P10')
    const c = conflictOf(s)!
    expect(c.evade).toBe(true)
    expect(evadeTo(contextFor(s, null), c)).toContain('cappadocia')
  })

  it('P11 Alaric’s area is a Visigoth start area', () => {
    const { s, me } = flipped('P11')
    const after = play(s, { type: 'START_EMPIRE', playerId: me, cardId: 1125, counterSet: allowedCounterSets(contextFor(s, null), me)[0] } as GameAction)
    const alaric = Object.values(after.game.leaders).find((l) => l.name === 'Alaric')!
    expect(after.game.empires[alaric.empireId].name).toBe('Visigoths')
  })

  it('P12 the Hapsburgs may marry the French', () => {
    const { s, me } = flipped('P12')
    expect(marriageTargets(contextFor(s, null), me)).toContain(empire(s, 'French').id)
  })

  it('P13 India and Iran can start', () => {
    const { s } = flipped('P13')
    const ctx = contextFor(s, null)
    expect(startAge(ctx, card(151))).not.toHaveProperty('problem')
    expect(startOptions(ctx, card(151)).flat()).toContain('bengal')
    expect(startAge(ctx, card(154))).not.toHaveProperty('problem')
  })

  it('P14 the Venetians can’t start while the Italians are in play', () => {
    const { s } = flipped('P14')
    expect((startAge(contextFor(s, null), card(43)) as { problem?: string }).problem).toMatch(/while Italians/)
  })

  it('P15 the Assassins have a target', () => {
    const { s, me } = flipped('P15')
    expect(assassinationTargets(contextFor(s, null), me).length).toBeGreaterThan(0)
  })

  it('P16 the Eastern Mediterranean pays the Phoenicians 3', () => {
    const s = built('P16')
    const inc = incomeOf(contextFor(s, null), empire(s, 'Phoenicians'))
    expect(inc.areas.find((a) => a.area === 'easternMediterranean')?.value).toBe(3)
  })
})
