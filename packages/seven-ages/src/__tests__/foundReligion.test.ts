// A Religious leader lets the empire start a religion during its Civilise as if
// it played that religion's artefact card, provided it could have played it
// (living rules, Leaders: Religious). Lior, 20 Dec 2026: "With a religious
// leader, it should be possible to adopt pantheism, no?"

import { describe, expect, it } from 'vitest'
import { simplestMove } from '../bots.ts'
import type { GameState } from '../rules.ts'
import { play, rejection, scenarioGame } from '../testing.ts'
import { ARTEFACT_BY_ID } from '../data/artefacts.ts'

function civilising(): GameState {
  for (let seed = 1; seed <= 8; seed++) {
    let s = scenarioGame('conflict', { players: 2 })
    for (let i = 0; i < 600 && s.status === 'active'; i++) {
      const st = s.game.step
      if (st.kind === 'civilise' && st.empireId && !st.drawnLeader && st.stage === 0) return s
      s = play(s, simplestMove(s, seed), seed * 1000 + i)
    }
  }
  throw new Error('no Civilise reached')
}

describe('FOUND_RELIGION', () => {
  const base = civilising()
  const st = base.game.step
  if (st.kind !== 'civilise') throw new Error('not civilising')
  const me = st.player
  const empireId = st.empireId!

  /** The game with the empire's religions gone, and a Religious leader in one of its unit areas when `leader`. */
  function setUp(leader: boolean): GameState {
    const s = structuredClone(base)
    const e = s.game.empires[empireId]
    e.cardArtefacts = e.cardArtefacts.filter((id) => ARTEFACT_BY_ID[id]?.kind !== 'religion')
    for (const l of Object.values(s.game.leaders)) if (l.empireId === empireId) delete s.game.leaders[l.id]
    if (leader) {
      const area = Object.values(s.game.units).find((u) => u.empireId === empireId)!.area
      s.game.leaders.re1 = { id: 're1', counter: 'Re-1', name: 'Religious', types: ['religious'], named: false, empireId, area }
    }
    return s
  }
  const found = (artefact: string) => ({ type: 'CIVILISE' as const, playerId: me, parts: [{ type: 'FOUND_RELIGION' as const, artefact }] })

  it('starts Pantheism with a Religious leader, with the glory of playing the card', () => {
    const s = setUp(true)
    const before = s.game.players[me].glory
    const after = play(s, found('pantheism'))
    expect(after.game.empires[empireId].cardArtefacts).toContain('pantheism')
    expect(after.game.players[me].glory).toBeGreaterThan(before)
  })

  it('needs a Religious leader', () => {
    expect(rejection(setUp(false), found('pantheism'))).toMatch(/need a Religious leader/)
  })

  it('counts as the Civilise’s one religion and starts religions only', () => {
    const s = setUp(true)
    expect(rejection(s, { ...found('pantheism'), parts: [{ type: 'FOUND_RELIGION', artefact: 'pantheism' }, { type: 'FOUND_RELIGION', artefact: 'hinduism' }] })).toMatch(/one religion|another religion|Hinduism needs/)
    expect(rejection(s, found('democracy'))).toMatch(/start a religion only/)
  })

  it('refuses a religion whose markers are all in play, before rules version 33', () => {
    const s = setUp(true)
    delete s.game.boxCounters
    let n = 0
    for (const x of Object.values(s.game.empires)) if (x.id !== empireId && n < ARTEFACT_BY_ID.pantheism.markers) { x.cardArtefacts.push('pantheism'); n++ }
    if (n < ARTEFACT_BY_ID.pantheism.markers) return
    expect(rejection(s, found('pantheism'))).toMatch(/markers are in play/)
  })
})
