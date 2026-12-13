// A Wild card's owner may say what it really is (ActionMarker.plan, Lior
// 2026-12-13: "when choosing wild, allow choosing what it really is, to
// prevent asking every turn"). Set, the marker is offered only at that
// action, so its owner isn't stopped at every other one; it stays changeable
// while face-down (WILD_PLAN) and is as secret as the face.

import { describe, expect, it } from 'vitest'
import { arrange, newGame, play, rejection, simplestMove } from '../testing.ts'
import { gameDefinition, redact, type GameState } from '../rules.ts'
import type { ActionKind, GameAction } from '../types.ts'

/** The first marker placement where a waiting player owns exactly one empire. */
function markersWithEmpire(): { s: GameState; me: string; empire: string } {
  let s = newGame({ players: 2, options: { maxEmpires: 1 }, hiddenInformationEnabled: true })
  for (let i = 0; i < 3000 && s.status === 'active'; i++) {
    const st = s.game.step
    if (st.kind === 'markers' && !s.game.window) {
      const me = st.waiting.find((p) => Object.values(s.game.empires).filter((e) => e.owner === p).length === 1)
      if (me) return { s, me, empire: Object.values(s.game.empires).find((e) => e.owner === me)!.id }
    }
    s = play(s, simplestMove(s, 1), i)
  }
  throw new Error('no marker placement with an empire reached')
}

function placeWild(plan?: ActionKind) {
  const { s, me, empire } = markersWithEmpire()
  const prompt = (s.game.step as { prompt: number }).prompt
  const after = play(s, { type: 'PLACE_MARKERS', playerId: me, prompt, placements: [{ empireId: empire, face: 'wild', ...(plan ? { plan } : {}) }] })
  return { s: after, me, empire }
}

/** Plays on (the other player by simplestMove) until `stop`; records each flip go that was `me`'s. */
function runUntil(start: GameState, me: string, stop: (s: GameState) => boolean, mine: (s: GameState) => GameAction | null = () => null) {
  let s = start
  const asked: ActionKind[] = []
  for (let i = 0; i < 400 && s.status === 'active' && !stop(s); i++) {
    const st = s.game.step
    if (st.kind === 'flip' && st.player === me && s.pendingPlayerIds.includes(me) && !s.game.window && !s.game.reaction) asked.push(st.action)
    const own = s.pendingPlayerIds.includes(me) ? mine(s) : null
    s = play(s, own ?? simplestMove(s, 1), 100 + i)
  }
  return { s, asked }
}

const wildOf = (s: GameState, me: string) => s.game.markers.find((m) => m.owner === me && m.face === 'wild')!

describe('a Wild card set to an action', () => {
  it('is offered only at that action: its owner is not asked at the others', () => {
    const { s, me } = placeWild('destiny')
    expect(wildOf(s, me).plan).toBe('destiny')
    const passOrFlip = (x: GameState): GameAction | null => {
      const st = x.game.step
      return st.kind === 'flip' && st.player === me ? { type: 'PASS_ACTION', playerId: me } : null
    }
    const { asked } = runUntil(s, me, (x) => x.game.step.kind === 'flip' && x.game.step.action === 'civilise', passOrFlip)
    expect(asked.filter((a) => a !== 'destiny')).toEqual([])
    expect(asked).toContain('destiny')
  })

  it('unset, it is offered at every action as the rulebook has it', () => {
    const { s, me } = placeWild()
    const pass = (x: GameState): GameAction | null => {
      const st = x.game.step
      return st.kind === 'flip' && st.player === me ? { type: 'PASS_ACTION', playerId: me } : null
    }
    const { asked } = runUntil(s, me, (x) => x.game.step.kind === 'flip' && x.game.step.action === 'destiny', pass)
    expect(asked).toEqual(expect.arrayContaining(['start', 'production', 'trade', 'manoeuvre']))
  })

  it('can be changed or cleared while face-down, and cannot be flipped for another action', () => {
    const { s, me } = placeWild('civilise')
    const id = wildOf(s, me).id
    const moved = play(s, { type: 'WILD_PLAN', playerId: me, markerId: id, plan: 'trade' })
    expect(wildOf(moved, me).plan).toBe('trade')
    const cleared = play(moved, { type: 'WILD_PLAN', playerId: me, markerId: id, plan: null })
    expect(wildOf(cleared, me).plan).toBeUndefined()
    // At Trade, set to Trade: moving it on to Civilise lets the go pass on; flipping it at Trade while set elsewhere is refused.
    const { s: atTrade } = runUntil(play(s, { type: 'WILD_PLAN', playerId: me, markerId: id, plan: 'trade' }), me, (x) => x.game.step.kind === 'flip' && x.game.step.action === 'trade' && x.game.step.player === me)
    const back = play(atTrade, { type: 'WILD_PLAN', playerId: me, markerId: id, plan: 'civilise' })
    expect(back.game.step.kind === 'flip' && back.game.step.action === 'trade' && back.game.step.player === me).toBe(false)
    expect(rejection(atTrade, { type: 'FLIP', playerId: me, markerId: id, as: 'trade' })).toBeNull()
    const elsewhere = arrange(atTrade, (g) => { g.markers.find((m) => m.id === id)!.plan = 'civilise' })
    expect(rejection(elsewhere, { type: 'FLIP', playerId: me, markerId: id, as: 'trade' })).toMatch(/set to Civilise/)
  })

  it('only a Wild card takes a plan, and only its owner sets it', () => {
    const { s, me, empire } = markersWithEmpire()
    const prompt = (s.game.step as { prompt: number }).prompt
    expect(rejection(s, { type: 'PLACE_MARKERS', playerId: me, prompt, placements: [{ empireId: empire, face: 'trade', plan: 'trade' }] })).toMatch(/Only a Wild card/)
    const placed = placeWild('trade')
    const other = placed.s.turnOrder.find((p) => p !== placed.me)!
    expect(rejection(placed.s, { type: 'WILD_PLAN', playerId: other, markerId: wildOf(placed.s, placed.me).id, plan: 'start' })).toMatch(/not one of your/)
  })

  it('stays secret: others see neither the plan nor the WILD_PLAN entry', () => {
    const { s, me } = placeWild('manoeuvre')
    const other = s.turnOrder.find((p) => p !== me)!
    const theirs = redact(s, other).markers.find((m) => m.owner === me && !m.flipped)!
    expect(theirs.plan).toBeUndefined()
    expect(redact(s, me).markers.find((m) => m.owner === me && !m.flipped)!.plan).toBe('manoeuvre')
    const changed = play(s, { type: 'WILD_PLAN', playerId: me, markerId: wildOf(s, me).id, plan: 'trade' })
    const entry = changed.actionHistory[changed.actionHistory.length - 1]
    expect(gameDefinition.isActionSecret!(entry, changed, other)).toBe(true)
    expect(gameDefinition.isActionSecret!(entry, changed, me)).toBe(false)
  })
})
