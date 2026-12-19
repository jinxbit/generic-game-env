// The Civilise preview shown while placing markers (view/table/civiliseOutlook.ts):
// what it forecasts is what the rules would take in a real Civilise of that
// empire begun on the same game.

import { describe, expect, it } from 'vitest'
import { simplestMove } from '../bots.ts'
import { ARTEFACT_BY_ID } from '../data/artefacts.ts'
import { cardById } from '../data/cards/index.ts'
import { CE_ID_BASE } from '../data/cards/ce/index.ts'
import { artefactOnMap } from '../engine/civilise.ts'
import { contextFor } from '../rules.ts'
import type { GameState } from '../rules.ts'
import { play, rejection, scenarioGame } from '../testing.ts'
import { civiliseOutlook } from '../view/table/civiliseOutlook.ts'

const names = { area: (a: string) => a, empire: (e: string) => e }

function reach(when: (s: GameState) => boolean): GameState {
  for (let seed = 1; seed <= 8; seed++) {
    let s = scenarioGame('conflict', { players: 2 })
    for (let i = 0; i < 600 && s.status === 'active'; i++) {
      if (when(s)) return s
      s = play(s, simplestMove(s, seed), seed * 1000 + i)
    }
  }
  throw new Error('not reached')
}

describe('civiliseOutlook', () => {
  it('previews each empire while markers are placed', () => {
    const s = reach((x) => x.game.step.kind === 'markers' && x.game.turn >= 2)
    const me = s.pendingPlayerIds[0]
    const mine = Object.values(s.game.empires).filter((e) => e.owner === me)
    expect(mine.length).toBeGreaterThan(0)
    const t0 = performance.now()
    for (const e of mine) {
      const o = civiliseOutlook(s, me, e.id, names)!
      expect(o).not.toBeNull()
      expect(o.parts.map((p) => p.stage)).toEqual([...o.parts.map((p) => p.stage)].sort((a, b) => a - b))
      expect(o.money).toBe(e.money)
    }
    expect(performance.now() - t0).toBeLessThan(5000)
    // Someone else's empire: no preview.
    const theirs = Object.values(s.game.empires).find((e) => e.owner !== me)
    if (theirs) expect(civiliseOutlook(s, me, theirs.id, names)).toBeNull()
  })

  it('agrees with a real Civilise on urbanising and the homeland', () => {
    const s = reach((x) => x.game.step.kind === 'civilise' && Boolean(x.game.step.empireId) && x.game.step.stage === 0 && !x.game.step.drawnLeader)
    const st = s.game.step
    if (st.kind !== 'civilise') throw new Error('not civilising')
    const o = civiliseOutlook(s, st.player, st.empireId!, names)!
    const urban = o.parts.find((p) => p.stage === 6)?.items ?? []
    for (const a of Object.keys(s.game.areas)) {
      const legal = !rejection(s, { type: 'CIVILISE', playerId: st.player, parts: [{ type: 'URBANISE', areas: [a] }] })
      if (legal) expect(urban.some((x) => x.startsWith(`${a}:`))).toBe(true)
    }
    const home = !rejection(s, { type: 'CIVILISE', playerId: st.player, parts: [{ type: 'SET_HOMELAND' }] })
    expect(o.parts.some((p) => p.stage === 8)).toBe(home)
  })
})

describe('civiliseOutlook cards', () => {
  it('lists first the artefacts in hand that the empire can take on itself', () => {
    const s0 = reach((x) => x.game.step.kind === 'civilise' && Boolean(x.game.step.empireId) && x.game.step.stage === 0 && !x.game.step.drawnLeader)
    const st = s0.game.step
    if (st.kind !== 'civilise') throw new Error('not civilising')
    // A hand of many artefacts, so some can go on the empire and some can't.
    const s = structuredClone(s0)
    s.game.players[st.player].hand = Array.from({ length: 40 }, (_, i) => CE_ID_BASE + 1 + i)
    const o = civiliseOutlook(s, st.player, st.empireId!, names)!
    const row = o.parts.find((p) => p.stage === 0 && p.title === 'Artefacts')
    // Names only (Lior, 19 Dec 2026), no "on whom"; those it can take on itself marked and first.
    expect(row?.items.every((x) => !x.includes(' on '))).toBe(true)
    const own = row?.own ?? []
    expect(row?.items.slice(0, own.length)).toEqual(own)
    const ctx = contextFor(s, null)
    let onSelf = 0
    for (const c of s.game.players[st.player].hand) {
      const def = ARTEFACT_BY_ID[cardById(c!).artefact]
      if (!def || artefactOnMap(ctx, def) || (def.id === 'peaceTreaty' && s.options.artefactEffects)) continue
      const legal = !rejection(s, { type: 'CIVILISE', playerId: st.player, parts: [{ type: 'PLAY_ARTEFACT', cardId: c!, empireId: st.empireId! }], end: false })
      expect(own.includes(def.name)).toBe(legal)
      if (legal) onSelf++
    }
    expect(onSelf).toBeGreaterThan(0)
  })
})

describe('civiliseOutlook parts', () => {
  it('lists each Civilise part once, in order (cards as an Events and an Artefacts row)', () => {
    const s = reach((x) => x.game.step.kind === 'markers' && x.game.turn >= 3)
    const me = s.pendingPlayerIds[0]
    for (const e of Object.values(s.game.empires).filter((x) => x.owner === me)) {
      const rows = civiliseOutlook(s, me, e.id, names)!.parts.map((p) => `${p.stage}|${p.title ?? ''}`)
      expect(new Set(rows).size).toBe(rows.length)
      expect(civiliseOutlook(s, me, e.id, names)).toBe(civiliseOutlook(s, me, e.id, names))
    }
  })
})
