// Every power, special or artefact put to use is a chronicle event (kind
// 'power', `data.power` naming it), not only a line in the log — the
// chronicle export is all the chronicler reads. A sweep of bot games that
// use the pre-action powers whenever they can, and a direct check of
// Christianity's conversion.

import { describe, expect, it } from 'vitest'
import { simplestMove } from '../bots.ts'
import { availablePreActions, christianityTargets, oracleTargets } from '../engine/powers.ts'
import { areasOf, leadersIn } from '../engine/query.ts'
import { contextFor, type GameState } from '../rules.ts'
import { newGame, play } from '../testing.ts'
import type { GameAction, PlayerId } from '../types.ts'

type PowerAction = Extract<GameAction, { type: 'PRE_ACTION' }>

/** A pre-action power the empire may use now, with arguments the rules accept, or null. */
function powerMove(s: GameState): PowerAction | null {
  const step = s.game.step
  if (step.kind !== 'preAction') return null
  const ctx = contextFor(s, null)
  const marker = s.game.markers.find((m) => m.id === step.marker)!
  const e = s.game.empires[marker.empireId!]
  const base = { type: 'PRE_ACTION' as const, playerId: step.player }
  for (const p of availablePreActions(ctx, e, step.used)) {
    if (p === 'christianityConvert') {
      const t = christianityTargets(ctx, e).convert[0]
      return { ...base, power: p, area: t.area, unitId: t.units[0] }
    }
    if (p === 'christianityDisorder') return { ...base, power: p, area: christianityTargets(ctx, e).disorder[0] }
    if (p === 'buddhismCalm' || p === 'populistCalm') {
      const a = areasOf(ctx, e.id).find((x) => s.game.areas[x].disordered && (p === 'buddhismCalm' || leadersIn(ctx, x, e.id).some((l) => l.types.includes('populist'))))
      if (a) return { ...base, power: p, area: a }
    }
    if (p === 'oracle') return { ...base, power: p, target: oracleTargets(ctx, e)[0] }
    if (p === 'satellites') return { ...base, power: p, target: s.turnOrder.find((x) => x !== step.player) as PlayerId, cards: 1 }
  }
  return null
}

/** Every empire takes up a religion with a pre-action power (alternately Christianity and Buddhism), so the bot game uses them. */
function faithful(s: GameState): GameState {
  const next = structuredClone(s)
  Object.values(next.game.empires).forEach((e, i) => {
    const faith = i % 2 ? 'buddhism' : 'christianity'
    if (!e.cardArtefacts.includes(faith)) e.cardArtefacts = [faith, ...e.cardArtefacts.filter((x) => x !== 'christianity' && x !== 'buddhism')]
  })
  return next
}

// Log lines that tell of a power, special or artefact at work: each must also be a chronicle event.
const POWER_LINE = /Christianity|Buddhism|Populist|Oracle|Satellites|Forum|Star Wars|Builder|Great Pyramid|Summer Palace|spares .* from disorder|captured|a free |liberat|Mars landing|from winning the trade|trade nearby|rise in .* win/
// …but not a leader drawn (a Builder by name) or glory scored for an artefact held: those have their own events or none.
const NOT_POWER = /Leader cup|glory \(/

describe('powers and specials in the chronicle', () => {
  for (const seed of [1, 2, 3]) {
    it(`a bot game using every power it can (seed ${seed}) chronicles each use`, () => {
      let s = newGame({ players: 3, seed, options: { endAfterTurn: 5, artefactEffects: true, neutralKingdoms: true } })
      const used: Record<string, number> = {}
      for (let i = 0; i < 3000 && s.status === 'active'; i++) {
        if (s.game.step.kind === 'flip') s = faithful(s)
        const pw = powerMove(s)
        const before = s.game.chronicle.length
        const next = play(s, pw ?? simplestMove(s, seed), seed * 1000 + i)
        const added = next.game.chronicle.slice(before)
        if (pw) {
          expect(added.some((e) => e.kind === 'power' && e.data?.power === pw.power), `${pw.power} chronicled`).toBe(true)
          used[pw.power] = (used[pw.power] ?? 0) + 1
        }
        for (const line of next.game.lastEvents) {
          if (POWER_LINE.test(line) && !NOT_POWER.test(line)) expect(added.map((e) => e.text), `"${line}" is in the chronicle`).toContain(line)
        }
        s = next
      }
      expect(Object.keys(used).length, JSON.stringify(used)).toBeGreaterThan(0)
    })
  }

  it('records a Christian conversion with who, where, from where and with what', () => {
    let s = newGame({ players: 3, seed: 2, options: { endAfterTurn: 5, artefactEffects: true } })
    for (let i = 0; i < 3000 && s.status === 'active'; i++) {
      if (s.game.step.kind === 'flip') s = faithful(s)
      const pw = powerMove(s)
      if (pw?.power === 'christianityConvert') {
        const e = s.game.empires[s.game.markers.find((m) => s.game.step.kind === 'preAction' && m.id === s.game.step.marker)!.empireId!]
        const from = s.game.units[pw.unitId!].area
        const next = play(s, pw, i)
        const ev = next.game.chronicle.slice(s.game.chronicle.length).find((x) => x.data?.power === 'christianityConvert')!
        expect(ev.kind).toBe('power')
        expect(ev.empires).toContain(e.id)
        expect(ev.areas).toEqual(expect.arrayContaining([pw.area, from]))
        expect(ev.text).toMatch(new RegExp(`^Christianity: the ${e.name} (convert|send missionaries)`))
        return
      }
      s = play(s, pw ?? simplestMove(s, 2), 2000 + i)
    }
    throw new Error('no Christian conversion came up')
  })

  it('lets a unit convert with its full movement, whatever it spent in an earlier Manoeuvre', () => {
    let s = newGame({ players: 3, seed: 2, options: { endAfterTurn: 5, artefactEffects: true } })
    for (let i = 0; i < 3000 && s.status === 'active'; i++) {
      if (s.game.step.kind === 'flip') s = faithful(s)
      const pw = powerMove(s)
      if (pw?.power === 'christianityConvert') {
        const ctx = contextFor(s, null)
        const e = s.game.empires[s.game.markers.find((m) => s.game.step.kind === 'preAction' && m.id === s.game.step.marker)!.empireId!]
        const before = christianityTargets(ctx, e).convert
        // Every unit has used all its points, as after a long Manoeuvre earlier in the turn.
        const spent = structuredClone(s)
        for (const u of Object.values(spent.game.units)) u.mp = 99
        expect(christianityTargets(contextFor(spent, null), e).convert).toEqual(before)
        return
      }
      s = play(s, pw ?? simplestMove(s, 2), 2000 + i)
    }
    throw new Error('no Christian conversion came up')
  })
})
