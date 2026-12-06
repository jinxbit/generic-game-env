// The empire tooltip's numbers come from the rules: the trade value and its
// breakdown are engine/trade.ts tradeValue, the very sum a Trade's reveal adds
// the played cards to; and another player's action token shows no face until
// it is flipped.

import { describe, expect, it } from 'vitest'
import { simplestMove } from '../bots.ts'
import { cardById } from '../data/cards/index.ts'
import { tradeValue } from '../engine/trade.ts'
import { tradeNumber } from '../engine/query.ts'
import { contextFor, redact, type GameState } from '../rules.ts'
import { play, scenarioGame } from '../testing.ts'
import { tokenText } from '../view/table/EmpireTip.tsx'

/** Plays until a Trade has been revealed (its result recorded). */
function untilTradeRevealed(): { before: GameState; after: GameState } {
  for (let seed = 1; seed <= 10; seed++) {
    let s = scenarioGame('standard', { players: 3 })
    for (let i = 0; i < 2000 && s.status === 'active'; i++) {
      const next = play(s, simplestMove(s, seed), seed * 1000 + i)
      const st = next.game.step
      if (st.kind === 'trade' && st.trade.result && !(s.game.step.kind === 'trade' && s.game.step.trade.result)) return { before: s, after: next }
      s = next
    }
  }
  throw new Error('no Trade revealed')
}

describe('empire tooltip', () => {
  it('breaks the trade value down into parts that add up to what a Trade uses', () => {
    const { before, after } = untilTradeRevealed()
    const st = after.game.step
    if (st.kind !== 'trade' || !st.trade.result) throw new Error('no result')
    const ctx = contextFor(before, null)
    const t = st.trade
    const e = before.game.empires[t.empireId]
    const v = tradeValue(ctx, e)
    expect(v.parts.reduce((n, p) => n + p.amount, 0)).toBe(v.total)
    expect(v.parts[0].label).toMatch(/Empire card/)
    // Each side's value at the reveal is its played cards plus exactly this.
    const played = (cards: number[] | undefined) => (cards ?? []).reduce((n, c) => n + cardById(c).value, 0)
    expect(t.result!.values[e.id]).toBe(played(t.cards[e.owner]) + v.total)
    if (t.partner !== 'deck') {
      const p = before.game.empires[t.partner]
      expect(t.result!.values[p.id]).toBe(played(t.cards[p.owner]) + tradeValue(ctx, p).total)
    }
    // The trade number is the same sum the other rules read.
    for (const x of Object.values(before.game.empires)) expect(tradeValue(ctx, x).parts.filter((p) => !/Scientist|Disordered/.test(p.label)).reduce((n, p) => n + p.amount, 0)).toBe(tradeNumber(ctx, x))
  })

  it('shows another player’s action token face down until it is flipped', () => {
    let s = scenarioGame('standard', { players: 3 })
    for (let i = 0; i < 400 && !s.game.markers.some((m) => !m.flipped && m.empireId); i++) s = play(s, simplestMove(s, 1), i)
    const m = s.game.markers.find((x) => !x.flipped && x.empireId)!
    expect(m).toBeTruthy()
    const other = s.turnOrder.find((p) => p !== m.owner)!
    // Seen by someone else — from the redacted view, and even from the full state (hotseat) — no face.
    const hidden = redact(s, other).markers.find((x) => x.id === m.id)
    expect(tokenText(hidden, other)).toBe('Action token placed, face down')
    expect(tokenText(m, other)).toBe('Action token placed, face down')
    // Its owner sees it; once flipped everyone does.
    expect(tokenText(m, m.owner)).toContain('only you can see it')
    expect(tokenText({ ...m, flipped: true, usedAs: m.face === 'wild' ? 'trade' : null }, other)).toMatch(/revealed/)
    expect(tokenText(undefined, other)).toBe('No action token')
  })
})
